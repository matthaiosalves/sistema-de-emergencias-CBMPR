const { defineConfig } = require("@playwright/test");

// Usa o Chrome já instalado, sem baixar navegadores.
module.exports = defineConfig({
    testDir: "./e2e",
    timeout: 20000,
    use: { channel: "chrome" },
    projects: [
        { name: "desktop", use: { viewport: { width: 1366, height: 900 } } },
        { name: "tablet", use: { viewport: { width: 820, height: 1180 } } },
        { name: "celular", use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
    ],
});
