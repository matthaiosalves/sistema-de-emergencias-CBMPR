const { criarAlerta } = require("./src/alerta");
const { carregarConfig } = require("./src/config");
const { buscarOcorrencias } = require("./src/coletor");
const { enviarMensagem } = require("./src/discord");
const { abrirEstado } = require("./src/estado");
const { executarCiclo } = require("./src/monitor");

const config = carregarConfig();
const umaVez = process.argv.includes("--uma-vez");
const simulacao = !config.webhook;

const dependencias = {
    buscar: () => buscarOcorrencias(),
    enviar: simulacao ? async (texto) => console.log(texto) : (texto) => enviarMensagem(config.webhook, texto),
    estado: abrirEstado(simulacao ? null : config.arquivoEstado),
    municipios: config.municipios,
    enviarAoIniciar: config.enviarAoIniciar,
};

const alerta = criarAlerta({
    avisar: simulacao
        ? async (texto) => console.log(texto)
        : (texto) => enviarMensagem(config.webhook, texto, { titulo: "⚠️ Aviso do monitor", cor: 16753920 }),
});

async function ciclo() {
    const hora = new Date().toLocaleTimeString("pt-BR");
    try {
        const enviadas = await executarCiclo(dependencias);
        console.log(`[${hora}] ${enviadas} ocorrência(s) nova(s).`);
        await alerta.sucesso();
    } catch (erro) {
        console.error(`[${hora}] Falha no ciclo: ${erro.message}${erro.cause ? ` (${erro.cause.message})` : ""}`);
        if (umaVez) process.exitCode = 1;
        await alerta.falha(erro);
    }
    // Agenda o próximo só depois que este termina, para os ciclos nunca se sobreporem.
    if (!umaVez) setTimeout(ciclo, config.intervaloMs);
}

if (simulacao) {
    console.log("⚠️ DISCORD_WEBHOOK_URL não configurada: modo simulação, as mensagens aparecem só no terminal.");
}
console.log("🚒 Monitoramento iniciado.");
ciclo();
