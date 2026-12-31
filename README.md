<p align="center">
  <img src="backend/public/emblema.svg" alt="" width="84">
</p>

<h1 align="center">Painel de Ocorrências dos Bombeiros do Paraná</h1>

<p align="center">
  Acompanhe as ocorrências em tempo real, receba alertas e guarde o histórico para análise.<br>
  Tudo roda no seu computador. <b>Projeto pessoal, não é um sistema oficial.</b>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Node.js-20.12%2B-339933?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js">
  <img src="https://img.shields.io/badge/PostgreSQL-16-4169E1?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL">
  <img src="https://img.shields.io/badge/Docker-Compose-2496ED?style=flat-square&logo=docker&logoColor=white" alt="Docker">
  <img src="https://img.shields.io/badge/ECharts-gr%C3%A1ficos-AA344D?style=flat-square&logo=apacheecharts&logoColor=white" alt="Apache ECharts">
  <img src="https://img.shields.io/badge/Leaflet-mapas-199900?style=flat-square&logo=leaflet&logoColor=white" alt="Leaflet">
  <a href="https://github.com/matthaiosalves/sistema-de-emergencias-CBMPR/actions/workflows/testes.yml"><img src="https://github.com/matthaiosalves/sistema-de-emergencias-CBMPR/actions/workflows/testes.yml/badge.svg?branch=main" alt="Testes"></a>
</p>

<p align="center">
  <img src="docs/imagens/painel.png" alt="Painel com as etapas da coleta, indicadores, lista de ocorrências e gráficos" width="900">
</p>

<p align="center"><sub>As imagens desta página usam ocorrências fictícias.</sub></p>

## Em resumo

| 📡 Tempo real | 📊 Análise | 🗺️ Mapa | 📄 Relatórios |
|:---:|:---:|:---:|:---:|
| coleta a cada poucos segundos (padrão 90 s, mínimo 10 s), com alerta sonoro, notificação e Discord | histórico de 2020 até hoje, padrões, previsão com machine learning e posição de ambulâncias | círculos por cidade e rota até o endereço | PDF e planilha com um clique |

<table>
  <tr>
    <td width="50%"><img src="docs/imagens/analise.png" alt="Visão Análise com achados e previsão"><p align="center"><sub><b>Análise</b> do histórico e previsão</sub></p></td>
    <td width="50%"><img src="docs/imagens/mapa.png" alt="Mapa do Paraná"><p align="center"><sub><b>Mapa</b> por cidade</sub></p></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/imagens/batalhoes.png" alt="Contatos dos batalhões"><p align="center"><sub><b>Batalhões</b> com contato e movimento do dia</sub></p></td>
    <td width="50%"><img src="docs/imagens/painel-escuro.png" alt="Tema escuro"><p align="center"><sub><b>Tema escuro</b></sub></p></td>
  </tr>
</table>

<p align="center">
  <img src="docs/imagens/demo-painel.gif" alt="Demonstração do painel" width="800"><br>
  <sub><a href="docs/video/demo-painel.mp4">Vídeo completo</a> (dados fictícios)</sub>
</p>

---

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
| **Análise** | padrões do ano, direto no painel |
| **Previsão** | quantas ocorrências esperar, por cidade e hora, com a lista do que acertou e errou, por cidade, e o porquê de cada dia que passou |
| **Ambulâncias** | estudo de onde colocar as bases e, com as bases de hoje, onde ainda falta cobertura |
| **Contatos** | endereço e telefone de cada batalhão |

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

## Saiba mais

| Documento | O que tem |
|---|---|
| [docs/painel.md](docs/painel.md) | o painel tela por tela: alertas, busca por município e bairro, mapa, análise, ambulâncias, relatórios e celular |
| [mcp/README.md](mcp/README.md) | servidor MCP só de leitura: o Claude consulta o banco por ferramentas fixas e seguras |
| [docs/objetivo.md](docs/objetivo.md) | o objetivo do projeto, o produto final e os critérios de pronto |
| [docs/modelo.md](docs/modelo.md) | a previsão, o método (CRISP-DM), as metas de sucesso e como o modelo é avaliado |
| [docs/dados.md](docs/dados.md) | o banco de dados, a carga do histórico, o dbt, o Metabase e os notebooks |
| [docs/configuracao.md](docs/configuracao.md) | Discord, ajustes do `.env` e problemas comuns |
| [docs/desenvolvimento.md](docs/desenvolvimento.md) | como funciona por dentro, testes e próximos passos |

## Privacidade e uso responsável

- Das vítimas, só a **quantidade e a gravidade** chegam ao painel e ao banco. Iniciais e idade são descartadas.
- O painel e o banco aceitam conexões apenas do próprio computador.
- O endereço de cada ocorrência (rua, número e cidade) é enviado ao OpenStreetMap para achar o local e o bairro, e para montar o mini mapa; `BAIRROS=0` no `backend/.env` desliga a busca do bairro. Ao Google, ao Waze e ao WhatsApp, só se você clicar no botão.
- Para a previsão, coordenadas de cinco cidades e datas são enviadas ao Open-Meteo.
- Os dados são de um serviço público. Para pesquisa ou publicação, peça autorização ou a base oficial ao Corpo de Bombeiros.
- Este painel **não substitui** nenhum canal oficial. Em emergências, ligue **193**.

## Licença

MIT.
