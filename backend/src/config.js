const fs = require("fs");
const path = require("path");

const RAIZ = path.join(__dirname, "..");

function inteiro(valor, padrao, minimo) {
    const numero = Number.parseInt(valor, 10);
    return Number.isNaN(numero) ? padrao : Math.max(numero, minimo);
}

function lerConfig(env) {
    const webhook = (env.DISCORD_WEBHOOK_URL || "").trim();
    if (webhook && !webhook.startsWith("https://")) {
        throw new Error("DISCORD_WEBHOOK_URL precisa começar com https://");
    }

    return {
        webhook,
        bancoUrl: (env.DATABASE_URL || "").trim(),
        porta: inteiro(env.PORTA, 8787, 1),
        host: env.HOST || "127.0.0.1",
        intervaloMs: inteiro(env.INTERVALO_SEGUNDOS, 90, 10) * 1000,
        enviarAoIniciar: inteiro(env.ENVIAR_AO_INICIAR, 10, 0),
        municipios: (env.MUNICIPIOS || "").split(",").map((m) => m.trim()).filter(Boolean),
        arquivoEstado: env.ARQUIVO_ESTADO || path.join(RAIZ, "estado.json"),
    };
}

function carregarConfig() {
    const arquivoEnv = path.join(RAIZ, ".env");
    if (fs.existsSync(arquivoEnv)) process.loadEnvFile(arquivoEnv);
    return lerConfig(process.env);
}

module.exports = { lerConfig, carregarConfig };
