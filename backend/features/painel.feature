# language: pt
Funcionalidade: Painel de ocorrências em tempo real
  Como quem acompanha as ocorrências dos Bombeiros
  Quero ver o ETL e as ocorrências em uma página ao vivo
  Para ser alertado assim que algo novo acontecer

  Contexto:
    Dado que o monitor está ligado

  Cenário: Mostrar uma tela de carregando ao abrir ou recarregar a página
    Quando abro ou recarrego o painel
    Então vejo uma tela animada com as etapas "Conectando ao monitor" e "Carregando ocorrências"
    E ela some sozinha quando o painel conecta e recebe as ocorrências

  Cenário: Esconder o painel atrás de um tapume
    Quando clico no botão de desligar do cabeçalho
    Então a tela animada cobre o painel e mostra "Painel oculto" com uma fita de obra
    E os alertas que chegam não abrem janela por cima do tapume
    E ao clicar em "Ligar o painel" o painel volta, com o foco no botão do cabeçalho

  Cenário: Avisar quando o painel não consegue conectar
    Dado que o monitor está fora do ar
    Quando abro o painel e ele não conecta em alguns segundos
    Então a tela de carregando avisa que não conseguiu conectar e continua tentando
    E posso ver o painel assim mesmo

  Cenário: Respeitar quem pede menos movimento
    Dado que o sistema pede menos animação
    Quando abro o painel
    Então a tela de carregando aparece sem animações

  Cenário: Acompanhar as etapas do ETL
    Quando um ciclo de consulta termina com sucesso
    Então o painel mostra as etapas "Extrair", "Transformar" e "Carregar" como concluídas
    E o histórico registra quantas ocorrências foram extraídas, novas e enviadas

  Cenário: Identificar a etapa que falhou
    Quando o Discord recusa o envio
    Então a etapa "Carregar" aparece como falhou
    E o painel mostra o motivo da falha

  Cenário: Proteger os dados das vítimas
    Quando o painel recebe uma ocorrência com vítimas
    Então ele informa apenas a quantidade e a maior gravidade

  Cenário: Restringir o acesso ao painel
    Quando o painel é acessado por outro endereço que não o local
    Então o acesso é negado

  Cenário: Atualizar sob demanda
    Quando clico em "Atualizar agora"
    Então uma nova consulta é disparada
    E outro pedido logo em seguida é recusado

  Cenário: Ser alertado de uma ocorrência nova
    Dado que ativei os alertas
    Quando surge uma ocorrência que eu ainda não tinha visto
    Então ouço um som
    E recebo a notificação do sistema
    E vejo um aviso na página com a natureza e o município
    E a linha nova fica destacada

  Cenário: Não alertar na primeira carga
    Dado que ativei os alertas
    Quando abro o painel com ocorrências já existentes
    Então nenhum alerta é disparado

  Cenário: Alertar apenas o que passa no filtro
    Dado que filtrei o município "CASCAVEL"
    Quando surge uma ocorrência em "LONDRINA"
    Então nenhum alerta é disparado

  Cenário: Usar o painel no celular
    Quando abro o painel em uma tela estreita
    Então todo o conteúdo cabe na largura da tela

  Cenário: Ver os detalhes pela listagem
    Quando clico em uma ocorrência da lista
    Então um modal mostra natureza, endereço, município, vítimas, veículos, unidade e registro
    E consigo fechá-lo

  Cenário: Abrir o modal quando chega um alerta
    Quando surgem duas ocorrências novas
    Então o modal abre com a primeira
    E consigo passar para a próxima

  Cenário: Fechar sozinho o modal aberto por um alerta
    Quando surge uma ocorrência nova e o modal abre sozinho
    Então ele se fecha depois de alguns segundos se eu não mexer nele
    Mas se eu mexer nele, ele fica aberto até eu fechar
    E o modal aberto por clique na lista nunca se fecha sozinho

  Cenário: Ícones das redes e botão de fechar no canto do modal
    Quando abro os detalhes de uma ocorrência
    Então os links do Google Maps, do Waze e do WhatsApp mostram o ícone de cada um
    E o botão de fechar fica no canto de cima, à direita, longe dos links

  Cenário: Não interromper a leitura
    Dado que estou vendo os detalhes de uma ocorrência
    Quando surge uma ocorrência nova
    Então o modal continua na que eu estava lendo
    E a nova entra na fila

  Cenário: Desligar a abertura automática
    Dado que desmarquei "Abrir detalhes no alerta"
    Quando surge uma ocorrência nova
    Então vejo apenas um aviso no canto
    E ao clicar no aviso o modal abre

  Cenário: Aproveitar a tela do computador
    Quando abro o painel no computador com muitas ocorrências
    Então a página não precisa de rolagem
    E a lista e os gráficos ficam lado a lado

  Cenário: Navegar por abas em telas menores
    Quando abro o painel no celular ou no tablet
    Então vejo uma área de cada vez entre ocorrências, gráficos e histórico

  Cenário: Identidade visual dos bombeiros
    Quando abro o painel
    Então vejo o emblema e as cores de emergência
    E o painel se identifica como não oficial

  Cenário: Lista longa em telas menores
    Quando abro o painel no celular ou no tablet com muitas ocorrências
    Então a lista rola dentro do próprio quadro
    E a página não fica comprida

  Cenário: Visual no estilo shadcn/ui, com a identidade dos bombeiros
    Dado o painel aberto em qualquer tamanho de tela
    Quando olho o cabeçalho, os cartões, as tabelas, as abas e os botões
    Então as cores vêm de variáveis de tema neutras (zinc) claras e escuras, com o vermelho dos bombeiros como cor principal
    E os cartões têm borda fina, cantos arredondados e sombra leve
    E os títulos e rótulos não ficam em caixa alta
    E o cabeçalho continua vermelho, com o degradê e o filete dourado de sempre
    E o menu lateral marca a aba atual com fundo suave e os botões de escolha com o vermelho
    E a posição dos itens na tela e o que cada controle faz continuam os mesmos

  Cenário: Disposição pensada para o celular
    Dado o painel aberto num celular
    Então o cabeçalho ocupa pouco espaço, com o título, a situação e os botões em poucas linhas
    E o menu de visões fica logo abaixo do cabeçalho e acompanha a rolagem, com ícone e nome em cada item
    E o fluxo de dados vai para o fim da página, depois do conteúdo
    E a busca ocupa a linha toda, o município e o bairro dividem a linha, e o tipo e as opções de alerta dividem a outra
    E a página nunca rola para o lado

  Cenário: Escolher entre tema claro e escuro
    Dado que o computador está no tema escuro
    Quando abro o painel
    Então ele começa escuro
    E posso trocar para claro
    E a escolha continua depois de recarregar a página

  Cenário: A viatura anda enquanto o painel consulta
    Quando o monitor está consultando o site
    Então a viatura do cabeçalho anda e aparece um indicador de carregamento
    E quando a consulta termina ela para

  Cenário: Ilustração de viatura no cabeçalho
    Quando abro o painel no computador
    Então vejo a ilustração de um caminhão de bombeiros

  Cenário: Gráficos interativos
    Quando abro a área de gráficos
    Então vejo as ocorrências por hora separadas por tipo, a divisão por tipo e as cidades com mais casos
    E ao clicar em uma cidade no gráfico a lista é filtrada

  Cenário: Usar um brasão guardado só neste computador
    Dado que existe o arquivo local do brasão
    Quando abro o painel
    Então ele aparece no lugar do emblema
    E sem o arquivo continua o emblema próprio

  Cenário: Painel com menu lateral e visões
    Quando abro o painel no computador
    Então vejo menu lateral, indicadores, gráficos, lista e destaques sem rolar a página
    E posso escolher a visão de ocorrências, de gráficos ou de histórico

  Cenário: Destaques do período
    Quando abro o painel
    Então vejo a cidade com mais ocorrências, o horário de pico e o tipo mais comum

  Cenário: Mostrar sempre as últimas 24 horas
    Quando o dia acabou de virar
    Então o painel continua mostrando as ocorrências das últimas 24 horas

  Cenário: Filtrar por qualquer município do Paraná
    Quando digito o nome de um município no campo de município
    Então as sugestões trazem os 399 municípios, com a quantidade de ocorrências de cada um e os que têm ocorrência primeiro
    E o nome vale sem acento e em minúsculas

  Cenário: Digitar parte do nome não esconde a lista
    Quando digito só o começo do nome de um município
    Então a lista continua inteira
    E ao sair do campo o texto que não é cidade é limpo

  Cenário: Mostrar, buscar e filtrar pelo bairro
    Dado que o mapa informou o bairro de algumas ocorrências
    Então o bairro aparece junto do endereço na lista e nos detalhes, avisando que vem do mapa
    E a busca encontra pelo nome do bairro
    E o filtro de bairro lista os bairros da lista, com a contagem, e trocar de município o limpa

  Cenário: Buscar por cidade, rua ou qualquer parte da ocorrência
    Quando digito na busca uma cidade, uma rua, a natureza, a unidade, um veículo ou o registro
    Então a lista mostra as ocorrências que têm todas as palavras digitadas, sem se importar com acento ou maiúsculas
    E os dados das vítimas não entram na busca

  Cenário: Compartilhar a localização no WhatsApp
    Quando abro os detalhes de uma ocorrência
    Então há um botão para compartilhar no WhatsApp a natureza, o endereço, o horário e o link do Google Maps
    E os dados das vítimas não vão na mensagem

  Cenário: Ver o tempo agora no estado e em cada município
    Quando abro a Visão geral sem escolher município
    Então vejo temperatura, condição, chuva e vento das principais cidades do Paraná
    Quando escolho um município
    Então vejo o tempo dele: temperatura e sensação, umidade, vento e rajadas, chuva agora e a mínima, a máxima e a chuva do dia
    E só as coordenadas do município saem do computador, nunca o nome nem dados de ocorrências

  Cenário: Abrir a previsão do tempo ao clicar no tempo agora
    Quando clico no tempo de uma cidade na faixa "Tempo agora"
    Então abre uma janela com o tempo de agora, a previsão dos próximos 7 dias e um mapa do Paraná com a chuva de hoje em cada cidade
    E clicar no título "Tempo agora" abre a visão do estado, com todas as cidades no mapa
    E a janela fecha no ×, no Esc ou clicando fora
    E só as coordenadas saem do computador, e o link do radar só abre se eu clicar

  Cenário: Ver o tempo previsto de cada dia na previsão
    Quando abro a Previsão
    Então cada dia mostra o ícone do tempo, a máxima e a mínima e a chuva prevista
    E a chuva forte (30 mm ou mais) fica destacada

  Cenário: Avisar de chuva ou vento forte previsto
    Quando há chuva de 30 mm ou mais, ou rajadas de 60 km/h ou mais, previstas para hoje
    Então a faixa do tempo mostra um aviso, no estado ou no município

  Cenário: Mostrar quais ocorrências já foram atualizadas
    Dado que os bombeiros preenchem vítimas e veículos aos poucos, depois do registro
    Quando olho a lista de ocorrências
    Então as que já mudaram depois do registro têm um ✔ com o horário da atualização
    E as que continuam como foram registradas têm um ○ avisando que podem faltar vítimas e veículos
    E o modal mostra a mesma situação

  Cenário: Indicadores mostram se o movimento está normal
    Dado o histórico de ocorrências por dia da semana e hora
    Quando olho os indicadores sem filtro
    Então "nas últimas 24h", "na última hora" e "hoje até agora" dizem se estão dentro do normal, acima ou abaixo
    E a comparação considera o acaso: numa hora pequenas diferenças são normais, num dia a margem é de uns 15%
    E ao filtrar por município, tipo ou busca a comparação some, porque o normal é do estado todo
    E sem nenhuma ocorrência carregada não há comparação, para não dizer "100% abaixo do normal"
    E o envio ao Discord deixa de ser indicador e continua no fluxo de dados

  Cenário: O aviso sonoro é uma sirene leve de bombeiro
    Dado que o som dos alertas está ligado
    Quando chega uma ocorrência nova
    Então toca uma onda suave que sobe e desce duas vezes, como uma sirene
    E o volume é baixo, começa e termina em rampa e dura menos de 2 segundos

  Cenário: Mostradores de graves e de óbitos são separados
    Dado uma ocorrência com vítima grave e outra com óbito
    Quando olho os indicadores
    Então o mostrador "graves" conta só as graves
    E o mostrador "com óbito" conta só os óbitos, sem somar aos graves

  Cenário: Clicar num indicador mostra só aquelas ocorrências
    Dado uma ocorrência com vítima grave e outra com óbito
    Quando clico no indicador "com óbito"
    Então a lista, o mapa e os gráficos mostram só os óbitos e o indicador fica marcado
    E os indicadores seguem contando tudo, para trocar de um para outro
    E clicar de novo no mesmo indicador, ou no total, volta a mostrar todas
    E o teclado também escolhe, com Enter ou espaço

  Cenário: O normal acompanha o nível recente e não a média de todos os anos
    Dado que o volume cresce e varia com a estação
    Quando o painel calcula o esperado para este dia da semana e horário
    Então a forma da semana vem do histórico inteiro
    E o nível vem da média diária das últimas 4 semanas, como no modelo de previsão
    E sem 28 dias de dados vale a média do histórico

  Cenário: Destaques mostram as ocorrências graves mais recentes
    Dado ocorrências com vítimas graves ou óbito
    Quando olho os destaques
    Então vejo as mais recentes com hora, cidade, natureza e gravidade, e clicar abre os detalhes
    E não vejo cidade, hora de pico e tipo mais comum, que os gráficos já mostram
    E sem nenhuma, o painel diz que não há ocorrência grave
    E nada das vítimas além da gravidade

  Cenário: Filtros e exportação cabem numa linha só
    Dado que as opções de alerta ficam recolhidas ao lado dos filtros
    Quando clico em "Opções de alerta"
    Então aparecem "Alertar só o filtrado" e "Abrir detalhes no alerta"
    E clicar fora as recolhe

  Cenário: Tempo agora corre em esteira, sem salto, e o fechar fica no canto
    Dado todos os 399 municípios do Paraná na faixa do tempo, as maiores primeiro
    Então a faixa corre sozinha e, ao fim da lista, recomeça sem salto nem pausa
    E ao abrir a previsão do tempo o botão de fechar fica no canto superior direito, como no modal da ocorrência

  Cenário: Alertas e tempo passam para o lado sozinhos, sem barra de rolagem
    Dado que os alertas da previsão e o tempo agora não cabem na largura da tela
    Quando olho a Visão geral
    Então as duas faixas correm sozinhas para o lado e voltam, sem barra de rolagem
    E nunca param, nem com o mouse em cima nem depois de eu mexer neles
    E ficam paradas se o sistema pede menos movimento ou se tudo cabe na tela

  Cenário: Resumo dos alertas da semana
    Dado 3 ou mais alertas da previsão apontando para o mesmo lado (acima ou abaixo do normal)
    Quando olho a barra de alertas
    Então o primeiro chip resume o período, a faixa de variação, o dia do pico e o motivo que mais se repete
    E os chips de cada dia continuam atrás, e nenhum alerta ganha botão de fechar
    E clicar no resumo abre a previsão no dia do pico
    E com menos de 3 alertas, ou sem motivo em comum, não se inventa resumo nem causa

  Cenário: Recolher o menu lateral
    Quando clico em recolher o menu no computador
    Então o menu fica só com os ícones e o conteúdo ganha espaço
    E a escolha continua depois de recarregar a página

  Cenário: Botões do cabeçalho só com ícone
    Então atualizar e alertas aparecem só com o ícone, com o nome ao passar o mouse

  Cenário: Avisar quando o monitor ficou parado
    Dado que o monitor guarda a hora da última coleta feita com sucesso
    Quando ele é ligado de novo depois de mais de 2 horas parado
    Então o painel mostra no topo "O monitor ficou parado" com o período e as horas
    E avisa que o site só entrega as últimas 24 horas, então o que passou disso pode não ter sido recuperado
    E o dia afetado aparece como "Dados incompletos" na previsão, em vez de contar como erro do modelo
    E uma pausa curta, de menos de 2 horas, não gera aviso
