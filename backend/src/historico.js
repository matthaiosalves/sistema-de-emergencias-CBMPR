// Carga de dias passados para o banco, um dia por vez e com pausa para não sobrecarregar o site.
const DIA_MS = 24 * 60 * 60 * 1000;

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
        const ocorrencias = await buscar({ dia: numero, mes, ano });
        const { novas } = await banco.salvar(ocorrencias);
        if (dia < ontem) await banco.marcarDia(dia, ocorrencias.length);
        log(`[${i + 1}/${pendentes.length}] ${dia}: ${ocorrencias.length} ocorrência(s), ${novas} nova(s).`);
    }
}

module.exports = { datasEntre, carregarHistorico };
