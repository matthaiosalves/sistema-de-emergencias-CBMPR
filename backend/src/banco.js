// Armazena as ocorrências no PostgreSQL para análise.
const { resumirVitimas } = require("./painel");

const COLUNAS = ["municipio", "endereco", "natureza", "obm", "veiculos", "vitimas_total", "gravidade", "data_hora"];

const ESTRUTURA = `
CREATE TABLE IF NOT EXISTS ocorrencias (
    registro       text PRIMARY KEY,
    data_hora      timestamptz NOT NULL,
    municipio      text NOT NULL,
    endereco       text NOT NULL,
    natureza       text NOT NULL,
    obm            text NOT NULL,
    veiculos       text NOT NULL,
    vitimas_total  integer NOT NULL,
    gravidade      text NOT NULL,
    coletada_em    timestamptz NOT NULL DEFAULT now(),
    atualizada_em  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ocorrencias_data_hora ON ocorrencias (data_hora);
CREATE INDEX IF NOT EXISTS ocorrencias_municipio ON ocorrencias (municipio);
CREATE TABLE IF NOT EXISTS dias_carregados (
    dia           date PRIMARY KEY,
    total         integer NOT NULL,
    carregado_em  timestamptz NOT NULL DEFAULT now()
);`;

// O site já escreveu "FOZ DO IGUAÇU" e hoje escreve "FOZ DO IGUACU": sem acento, em maiúsculas e com apóstrofo, é uma cidade só.
// Mesma regra do modelo de staging do dbt (stg_ocorrencias).
const normalizarMunicipio = (nome) => nome.normalize("NFD").replace(/`/g, "'").replace(/\p{M}/gu, "").toUpperCase().trim();

// Uma vez por inicialização: ocorrências gravadas antes dessa regra recebem o nome normalizado.
const NORMALIZAR_ANTIGOS = `
UPDATE ocorrencias
SET municipio = replace(translate(upper(trim(municipio)), 'ÁÀÂÃÉÊÍÓÔÕÚÜÇ', 'AAAAEEIOOOUUC'), chr(96), chr(39))
WHERE municipio ~ '[ÁÀÂÃÉÊÍÓÔÕÚÜÇáàâãéêíóôõúüç]' OR strpos(municipio, chr(96)) > 0 OR municipio <> upper(trim(municipio))`;

// Os dados pessoais das vítimas ficam de fora: só quantidade e gravidade são gravadas.
function paraLinha({ registro, dataHora, municipio, endereco, natureza, obm, veiculos, vitimas }) {
    const [, dia, mes, ano, hora] = /(\d{2})\/(\d{2})\/(\d{4}) (\d{2}:\d{2})/.exec(dataHora);
    const { total, gravidade } = resumirVitimas(vitimas);
    return { registro, data_hora: `${ano}-${mes}-${dia} ${hora}`, municipio: normalizarMunicipio(municipio), endereco, natureza, obm, veiculos, vitimas_total: total, gravidade };
}

// O horário do site é o do Paraná.
const SALVAR = `
INSERT INTO ocorrencias AS o (registro, ${COLUNAS.join(", ")})
SELECT registro, ${COLUNAS.map((c) => (c === "data_hora" ? "data_hora::timestamp AT TIME ZONE 'America/Sao_Paulo'" : c)).join(", ")}
FROM jsonb_to_recordset($1::jsonb) AS n(
    registro text, data_hora text, municipio text, endereco text, natureza text,
    obm text, veiculos text, vitimas_total integer, gravidade text)
ON CONFLICT (registro) DO UPDATE
SET ${COLUNAS.map((c) => `${c} = EXCLUDED.${c}`).join(", ")}, atualizada_em = now()
WHERE (${COLUNAS.map((c) => `o.${c}`).join(", ")}) IS DISTINCT FROM (${COLUNAS.map((c) => `EXCLUDED.${c}`).join(", ")})
RETURNING (xmax = 0) AS nova`;

function criarBanco(url, { esquema } = {}) {
    // Carregado só quando há banco configurado.
    const { Pool } = require("pg");
    const pool = new Pool({
        connectionString: url,
        connectionTimeoutMillis: 10000,
        ...(esquema && { options: `-c search_path=${esquema}` }),
    });
    pool.on("error", (erro) => console.error(`Banco: ${erro.message}`));
    const consultar = (sql, valores) => pool.query(sql, valores);
    let pronto = false;

    async function preparar() {
        if (pronto) return;
        if (esquema) await consultar(`CREATE SCHEMA IF NOT EXISTS ${esquema}`);
        await consultar(ESTRUTURA);
        const { rowCount } = await consultar(NORMALIZAR_ANTIGOS);
        if (rowCount) console.log(`🏙️ Banco: ${rowCount} ocorrência(s) com nome de município padronizado (sem acento).`);
        pronto = true;
    }

    return {
        consultar,
        preparar,
        fechar: () => pool.end(),
        async salvar(ocorrencias) {
            await preparar();
            const linhas = [...new Map(ocorrencias.map((o) => [o.registro, paraLinha(o)])).values()];
            const { rows } = await consultar(SALVAR, [JSON.stringify(linhas)]);
            const novas = rows.filter((r) => r.nova).length;
            return { novas, atualizadas: rows.length - novas };
        },
        // Só o necessário para os números agregados, no horário do Paraná.
        async linhasParaAnalise() {
            await preparar();
            const { rows } = await consultar(`
                SELECT to_char(local, 'YYYY-MM-DD') AS dia, extract(hour FROM local)::int AS hora,
                       municipio, natureza, vitimas_total, gravidade, endereco, veiculos
                FROM (SELECT *, data_hora AT TIME ZONE 'America/Sao_Paulo' AS local FROM ocorrencias) o
                ORDER BY data_hora`);
            return rows;
        },
        // Gravado pelo serviço "modelos"; enquanto ele não roda, a tabela nem existe.
        async ocorrenciasDoDia(dia) {
            await preparar();
            const { rows } = await consultar(
                `SELECT extract(hour FROM data_hora AT TIME ZONE 'America/Sao_Paulo')::int AS hora, municipio
                 FROM ocorrencias
                 WHERE data_hora >= ($1::date)::timestamp AT TIME ZONE 'America/Sao_Paulo'
                   AND data_hora < (($1::date + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo')`,
                [dia],
            );
            return rows;
        },
        async resultado(nome) {
            try {
                const { rows } = await consultar("SELECT dados FROM modelos.resultados WHERE nome = $1", [nome]);
                return rows[0]?.dados ?? null;
            } catch (erro) {
                if (erro.code === "42P01") return null;
                throw erro;
            }
        },
        // Quando cada registro mudou depois de coletado (os bombeiros preenchem vítimas e veículos aos poucos).
        // Devolve registro -> instante da atualização (ISO, UTC), ou null se continua como foi registrado.
        async situacao(registros) {
            await preparar();
            const { rows } = await consultar(
                `SELECT registro, atualizada_em > coletada_em AS atualizada,
                        to_char(atualizada_em AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS quando
                 FROM ocorrencias WHERE registro = ANY($1)`,
                [registros],
            );
            return new Map(rows.map((r) => [r.registro, r.atualizada ? r.quando : null]));
        },
        async diasCarregados() {
            await preparar();
            const { rows } = await consultar("SELECT to_char(dia, 'YYYY-MM-DD') AS dia FROM dias_carregados");
            return new Set(rows.map((r) => r.dia));
        },
        async marcarDia(dia, total) {
            await consultar(
                "INSERT INTO dias_carregados (dia, total) VALUES ($1, $2) ON CONFLICT (dia) DO UPDATE SET total = $2, carregado_em = now()",
                [dia, total],
            );
        },
    };
}

// Grava o que a busca trouxer, sem deixar uma falha do banco parar o monitor.
function comGravacao(buscar, banco, { log = console.log, erro = console.error } = {}) {
    return async () => {
        const ocorrencias = await buscar();
        try {
            const { novas, atualizadas } = await banco.salvar(ocorrencias);
            if (novas || atualizadas) log(`💾 Banco: ${novas} nova(s), ${atualizadas} atualizada(s).`);
            // Marca quais já foram atualizadas pelos bombeiros depois do registro; sem isso a lista sai sem marcação.
            if (banco.situacao) {
                const situacao = await banco.situacao(ocorrencias.map((o) => o.registro));
                for (const o of ocorrencias) o.atualizadaEm = situacao.get(o.registro) ?? null;
            }
        } catch (falha) {
            erro(`Não foi possível gravar no banco: ${falha.message || falha.code}`);
        }
        return ocorrencias;
    };
}

module.exports = { paraLinha, criarBanco, comGravacao, normalizarMunicipio };
