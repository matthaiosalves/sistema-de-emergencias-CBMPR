// Cenários de tela de features/painel.feature
const { test, expect } = require("@playwright/test");
const { criarPainel } = require("../src/painel");
const { analisar } = require("../src/analise");
const historico = require("../test/fixtures/historico");
const modelos = require("../test/fixtures/modelos");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { abrirConfiguracao } = require("../src/configuracao");

const WEBHOOK = "https://discord.com/api/webhooks/123456789/segredoABCDEF";

const nova = (registro, municipio, natureza = "Incêndio - Edificação") => ({
    registro, municipio, natureza, obm: "1º BBM", endereco: "RUA DAS <b>FLORES</b>, nº 10",
    dataHora: "20/12/2026 00:46", veiculos: "", vitimas: "A B, Masculino, 30 anos Ferimentos Leves",
});
const BAIRROS = { R1: "Centro", R3: "Alto Alegre" };
const iniciais = [nova("R1", "CASCAVEL"), nova("R2", "MARINGA", "Acidente de Transito - Colisão")];

let painel;
let configuracao;
let testes;
let falhaNoTeste;
let endereco;
let pedidos;

// Simula um ciclo do monitor com as ocorrências informadas.
function publicar(lista) {
    painel.iniciarCiclo();
    painel.etapa("extrair", { status: "ok", total: lista.length, ms: 5, ocorrencias: lista });
    painel.etapa("transformar", { status: "ok", total: 1, ms: 1 });
    painel.etapa("carregar", { status: "ok", total: 1, ms: 1 });
    painel.terminarCiclo();
    painel.agendado(Date.now() + 90000);
}

test.beforeEach(async ({ page }) => {
    pedidos = 0;
    testes = 0;
    falhaNoTeste = false;
    hojeEscolhido = null;
    configuracao = abrirConfiguracao({ arquivo: path.join(fs.mkdtempSync(path.join(os.tmpdir(), "painel-")), "configuracao.json"), padrao: { webhook: WEBHOOK, intervaloS: 90 } });
    painel = criarPainel({
        configuracao: {
            ler: () => configuracao.publico(),
            salvar: (pedido) => configuracao.salvar(pedido),
            testar: async () => {
                if (falhaNoTeste) throw new Error("O Discord respondeu 404.");
                testes++;
            },
        },
        intervaloMs: 90000,
        atualizarAgora: () => pedidos++,
        modelos: async (nome) => modelos[nome],
        hoje: async (municipio) => hojeFalso(municipio),
        clima: async (municipio) => climaFalso(municipio),
        analise: async (municipio) => analisar(historico, { hoje: "2026-03-02", municipio, minimoGraves: 1 }),
        descobrirBairros: true,
        // O mapa só informa bairro de R1 e R3; R2 cai no centro da cidade.
        localizar: async (o) => ({ lat: -24.95, lon: -53.45, preciso: o.registro !== "R2", ...(BAIRROS[o.registro] ? { bairro: BAIRROS[o.registro] } : {}) }),
    });
    // Os testes não acessam o servidor de mapas.
    await page.route("https://tile.openstreetmap.org/**", (rota) => rota.fulfill({ status: 204 }));
    await new Promise((resolve) => painel.servidor.listen(0, "127.0.0.1", resolve));
    endereco = `http://127.0.0.1:${painel.servidor.address().port}`;
    publicar(iniciais);

    // Registra som e notificação sem depender do sistema operacional.
    await page.addInitScript(() => {
        window.sons = 0;
        window.notificacoes = [];
        const iniciar = OscillatorNode.prototype.start;
        OscillatorNode.prototype.start = function (...args) {
            window.sons++;
            return iniciar.apply(this, args);
        };
        window.Notification = class {
            static permission = "granted";
            static requestPermission = async () => "granted";
            constructor(titulo, opcoes) {
                window.notificacoes.push(`${titulo} | ${opcoes.body}`);
            }
        };
    });
    await page.goto(endereco);
    await expect(page.locator("#linhas tr")).toHaveCount(2);
});

test.afterEach(async () => {
    modelos.previsao.alertas = modelos.previsao.alertas.filter((a) => a.dia === "2026-03-03"); // alertas extras de um teste
    painel.servidor.closeAllConnections();
    painel.servidor.close();
});

// A tela de carregando: segura o /eventos para dar tempo de ver a tela enquanto o painel "conecta".
async function abrirDevagar(page, atraso) {
    await page.route("**/eventos", async (rota) => {
        await new Promise((r) => setTimeout(r, atraso));
        await rota.continue().catch(() => {});
    });
    await page.goto(endereco);
}

test("Cenário: Mostrar uma tela de carregando ao abrir ou recarregar a página", async ({ page }) => {
    await abrirDevagar(page, 1500);
    const carga = page.locator("#carregando");
    await expect(carga).toBeVisible();
    await expect(carga).toContainText("Conectando ao monitor");
    await expect(carga.locator("[data-etapa=conectar]")).not.toHaveAttribute("data-feito", "");
    // Conectou e recebeu as ocorrências: a tela some e o painel aparece.
    await expect(page.locator("#linhas tr")).toHaveCount(2);
    await expect(carga).toBeHidden({ timeout: 5000 });
    // F5 mostra de novo.
    await page.reload();
    await expect(page.locator("#carregando")).toBeVisible();
    await expect(page.locator("#carregando")).toBeHidden({ timeout: 5000 });
});

test("Cenário: Avisar quando o painel não consegue conectar", async ({ page }) => {
    await page.route("**/eventos", (rota) => rota.abort());
    await page.goto(endereco);
    const carga = page.locator("#carregando");
    await expect(carga).toBeVisible();
    await expect(carga).toContainText("não consegui conectar", { timeout: 12000 });
    await carga.getByRole("button", { name: "Ver o painel assim mesmo" }).click();
    await expect(carga).toBeHidden();
});

test("Cenário: Esconder o painel atrás de um tapume", async ({ page }) => {
    const carga = page.locator("#carregando");
    await expect(carga).toBeHidden({ timeout: 5000 });
    await page.getByRole("button", { name: "Ocultar o painel" }).click();
    await expect(carga).toBeVisible();
    await expect(carga).toContainText("Painel oculto");
    await expect(carga.locator(".carga-fita").first()).toBeVisible();
    // Os dados continuam lá, mas cobertos: o que está no centro da tela é o tapume.
    expect(await page.evaluate(() => document.elementFromPoint(innerWidth / 2, innerHeight / 2).closest("#carregando") !== null)).toBe(true);
    // Um alerta novo não abre janela por cima do tapume.
    publicar([...iniciais, nova("R9", "TOLEDO")]);
    await page.waitForTimeout(800);
    await expect(modal(page)).toBeHidden();
    // Ligar de volta: o painel reaparece e o foco volta ao botão do cabeçalho.
    await carga.getByRole("button", { name: "Ligar o painel" }).click();
    await expect(carga).toBeHidden();
    await expect(page.getByRole("button", { name: "Ocultar o painel" })).toBeFocused();
    await expect(page.locator("#linhas tr")).toHaveCount(3);
});

test("Cenário: Respeitar quem pede menos movimento", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await abrirDevagar(page, 1500);
    await expect(page.locator("#carregando")).toBeVisible();
    for (const seletor of [".carga-viatura", ".carga-onda", ".carga-pista"]) {
        await expect(page.locator(seletor).first()).toHaveCSS("animation-name", "none");
    }
});

// As opções de alerta ficam recolhidas ao lado dos filtros para economizar espaço.
async function opcoesDeAlerta(page) {
    const opcoes = page.locator(".opcoes-alerta");
    if (!(await opcoes.evaluate((d) => d.open))) await opcoes.locator("summary").click();
}

async function ativarAlertas(page) {
    await page.getByRole("button", { name: /Ativar alertas/ }).click();
    await expect(page.getByRole("button", { name: /Alertas ativos/ })).toBeVisible();
    await page.evaluate(() => (window.sons = 0));
}

test("Cenário: Acompanhar as etapas do ETL", async ({ page }) => {
    await expect(page.locator(".etapa.ok")).toHaveCount(3);
    await expect(page.locator("#execucoes tr").first()).toContainText("OK");
    await expect(page.locator("#proxima")).toContainText("próxima consulta");
});

test("Cenário: Identificar a etapa que falhou", async ({ page }) => {
    painel.iniciarCiclo();
    painel.etapa("carregar", { status: "rodando" });
    painel.terminarCiclo(new Error("O Discord respondeu 500."));

    await expect(page.locator("#etapa-carregar")).toHaveClass(/erro/);
    await expect(page.locator("#aviso")).toContainText("O Discord respondeu 500.");
});

test("Cenário: Proteger os dados das vítimas", async ({ page }) => {
    await expect(page.locator("#linhas")).toContainText("1 (Leve)");
    await expect(page.locator("body")).not.toContainText("30 anos");
    // O texto do site aparece como texto, sem virar HTML.
    await expect(page.locator("#linhas")).toContainText("<b>FLORES</b>");
});

test("Cenário: Atualizar sob demanda", async ({ page }) => {
    await page.getByRole("button", { name: "Atualizar agora" }).click();
    await expect.poll(() => pedidos).toBe(1);
    await page.getByRole("button", { name: "Atualizar agora" }).click();
    await expect(page.locator(".toast")).toContainText("Aguarde");
});

test("Cenário: Ser alertado de uma ocorrência nova", async ({ page }) => {
    await ativarAlertas(page);
    publicar([...iniciais, nova("R3", "TOLEDO")]);

    await expect(page.locator("#detalhes")).toContainText("TOLEDO");
    await expect(page.locator("tr.nova")).toContainText("R3");
    expect(await page.evaluate(() => window.sons)).toBeGreaterThan(0);
    expect(await page.evaluate(() => window.notificacoes)).toEqual([
        expect.stringContaining("Incêndio - Edificação | TOLEDO"),
    ]);
});

test("Cenário: Não alertar na primeira carga", async ({ page }) => {
    await ativarAlertas(page);
    await page.reload();
    await expect(page.locator("#linhas tr")).toHaveCount(2);

    await expect(page.locator(".toast")).toHaveCount(0);
    expect(await page.evaluate(() => window.notificacoes)).toEqual([]);
});

test("Cenário: Alertar apenas o que passa no filtro", async ({ page }) => {
    await ativarAlertas(page);
    await page.getByLabel("Município", { exact: true }).fill("CASCAVEL");
    publicar([...iniciais, nova("R3", "LONDRINA")]);

    await expect(page.locator("#lista-municipios option[value=LONDRINA]")).toHaveCount(1);
    await expect(page.locator(".toast")).toHaveCount(0);
    expect(await page.evaluate(() => window.notificacoes)).toEqual([]);
});

test("Cenário: Usar o painel no celular", async ({ page }, info) => {
    publicar([...iniciais, nova("R3", "SAO MIGUEL DO IGUAÇU", "APH - Queda de pessoa de mesmo nível")]);
    await expect(page.locator("#linhas tr")).toHaveCount(3);
    await page.locator("#d-fechar").click();

    const sobra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(sobra).toBeLessThanOrEqual(0);
    await page.screenshot({ path: info.outputPath("painel.png"), fullPage: true });
});

const modal = (page) => page.locator("#detalhes");

test("Cenário: Abrir a previsão do tempo ao clicar no tempo agora", async ({ page }, info) => {
    if (info.project.name === "celular") return; // a faixa tem rolagem própria; o layout do celular é outro
    const janela = page.locator("#tempo-detalhes");
    await page.locator("#tempo .tempo-chip:not(.tempo-aviso):not([data-copia])", { hasText: "CURITIBA" }).dispatchEvent("click"); // a faixa está correndo: sem esperar o chip "parar"
    await expect(janela).toBeVisible();
    await expect(janela.locator("#t-titulo")).toContainText("CURITIBA");
    await expect(janela.locator("#t-agora")).toContainText("21 °C");
    // Os 7 dias, com a chuva forte destacada.
    await expect(janela.locator(".t-dia")).toHaveCount(7);
    await expect(janela.locator(".t-dia.forte")).toHaveCount(1);
    await expect(janela.locator(".t-dia").nth(1)).toContainText("45,2 mm");
    // Mapa do Paraná: uma bolinha para cada cidade, com a chuva de hoje.
    await expect(janela.locator("#t-mapa .leaflet-container, #t-mapa.leaflet-container")).toHaveCount(1);
    await expect(janela.locator("#t-mapa path.leaflet-interactive")).toHaveCount(14);
    await expect(janela.locator("#t-legenda")).toContainText("chuva de hoje");
    // O radar é um link para fora, que só abre se a pessoa clicar.
    await expect(janela.getByRole("link", { name: "Ver o radar no Windy" })).toHaveAttribute("href", /windy\.com.*-25\.4/);
    await janela.getByRole("button", { name: "Fechar" }).click();
    await expect(janela).toBeHidden();
    // O título abre a visão do estado inteiro.
    await page.locator("#tempo-titulo").click();
    await expect(janela.locator("#t-titulo")).toContainText("Paraná");
    await expect(janela.locator("#t-mapa path.leaflet-interactive")).toHaveCount(14);
    await page.keyboard.press("Escape");
    await expect(janela).toBeHidden();
    // Com um município escolhido, o chip principal abre o tempo dele.
    await page.getByLabel("Município").fill("CASCAVEL");
    await expect(page.locator("#tempo-titulo")).toHaveText("Tempo agora · CASCAVEL");
    await page.locator("#tempo .tempo-principal").click();
    await expect(janela.locator("#t-titulo")).toContainText("CASCAVEL");
    await expect(janela.locator("#t-mapa path.leaflet-interactive")).toHaveCount(1);
});

test("Cenário: Ver o tempo agora no estado e em cada município", async ({ page }, info) => {
    if (info.project.name === "celular") return; // a faixa tem rolagem própria; o layout do celular é outro
    const tempo = page.locator("#tempo");
    await expect(page.locator("#tempo-titulo")).toHaveText("Tempo agora");
    await expect(tempo.locator(".tempo-chip:not([data-copia])", { hasText: "CURITIBA" })).toContainText("21 °C");
    await expect(tempo.locator(".tempo-chip:not(.tempo-aviso):not([data-copia])", { hasText: "LONDRINA" })).toContainText("29 °C");
    // Aviso para quem tem rajadas fortes previstas.
    await expect(tempo.locator(".tempo-aviso:not([data-copia])")).toContainText("Rajadas fortes hoje em LONDRINA");
    await page.getByLabel("Município").fill("CASCAVEL");
    await expect(page.locator("#tempo-titulo")).toHaveText("Tempo agora · CASCAVEL");
    for (const texto of ["27 °C", "sensação 29 °C", "mín 18 °C · máx 31 °C", "chuva hoje 4,6 mm (70%)", "vento 12 km/h · rajadas 26 km/h", "umidade 55%"]) {
        await expect(tempo).toContainText(texto);
    }
    await expect(tempo.locator(".tempo-aviso")).toContainText("Chuva forte prevista hoje");
    await expect(page.locator("#tempo-titulo")).toHaveAttribute("title", /Só as coordenadas/);
    // É uma faixa fina, de largura total, e não um card espremido numa coluna.
    const caixa = await tempo.boundingBox();
    expect(caixa.height).toBeLessThan(70);
    expect(caixa.width).toBeGreaterThan(600);
    await page.getByLabel("Município").fill("");
    await expect(page.locator("#tempo-titulo")).toHaveText("Tempo agora");
    // Só aparece na visão geral e nas ocorrências.
    await page.getByRole("tab", { name: "Análise" }).click();
    await expect(tempo).toBeHidden();
});

test("Cenário: Cada dia previsto mostra a faixa de confiança", async ({ page }) => {
    await page.getByRole("tab", { name: "Previsão" }).click();
    const dias = page.locator("#p-dias button");
    // Para o estado: número inteiro e a faixa de 80% logo abaixo, em vez de uma precisão que o modelo não tem.
    await expect(dias.first().locator("b")).toHaveText(/^\d{1,3}(\.\d{3})*$/);
    await expect(dias.first().locator("em.faixa")).toHaveText("270–335");
    await expect(dias.first().locator("em.faixa")).toHaveAttribute("title", /80% de confiança/);
    await expect(dias.nth(1).locator("em.faixa")).toHaveText("268–340");
    // O tempo continua aparecendo uma vez só ao lado da faixa.
    await expect(dias.first().locator("small")).toHaveCount(1);
    // Cidade pequena: sem faixa (não há intervalo para ela) e com casas decimais.
    await page.getByLabel("Município", { exact: true }).fill("CASCAVEL");
    await expect(dias.first().locator("em.faixa")).toHaveCount(0);
});

test("Cenário: Ver o tempo previsto de cada dia na previsão", async ({ page }) => {
    await page.getByRole("tab", { name: "Previsão" }).click();
    const dias = page.locator("#p-dias button");
    await expect(dias.first().locator("small")).toContainText("31°/18°");
    await expect(dias.first().locator("small")).toContainText("4,6 mm");
    // Chuva forte (45 mm) fica destacada.
    await expect(dias.nth(1).locator("small")).toHaveClass(/forte/);
    await expect(dias.nth(1).locator("small")).toHaveAttribute("title", /Tempestade/);
    await expect(dias.nth(2).locator("small")).not.toHaveClass(/forte/);
    // Cada botão traz o tempo uma vez só, mesmo depois de redesenhar.
    await dias.nth(3).click();
    await expect(dias.nth(0).locator("small")).toHaveCount(1);
});

test("Cenário: Mostrar quais ocorrências já foram atualizadas", async ({ page }) => {
    publicar([
        { ...iniciais[0], atualizadaEm: "2026-12-20T23:50:00Z" },   // já mudou depois do registro
        { ...iniciais[1], atualizadaEm: null },                    // ainda como foi registrada
    ]);
    const r1 = page.locator("#linhas tr", { hasText: "R1" });
    const r2 = page.locator("#linhas tr", { hasText: "R2" });
    await expect(r1.locator(".marca.ok")).toHaveText("✔");
    await expect(r1.locator(".marca")).toHaveAttribute("title", /Atualizada pelos bombeiros às \d{2}:\d{2}/);
    await expect(r2.locator(".marca.espera")).toHaveText("○");
    await expect(r2.locator(".marca")).toHaveAttribute("title", /Ainda como foi registrada.*vítimas e veículos/);
    // No modal também aparece a situação.
    await r1.click();
    await expect(modal(page)).toContainText("Atualizada pelos bombeiros");
    await modal(page).getByRole("button", { name: "Fechar" }).click();
    await r2.click();
    await expect(modal(page)).toContainText("Ainda como foi registrada");
    await modal(page).getByRole("button", { name: "Fechar" }).click();
    // Sem a informação (sem banco), não há sinal nenhum nem legenda.
    publicar(iniciais);
    await expect(page.locator("#linhas .marca")).toHaveCount(0);
});

test("Cenário: Buscar por cidade, rua ou qualquer parte da ocorrência", async ({ page }) => {
    publicar([{ ...iniciais[0], veiculos: "Automóvel - FIAT, Cor: Prata" }, iniciais[1]]);
    const busca = page.getByLabel("Buscar", { exact: true });
    const linhas = page.locator("#linhas tr");
    const achar = async (texto, esperado) => {
        await busca.fill(texto);
        await expect(linhas).toHaveCount(esperado.length);
        for (const registro of esperado) await expect(linhas.filter({ hasText: registro })).toHaveCount(1);
    };
    await achar("cascavel", ["R1"]);               // cidade, que não está no endereço
    await achar("flores", ["R1", "R2"]);           // rua
    await achar("COLISÃO", ["R2"]);                // natureza, com acento e maiúsculas
    await achar("colisao", ["R2"]);                // sem acento
    await achar("fiat", ["R1"]);                   // veículo
    await achar("1º bbm", ["R1", "R2"]);           // unidade
    await achar("r2", ["R2"]);                     // registro
    await achar("maringa colisao", ["R2"]);        // várias palavras: todas precisam aparecer
    await achar("maringa incendio", []);           // ...e juntas, na mesma ocorrência
    await achar("incêndio", ["R1"]);               // tipo
    await achar("30 anos", []);                    // vítimas não entram na busca
    await achar("", ["R1", "R2"]);
});

test("Cenário: Compartilhar a localização no WhatsApp", async ({ page }) => {
    await page.locator("#linhas tr", { hasText: "R1" }).click();
    const zap = modal(page).getByRole("link", { name: "Compartilhar no WhatsApp" });
    const href = await zap.getAttribute("href");
    expect(href).toMatch(/^https:\/\/wa\.me\/\?text=/);
    const texto = decodeURIComponent(href.split("?text=")[1]);
    for (const parte of ["Incêndio - Edificação", "RUA DAS <b>FLORES</b>", "CASCAVEL", "20/12/2026 00:46", "https://www.google.com/maps/search/?api=1&query="]) {
        expect(texto).toContain(parte);
    }
    // Nada das vítimas vai na mensagem.
    expect(texto).not.toMatch(/30 anos|Ferimentos|Masculino/);
    await expect(zap).toHaveAttribute("target", "_blank");
    await expect(zap).toHaveAttribute("rel", /noopener/);
});

test("Cenário: Ver os detalhes pela listagem", async ({ page }) => {
    publicar([{ ...iniciais[0], veiculos: "Automóvel - FIAT, Cor: Prata" }, iniciais[1]]);
    await page.locator("#linhas tr", { hasText: "R1" }).click();

    for (const texto of ["Incêndio - Edificação", "RUA DAS <b>FLORES</b>", "CASCAVEL", "1 (Leve)", "FIAT", "1º BBM", "R1"]) {
        await expect(modal(page)).toContainText(texto);
    }
    await expect(modal(page).getByRole("link", { name: "Ver no Google Maps" })).toHaveAttribute("href", /google\.com\/maps.*CASCAVEL/);
    await modal(page).getByRole("button", { name: "Fechar" }).click();
    await expect(modal(page)).toBeHidden();

    // Também pelo teclado.
    await page.locator("#linhas tr", { hasText: "R2" }).press("Enter");
    await expect(modal(page)).toContainText("R2");
    await page.keyboard.press("Escape");
    await expect(modal(page)).toBeHidden();
});

test("Cenário: Ícones das redes e botão de fechar no canto do modal", async ({ page }) => {
    await page.locator("#linhas tr", { hasText: "R1" }).click();
    await expect(modal(page)).toBeVisible();
    // Os links usam os ícones reais (Google Maps, Waze, WhatsApp), carregados de verdade.
    for (const [nome, arquivo] of [["Ver no Google Maps", "googlemaps"], ["Rota no Waze", "waze"], ["Compartilhar no WhatsApp", "whatsapp"]]) {
        const imagem = modal(page).getByRole("link", { name: nome }).locator("img");
        await expect(imagem).toHaveAttribute("src", `/icones/${arquivo}.svg`);
        await expect.poll(() => imagem.evaluate((i) => i.naturalWidth)).toBeGreaterThan(0);
    }
    // O fechar fica no topo, à direita, e não junto dos links.
    const fechar = await modal(page).locator("#d-fechar").boundingBox();
    const topo = await modal(page).locator(".d-topo").boundingBox();
    expect(fechar.y).toBeLessThan(topo.y + topo.height);
    expect(fechar.x + fechar.width).toBeGreaterThan(topo.x + topo.width - 40);
});

test("Cenário: Abrir o modal quando chega um alerta", async ({ page }) => {
    publicar([...iniciais, nova("R3", "TOLEDO"), nova("R4", "LONDRINA")]);

    await expect(modal(page)).toBeVisible();
    await expect(modal(page)).toContainText("1 de 2");
    await expect(modal(page)).toContainText("R3");
    await modal(page).getByRole("button", { name: "Próxima" }).click();
    await expect(modal(page)).toContainText("R4");
});

test("Cenário: Fechar sozinho o modal aberto por um alerta", async ({ page }) => {
    await page.evaluate("SEGUNDOS_MODAL_AUTOMATICO = 1.5");
    publicar([...iniciais, nova("R3", "TOLEDO")]);
    await expect(modal(page)).toBeVisible();
    await expect(modal(page)).toBeHidden({ timeout: 4000 });

    // Mexendo nele, fica aberto.
    publicar([...iniciais, nova("R3", "TOLEDO"), nova("R5", "LONDRINA")]);
    await expect(modal(page)).toBeVisible();
    await modal(page).locator("#d-fechar").hover();
    await page.waitForTimeout(2500);
    await expect(modal(page)).toBeVisible();
    await modal(page).getByRole("button", { name: "Fechar" }).click();

    // Aberto por clique na lista, nunca fecha sozinho.
    await page.locator("#linhas tr", { hasText: "R1" }).click();
    await page.waitForTimeout(2500);
    await expect(modal(page)).toBeVisible();
});

test("Cenário: Não interromper a leitura", async ({ page }) => {
    await page.locator("#linhas tr", { hasText: "R1" }).click();
    publicar([...iniciais, nova("R3", "TOLEDO")]);

    await expect(modal(page)).toContainText("1 de 2");
    await expect(modal(page)).toContainText("R1");
});

test("Cenário: Desligar a abertura automática", async ({ page }) => {
    await opcoesDeAlerta(page).then(() => page.getByLabel("Abrir detalhes no alerta").uncheck());
    publicar([...iniciais, nova("R3", "TOLEDO")]);

    await expect(page.locator(".toast")).toContainText("TOLEDO");
    await expect(modal(page)).toBeHidden();
    await page.locator(".toast").click();
    await expect(modal(page)).toContainText("R3");
});

test("Cenário: Navegar por abas em telas menores", async ({ page }, info) => {
    test.skip(info.project.name === "desktop", "só celular e tablet");
    await expect(page.locator("#painel-lista")).toBeVisible();
    await expect(page.locator("#painel-graficos")).toBeHidden();
    for (const [aba, painelVisivel] of [["Gráficos", "#painel-graficos"], ["Histórico", "#painel-historico"]]) {
        await page.getByRole("tab", { name: aba }).click();
        await expect(page.locator(painelVisivel)).toBeVisible();
        await expect(page.locator("#painel-lista")).toBeHidden();
    }
});

test("Cenário: Identidade visual dos bombeiros", async ({ page }) => {
    const emblema = page.locator("header .marca img");
    await expect(emblema).toBeVisible();
    expect(await emblema.evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
    await expect(page.locator("header")).toHaveCSS("background-image", /rgb\(179, 18, 27\)/);
    await expect(page.locator("header")).toContainText("não oficial");
});

test("Cenário: Lista longa em telas menores", async ({ page }, info) => {
    test.skip(info.project.name === "desktop", "só celular e tablet");
    await opcoesDeAlerta(page).then(() => page.getByLabel("Abrir detalhes no alerta").uncheck());
    publicar(Array.from({ length: 80 }, (_, i) => nova("X" + i, "CASCAVEL")));
    await expect(page.locator("#linhas tr")).toHaveCount(80);

    const telas = await page.evaluate(() => document.documentElement.scrollHeight / window.innerHeight);
    expect(telas).toBeLessThan(2.2);
});

test("Cenário: Visual no estilo shadcn/ui, com a identidade dos bombeiros", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.reload();
    const css = (seletor, propriedade) => page.locator(seletor).first().evaluate((e, p) => getComputedStyle(e)[p], propriedade);
    // Tokens de tema no estilo shadcn: neutros zinc e o vermelho dos bombeiros como cor principal.
    const raiz = (nome) => page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), nome);
    expect(await raiz("--background")).toBe("#fafafa");
    expect(await raiz("--card")).toBe("#ffffff");
    expect(await raiz("--border")).toBe("#e4e4e7");
    expect(await raiz("--primary")).toBe("#b3121b");
    expect(await raiz("--radius")).toBe("0.625rem");
    // Cabeçalho: segue vermelho (degradê dos bombeiros) com o filete dourado.
    await expect(page.locator("header")).toHaveCSS("background-image", /rgb\(179, 18, 27\)/);
    await expect(page.locator("header")).toHaveCSS("border-bottom-color", "rgb(242, 183, 5)");
    // Cartão: borda fina, canto arredondado e sombra leve.
    await expect(page.locator(".cartao").first()).toHaveCSS("border-top-width", "1px");
    await expect(page.locator(".cartao").first()).toHaveCSS("border-top-left-radius", "12px");
    expect(await css(".cartao", "boxShadow")).not.toBe("none");
    // Rótulos sem caixa alta: títulos de cartão, cabeçalho de tabela e itens do menu.
    expect(await css(".cartao h2", "textTransform")).toBe("none");
    expect(await css("th", "textTransform")).toBe("none");
    expect(await css(".abas button", "textTransform")).toBe("none");
    // Botão no estilo outline: fundo do cartão, borda fina, peso médio.
    expect(await css("#csv", "fontWeight")).toBe("500");
    // Escuro: o mesmo caminho, com os tokens zinc escuros.
    await page.getByRole("button", { name: "Usar tema escuro" }).click();
    expect(await raiz("--background")).toBe("#09090b");
    expect(await raiz("--border")).toBe("#27272a");
});

test("Cenário: Disposição pensada para o celular", async ({ page }, info) => {
    test.skip(info.project.name !== "celular", "só celular");
    const caixa = (seletor) => page.locator(seletor).first().boundingBox();
    const cab = await caixa("header");
    expect(cab.height).toBeLessThan(150);
    // menu logo abaixo do cabeçalho, grudado no topo ao rolar
    const abas = await caixa(".abas");
    expect(abas.y).toBeLessThan(cab.y + cab.height + 12);
    await expect(page.locator(".abas")).toHaveCSS("position", "sticky");
    await page.evaluate(() => window.scrollTo(0, 600));
    expect((await caixa(".abas")).y).toBeLessThan(4);
    await page.evaluate(() => window.scrollTo(0, 0));
    // cada item do menu tem ícone e nome
    expect(await page.locator(".abas button[data-aba=\"lista\"] i").isVisible()).toBe(true);
    // fluxo de dados depois do conteúdo
    expect((await caixa(".pipeline")).y).toBeGreaterThan((await caixa("main")).y);
    // filtros arrumados em linhas
    const busca = await caixa("#busca"), mun = await caixa("#municipio"), bai = await caixa("#bairro");
    expect(busca.width).toBeGreaterThan(330);
    expect(Math.abs(mun.y - bai.y)).toBeLessThan(4);
    expect(mun.width).toBeGreaterThan(150);
    // sem rolagem lateral
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("Cenário: Escolher entre tema claro e escuro", async ({ page }) => {
    const fundo = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    await page.emulateMedia({ colorScheme: "dark" });
    await page.reload();
    await expect.poll(fundo).toBe("rgb(9, 9, 11)");

    await page.getByRole("button", { name: "Usar tema claro" }).click();
    await expect.poll(fundo).toBe("rgb(250, 250, 250)");
    await page.reload();
    await expect.poll(fundo).toBe("rgb(250, 250, 250)");

    await page.getByRole("button", { name: "Usar tema escuro" }).click();
    await expect.poll(fundo).toBe("rgb(9, 9, 11)");
});

test("Cenário: A viatura anda enquanto o painel consulta", async ({ page }, info) => {
    if (info.project.name !== "desktop") return;
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const animacao = () => page.locator("header .viatura").evaluate((v) => getComputedStyle(v).animationName);
    await expect(page.locator("#proxima")).toContainText("próxima consulta");
    expect(await animacao()).toBe("none");
    painel.iniciarCiclo();
    await expect(page.locator("#proxima")).toContainText("consultando");
    await expect(page.locator("header")).toHaveClass(/consultando/);
    expect(await animacao()).not.toBe("none");
    painel.terminarCiclo();
    painel.agendado(Date.now() + 60000);
    await expect(page.locator("header")).not.toHaveClass(/consultando/);
    expect(await animacao()).toBe("none");
});

test("Cenário: Ilustração de viatura no cabeçalho", async ({ page }, info) => {
    const viatura = page.locator("header .viatura");
    if (info.project.name !== "desktop") return expect(viatura).toBeHidden();
    await expect(viatura).toBeVisible();
    expect(await viatura.evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
});

test("Cenário: Gráficos interativos", async ({ page }, info) => {
    if (info.project.name !== "desktop") await page.getByRole("tab", { name: "Gráficos" }).click();
    for (const id of ["#g-hora", "#g-tipo", "#g-municipio"]) await expect(page.locator(`${id} canvas`)).toBeVisible();

    const opcao = (id) => page.evaluate((seletor) => {
        const { series, yAxis } = echarts.getInstanceByDom(document.querySelector(seletor)).getOption();
        return { nomes: series.map((s) => s.name), dados: series[0].data, eixo: yAxis?.[0]?.data };
    }, id);
    expect((await opcao("#g-hora")).nomes).toEqual(["Incêndio", "Acidente de trânsito"]);
    expect((await opcao("#g-tipo")).dados.map((d) => d.value)).toEqual([1, 1]);
    expect((await opcao("#g-municipio")).eixo).toEqual(["CASCAVEL", "MARINGA"]);

    // Clica na barra de MARINGA.
    await page.locator("#g-municipio").scrollIntoViewIfNeeded();
    await page.waitForTimeout(600);
    const [x, y] = await page.evaluate(() => {
        const grafico = echarts.getInstanceByDom(document.querySelector("#g-municipio"));
        return grafico.convertToPixel({ seriesIndex: 0 }, [0.5, "MARINGA"]);
    });
    await page.locator("#g-municipio canvas").click({ position: { x, y } });
    await expect(page.getByLabel("Município", { exact: true })).toHaveValue("MARINGA");
    await expect(page.locator("#linhas tr")).toHaveCount(1);
});

test("Cenário: Painel com menu lateral e visões", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "só computador");
    await page.setViewportSize({ width: 1366, height: 768 });
    await opcoesDeAlerta(page).then(() => page.getByLabel("Abrir detalhes no alerta").uncheck());
    publicar(Array.from({ length: 80 }, (_, i) => nova("X" + i, "CASCAVEL")));
    await expect(page.locator("#linhas tr")).toHaveCount(80);

    const sobra = () => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
    const paineis = ["#painel-lista", "#painel-graficos", "#painel-destaques", ".indicadores"];
    for (const id of paineis) await expect(page.locator(id)).toBeInViewport({ ratio: 0.99 });
    expect(await sobra()).toBeLessThanOrEqual(0);
    const menu = await page.locator(".lateral").boundingBox();
    const lista = await page.locator("#painel-lista").boundingBox();
    expect(lista.x).toBeGreaterThanOrEqual(menu.x + menu.width);

    for (const [aba, visivel, oculto] of [["Ocorrências", "#painel-lista", "#painel-graficos"], ["Gráficos", "#painel-graficos", "#painel-lista"], ["Histórico", "#painel-historico", "#painel-lista"]]) {
        await page.getByRole("tab", { name: aba }).click();
        await expect(page.locator(visivel)).toBeVisible();
        await expect(page.locator(oculto)).toBeHidden();
        expect(await sobra()).toBeLessThanOrEqual(0);
    }
    await page.getByRole("tab", { name: "Visão geral" }).click();
    await expect(page.locator("#painel-lista")).toBeVisible();
    await expect(page.locator("#painel-graficos")).toBeVisible();
});

test("Cenário: Ver graves e óbitos esperados na previsão e a média na análise", async ({ page }) => {
    await page.getByRole("tab", { name: "Previsão" }).click();
    const cartao = page.locator("#p-cartao-gravidade");
    await expect(cartao).toBeVisible();
    await expect(cartao.locator("#p-gravidade tr").first()).toContainText("6,4");
    await expect(cartao.locator("#p-gravidade tr").first()).toContainText("(3–10)");
    await expect(cartao.locator("#p-gravidade tr").nth(1)).toContainText("0,62");
    await expect(cartao.locator("#p-gravidade tr").nth(1)).toContainText("46% de haver ao menos 1");
    await expect(page.locator("#p-gravidade-nota")).toContainText("nunca como contagem exata");
    await expect(page.locator("#p-gravidade-nota")).toContainText("a faixa acerta 81% dos dias");
    // Só o estado inteiro: com município escolhido o cartão some.
    await page.getByLabel("Município").fill("CASCAVEL");
    await expect(cartao).toBeHidden();
    await page.getByLabel("Município").fill("");
    // Na Análise, graves e óbitos aparecem à parte.
    await page.getByRole("tab", { name: "Análise" }).click();
    await expect(page.locator("#a-explica")).toContainText("com óbito por dia");
    await page.locator("#painel-analise").getByRole("button", { name: "Gráficos" }).click();
    await expect(page.locator("#a-gravidade-mes")).toBeVisible();
    await expect(page.locator("#a-gravidade-semana")).toBeVisible();
});

test("Cenário: O aviso sonoro é uma sirene leve de bombeiro", async ({ page }) => {
    const feito = await page.evaluate(() => {
        const rampas = []; const ganhos = []; let duracao = 0; let tipo = "";
        const parametro = (lista) => ({ value: 0, setValueAtTime(v) { lista.push(v); }, linearRampToValueAtTime(v) { lista.push(v); }, exponentialRampToValueAtTime(v) { lista.push(v); } });
        const no = (extra = {}) => ({ connect: (outro) => outro, ...extra });
        audio = {
            currentTime: 0, destination: no(), resume() {},
            createBiquadFilter: () => no({ frequency: { value: 0 } }),
            createGain: () => no({ gain: parametro(ganhos) }),
            createOscillator: () => {
                const osc = no({ frequency: parametro(rampas), start() {}, stop(t) { duracao = t; } });
                Object.defineProperty(osc, "type", { set(v) { tipo = v; }, get: () => tipo });
                return osc;
            },
        };
        tocar();
        return { rampas, ganhos, duracao, tipo };
    });
    // Sobe e desce duas vezes entre o grave e o agudo, em onda suave.
    expect(feito.tipo).toBe("sine");
    expect(feito.rampas.filter((f) => f >= 850).length).toBe(2);
    expect(Math.min(...feito.rampas)).toBeGreaterThan(500);
    expect(Math.max(...feito.rampas)).toBeLessThan(1000);
    // Leve: volume baixo, começa e termina em silêncio, dura menos de 2 segundos.
    expect(Math.max(...feito.ganhos)).toBeLessThanOrEqual(0.1);
    expect(feito.ganhos[0]).toBeLessThan(0.001);
    expect(feito.ganhos.at(-1)).toBeLessThan(0.001);
    expect(feito.duracao).toBeLessThan(2);
});

test("Cenário: Ver quanto confiar em cada dia à frente", async ({ page }) => {
    await page.getByRole("tab", { name: "Previsão" }).click();
    await page.locator("#painel-previsao").getByRole("button", { name: "Modelos" }).click();
    const cartao = page.locator("#p-cartao-horizontes");
    await expect(cartao).toBeVisible();
    await expect(cartao.locator("tbody tr")).toHaveCount(7);
    await expect(cartao.locator("tbody tr").first()).toContainText("1 dia");
    await expect(cartao.locator("tbody tr").first()).toContainText("+28%");
    await expect(cartao.locator("tbody tr").last()).toContainText("7 dias");
    await expect(cartao.locator("tbody tr").last()).toContainText("+1%");
    // As distâncias que ganham pouco da conta simples são avisadas, em palavras.
    await expect(page.locator("#p-horizontes-nota")).toContainText("6 e 7 dias ganham pouco da conta simples");
    await expect(page.locator("#p-horizontes-nota")).toContainText("nunca o que de fato fez");
});

test("Cenário: Mostradores de graves e de óbitos são separados", async ({ page }) => {
    const grave = { ...nova("R3", "LONDRINA", "Acidente de Transito - Capotamento"), dataHora: "20/12/2026 01:10", vitimas: "X Y, Feminino, 40 anos Ferimentos Graves" };
    const obito = { ...nova("R4", "CURITIBA", "Acidente de Transito - Colisao"), dataHora: "20/12/2026 01:20", vitimas: "Z W, Masculino, 30 anos Óbito" };
    await opcoesDeAlerta(page);
    await page.getByLabel("Abrir detalhes no alerta").uncheck();
    publicar([...iniciais, grave, obito]);
    await expect(page.locator("#kpi-graves")).toHaveText("1");
    await expect(page.locator("#kpi-obitos")).toHaveText("1");
    await expect(page.locator("#anel-obitos").locator("xpath=../p")).toContainText("com óbito");
});

test("Cenário: Clicar num indicador mostra só aquelas ocorrências", async ({ page }) => {
    const grave = { ...nova("R3", "LONDRINA", "Acidente de Transito - Capotamento"), dataHora: "20/12/2026 01:10", vitimas: "X Y, Feminino, 40 anos Ferimentos Graves" };
    const obito = { ...nova("R4", "CURITIBA", "Acidente de Transito - Colisao"), dataHora: "20/12/2026 01:20", vitimas: "Z W, Masculino, 30 anos Óbito" };
    await opcoesDeAlerta(page);
    await page.getByLabel("Abrir detalhes no alerta").uncheck();
    publicar([...iniciais, grave, obito]);
    await expect(page.locator("#kpi-obitos")).toHaveText("1");
    const linhas = page.locator("#linhas tr");
    const todas = await linhas.count();
    // Óbitos: só a ocorrência com óbito; os indicadores continuam contando tudo.
    await page.locator("[data-recorte=obitos]").dispatchEvent("click");
    await expect(linhas).toHaveCount(1);
    await expect(linhas.first()).toContainText("R4");
    await expect(page.locator("[data-recorte=obitos]")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#kpi-graves")).toHaveText("1");
    // Trocar para os graves.
    await page.locator("[data-recorte=graves]").dispatchEvent("click");
    await expect(linhas).toHaveCount(1);
    await expect(linhas.first()).toContainText("R3");
    // Clicar de novo desfaz; o total também.
    await page.locator("[data-recorte=graves]").dispatchEvent("click");
    await expect(linhas).toHaveCount(todas);
    await page.locator("[data-recorte=obitos]").dispatchEvent("click");
    await page.locator("[data-recorte=\"\"]").dispatchEvent("click");
    await expect(linhas).toHaveCount(todas);
    // Teclado: Enter também escolhe.
    await page.locator("[data-recorte=obitos]").focus();
    await page.keyboard.press("Enter");
    await expect(linhas).toHaveCount(1);
});

test("Cenário: Destaques mostram as ocorrências graves mais recentes", async ({ page }) => {
    const grave = { ...nova("R3", "LONDRINA", "Acidente de Transito - Capotamento"), dataHora: "20/12/2026 01:10", vitimas: "X Y, Feminino, 40 anos Ferimentos Graves" };
    await opcoesDeAlerta(page);
    await page.getByLabel("Abrir detalhes no alerta").uncheck(); // senão o alerta da ocorrência nova abre o modal sozinho
    publicar([...iniciais, grave]);
    const destaques = page.locator("#painel-destaques");
    await expect(destaques).toContainText("Graves e óbitos");
    const item = destaques.locator("li.grave");
    await expect(item).toHaveCount(1);
    await expect(item).toContainText("LONDRINA");
    await expect(item).toContainText("Capotamento");
    await expect(item).toContainText("Grave");
    // Não repete o que os gráficos já mostram.
    await expect(destaques).not.toContainText("Cidade com mais casos");
    await expect(destaques).not.toContainText("Horário de pico");
    await expect(destaques).toContainText("Última ocorrência");
    // Nada das vítimas além da gravidade.
    await expect(destaques).not.toContainText("X Y");
    // Em telas menores o card fica fora da aba da lista; o clique vale onde ele aparece.
    if (test.info().project.name === "desktop") {
        await item.click();
        await expect(modal(page)).toContainText("R3");
    }
});

test("Cenário: Destaques sem ocorrência grave", async ({ page }) => {
    const destaques = page.locator("#painel-destaques");
    await expect(destaques).toContainText("Nenhuma ocorrência grave");
    await expect(destaques.locator("li.grave")).toHaveCount(0);
});

test("Cenário: Indicadores mostram se o movimento está normal", async ({ page }) => {
    // O histórico de teste só tem movimento às 7h e às 18h: com o relógio fixo às 18:30 o esperado nunca é zero.
    await page.waitForFunction(() => Normal.calor());
    await page.clock.setFixedTime(new Date("2026-12-21T18:30:00-03:00"));
    await page.getByLabel("Município", { exact: true }).fill("CASCAVEL");
    await page.getByLabel("Município", { exact: true }).fill("");
    // O normal vem do histórico; sem filtro, cada indicador diz se está acima ou abaixo do esperado.
    const total = page.locator("#ctx-total");
    await expect(total).toBeVisible();
    await expect(total).toHaveText(/dentro do normal|acima do normal|abaixo do normal/);
    await expect(total).toHaveAttribute("title", /Esperado: ≈ \d/);
    await expect(page.locator("#ctx-hora")).toBeVisible();
    await expect(page.locator("#ctx-hoje")).toBeVisible();
    await expect(page.locator("#kpi-hoje")).toHaveText(/^\d+$/);
    await expect(page.getByText("hoje até agora", { exact: false }).first()).toBeVisible();
    // O normal é do estado todo: com filtro, a comparação some em vez de enganar.
    await page.getByLabel("Município", { exact: true }).fill("CASCAVEL");
    await expect(total).toBeHidden();
    await expect(page.locator("#ctx-hoje")).toBeHidden();
    await page.getByLabel("Município", { exact: true }).fill("");
    await expect(total).toBeVisible();
    // Sem nenhuma ocorrência carregada, nada de "100% abaixo do normal".
    publicar([]);
    await expect(total).toBeHidden();
    publicar(iniciais);
    await expect(total).toBeVisible();
    // O envio ao Discord continua visível no fluxo de dados, não mais como indicador.
    await expect(page.locator("#kpi-enviadas")).toHaveCount(0);
    await expect(page.locator("#etapa-carregar")).toBeVisible();
});

test("Cenário: Resumo dos alertas da semana", async ({ page }) => {
    // Com 3 alertas acima do normal, um chip na frente conta o padrão; os chips de cada dia continuam atrás.
    modelos.previsao.alertas.push(
        { dia: "2026-03-04", pct: 12, nivel: "atencao", fatores: [{ nome: "Temperatura máxima", efeito: 17 }] },
        { dia: "2026-03-05", pct: 16, nivel: "alto", fatores: [{ nome: "Temperatura máxima", efeito: 25 }] },
    );
    await page.reload();
    const chips = page.locator("#barra-alertas .alerta-chip");
    await expect(chips).toHaveCount(4);
    const resumo = chips.first();
    await expect(resumo).toHaveClass(/resumo/);
    await expect(resumo).toHaveAttribute("data-nivel", "alto");
    await expect(resumo).toContainText("Semana acima do normal");
    await expect(resumo).toContainText("03/03 a 05/03");
    await expect(resumo).toContainText("+12% a +18%");
    await expect(resumo).toContainText("pico");
    await expect(resumo).toContainText("Temperatura máxima");
    // Segue sem botão de fechar, como os outros alertas.
    await expect(resumo.locator(".fechar")).toHaveCount(0);
    // Clicar leva ao dia do pico na previsão.
    await resumo.locator("button.abrir").click();
    await expect(page.locator("#painel-previsao")).toBeVisible();
    await expect(page.locator("#p-dias button[aria-pressed=true]")).toContainText("03/03");
});

test("Cenário: Alertas e tempo passam para o lado sozinhos, sem barra de rolagem", async ({ page }) => {
    // Numa tela estreita as duas faixas não cabem: elas correm sozinhas, sem barra, e nunca param, nem com o mouse em cima.
    const extras = [
        { dia: "2026-03-04", pct: 12, nivel: "atencao", fatores: [{ nome: "Temperatura máxima", efeito: 17 }] },
        { dia: "2026-03-05", pct: 16, nivel: "alto", fatores: [{ nome: "Temperatura máxima", efeito: 25 }] },
    ];
    modelos.previsao.alertas.push(...extras);
    await page.setViewportSize({ width: 480, height: 800 });
    await page.reload();
    for (const id of ["#barra-alertas", "#tempo-conteudo"]) {
        const faixa = page.locator(id);
        await expect(faixa).toBeVisible();
        expect(await faixa.evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(true);
        expect(await faixa.evaluate((e) => getComputedStyle(e).scrollbarWidth)).toBe("none");
        await expect.poll(() => faixa.evaluate((e) => e.scrollLeft), { timeout: 8000 }).toBeGreaterThan(20);
        // Com o mouse em cima, continua correndo: a faixa nunca para.
        await faixa.hover();
        const antes = await faixa.evaluate((e) => e.scrollLeft);
        await page.waitForTimeout(900);
        expect(Math.abs((await faixa.evaluate((e) => e.scrollLeft)) - antes)).toBeGreaterThan(8);
        await page.mouse.move(2, 790);
    }
    // Quem pede menos movimento no sistema não vê nada correndo.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.reload();
    await expect(page.locator("#barra-alertas")).toBeVisible();
    await page.waitForTimeout(3500);
    expect(await page.locator("#barra-alertas").evaluate((e) => e.scrollLeft)).toBe(0);
});

test("Cenário: Tempo agora corre em esteira, sem salto, e o fechar fica no canto", async ({ page }, info) => {
    if (info.project.name === "celular") return;
    const faixa = page.locator("#tempo-conteudo");
    await expect(faixa).toBeVisible();
    // Passam várias cidades: a faixa corre sozinha e, ao fim da volta, retorna ao começo sem parar.
    expect(await faixa.evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(true);
    await expect.poll(() => faixa.evaluate((e) => e.scrollLeft), { timeout: 8000 }).toBeGreaterThan(20);
    const visto = new Set();
    for (let i = 0; i < 30; i++) { visto.add(Math.round(await faixa.evaluate((e) => e.scrollLeft) / 40)); await page.waitForTimeout(150); }
    expect(visto.size).toBeGreaterThan(3);
    // A cópia que fecha a volta não é lida nem alcançada pelo teclado.
    await expect(faixa.locator("[data-copia]").first()).toHaveAttribute("aria-hidden", "true");
    // O ✕ da previsão do tempo fica à direita do topo, como o de uma ocorrência.
    await page.locator("#tempo-titulo").click();
    const topo = await page.locator("#tempo-detalhes .d-topo").boundingBox();
    const fechar = await page.locator("#t-fechar").boundingBox();
    expect(topo.x + topo.width - (fechar.x + fechar.width)).toBeLessThan(30);
    expect(fechar.y - topo.y).toBeLessThan(30);
});

test("Cenário: Faixas que cabem na tela ficam paradas", async ({ page }) => {
    await page.setViewportSize({ width: 2400, height: 900 });
    await page.waitForTimeout(3500);
    // (O tempo agora tem tantas cidades que, mesmo larga, a faixa segue em esteira.)
    for (const id of ["#barra-alertas"]) {
        expect(await page.locator(id).evaluate((e) => e.scrollLeft)).toBe(0);
    }
});

test("Cenário: Filtros e exportação cabem numa linha só", async ({ page }) => {
    const opcoes = page.locator(".opcoes-alerta");
    await expect(opcoes).toBeVisible();
    expect(await opcoes.evaluate((d) => d.open)).toBe(false);
    await expect(page.getByLabel("Abrir detalhes no alerta")).toBeHidden();
    await opcoes.locator("summary").click();
    await expect(page.getByLabel("Abrir detalhes no alerta")).toBeVisible();
    await expect(page.getByLabel("Alertar só o filtrado")).toBeVisible();
    // Clicar fora recolhe de novo.
    await page.locator("h1").click();
    await expect(page.getByLabel("Abrir detalhes no alerta")).toBeHidden();
    if (test.info().project.name === "desktop") {
        const [busca, pdf] = await Promise.all([page.locator("#busca").boundingBox(), page.locator("#pdf").boundingBox()]);
        expect(Math.abs(busca.y - pdf.y)).toBeLessThan(30);
    }
});

test("Cenário: Ver o mapa por cidade", async ({ page }) => {
    // O mapa não tem aba própria: é outra forma de ver as Ocorrências.
    await expect(page.getByRole("tab", { name: "Mapa" })).toHaveCount(0);
    await page.getByRole("tab", { name: "Ocorrências" }).click();
    await page.getByRole("button", { name: "Mapa", exact: true }).click();
    await expect(page.getByRole("tab", { name: "Ocorrências" })).toHaveAttribute("aria-selected", "true");
    const circulos = page.locator("#mapa path.leaflet-interactive");
    await expect(circulos).toHaveCount(2);
    await expect(page.locator("#mapa")).toContainText("OpenStreetMap");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

    await circulos.first().click();
    await expect(page.getByLabel("Município", { exact: true })).not.toHaveValue("");
    await expect(circulos).toHaveCount(1);
});

test("Cenário: Ver o local no modal com rota", async ({ page }) => {
    await page.locator("#linhas tr", { hasText: "R1" }).click();
    const janela = page.locator("#detalhes");
    await expect(janela.locator(".leaflet-container")).toBeVisible();
    await expect(janela.locator("path.leaflet-interactive")).toHaveCount(1);
    await expect(janela.locator("#d-precisao")).toContainText("Endereço localizado");
    await expect(janela.getByRole("link", { name: "Ver no Google Maps" })).toHaveAttribute("href", /google\.com\/maps.*CASCAVEL/);
    await expect(janela.getByRole("link", { name: "Rota no Waze" })).toHaveAttribute("href", /waze\.com\/ul\?q=.*CASCAVEL.*navigate=yes/);
});

test("Cenário: Endereço não encontrado", async ({ page }) => {
    await page.locator("#linhas tr", { hasText: "R2" }).click();
    await expect(page.locator("#d-precisao")).toContainText("aproximado");
});

test("Cenário: Filtrar por qualquer município do Paraná", async ({ page }) => {
    const campo = page.getByLabel("Município", { exact: true });
    const opcoes = page.locator("#lista-municipios option");
    await expect(opcoes).toHaveCount(399);
    // Quem tem ocorrência vem primeiro, e a contagem acompanha o nome.
    expect(await opcoes.first().getAttribute("label")).toMatch(/\(\d+\)$/);
    expect(await page.locator("#lista-municipios option[value=CASCAVEL]").getAttribute("label")).toBe("CASCAVEL (1)");
    expect(await page.locator("#lista-municipios option[value=UMUARAMA]").getAttribute("label")).toBe("UMUARAMA (0)");

    await campo.fill("UMUARAMA");
    await expect(page.locator("#linhas tr")).toHaveCount(0);
    // Sem acento e em minúsculas também acha a cidade.
    await campo.fill("maringa");
    await expect(page.locator("#linhas tr")).toHaveCount(1);
    await campo.dispatchEvent("change");
    await expect(campo).toHaveValue("MARINGA");
});

test("Cenário: Digitar parte do nome não esconde a lista", async ({ page }) => {
    const campo = page.getByLabel("Município", { exact: true });
    const antes = await page.locator("#linhas tr").count();
    await campo.fill("MARI");
    await expect(page.locator("#linhas tr")).toHaveCount(antes);
    // Ao sair do campo com um texto que não é cidade, ele é limpo.
    await campo.dispatchEvent("change");
    await expect(campo).toHaveValue("");
    await campo.fill("MARINGA");
    await campo.fill("");
    await expect(page.locator("#linhas tr")).toHaveCount(antes);
});

test("Cenário: Mostrar, buscar e filtrar pelo bairro", async ({ page }) => {
    page.on("pageerror", (e) => console.log("ERRO", e.message));
    // Uma ocorrência nova abriria os detalhes sozinha; aqui o assunto é a lista.
    await opcoesDeAlerta(page).then(() => page.getByLabel("Abrir detalhes no alerta").uncheck());
    publicar([...iniciais, { ...nova("R3", "CASCAVEL"), endereco: "AVENIDA BRASIL, nº 500" }]);
    const linhas = page.locator("#linhas tr");
    // O bairro aparece junto do endereço, só onde o mapa informou.
    await expect(linhas.filter({ hasText: "R1" })).toContainText("nº 10 · Centro");
    await expect(linhas.filter({ hasText: "R3" })).toContainText("· Alto Alegre");
    await expect(linhas.filter({ hasText: "R2" })).not.toContainText("·");
    // A busca encontra pelo nome do bairro, sem acento nem maiúsculas.
    await page.locator("#busca").fill("alto alegre");
    await expect(linhas).toHaveCount(1);
    await expect(linhas.first()).toContainText("R3");
    await page.locator("#busca").fill("");
    await expect(linhas).toHaveCount(3);
    // O filtro tem os bairros da lista, com a contagem; digitar só parte do nome não esconde nada.
    const opcoes = page.locator("#lista-bairros option");
    await expect(opcoes).toHaveCount(2);
    expect(await opcoes.first().getAttribute("label")).toBe("Alto Alegre (1)");
    const campo = page.getByLabel("Bairro", { exact: true });
    await campo.fill("Cen");
    await expect(linhas).toHaveCount(3);
    await campo.fill("centro");
    await expect(linhas).toHaveCount(1);
    await expect(linhas.first()).toContainText("R1");
    await campo.dispatchEvent("change");
    await expect(campo).toHaveValue("Centro");
    // Os detalhes trazem o bairro, avisando de onde ele vem.
    await linhas.first().click();
    await expect(page.locator("#detalhes")).toContainText("Centro (segundo o mapa, pode ser aproximado)");
    await page.locator("#d-fechar").click();
    // Outro município tem outros bairros: o filtro de bairro é limpo.
    await page.getByLabel("Município", { exact: true }).fill("MARINGA");
    await expect(campo).toHaveValue("");
    await expect(linhas).toHaveCount(1);
});

test("Cenário: Recolher o menu lateral", async ({ page }, info) => {
    const botao = page.locator("#recolher");
    if (info.project.name !== "desktop") return expect(botao).toBeHidden();

    const largura = async (seletor) => (await page.locator(seletor).boundingBox()).width;
    const antes = await largura("main");
    // Aberto, o botão ocupa o menu de ponta a ponta e diz o que faz.
    expect(await largura("#recolher")).toBeGreaterThan(180);
    await expect(botao).toContainText("Recolher menu");
    await page.getByRole("button", { name: "Recolher menu" }).click();
    await expect.poll(() => largura(".lateral")).toBeLessThan(80);
    expect(await largura("main")).toBeGreaterThan(antes + 100);
    // Só com ícones, as visões continuam acessíveis pelo nome.
    await page.getByRole("tab", { name: "Ocorrências" }).click();
    await page.getByRole("button", { name: "Mapa", exact: true }).click();
    await expect(page.locator("#painel-mapa")).toBeVisible();

    await page.reload();
    await expect.poll(() => largura(".lateral")).toBeLessThan(80);
    await page.getByRole("button", { name: "Expandir menu" }).click();
    await expect.poll(() => largura(".lateral")).toBeGreaterThan(180);
});

test("Cenário: Mostrar um carregando no estilo do painel enquanto a análise é calculada", async ({ page }) => {
    let liberar;
    const segura = new Promise((r) => (liberar = r));
    await page.route("**/api/analise*", async (rota) => { await segura; await rota.continue(); });
    await page.getByRole("tab", { name: "Análise", exact: true }).click();
    const aviso = page.locator("#a-resumo");
    await expect(aviso).toContainText("Calculando a análise");
    await expect(aviso).toHaveAttribute("data-carregando", "true");
    await expect(aviso).toHaveAttribute("role", "status");
    await expect(page.locator("#a-esqueleto")).toBeVisible();
    // o anel usa a cor principal do tema
    expect(await aviso.evaluate((e) => getComputedStyle(e, "::before").borderTopColor)).toBe("rgb(179, 18, 27)");
    liberar();
    await expect(aviso).not.toHaveAttribute("data-carregando", "true");
    await expect(page.locator("#a-esqueleto")).toBeHidden();
    await expect(page.locator("#painel-analise")).toContainText("Pico dos acidentes de trânsito");
});

test("Cenário: Ver a análise no painel", async ({ page }) => {
    await page.getByRole("tab", { name: "Análise" }).click();
    const analise = page.locator("#painel-analise");
    await expect(analise).toContainText("01/01/2026 a 01/03/2026");
    await expect(analise).toContainText("Pico dos acidentes de trânsito");
    // Um número só para o futuro: a previsão fica na aba Previsão, e a Análise aponta para lá.
    await expect(analise.locator("#a-previsao")).toHaveCount(0);
    await expect(analise.locator("#a-ir-previsao")).toBeVisible();
    // Dividida em abas, como a previsão.
    await expect(analise.locator("#a-vias")).toBeHidden();
    await analise.getByRole("button", { name: "Gráficos" }).click();
    await expect(analise.locator("canvas").first()).toBeVisible();
    await expect(analise.locator("#a-explica")).toBeHidden();
    await analise.getByRole("button", { name: "Trânsito" }).click();
    await expect(analise.locator("#a-vias")).toBeVisible();
    await analise.getByRole("button", { name: "Cidades" }).click();
    await expect(analise.locator("#a-taxas")).toBeVisible();
    await expect(analise.locator("#a-cidade-hora canvas").first()).toBeVisible();
    await analise.getByRole("button", { name: "Resumo" }).click();
    await expect(analise.locator("#a-extremos tr").first()).toContainText("14/02/2026");
    await expect(analise.locator("#a-vias tr").first()).toContainText("AV BRASIL");
    await expect(analise.locator("#a-taxas tr").first()).toContainText("CASCAVEL");
    await expect(analise.locator("#a-veiculos-nota")).toContainText("100%");
    const explica = analise.locator("#a-explica");
    await expect(explica).toContainText("Em um dia comum");
    await expect(explica).toContainText("O dia da semana com mais movimento");
    await expect(explica).toContainText("O dia mais cheio do período foi 14/02/2026");
    await expect(explica).not.toContainText("próximos 7 dias");
    await analise.locator("#a-ir-previsao").click();
    await expect(page.locator("#painel-previsao")).toBeVisible();
    await page.getByRole("tab", { name: "Análise" }).click();

    await page.getByLabel("Município").fill("MARINGA");
    await expect(analise.locator("#a-resumo")).toContainText("60 ocorrências");
});

async function baixar(page) {
    const [arquivo] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /Baixar Excel/ }).click()]);
    const partes = [];
    for await (const parte of await arquivo.createReadStream()) partes.push(parte);
    return { nome: arquivo.suggestedFilename(), texto: Buffer.concat(partes).toString("utf8") };
}

test("Cenário: Baixar os dados em planilha", async ({ page }) => {
    publicar([...iniciais, nova("=R3", "CASCAVEL")]);
    await expect(page.locator("#linhas tr")).toHaveCount(3);
    await page.locator("#d-fechar").click();
    await page.getByLabel("Município").fill("CASCAVEL");
    const lista = await baixar(page);
    expect(lista.nome).toMatch(/^ocorrencias-.*\.csv$/);
    expect(lista.texto).toContain('"Data e hora";"Município"');
    expect(lista.texto).toContain('"R1"');
    // Texto do site não pode virar fórmula na planilha.
    expect(lista.texto).toContain(`"'=R3"`);
    expect(lista.texto).not.toMatch(/MARINGA|Masculino|30 anos/);

    await page.getByRole("tab", { name: "Análise" }).click();
    const analise = await baixar(page);
    expect(analise.nome).toMatch(/^analise-.*\.csv$/);
    expect(analise.texto).toContain('"Dia";"Ocorrências"');
    expect(analise.texto).toContain("registrado");
    // A previsão não é repetida aqui: ela fica na aba Previsão.
    expect(analise.texto).not.toContain("previsão");
});

test("Cenário: Gerar relatório em PDF", async ({ page }) => {
    // O arquivo é montado pelo painel: nada de janela de impressão.
    await page.evaluate(() => (window.print = () => (window.imprimiu = true)));
    await expect(page.locator("#linhas tr")).toHaveCount(2);
    const gerar = async () => {
        const [arquivo] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /Gerar PDF/ }).click()]);
        const partes = [];
        for await (const parte of await arquivo.createReadStream()) partes.push(parte);
        return { nome: arquivo.suggestedFilename(), texto: Buffer.concat(partes).toString("latin1") };
    };
    const lista = await gerar();
    expect(lista.nome).toMatch(/^relatorio-ocorrencias-.*\.pdf$/);
    expect(lista.texto.startsWith("%PDF")).toBe(true);
    for (const parte of ["Resumo", "Por tipo", "Lista de ocorr", "R1", "não oficial"]) expect(lista.texto).toContain(parte);
    expect(lista.texto).not.toContain("Masculino");

    await page.getByRole("tab", { name: "Análise" }).click();
    await expect(page.locator("#a-explica li").first()).toBeVisible();
    const analise = await gerar();
    expect(analise.nome).toMatch(/^relatorio-analise-/);
    for (const parte of ["Em um dia comum", "Vias com mais acidentes", "AV BRASIL"]) expect(analise.texto).toContain(parte);
    expect(await page.evaluate(() => window.imprimiu)).toBeUndefined();
});

test("Cenário: Consultar os batalhões", async ({ page }) => {
    await page.getByRole("tab", { name: "Batalhões" }).click();
    const painelUnidades = page.locator("#painel-batalhoes");
    await expect(painelUnidades).toContainText("193");
    await expect(painelUnidades.locator(".unidade")).toHaveCount(21);
    const cascavel = painelUnidades.locator(".unidade", { hasText: /^4º BBM/ });
    await expect(cascavel).toContainText("Rua General Osório, 2791");
    await expect(cascavel.getByRole("link", { name: "(45) 3220-0000" })).toHaveAttribute("href", "tel:4532200000");
    // As duas ocorrências de teste são do 1º BBM.
    await expect(painelUnidades.locator(".unidade", { hasText: "1º BBM" }).first()).toContainText("2 ocorrências nas últimas 24h");
    await expect(painelUnidades.locator(".unidade", { hasText: "14º BBM" })).toContainText("não informa");

    await page.getByRole("searchbox").fill("maringa");
    await expect(painelUnidades.locator(".unidade:visible")).toHaveCount(1);
});

test("Cenário: Relatório da visão geral leva os gráficos", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "a visão geral só existe no computador");
    await page.setViewportSize({ width: 1366, height: 900 });
    // Quem prefere imprimir usa o atalho do navegador.
    await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
    await page.setViewportSize({ width: 760, height: 1000 });
    await page.emulateMedia({ media: "print" });
    await expect(page.locator("#painel-graficos img.impresso").first()).toBeVisible();
    await expect(page.locator("#linhas tr").first()).toBeVisible();
});

test("Cenário: Barra de alertas da previsão com o peso de cada um", async ({ page }) => {
    modelos.previsao.alertas.push({ dia: "2026-03-05", pct: 31, nivel: "critico", fatores: [{ nome: "Feriado e emendas", efeito: 40 }] });
    try {
        await page.reload();
        const barra = page.locator("#barra-alertas");
        await expect(barra).toBeVisible();
        // O mais pesado vem primeiro e cada nível tem sua cor.
        await expect(barra.locator(".alerta-chip").first()).toHaveAttribute("data-nivel", "critico");
        await expect(barra.locator(".alerta-chip").first()).toContainText("Crítico");
        await expect(barra.locator(".alerta-chip").first()).toContainText("+31%");
        await expect(barra.locator(".alerta-chip").nth(1)).toHaveAttribute("data-nivel", "alto");
        const cores = await barra.locator(".alerta-chip").evaluateAll((c) => c.map((x) => getComputedStyle(x).borderLeftColor));
        expect(new Set(cores).size).toBe(2);
        // Vale em qualquer visão e leva ao dia no clique.
        await page.getByRole("tab", { name: "Histórico" }).click();
        await expect(barra).toBeVisible();
        await barra.locator(".alerta-chip").first().locator("button.abrir").click();
        await expect(page.locator("#painel-previsao")).toBeVisible();
        await expect(page.locator("#p-dias button").nth(3)).toHaveAttribute("aria-pressed", "true");
        // Alerta não tem como ser dispensado: continua na barra, mesmo depois de recarregar.
        await expect(barra.locator("button.fechar")).toHaveCount(0);
        await page.reload();
        await expect(page.locator("#barra-alertas .alerta-chip")).toHaveCount(2);
    } finally {
        modelos.previsao.alertas.pop();
    }
});

test("Cenário: Receber o alerta da previsão sem recarregar", async ({ page }) => {
    // A primeira leitura só guarda o que já existe; um alerta novo vira aviso na página.
    await page.evaluate(() => conferirAlertasPrevisao());
    await expect(page.locator(".toast")).toHaveCount(0);
    modelos.previsao.alertas.push({ dia: "2026-03-05", pct: -22, fatores: [{ nome: "Feriado e emendas", efeito: -30 }] });
    try {
        await page.evaluate(() => conferirAlertasPrevisao());
        await expect(page.locator(".toast")).toContainText("05/03");
        await expect(page.locator(".toast")).toContainText("22% abaixo");
        // O aviso do alerta não some sozinho nem ao clicar; só o × o fecha, sem mudar de visão.
        await page.waitForTimeout(500);
        await expect(page.locator(".toast")).toHaveCount(1);
        const aba = await page.locator("[data-aba].ativa, [data-aba][aria-selected=true]").first().getAttribute("data-aba");
        await page.getByLabel("Fechar este aviso").click();
        await expect(page.locator(".toast")).toHaveCount(0);
        expect(await page.locator("[data-aba].ativa, [data-aba][aria-selected=true]").first().getAttribute("data-aba")).toBe(aba);
        // O mesmo alerta não avisa de novo.
        await page.evaluate(() => conferirAlertasPrevisao());
        await expect(page.locator(".toast")).toHaveCount(0);
    } finally {
        modelos.previsao.alertas.pop();
    }
});

test("Cenário: Os arquivos do painel não ficam velhos no navegador", async ({ page }) => {
    for (const caminho of ["/app.js", "/modelos.js", "/"]) {
        const resposta = await page.request.get(endereco + caminho);
        expect(resposta.headers()["cache-control"]).toBe("no-cache");
    }
});

// Hoje (02/03, meio-dia): em Cascavel 20 ocorrências entre 8h e 11h; no estado, 8 por hora.
const diasDeTempo = [4.6, 45.2, 0, 1, 0, 0, 2].map((chuva, i) => ({
    dia: `2026-03-0${i + 2}`, descricao: chuva >= 30 ? "Tempestade" : "Céu limpo", icone: chuva >= 30 ? "⛈️" : "☀️", max: 31, min: 18, chuva, prob: 70, rajada: 26,
}));
const PONTOS = { CURITIBA: [-25.43, -49.27], LONDRINA: [-23.31, -51.16], CASCAVEL: [-24.96, -53.46] };
const tempoDe = (municipio, temperatura, aviso = null) => ({
    municipio, lat: (PONTOS[municipio] || [-24.5, -52])[0], lon: (PONTOS[municipio] || [-24.5, -52])[1], temperatura, sensacao: temperatura + 2, umidade: 55, chuva: 0.2, vento: 12, rajada: 26,
    descricao: "Céu limpo", icone: "☀️", max: 31, min: 18, chuvaDia: 4.6, probChuva: 70, dias: diasDeTempo, aviso,
});
const climaFalso = (municipio) => (municipio
    ? tempoDe(municipio.toUpperCase(), 27, municipio === "CASCAVEL" ? "Chuva forte prevista hoje (30 mm ou mais)." : null)
    : { estado: [tempoDe("CURITIBA", 21), tempoDe("LONDRINA", 29, "Rajadas fortes previstas hoje (60 km/h ou mais)."), ...["MARINGA", "CASCAVEL", "PONTA GROSSA", "FOZ DO IGUACU", "GUARAPUAVA", "PARANAGUA", "TOLEDO", "APUCARANA", "PARANAVAI", "UMUARAMA", "PATO BRANCO", "FRANCISCO BELTRAO"].map((n) => tempoDe(n, 24))], dias: diasDeTempo });

let hojeEscolhido = null; // cada teste pode definir o que "já aconteceu hoje"
function hojeFalso(municipio) {
    if (hojeEscolhido) return hojeEscolhido;
    const horas = Array.from({ length: 24 }, (_, h) => (h >= 12 ? 0 : municipio ? (h >= 8 ? 5 : 0) : 8));
    return { dia: "2026-03-02", hora: 12, minuto: 0, horas, total: horas.reduce((s, n) => s + n, 0) };
}

test("Cenário: Acompanhar hoje se a previsão está acertando", async ({ page }) => {
    await page.getByRole("tab", { name: "Previsão" }).click();
    const previsao = page.locator("#painel-previsao");
    await page.getByLabel("Município").fill("CASCAVEL");
    const hoje = previsao.locator("#p-hoje");
    await expect(hoje).toContainText("20 ocorrências");
    await expect(hoje).toContainText("o modelo esperava 12 até agora");
    await expect(hoje).toContainText("20 no dia todo");
    await expect(hoje).toContainText("acima do ritmo");
    // O gráfico por hora mostra o que já aconteceu ao lado do previsto.
    const series = () => page.evaluate(() => echarts.getInstanceByDom(document.getElementById("p-horas")).getOption().series.map((s) => s.name));
    await expect.poll(series).toEqual(["esperado", "aconteceu"]);
    // No estado inteiro valem os números do estado.
    await page.getByLabel("Município").fill("");
    await expect(hoje).toContainText("96 ocorrências");
    // Outro dia da semana não mostra o acompanhamento de hoje.
    await previsao.locator("#p-dias button").nth(2).click();
    await expect(hoje).toBeHidden();
});

test("Cenário: Ligar e desligar o envio ao Discord", async ({ page }) => {
    await page.getByRole("tab", { name: "Configurações" }).click();
    const config = page.locator("#painel-config");
    await expect(config).toBeVisible();
    await expect(config.locator("#cfg-estado")).toContainText("Ligado");
    await expect(page.getByRole("switch", { name: /Enviar as ocorrências ao Discord/ })).toBeChecked();
    // Filtros da lista não fazem sentido aqui.
    await expect(page.locator("#municipio")).toBeHidden();
    await page.getByRole("switch").uncheck();
    await expect(config.locator("#cfg-estado")).toContainText("Desligado");
    await expect(config.locator("#cfg-aviso")).toContainText("Discord desligado");
    expect(configuracao.webhookAtivo()).toBe("");
    // Desligar não apaga a URL: dá para religar.
    await page.getByRole("switch").check();
    await expect(config.locator("#cfg-estado")).toContainText("Ligado");
    expect(configuracao.webhookAtivo()).toBe(WEBHOOK);
});

test("Cenário: Trocar a URL do webhook sem expor o segredo", async ({ page }) => {
    await page.getByRole("tab", { name: "Configurações" }).click();
    const config = page.locator("#painel-config");
    // O navegador só recebe o final da URL.
    await expect(config.locator("#cfg-estado")).toContainText("…ABCDEF");
    await expect(page.locator("body")).not.toContainText("segredoABCDEF");
    const bruto = await page.request.get(`${endereco}/api/configuracao`, { headers: { "x-painel": "1" } });
    expect(await bruto.text()).not.toContain("123456789");
    expect((await page.request.get(`${endereco}/api/configuracao`)).status()).toBe(403);
    expect((await page.request.put(`${endereco}/api/configuracao`, { data: { intervaloS: 20 } })).status()).toBe(403);

    await config.getByLabel("URL do webhook").fill("https://exemplo.com/hook");
    await config.getByRole("button", { name: "Salvar webhook" }).click();
    await expect(config.locator("#cfg-aviso")).toContainText("webhook do Discord");
    expect(configuracao.webhook()).toBe(WEBHOOK);

    await config.getByLabel("URL do webhook").fill("https://discord.com/api/webhooks/987654321/novoGHIJKL");
    await config.getByRole("button", { name: "Salvar webhook" }).click();
    await expect(config.locator("#cfg-aviso")).toContainText("Webhook salvo");
    await expect(config.locator("#cfg-estado")).toContainText("…GHIJKL");
    await expect(config.getByLabel("URL do webhook")).toHaveValue("");

    await config.getByRole("button", { name: "Remover webhook" }).click();
    await expect(config.locator("#cfg-estado")).toContainText("Sem webhook");
    await expect(page.getByRole("switch")).toBeDisabled();
});

test("Cenário: Testar o envio", async ({ page }) => {
    await page.getByRole("tab", { name: "Configurações" }).click();
    const config = page.locator("#painel-config");
    await config.getByRole("button", { name: "Enviar mensagem de teste" }).click();
    await expect(config.locator("#cfg-aviso")).toContainText("Mensagem de teste enviada");
    expect(testes).toBe(1);
    falhaNoTeste = true;
    await config.getByRole("button", { name: "Enviar mensagem de teste" }).click();
    await expect(config.locator("#cfg-aviso")).toContainText("404");
});

test("Cenário: Mudar o intervalo da consulta", async ({ page }) => {
    await page.getByRole("tab", { name: "Configurações" }).click();
    const config = page.locator("#painel-config");
    await expect(config.getByLabel("Intervalo entre consultas (segundos)")).toHaveValue("90");
    await config.getByLabel("Intervalo entre consultas (segundos)").fill("5");
    await config.getByRole("button", { name: "Salvar intervalo" }).click();
    await expect(config.locator("#cfg-aviso")).toContainText("entre 10 e 3600");
    expect(configuracao.intervaloMs()).toBe(90000);
    await config.getByLabel("Intervalo entre consultas (segundos)").fill("20");
    await config.getByRole("button", { name: "Salvar intervalo" }).click();
    await expect(config.locator("#cfg-aviso")).toContainText("Intervalo de 20 s salvo");
    expect(configuracao.intervaloMs()).toBe(20000);
});

// Fim do dia (23:01) em Cascavel com 16,3 previstos, e `real` ocorrências já registradas.
async function fechamentoDoDia(page, real) {
    const dia = modelos.previsao.regioes.CASCAVEL[0];
    const original = { total: dia.total, horas: dia.horas };
    dia.total = 16.3;
    dia.horas = Array(24).fill(16.3 / 24);
    const horas = Array(24).fill(0);
    for (let i = 0; i < real; i++) horas[i % 23]++;
    hojeEscolhido = { dia: "2026-03-02", hora: 23, minuto: 1, horas, total: real };
    await page.getByRole("tab", { name: "Previsão" }).click();
    await page.getByLabel("Município").fill("CASCAVEL");
    return () => Object.assign(dia, original);
}

test("Cenário: Variação normal não vira alarme", async ({ page }) => {
    const restaurar = await fechamentoDoDia(page, 18);
    try {
        const hoje = page.locator("#p-hoje");
        await expect(hoje).toContainText("18 ocorrências");
        await expect(hoje).toContainText("dentro do esperado");
        await expect(hoje).toContainText("a menos de 10%");
        await expect(hoje).not.toContainText("ficou curta");
        await expect(page.locator("#p-cartao-hoje")).not.toHaveAttribute("data-nivel", /.+/);
    } finally { restaurar(); }
});

test("Cenário: Passar um pouco do previsto pede atenção", async ({ page }) => {
    const restaurar = await fechamentoDoDia(page, 24);
    try {
        await expect(page.locator("#p-hoje")).toContainText("um pouco fora do normal");
        await expect(page.locator("#p-cartao-hoje")).toHaveAttribute("data-nivel", "atencao");
    } finally { restaurar(); }
});

test("Cenário: Passar muito do previsto é dia atípico", async ({ page }) => {
    const restaurar = await fechamentoDoDia(page, 30);
    try {
        await expect(page.locator("#p-hoje")).toContainText("bem fora do previsto");
        await expect(page.locator("#p-hoje")).toContainText("dia atípico ou o modelo errou");
        await expect(page.locator("#p-cartao-hoje")).toHaveAttribute("data-nivel", "alto");
    } finally { restaurar(); }
});

test("Cenário: Avaliar o modelo contra referências simples", async ({ page }) => {
    await page.getByRole("tab", { name: "Previsão" }).click();
    const previsao = page.locator("#painel-previsao");
    await previsao.getByRole("button", { name: "Modelos" }).click();
    // O erro do modelo ao lado das referências, e quanto ele ganha da melhor.
    await expect(previsao.locator("#p-referencias tr")).toHaveCount(4);
    await expect(previsao.locator("#p-referencias")).toContainText("Mesmo dia da semana (8 semanas)");
    await expect(previsao.locator("#p-ganho")).toContainText("15%");
    // A faixa de 80%: em quantos dias o real caiu dentro, e para que lado errou.
    await expect(previsao.locator("#p-calibracao")).toContainText("76%");
    await expect(previsao.locator("#p-calibracao")).toContainText("honesta");
    await expect(previsao.locator("#p-calibracao")).toContainText("acima");
    // Onde o modelo erra mais.
    await expect(previsao.locator("#p-segmentos tr")).toHaveCount(3);
    await expect(previsao.locator("#p-segmentos")).toContainText("Feriado");
    await expect(previsao.locator("#p-segmentos tr").first()).toContainText("-14");
    // Versão do modelo que gerou a previsão.
    await expect(previsao.locator("#p-versao")).toContainText("diario-ridge-arvores-v4");
    await expect(previsao.locator("#p-versao")).toContainText("01/03/2026");
});

test("Cenário: Prever um pouco acima do que aconteceu não é erro", async ({ page }) => {
    await page.getByRole("tab", { name: "Previsão" }).click();
    const previsao = page.locator("#painel-previsao");
    await previsao.getByRole("button", { name: "Acertos e erros" }).click();
    // A margem vai de 10% abaixo até 25% acima, e o painel diz isso.
    await expect(previsao.locator("#p-regra-acerto")).toContainText("de 10% abaixo até 25% acima");
    // Cada erro diz de que lado ficou: 400 previstos para 300 reais é acima do real.
    await expect(previsao.locator("#p-conferencia tr").nth(1)).toContainText("Errou, acima do real");
    // Numa cidade o acerto é a faixa esperada, não a margem: 22 reais para 15 previstos (faixa de 10 a 20) fica fora, acima do esperado.
    await page.getByLabel("Município").fill("CASCAVEL");
    await expect(previsao.locator("#p-conferencia tr").nth(1)).toContainText("Fora da faixa, acima do esperado");
    await expect(previsao.locator("#p-regra-acerto")).toContainText("faixa esperada");
    await expect(previsao.locator("#p-regra-acerto")).not.toContainText("25% acima");
    await previsao.getByRole("button", { name: "Modelos" }).click();
    await expect(previsao.locator("#p-cidades-nota")).toContainText("faixa esperada de 80%");
});

test("Cenário: Ver os acertos e erros com um município filtrado", async ({ page }) => {
    await page.getByRole("tab", { name: "Previsão" }).click();
    const previsao = page.locator("#painel-previsao");
    await page.getByLabel("Município").fill("CASCAVEL");
    await previsao.getByRole("button", { name: "Acertos e erros" }).click();
    // A lista é da cidade, não do estado: 21 previstos e 20 reais, e não os 290 e 300 do Paraná.
    await expect(previsao.locator("#p-conferencia tr")).toHaveCount(2);
    await expect(previsao.locator("#p-conferencia tr").first()).toContainText("21 (15 a 27)");
    await expect(previsao.locator("#p-conferencia tr").first()).toContainText("✔ Dentro da faixa");
    await expect(previsao.locator("#p-conferencia tr").nth(1)).toContainText("15 (10 a 20)");
    await expect(previsao.locator("#p-conferencia tr").nth(1)).toContainText("✖ Fora da faixa, acima do esperado");
    await expect(previsao.locator("#p-conferencia tr").nth(1)).toContainText("simulada");
    await expect(previsao.locator("#p-placar")).toContainText("Ficou dentro da faixa esperada em 1 de 2 dias em CASCAVEL");
    await expect(previsao.locator("#p-placar")).not.toContainText("estado inteiro");
    // O estado inteiro não ganha o aviso de cidade, e a regra de acerto muda para cidades pequenas.
    await expect(previsao.locator("#p-regra-acerto")).toContainText("faixa esperada");
    await page.getByLabel("Município").fill("");
    await expect(previsao.locator("#p-conferencia tr").first()).toContainText("290");
    await expect(previsao.locator("#p-regra-acerto")).not.toContainText("1 ocorrência");
    // O aviso de saúde do modelo é do estado: some quando a lista é de uma cidade.
    await page.getByLabel("Município").fill("CASCAVEL");
    await expect(previsao.locator("#p-saude")).toBeHidden();
});

test("Cenário: Entender por que um dia que já passou deu aquele resultado", async ({ page }) => {
    await page.getByRole("tab", { name: "Previsão" }).click();
    const previsao = page.locator("#painel-previsao");
    await previsao.getByRole("button", { name: "Acertos e erros" }).click();
    const cartao = previsao.locator("#p-cartao-passado");
    await expect(cartao).toBeHidden();
    // Só o dia que o modelo sabe explicar é clicável.
    await expect(previsao.locator("#p-conferencia tr[data-dia]")).toHaveCount(3);
    await previsao.locator("#p-conferencia tr[data-dia]").first().click();
    await expect(cartao).toBeVisible();
    await expect(cartao.locator("h2")).toContainText("Por que domingo, 01/03");
    const texto = cartao.locator("#p-passado");
    await expect(texto).toContainText("previu 290 e aconteceram 300");
    await expect(texto).toContainText("10 abaixo");
    await expect(texto).toContainText("Dia da semana (domingo) -12,4");
    await expect(texto).toContainText("choveu 18 mm");
    await expect(texto).toContainText("teria previsto 304");
    await expect(texto).toContainText("explica 10 dos 10");
    await expect(texto).toContainText("Acima do normal: APH 130 (normal 112), CURITIBA 60 (normal 50)");
    await expect(texto).toContainText("Abaixo do normal: Incêndio 6 (normal 11), LONDRINA 8 (normal 14)");
    // Relatório do dia: todos os tipos, do mais frequente para o menos, com total.
    const tipos = cartao.locator("#p-tipos tbody tr");
    await expect(tipos).toHaveCount(4);
    await expect(tipos.nth(0)).toContainText("APH");
    await expect(tipos.nth(0)).toContainText("130");
    await expect(tipos.nth(0)).toContainText("112");
    await expect(tipos.nth(0)).toContainText("+18");
    await expect(tipos.nth(3)).toContainText("Total");
    await expect(tipos.nth(3)).toContainText("206");
    await expect(cartao.locator("#p-passado-nota")).toContainText("não prova a causa");
    await expect(texto).not.toContainText("Recalculando");
    // Quando a previsão guardada difere da recalculada, o texto avisa e explica a recalculada.
    await previsao.locator("#p-conferencia tr[data-dia]").nth(1).click();
    await expect(texto).toContainText("Recalculando com o que se sabia na véspera, o modelo chega a 395");
    await expect(texto).toContainText("a previsão guardada na época foi 400");
    await expect(texto).toContainText("Nenhum tipo de ocorrência nem cidade se afastou do normal");
    // Com uma cidade escolhida a conferência é da cidade e a explicação (do estado) some.
    await page.getByLabel("Município").fill("CASCAVEL");
    await expect(cartao).toBeHidden();
    await expect(previsao.locator("#p-conferencia tr[data-dia]")).toHaveCount(0);
});

test("Cenário: Um dia com a coleta parada não conta como erro do modelo", async ({ page }) => {
    await page.getByRole("tab", { name: "Previsão" }).click();
    const previsao = page.locator("#painel-previsao");
    await previsao.getByRole("button", { name: "Acertos e erros" }).click();
    const linha = previsao.locator("#p-conferencia tr[data-incompleto]");
    await expect(linha).toHaveCount(1);
    await expect(linha).toContainText("⚠ Dados incompletos");
    await expect(linha).not.toContainText("Errou");
    await expect(linha).not.toContainText("Acertou");
    // Fora do placar: dos 3 dias conferidos, 2 valem e 1 acertou.
    await expect(previsao.locator("#p-placar")).toContainText("Acertou 1 de 2 dias");
    await expect(previsao.locator("#p-placar")).toContainText("1 dia com a coleta parada ficou fora da conta");
    // O motivo aparece ao clicar.
    await linha.click();
    const cartao = previsao.locator("#p-cartao-passado");
    await expect(cartao).toBeVisible();
    await expect(cartao.locator("h2")).toContainText("dados incompletos");
    await expect(cartao.locator("#p-passado")).toContainText("10 horas seguidas sem registrar nenhuma ocorrência");
    await expect(cartao.locator("#p-passado")).toContainText("Não dá para dizer que o modelo errou");
});

test("Cenário: Município sem previsão própria é conferido junto com os demais", async ({ page }) => {
    await page.getByRole("tab", { name: "Previsão" }).click();
    const previsao = page.locator("#painel-previsao");
    await page.getByLabel("Município").fill("MARINGA");
    await previsao.getByRole("button", { name: "Acertos e erros" }).click();
    await expect(previsao.locator("#p-conferencia tr")).toHaveCount(1);
    await expect(previsao.locator("#p-placar")).toContainText("demais municípios somados");
    await expect(previsao.locator("#p-placar")).toContainText("MARINGA não tem previsão própria");
});

test("Cenário: Saber em quais cidades o modelo acerta", async ({ page }) => {
    await page.getByRole("tab", { name: "Previsão" }).click();
    const previsao = page.locator("#painel-previsao");
    await previsao.getByRole("button", { name: "Modelos" }).click();
    const linhas = previsao.locator("#p-cidades tr");
    await expect(linhas).toHaveCount(2);
    // Da mais movimentada para a menos, com ocorrências por dia, erro, viés, conta simples e ganho.
    await expect(linhas.first()).toContainText("Demais municípios");
    await expect(linhas.nth(1)).toContainText("CASCAVEL");
    await expect(linhas.nth(1)).toContainText("20,4");
    await expect(linhas.nth(1)).toContainText("3,1");
    await expect(linhas.nth(1)).toContainText("-0,4");
    await expect(linhas.nth(1)).toContainText("4,2");
    await expect(linhas.nth(1)).toContainText("+26%");
    await expect(linhas.nth(1)).toContainText("70%");
    // Quem não ganha da conta simples fica marcado.
    await expect(linhas.first()).toHaveAttribute("data-fraco", "1");
    await expect(linhas.nth(1)).not.toHaveAttribute("data-fraco", "1");
    await expect(previsao.locator("#p-cidades-nota")).toContainText("1 de 2");
    // Clicar na cidade filtra o painel e abre Acertos e erros.
    await linhas.nth(1).getByRole("button", { name: "CASCAVEL" }).click();
    await expect(page.getByLabel("Município")).toHaveValue("CASCAVEL");
    await expect(previsao.getByRole("button", { name: "Acertos e erros" })).toHaveAttribute("aria-pressed", "true");
    await expect(previsao.locator("#p-placar")).toContainText("CASCAVEL");
});

test("Cenário: Ver a previsão por cidade e hora", async ({ page }) => {
    await page.getByRole("tab", { name: "Previsão" }).click();
    const previsao = page.locator("#painel-previsao");
    await expect(previsao.locator("#p-dias button")).toHaveCount(7);
    // No dia selecionado, a data precisa ser legível sobre o vermelho.
    await expect(previsao.locator("#p-dias button[aria-pressed=true] span")).toHaveCSS("color", "rgb(255, 255, 255)");
    await expect(previsao.locator("#p-resumo")).toContainText("Paraná");
    await expect(previsao.locator("#p-modelos tr")).toHaveCount(2);
    // A visão é dividida em abas para não ficar com uma rolagem longa.
    await expect(previsao.locator("#p-conferencia")).toBeHidden();
    await previsao.getByRole("button", { name: "Acertos e erros" }).click();
    await expect(previsao.locator("#p-conferencia")).toBeVisible();
    // Previsão por tipo de ocorrência, só no total do estado.
    await previsao.getByRole("button", { name: "Próximos dias" }).click();
    await expect(previsao.locator("#p-grupos tr")).toHaveCount(2);
    await expect(previsao.locator("#p-grupos tr").first()).toContainText("Atendimento médico");
    await expect(previsao.locator("#p-grupos tr").first()).toContainText("120");
    await previsao.getByRole("button", { name: "Acertos e erros" }).click();
    // Quando o erro recente passa do que o teste mostrava, o painel avisa.
    await expect(previsao.locator("#p-saude")).toContainText("errando mais que o normal");
    await expect(previsao.locator("#p-saude")).toContainText("21% dos dias foram acertos");
    await expect(previsao.locator("#p-explica")).toBeHidden();
    await previsao.getByRole("button", { name: "Modelos" }).click();
    await expect(previsao.locator("#p-modelos")).toBeVisible();
    await previsao.getByRole("button", { name: "Próximos dias" }).click();
    await expect(previsao.locator("#p-horas canvas")).toBeVisible();
    // Explicação em texto: ninguém precisa interpretar o gráfico.
    const explica = previsao.locator("#p-explica");
    await expect(explica).toContainText("cerca de 300 ocorrências no Paraná");
    await expect(explica).toContainText("maior movimento deve ser às 18h, com cerca de 75");
    await expect(explica).toContainText("não é uma certeza");
    await expect(explica).toContainText("Com 80% de confiança, o total deve ficar entre 270 e 335");
    await expect(explica).toContainText("35 ocorrências");
    await previsao.locator("#p-dias button").last().click();
    await expect(explica).toContainText("cerca de 306 ocorrências");

    // Por que esse número: os fatores do dia escolhido e o alerta de dia fora do normal.
    await previsao.locator("#p-dias button").first().click();
    await expect(previsao.locator("#p-porque")).toContainText("Chuva");
    await expect(previsao.locator("#p-porque")).toContainText("+3");
    // As barras têm tamanho e cor: vermelho soma, azul tira.
    await expect(previsao.locator("#p-porque li.mais i").first()).toHaveCSS("background-color", /rgb\(/);
    expect(await previsao.locator("#p-porque li.mais i").first().evaluate((i) => i.getBoundingClientRect().width)).toBeGreaterThan(5);
    await expect(previsao.locator("#p-alerta")).toContainText("18% acima do normal");
    await expect(previsao.locator("#p-alerta")).toContainText("Chuva");
    await expect(previsao.locator("#p-dias button").nth(1)).toContainText("⚠");
    await previsao.locator("#p-dias button").nth(1).click();
    await expect(previsao.locator("#p-porque")).toContainText("Feriado e emendas");
    await previsao.locator("#p-dias button").first().click();

    // Lista do que a previsão acertou e errou.
    await expect(previsao.locator("#p-placar")).toContainText("1 de 2 dias");
    await expect(previsao.locator("#p-conferencia tr")).toHaveCount(3);
    await expect(previsao.locator("#p-conferencia tr").first()).toContainText("Acertou");
    await expect(previsao.locator("#p-conferencia tr").nth(1)).toContainText("Errou");
    await expect(previsao.locator("#p-conferencia tr").nth(1)).toContainText("simulada");
    await expect(previsao.locator("#p-conferencia tr").last()).toContainText("Dados incompletos");

    await page.getByLabel("Município").fill("CASCAVEL");
    await expect(previsao.locator("#p-resumo")).toContainText("CASCAVEL");
    // Acertos e erros passam a ser os da cidade (veja os cenários próprios abaixo).
    await expect(previsao.locator("#p-cartao-conferencia")).toBeAttached();
    await expect(previsao.locator("#p-placar")).not.toContainText("estado inteiro");
    // Numa cidade o quadro vem do SHAP do modelo por hora: o dia inteiro e, ao clicar numa barra, aquela hora.
    await expect(previsao.locator("#p-porque")).toContainText("Mesmo dia da semana nas últimas 8 semanas");
    await expect(previsao.locator("#p-titulo-porque")).toContainText("CASCAVEL");
    await previsao.evaluate(() => Modelos.escolherHora(18));
    await expect(previsao.locator("#p-titulo-porque")).toContainText("18h");
    await expect(previsao.locator("#p-porque")).toContainText("Média desta hora nas últimas 8 semanas");
    await expect(previsao.locator("#p-porque")).toContainText("4,2 por hora");
    await previsao.evaluate(() => Modelos.escolherHora(null));
    await expect(previsao.locator("#p-titulo-porque")).not.toContainText("18h");
    await expect(previsao.locator("#p-dias button").first()).toContainText("20");
    // Cidade sem previsão própria usa o conjunto das demais.
    await page.getByLabel("Município").fill("MARINGA");
    await expect(previsao.locator("#p-resumo")).toContainText("demais municípios");
});

test("Cenário: Escolher as bases de ambulância", async ({ page }) => {
    await page.getByRole("tab", { name: "Ambulâncias" }).click();
    const bases = page.locator("#painel-cobertura");
    await expect(bases).toContainText("pelas estradas");
    await expect(bases.locator("#c-explica")).toContainText("Hoje, com unidades em 1 cidade");
    // Teste com o tempo: as bases escolhidas no passado contra os últimos dias.
    await expect(bases.locator("#c-explica")).toContainText("Teste com o tempo");
    await expect(bases.locator("#c-explica")).toContainText("cobririam 58,2% do que aconteceu depois");
    await expect(bases.locator("#c-explica")).toContainText("a escolha do passado continua valendo");
    // Para que serve: onde, com as bases de hoje, ainda falta cobertura, e quantos chamados se esperam ali amanhã.
    const falta = bases.locator("#c-cartao-falta");
    await expect(falta).toContainText("90% dos atendimentos acontecem fora do alcance");
    await expect(falta.locator("tbody tr")).toHaveCount(2);
    await expect(falta.locator("tbody tr").first()).toContainText("CURITIBA");
    await expect(falta.locator("tbody tr").first()).toContainText("181");
    await expect(falta.locator("tbody tr").first()).toContainText("480 km");
    await page.locator("#c-bases").fill("1");
    await expect(bases.locator("#c-resumo")).toContainText("60%");
    await expect(bases.locator("#c-lista li")).toHaveCount(1);
    await expect(bases.locator("#c-explica")).toContainText("6 de cada 10 atendimentos");
    await expect(bases.locator("#c-explica")).toContainText("Uma base a mais cobriria 40 pontos");
    await page.locator("#c-raio").selectOption("30");
    await page.locator("#c-bases").fill("2");
    await expect(bases.locator("#c-resumo")).toContainText("100%");
    await expect(bases.locator("#c-lista li")).toHaveCount(2);
    await expect(bases.locator("#c-mapa path.leaflet-interactive").first()).toBeAttached();
});

test("Cenário: Botões do cabeçalho só com ícone", async ({ page }) => {
    const atualizar = page.getByRole("button", { name: "Atualizar agora" });
    await expect(atualizar).toHaveText("↻");
    await expect(atualizar).toHaveAttribute("title", "Atualizar agora");
    const alertas = page.getByRole("button", { name: "Ativar alertas" });
    await expect(alertas).toHaveText("🔕");
    await alertas.click();
    await expect(page.getByRole("button", { name: "Alertas ativos" })).toHaveText("🔔");
});

test("Cenário: Avisar quando o monitor ficou parado", async ({ page }) => {
    const agora = Date.now();
    painel.configurar({ parada: { de: agora - 7 * 3600 * 1000, ate: agora, horas: 7 } });
    const aviso = page.locator("#aviso");
    await expect(aviso).toBeVisible();
    await expect(aviso).toContainText("O monitor ficou parado por 7 horas");
    await expect(aviso).toContainText("últimas 24 horas");
});
