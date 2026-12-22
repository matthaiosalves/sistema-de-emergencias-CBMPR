// O roteiro da demonstração: o que se fala (e aparece de legenda) e o que se faz na tela em cada cena.
const aba = (page, nome) => page.getByRole("tab", { name: nome });

module.exports = [
    {
        segurarConexaoMs: 4200,
        fala: "Este é o Painel de Ocorrências: um projeto pessoal que acompanha, em tempo real, as ocorrências do Corpo de Bombeiros do Paraná. Os dados desta demonstração são fictícios.",
        legenda: "Painel de Ocorrências · acompanha em tempo real as ocorrências dos Bombeiros do Paraná (dados fictícios)",
        acao: async ({ page, pausa }) => { await page.locator("#carregando").waitFor({ state: "hidden", timeout: 15000 }); await pausa(500); },
    },
    {
        fala: "Na visão geral, os indicadores mostram se o movimento está acima ou abaixo do normal para este dia e horário, e as ocorrências graves aparecem em destaque.",
        acao: async ({ page, ir, pausa }) => {
            await ir(page.locator(".indicadores").first(), 30);
            await pausa(2500);
            await ir(page.locator("#destaques"), 30);
        },
    },
    {
        fala: "Cada ocorrência abre com os detalhes, o mapa do local e atalhos para o Google Maps, o Waze e o WhatsApp. O visto indica que os bombeiros já completaram o registro.",
        acao: async ({ page, clicar, pausa }) => {
            await clicar(page.locator("#linhas tr").nth(2));
            await page.locator("#detalhes").waitFor({ state: "visible" });
            await pausa(7000);
            await page.locator("#d-fechar").click();
        },
    },
    {
        fala: "Clicando no tempo, abre a previsão dos próximos sete dias e um mapa com a chuva de hoje em cada cidade.",
        acao: async ({ page, clicar, pausa }) => {
            await clicar(page.locator("#tempo .tempo-chip:not(.tempo-aviso)").nth(3));
            await page.locator("#tempo-detalhes").waitFor({ state: "visible" });
            await pausa(6000);
            await page.keyboard.press("Escape");
        },
    },
    {
        fala: "Os gráficos e a análise do histórico mostram quando e onde as ocorrências acontecem, e quais dias fogem do comum.",
        acao: async ({ page, clicar, pausa }) => {
            await clicar(aba(page, "Gráficos"));
            await pausa(3500);
            await clicar(aba(page, "Análise"));
            await pausa(2500);
        },
    },
    {
        fala: "A previsão usa aprendizado de máquina, com clima e calendário, para estimar cada dia, com faixa de confiança e os motivos de cada número.",
        acao: async ({ page, clicar, pausa }) => {
            await clicar(aba(page, "Previsão"));
            await pausa(3500);
            await clicar(page.locator("#p-dias button").nth(1));
            await pausa(2500);
        },
    },
    {
        fala: "E eu avalio o modelo de verdade: comparo com contas simples, confiro se a faixa de oitenta por cento é honesta, e vejo onde ele erra mais.",
        acao: async ({ page, clicar, pausa }) => {
            await clicar(page.locator("#painel-previsao").getByRole("button", { name: "Modelos" }));
            await pausa(2500);
            await page.mouse.wheel(0, 380);
            await pausa(2500);
        },
    },
    {
        fala: "E se for preciso esconder os dados, basta ligar o tapume.",
        acao: async ({ page, clicar, pausa }) => {
            await clicar(page.getByRole("button", { name: "Ocultar o painel" }));
            await pausa(3000);
            await clicar(page.getByRole("button", { name: "Ligar o painel" }));
        },
    },
    {
        fala: "Tudo roda localmente no seu computador, sem enviar dados das vítimas. O código é aberto, no GitHub.",
        acao: async ({ page, clicar, pausa }) => {
            await clicar(aba(page, "Visão geral"));
            await pausa(2500);
        },
    },
];
