# Objetivo do projeto e quando ele acaba

## Objetivo

Aprender ciência de dados de ponta a ponta num problema real (ocorrências dos Bombeiros do Paraná) e medir, com honestidade, se o modelo de previsão funciona. Não há objetivo de negócio: o valor do projeto é o aprendizado e um estudo de caso bem feito.

## Produto final

1. **Painel funcionando:** coleta, banco, previsão e *Acertos e erros*. Já existe.
2. **Relatório técnico** (`docs/estudo.md`): o problema, os dados, os modelos testados, o que não funcionou e o resultado final com número honesto.
3. **Resultado medido sem trapaça:** o erro do modelo contra a média simples do dia da semana, calculado só com previsões guardadas antes de cada dia.

## Critérios de pronto

- **Modelo do total do dia congelado** em `diario-ridge-arvores-v4`. Foram 52 tentativas registradas (mais 6 do estudo de seca para Incêndio, que foi adotado) em `modelos/experimentos.csv` e nenhuma passou de 2 erros-padrão. Só reabre se surgir dado novo.
- **Último estudo de modelo (feito em 31/12/2026):** variáveis de seca para o tipo Incêndio. Entrou: dias seguidos sem chuva, 5,4% menos erro no período congelado (ver `docs/modelo.md`). Não sobra estudo de modelo pendente.
- **Observação:** 8 semanas de previsões guardadas na aba *Acertos e erros*. O número final do relatório vem delas.
- **Relatório escrito** e README final com os números.
- **Post de balanço** publicado.

## Fases

| Fase | Quando | O que |
|---|---|---|
| 1 | até o fim de janeiro de 2027 | Observar. Quando o Docker voltar, estudo de seca para incêndio |
| 2 | fim de fevereiro de 2027 | Escrever `docs/estudo.md` com 8 semanas de acertos reais |
| 3 | depois | Projeto vira portfólio, em manutenção. Aprendizado novo vai para estudos separados |

## Como decidir se uma ideia nova entra

Pergunta: ela ajuda a concluir o produto final acima? Se sim, entra numa fase. Se for só curiosidade ou aprendizado, vai para um estudo separado, fora do modelo principal, com a pergunta "isso bate a média simples do dia da semana?".

Estudos de aprendizado previstos (uma tarde cada, sem mexer no painel): engenharia e seleção de atributos, árvores e florestas contra o nosso boosting, e LSTM como experimento isolado. A fonte é o repositório de estudos de Wuldson Franco, que não tem licença: serve para estudar, não para copiar código.

## Estudos de aprendizado já feitos (fora do modelo)

- **Soda (qualidade de dados), 31/12/2026:** as regras do dbt reescritas em SodaCL, rodando no mesmo banco, em ambiente à parte. Comparação em `docs/dados.md`. Achou os mesmos 2 registros com hora no futuro que o dbt.
- **Servidor MCP só de leitura, 31/12/2026:** em `mcp/`, para o Claude consultar o banco por ferramentas fixas, sem dados de vítimas. Transporte `stdio` (Claude); um transporte HTTP para outros clientes, como o GPT, fica como próximo passo.

Estes dois entraram antes do prazo porque o usuário preferiu seguir evoluindo o projeto. O produto final continua sendo o relatório com 8 semanas de acertos reais.
