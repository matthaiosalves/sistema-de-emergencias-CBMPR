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
    const deslocar = (texto) => new Date(new Date(texto.slice(0, 10) + "T00:00:00Z").getTime() + delta * 86400000).toISOString().slice(0, 10) + texto.slice(10);
    return JSON.parse(JSON.stringify(modelosBase), (chave, valor) => {
        if (typeof valor === "string" && /^20\d\d-\d\d-\d\d/.test(valor)) return deslocar(valor);
        // Também as datas que são chaves (por exemplo, o total por tipo em cada dia).
        if (valor && typeof valor === "object" && !Array.isArray(valor) && Object.keys(valor).some((k) => /^20\d\d-\d\d-\d\d$/.test(k))) {
            return Object.fromEntries(Object.entries(valor).map(([k, v]) => [/^20\d\d-\d\d-\d\d$/.test(k) ? deslocar(k) : k, v]));
        }
        return valor;
    });
}

async function montar(TEMP) {
    const agora = new Date();
    const hoje = new Date(Date.UTC(agora.getFullYear(), agora.getMonth(), agora.getDate()));
    const hojeISO = hoje.toISOString().slice(0, 10);
    const historico = dados.historico(400, hoje);
    const modelos = modelosDeHoje(hoje);
    modelos.cobertura = cobertura.montar();
    // O dia da semana citado na explicação do dia passado acompanha a data deslocada.
    const semana = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
    for (const [dia, p] of Object.entries(modelos.previsao.passado)) {
        for (const f of p.fatores) if (f.nome === "Dia da semana") f.detalhe = semana[new Date(`${dia}T12:00:00Z`).getUTCDay()];
    }
    // A tabela "em quais cidades o modelo acerta" com mais linhas do que a fixture dos testes (números fictícios).
    const cidades = [["DEMAIS", 63, 13.7, -4, 15, 8, 32], ["CURITIBA", 53.2, 8.9, -4.1, 9.5, 6, 43], ["LONDRINA", 21.6, 3.6, -0.6, 3.8, 5, 37], ["FOZ DO IGUACU", 19.3, 3.5, -1.7, 3.5, -1, 32],
        ["CASCAVEL", 17.2, 3.4, -0.5, 3.3, -4, 32], ["MARINGA", 15.3, 3, -0.6, 3.2, 5, 22], ["PONTA GROSSA", 12.1, 2.7, 0.2, 3, 10, 41], ["SAO JOSE DOS PINHAIS", 9.8, 2.4, -0.3, 2.6, 8, 45],
        ["COLOMBO", 6.4, 1.9, 0.1, 1.9, 1, 50], ["IVAIPORA", 1.9, 1, 0.1, 1.1, 8, 57]];
    modelos.previsao.cidades.resumo = cidades.map(([nome, porDia, erro, vies, erroSimples, ganhoPct, acertos]) => ({ nome, dias: 60, porDia, erro, vies, erroSimples, ganhoPct, acertos }));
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
        descobrirBairros: true,
        // Bairros fictícios, só para a demonstração: o painel de verdade pergunta ao mapa (OpenStreetMap).
        localizar: async (o) => ({
            lat: -25.43 + (o.registro.charCodeAt(7) % 10) * 0.01, lon: -49.27 + (o.registro.charCodeAt(6) % 10) * 0.01, preciso: true,
            bairro: ["Centro", "Jardim Primavera", "Vila Nova", "Santa Cruz", "Boa Vista"][(o.registro.charCodeAt(6) + o.registro.charCodeAt(7)) % 5],
        }),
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
