// As ferramentas do servidor MCP. Todas só leem, usam só a tabela sem endereço (analytics.stg_ocorrencias)
// e devolvem números agregados: nunca endereço, veículos nem dados das vítimas.
const { z } = require("zod");

const DIA = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use AAAA-MM-DD");
const MUNICIPIO = z.string().min(2).max(60).optional().describe("Nome do município, com ou sem acento (ex.: Foz do Iguaçu)");
const MAXIMO_DIAS = 366;
const SEMANAS = 8;

// Mesmo critério do painel: maiúsculas, sem acento.
const normalizar = (nome) => nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().trim();
const dias = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const somar = (dia, n) => new Date(Date.parse(dia) + n * 86400000).toISOString().slice(0, 10);

class ErroDeUso extends Error {}

function criarFerramentas({ consultar }) {
    return [
        {
            nome: "ocorrencias_por_dia",
            descricao: "Total de ocorrências por dia e por tipo (APH, Acidente de Transito, Incêndio, Busca e Salvamento...) entre duas datas, no estado ou em um município. Máximo de 366 dias.",
            entrada: { inicio: DIA, fim: DIA, municipio: MUNICIPIO },
            async executar({ inicio, fim, municipio }) {
                if (dias(inicio, fim) < 0) throw new ErroDeUso("A data final é anterior à inicial.");
                if (dias(inicio, fim) + 1 > MAXIMO_DIAS) throw new ErroDeUso(`O período passa de ${MAXIMO_DIAS} dias; peça em partes.`);
                const params = [inicio, fim];
                let filtro = "";
                if (municipio) { params.push(normalizar(municipio)); filtro = " and municipio = $3"; }
                const sql = `select dia::text as dia, grupo, count(*)::int as total from analytics.stg_ocorrencias where dia between $1 and $2${filtro} group by 1, 2 order by 1, 2`;
                return { consulta: sql, parametros: params, dias: await consultar(sql, params) };
            },
        },
        {
            nome: "comparar_com_o_normal",
            descricao: "Compara um dia com o normal: por tipo de ocorrência, quanto houve e o normal (média do mesmo dia da semana nas 8 semanas anteriores), no estado ou em um município.",
            entrada: { dia: DIA, municipio: MUNICIPIO },
            async executar({ dia, municipio }) {
                const datas = [dia, ...Array.from({ length: SEMANAS }, (_, k) => somar(dia, -7 * (k + 1)))];
                const params = [dia, datas];
                let filtro = "";
                if (municipio) { params.push(normalizar(municipio)); filtro = " and municipio = $3"; }
                const sql = `select grupo, (count(*) filter (where dia = $1::date))::int as real, round(count(*) filter (where dia <> $1::date) / ${SEMANAS}.0)::int as normal from analytics.stg_ocorrencias where dia = any($2::date[])${filtro} group by grupo order by 2 desc`;
                const linhas = await consultar(sql, params);
                return { consulta: sql, dia, normalDe: datas.slice(1), tipos: linhas.map((l) => ({ ...l, diferenca: l.real - l.normal })) };
            },
        },
        {
            nome: "previsao_e_acertos",
            descricao: "Últimos dias conferidos do modelo do total do dia: previsto, o que aconteceu e se acertou, mais a saúde do modelo. Dias com coleta incompleta vêm à parte.",
            entrada: { dias: z.number().int().min(1).max(60).default(14).describe("Quantos dias conferidos devolver") },
            async executar({ dias: quantos = 14 }) {
                const sql = "select dados from modelos.resultados where nome = 'previsao'";
                const linhas = await consultar(sql);
                if (!linhas.length) throw new ErroDeUso("O modelo ainda não gerou resultados.");
                const d = linhas[0].dados;
                const todos = d.conferencia || [];
                return {
                    consulta: sql,
                    versao: d.versao, geradoEm: d.geradoEm, saude: d.saude || null,
                    conferidos: todos.filter((c) => !c.incompleto).slice(0, quantos),
                    incompletos: todos.filter((c) => c.incompleto).slice(0, quantos),
                };
            },
        },
        {
            nome: "dias_incompletos",
            descricao: "Dias em que a coleta ficou parada (horas seguidas sem nenhum registro no estado). Esses dias não contam como erro do modelo.",
            entrada: {},
            async executar() {
                const sql = "select dados from modelos.resultados where nome = 'previsao'";
                const linhas = await consultar(sql);
                if (!linhas.length) throw new ErroDeUso("O modelo ainda não gerou resultados.");
                const incompletos = (linhas[0].dados.conferencia || []).filter((c) => c.incompleto).map((c) => ({ dia: c.dia, horasSemRegistro: c.incompleto, real: c.real, previsto: c.previsto }));
                return { consulta: sql, incompletos };
            },
        },
        {
            nome: "situacao_do_banco",
            descricao: "Quantas ocorrências há no banco, o primeiro dia, há quanto tempo foi a ocorrência mais recente (indica se o monitor está coletando) e quantos registros vieram com hora no futuro (erro da origem; não contam como mais recente).",
            entrada: {},
            async executar() {
                const sql = "select count(*)::int as total, min(data_hora at time zone 'America/Sao_Paulo')::date::text as primeiro_dia, max(data_hora) filter (where data_hora <= now()) as ultima, (count(*) filter (where data_hora > now()))::int as no_futuro from public.ocorrencias";
                const [l] = await consultar(sql);
                const ultima = new Date(l.ultima);
                return {
                    consulta: sql, total: l.total, primeiroDia: l.primeiro_dia, registrosComHoraNoFuturo: l.no_futuro, ultimaOcorrencia: ultima.toISOString(),
                    horasDesdeAUltima: Math.round(((Date.now() - ultima.getTime()) / 3600000) * 10) / 10,
                };
            },
        },
    ];
}

module.exports = { criarFerramentas, ErroDeUso, normalizar };
