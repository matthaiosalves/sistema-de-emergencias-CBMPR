const LIMITE_DESCRICAO = 2000;

// Ícone conforme o começo da natureza informada pelo site.
const ICONES = [
    [/^inc[êe]ndio/i, "🔥"],
    [/^acidente/i, "🚗"],
    [/^aph/i, "🚑"],
    [/^busca|salvamento/i, "🛟"],
];

// O texto vem do site: neutraliza o que o Discord leria como formatação ou link.
const escapar = (texto) => texto.replace(/[\\`*_~|<>\[\]()#]/g, "\\$&");

function bloco(o) {
    const icone = ICONES.find(([padrao]) => padrao.test(o.natureza))?.[1] || "🚨";
    return (
        `${icone} **${escapar(o.natureza)}**\n` +
        `📍 ${escapar(o.endereco)} — **${escapar(o.municipio)}**\n` +
        `🕐 ${o.dataHora} · ${escapar(o.registro)}`
    );
}

// Agrupa as ocorrências em mensagens que cabem no limite, sem cortar nenhuma ao meio.
function montarMensagens(ocorrencias) {
    const mensagens = [];
    let atual = null;

    for (const o of ocorrencias) {
        const texto = bloco(o).slice(0, LIMITE_DESCRICAO);
        if (!atual || atual.texto.length + texto.length + 2 > LIMITE_DESCRICAO) {
            atual = { texto, registros: [] };
            mensagens.push(atual);
        } else {
            atual.texto += "\n\n" + texto;
        }
        atual.registros.push(o.registro);
    }

    return mensagens;
}

const esperar = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function enviarMensagem(webhook, texto, { fetchFn = fetch, esperarFn = esperar, tentativas = 4, titulo = "🚨 Relatório de Ocorrências 🚒", cor = 16711680 } = {}) {
    const corpo = JSON.stringify({
        username: "Monitoramento Bombeiros",
        embeds: [{ title: titulo, description: texto, color: cor }],
    });

    for (let tentativa = 1; ; tentativa++) {
        const resposta = await fetchFn(webhook, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: corpo,
            signal: AbortSignal.timeout(30000),
        });
        if (resposta.ok) return;
        if (resposta.status !== 429 || tentativa >= tentativas) {
            throw new Error(`O Discord respondeu ${resposta.status}.`);
        }
        // Limite de envio do Discord: espera o tempo pedido e tenta de novo.
        const { retry_after: segundos = 1 } = await resposta.json().catch(() => ({}));
        await esperarFn(Math.ceil(segundos * 1000));
    }
}

module.exports = { montarMensagens, enviarMensagem, LIMITE_DESCRICAO };
