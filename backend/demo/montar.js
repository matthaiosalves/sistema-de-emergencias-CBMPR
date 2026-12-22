// Monta o painel da demonstração com dados fictícios (usado pelo vídeo e pelas capturas do README).
const path = require("path");
const { criarPainel } = require("../src/painel");
const { analisar } = require("../src/analise");
const { abrirConfiguracao } = require("../src/configuracao");
const modelosBase = require("../test/fixtures/modelos");
const dados = require("./dados");
const cobertura = require("./cobertura");

// Datas das fixtures de modelos deslocadas para os dias de hoje.
function modelosDeHoje(hoje) {
    const delta = Math.round((hoje - new Date("2026-03-02T00:00:00Z")) / 86400000);
    return JSON.parse(JSON.stringify(modelosBase), (chave, valor) => typeof valor === "string" && /^20\d\d-\d\d-\d\d/.test(valor)
        ? new Date(new Date(valor.slice(0, 10) + "T00:00:00Z").getTime() + delta * 86400000).toISOString().slice(0, 10) + valor.slice(10) : valor);
}

async function montar(TEMP) {
    const agora = new Date();
    const hoje = new Date(Date.UTC(agora.getFullYear(), agora.getMonth(), agora.getDate()));
    const hojeISO = hoje.toISOString().slice(0, 10);
    const historico = dados.historico(400, hoje);
    const modelos = modelosDeHoje(hoje);
    modelos.cobertura = cobertura.montar();
    const lista = dados.ocorrencias(agora);
    const clima = dados.climaDe(hoje);

    const configuracao = abrirConfiguracao({ arquivo: path.join(TEMP, "configuracao.json"), padrao: { webhook: "", intervaloS: 60 } });
    const painel = criarPainel({
        configuracao: { ler: () => configuracao.publico(), salvar: (p) => configuracao.salvar(p), testar: async () => {} },
        pastaLocal: path.join(TEMP, "sem-brasao"), intervaloMs: 60000, atualizarAgora: () => {}, simulacao: true,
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
    return { painel, publicar, endereco, lista, agora, hojeISO };
}

module.exports = { montar };
