# Servidor MCP do painel de ocorrências

Um plugin que conecta uma IA ao banco do projeto, **só para leitura**. Você conversa com o Claude como sempre, e ele consulta os dados reais por ferramentas fixas, sem escrever SQL à mão. Cada resposta traz a consulta usada, para você conferir.

## Ferramentas

| Ferramenta | O que devolve |
|---|---|
| `ocorrencias_por_dia` | total por dia e tipo, entre duas datas (máx. 366 dias), no estado ou em um município |
| `comparar_com_o_normal` | por tipo, o que houve em um dia e o normal (média do mesmo dia da semana nas 8 semanas anteriores) |
| `previsao_e_acertos` | últimos dias conferidos do modelo: previsto, aconteceu, acertou e a saúde do modelo |
| `dias_incompletos` | dias em que a coleta ficou parada (não contam como erro do modelo) |
| `situacao_do_banco` | total de ocorrências, primeiro dia, idade da última e registros com hora no futuro |

## Segurança

- Só lê: a conexão abre em modo somente leitura (`default_transaction_read_only`) e com limite de 15 s por consulta.
- Só usa `analytics.stg_ocorrencias`, `public.ocorrencias` (só contagens e horas) e `modelos.resultados`. Nunca lê endereço, veículos nem dados das vítimas. Há teste para isso.
- Roda no seu computador, por `stdio`, sem abrir porta.
- O endereço do banco vem da variável `MCP_DATABASE_URL` (ou `DATABASE_URL`). Nunca escreva a senha em arquivo versionado.

## Usar no Claude Code

Com o banco no ar (`docker compose up -d`, porta 5433 no seu computador):

```sh
cd mcp && npm install
claude mcp add painel-ocorrencias --env MCP_DATABASE_URL=postgres://usuario:senha@localhost:5433/chamados -- node CAMINHO/ATE/mcp/index.js
```

## Usar no Claude Desktop

No arquivo de configuração do Claude Desktop, em `mcpServers`:

```json
{
  "mcpServers": {
    "painel-ocorrencias": {
      "command": "node",
      "args": ["CAMINHO/ATE/mcp/index.js"],
      "env": { "MCP_DATABASE_URL": "postgres://usuario:senha@localhost:5433/chamados" }
    }
  }
}
```

## Perguntas para experimentar

- "Qual a situação do banco? O monitor está coletando?"
- "Compare 23/12 em Cascavel com o normal."
- "Como o modelo foi nos últimos 14 dias?"

## Outros clientes (GPT e outros)

O núcleo (`src/servidor.js`) não depende do transporte. Hoje há só `stdio`, que serve ao Claude e a outros clientes locais. Para o ChatGPT no navegador seria preciso um transporte HTTP com endereço público, o que foge da regra de manter tudo neste computador: fica como próximo passo, se um dia fizer sentido.

## Testes

```sh
npm test   # usa um banco falso e um cliente MCP em memória; não precisa do Docker
```
