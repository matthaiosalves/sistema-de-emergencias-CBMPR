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
  <img src="https://img.shields.io/badge/testes-node%3Atest%20%2B%20Playwright-2EAD33?style=flat-square" alt="Testes">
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

---

## Sumário

- [O que ele faz](#o-que-ele-faz)
- [Como ligar](#como-ligar)
- [Usando o painel](#usando-o-painel)
- [Machine learning: a previsão](#machine-learning-a-previsão)
- [O método: CRISP-DM](#o-método-crisp-dm)
- [Como funciona por dentro](#como-funciona-por-dentro)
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
| **Análise** | padrões do ano, direto no painel |
| **Previsão** | quantas ocorrências esperar, por cidade e hora, com a lista do que acertou e errou |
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

## Usando o painel

### A tela

| Parte | O que mostra |
|---|---|
| **Cabeçalho** | se está ao vivo, quanto falta para a próxima consulta e o botão ☀️/🌙 de tema claro ou escuro |
| **Menu lateral** (recolhe no botão **Recolher menu**) | as visões *Visão geral*, *Ocorrências*, *Gráficos*, *Histórico*, *Análise*, *Previsão*, *Ambulâncias*, *Batalhões* e *Configurações* |
| **Fluxo de dados** | o andamento de cada consulta (Extrair → Transformar → Carregar); fica vermelho onde falhar |
| **Indicadores** (últimas 24h) | total, última hora, com vítimas, graves, com óbito (mostrador à parte dos graves) e enviadas ao Discord; os anéis mostram o percentual; **clicar num indicador** mostra só aquelas ocorrências na lista, no mapa e nos gráficos (de novo, ou no total, desfaz) |
| **Gráficos** | por hora, por tipo e por cidade |
| **Lista e destaques** | as ocorrências mais recentes e, ao lado, a cidade líder, o horário de pico, o tipo mais comum e a última ocorrência |

O painel mostra sempre as **últimas 24 horas**, e o campo de município é uma busca: digite parte do nome (sem acento e em minúsculas também vale) e as sugestões trazem os 399 municípios do Paraná, com a quantidade de ocorrências de cada um e os que têm ocorrência primeiro. Enquanto o texto ainda não é uma cidade, a lista continua inteira.

Use a busca e os filtros de **município**, **bairro** e **tipo** para ver só o que interessa. A busca olha cidade, bairro, rua, natureza, tipo, unidade, veículos, registro e horário; todas as palavras digitadas precisam aparecer (em qualquer ordem, sem se importar com acento ou maiúsculas), por exemplo `cascavel colisão`. Os dados das vítimas não entram na busca.

**Bairro:** a grade dos Bombeiros traz só o município e o endereço, sem bairro. O painel pergunta ao mapa (Nominatim/OpenStreetMap, o mesmo que já localiza o endereço nos detalhes) em que bairro cai cada endereço e mostra o resultado ao lado da rua, na lista e nos detalhes ("segundo o mapa, pode ser aproximado"). Os bairros são buscados aos poucos, um por vez e com a espera de 1 consulta por segundo, e a lista se atualiza em lotes; só vale quando o mapa acha o endereço perto da cidade, e ruas longas ou sem número podem cair no bairro errado ou ficar sem bairro. O campo **Bairro** filtra a lista, o mapa e os gráficos, mostra só os bairros que aparecem na lista com a quantidade, e é limpo ao trocar de município. O que sai do computador é o mesmo de antes: rua, número e cidade, nunca dados de vítimas. Para não consultar o mapa, use `BAIRROS=0` no `backend/.env`.

Os bombeiros preenchem vítimas e veículos aos poucos, depois do registro. Na lista, ao lado da hora, o **✔** indica a ocorrência que já foi atualizada (com o horário da atualização ao passar o mouse) e o **○** a que continua como foi registrada, em que ainda podem faltar dados. A marcação depende do banco (`DATABASE_URL`); sem ele, a lista sai sem os sinais.

**Indicadores com contexto.** Cada indicador de volume (*nas últimas 24h*, *na última hora* e *hoje até agora*) diz se o movimento está **dentro do normal**, acima (▲) ou abaixo (▼), comparando com o usual para o mesmo dia da semana e horário: a forma da semana vem do histórico inteiro (a matriz da aba Análise) e o nível vem da média diária das últimas 4 semanas, porque o volume cresce com os anos e muda com a estação (a média de 2020 a 2026, 315 por dia, ficou abaixo dos 340 de hoje e faria quase tudo parecer "acima do normal"). Ao passar o mouse aparece o valor esperado. A comparação considera o acaso: o desvio esperado de uma contagem cresce com a raiz do esperado, mais cerca de 8% de variação de um dia para outro, e só passa de "dentro do normal" depois de 1,5 desvio. Ela só vale para o estado todo: ao filtrar por município, tipo ou busca, some, e também some enquanto nenhuma ocorrência estiver carregada, para não dizer "100% abaixo do normal" por falta de dado. O envio ao Discord deixou de ser indicador e segue no *Fluxo de dados*.

**Previsão do tempo ao clicar.** Clicar numa cidade da faixa *Tempo agora* (ou no título, ou no chip principal quando há município escolhido) abre uma janela com o tempo de agora, a previsão dos próximos 7 dias (máxima, mínima, chuva, chance de chuva e rajadas; a chuva forte de 30 mm ou mais fica destacada) e um **mapa do Paraná** em que cada cidade é uma bolinha colorida pela chuva de hoje (cinza, azul claro, azul, azul escuro e roxo para 30 mm ou mais). Os dados são os mesmos do Open-Meteo que o painel já usa; nada novo sai do computador além das coordenadas. O botão *Ver o radar no Windy* é só um link: abre o radar numa nova aba, e só se você clicar.

**Destaques.** O card ao lado da lista mostra as ocorrências **graves e óbitos mais recentes** (hora, cidade, natureza e gravidade; clique abre os detalhes) e a última ocorrência. Cidade com mais casos, horário de pico e tipo mais comum saíram, porque os gráficos já mostram isso. Nada das vítimas aparece além da gravidade. No topo, as opções *Alertar só o filtrado* e *Abrir detalhes no alerta* ficam recolhidas em **Opções de alerta**, e os alertas da previsão correm numa linha só, sem fechar, para a lista começar mais acima. **Alertas e tempo passam para o lado sozinhos** quando não cabem na largura (sem barra de rolagem): a faixa corre e volta **sem nunca parar** (nem com o mouse em cima, nem nas pontas), e só fica quieta se tudo cabe na tela ou se o sistema pede menos movimento. 

**Resumo dos alertas.** Com 3 ou mais alertas da previsão do mesmo lado (acima ou abaixo do normal), o primeiro chip resume o padrão: período, variação, dia do pico e o motivo que se repete em pelo menos 60% dos dias (por exemplo, *Semana acima do normal · 21/12 a 26/12 · +10% a +16% · pico quinta-feira, 24/12 · Temperatura máxima*). Os chips de cada dia continuam atrás, e nenhum alerta ganha botão de fechar. Clicar no resumo abre a previsão no dia do pico.

Uma faixa fina abaixo dos indicadores (Visão geral e Ocorrências) mostra o **tempo agora**: sem município escolhido, uma pílula por município com temperatura e chuva, **todos os 399 do Paraná** (as 20 maiores primeiro), correndo em **esteira** sem parar (a lista dá a volta sem salto). O estado inteiro é renovado a cada 90 minutos, em lotes de 50 coordenadas, para ficar abaixo do limite gratuito do Open-Meteo; um município escolhido continua renovando a cada 10; com um município, temperatura, sensação, umidade, vento e rajadas, chuva e mínima, máxima e chance de chuva do dia. Um aviso laranja aparece quando há **chuva de 30 mm ou mais**, ou **rajadas de 60 km/h ou mais**, previstas para hoje. Na aba **Previsão**, cada dia também traz o tempo previsto (ícone, máxima e mínima, chuva), com a chuva forte destacada. Vem do Open-Meteo (o mesmo do modelo de previsão), renovado a cada 10 minutos, e só as coordenadas do município saem do computador. `CLIMA=0` desliga o card e a previsão com clima.

| Ícone | Tipo |
|:---:|---|
| 🔥 | Incêndio |
| 🚗 | Acidente de trânsito |
| 🚑 | Atendimento médico |
| 🛟 | Busca e salvamento |
| 🚨 | Outros |

### Análise do histórico

A visão **Análise** resume o banco inteiro, começando por um quadro **O que isso significa**, em frases. O filtro de município vale para ela também.

| Aba | O que tem |
|---|---|
| **Resumo** | o texto explicativo e os números principais (a previsão fica só na aba Previsão, para haver um único número para o futuro) |
| **Gráficos** | ocorrências por dia, hora e mês e os dias fora do comum |
| **Trânsito** | tipos de veículo envolvidos e vias com mais acidentes |
| **Cidades** | ocorrências por 100 mil habitantes (população do IBGE) e onde há mais vítimas graves |

<p align="center">
  <img src="docs/imagens/analise-graficos.png" alt="Mapa de calor por dia e hora e gráficos mensais" width="820">
</p>

<p align="center">
  <img src="docs/imagens/analise-vias.png" alt="Veículos envolvidos e vias com mais acidentes" width="820">
</p>

<p align="center">
  <img src="docs/imagens/analise-cidades.png" alt="Mapa de calor: em que hora cada cidade mais chama" width="820">
</p>

### Posição das ambulâncias

Dado um raio de atendimento e um número de bases, onde colocá-las para cobrir o máximo de atendimentos médicos e acidentes? É o problema de **cobertura máxima**, resolvido de forma exata com programação inteira.

<p align="center">
  <img src="docs/imagens/ambulancias.png" alt="Mapa com as bases escolhidas e o percentual coberto" width="820">
</p>

<p align="center">
  <img src="docs/imagens/ambulancias-falta.png" alt="Onde ainda falta cobertura com as bases de hoje, com os chamados esperados no próximo dia" width="820">
</p>

A distância é a **pelas estradas**, calculada uma vez com [OSRM](https://project-osrm.org/) rodando localmente sobre o mapa do OpenStreetMap e guardada em `backend/src/distancias-pr.json`. O painel compara o resultado com as cidades que **hoje têm unidade dos bombeiros** (lista de batalhões): em 20/12/2026, com raio de 30 km, as 20 cidades atuais alcançavam 78% dos atendimentos, e 20 cidades escolhidas só por esta conta chegariam a 86%.

**Onde ainda falta cobertura:** com as bases de hoje (as cidades que têm unidade) e o raio escolhido, o painel lista as dez cidades fora do alcance que mais pesam, a distância pelas estradas até a base mais perto e quantos chamados se esperam ali no próximo dia previsto (a parte da cidade no histórico vezes o total que a Previsão dá para o estado: ordem de grandeza, não previsão por cidade). É o uso prático do estudo: mostra onde um reforço ou uma nova base faria mais diferença.

**Teste com o tempo:** as bases são escolhidas só com os atendimentos de antes dos últimos 60 dias e medidas contra o que aconteceu depois, comparando com as melhores bases para esse período. Mostra se a escolha do passado continua valendo ou se a demanda mudou de lugar.

> ⚠️ É um estudo, não uma recomendação: mede do centro de uma cidade ao de outra e não considera trânsito, quantidade de viaturas, população nem outros serviços (como o SAMU). Nem toda unidade da lista tem ambulância.

### Configurações

A aba **Configurações** muda o monitor sem editar arquivo nem reiniciar:

- **Discord:** liga e desliga o envio das ocorrências. Desligado, as mensagens aparecem só no log do monitor e o painel indica "Simulação". Ao religar depois de um tempo, só as ocorrências mais recentes vão ao canal de uma vez.
- **URL do webhook:** trocar, remover e **enviar uma mensagem de teste**. A URL é um segredo: o navegador só recebe os 6 últimos caracteres, e uma URL que não seja de webhook do Discord é recusada.
- **Intervalo da consulta** ao site (10 a 3600 segundos), que vale já na próxima consulta.

As escolhas ficam em `/dados/configuracao.json` (volume do Docker, só o dono lê) e prevalecem sobre o `.env`, que passa a dar só os valores de partida. As rotas de configuração exigem o cabeçalho próprio do painel e o endereço local, como as demais.

### Batalhões

Endereço, telefone, mapa e página oficial de cada batalhão e companhia, com quantas ocorrências cada um atendeu nas últimas 24h. A busca do topo filtra por nome ou cidade. Os contatos foram copiados de [bombeiros.pr.gov.br](https://www.bombeiros.pr.gov.br/) em 20/12/2026 e ficam em `backend/public/batalhoes.json`. **Em emergência, ligue 193.**

<p align="center">
  <img src="docs/imagens/batalhoes.png" alt="Lista de batalhões com endereço e telefone" width="820">
</p>

### Relatórios

- **Gerar PDF:** baixa o relatório da visão aberta.
- O PDF é um arquivo montado pelo próprio painel (não é a impressão da tela), com resumo em texto, gráficos, tabelas e número de página. Funciona em *Análise*, *Previsão*, *Ambulâncias* e nas ocorrências.
- **Baixar Excel:** arquivo CSV com as ocorrências filtradas ou, na visão *Análise*, o total por dia e a previsão.

### Vídeo de demonstração

<p align="center">
  <img src="docs/imagens/demo-painel.gif" alt="Demonstração do painel: visão geral, detalhes de uma ocorrência e previsão do tempo" width="800">
</p>

O vídeo completo, com narração e legendas (cerca de 105 segundos, 1280x720), está em [docs/video/demo-painel.mp4](docs/video/demo-painel.mp4). Ele passa pela tela de carregando, a visão geral, os detalhes de uma ocorrência, a busca de município e o mapa, a previsão do tempo, os gráficos e a análise, a previsão, a avaliação do modelo (com o quanto confiar em cada dia à frente), onde falta cobertura de ambulância e o tapume. As capturas de tela do README saem de `backend/demo/capturas.js` e o vídeo de `backend/demo/gravar.js`, com os mesmos dados fictícios (`npm run demo` grava o vídeo e `npm run capturas`, as imagens). **Todos os dados são fictícios** e o emblema é o padrão: nada vem do site dos Bombeiros.

Para gravar de novo (por exemplo, depois de mudar o painel), com Chrome, `ffmpeg` e o ambiente de `modelos/.venv` com `pip install edge-tts`:

```sh
cd backend
npm run demo            # grava em docs/video/ (o GIF e o MP4)
```

O roteiro (o que se fala e o que se faz em cada cena) fica em [backend/demo/roteiro.js](backend/demo/roteiro.js). A narração usa a voz neural `pt-BR-FranciscaNeural` do `edge-tts`, que envia **só o texto do roteiro** à Microsoft para gerar o áudio; se falhar, usa a voz Maria do Windows, que fica toda no computador. As legendas ficam gravadas na imagem, para o vídeo fazer sentido mesmo sem som (como no LinkedIn).

### Tela de carregando

Ao abrir ou recarregar (F5), uma tela animada (brasão pulsando, viatura com a sirene piscando em vermelho e azul, em cima da pista) mostra as etapas *Conectando ao monitor* e *Carregando ocorrências*, e some sozinha quando o painel conecta e recebe os dados. Se não conectar em 6 segundos, ela avisa e oferece **Ver o painel assim mesmo**, enquanto continua tentando. Quem pede menos movimento no sistema vê a mesma tela sem animações. É só CSS, sem biblioteca nem arquivo de animação.

**Tapume.** O botão ⏻ do cabeçalho (*Ocultar o painel*) põe essa mesma tela por cima de tudo, com uma fita amarela e preta de obra e o aviso *Painel oculto*, como se os dados estivessem escondidos. O monitor continua rodando por trás, mas nenhuma janela de alerta abre por cima do tapume. *Ligar o painel* devolve a tela e o foco ao botão do cabeçalho. É só visual: não desliga a coleta (para isso use `docker compose stop`).

### Menu recolhido

O menu lateral encolhe para sobrar mais espaço, e o painel lembra a escolha.

<p align="center">
  <img src="docs/imagens/menu-recolhido.png" alt="Painel com o menu lateral recolhido" width="760">
</p>

### Tema claro e escuro

O painel começa com o tema do computador; o botão ☀️/🌙 no cabeçalho troca e guarda a escolha.

<p align="center">
  <img src="docs/imagens/painel-escuro.png" alt="Painel no tema escuro" width="760">
</p>

### Mapa

O **Mapa** não tem aba própria: é outra forma de ver as *Ocorrências* (botões **Lista | Mapa** no alto do quadro). Mostra um círculo por cidade, maior onde há mais ocorrências; clique para filtrar. Nos detalhes de uma ocorrência aparece um mini mapa do endereço, com botões para o **Google Maps**, a **rota no Waze** e **Compartilhar no WhatsApp** (natureza, endereço, horário e o link do mapa; nada das vítimas).

<p align="center">
  <img src="docs/imagens/mapa.png" alt="Mapa do Paraná com um círculo por cidade" width="760">
</p>

É gratuito e sem chave: [Leaflet](https://leafletjs.com/) com mapas e busca de endereço do [OpenStreetMap](https://www.openstreetmap.org/copyright). Precisa de internet, e o endereço aberto é enviado ao serviço de busca (no máximo uma consulta por segundo, com cache). Quando o endereço não é encontrado, o mapa indica o centro da cidade. **Confira o local antes de se deslocar.**

As coordenadas dos municípios vêm de [kelvins/municipios-brasileiros](https://github.com/kelvins/municipios-brasileiros) (licença MIT).

### Gráficos

Feitos com [Apache ECharts](https://echarts.apache.org/), instalado junto com o projeto (sem CDN): ocorrências por hora separadas por tipo, rosca com a divisão por tipo e as cidades com mais casos. Passe o mouse para ver os valores e **clique em um tipo ou cidade para filtrar** a lista (clique de novo para desfazer).

### Detalhes de uma ocorrência

Clique em qualquer linha. A janela mostra horário, endereço, vítimas, veículos e a unidade que atende, o mapa do local e três atalhos com os ícones reais do Google Maps, do Waze e do WhatsApp (só o endereço sai para lá, e só se você clicar). O × para fechar fica no canto de cima, à direita. Quando a janela abre sozinha por causa de um alerta, ela se fecha depois de 15 s se você não mexer nela, para não acumular; abrir por clique na lista nunca fecha sozinho.

<p align="center">
  <img src="docs/imagens/detalhes.png" alt="Janela com os detalhes de uma ocorrência" width="760">
</p>

### Alertas

1. Clique no sino 🔕 (**Ativar alertas**) e permita as notificações quando o navegador pedir.
2. Clique em **Testar alerta** para conferir o som e a notificação. O som é uma **sirene de bombeiro leve**: uma onda suave que sobe e desce duas vezes (de 620 a 880 Hz), em volume baixo, com começo e fim em rampa, em menos de 2 segundos.
3. Deixe a aba aberta (pode ficar minimizada).

| Opção | Efeito |
|---|---|
| **Alertar só o filtrado** | avisa apenas o que passa nos filtros, como incêndios em uma cidade |
| **Abrir detalhes no alerta** | abre a janela sozinha e a fecha depois de 15 s se você não mexer nela (para não acumular); desmarque para receber só um aviso no canto |

São centenas de ocorrências por dia no estado: filtre por cidade ou tipo para não ser interrompido o tempo todo.

### No celular e no tablet

O menu lateral vira abas no topo, e as áreas aparecem uma de cada vez.

<p align="center">
  <img src="docs/imagens/celular.png" alt="Painel no celular, aba de ocorrências" width="260">
  &nbsp;&nbsp;
  <img src="docs/imagens/celular-graficos.png" alt="Painel no celular, aba de gráficos" width="260">
</p>

> Hoje o painel abre **apenas no computador onde está rodando**. As imagens acima mostram o ajuste a telas pequenas; acessar pelo celular exigiria publicar o painel com senha.

## Machine learning: a previsão

A aba **Previsão** responde "quantas ocorrências esperar nos próximos 7 dias?", para o estado e para as 50 cidades com mais movimento (as outras são somadas). Ela é dividida em *Próximos dias*, *Acertos e erros* e *Modelos*, e o quadro **O que isso significa** traduz os números em frases.

Tudo é treinado no seu computador, no serviço `modelos`, que a cada 6 horas retreina do zero com os dados novos:

| Parte | Como é calculada |
|---|---|
| **Total do dia no estado** | média de dois modelos, versão `diario-ridge-arvores-v4`: regressão Ridge (dia da semana, feriados, calendário, movimento das últimas semanas e clima com máxima, mínima e amplitude) e árvores de gradiente rasas com perda de Poisson, cada um corrigido pelo erro recente (média exponencial, meia-vida de uns 14 dias) |
| **Divisão por cidade e hora** | o melhor entre média das 8 semanas, regressão de Poisson, gradient boosting e Poisson com correção de erros |

Um modelo só é usado se errar menos que os outros em dias que não viu no treino.

### Por que esse número? (SHAP) e o alerta

Ao escolher um dia, o quadro **Por que esse número?** mostra quanto cada fator somou ou tirou em relação a um dia médio: dia da semana, movimento recente, chuva, temperatura, vento, feriados e emendas, datas comemorativas e a correção do erro recente. A base mais os fatores fecham com a previsão.

Como o modelo do total do dia é linear, a contribuição de cada fator (coeficiente × quanto o fator se afasta do normal) **é exatamente o valor SHAP**, sem precisar da biblioteca. Vale para o total do estado. Para cada **cidade e hora** (gradient boosting) usa-se a biblioteca `shap` (explicador por permutação, com horas recentes da própria cidade como referência): ao escolher uma cidade, o quadro mostra quanto cada fator (hora do dia, dia da semana, mês, feriado, média das últimas semanas…) somou ou tirou, e clicar numa barra do gráfico por hora mostra aquela hora. Base + efeitos fecham com a previsão. O alerta fica fixo na barra do topo e o aviso na página só fecha pelo ×.

Cada alerta tem um **peso**, pelo tamanho do desvio: **atenção** (amarelo, 10 a 15%), **alto** (laranja, 15 a 25%) e **crítico** (vermelho, 25% ou mais). Uma **barra de alertas** no topo, visível em qualquer visão, lista os do mais pesado ao mais leve, com os motivos; clicar leva ao dia na previsão. Alerta não se dispensa: fica na barra enquanto a previsão o mantiver.

A página confere a previsão a cada 5 minutos, sem recarregar: um dia fora do normal que ainda não foi avisado vira um aviso na tela (com som, se os alertas estiverem ativos). Os modelos recalculam a cada 6 horas, então é nesse ritmo que o alerta pode surgir.

Dias previstos a **10% ou mais** do normal para o mesmo dia da semana ganham um alerta amarelo no topo e um ⚠ no botão do dia, com os motivos que mais pesam. É uma estimativa, não uma certeza.

<p align="center">
  <img src="docs/imagens/previsao.png" alt="Previsão com o alerta de dia atípico e o quadro Por que esse número" width="820">
</p>

<p align="center">
  <img src="docs/imagens/previsao-horizontes.png" alt="Quanto confiar em cada dia à frente: erro, conta simples, ganho e faixa de 80% de 1 a 7 dias" width="820">
</p>

<p align="center">
  <img src="docs/imagens/previsao-cidade.png" alt="SHAP de uma cidade às 18h: quanto cada fator somou ou tirou" width="820">
</p>

<p align="center">
  <img src="docs/imagens/previsao-tipos.png" alt="Previsão dos próximos dias por tipo de ocorrência e faixa de confiança" width="820">
</p>

### Faixa de confiança, tipos de ocorrência e saúde do modelo

- **Faixa nos botões dos dias:** para o estado, cada dia mostra o total em número inteiro e a faixa de 80% logo abaixo (por exemplo, *390* e *350–430*), em vez de uma precisão de décimos que o modelo não tem. As cidades, que não têm faixa própria, mostram só o número.
- **Faixa de confiança:** o total do dia no estado vem com um intervalo de 80% ("entre 270 e 335"). Cada distância (1 a 7 dias à frente) tem a sua faixa, tirada dos erros dos últimos 180 dias naquela distância (código em `modelos/horizontes.py`). Antes a faixa de 2 dias era aberta pela raiz da distância, e cobria 93% a 99% dos dias nas distâncias longas, larga demais; agora cobre cerca de 80% em todas.
- **Quanto confiar em cada dia à frente** (Previsão › Modelos): a tabela mostra, para 1 a 7 dias, o erro médio por dia, o erro da conta simples (média do mesmo dia da semana), quanto o modelo ganha dela e a faixa de 80%. Cada distância é conferida com o tempo que se previa então (API de execuções anteriores do Open-Meteo, `previous_dayN`), nunca com o que de fato fez, e com o total conhecido só até a origem. Com números reais, o ganho vai de uns 30% em 1 dia a uns 11% em 7 dias: a previsão do tempo perde precisão e o dia distante vale quase como a média do dia da semana. Para 6 e 7 dias o modelo costumava ficar abaixo do real e leva uma correção pelo erro recente (sai como fator "Correção da distância" na explicação do dia). Um teste de unidade confere que mexer nos totais depois da origem não muda a previsão de antes.
- **Por tipo de ocorrência:** atendimento médico, acidente de trânsito, incêndio etc. são previstos separadamente, com o mesmo modelo diário com clima, numa tabela de 7 dias.
- **Graves e óbitos esperados** (só no estado inteiro): o total previsto de cada dia multiplicado pela proporção recente (último ano) de graves e de óbitos naquele dia da semana, puxada para a média geral quando há pouco dado. Sai a expectativa, uma faixa de 80% que já conta que os dias ruins vêm em sequência (binomial negativa, mais larga que Poisson) e, quando o esperado é pequeno, a chance de haver ao menos um. É conferido contra o último ano e contra a média simples dos 28 dias anteriores (com 90 dias o resultado oscilava de 72% a 89% de acerto da faixa, ao sabor do acaso, por isso a janela é de um ano); o painel mostra o resultado, e ele é honesto: a conta ganha pouco da média recente (cerca de 5% nos graves e 2% nos óbitos), então vale como expectativa, nunca como contagem exata. A faixa de 80% acerta uns 84 a 87% dos dias, um pouco larga porque as contagens são inteiras. Na **Análise**, graves e óbitos aparecem à parte, por mês e por dia da semana (código em `modelos/gravidade.py`).
- **Hoje até agora:** no dia de hoje, o painel mostra quantas ocorrências já aconteceram (no estado ou na cidade escolhida), quantas o modelo esperava até aquela hora e no dia todo, e se o dia está dentro do esperado ou fora dele, com a projeção de como o dia deve fechar. Como o acaso numa contagem varia com a raiz do esperado, só conta como fora do normal quem foge mais de 1,5 desvio (amarelo) ou 2,5 desvios (laranja); a menos de 10% do total previsto é acerto pelo critério do projeto. O gráfico por hora traz uma linha com o que já aconteceu ao lado das barras previstas. Atualiza a cada minuto. A conta é do dia de hoje (desde 00:00), diferente da lista das últimas 24 horas.
- **Saúde do modelo:** em *Acertos e erros*, um aviso aparece quando o erro das últimas 2 semanas passa de 1,25 vez o do teste (atenção) ou 1,5 vez (alerta), ou quando menos de 30% dos dias foram acertos. É o sinal de que o padrão das ocorrências, ou o site, mudou.

### Quanto ela acerta

Acerto é ficar a até **10%** do que aconteceu, no total do dia do estado. Em 60 dias simulados (cada dia previsto só com o que se sabia antes):

| Etapa | Acertos em 60 dias | Erro médio por dia |
|---|:---:|:---:|
| Só o modelo por hora | 34 | 35,3 |
| Com o clima | 41 | 29,3 |
| Com o clima e a correção das últimas semanas | **43** | **26,3** |

Medido em 20/12/2026, sobre um ano de dados. **Leia com cautela:** a correção foi escolhida comparando variantes nesses mesmos dias, então o número pode estar um pouco otimista. A confirmação vem da lista **Acertos e erros**, onde cada previsão é registrada antes de o dia acontecer (para isso o computador precisa ficar ligado).

**Nomes de município.** O site já escreveu *FOZ DO IGUAÇU* e hoje escreve *FOZ DO IGUACU*, o que dividia a cidade em duas (14.685 e 20.639 ocorrências). Os nomes agora são gravados sem acento, em maiúsculas e com apóstrofo (a mesma regra do dbt), e ao iniciar o monitor padroniza o que já estava no banco.

Se faltar algum dia de coleta, o treino usa só o trecho depois do último buraco, para um dia sem registro não ser lido como "zero ocorrências".

O que também foi testado:

- **Modelos mais complexos** (rede neural, floresta aleatória, Extra Trees, SVR, vizinhos próximos e combinações) não superaram de forma relevante o Ridge. A rede neural foi a pior: um ano de dados é pouco para ela.
- **Histórico de 2020 a 2026 (mais de 2.500 dias).** O volume do site é estável (280 a 360 ocorrências por dia em todos os trimestres, sem salto de nível), então o período inteiro é comparável. Treinar com 6 meses, 1, 2, 3, 4 anos ou tudo, testado em três períodos de 180 dias, ficou dentro do ruído (erro entre 25 e 31 por dia, conforme o período): a média dos três testes foi 28,9 com 1 ano e 27,9 com tudo, uma melhora pequena, então o modelo usa todo o histórico. **Datas comemorativas e emendas de feriado não reduziram o erro** (25,4 com e sem elas), mas ficam no modelo porque não pioram. O ciclo completo com 7 anos leva cerca de 7 minutos.
- **O clima ajuda mais nos primeiros dias.** Para o fim da semana a previsão do tempo já erra demais e o ganho quase some.
- **Por cidade e hora** os modelos erram quase o mesmo (cerca de 0,4 ocorrência): são números pequenos, leia como tendência.

O clima vem do [Open-Meteo](https://open-meteo.com/): só saem as coordenadas das principais cidades e as datas. `CLIMA=0` desliga, e sem internet a previsão continua só com o histórico.

## O método: CRISP-DM

O projeto seguiu, de forma iterativa, as seis fases do CRISP-DM (o ciclo padrão de projetos de mineração de dados). Cada volta (uma nova variável, um novo modelo, uma nova tela) voltou à fase de avaliação antes de seguir para a implantação.

| Fase | O que foi feito aqui |
|---|---|
| 1. Entendimento do negócio | Perguntas: quantas ocorrências esperar nos próximos dias e onde faltaria cobertura de ambulância. Limites: projeto pessoal e não oficial, nada de dados de vítimas ([Privacidade](#privacidade-e-uso-responsável)). As metas estão abaixo. |
| 2. Entendimento dos dados | A grade pública dos Bombeiros, o histórico de 2020 a 2026 no PostgreSQL e a aba *Análise*. Testes garantem que uma mudança no site não passe em silêncio (grade sem linhas só vale com o texto "Registros não encontrados"). |
| 3. Preparação dos dados | Views do dbt (`analytics.stg_ocorrencias`), clima do Open-Meteo (observado no treino, previsto no teste), calendário e feriados, municípios sem acento e fuso `America/Sao_Paulo`. |
| 4. Modelagem | Total do dia (Ridge com árvores), ocorrências por cidade e hora, graves e óbitos esperados e o estudo de cobertura máxima (programação inteira). |
| 5. Avaliação | Backtest por distância (1 a 7 dias), comparação com a conta simples, calibração da faixa de 80%, auditoria de vazamento, período congelado e registro de experimentos ([Avaliar o modelo](#avaliar-o-modelo-o-que-um-cientista-de-dados-perguntaria)). |
| 6. Implantação | Docker Compose, retreino a cada 6 horas, painel, alertas, e conferência diária da previsão guardada contra o que aconteceu. |

### Metas de sucesso

As metas abaixo são as que o próprio painel confere; quando uma falha, ele avisa em palavras em vez de esconder.

| O que se mede | Meta | Onde se vê |
|---|---|---|
| Previsão do total do dia | Errar menos que a média do mesmo dia da semana, em cada distância de 1 a 7 dias. Ganho abaixo de 10% é tratado como pouco e vem avisado. Hoje: de uns 30% (1 dia) a uns 11% (7 dias). | *Previsão › Modelos › Quanto confiar em cada dia à frente* |
| Faixa de 80% | Cobrir entre 75% e 85% dos dias, nem estreita demais nem larga demais. | *Previsão › Modelos › A faixa de 80% é honesta?* |
| Modelo em produção | Erro dos últimos 14 dias abaixo de 1,25 vez o do teste e pelo menos 30% de dias dentro de 10% do previsto. | Aviso de saúde em *Acertos e erros* |
| Graves e óbitos | Valem como expectativa, nunca como contagem: o painel mostra o ganho (pequeno) sobre a média recente e se a faixa acerta cerca de 80%. | *Previsão › Graves e óbitos esperados* |
| Cobertura | É um estudo, não uma recomendação: compara as bases de hoje com as melhores possíveis e testa se a escolha do passado vale para o período recente. | *Ambulâncias* |

### Quando mexer no modelo

- **Retreinar:** já acontece a cada 6 horas, do zero, com os dados novos.
- **Rever o modelo:** quando o aviso de saúde passa de "atenção" para "alerta", ou quando um ganho some do quadro por distância.
- **Aceitar uma mudança:** só depois do protocolo em [Avaliar o modelo](#avaliar-o-modelo-o-que-um-cientista-de-dados-perguntaria): o período final fica congelado, cada versão é medida uma única vez nele e todo experimento entra em `modelos/experimentos.csv`, mesmo os que não deram em nada.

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
- **Site fora do ar ou IP bloqueado:** depois de **3 falhas de conexão seguidas**, o monitor para de consultar a grade e só testa se a porta do site abre, com espera crescente (1, 2, 5, 10 e no máximo 15 minutos). Se a falha durar mais de 1 hora com a internet funcionando, o diagnóstico vira **provável bloqueio de IP** e a espera passa para 30 a 60 minutos (um bloqueio silencioso aparece como timeout, igual a uma queda do site). Resposta 403 ou 429 já é tratada como bloqueio, e falta de internet tem o próprio diagnóstico. O painel e o aviso do Discord dizem o diagnóstico e a próxima verificação; o botão de atualizar força uma tentativa. Para não ser bloqueado, prefira um intervalo de **60 s ou mais**: o mínimo de 10 s é um limite técnico, não um ritmo seguro para um serviço público.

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

### Dias sem coleta e cópia de segurança

- Ao ligar, e a cada 12 horas, o monitor busca de novo os dias que ficaram para trás (computador desligado), até 60 dias. A *Análise* avisa se ainda houver buraco.
- O serviço `backup` salva uma cópia do banco por dia na pasta `backups/` e guarda os últimos 7 dias. Para restaurar:

```sh
docker compose exec -T banco pg_restore -U chamados -d chamados --clean --if-exists < backups/chamados-AAAA-MM-DD.dump
```

> No PowerShell o `<` não funciona: rode o comando no Git Bash ou no `cmd`.

### Trazer dias antigos

O site permite consultar datas passadas. A carga busca um dia por vez, com pausa, e pula o que já foi feito. Se o site demorar a responder, a carga espera e tenta de novo (até 5 vezes):

```sh
docker compose run --rm monitor node historico.js --de 2025-01-01 --ate 2025-01-31
```

Cada dia leva cerca de 15 segundos (um ano, por volta de 1h30). Carregue com moderação: é um serviço público pequeno.

> ⚠️ `docker compose down` mantém os dados. **`docker compose down -v` apaga o banco inteiro.**

### Avaliar o modelo (o que um cientista de dados perguntaria)

O notebook [analise/02-previsao.ipynb](analise/02-previsao.ipynb) responde "o modelo presta?" com um teste de um ano em dias que ele não viu. Já vem executado, com os números reais. O que ele mostra:

- **Contra quem ganhar:** o modelo erra 25,9 ocorrências por dia contra 31,4 da melhor conta simples (a média do mesmo dia da semana nas últimas 8 semanas), 33,4 da média dos 7 últimos dias e 41,5 da "igual à semana passada": cerca de 18% menos.
- **Viés:** no ano inteiro é pequeno (−1% do movimento), mas mudava de sinal conforme o dia da semana (terças e quartas subestimadas, sábados superestimados).
- **O que foi testado para consertar:** correção do erro recente (vale a pena; janelas de 14 a 112 dias dão o mesmo), tirar o dia da semana (não ajuda) e dar mais peso ao passado recente (melhora os dois anos testados, cerca de 3%). Só a última entrou, como versão `diario-ridge-v2`. Depois do erro de 21/12 (previsto 352, aconteceram 411) foram testados, num ano de dias que o modelo não viu, uma correção mais rápida (viés de 7, 14 ou misturado de 56 e 14 dias) e uma variável de férias escolares (20/12 a 31/01 e 10 a 25/07, calendário aproximado): o erro por dia foi de 26,0 para entre 25,6 e 26,6, dentro do ruído, e nenhum entrou. Os 82 dias de alta forte do ano (real 10% acima da média recente) continuam sendo subestimados em cerca de 37 ocorrências por qualquer variante: o modelo não antecipa uma alta de poucos dias. Em seguida veio o que funcionou: **a média do Ridge com um modelo de árvores (gradient boosting com perda de Poisson)**, a versão `diario-ridge-arvores-v3`. No mesmo ano de teste o erro por dia caiu de 25,98 para 23,97 (−7,7%), nos dois semestres (25,4→23,7 e 26,6→24,2) e também nos dias de alta forte (37,6→35,5). Poisson sozinho ganhou só 1,6%; árvores sozinhas, 7,1%; a média dos dois, 7,7%; juntar um terceiro (Poisson) piorou um pouco (24,3). Na explicação de cada dia, o que a média com as árvores soma ou tira aparece como o fator "Segundo modelo (árvores)", para a conta continuar fechando.

- **Rodada de 30+ testes para o melhor possível (v4).** Todos no mesmo protocolo: 730 dias que o modelo não viu, semana a semana, só com o passado e com o clima que se previa na véspera, olhando os dois anos separados para não escolher por sorte. Ponto de partida (v3): 23,43 por dia (Ridge sozinho: 25,64). O que **entrou**: temperatura mínima e amplitude térmica (a maior fatia do ganho, −0,5 por dia nos dois anos), calendário (dia do mês, mês, semana do ano, dias para o Natal, fim de ano), correção do erro por média exponencial (alfa 0,05, o que um filtro de Kalman de nível faz em regime; melhor que média simples de 28 dias e que janelas de 14 ou 56) e árvores mais rasas (profundidade 2). Resultado: **22,71 por dia (−3,1%)**, 22,10 no primeiro ano e 23,31 no segundo. O que **não entrou**: clima de cada uma das 5 cidades separado (piorou, 23,86), clima ponderado por população (sem ganho), chuva dos últimos 3 dias e chuva forte, calor e frio como marcadores, tendência, defasagens dos últimos dias, floresta aleatória e Extra Trees como terceiro modelo, perda quadrática, meia-vida do peso do passado de 180, 730 ou 1460 dias (365 segue bem). Juntar tudo e um terceiro modelo de árvores dava 22,58, diferença menor que o ruído, e não compensa a complexidade. Chegamos a um patamar: daqui para a frente, o que falta ao modelo é informação nova (eventos), não técnica.

- **Auditoria de vazamento de dados (feita a pedido, depois do v4).** O que está limpo: as variáveis de cada dia usam só o que se sabia 2 dias antes (médias e defasagens), o treino de cada semana termina antes dela, a normalização e os pesos vêm só do treino, e o clima dos dias testados é a **previsão da véspera** (e não o tempo que de fato fez); feriados e datas comemorativas são calendário, sabido de antemão. O que **não** estava limpo: (1) a conferência de graves e óbitos usava o total **real** do dia, uma informação que o método não teria; agora usa o total **previsto** pelo modelo (a previsão simulada de cada dia passado); os números mudaram pouco (graves: erro 2,74 contra 2,88 da média recente, antes 2,72; faixa de 80% acerta 84% dos dias), então o vazamento era pequeno, mas o certo é não ter; (2) escolhi variáveis e ajustes olhando os mesmos 730 dias que depois uso para dizer o erro, o que infla um pouco o ganho (seleção no teste); (3) o teste de um ano olha previsões de 2 dias de antecedência, então os dias de 3 a 7 à frente erram mais do que o número mostrado. Para medir o quanto de (2) pesa, rodei o modelo em três anos antigos que não participaram da escolha (2022, 2023 e 2024, com o clima observado nos dois lados, o que é igual para os dois): as árvores (v3) ganharam de 8 a 10% do Ridge sozinho nos três (isso é sólido), mas o v4 sobre o v3 foi de +1,0%, −0,4% e −3,1%, **cerca de 1% em média**, bem menos que os 3,1% medidos na escolha. Conclusão honesta: o ganho de verdade do v4 é pequeno, perto de 1%, e o número que vale para o futuro é o das previsões que o sistema guarda antes de cada dia acontecer (aba *Acertos e erros*), que não têm como vazar.

- **Travas contra vazamento e autoengano (criadas depois da auditoria).** (1) `test_modelos.SemVazamento`: muda o que "aconteceu" depois de um dia de corte (totais e clima observado) e exige que as previsões feitas até ali não se mexam; foi conferido plantando um vazamento de propósito (o total do dia seguinte como variável), que o teste pegou. O mesmo vale para a proporção de graves e óbitos. (2) `modelos/experimentos.py`: testa uma variante em 730 dias, **deixa os 90 mais recentes fechados** (só `--final` os abre, uma vez por versão do modelo), mostra a diferença com **erro-padrão** (menos de 2 é ruído) e registra cada tentativa em `modelos/experimentos.csv`, para saber quantas já foram feitas. (3) A skill do projeto `.claude/skills/novo-experimento-de-modelo` guarda o protocolo, para a próxima sessão não precisar reaprendê-lo.
- **Faixa de 80%:** conferida só com os erros dos dias anteriores, ela cobre 76% dos dias, levemente otimista; com 180 dias de histórico de erro chegaria a 80%.
- **Onde erra mais:** nos dias mais movimentados (viés de −31 por dia: o modelo puxa para o normal), nos feriados e no dia seguinte.
- **Limitações:** o que o site publica para a imprensa pode não ser tudo, o clima de teste antigo é o observado, um ano tem poucos feriados e nada aqui prova causa.

A mesma avaliação aparece no painel, em **Previsão › Modelos**: tabela contra as referências simples, a calibração da faixa e o erro por dia da semana, tipo de dia e tamanho do movimento. O serviço de modelos a recalcula a cada ciclo (um ano de backtest, cerca de 5 segundos).

**Versão de cada previsão.** Cada previsão guardada leva a versão do modelo (`modelos.previsoes.versao`), e a tabela `modelos.previsoes_historico` guarda todas, sem apagar as anteriores, para comparar versões e ver como o erro cresce com a antecedência.

### Explorar os dados no Jupyter

O notebook [analise/01-exploracao.ipynb](analise/01-exploracao.ipynb) percorre o histórico com texto explicativo, gráficos e as respostas. Com o banco no ar (`docker compose up -d banco`):

```sh
cd analise
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt     # no Linux/macOS: .venv/bin/pip
.venv\Scripts\jupyter lab 01-exploracao.ipynb
```

O notebook de previsão (`02-previsao.ipynb`) usa o código de `modelos/`, então abra-o com o ambiente dele: `pip install -r modelos/requirements.txt matplotlib jupyterlab`.

### Tabelas de análise (dbt) e Metabase

O serviço `modelos` sobe com o `docker compose up -d` e, a cada 6 horas, recria as tabelas do esquema `analytics` com [dbt](https://www.getdbt.com/) (com testes de dados), a previsão e a cobertura. Para rodar na hora:

```sh
docker compose run --rm modelos python executar.py --uma-vez
```

| Tabela | Conteúdo |
|---|---|
| `analytics.stg_ocorrencias` | uma linha por ocorrência, sem endereço |
| `analytics.fct_ocorrencias_dia` | totais por dia, município e tipo |
| `analytics.fct_ocorrencias_hora` | totais por dia da semana e hora |
| `analytics.dim_municipio` | totais e percentual de graves por município |
| `modelos.previsoes` | cada previsão registrada antes do dia, para conferir depois |

Para explorar com dashboards, o [Metabase](https://www.metabase.com/) é opcional (usa cerca de 1,5 GB de memória):

1. Crie um `.env` na raiz com `METABASE_SENHA=uma-senha-forte` (o arquivo fica fora do Git).
2. `docker compose --profile bi up -d`
3. `docker compose run --rm modelos python metabase.py`
4. Abra <http://localhost:3000> com o usuário `admin@painel.local`.

## Ajustes

Edite `backend/.env` e rode `docker compose up -d` de novo.

| Variável | Padrão | Para que serve |
|---|---|---|
| `DISCORD_WEBHOOK_URL` | vazio | canal que recebe as mensagens |
| `INTERVALO_SEGUNDOS` | `90` | tempo entre consultas (mínimo 10) |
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

A página recebe as novidades por SSE (Server-Sent Events).

</details>

## Privacidade e uso responsável

- Das vítimas, só a **quantidade e a gravidade** chegam ao painel e ao banco. Iniciais e idade são descartadas.
- O painel e o banco aceitam conexões apenas do próprio computador.
- Ao abrir uma ocorrência, o endereço é enviado ao OpenStreetMap para montar o mini mapa. Ao Google, ao Waze e ao WhatsApp, só se você clicar no botão.
- Para a previsão, coordenadas de cinco cidades e datas são enviadas ao Open-Meteo.
- Os dados são de um serviço público. Para pesquisa ou publicação, peça autorização ou a base oficial ao Corpo de Bombeiros.
- Este painel **não substitui** nenhum canal oficial. Em emergências, ligue **193**.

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

## Licença

MIT.
