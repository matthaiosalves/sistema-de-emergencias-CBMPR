#!/usr/bin/env node
// Servidor MCP do painel de ocorrências, por stdio (para Claude Code e Claude Desktop).
// Só lê. A conexão com o banco é aberta em modo somente leitura e com limite de tempo por consulta.
const { Pool } = require("pg");
const { StdioServerTransport } = require("@modelcontextprotocol/sdk/server/stdio.js");
const { criarServidor } = require("./src/servidor");

const url = process.env.MCP_DATABASE_URL || process.env.DATABASE_URL;
if (!url) {
    console.error("Defina MCP_DATABASE_URL (ou DATABASE_URL) com o endereço do banco, ex.: postgres://usuario:senha@localhost:5433/chamados");
    process.exit(1);
}

const pool = new Pool({ connectionString: url, max: 2, options: "-c default_transaction_read_only=on -c statement_timeout=15000" });
const consultar = async (sql, params = []) => (await pool.query(sql, params)).rows;

(async () => {
    const servidor = criarServidor({ consultar });
    await servidor.connect(new StdioServerTransport());
    console.error("Servidor MCP do painel de ocorrências no ar (só leitura).");
})().catch((erro) => {
    console.error(`Falha ao iniciar: ${erro.message}`);
    process.exit(1);
});
