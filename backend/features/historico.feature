# language: pt
Funcionalidade: Guardar as ocorrências para análise de dados
  Como estudante de ciência de dados
  Quero um banco local com as ocorrências
  Para analisar o histórico e treinar modelos

  Cenário: Guardar sem identificar as vítimas
    Quando uma ocorrência com vítimas é gravada
    Então o banco guarda só a quantidade e a maior gravidade

  Cenário: Não duplicar e acompanhar atualizações
    Dado que uma ocorrência já está no banco
    Quando ela é coletada de novo com os veículos preenchidos
    Então continua havendo um único registro, agora atualizado

  Cenário: Falha no banco não interrompe o alerta
    Quando o banco está fora do ar
    Então as ocorrências continuam sendo entregues ao monitor

  Cenário: Carregar o histórico por período
    Quando peço o histórico de um intervalo de datas
    Então cada dia é consultado uma vez, com pausa entre as consultas
    E os dias já carregados são pulados
    E um dia ainda em andamento pode ser consultado de novo depois

  Cenário: Tentar de novo quando o site demora
    Quando uma consulta da carga falha
    Então ela é repetida depois de uma espera cada vez maior
    E só desiste se o site continuar fora depois de cinco tentativas

  Cenário: Recarregar os dias sem coleta
    Dado que o computador ficou desligado em alguns dias
    Quando o monitor é ligado de novo
    Então os dias que faltam desde o começo do histórico são buscados no site

  Cenário: Cópia de segurança do banco
    Quando os contêineres estão ligados
    Então uma cópia do banco é salva por dia na pasta backups e as antigas são apagadas
