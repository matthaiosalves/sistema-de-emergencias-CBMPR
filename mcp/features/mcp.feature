# language: pt
Funcionalidade: Servidor MCP só de leitura sobre o painel de ocorrências
  Como quem conversa com uma IA sobre o projeto
  Quero que ela consulte o banco por ferramentas fixas e seguras
  Para receber números reais, com a consulta usada, sem expor dados de vítimas

  Cenário: Listar as ferramentas disponíveis
    Quando um cliente MCP pede a lista de ferramentas
    Então vêm ocorrências por dia, comparação com o normal, previsão e acertos, dias incompletos e situação do banco

  Cenário: Ocorrências por dia e tipo
    Quando peço as ocorrências entre duas datas, com ou sem município
    Então recebo o total por dia e por tipo
    E a resposta traz a consulta usada
    E um período maior que 366 dias é recusado

  Cenário: Comparar um dia com o normal
    Quando peço um dia e, se quiser, um município
    Então recebo, por tipo, o que houve e o normal (média do mesmo dia da semana nas 8 semanas anteriores)

  Cenário: Previsão e acertos
    Quando peço os últimos dias conferidos
    Então recebo o previsto, o que aconteceu e se acertou, mais a saúde do modelo
    E os dias com coleta incompleta aparecem à parte, sem contar como erro

  Cenário: Situação do banco
    Quando peço a situação do banco
    Então recebo o total de ocorrências, o primeiro dia, a hora da ocorrência mais recente e a idade dela
    E registros com hora no futuro (erro da origem) não valem como "mais recente" e são contados à parte

  Cenário: Nunca expor dados de vítimas nem endereços
    Quando qualquer ferramenta consulta o banco
    Então a consulta nunca lê endereço, veículos nem dados das vítimas
    E a consulta nunca altera dados (a conexão é só de leitura)

  Cenário: Município escrito de qualquer jeito
    Quando peço "Foz do Iguaçu" com acento e em minúsculas
    Então a busca usa o nome normalizado como no painel (FOZ DO IGUACU)
