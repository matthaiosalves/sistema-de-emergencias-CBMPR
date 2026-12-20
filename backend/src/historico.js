// Carga de dias passados para o banco, um dia por vez e com pausa para não sobrecarregar o site.
const DIA_MS = 24 * 60 * 60 * 1000;
const TENTATIVAS = 5;
const ESPERA_MS = 30000;

// Uma resposta lenta do site não pode derrubar uma carga de centenas de dias.
async function comNovasTentativas(acao, esperar, log) {
    for (let tentativa = 1; ; tentativa++) {
        try {
            return await acao();
        } catch (erro) {
            if (tentativa === TENTATIVAS) throw erro;
            const espera = ESPERA_MS * 2 ** (tentativa - 1);
            log(`Falha: ${erro.message}. Nova tentativa em ${espera / 1000}s.`);
            await esperar(espera);
        }
    }
}

function datasEntre(de, ate) {
    const ler = (texto) => {
        const data = /^\d{4}-\d{2}-\d{2}$/.test(texto || "") ? Date.parse(`${texto}T00:00:00Z`) : NaN;
        if (Number.isNaN(data)) throw new Error(`Data inválida: "${texto}". Use AAAA-MM-DD.`);
        return data;
    };
    const inicio = ler(de);
    const fim = ler(ate);
    if (inicio > fim) throw new Error("A data inicial é posterior à final.");
    return Array.from({ length: (fim - inicio) / DIA_MS + 1 }, (_, i) => new Date(inicio + i * DIA_MS).toISOString().slice(0, 10));
}

async function carregarHistorico({ datas, hoje, buscar, banco, pausaMs, esperar, log = console.log }) {
    const carregados = await banco.diasCarregados();
    const pendentes = datas.filter((dia) => !carregados.has(dia) && dia <= hoje);
    const ontem = new Date(Date.parse(`${hoje}T00:00:00Z`) - DIA_MS).toISOString().slice(0, 10);
    log(`${pendentes.length} dia(s) a carregar; ${datas.length - pendentes.length} pulado(s).`);

    for (const [i, dia] of pendentes.entries()) {
        if (i > 0) await esperar(pausaMs);
        const [ano, mes, numero] = dia.split("-");
        const ocorrencias = await comNovasTentativas(() => buscar({ dia: numero, mes, ano }), esperar, log);
        const { novas } = await banco.salvar(ocorrencias);
        if (dia < ontem) await banco.marcarDia(dia, ocorrencias.length);
        log(`[${i + 1}/${pendentes.length}] ${dia}: ${ocorrencias.length} ocorrência(s), ${novas} nova(s).`);
    }
}

// Preenche os buracos (computador desligado) do primeiro dia carregado até anteontem.
async function recuperarDias({ hoje, banco, limite = 60, ...resto }) {
    const carregados = await banco.diasCarregados();
    if (!carregados.size) return;
    const antes = (n) => new Date(Date.parse(`${hoje}T00:00:00Z`) - n * DIA_MS).toISOString().slice(0, 10);
    const primeiro = [...carregados].sort()[0];
    const de = primeiro > antes(limite) ? primeiro : antes(limite);
    if (de > antes(2)) return;
    await carregarHistorico({ datas: datasEntre(de, antes(2)), hoje, banco, ...resto });
}

module.exports = { datasEntre, carregarHistorico, recuperarDias };
