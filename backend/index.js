const { criarAlerta } = require("./src/alerta");
const { carregarConfig } = require("./src/config");
const { criarBuscador, buscarDia } = require("./src/coletor");
const { recuperarDias } = require("./src/historico");
const { enviarMensagem } = require("./src/discord");
const { abrirEstado } = require("./src/estado");
const { executarCiclo } = require("./src/monitor");
const { criarPainel } = require("./src/painel");
const { criarBanco, comGravacao } = require("./src/banco");
const { criarAnalise } = require("./src/analise");
const { criarHoje } = require("./src/hoje");

const config = carregarConfig();
const umaVez = process.argv.includes("--uma-vez");
const simulacao = !config.webhook;

const buscarUltimas24h = criarBuscador();
const buscar = () => buscarUltimas24h();
const banco = config.bancoUrl ? criarBanco(config.bancoUrl) : null;

const dependencias = {
    buscar: banco ? comGravacao(buscar, banco) : buscar,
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

let rodando = false;
let temporizador;

const painel = criarPainel({
    intervaloMs: config.intervaloMs,
    simulacao,
    analise: banco && criarAnalise({ carregar: () => banco.linhasParaAnalise() }),
    modelos: banco && ((nome) => banco.resultado(nome)),
    hoje: banco && criarHoje({ carregar: (dia) => banco.ocorrenciasDoDia(dia) }),
    atualizarAgora: () => {
        if (rodando) return;
        clearTimeout(temporizador);
        ciclo();
    },
});
dependencias.observar = painel.etapa;

async function ciclo() {
    rodando = true;
    painel.iniciarCiclo();
    const hora = new Date().toLocaleTimeString("pt-BR");
    try {
        const enviadas = await executarCiclo(dependencias);
        console.log(`[${hora}] ${enviadas} ocorrência(s) nova(s).`);
        painel.terminarCiclo();
        await alerta.sucesso();
    } catch (erro) {
        console.error(`[${hora}] Falha no ciclo: ${erro.message}${erro.cause ? ` (${erro.cause.message})` : ""}`);
        if (umaVez) process.exitCode = 1;
        painel.terminarCiclo(erro);
        await alerta.falha(erro);
    }
    // Agenda o próximo só depois que este termina, para os ciclos nunca se sobreporem.
    rodando = false;
    if (umaVez) return;
    temporizador = setTimeout(ciclo, config.intervaloMs);
    painel.agendado(Date.now() + config.intervaloMs);
}

if (simulacao) {
    console.log("⚠️ DISCORD_WEBHOOK_URL não configurada: modo simulação, as mensagens aparecem só no terminal.");
}
console.log("🚒 Monitoramento iniciado.");
if (!umaVez) {
    painel.servidor.on("error", (erro) => console.error(`Painel indisponível: ${erro.message}`));
    painel.servidor.listen(config.porta, config.host, () => console.log(`📊 Painel em http://localhost:${config.porta}`));
}
ciclo();

// Dias em que o computador ficou desligado são buscados de novo, ao ligar e a cada 12 horas.
async function recuperar() {
    try {
        await recuperarDias({
            hoje: new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date()),
            buscar: buscarDia, banco, pausaMs: 5000,
            esperar: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
        });
    } catch (erro) {
        console.error(`Recarga de dias: ${erro.message}`);
    }
    setTimeout(recuperar, 12 * 60 * 60 * 1000);
}
if (banco && !umaVez) recuperar();
