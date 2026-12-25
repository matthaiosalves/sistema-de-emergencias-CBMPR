# Para quem vai mexer no código

[← Voltar ao README](../README.md)

## Como funciona por dentro

```mermaid
flowchart TB
    subgraph Coleta
        S["🌐 Grade de imprensa"] --> C["coletor<br>3 requisições, sem navegador"]
        C --> M["monitor<br>só o que é novo"]
    end
    M -->|SSE| P["🖥️ Painel"]
    M --> D["💬 Discord"]
    M --> B[("🗄️ PostgreSQL")]
    H["carga de histórico"] --> B
    B --> A["análise"] --> P
    B --> ML["modelos<br>treina a cada 6 h"] --> P
    W["🌦️ Open-Meteo"] --> ML
    B --> K["cópia diária"]
```

Algumas decisões do projeto:

- **Sem navegador na coleta:** o monitor reproduz as requisições da página, o que dispensa extensão ou automação pesada.
- **Falha alto:** se o site mudar de formato, a consulta dá erro em vez de parecer que não houve ocorrências.
- **Nada se perde:** um registro só é marcado como enviado depois que o Discord aceita.
- **Privacidade no desenho:** dados pessoais das vítimas são descartados antes de gravar.
- **Testes primeiro:** os cenários ficam em Gherkin (`backend/features/`) e viram testes de unidade e de tela.

## Para quem vai mexer no código

<details>
<summary><b>Estrutura, testes e execução sem Docker</b></summary>

```
backend/
├── index.js          agenda as consultas e liga o painel
├── historico.js      carga de dias antigos
├── src/              coleta, Discord, banco, painel, alertas, análise
├── public/           a página do painel (HTML, CSS, JS)
├── features/         cenários em Gherkin
├── test/             testes de unidade
└── e2e/              testes de tela (Playwright)
modelos/              dbt, previsão, cobertura e configuração do Metabase (Python)
analise/              notebooks: exploração dos dados e avaliação do modelo
backups/              cópias do banco (fora do Git)
```

Sem Docker (Node.js 20.12 ou mais novo):

```sh
cd backend
npm install
npm start
```

Sem `DATABASE_URL` nada é gravado no banco; sem webhook, as mensagens aparecem no terminal.

Testes:

```sh
npm test            # unidade
npm run test:tela   # telas, usa o Chrome instalado

cd ../modelos       # modelos (Python)
pip install -r requirements.txt
python -m unittest test_modelos
```

Para incluir o teste do banco, defina `BANCO_TESTE_URL=postgres://chamados:chamados@localhost:5433/chamados`.

A `main` só recebe mudanças por Pull Request. A pipeline (`.github/workflows/testes.yml`) roda em cada PR e a cada push na `main`: testes Node com um Postgres de teste, testes Python dos modelos e testes de tela (Playwright em desktop, tablet e celular). Há também um teste de regressão de qualidade (`QualidadeNaoPiora`, em `modelos/test_modelos.py`): o modelo prevê 8 semanas de uma série fictícia fixa e o PR falha se o erro médio, o ganho sobre a média do mesmo dia da semana ou o viés passarem dos tetos. O teste também confere que um modelo ruim (sempre a média geral) seria reprovado. Se uma mudança melhorar o modelo de verdade, abaixe os tetos no mesmo PR.

Os testes de tela rodam em paralelo, um job por tamanho de tela, e outro job confere se as imagens Docker do painel e dos modelos ainda constroem. Em caso de falha, o relatório do Playwright fica anexado à execução por 7 dias. O CodeQL analisa o código (JavaScript e Python) a cada PR e toda segunda, e os alertas aparecem na aba Segurança do GitHub.

O Dependabot abre, às segundas, PRs agrupados com atualizações de dependências (npm, pip, Docker e as ações da pipeline); só entram depois que os testes passam. O repositório também tem a varredura de segredos com bloqueio de push ligada, e só aceita merge com squash (a branch é apagada ao mesclar).

A página recebe as novidades por SSE (Server-Sent Events).

</details>

## Próximos passos

- [x] Coleta automática, painel e alertas
- [x] Banco de dados local e carga de histórico
- [x] Exploração dos dados em notebooks (Jupyter)
- [x] Tabelas de análise com dbt e dashboards no Metabase
- [x] Previsão de ocorrências por região e horário
- [x] Posicionamento de ambulâncias (cobertura máxima)
- [x] Clima na previsão e conferência dos acertos
- [x] Histórico de 2020 a 2026 e teste de janelas de treino e datas comemorativas (sem ganho relevante)
- [ ] Férias escolares e eventos na previsão
- [x] Distância por estrada e bases atuais no posicionamento
- [x] Faixa de confiança, previsão por tipo de ocorrência, saúde do modelo e mapa de calor por cidade e hora
- [x] SHAP por cidade e hora (biblioteca `shap`)
- [x] Aba de configurações (Discord, webhook e intervalo), alerta que só fecha pelo ×, busca por qualquer campo, compartilhar no WhatsApp e sinal de ocorrência atualizada
- [x] Acompanhamento do dia contra a previsão e tempo agora por município
- [x] Acertos e erros por cidade e ranking de em quais cidades o modelo acerta
- [x] Explicar depois do dia por que o real fugiu do previsto (fatores do modelo, tempo previsto contra o real e o que subiu)
- [ ] Explicar o dia passado também por cidade
