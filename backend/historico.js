// Uso: node historico.js --de 2025-01-01 --ate 2025-01-31
const { carregarConfig } = require("./src/config");
const { buscarDia } = require("./src/coletor");
const { criarBanco } = require("./src/banco");
const { datasEntre, carregarHistorico } = require("./src/historico");

const argumento = (nome) => {
    const posicao = process.argv.indexOf(`--${nome}`);
    return posicao < 0 ? undefined : process.argv[posicao + 1];
};

(async () => {
    const config = carregarConfig();
    if (!config.bancoUrl) throw new Error("Defina DATABASE_URL para carregar o histórico.");
    const datas = datasEntre(argumento("de"), argumento("ate"));
    const banco = criarBanco(config.bancoUrl);
    try {
        await carregarHistorico({
            datas,
            hoje: new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date()),
            buscar: buscarDia,
            banco,
            pausaMs: 5000,
            esperar: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
        });
    } finally {
        await banco.fechar();
    }
})().catch((erro) => {
    console.error(`Falha: ${erro.message || erro.code}. Rode de novo para continuar de onde parou.`);
    process.exitCode = 1;
});
