# Usando o painel

[← Voltar ao README](../README.md)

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
  <img src="imagens/analise-graficos.png" alt="Mapa de calor por dia e hora e gráficos mensais" width="820">
</p>

<p align="center">
  <img src="imagens/analise-vias.png" alt="Veículos envolvidos e vias com mais acidentes" width="820">
</p>

<p align="center">
  <img src="imagens/analise-cidades.png" alt="Mapa de calor: em que hora cada cidade mais chama" width="820">
</p>

### Posição das ambulâncias

Dado um raio de atendimento e um número de bases, onde colocá-las para cobrir o máximo de atendimentos médicos e acidentes? É o problema de **cobertura máxima**, resolvido de forma exata com programação inteira.

<p align="center">
  <img src="imagens/ambulancias.png" alt="Mapa com as bases escolhidas e o percentual coberto" width="820">
</p>

<p align="center">
  <img src="imagens/ambulancias-falta.png" alt="Onde ainda falta cobertura com as bases de hoje, com os chamados esperados no próximo dia" width="820">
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
  <img src="imagens/batalhoes.png" alt="Lista de batalhões com endereço e telefone" width="820">
</p>

### Relatórios

- **Gerar PDF:** baixa o relatório da visão aberta.
- O PDF é um arquivo montado pelo próprio painel (não é a impressão da tela), com resumo em texto, gráficos, tabelas e número de página. Funciona em *Análise*, *Previsão*, *Ambulâncias* e nas ocorrências.
- **Baixar Excel:** arquivo CSV com as ocorrências filtradas ou, na visão *Análise*, o total por dia e a previsão.

### Vídeo de demonstração

<p align="center">
  <img src="imagens/demo-painel.gif" alt="Demonstração do painel: visão geral, detalhes de uma ocorrência e previsão do tempo" width="800">
</p>

O vídeo completo, com narração e legendas (cerca de 105 segundos), está em [video/demo-painel.mp4](video/demo-painel.mp4). Todos os dados do vídeo são fictícios.

### Tela de carregando

Ao abrir ou recarregar (F5), uma tela animada (brasão pulsando, viatura com a sirene piscando em vermelho e azul, em cima da pista) mostra as etapas *Conectando ao monitor* e *Carregando ocorrências*, e some sozinha quando o painel conecta e recebe os dados. Se não conectar em 6 segundos, ela avisa e oferece **Ver o painel assim mesmo**, enquanto continua tentando. Quem pede menos movimento no sistema vê a mesma tela sem animações. É só CSS, sem biblioteca nem arquivo de animação.

**Tapume.** O botão ⏻ do cabeçalho (*Ocultar o painel*) põe essa mesma tela por cima de tudo, com uma fita amarela e preta de obra e o aviso *Painel oculto*, como se os dados estivessem escondidos. O monitor continua rodando por trás, mas nenhuma janela de alerta abre por cima do tapume. *Ligar o painel* devolve a tela e o foco ao botão do cabeçalho. É só visual: não desliga a coleta (para isso use `docker compose stop`).

### Menu recolhido

O menu lateral encolhe para sobrar mais espaço, e o painel lembra a escolha.

<p align="center">
  <img src="imagens/menu-recolhido.png" alt="Painel com o menu lateral recolhido" width="760">
</p>

### Aviso de monitor parado

O monitor guarda a hora da última coleta que deu certo (arquivo `batimento.json`, no mesmo volume do estado). Ao ligar de novo depois de **mais de 2 horas** parado, o painel mostra no topo "O monitor ficou parado por N horas (de ... a ...)", lembrando que o site só entrega as últimas 24 horas, então o que passou disso pode não ter sido recuperado. O dia afetado aparece como "Dados incompletos" na previsão, e não como erro do modelo. Pausas curtas e a primeira execução não geram aviso.

### Relatório do dia

Em *Previsão › Acertos e erros*, clicar num dia que já passou abre "Por que esse dia deu esse resultado?". Além do texto, há uma tabela com **todos os tipos de ocorrência**: quantos houve, o normal para aquele dia da semana (média das 8 semanas anteriores) e a diferença, com uma linha de total. Serve para ver de onde veio um dia acima ou abaixo do previsto. Descreve o que mudou, não prova a causa.

### No celular

O cabeçalho fica enxuto, o menu de visões (ícone e nome) gruda no topo ao rolar, os filtros ficam em grade (busca na linha toda; município e bairro; tipo e opções de alerta; PDF e Excel) e o fluxo de dados vai para o fim da página. A página nunca rola para o lado.

### Tema claro e escuro

O visual segue o estilo do shadcn/ui, só na aparência: neutros zinc, cartões com borda fina e cantos arredondados, títulos sem caixa alta e o vermelho dos bombeiros como cor principal (o cabeçalho segue vermelho, com o filete dourado). As cores ficam em variáveis no começo de `backend/public/style.css` (`--background`, `--card`, `--border`, `--primary`, `--radius`), nos dois temas. A posição dos itens e o que cada controle faz não mudaram.

O painel começa com o tema do computador; o botão ☀️/🌙 no cabeçalho troca e guarda a escolha.

<p align="center">
  <img src="imagens/painel-escuro.png" alt="Painel no tema escuro" width="760">
</p>

### Mapa

O **Mapa** não tem aba própria: é outra forma de ver as *Ocorrências* (botões **Lista | Mapa** no alto do quadro). Mostra um círculo por cidade, maior onde há mais ocorrências; clique para filtrar. Nos detalhes de uma ocorrência aparece um mini mapa do endereço, com botões para o **Google Maps**, a **rota no Waze** e **Compartilhar no WhatsApp** (natureza, endereço, horário e o link do mapa; nada das vítimas).

<p align="center">
  <img src="imagens/mapa.png" alt="Mapa do Paraná com um círculo por cidade" width="760">
</p>

É gratuito e sem chave: [Leaflet](https://leafletjs.com/) com mapas e busca de endereço do [OpenStreetMap](https://www.openstreetmap.org/copyright). Precisa de internet, e o endereço aberto é enviado ao serviço de busca (no máximo uma consulta por segundo, com cache). Quando o endereço não é encontrado, o mapa indica o centro da cidade. **Confira o local antes de se deslocar.**

As coordenadas dos municípios vêm de [kelvins/municipios-brasileiros](https://github.com/kelvins/municipios-brasileiros) (licença MIT).

### Gráficos

Feitos com [Apache ECharts](https://echarts.apache.org/), instalado junto com o projeto (sem CDN): ocorrências por hora separadas por tipo, rosca com a divisão por tipo e as cidades com mais casos. Passe o mouse para ver os valores e **clique em um tipo ou cidade para filtrar** a lista (clique de novo para desfazer).

### Detalhes de uma ocorrência

Clique em qualquer linha. A janela mostra horário, endereço, vítimas, veículos e a unidade que atende, o mapa do local e três atalhos com os ícones reais do Google Maps, do Waze e do WhatsApp (só o endereço sai para lá, e só se você clicar). O × para fechar fica no canto de cima, à direita. Quando a janela abre sozinha por causa de um alerta, ela se fecha depois de 15 s se você não mexer nela, para não acumular; abrir por clique na lista nunca fecha sozinho.

<p align="center">
  <img src="imagens/detalhes.png" alt="Janela com os detalhes de uma ocorrência" width="760">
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
  <img src="imagens/celular.png" alt="Painel no celular, aba de ocorrências" width="260">
  &nbsp;&nbsp;
  <img src="imagens/celular-graficos.png" alt="Painel no celular, aba de gráficos" width="260">
</p>

> Hoje o painel abre **apenas no computador onde está rodando**. As imagens acima mostram o ajuste a telas pequenas; acessar pelo celular exigiria publicar o painel com senha.
