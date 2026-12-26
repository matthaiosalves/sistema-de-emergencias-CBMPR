// Painel web: serve a página e empurra o andamento do ETL em tempo real (SSE).
const http = require("http");
const fs = require("fs");
const path = require("path");
const { criarLocalizador, MUNICIPIOS } = require("./local");

const PASTA = path.join(__dirname, "..", "public");
const ARQUIVOS = {
    "/": ["index.html", "text/html"],
    "/app.js": ["app.js", "text/javascript"],
    "/graficos.js": ["graficos.js", "text/javascript"],
    "/relatorio.js": ["relatorio.js", "text/javascript"],
    "/mapa.js": ["mapa.js", "text/javascript"],
    "/analise.js": ["analise.js", "text/javascript"],
    "/batalhoes.js": ["batalhoes.js", "text/javascript"],
    "/modelos.js": ["modelos.js", "text/javascript"],
    "/configuracao.js": ["configuracao.js", "text/javascript"],
    "/clima.js": ["clima.js", "text/javascript"],
    "/normal.js": ["normal.js", "text/javascript"],
    "/passando.js": ["passando.js", "text/javascript"],
    "/carregando.js": ["carregando.js", "text/javascript"],
    "/alertas.js": ["alertas.js", "text/javascript"],
    "/icones/whatsapp.svg": ["icones/whatsapp.svg", "image/svg+xml"],
    "/icones/waze.svg": ["icones/waze.svg", "image/svg+xml"],
    "/icones/googlemaps.svg": ["icones/googlemaps.svg", "image/svg+xml"],
    "/batalhoes.json": ["batalhoes.json", "application/json"],
    "/style.css": ["style.css", "text/css"],
    "/emblema.svg": ["emblema.svg", "image/svg+xml"],
    "/viatura.svg": ["viatura.svg", "image/svg+xml"],
};
const BIBLIOTECAS = {
    "/vendor/jspdf.js": ["jspdf/dist/jspdf.umd.min.js", "text/javascript"],
    "/vendor/autotable.js": ["jspdf-autotable", "text/javascript", "jspdf.plugin.autotable.min.js"],
    "/vendor/echarts.js": ["echarts/dist/echarts.min.js", "text/javascript"],
    "/vendor/leaflet.js": ["leaflet/dist/leaflet.js", "text/javascript"],
    "/vendor/leaflet.css": ["leaflet/dist/leaflet.css", "text/css"],
};
const GRAVIDADES = [
    [/óbito|obito/i, "Óbito"],
    [/grave/i, "Grave"],
    [/moderad/i, "Moderado"],
    [/leve/i, "Leve"],
];
const SEGURANCA = {
    "content-security-policy": "default-src 'self'; img-src 'self' data: https://tile.openstreetmap.org",
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
};

// Não expõe iniciais nem idade das vítimas: só a quantidade e a maior gravidade.
function resumirVitimas(texto) {
    if (!texto) return { total: 0, gravidade: "" };
    return {
        total: texto.split(";").length,
        gravidade: GRAVIDADES.find(([padrao]) => padrao.test(texto))?.[1] || "",
    };
}

const publicar = ({ registro, obm, dataHora, municipio, endereco, natureza, vitimas, veiculos, atualizadaEm }) => ({
    registro, obm, dataHora, municipio, endereco, natureza, veiculos, atualizadaEm,
    vitimas: resumirVitimas(vitimas),
});

function criarPainel({ intervaloMs, simulacao = false, atualizarAgora = () => {}, esperaMinimaMs = 15000, pastaLocal = path.join(PASTA, "local"), localizar = criarLocalizador(), descobrirBairros = false, analise, modelos, hoje, configuracao, clima }) {
    const clientes = new Set();
    const parada = () => ({ status: "aguardando" });
    const etapasParadas = () => ({ extrair: parada(), transformar: parada(), carregar: parada() });
    const estado = { intervaloMs, simulacao, proximaEm: null, etapas: etapasParadas(), execucoes: [], enviadas: 0 };
    let ocorrencias = null;
    // Bairro de cada endereço, descoberto pelo mapa e guardado aqui; "" é "já perguntei e não há".
    const bairros = new Map();
    const chaveLocal = (o) => `${o.endereco}|${o.municipio}`;
    const comBairro = (o) => ({ ...o, bairro: bairros.get(chaveLocal(o)) || "" });
    const guardarBairro = (o, local) => {
        if (bairros.size > 5000) bairros.delete(bairros.keys().next().value);
        bairros.set(chaveLocal(o), local?.preciso && local.bairro ? local.bairro : "");
    };
    let buscandoBairros = false;
    // Um endereço de cada vez, para respeitar a espera do serviço e não atrasar quem abre os detalhes;
    // a lista é reenviada a cada lote e no fim.
    async function buscarBairros() {
        if (!descobrirBairros || buscandoBairros) return;
        buscandoBairros = true;
        let sujo = 0;
        try {
            for (;;) {
                const o = ocorrencias?.find((x) => !bairros.has(chaveLocal(x)));
                if (!o) break;
                guardarBairro(o, await Promise.resolve(localizar(o)).catch(() => null));
                if (++sujo % 10 === 0) {
                    ocorrencias = ocorrencias.map((x) => comBairro(x));
                    transmitir("ocorrencias", ocorrencias);
                }
            }
        } finally {
            buscandoBairros = false;
            if (sujo && ocorrencias) {
                ocorrencias = ocorrencias.map((x) => comBairro(x));
                transmitir("ocorrencias", ocorrencias);
            }
        }
    }
    let atual = null;
    let ultimoPedido = 0;

    const evento = (nome, dados) => `event: ${nome}\ndata: ${JSON.stringify(dados)}\n\n`;
    const transmitir = (nome, dados) => {
        for (const cliente of clientes) cliente.write(evento(nome, dados));
    };

    const monitor = {
        iniciarCiclo() {
            atual = { inicio: Date.now(), extraidas: 0, novas: 0, enviadas: 0 };
            estado.etapas = etapasParadas();
            estado.proximaEm = null;
            transmitir("estado", estado);
        },
        etapa(nome, { ocorrencias: lista, ...dados }) {
            estado.etapas[nome] = dados;
            if (nome === "extrair" && lista) {
                atual.extraidas = lista.length;
                ocorrencias = lista.map((o) => comBairro(publicar(o)));
                transmitir("ocorrencias", ocorrencias);
                buscarBairros();
            }
            if (nome === "transformar") atual.novas = dados.total ?? 0;
            if (nome === "carregar" && dados.status === "ok") {
                atual.enviadas = dados.total;
                estado.enviadas += dados.total;
            }
            transmitir("estado", estado);
        },
        terminarCiclo(erro) {
            if (erro) {
                for (const etapa of Object.values(estado.etapas)) {
                    if (etapa.status === "rodando") etapa.status = "erro";
                }
            }
            estado.execucoes.unshift({ ...atual, ms: Date.now() - atual.inicio, erro: erro?.message || null });
            estado.execucoes.length = Math.min(estado.execucoes.length, 30);
            transmitir("estado", estado);
        },
        // Muda o que o painel mostra do monitor (modo simulação e intervalo) sem reiniciar.
        configurar({ simulacao: novaSimulacao, intervaloMs: novoIntervalo, parada }) {
            if (parada !== undefined) estado.parada = parada;
            if (novaSimulacao !== undefined) estado.simulacao = novaSimulacao;
            if (novoIntervalo !== undefined) estado.intervaloMs = novoIntervalo;
            transmitir("estado", estado);
        },
        agendado(instante) {
            estado.proximaEm = instante;
            transmitir("estado", estado);
        },
    };

    const servidor = http.createServer((req, res) => {
        const responder = (status, tipo, corpo) => {
            // no-cache: o navegador confere a versão nova a cada recarregamento, sem precisar de Ctrl+F5.
            res.writeHead(status, { ...SEGURANCA, "content-type": `${tipo}; charset=utf-8`, "cache-control": "no-cache" });
            res.end(corpo);
        };
        // Só aceita acesso pelo endereço local, o que também barra DNS rebinding.
        if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host || "")) {
            return responder(403, "text/plain", "Acesso negado.");
        }
        const caminho = req.url.split("?")[0];

        if (req.method === "GET" && caminho === "/eventos") {
            res.writeHead(200, { ...SEGURANCA, "content-type": "text/event-stream", "cache-control": "no-store" });
            res.write("retry: 3000\n\n" + evento("estado", estado));
            if (ocorrencias) res.write(evento("ocorrencias", ocorrencias));
            clientes.add(res);
            req.on("close", () => clientes.delete(res));
            return;
        }
        if (req.method === "POST" && caminho === "/api/atualizar") {
            // O cabeçalho próprio impede que outro site dispare consultas pelo navegador.
            if (req.headers["x-painel"] !== "1") return responder(403, "text/plain", "Acesso negado.");
            if (Date.now() - ultimoPedido < esperaMinimaMs) return responder(429, "text/plain", "Aguarde um pouco.");
            ultimoPedido = Date.now();
            atualizarAgora();
            return responder(202, "text/plain", "ok");
        }
        // Brasão opcional, guardado só neste computador; sem ele, vale o emblema próprio.
        if (req.method === "GET" && caminho === "/brasao") {
            const local = path.join(pastaLocal, "brasao.png");
            return fs.existsSync(local)
                ? responder(200, "image/png", fs.readFileSync(local))
                : responder(200, "image/svg+xml", fs.readFileSync(path.join(PASTA, "emblema.svg")));
        }
        if (req.method === "GET" && Object.hasOwn(BIBLIOTECAS, caminho)) {
            const [modulo, tipo, vizinho] = BIBLIOTECAS[caminho];
            // Alguns pacotes só exportam a entrada: o arquivo do navegador fica ao lado dela.
            const entrada = require.resolve(modulo);
            return responder(200, tipo, fs.readFileSync(vizinho ? path.join(path.dirname(entrada), vizinho) : entrada));
        }
        if (req.method === "GET" && caminho === "/api/municipios") {
            return responder(200, "application/json", JSON.stringify(MUNICIPIOS));
        }
        if (req.method === "GET" && caminho === "/api/analise") {
            if (req.headers["x-painel"] !== "1") return responder(403, "text/plain", "Acesso negado.");
            if (!analise) return responder(404, "text/plain", "Sem banco de dados.");
            const municipio = new URL(req.url, "http://localhost").searchParams.get("municipio") || "";
            analise(municipio).then(
                (resultado) => responder(200, "application/json", JSON.stringify(resultado)),
                (erro) => {
                    console.error(`Análise: ${erro.message || erro.code}`);
                    responder(502, "text/plain", "Falha ao analisar.");
                },
            );
            return;
        }
        if (caminho === "/api/configuracao" || caminho === "/api/configuracao/testar") {
            // Muda segredos e o ritmo das consultas: só com o cabeçalho próprio, que outro site não consegue enviar.
            if (req.headers["x-painel"] !== "1") return responder(403, "text/plain", "Acesso negado.");
            if (!configuracao) return responder(404, "text/plain", "Configuração indisponível.");
            const json = (status, corpo) => responder(status, "application/json", JSON.stringify(corpo));
            const falhar = (erro) => json(erro.status || 502, { erro: erro.message });
            if (req.method === "GET" && caminho === "/api/configuracao") return json(200, configuracao.ler());
            if (req.method === "POST" && caminho === "/api/configuracao/testar") {
                Promise.resolve().then(() => configuracao.testar()).then(() => json(200, { ok: true }), falhar);
                return;
            }
            if (req.method === "PUT" && caminho === "/api/configuracao") {
                let corpo = "";
                req.on("data", (pedaco) => {
                    corpo += pedaco;
                    if (corpo.length > 4096) req.destroy();
                });
                req.on("end", () => {
                    try {
                        json(200, configuracao.salvar(JSON.parse(corpo || "{}")));
                    } catch (erro) {
                        falhar(erro instanceof SyntaxError ? Object.assign(new Error("Pedido inválido."), { status: 400 }) : erro);
                    }
                });
                return;
            }
        }
        if (req.method === "GET" && caminho === "/api/clima") {
            if (req.headers["x-painel"] !== "1") return responder(403, "text/plain", "Acesso negado.");
            if (!clima) return responder(404, "text/plain", "Clima indisponível.");
            const municipio = new URL(req.url, "http://localhost").searchParams.get("municipio") || "";
            clima(municipio).then(
                (resultado) => responder(200, "application/json", JSON.stringify(resultado)),
                (erro) => responder(erro.status || 502, "text/plain", erro.message || "Falha ao ler o clima."),
            );
            return;
        }
        if (req.method === "GET" && caminho === "/api/hoje") {
            if (req.headers["x-painel"] !== "1") return responder(403, "text/plain", "Acesso negado.");
            if (!hoje) return responder(404, "text/plain", "Sem banco de dados.");
            const municipio = new URL(req.url, "http://localhost").searchParams.get("municipio") || "";
            hoje(municipio).then(
                (resultado) => responder(200, "application/json", JSON.stringify(resultado)),
                (erro) => {
                    console.error(`Hoje: ${erro.message || erro.code}`);
                    responder(502, "text/plain", "Falha ao ler o dia de hoje.");
                },
            );
            return;
        }
        if (req.method === "GET" && caminho === "/api/modelos") {
            if (req.headers["x-painel"] !== "1") return responder(403, "text/plain", "Acesso negado.");
            const nome = new URL(req.url, "http://localhost").searchParams.get("nome");
            if (!modelos || !["previsao", "cobertura"].includes(nome)) return responder(404, "text/plain", "Não encontrado.");
            modelos(nome).then(
                (dados) => (dados ? responder(200, "application/json", JSON.stringify(dados)) : responder(404, "text/plain", "Ainda não calculado.")),
                (erro) => {
                    console.error(`Modelos: ${erro.message || erro.code}`);
                    responder(502, "text/plain", "Falha ao ler os modelos.");
                },
            );
            return;
        }
        if (req.method === "GET" && caminho === "/api/local") {
            if (req.headers["x-painel"] !== "1") return responder(403, "text/plain", "Acesso negado.");
            // Só localiza ocorrências que estão no painel; não serve como consulta aberta.
            const registro = new URL(req.url, "http://localhost").searchParams.get("registro");
            const ocorrencia = ocorrencias?.find((o) => o.registro === registro);
            if (!ocorrencia) return responder(404, "text/plain", "Não encontrado.");
            localizar(ocorrencia).then(
                (local) => {
                    if (!local) return responder(404, "text/plain", "Não encontrado.");
                    if (descobrirBairros && !bairros.has(chaveLocal(ocorrencia))) guardarBairro(ocorrencia, local);
                    return responder(200, "application/json", JSON.stringify(local));
                },
                () => responder(502, "text/plain", "Falha ao localizar."),
            );
            return;
        }
        const arquivo = req.method === "GET" && Object.hasOwn(ARQUIVOS, caminho) && ARQUIVOS[caminho];
        if (!arquivo) return responder(404, "text/plain", "Não encontrado.");
        return responder(200, arquivo[1], fs.readFileSync(path.join(PASTA, arquivo[0])));
    });

    // Mantém a conexão viva enquanto não há novidade.
    setInterval(() => clientes.forEach((c) => c.write(": ping\n\n")), 25000).unref();

    return { ...monitor, servidor };
}

module.exports = { criarPainel, resumirVitimas };
