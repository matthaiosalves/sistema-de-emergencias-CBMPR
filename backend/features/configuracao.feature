# language: pt
Funcionalidade: Configurações do monitor
  Para não precisar editar arquivos nem reiniciar nada
  Como quem usa o painel
  Quero ligar e desligar o Discord, trocar o webhook e o intervalo pela própria tela

  Cenário: Ligar e desligar o envio ao Discord
    Dado que há um webhook configurado
    Quando desligo o envio ao Discord na aba Configurações
    Então o monitor passa a só mostrar as mensagens no painel, sem enviar ao canal
    E o painel passa a indicar "Simulação"
    Quando ligo de novo
    Então o envio volta e só as ocorrências mais recentes são enviadas de uma vez

  Cenário: Trocar a URL do webhook sem expor o segredo
    Quando colo uma nova URL de webhook e salvo
    Então o painel mostra só os últimos caracteres dela
    E uma URL que não seja de webhook do Discord é recusada

  Cenário: Testar o envio
    Quando clico em enviar mensagem de teste
    Então uma mensagem de teste vai ao canal e o painel diz se deu certo

  Cenário: Mudar o intervalo da consulta
    Quando mudo o intervalo para um valor entre 10 e 3600 segundos
    Então a próxima consulta já usa o novo intervalo
    E valores fora desses limites são recusados

  Cenário: As configurações ficam salvas
    Quando reinicio o monitor
    Então as configurações continuam como deixei
