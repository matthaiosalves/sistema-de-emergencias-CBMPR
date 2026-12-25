# A previsão e como ela é avaliada

[← Voltar ao README](../README.md)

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
  <img src="imagens/previsao.png" alt="Previsão com o alerta de dia atípico e o quadro Por que esse número" width="820">
</p>

<p align="center">
  <img src="imagens/previsao-horizontes.png" alt="Quanto confiar em cada dia à frente: erro, conta simples, ganho e faixa de 80% de 1 a 7 dias" width="820">
</p>

<p align="center">
  <img src="imagens/previsao-acertos.png" alt="Acertos e erros: clicando num dia que passou, o painel explica o que o modelo levou em conta, o que o tempo explica e o que saiu do normal" width="820">
</p>

<p align="center">
  <img src="imagens/previsao-cidades.png" alt="Em quais cidades o modelo acerta: erro, viés, conta simples e ganho de cada cidade" width="820">
</p>

<p align="center">
  <img src="imagens/previsao-cidade.png" alt="SHAP de uma cidade às 18h: quanto cada fator somou ou tirou" width="820">
</p>

<p align="center">
  <img src="imagens/previsao-tipos.png" alt="Previsão dos próximos dias por tipo de ocorrência e faixa de confiança" width="820">
</p>

### Faixa de confiança, tipos de ocorrência e saúde do modelo

- **Faixa nos botões dos dias:** para o estado, cada dia mostra o total em número inteiro e a faixa de 80% logo abaixo (por exemplo, *390* e *350–430*), em vez de uma precisão de décimos que o modelo não tem. As cidades, que não têm faixa própria, mostram só o número.
- **Faixa de confiança:** o total do dia no estado vem com um intervalo de 80% ("entre 270 e 335"). Cada distância (1 a 7 dias à frente) tem a sua faixa, tirada dos erros dos últimos 180 dias naquela distância (código em `modelos/horizontes.py`). Antes a faixa de 2 dias era aberta pela raiz da distância, e cobria 93% a 99% dos dias nas distâncias longas, larga demais; agora cobre cerca de 80% em todas.
- **Quanto confiar em cada dia à frente** (Previsão › Modelos): a tabela mostra, para 1 a 7 dias, o erro médio por dia, o erro da conta simples (média do mesmo dia da semana), quanto o modelo ganha dela e a faixa de 80%. Cada distância é conferida com o tempo que se previa então (API de execuções anteriores do Open-Meteo, `previous_dayN`), nunca com o que de fato fez, e com o total conhecido só até a origem. Com números reais, o ganho vai de uns 30% em 1 dia a uns 11% em 7 dias: a previsão do tempo perde precisão e o dia distante vale quase como a média do dia da semana. Para 6 e 7 dias o modelo costumava ficar abaixo do real e leva uma correção pelo erro recente (sai como fator "Correção da distância" na explicação do dia). Um teste de unidade confere que mexer nos totais depois da origem não muda a previsão de antes.
- **Por tipo de ocorrência:** atendimento médico, acidente de trânsito, incêndio etc. são previstos separadamente, com o mesmo modelo diário com clima, numa tabela de 7 dias.
- **Por que um dia que já passou deu aquele resultado** (Previsão › Acertos e erros, no estado): clicar num dia abre três leituras. (1) O que o modelo levou em conta para prever aquele número (os fatores de maior peso, recalculados com o que se sabia na véspera; se a previsão guardada na época for diferente, o texto avisa). (2) O tempo: chuva, temperatura e rajadas previstas na véspera contra as reais, e uma segunda conta, "e se o tempo previsto fosse o real?", que mostra quanto da diferença o tempo explica e quanto sobra para algo que o modelo não vê. O tempo real só entra nessa segunda conta; a previsão do dia continua feita com o tempo da véspera (há teste para isso). (3) O que ficou acima ou abaixo do normal naquele dia, por tipo de ocorrência e por cidade, contra a média do mesmo dia da semana nas 8 semanas anteriores, direto do banco. É explicação do que mudou nos números, não prova da causa. Vale para os últimos 30 dias.
- **Calendário mais rico no modelo por hora (25/12/2026): adotado.** O modelo por hora das cidades só sabia "feriado" e "véspera". Agora também sabe se o dia é **emenda** de feriado, **data comemorativa** (Dia das Mães, Pais, Namorados, São João, Halloween, Black Friday, 19/12) e **quantos dias faltam para o próximo feriado e passaram do último** (até 7), as mesmas datas que o modelo do total do dia já usava. São variáveis só de calendário: não dependem do que aconteceu (há teste para isso). Medido em 10 blocos de 28 dias (dez/2025 a set/2026, sem os últimos 90 dias): erro por dia somado das regiões 0,4% menor (2,0 erros-padrão), puxado por Curitiba (−4,3%, 3,6) enquanto as outras regiões ficaram em +0,1% (0,5). Em anos antigos, fora da escolha (set/2024 a jun/2025): 0,5% (2,6) e Curitiba −5,5% (4,3). No período congelado, aberto uma vez (26/09 a 24/12/2026): **1,4% menos (4,0 erros-padrão)**, e agora também fora de Curitiba (1,5%, 4,1), já que esse trecho tem Finados, 15/11, 19/12 e o Natal. Cascavel não mudou (+0,6%, 0,5 erro-padrão): o ganho é de calendário, não de acaso nas cidades pequenas. O ganho é pequeno e a medida foi feita sem o ajuste ao total do estado.
- **Dia com a coleta parada não conta como erro (25/12/2026):** em 24/12 o painel mostrou Cascavel com 8 ocorrências contra 17,7 previstas, "Errou". Era o monitor desligado (Docker fechado por ~26 h): o dia chegou incompleto, o estado tinha 192 ocorrências em vez de ~350. Depois que o monitor recuperou os registros, o dia fechou em 17 em Cascavel, e o modelo tinha acertado. Para não repetir o falso erro, `modelos/lacunas.py` marca como **incompleto** o dia fechado com **5 horas seguidas sem nenhuma ocorrência no estado inteiro** (em 6 anos de histórico nenhum dia chegou a isso; 4 horas aconteceu uma vez). Esse dia aparece como "⚠ Dados incompletos", fica fora do placar e do aviso de saúde, e o clique explica o motivo. Se o monitor recuperar as ocorrências, o dia volta a ser conferido no ciclo seguinte. Limite: só pega buracos longos; uma lacuna curta (menos de 5 h) ainda pode derrubar um pouco o total do dia, e dias incompletos ainda entram no treino e nas médias do teste (não mexi no modelo).
- **Acertos e erros por cidade:** com um município escolhido, *Acertos e erros* mostra a conferência dele (ou dos "demais municípios somados", quando ele não está entre as 50 com previsão própria), não a do estado. O acerto da cidade **não é a margem do estado, e sim cair dentro da faixa esperada** (25/12/2026): com ~17 ocorrências por dia o acaso já varia ±4, e medir por um ponto (de 10% abaixo a 25% acima) reprovaria até um modelo perfeito em metade dos dias (Cascavel: 13 de 30 pela margem, 24 de 30 pela faixa). A faixa é a de 80% da contagem de Poisson em torno do previsto (para 17,7: de 12 a 23) e aparece ao lado do previsto na lista; o dia fora dela diz se ficou acima ou abaixo do esperado, e um pico como as 29 ocorrências de 23/12 em Cascavel (esperado de 12 a 22) aparece como fora da faixa de verdade. Medido nas 51 regiões em 1.530 dias, o real caiu dentro da faixa em 85% dos casos (alvo 80%; a faixa de uma contagem pequena é discreta e sai um pouco larga). Não estimei dispersão por cidade: com ela a faixa subia a 89%, larga demais, e ainda seria um parâmetro ajustado nos mesmos dados. A cada ciclo o total previsto de cada cidade fica guardado (`modelos.previsoes_cidade`); depois que o dia passa, vale a previsão guardada antes dele, e para os dias anteriores à guarda vale a simulada.
- **Em quais cidades o modelo acerta** (Previsão › Modelos): ocorrências por dia, erro, viés, erro da conta simples (média do mesmo dia da semana nas últimas 8 semanas) e ganho de cada cidade, em 60 dias que o modelo não viu; as que não ganham da conta simples ficam em destaque (cor de alerta), e clicar numa cidade abre a conferência dela. É o modelo por hora somado por dia, antes do ajuste ao total do dia do estado.
- **Graves e óbitos esperados** (só no estado inteiro): o total previsto de cada dia multiplicado pela proporção recente (último ano) de graves e de óbitos naquele dia da semana, puxada para a média geral quando há pouco dado. Sai a expectativa, uma faixa de 80% que já conta que os dias ruins vêm em sequência (binomial negativa, mais larga que Poisson) e, quando o esperado é pequeno, a chance de haver ao menos um. É conferido contra o último ano e contra a média simples dos 28 dias anteriores (com 90 dias o resultado oscilava de 72% a 89% de acerto da faixa, ao sabor do acaso, por isso a janela é de um ano); o painel mostra o resultado, e ele é honesto: a conta ganha pouco da média recente (cerca de 5% nos graves e 2% nos óbitos), então vale como expectativa, nunca como contagem exata. A faixa de 80% acerta uns 84 a 87% dos dias, um pouco larga porque as contagens são inteiras. Na **Análise**, graves e óbitos aparecem à parte, por mês e por dia da semana (código em `modelos/gravidade.py`).
- **Hoje até agora:** no dia de hoje, o painel mostra quantas ocorrências já aconteceram (no estado ou na cidade escolhida), quantas o modelo esperava até aquela hora e no dia todo, e se o dia está dentro do esperado ou fora dele, com a projeção de como o dia deve fechar. Como o acaso numa contagem varia com a raiz do esperado, só conta como fora do normal quem foge mais de 1,5 desvio (amarelo) ou 2,5 desvios (laranja); a menos de 10% do total previsto é acerto pelo critério do projeto. O gráfico por hora traz uma linha com o que já aconteceu ao lado das barras previstas. Atualiza a cada minuto. A conta é do dia de hoje (desde 00:00), diferente da lista das últimas 24 horas.
- **Saúde do modelo:** em *Acertos e erros*, um aviso aparece quando o erro das últimas 2 semanas passa de 1,25 vez o do teste (atenção) ou 1,5 vez (alerta), ou quando menos de 30% dos dias foram acertos. É o sinal de que o padrão das ocorrências, ou o site, mudou.

### Quanto ela acerta

Acerto é ficar **de 10% abaixo até 25% acima** do que aconteceu, no total do dia do estado. A margem é assimétrica de propósito: prever abaixo é o erro que custa (falta gente), e prever um pouco acima só deixa sobra. O limite de cima foi medido em 60 dias conferidos (24/12/2026): com ±10% o modelo acertava 73% dos dias, com −10%/+15% 77% e com −10%/+25% 80%; de +25% em diante não ganha mais nada, porque o resto do erro é todo para baixo (nesses dias o modelo previu abaixo do real em 68% e acima em 32%, mediana −3,8%). Cada erro na lista diz se ficou abaixo ou acima. A tabela a seguir foi medida antes, com a regra de ±10%, em 60 dias simulados (cada dia previsto só com o que se sabia antes):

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
- **Por cidade e hora** os modelos erram quase o mesmo (cerca de 0,4 ocorrência): são números pequenos, leia como tendência. Por dia, em 20/12/2026, o modelo ganha da média das 8 semanas em 36 das 51 regiões, mas por pouco (em geral de 0 a 8%) e quase sempre ficando um pouco abaixo do real (viés negativo): vale como tendência por cidade, não como contagem.

O clima vem do [Open-Meteo](https://open-meteo.com/): só saem as coordenadas das principais cidades e as datas. `CLIMA=0` desliga, e sem internet a previsão continua só com o histórico.

## O método: CRISP-DM

O projeto seguiu, de forma iterativa, as seis fases do CRISP-DM (o ciclo padrão de projetos de mineração de dados). Cada volta (uma nova variável, um novo modelo, uma nova tela) voltou à fase de avaliação antes de seguir para a implantação.

| Fase | O que foi feito aqui |
|---|---|
| 1. Entendimento do negócio | Perguntas: quantas ocorrências esperar nos próximos dias e onde faltaria cobertura de ambulância. Limites: projeto pessoal e não oficial, nada de dados de vítimas ([Privacidade](../README.md#privacidade-e-uso-responsável)). As metas estão abaixo. |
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
| Modelo em produção | Erro dos últimos 14 dias abaixo de 1,25 vez o do teste e pelo menos 30% de dias dentro da margem de acerto (10% abaixo a 25% acima). | Aviso de saúde em *Acertos e erros* |
| Graves e óbitos | Valem como expectativa, nunca como contagem: o painel mostra o ganho (pequeno) sobre a média recente e se a faixa acerta cerca de 80%. | *Previsão › Graves e óbitos esperados* |
| Cobertura | É um estudo, não uma recomendação: compara as bases de hoje com as melhores possíveis e testa se a escolha do passado vale para o período recente. | *Ambulâncias* |

### Quando mexer no modelo

- **Retreinar:** já acontece a cada 6 horas, do zero, com os dados novos.
- **Rever o modelo:** quando o aviso de saúde passa de "atenção" para "alerta", ou quando um ganho some do quadro por distância.
- **Aceitar uma mudança:** só depois do protocolo em [Avaliar o modelo](#avaliar-o-modelo-o-que-um-cientista-de-dados-perguntaria): o período final fica congelado, cada versão é medida uma única vez nele e todo experimento entra em `modelos/experimentos.csv`, mesmo os que não deram em nada.


### Avaliar o modelo (o que um cientista de dados perguntaria)

O notebook [analise/02-previsao.ipynb](../analise/02-previsao.ipynb) responde "o modelo presta?" com um teste de um ano em dias que ele não viu. Já vem executado, com os números reais. O que ele mostra:

- **Contra quem ganhar:** o modelo erra 25,9 ocorrências por dia contra 31,4 da melhor conta simples (a média do mesmo dia da semana nas últimas 8 semanas), 33,4 da média dos 7 últimos dias e 41,5 da "igual à semana passada": cerca de 18% menos.
- **Viés:** no ano inteiro é pequeno (−1% do movimento), mas mudava de sinal conforme o dia da semana (terças e quartas subestimadas, sábados superestimados).
- **Clima no modelo por hora das cidades (25/12/2026): sinal real, pequeno, não adotado.** O modelo por hora (que prevê cada cidade) não usa clima; ele só entra no total do estado. Testei dar a ele o clima médio do estado (chuva, temperatura máxima e rajada), em 10 blocos de 28 dias, cada um previsto só com o passado, com os últimos 90 dias fechados. O erro por dia somado das regiões caiu **1,9%** com a previsão de 1 dia antes (3,2 erros-padrão) e **1,8%** com a de 3 dias (3,0), mas **não caiu com a de 7 dias** (+0,6%, −0,9 erro-padrão). Em anos antigos, que não entraram na escolha (set/2024 a jun/2025, com o tempo observado nos dois lados), o ganho foi de 1,8% (3,2): o efeito é real. Não entrou porque o painel mostra 7 dias e o ganho só vale nos 3 primeiros: usá-lo exigiria um modelo por distância. O **clima da própria cidade** (cinco cidades com coordenada: Curitiba, Londrina, Maringá, Cascavel e Ponta Grossa) não passou do clima médio do estado: contra ele, Cascavel +1,2% (1,0 erro-padrão), Curitiba −1,3%, as cinco juntas −0,3%. Cascavel contra nenhum clima deu +4,2% (2,1), mas some contra o clima do estado. Foram umas 19 comparações, então um 2,1 isolado pode ser sorte. O período congelado não foi aberto. O teste usou a previsão de 1 dia como melhor caso; o modelo de produção prevê até 7 dias.
- **Investigação do viés para baixo (24/12/2026).** Em 730 dias semana a semana o viés é pequeno (−3,3 por dia; mediana −0,8%). O que pesa é o fim do período: −5 no 3º trimestre e −11 por dia nos últimos 90 dias, período em que nov e dez/2026 ficaram 7 a 10% acima dos mesmos meses de 2025. A explicação "o modelo demora a acompanhar o novo patamar" **não se confirmou**: olhando os 730 dias, o volume dos últimos 28 dias acima do mesmo período do ano anterior (5%, 7% ou 10%) não antecipa erro para baixo (correlação −0,03; com 7% o erro médio foi +0,1 por dia, contra +3,1 nos dias normais), e hoje essa comparação de 28 dias está em só +2,6%. Por isso não há aviso de "mudança de patamar": ele diria algo que os dados não sustentam. A causa dessas semanas segue em aberto. Não é um erro fixo que dê para somar: o erro de um dia quase não prevê o do dia seguinte (autocorrelação 0,04). Testadas, só na parte de seleção, sem abrir o período congelado: corrigir pelos erros reais já conhecidos (24 combinações, melhor −0,000 ± 0,038 por dia) e corrigir por dia da semana (6 combinações, nenhuma melhorou). Ambas são ruído, **nada entrou no modelo** e a versão continua a mesma. O que se fez foi tornar a medida mais justa (margem de −10% a +25%) e mostrar o lado do erro. As tentativas estão em `experimentos.csv` (31 até aqui).
- **O que foi testado para consertar:** correção do erro recente (vale a pena; janelas de 14 a 112 dias dão o mesmo), tirar o dia da semana (não ajuda) e dar mais peso ao passado recente (melhora os dois anos testados, cerca de 3%). Só a última entrou, como versão `diario-ridge-v2`. Depois do erro de 21/12 (previsto 352, aconteceram 411) foram testados, num ano de dias que o modelo não viu, uma correção mais rápida (viés de 7, 14 ou misturado de 56 e 14 dias) e uma variável de férias escolares (20/12 a 31/01 e 10 a 25/07, calendário aproximado): o erro por dia foi de 26,0 para entre 25,6 e 26,6, dentro do ruído, e nenhum entrou. Os 82 dias de alta forte do ano (real 10% acima da média recente) continuam sendo subestimados em cerca de 37 ocorrências por qualquer variante: o modelo não antecipa uma alta de poucos dias. Em seguida veio o que funcionou: **a média do Ridge com um modelo de árvores (gradient boosting com perda de Poisson)**, a versão `diario-ridge-arvores-v3`. No mesmo ano de teste o erro por dia caiu de 25,98 para 23,97 (−7,7%), nos dois semestres (25,4→23,7 e 26,6→24,2) e também nos dias de alta forte (37,6→35,5). Poisson sozinho ganhou só 1,6%; árvores sozinhas, 7,1%; a média dos dois, 7,7%; juntar um terceiro (Poisson) piorou um pouco (24,3). Na explicação de cada dia, o que a média com as árvores soma ou tira aparece como o fator "Segundo modelo (árvores)", para a conta continuar fechando.

- **Rodada de 30+ testes para o melhor possível (v4).** Todos no mesmo protocolo: 730 dias que o modelo não viu, semana a semana, só com o passado e com o clima que se previa na véspera, olhando os dois anos separados para não escolher por sorte. Ponto de partida (v3): 23,43 por dia (Ridge sozinho: 25,64). O que **entrou**: temperatura mínima e amplitude térmica (a maior fatia do ganho, −0,5 por dia nos dois anos), calendário (dia do mês, mês, semana do ano, dias para o Natal, fim de ano), correção do erro por média exponencial (alfa 0,05, o que um filtro de Kalman de nível faz em regime; melhor que média simples de 28 dias e que janelas de 14 ou 56) e árvores mais rasas (profundidade 2). Resultado: **22,71 por dia (−3,1%)**, 22,10 no primeiro ano e 23,31 no segundo. O que **não entrou**: clima de cada uma das 5 cidades separado (piorou, 23,86), clima ponderado por população (sem ganho), chuva dos últimos 3 dias e chuva forte, calor e frio como marcadores, tendência, defasagens dos últimos dias, floresta aleatória e Extra Trees como terceiro modelo, perda quadrática, meia-vida do peso do passado de 180, 730 ou 1460 dias (365 segue bem). Juntar tudo e um terceiro modelo de árvores dava 22,58, diferença menor que o ruído, e não compensa a complexidade. Chegamos a um patamar: daqui para a frente, o que falta ao modelo é informação nova (eventos), não técnica.

- **Auditoria de vazamento de dados (feita a pedido, depois do v4).** O que está limpo: as variáveis de cada dia usam só o que se sabia 2 dias antes (médias e defasagens), o treino de cada semana termina antes dela, a normalização e os pesos vêm só do treino, e o clima dos dias testados é a **previsão da véspera** (e não o tempo que de fato fez); feriados e datas comemorativas são calendário, sabido de antemão. O que **não** estava limpo: (1) a conferência de graves e óbitos usava o total **real** do dia, uma informação que o método não teria; agora usa o total **previsto** pelo modelo (a previsão simulada de cada dia passado); os números mudaram pouco (graves: erro 2,74 contra 2,88 da média recente, antes 2,72; faixa de 80% acerta 84% dos dias), então o vazamento era pequeno, mas o certo é não ter; (2) escolhi variáveis e ajustes olhando os mesmos 730 dias que depois uso para dizer o erro, o que infla um pouco o ganho (seleção no teste); (3) o teste de um ano olha previsões de 2 dias de antecedência, então os dias de 3 a 7 à frente erram mais do que o número mostrado. Para medir o quanto de (2) pesa, rodei o modelo em três anos antigos que não participaram da escolha (2022, 2023 e 2024, com o clima observado nos dois lados, o que é igual para os dois): as árvores (v3) ganharam de 8 a 10% do Ridge sozinho nos três (isso é sólido), mas o v4 sobre o v3 foi de +1,0%, −0,4% e −3,1%, **cerca de 1% em média**, bem menos que os 3,1% medidos na escolha. Conclusão honesta: o ganho de verdade do v4 é pequeno, perto de 1%, e o número que vale para o futuro é o das previsões que o sistema guarda antes de cada dia acontecer (aba *Acertos e erros*), que não têm como vazar.

- **Travas contra vazamento e autoengano (criadas depois da auditoria).** (1) `test_modelos.SemVazamento`: muda o que "aconteceu" depois de um dia de corte (totais e clima observado) e exige que as previsões feitas até ali não se mexam; foi conferido plantando um vazamento de propósito (o total do dia seguinte como variável), que o teste pegou. O mesmo vale para a proporção de graves e óbitos. (2) `modelos/experimentos.py`: testa uma variante em 730 dias, **deixa os 90 mais recentes fechados** (só `--final` os abre, uma vez por versão do modelo), mostra a diferença com **erro-padrão** (menos de 2 é ruído) e registra cada tentativa em `modelos/experimentos.csv`, para saber quantas já foram feitas. (3) A skill do projeto `.claude/skills/novo-experimento-de-modelo` guarda o protocolo, para a próxima sessão não precisar reaprendê-lo.
- **Faixa de 80%:** conferida só com os erros dos dias anteriores, ela cobre 76% dos dias, levemente otimista; com 180 dias de histórico de erro chegaria a 80%.
- **Onde erra mais:** nos dias mais movimentados (viés de −31 por dia: o modelo puxa para o normal), nos feriados e no dia seguinte.
- **Limitações:** o que o site publica para a imprensa pode não ser tudo, o clima de teste antigo é o observado, um ano tem poucos feriados e nada aqui prova causa.

A mesma avaliação aparece no painel, em **Previsão › Modelos**: tabela contra as referências simples, a calibração da faixa e o erro por dia da semana, tipo de dia e tamanho do movimento. O serviço de modelos a recalcula a cada ciclo (um ano de backtest, cerca de 5 segundos).

**Versão de cada previsão.** Cada previsão guardada leva a versão do modelo (`modelos.previsoes.versao`), e a tabela `modelos.previsoes_historico` guarda todas, sem apagar as anteriores, para comparar versões e ver como o erro cresce com a antecedência.
