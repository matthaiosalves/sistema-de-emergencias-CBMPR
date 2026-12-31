const { McpServer } = require("@modelcontextprotocol/sdk/server/mcp.js");
const { criarFerramentas, ErroDeUso } = require("./ferramentas");

// O núcleo não sabe de transporte: serve igual por stdio (Claude) e, no futuro, por HTTP (outros clientes).
function criarServidor({ consultar }) {
    const servidor = new McpServer({ name: "painel-ocorrencias", version: "0.1.0" });
    for (const f of criarFerramentas({ consultar })) {
        servidor.registerTool(f.nome, { description: f.descricao, inputSchema: f.entrada }, async (args) => {
            try {
                return { content: [{ type: "text", text: JSON.stringify(await f.executar(args)) }] };
            } catch (erro) {
                const texto = erro instanceof ErroDeUso ? erro.message : `Não foi possível consultar o banco: ${erro.message}`;
                return { isError: true, content: [{ type: "text", text: texto }] };
            }
        });
    }
    return servidor;
}

module.exports = { criarServidor };
