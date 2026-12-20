<p align="center">
  <img src="backend/public/emblema.svg" alt="" width="84">
</p>

<h1 align="center">Painel de Ocorrências dos Bombeiros do Paraná</h1>

<p align="center">
  Acompanhe as ocorrências em tempo real, receba alertas e guarde o histórico para análise.<br>
  Tudo roda no seu computador. <b>Projeto pessoal, não é um sistema oficial.</b>
</p>

<p align="center">
  <img src="docs/imagens/painel.png" alt="Painel com as etapas da coleta, indicadores, lista de ocorrências e gráficos" width="900">
</p>

<p align="center"><sub>As imagens desta página usam ocorrências fictícias.</sub></p>

---

## Sumário

- [O que ele faz](#o-que-ele-faz)
- [Como ligar](#como-ligar)
- [Usando o painel](#usando-o-painel)
- [Avisos no Discord](#avisos-no-discord)
- [Banco de dados e histórico](#banco-de-dados-e-histórico)
- [Ajustes](#ajustes)
- [Problemas comuns](#problemas-comuns)
- [Para quem vai mexer no código](#para-quem-vai-mexer-no-código)
- [Privacidade e uso responsável](#privacidade-e-uso-responsável)
- [Próximos passos](#próximos-passos)

## O que ele faz

O Corpo de Bombeiros publica as ocorrências em uma [página de imprensa](http://www.bombeiroscascavel.com.br/sysbmnew/grid_imprensa/). Em vez de ficar recarregando aquela página, este projeto faz isso por você, a cada 90 segundos:

```mermaid
flowchart LR
    A["🌐 Site dos Bombeiros"] -->|consulta| B["⚙️ Monitor"]
    B --> C["🖥️ Painel no navegador"]
    B --> D["💬 Canal do Discord"]
    B --> E[("🗄️ Banco de dados")]
```

| Você ganha | Como |
|---|---|
| **Visão ao vivo** | um painel que se atualiza sozinho |
| **Alertas** | som, notificação do Windows e uma janela com os detalhes |
| **Aviso no celular** | mensagens no Discord, só com o que é novo |
| **Histórico** | um banco local para estudar os dados |

## Como ligar

Você precisa do [Docker Desktop](https://www.docker.com/products/docker-desktop/) instalado e aberto.

**1. Baixe o projeto**

```sh
git clone https://github.com/matthaiosalves/sistema-de-emergencias-CBMPR.git
cd sistema-de-emergencias-CBMPR
```

**2. (Opcional) Configure o Discord**

No Discord: *Editar canal → Integrações → Webhooks → Novo webhook → Copiar URL*.

Depois copie o arquivo `backend/.env.example` para `backend/.env` e cole a URL:

```ini
DISCORD_WEBHOOK_URL=cole-a-url-aqui
```

Sem isso o painel e o banco funcionam do mesmo jeito; só não há mensagens no Discord.

> ⚠️ A URL do webhook funciona como uma senha: quem a tiver consegue postar no seu canal. Não a publique.

**3. Ligue**

```sh
docker compose up -d --build
```

**4. Abra o painel:** <http://localhost:8787>

Para parar: `docker compose down`. O monitor volta sozinho quando o Docker é reiniciado, mas fica parado enquanto o computador estiver desligado ou suspenso.

## Usando o painel

### A tela

| Parte | O que mostra |
|---|---|
| **Cabeçalho** | se está ao vivo, quanto falta para a próxima consulta e o botão ☀️/🌙 de tema claro ou escuro |
| **Menu lateral** (recolhe no botão **Recolher menu**) | as visões *Visão geral*, *Ocorrências*, *Gráficos*, *Mapa*, *Histórico*, *Análise* e *Batalhões* |
| **Fluxo de dados** | o andamento de cada consulta (Extrair → Transformar → Carregar); fica vermelho onde falhar |
| **Indicadores** (últimas 24h) | total, última hora, com vítimas, graves ou com óbito e enviadas ao Discord; os anéis mostram o percentual |
| **Gráficos** | por hora, por tipo e por cidade |
| **Lista e destaques** | as ocorrências mais recentes e, ao lado, a cidade líder, o horário de pico, o tipo mais comum e a última ocorrência |

O painel mostra sempre as **últimas 24 horas**, e o filtro lista todos os 399 municípios do Paraná com a quantidade de cada um.

Use a busca e os filtros de **município** e **tipo** para ver só o que interessa.

| Ícone | Tipo |
|:---:|---|
| 🔥 | Incêndio |
| 🚗 | Acidente de trânsito |
| 🚑 | Atendimento médico |
| 🛟 | Busca e salvamento |
| 🚨 | Outros |

### Análise do histórico

A visão **Análise** resume o banco inteiro: médias e horários de pico, ocorrências por dia, hora e mês, municípios com mais vítimas graves, tipos de veículo e vias com mais acidentes, dias fora do comum e uma **previsão para os próximos 7 dias**. O filtro de município vale para ela também.

A previsão é simples de propósito: a média do mesmo dia da semana nas 8 semanas anteriores. O erro medido nos últimos 90 dias aparece junto. Precisa do banco ligado.

### Batalhões

Endereço, telefone, mapa e página oficial de cada batalhão e companhia, com quantas ocorrências cada um atendeu nas últimas 24h. A busca do topo filtra por nome ou cidade. Os contatos foram copiados de [bombeiros.pr.gov.br](https://www.bombeiros.pr.gov.br/) em 20/12/2026 e ficam em `backend/public/batalhoes.json`. **Em emergência, ligue 193.**

### Relatórios

- **Gerar PDF:** abre a impressão do navegador; escolha *Salvar como PDF*. Sai o que está na tela (ocorrências, gráficos ou análise), sempre no tema claro.
- **Baixar Excel:** arquivo CSV com as ocorrências filtradas ou, na visão *Análise*, o total por dia e a previsão.

### Tema claro e escuro

O painel começa com o tema do computador; o botão ☀️/🌙 no cabeçalho troca e guarda a escolha.

<p align="center">
  <img src="docs/imagens/painel-escuro.png" alt="Painel no tema escuro" width="760">
</p>

### Mapa

A visão **Mapa** mostra um círculo por cidade, maior onde há mais ocorrências; clique para filtrar. Nos detalhes de uma ocorrência aparece um mini mapa do endereço, com botões para o **Google Maps** e a **rota no Waze**.

<p align="center">
  <img src="docs/imagens/mapa.png" alt="Mapa do Paraná com um círculo por cidade" width="760">
</p>

É gratuito e sem chave: [Leaflet](https://leafletjs.com/) com mapas e busca de endereço do [OpenStreetMap](https://www.openstreetmap.org/copyright). Precisa de internet, e o endereço aberto é enviado ao serviço de busca (no máximo uma consulta por segundo, com cache). Quando o endereço não é encontrado, o mapa indica o centro da cidade. **Confira o local antes de se deslocar.**

As coordenadas dos municípios vêm de [kelvins/municipios-brasileiros](https://github.com/kelvins/municipios-brasileiros) (licença MIT).

### Gráficos

Feitos com [Apache ECharts](https://echarts.apache.org/), instalado junto com o projeto (sem CDN): ocorrências por hora separadas por tipo, rosca com a divisão por tipo e as cidades com mais casos. Passe o mouse para ver os valores e **clique em um tipo ou cidade para filtrar** a lista (clique de novo para desfazer).

### Detalhes de uma ocorrência

Clique em qualquer linha. A janela mostra horário, endereço, vítimas, veículos e a unidade que atende, com um botão para abrir o local no mapa.

<p align="center">
  <img src="docs/imagens/detalhes.png" alt="Janela com os detalhes de uma ocorrência" width="760">
</p>

### Alertas

1. Clique em **Ativar alertas** e permita as notificações quando o navegador pedir.
2. Clique em **Testar alerta** para conferir o som e a notificação.
3. Deixe a aba aberta (pode ficar minimizada).

| Opção | Efeito |
|---|---|
| **Alertar só o filtrado** | avisa apenas o que passa nos filtros, como incêndios em uma cidade |
| **Abrir detalhes no alerta** | abre a janela sozinha; desmarque para receber só um aviso no canto |

São centenas de ocorrências por dia no estado: filtre por cidade ou tipo para não ser interrompido o tempo todo.

### No celular e no tablet

O menu lateral vira abas no topo, e as áreas aparecem uma de cada vez.

<p align="center">
  <img src="docs/imagens/celular.png" alt="Painel no celular, aba de ocorrências" width="260">
  &nbsp;&nbsp;
  <img src="docs/imagens/celular-graficos.png" alt="Painel no celular, aba de gráficos" width="260">
</p>

> Hoje o painel abre **apenas no computador onde está rodando**. As imagens acima mostram o ajuste a telas pequenas; acessar pelo celular exigiria publicar o painel com senha.

## Avisos no Discord

Cada ocorrência é enviada uma única vez:

```text
🚗 Acidente de Transito - Colisão
📍 RUA DAS ARAUCÁRIAS, nº 100 — CURITIBA
🕐 19/12/2026 23:50 · DEMO1000
```

- Na primeira vez vão só as **10 mais recentes**, para não lotar o canal.
- Se o Discord ou o site falharem, o envio é tentado de novo depois.
- Após **5 falhas seguidas**, o canal recebe um aviso, e outro quando voltar.

## Banco de dados e histórico

Toda ocorrência é guardada em um **PostgreSQL** que sobe junto com o Docker.

| Acesso | |
|---|---|
| Endereço | `localhost:5433` |
| Banco e usuário | `chamados` |
| Senha | `chamados` |

Para trocar a senha, defina `POSTGRES_PASSWORD` em um `.env` na raiz **antes da primeira subida**.

**Abrir o terminal SQL e fazer uma consulta:**

```sh
docker compose exec banco psql -U chamados
```

```sql
-- As 10 cidades com mais ocorrências
SELECT municipio, count(*) FROM ocorrencias GROUP BY 1 ORDER BY 2 DESC LIMIT 10;

-- Em que hora do dia acontece mais
SELECT extract(hour FROM data_hora) AS hora, count(*) FROM ocorrencias GROUP BY 1 ORDER BY 1;
```

<details>
<summary><b>Colunas da tabela <code>ocorrencias</code></b></summary>

| Coluna | Conteúdo |
|---|---|
| `registro` | número da ocorrência (não repete) |
| `data_hora` | quando foi recebida |
| `municipio`, `endereco` | onde foi |
| `natureza` | o que aconteceu |
| `obm` | unidade dos bombeiros |
| `veiculos` | veículos envolvidos |
| `vitimas_total`, `gravidade` | quantidade e maior gravidade |
| `coletada_em`, `atualizada_em` | quando o monitor gravou e atualizou |

</details>

### Trazer dias antigos

O site permite consultar datas passadas. A carga busca um dia por vez, com pausa, e pula o que já foi feito. Se o site demorar a responder, a carga espera e tenta de novo (até 5 vezes):

```sh
docker compose run --rm monitor node historico.js --de 2025-01-01 --ate 2025-01-31
```

Cada dia leva cerca de 15 segundos (um ano, por volta de 1h30). Carregue com moderação: é um serviço público pequeno.

> ⚠️ `docker compose down` mantém os dados. **`docker compose down -v` apaga o banco inteiro.**

### Explorar os dados no Jupyter

O notebook [analise/01-exploracao.ipynb](analise/01-exploracao.ipynb) percorre o histórico com texto explicativo, gráficos e as respostas. Com o banco no ar (`docker compose up -d banco`):

```sh
cd analise
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt     # no Linux/macOS: .venv/bin/pip
.venv\Scripts\jupyter lab 01-exploracao.ipynb
```

## Ajustes

Edite `backend/.env` e rode `docker compose up -d` de novo.

| Variável | Padrão | Para que serve |
|---|---|---|
| `DISCORD_WEBHOOK_URL` | vazio | canal que recebe as mensagens |
| `INTERVALO_SEGUNDOS` | `90` | tempo entre consultas (mínimo 30) |
| `ENVIAR_AO_INICIAR` | `10` | quantas enviar na primeira execução |
| `MUNICIPIOS` | todos | enviar ao Discord só estas cidades, ex.: `Cascavel,Toledo` |

O filtro `MUNICIPIOS` vale para o Discord; o painel e o banco continuam com o estado inteiro.

### Brasão no cabeçalho

O projeto usa um emblema próprio. Se quiser ver outro brasão **apenas no seu computador**, salve a imagem como `backend/public/local/brasao.png` e rode `docker compose up -d --build`. Essa pasta fica fora do Git. Brasões oficiais são de uso restrito: não publique o painel com eles sem autorização.

## Problemas comuns

| O que acontece | O que fazer |
|---|---|
| O painel não abre | confirme que o Docker Desktop está aberto e rode `docker compose ps` |
| "Sem conexão com o monitor" | veja o motivo em `docker compose logs monitor` |
| Uma etapa aparece vermelha | o aviso no topo do painel diz o motivo |
| Não toca som | clique na página uma vez; o navegador só libera o som depois disso |
| Não aparece notificação | permita no navegador e confira o "Não incomodar" do Windows |
| Nada chega no Discord | confira a URL no `backend/.env` e rode `docker compose up -d` |
| Porta 8787 ou 5433 ocupada | troque o primeiro número da porta no `docker-compose.yml` |

## Para quem vai mexer no código

<details>
<summary><b>Estrutura, testes e execução sem Docker</b></summary>

```
backend/
├── index.js          agenda as consultas e liga o painel
├── historico.js      carga de dias antigos
├── src/              coleta, Discord, banco, painel, alertas
├── public/           a página do painel (HTML, CSS, JS)
├── features/         cenários em Gherkin
├── test/             testes de unidade
└── e2e/              testes de tela (Playwright)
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
```

Para incluir o teste do banco, defina `BANCO_TESTE_URL=postgres://chamados:chamados@localhost:5433/chamados`.

A página recebe as novidades por SSE (Server-Sent Events).

</details>

## Privacidade e uso responsável

- Das vítimas, só a **quantidade e a gravidade** chegam ao painel e ao banco. Iniciais e idade são descartadas.
- O painel e o banco aceitam conexões apenas do próprio computador.
- Ao abrir uma ocorrência, o endereço é enviado ao OpenStreetMap para montar o mini mapa. Ao Google e ao Waze, só se você clicar no botão.
- Os dados são de um serviço público. Para pesquisa ou publicação, peça autorização ou a base oficial ao Corpo de Bombeiros.
- Este painel **não substitui** nenhum canal oficial. Em emergências, ligue **193**.

## Próximos passos

- [x] Coleta automática, painel e alertas
- [x] Banco de dados local e carga de histórico
- [x] Exploração dos dados em notebooks (Jupyter)
- [ ] Tabelas de análise com dbt e dashboards no Metabase
- [ ] Previsão de ocorrências por região e horário
- [ ] Posicionamento de ambulâncias (cobertura máxima)

## Licença

MIT.
