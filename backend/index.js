const { criarAlerta } = require("./src/alerta");
const { carregarConfig } = require("./src/config");
const { criarBuscador, buscarDia, URL_GRADE } = require("./src/coletor");
const { recuperarDias } = require("./src/historico");
const { enviarMensagem } = require("./src/discord");
const { abrirEstado } = require("./src/estado");
const { executarCiclo } = require("./src/monitor");
const { criarPainel } = require("./src/painel");
const { criarBanco, comGravacao } = require("./src/banco");
const { criarAnalise } = require("./src/analise");
const { criarHoje } = require("./src/hoje");
const { criarClima } = require("./src/clima");
const { abrirConfiguracao } = require("./src/configuracao");
const { criarSonda, abrirPorta } = require("./src/sonda");
const { abrirBatimento, lacuna } = require("./src/batimento");
const path = require("path");

const config = carregarConfig();
const umaVez = process.argv.includes("--uma-vez");
// Discord (liga/desliga e URL) e intervalo mudam pelo painel, sem reiniciar; o .env só dá os valores de partida.
const configuracao = abrirConfiguracao({
    arquivo: path.join(path.dirname(config.arquivoEstado), "configuracao.json"),
    padrao: { webhook: config.webhook, intervaloS: config.intervaloMs / 1000 },
});
const simulando = () => !configuracao.webhookAtivo();
// Hora da última coleta que deu certo: se o monitor ficou desligado por horas, o painel avisa.
const batimento = abrirBatimento(path.join(path.dirname(config.arquivoEstado), "batimento.json"));
const parada = lacuna(batimento.ultimo(), Date.now());
if (parada) console.log(`O monitor ficou parado por ${parada.horas} horas (até agora).`);

const buscarUltimas24h = criarBuscador();
const buscar = () => buscarUltimas24h();
const banco = config.bancoUrl ? criarBanco(config.bancoUrl) : null;

// Simulação só imprime e guarda o que já viu na memória; com o Discord ligado, o estado fica em arquivo.
const estadoReal = abrirEstado(config.arquivoEstado);
const estadoSimulado = abrirEstado(null);
const dependencias = {
    buscar: banco ? comGravacao(buscar, banco) : buscar,
    municipios: config.municipios,
    enviarAoIniciar: config.enviarAoIniciar,
};
// Em cada ciclo vale o que estiver configurado naquele momento.
function dependenciasDoCiclo() {
    const webhook = configuracao.webhookAtivo();
    return webhook
        ? { ...dependencias, enviar: (texto) => enviarMensagem(webhook, texto), estado: estadoReal }
        : { ...dependencias, enviar: async (texto) => console.log(texto), estado: estadoSimulado };
}

const alerta = criarAlerta({
    avisar: (texto) => (simulando()
        ? Promise.resolve(console.log(texto))
        : enviarMensagem(configuracao.webhookAtivo(), texto, { titulo: "⚠️ Aviso do monitor", cor: 16753920 })),
});

// Site fora do ar ou IP bloqueado: o monitor espera cada vez mais e só testa se a porta abre, em vez de insistir.
const sonda = criarSonda({
    internet: () => abrirPorta("1.1.1.1", 443),
    portaAberta: () => abrirPorta(new URL(URL_GRADE).hostname, 80),
});

let rodando = false;
let temporizador;
let modoReal; // se o ciclo anterior enviou de verdade; indefinido antes do primeiro

const painel = criarPainel({
    intervaloMs: configuracao.intervaloMs(),
    simulacao: simulando(),
    analise: banco && criarAnalise({ carregar: () => banco.linhasParaAnalise() }),
    modelos: banco && ((nome) => banco.resultado(nome)),
    clima: criarClima({ ligado: process.env.CLIMA !== "0" }),
    descobrirBairros: process.env.BAIRROS !== "0", // BAIRROS=0 não consulta o mapa para achar o bairro de cada endereço
    hoje: banco && criarHoje({ carregar: (dia) => banco.ocorrenciasDoDia(dia) }),
    atualizarAgora: () => {
        if (rodando) return;
        clearTimeout(temporizador);
        ciclo(true); // pedido manual: tenta mesmo em espera
    },
    configuracao: {
        ler: () => configuracao.publico(),
        salvar(pedido) {
            const antes = configuracao.publico();
            const depois = configuracao.salvar(pedido);
            painel.configurar({ simulacao: simulando(), intervaloMs: configuracao.intervaloMs() });
            // Novo intervalo vale já: reagenda a próxima consulta a partir de agora.
            if (depois.intervaloS !== antes.intervaloS && !rodando && temporizador && !umaVez && !sonda.emEspera()) {
                clearTimeout(temporizador);
                temporizador = setTimeout(ciclo, configuracao.intervaloMs());
                painel.agendado(Date.now() + configuracao.intervaloMs());
            }
            console.log(`⚙️ Configuração alterada: Discord ${depois.discord.ativo ? "ligado" : "desligado"}, intervalo ${depois.intervaloS} s.`);
            return depois;
        },
        async testar() {
            const url = configuracao.webhook();
            if (!url) throw Object.assign(new Error("Informe a URL do webhook primeiro."), { status: 400 });
            await enviarMensagem(url, "✅ Mensagem de teste enviada pelo painel de ocorrências. Se você está lendo isto, o webhook funciona.", { titulo: "🔔 Teste de configuração", cor: 3066993, tentativas: 1 });
        },
    },
});
dependencias.observar = (...args) => painel.etapa(...args);
if (parada) painel.configurar({ parada });

function agendar(ms) {
    temporizador = setTimeout(ciclo, ms);
    painel.agendado(Date.now() + ms);
}

async function ciclo(forcar = false) {
    rodando = true;
    // Em espera, só vê se a porta do site abre; a grade não é consultada enquanto o site não volta.
    if (!forcar && !umaVez && !(await sonda.podeConsultar())) {
        console.log(`[${new Date().toLocaleTimeString("pt-BR")}] Site ainda sem resposta; próxima verificação em ${Math.round(sonda.espera() / 60000)} min.`);
        rodando = false;
        return agendar(sonda.espera());
    }
    painel.iniciarCiclo();
    const hora = new Date().toLocaleTimeString("pt-BR");
    let diagnostico = { espera: null };
    try {
        const real = !simulando();
        // Ao religar o Discord depois de um tempo desligado, só as mais recentes vão ao canal.
        if (real && modoReal === false) estadoReal.recomecar();
        modoReal = real;
        painel.configurar({ simulacao: !real });
        const enviadas = await executarCiclo(dependenciasDoCiclo());
        console.log(`[${hora}] ${enviadas} ocorrência(s) nova(s).`);
        painel.terminarCiclo();
        batimento.marcar(Date.now());
        sonda.sucesso();
        await alerta.sucesso();
    } catch (erro) {
        console.error(`[${hora}] Falha no ciclo: ${erro.message}${erro.cause ? ` (${erro.cause.message})` : ""}`);
        if (umaVez) process.exitCode = 1;
        diagnostico = await sonda.aposFalha(erro);
        if (diagnostico.texto) console.error(`[${hora}] ${diagnostico.texto[0].toUpperCase()}${diagnostico.texto.slice(1)}`);
        const mostrado = diagnostico.texto ? new Error(diagnostico.texto) : erro;
        painel.terminarCiclo(mostrado);
        await alerta.falha(mostrado);
    }
    // Agenda o próximo só depois que este termina, para os ciclos nunca se sobreporem.
    rodando = false;
    if (umaVez) return;
    agendar(diagnostico.espera ?? configuracao.intervaloMs());
}

if (simulando()) {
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
        if (sonda.emEspera()) throw new Error("site em espera; a recarga fica para a próxima vez");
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
