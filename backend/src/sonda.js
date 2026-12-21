// Quando o site dos Bombeiros não responde, o monitor para de insistir: espera cada vez mais e só testa se a porta abre.
// Um bloqueio de IP costuma aparecer como timeout, igual a um site fora do ar; por isso uma falha longa, com a internet
// funcionando, passa a ser tratada como provável bloqueio.
const net = require("node:net");

const MIN = 60000;
const FALHAS_PARA_ESPERAR = 3;
const UMA_HORA = 60 * MIN;
const ESPERAS = { fora: [1, 2, 5, 10, 15], "sem-internet": [1, 2, 5, 10, 15], bloqueio: [30, 45, 60] };
const CODIGOS_DE_REDE = new Set(["ECONNREFUSED", "ETIMEDOUT", "ECONNRESET", "EHOSTUNREACH", "ENETUNREACH", "ENOTFOUND", "EAI_AGAIN",
    "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_SOCKET", "UND_ERR_HEADERS_TIMEOUT", "UND_ERR_BODY_TIMEOUT"]);

const respondeuStatus = (erro) => Number(/O site respondeu (\d{3})/.exec(erro.message)?.[1]) || 0;

// Devolve "bloqueio", "fora", "sem-internet" ou null (erro nosso, como o formato do site ter mudado: não espera).
async function diagnosticar(erro, { internet }) {
    const status = respondeuStatus(erro);
    if (status === 403 || status === 429) return "bloqueio";
    const deRede = status >= 500 || CODIGOS_DE_REDE.has(erro.cause?.code) || /TimeoutError|AbortError/.test(erro.name) ||
        /fetch failed/.test(erro.message);
    if (!deRede) return null;
    return (await internet()) ? "fora" : "sem-internet";
}

// null enquanto o ritmo normal vale (menos de 3 falhas seguidas ou erro que não é de conexão).
function esperaAposFalhas(falhas, motivo) {
    if (!motivo || falhas < FALHAS_PARA_ESPERAR) return null;
    const degraus = ESPERAS[motivo];
    return degraus[Math.min(falhas - FALHAS_PARA_ESPERAR, degraus.length - 1)] * MIN;
}

const TEXTOS = {
    fora: "o site dos Bombeiros não responde (fora do ar ou bloqueio)",
    bloqueio: "provável bloqueio do nosso IP pelo site dos Bombeiros",
    "sem-internet": "sem conexão com a internet",
};

function criarSonda({ internet, portaAberta, agora = Date.now }) {
    let falhas = 0;
    let desde = null;
    let motivo = null;
    let espera = null;

    return {
        async aposFalha(erro) {
            let achado = await diagnosticar(erro, { internet });
            if (!achado) return { espera: null, motivo: null };
            desde ??= agora();
            falhas++;
            // Falha longa com a internet funcionando: o mais provável é bloqueio de IP.
            if (achado === "fora" && agora() - desde >= UMA_HORA) achado = "bloqueio";
            motivo = achado;
            espera = esperaAposFalhas(falhas, motivo);
            if (!espera) return { espera: null, motivo: null };
            const minutos = Math.round(espera / MIN);
            return { espera, motivo, texto: `${TEXTOS[motivo]}. Nova verificação em ${minutos} min, sem consultar a grade até lá.` };
        },
        // Em espera, antes de cada ciclo só vê se a porta abre; fechada, a espera aumenta.
        async podeConsultar() {
            if (!this.emEspera()) return true;
            if (await portaAberta()) return true;
            falhas++;
            espera = esperaAposFalhas(falhas, motivo);
            return false;
        },
        espera: () => espera,
        emEspera: () => espera !== null,
        sucesso() {
            falhas = 0; desde = null; motivo = null; espera = null;
        },
    };
}

// Abrir a conexão TCP é o teste mais leve: não envia nenhuma requisição ao site.
const abrirPorta = (host, porta, ms = 8000) => new Promise((resolve) => {
    const socket = net.connect({ host, port: porta, timeout: ms });
    socket.once("connect", () => (socket.destroy(), resolve(true)));
    socket.once("timeout", () => (socket.destroy(), resolve(false)));
    socket.once("error", () => resolve(false));
});

module.exports = { diagnosticar, esperaAposFalhas, criarSonda, abrirPorta };
