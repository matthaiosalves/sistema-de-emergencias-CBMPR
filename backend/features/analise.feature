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
    Então vejo os achados, os gráficos e a previsão
    E um texto explica em palavras o que os números querem dizer

  Cenário: Painel sem banco de dados
    Quando abro a visão Análise sem banco configurado
    Então o painel explica como ligar o banco

  Cenário: Gerar relatório em PDF
    Quando clico em gerar PDF
    Então o navegador abre a impressão no tema claro, só com o conteúdo do relatório

  Cenário: Baixar os dados em planilha
    Quando clico em baixar Excel na lista
    Então recebo um CSV com as ocorrências filtradas, sem dados das vítimas
    E na visão Análise o CSV traz o total por dia e a previsão

  Cenário: Veículos envolvidos e vias com mais acidentes
    Quando a análise é calculada
    Então ela conta os tipos de veículo dos acidentes e diz em quantos o campo foi preenchido
    E junta as diferentes formas de escrever a mesma via
