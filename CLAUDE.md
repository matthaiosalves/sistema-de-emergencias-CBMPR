# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Comandos

Dentro de `backend/` (única dependência de execução: `pg`; sem build e sem lint; Node >= 20.12):

```sh
npm test                               # node:test
node --test test/coletor.test.js       # um arquivo
node --test --test-name-pattern="fuso" # um teste
npm run uma-vez                        # um ciclo contra o site real
npm start                              # ciclos contínuos
npm run test:tela                      # Playwright (Chrome instalado)
```

Na raiz: `docker compose up -d --build`.

Sem `DISCORD_WEBHOOK_URL` (em `backend/.env`), o programa imprime as mensagens e não grava estado. Com ela, publica de verdade no canal.

## Arquitetura

`backend/index.js` agenda os ciclos; `src/monitor.js` faz um ciclo (buscar, filtrar o que é novo, enviar, marcar) com as dependências injetadas, o que permite testar sem rede.

- `src/coletor.js` imita o navegador na aplicação ScriptCase dos Bombeiros, em três requisições com o mesmo cookie de sessão: GET do formulário `F1`, POST da busca por data e GET da grade, cujo endereço vem dentro de um `<script>` na resposta do POST. A grade traz o dia inteiro em uma página. A leitura depende dos ids `id_sc_field_<campo>_<linha>`.
- `src/discord.js` monta as mensagens (um bloco por ocorrência, até 2000 caracteres por mensagem) e trata o limite de envio (429).
- `src/estado.js` guarda os registros já enviados.
- `src/alerta.js` avisa no canal após 5 ciclos seguidos com falha e quando o monitor volta.

- `src/painel.js` é o servidor do painel (porta 8787, `node:http` e SSE); a página fica em `public/`, sem build. O monitor informa o andamento pelo `observar` de `executarCiclo`.

- `src/banco.js` grava no PostgreSQL (só se houver `DATABASE_URL`); falha no banco não interrompe o monitor. `historico.js` carrega dias passados. O teste de integração só roda com `BANCO_TESTE_URL`.

## Regras que não são óbvias

- Os cenários ficam em `features/*.feature`; os testes em `test/` e `e2e/` usam o nome do cenário.
- O painel nunca envia ao navegador os dados das vítimas, só quantidade e gravidade. O texto vindo do site entra na página apenas por `textContent`.

- Um registro só é marcado depois que o Discord aceita a mensagem.
- Grade sem linhas só é válida com o texto "Registros não encontrados"; qualquer outra coisa lança erro, para uma mudança no site não passar despercebida.
- As datas usam o fuso `America/Sao_Paulo`, e antes das 2h a véspera também é consultada.
- As fixtures dos testes são fictícias. A grade real tem iniciais de vítimas e endereços: não salve respostas dela no repositório.
