# Objetivo do projeto e quando ele acaba

## Objetivo

Aprender ciência de dados de ponta a ponta num problema real (ocorrências dos Bombeiros do Paraná) e medir, com honestidade, se o modelo de previsão funciona. Não há objetivo de negócio: o valor do projeto é o aprendizado e um estudo de caso bem feito.

## Produto final

1. **Painel funcionando:** coleta, banco, previsão e *Acertos e erros*. Já existe.
2. **Relatório técnico** (`docs/estudo.md`): o problema, os dados, os modelos testados, o que não funcionou e o resultado final com número honesto.
3. **Resultado medido sem trapaça:** o erro do modelo contra a média simples do dia da semana, calculado só com previsões guardadas antes de cada dia.

## Critérios de pronto

- **Modelo do total do dia congelado** em `diario-ridge-arvores-v4`. Foram 52 tentativas registradas em `modelos/experimentos.csv` e nenhuma passou de 2 erros-padrão. Só reabre se surgir dado novo.
- **Último estudo de modelo:** variáveis de seca para o tipo Incêndio (dias seguidos sem chuva, umidade), no protocolo da skill `novo-experimento-de-modelo`. Termina em "entra" ou "não entra".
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

## Checkpoint de estudo: Soda (qualidade de dados)

Estudo separado, fora do produto final. A Soda (Soda Core) escreve checagens de qualidade em YAML (volume, frescor, nulos, duplicados, anomalia) e roda sobre o banco. O projeto já cobre o essencial com testes do dbt (ver `docs/dados.md`). A ideia do checkpoint é uma tarde: instalar a Soda, repetir as mesmas checagens do dbt no mesmo banco e comparar o que cada uma facilita, o que só uma faz (por exemplo, detecção de anomalia) e o custo de manter. Não entra no painel nem no `docker compose`. Fazer depois da fase 2, junto com os outros estudos da lista acima.
