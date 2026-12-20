const { montarMensagens } = require("./discord");

const semAcento = (texto) => texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toUpperCase();

// "20/12/2026 00:46" -> "202612200046"
const chaveData = (dataHora) => dataHora.replace(/(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})/, "$3$2$1$4$5");

// Um ciclo: busca, filtra o que é novo e envia. Só marca como enviado o que o Discord aceitou.
async function executarCiclo({ buscar, enviar, estado, municipios = [], enviarAoIniciar = 10, observar = () => {} }) {
    const permitidos = new Set(municipios.map(semAcento));
    const unicas = new Map();
    observar("extrair", { status: "rodando" });
    let inicio = Date.now();
    const extraidas = await buscar();
    observar("extrair", { status: "ok", total: extraidas.length, ms: Date.now() - inicio, ocorrencias: extraidas });

    observar("transformar", { status: "rodando" });
    inicio = Date.now();
    for (const o of extraidas) {
        if (permitidos.size === 0 || permitidos.has(semAcento(o.municipio))) unicas.set(o.registro, o);
    }

    let novas = [...unicas.values()]
        .filter((o) => !estado.jaViu(o.registro))
        .sort((a, b) => chaveData(a.dataHora).localeCompare(chaveData(b.dataHora)));

    // Na primeira execução, envia só as mais recentes para não despejar o dia inteiro no canal.
    if (estado.primeiraExecucao) {
        const corte = Math.max(novas.length - enviarAoIniciar, 0);
        estado.marcar(novas.slice(0, corte).map((o) => o.registro));
        novas = novas.slice(corte);
    }

    observar("transformar", { status: "ok", total: novas.length, ms: Date.now() - inicio });

    observar("carregar", { status: "rodando" });
    inicio = Date.now();
    for (const mensagem of montarMensagens(novas)) {
        await enviar(mensagem.texto);
        estado.marcar(mensagem.registros);
    }
    observar("carregar", { status: "ok", total: novas.length, ms: Date.now() - inicio });
    return novas.length;
}

module.exports = { executarCiclo };
