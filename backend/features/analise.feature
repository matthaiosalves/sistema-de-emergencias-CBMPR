# language: pt
Funcionalidade: Análise do histórico dentro do painel
  Como quem acompanha as ocorrências
  Quero ver os padrões e a previsão direto no painel
  Para não precisar abrir outra ferramenta

  Cenário: Resumir o histórico
    Dado um histórico gravado no banco
    Quando a análise é calculada
    Então ela traz o movimento por dia, hora e mês, os dias fora do comum e a gravidade por município
    E o dia de hoje, ainda incompleto, fica de fora

  Cenário: Prever os próximos sete dias
    Quando há semanas suficientes de histórico
    Então cada dia é previsto pela média do mesmo dia da semana
    E o erro do método é mostrado junto da previsão

  Cenário: Analisar um município
    Quando escolho um município no filtro
    Então a análise passa a ser só dele

  Cenário: Ver a análise no painel
    Quando abro a visão Análise
    Então vejo os achados e os gráficos
    E a previsão não se repete aqui: um botão leva à aba Previsão, que é a única fonte do número para o futuro
    E um texto explica em palavras o que os números querem dizer
    E a visão é dividida nas abas Resumo, Gráficos, Trânsito e Cidades

  Cenário: Painel sem banco de dados
    Quando abro a visão Análise sem banco configurado
    Então o painel explica como ligar o banco

  Cenário: Gerar relatório em PDF
    Quando clico em gerar PDF
    Então baixo um PDF montado pelo painel, com resumo em texto, gráficos e tabelas, sem janela de impressão

  Cenário: Baixar os dados em planilha
    Quando clico em baixar Excel na lista
    Então recebo um CSV com as ocorrências filtradas, sem dados das vítimas
    E na visão Análise o CSV traz o total registrado por dia, sem previsão

  Cenário: Veículos envolvidos e vias com mais acidentes
    Quando a análise é calculada
    Então ela conta os tipos de veículo dos acidentes e diz em quantos o campo foi preenchido
    E junta as diferentes formas de escrever a mesma via

  Cenário: Comparar municípios pela população
    Quando a análise é calculada
    Então ela mostra as ocorrências por 100 mil habitantes, com a população do IBGE

  Cenário: Avisar sobre dias sem coleta
    Quando há dias sem nenhum registro no meio do histórico
    Então a análise diz quantos são

  Cenário: Ver em que hora cada cidade mais chama
    Quando abro a aba Cidades da análise do estado
    Então vejo um mapa de calor com as maiores cidades por hora do dia
    E dentro de uma cidade só o quadro some

  Cenário: Mostrar um carregando no estilo do painel enquanto a análise é calculada
    Quando abro a visão Análise e o cálculo ainda não terminou
    Então vejo um aviso "Calculando a análise" com um anel girando na cor principal e linhas de espera
    E ele some quando os achados e os gráficos chegam
    E quem pede menos movimento vê o mesmo aviso sem animação
