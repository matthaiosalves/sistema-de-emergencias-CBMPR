// Grava um vídeo de demonstração do painel, com dados fictícios, legendas e narração.
// Uso: node demo/gravar.js [pasta de saída]   (precisa de Chrome, ffmpeg e do Python de modelos/.venv)
const { chromium } = require("playwright");
const { spawnSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { criarPainel } = require("../src/painel");
const { analisar } = require("../src/analise");
const { abrirConfiguracao } = require("../src/configuracao");
const modelosBase = require("../test/fixtures/modelos");
const dados = require("./dados");
const ROTEIRO = require("./roteiro");

const SAIDA = path.resolve(process.argv[2] || path.join(__dirname, "..", "..", "docs", "video"));
const TEMP = fs.mkdtempSync(path.join(os.tmpdir(), "demo-painel-"));
const PYTHON = path.join(__dirname, "..", "..", "modelos", ".venv", "Scripts", "python.exe");
const VOZ = process.env.VOZ || "pt-BR-FranciscaNeural";
fs.mkdirSync(SAIDA, { recursive: true });

const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
const executar = (cmd, args) => {
    const r = spawnSync(cmd, args, { encoding: "utf8" });
    if (r.status !== 0) throw new Error(`${cmd} falhou: ${r.stderr || r.stdout}`);
    return r.stdout;
};
const duracao = (arquivo) => Number(executar("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", arquivo]));

// Narração: voz neural (só o texto do roteiro vai ao serviço) e, se falhar, a voz Maria do Windows.
function narrar(texto, i) {
    const mp3 = path.join(TEMP, `fala${i}.mp3`);
    const r = spawnSync(PYTHON, ["-m", "edge_tts", "--voice", VOZ, "--rate=-4%", "--text", texto, "--write-media", mp3], { encoding: "utf8" });
    if (r.status === 0 && fs.existsSync(mp3)) return mp3;
    const wav = path.join(TEMP, `fala${i}.wav`);
    const script = `Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.SelectVoice('Microsoft Maria Desktop'); $s.SetOutputToWaveFile('${wav}'); $s.Speak($env:TEXTO); $s.Dispose()`;
    spawnSync("powershell", ["-NoProfile", "-Command", script], { env: { ...process.env, TEXTO: texto } });
    return wav;
}

// Datas das fixtures de modelos deslocadas para os dias de hoje.
function modelosDeHoje(hoje) {
    const delta = Math.round((hoje - new Date("2026-03-02T00:00:00Z")) / 86400000);
    return JSON.parse(JSON.stringify(modelosBase), (chave, valor) => typeof valor === "string" && /^20\d\d-\d\d-\d\d/.test(valor)
        ? new Date(new Date(valor.slice(0, 10) + "T00:00:00Z").getTime() + delta * 86400000).toISOString().slice(0, 10) + valor.slice(10) : valor);
}

(async () => {
    const agora = new Date();
    const hoje = new Date(Date.UTC(agora.getFullYear(), agora.getMonth(), agora.getDate()));
    const hojeISO = hoje.toISOString().slice(0, 10);
    const historico = dados.historico(400, hoje);
    const modelos = modelosDeHoje(hoje);
    const lista = dados.ocorrencias(agora);
    const clima = dados.climaDe(hoje);

    const configuracao = abrirConfiguracao({ arquivo: path.join(TEMP, "configuracao.json"), padrao: { webhook: "", intervaloS: 60 } });
    const painel = criarPainel({
        configuracao: { ler: () => configuracao.publico(), salvar: (p) => configuracao.salvar(p), testar: async () => {} },
        intervaloMs: 60000, atualizarAgora: () => {}, simulacao: true,
        modelos: async (nome) => modelos[nome],
        hoje: async (municipio) => {
            const horas = Array.from({ length: 24 }, (_, h) => (h >= agora.getHours() ? 0 : municipio ? 2 : 14));
            return { dia: hojeISO, hora: agora.getHours(), minuto: agora.getMinutes(), horas, total: horas.reduce((s, n) => s + n, 0) };
        },
        clima: async (municipio) => clima(municipio),
        analise: async (municipio) => analisar(historico, { hoje: hojeISO, municipio, minimoGraves: 5 }),
        localizar: async (o) => ({ lat: -25.43 + (o.registro.charCodeAt(7) % 10) * 0.01, lon: -49.27 + (o.registro.charCodeAt(6) % 10) * 0.01, preciso: true }),
    });
    const publicar = (l) => {
        painel.iniciarCiclo();
        painel.etapa("extrair", { status: "ok", total: l.length, ms: 3200, ocorrencias: l });
        painel.etapa("transformar", { status: "ok", total: 3, ms: 4 });
        painel.etapa("carregar", { status: "ok", total: 3, ms: 2 });
        painel.terminarCiclo();
        painel.agendado(Date.now() + 52000);
    };
    await new Promise((r) => painel.servidor.listen(0, "127.0.0.1", r));
    const endereco = `http://127.0.0.1:${painel.servidor.address().port}`;
    publicar(lista);

    console.log("Gerando a narração...");
    const falas = ROTEIRO.map((c, i) => { const arquivo = narrar(c.fala, i); return { arquivo, segundos: duracao(arquivo) }; });

    console.log("Gravando a tela...");
    const navegador = await chromium.launch({ channel: "chrome" });
    const contexto = await navegador.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir: TEMP, size: { width: 1280, height: 720 } }, bypassCSP: true, locale: "pt-BR" });
    const inicioVideo = Date.now();
    const page = await contexto.newPage();
    await page.addInitScript(() => {
        // Cursor e legenda desenhados na própria página, porque o vídeo não grava o ponteiro do mouse.
        addEventListener("DOMContentLoaded", () => {
            const cursor = document.createElement("div");
            cursor.id = "demo-cursor";
            cursor.style.cssText = "position:fixed;z-index:2147483647;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:rgba(242,183,5,.85);border:2px solid #fff;box-shadow:0 0 10px rgba(0,0,0,.5);pointer-events:none;left:-50px;top:-50px;transition:transform .12s";
            const legenda = document.createElement("div");
            legenda.id = "demo-legenda";
            legenda.style.cssText = "position:fixed;z-index:2147483646;left:50%;bottom:22px;transform:translateX(-50%);max-width:82%;padding:10px 18px;border-radius:12px;background:rgba(10,10,14,.82);color:#fff;font:600 21px/1.35 system-ui,sans-serif;text-align:center;pointer-events:none;display:none";
            document.body.append(cursor, legenda);
            addEventListener("mousemove", (e) => { cursor.style.left = e.clientX + "px"; cursor.style.top = e.clientY + "px"; }, true);
            addEventListener("mousedown", () => { cursor.style.transform = "scale(.7)"; }, true);
            addEventListener("mouseup", () => { cursor.style.transform = ""; }, true);
        });
        window.__legenda = (texto) => { const l = document.getElementById("demo-legenda"); if (!l) return; l.textContent = texto; l.style.display = texto ? "block" : "none"; };
    });
    // A conexão do painel demora um pouco, para a tela de carregando poder ser vista.
    await page.route("**/eventos", async (rota) => { await pausa(ROTEIRO[0].segurarConexaoMs || 0); await rota.continue().catch(() => {}); });

    const ajuda = {
        page, pausa, endereco, publicar, lista, agora,
    };
    ajuda.ir = async (alvo, passos = 28) => {
        const caixa = await alvo.boundingBox();
        await page.mouse.move(caixa.x + caixa.width / 2, caixa.y + caixa.height / 2, { steps: passos });
    };
    ajuda.clicar = async (alvo) => { await ajuda.ir(alvo); await pausa(250); await alvo.click(); };

    const marcas = [];
    for (let i = 0; i < ROTEIRO.length; i++) {
        const inicio = Date.now() - inicioVideo;
        marcas.push(inicio);
        const fim = Date.now() + falas[i].segundos * 1000 + 600;
        await page.evaluate((t) => window.__legenda && window.__legenda(t), ROTEIRO[i].legenda || ROTEIRO[i].fala).catch(() => {});
        const primeira = i === 0;
        if (primeira) await page.goto(endereco);
        await ROTEIRO[i].acao(ajuda);
        const resto = fim - Date.now();
        if (resto > 0) await pausa(resto);
    }
    await page.evaluate(() => window.__legenda && window.__legenda("")).catch(() => {});
    await pausa(400);
    const caminhoVideo = await page.video().path();
    await contexto.close();
    await navegador.close();
    painel.servidor.closeAllConnections();
    painel.servidor.close();

    console.log("Montando o vídeo...");
    const bruto = caminhoVideo;
    const corte = Math.max(0, marcas[0] / 1000 - 0.2);
    const entradas = ["-ss", String(corte), "-i", bruto];
    const filtros = [];
    falas.forEach((f, i) => { entradas.push("-i", f.arquivo); filtros.push(`[${i + 1}:a]adelay=${Math.round(marcas[i] - corte * 1000)}|${Math.round(marcas[i] - corte * 1000)}[a${i}]`); });
    const mix = `${falas.map((_, i) => `[a${i}]`).join("")}amix=inputs=${falas.length}:normalize=0[som]`;
    const mp4 = path.join(SAIDA, "demo-painel.mp4");
    executar("ffmpeg", ["-y", ...entradas, "-filter_complex", `${filtros.join(";")};${mix}`, "-map", "0:v", "-map", "[som]", "-c:v", "libx264", "-preset", "medium", "-crf", "24",
        "-pix_fmt", "yuv420p", "-r", "30", "-c:a", "aac", "-b:a", "128k", "-shortest", mp4]);
    console.log("Vídeo:", mp4, `(${(fs.statSync(mp4).size / 1048576).toFixed(1)} MB)`);

    // GIF curto para o README: as primeiras cenas, sem som, com paleta própria para ficar leve.
    // Na pasta padrão, o GIF vai para docs/imagens (onde o README o procura); com uma pasta escolhida, fica junto do MP4.
    const pastaGif = process.argv[2] ? SAIDA : path.join(SAIDA, "..", "imagens");
    fs.mkdirSync(pastaGif, { recursive: true });
    const gif = path.join(pastaGif, "demo-painel.gif");
    const segundosGif = Number(process.env.GIF_SEGUNDOS || 28);
    const inicioGif = Number(process.env.GIF_INICIO || 6);
    executar("ffmpeg", ["-y", "-ss", String(inicioGif), "-t", String(segundosGif), "-i", mp4, "-vf", "fps=10,scale=800:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=bayer:bayer_scale=4", gif]);
    console.log("GIF:", gif, `(${(fs.statSync(gif).size / 1048576).toFixed(1)} MB)`);
    fs.rmSync(TEMP, { recursive: true, force: true });
})().catch((erro) => { console.error(erro); process.exit(1); });
