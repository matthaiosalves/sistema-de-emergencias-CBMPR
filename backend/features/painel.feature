# language: pt
Funcionalidade: Painel de ocorrências em tempo real
  Como quem acompanha as ocorrências dos Bombeiros
  Quero ver o ETL e as ocorrências em uma página ao vivo
  Para ser alertado assim que algo novo acontecer

  Contexto:
    Dado que o monitor está ligado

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