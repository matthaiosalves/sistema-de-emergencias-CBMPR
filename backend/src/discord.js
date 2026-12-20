const LIMITE_DESCRICAO = 2000;

const coluna = (texto, largura) => texto.replace(/`/g, "'").slice(0, largura).padEnd(largura);

const linhaTabela = ([registro, municipio, endereco, natureza, dataHora]) =>
    [coluna(registro, 14), coluna(municipio, 16), coluna(endereco, 30), coluna(natureza, 24), dataHora].join(" | ") + "\n";

const CABECALHO =
    "```\n" +
    linhaTabela(["Registro", "Município", "Endereço", "Natureza", "Data/Hora"]) +
    [14, 16, 30, 24, 16].map((largura) => "-".repeat(largura)).join("-|-") +
    "\n";

// Divide as ocorrências em blocos que cabem no limite, repetindo o cabeçalho em cada um.
function montarMensagens(ocorrencias) {
    const mensagens = [];
    let atual = null;

    for (const o of ocorrencias) {
        const linha = linhaTabela([o.registro, o.municipio, o.endereco, o.natureza, o.dataHora]);
        if (!atual || atual.texto.length + linha.length + 3 > LIMITE_DESCRICAO) {
            atual = { texto: CABECALHO, registros: [] };
            mensagens.push(atual);
        }
        atual.texto += linha;
        atual.registros.push(o.registro);
    }

    return mensagens.map(({ texto, registros }) => ({ texto: texto + "```", registros }));
}

const esperar = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function enviarMensagem(webhook, texto, { fetchFn = fetch, esperarFn = esperar, tentativas = 4 } = {}) {
    const corpo = JSON.stringify({
        username: "Monitoramento Bombeiros",
        embeds: [{ title: "🚨 Relatório de Ocorrências 🚒", description: texto, color: 16711680 }],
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
