# language: pt
Funcionalidade: Previsão e posicionamento de ambulâncias
  Como estudante de ciência de dados
  Quero ver os modelos rodando sobre o histórico dentro do painel
  Para comparar métodos e estudar onde posicionar recursos

  Cenário: Ver graves e óbitos esperados no estado
    Dado o total previsto de cada dia e a proporção recente de graves e de óbitos por dia da semana
    Quando abro a Previsão do Paraná
    Então vejo quantos graves e quantos óbitos são esperados em cada dia, com a faixa de 80%
    E para os óbitos, a chance de haver ao menos um no dia
    E o aviso de que são eventos raros: vale como expectativa, nunca como contagem exata
    E vejo o quanto o método acertou nos últimos 90 dias contra a média recente
    E na Análise, graves e óbitos aparecem à parte, por mês e por dia da semana
    E com um município escolhido o quadro da Previsão some, porque os números ali são pequenos demais

  Cenário: Ver onde ainda falta cobertura
    Dado as bases de ambulância de hoje e o raio escolhido
    Quando abro a aba Ambulâncias
    Então vejo as cidades que ficam fora do alcance, das que mais pesam para as que menos pesam
    E, para cada uma, os chamados esperados no próximo dia previsto e a distância até a base mais perto

  Cenário: Ver quanto confiar em cada dia à frente
    Dado o modelo conferido para 1, 2, até 7 dias à frente, com o tempo que se previa em cada distância
    Quando abro a aba Modelos da Previsão
    Então vejo, para cada distância, o erro por dia, a conta simples, o ganho e a faixa de 80%
    E as distâncias que ganham pouco da conta simples vêm avisadas em palavras
    E a faixa dos botões dos dias é a de cada distância, e não a de 2 dias aberta pela raiz do horizonte

  Cenário: Cada dia previsto mostra a faixa de confiança
    Dado a previsão dos próximos dias do estado
    Quando olho os botões dos dias
    Então cada um mostra o total em número inteiro e a faixa de 80% de confiança logo abaixo
    E uma cidade, que não tem faixa própria, continua mostrando só o número

  Cenário: Ver a previsão por cidade e hora
    Quando abro a visão Previsão
    Então vejo os próximos dias, a curva por hora do dia escolhido e o erro de cada modelo
    E um texto explica em palavras o que os números querem dizer
    E o filtro de município troca a região prevista

  Cenário: Total do dia com a previsão do tempo
    Quando o serviço de modelos consegue o clima
    Então um modelo diário com chuva, temperatura e vento concorre no total do estado
    E só é usado se errar menos que o modelo por hora

  Cenário: Entender por que o dia tem esse número
    Quando escolho um dia da previsão do estado
    Então vejo quanto cada fator somou ou tirou em relação a um dia médio
    E dias muito acima ou abaixo do normal para o dia da semana ganham um alerta com os motivos

  Cenário: Mostrar a faixa de confiança do total do dia
    Quando abro a previsão do Paraná
    Então o texto diz entre quais valores o total do dia deve ficar, com 80% de confiança

  Cenário: Avisar quando o erro recente do modelo sobe
    Dado que nos últimos dias o modelo errou bem mais do que no teste
    Quando abro Acertos e erros
    Então vejo um aviso de que o modelo está errando mais que o normal

  Cenário: Comparar o modelo com referências simples
    Dado que o modelo diário foi testado em um ano de dias que ele não viu
    Quando abro Modelos
    Então vejo o erro médio do modelo ao lado de "mesmo dia da semana", "média dos últimos 7 dias" e "igual à semana passada"
    E fica claro quanto o modelo ganha da melhor referência

  Cenário: Conferir se a faixa de 80% é honesta
    Dado que a faixa de cada dia foi calculada só com os erros anteriores a ele
    Quando abro Modelos
    Então vejo em quantos por cento dos dias o real caiu dentro da faixa
    E vejo se os dias fora da faixa ficaram acima ou abaixo

  Cenário: A faixa de 80% é montada para cobrir 80% de verdade
    Dado que a faixa feita só com os erros anteriores cobria cerca de 77% dos dias quando pedida a 80%
    Quando o modelo monta a faixa de cada dia
    Então ele usa um nível 3 pontos mais alto para compensar, e a conferência mostra uma cobertura perto de 80%
    E o mesmo nível vale para a faixa do dia, para a de cada distância de 1 a 7 dias e para a conferência
    E a nota do painel explica essa margem

  Cenário: Ver onde o modelo erra mais
    Quando abro Modelos
    Então vejo o erro e o viés por dia da semana, por tipo de dia (feriado, véspera) e por tamanho do movimento

  Cenário: Saber qual versão do modelo fez cada previsão
    Quando o modelo registra uma previsão
    Então fica guardada a versão do modelo, junto com cada previsão feita, sem apagar as anteriores

  Cenário: Prever um pouco acima do que aconteceu não é erro
    Dado que o modelo previu 125 e aconteceram 100
    Quando abro Acertos e erros
    Então o dia conta como acerto, porque a margem vai de 10% abaixo até 25% acima do que aconteceu
    E um dia previsto 11% abaixo do que aconteceu conta como erro
    E cada erro diz se o modelo ficou abaixo ou acima do que houve

  Cenário: Ver os acertos e erros com um município filtrado
    Dado que filtrei um município com previsão própria
    Quando abro Acertos e erros
    Então vejo previsto, aconteceu e resultado daquele município, não os do estado
    E a regra de acerto avisa que numa cidade pequena errar por 1 ocorrência, para cima ou para baixo, ainda conta como acerto

  Cenário: Município sem previsão própria é conferido junto com os demais
    Dado que filtrei um município sem previsão própria
    Quando abro Acertos e erros
    Então vejo a conferência dos demais municípios somados, com esse aviso

  Cenário: Saber em quais cidades o modelo acerta
    Dado que cada cidade foi conferida em dias que o modelo não viu
    Quando abro Modelos
    Então vejo, por cidade, quantas ocorrências por dia, o erro, o viés, o erro da conta simples e o ganho
    E as cidades em que o modelo não ganha da conta simples ficam marcadas
    E ao clicar numa cidade ela vira o filtro e abro Acertos e erros

  Cenário: Guardar a previsão de cada cidade
    Quando o modelo registra uma previsão
    Então fica guardado o total previsto de cada cidade para cada dia futuro
    E depois que o dia passa a conferência da cidade usa a previsão guardada antes do dia

  Cenário: Entender por que um dia que já passou deu aquele resultado
    Dado que a previsão de um dia passado foi conferida com o que aconteceu
    Quando clico no dia em Acertos e erros
    Então vejo o que o modelo levou em conta para prever aquele número
    E vejo o tempo que se previa e o que de fato fez, e quanto o tempo explica da diferença
    E vejo quais tipos de ocorrência e quais cidades ficaram acima ou abaixo do normal naquele dia
    E o texto avisa que explica o que mudou nos números, não prova a causa

  Cenário: Numa cidade pequena o acerto é cair dentro da faixa esperada
    Dado uma cidade com cerca de 17 ocorrências por dia e a previsão guardada de um dia
    Quando o painel confere o dia com o que aconteceu
    Então a linha mostra a faixa esperada de 80% ao lado do previsto, calculada pela contagem de Poisson
    E o dia conta como acerto se o real caiu dentro da faixa, e como fora da faixa, acima ou abaixo, se não caiu
    E a tabela das cidades mostra em quantos dias o real caiu dentro da faixa
    E um pico como 29 ocorrências num dia de 17 esperadas aparece como fora da faixa

  Cenário: O modelo por hora conhece as emendas, as datas comemorativas e a distância até o feriado
    Dado o calendário de um ano com feriados, emendas e datas como o Dia das Mães
    Quando o modelo por hora monta as variáveis de cada dia
    Então a segunda antes de um feriado de terça é marcada como emenda
    E o Dia das Mães é marcado como data comemorativa
    E cada dia sabe quantos dias faltam para o próximo feriado e quantos passaram do último, até 7
    E o quadro "Por que esse número?" mostra o efeito dessas variáveis

  Cenário: Um dia com a coleta parada não conta como erro do modelo
    Dado um dia fechado em que o estado ficou 5 horas seguidas sem nenhuma ocorrência registrada
    Quando o modelo confere os dias que já passaram
    Então esse dia aparece como "Dados incompletos", sem acerto nem erro
    E não entra no placar de acertos nem no aviso de saúde do modelo
    E ao clicar nele o texto diz que a coleta ficou parada e que não dá para julgar o modelo
    E uma noite calma, com menos de 5 horas seguidas sem registro, continua valendo

  Cenário: Relatório do dia com os casos de cada tipo
    Dado um dia que já passou e que o modelo sabe explicar
    Quando clico nele em "Acertos e erros"
    Então vejo uma tabela com todos os tipos de ocorrência: quantos houve, o normal para aquele dia da semana e a diferença
    E uma linha de total com a soma de todos os tipos
    E os tipos aparecem do mais frequente para o menos frequente

  Cenário: A explicação do dia passado não vira previsão
    Dado o tempo real de um dia que já passou
    Quando o modelo explica aquele dia
    Então a previsão do dia continua feita só com o tempo que se previa na véspera
    E o tempo real só entra na conta de quanto o tempo explicou

  Cenário: Testar com o tempo se as bases escolhidas continuam valendo
    Quando abro Ambulâncias
    Então o texto compara as bases escolhidas com o passado e as melhores para os últimos 60 dias

  Cenário: Incêndio leva em conta os dias seguidos sem chuva
    Dado a previsão por tipo de ocorrência
    Quando o modelo prevê o tipo Incêndio
    Então ele usa também quantos dias seguidos fez sem chuva, contando só até a véspera
    E os outros tipos continuam sem essa variável
    E a variável não enxerga o futuro (há teste de vazamento)

  Cenário: Prever cada tipo de ocorrência
    Quando abro a previsão do Paraná
    Então vejo uma tabela com a previsão dos próximos dias para cada tipo de ocorrência

  Cenário: Acompanhar hoje se a previsão está acertando
    Dado que hoje já aconteceram ocorrências em uma cidade
    Quando abro a previsão dessa cidade no dia de hoje
    Então vejo quantas ocorrências já aconteceram, quantas o modelo esperava até agora e no dia todo
    E vejo se o dia está no ritmo previsto, acima ou abaixo
    E o gráfico por hora mostra o que já aconteceu ao lado do previsto

  Cenário: Variação normal não vira alarme
    Dado que Cascavel tem 16,3 previstos e já aconteceram 18 ocorrências
    Quando abro a previsão do dia
    Então o card diz que está dentro do esperado e a menos de 10% do previsto, sem dizer que a previsão ficou curta

  Cenário: Passar um pouco do previsto pede atenção
    Dado que passou de 1,5 desvios do previsto, o desvio sendo a raiz do previsto
    Então o card diz que está um pouco fora do normal, em amarelo

  Cenário: Passar muito do previsto é dia atípico
    Dado que passou de 2,5 desvios do previsto
    Então o card diz que está bem fora do previsto, em laranja

  Cenário: O alerta não fecha sozinho
    Dado que apareceu um alerta da previsão
    Então ele continua na barra do topo, sem botão para dispensar
    E o aviso na página só fecha pelo ×, sem mudar de visão

  Cenário: Explicar uma cidade e uma hora com SHAP
    Quando escolho uma cidade e clico numa hora do gráfico
    Então o quadro mostra cada fator do modelo, com o valor dele, somando ou tirando daquela hora
    E sem hora escolhida ele soma o dia inteiro

  Cenário: Barra de alertas da previsão com o peso de cada um
    Dado dias previstos fora do normal
    Quando abro qualquer visão do painel
    Então uma barra no topo lista os alertas, do mais pesado ao mais leve, com cor por nível
    E clicar em um leva ao dia na previsão
    E posso dispensar um alerta sem perder os outros

  Cenário: Receber o alerta da previsão sem recarregar
    Dado o painel aberto em qualquer visão
    Quando o serviço de modelos calcula um dia fora do normal que ainda não foi avisado
    Então aparece um aviso na página, com som se os alertas estiverem ativos
    E o mesmo alerta não avisa duas vezes

  Cenário: Os arquivos do painel não ficam velhos no navegador
    Quando o painel é atualizado
    Então um recarregamento comum já traz a versão nova

  Cenário: Uma mudança no modelo não pode piorar a previsão sem ninguém perceber
    Dado uma série fictícia com padrão semanal e efeito da chuva, sempre a mesma
    Quando o modelo prevê 8 semanas, cada uma só com o passado
    Então o erro médio fica abaixo do teto combinado
    E o erro fica bem abaixo do da média do mesmo dia da semana
    E a mesma checagem reprova um modelo que prevê sempre a média geral

  Cenário: Conferir o que a previsão acertou
    Dado previsões registradas antes de cada dia
    Quando o dia termina
    Então o painel lista o previsto, o que aconteceu e se acertou dentro de 10%
    E um modelo que corrige o erro recente concorre com os outros

  Cenário: Escolher as bases de ambulância
    Quando escolho o raio e a quantidade de bases
    Então vejo no mapa e na lista onde colocá-las e quanto da demanda fica coberto
    E a distância é medida pelas estradas
    E o painel compara com as cidades que hoje têm unidade dos bombeiros
    E um texto explica quanto se ganha com uma base a mais

  Cenário: Modelos ainda não calculados
    Quando o serviço de modelos não rodou
    Então o painel explica como ligá-lo
