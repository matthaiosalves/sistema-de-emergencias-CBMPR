# language: pt
Funcionalidade: Checagens de qualidade dos dados com a Soda
  Como quem estuda qualidade de dados
  Quero as mesmas regras do dbt escritas em SodaCL, rodando sobre o mesmo banco
  Para comparar as duas ferramentas

  Cenário: Rodar as checagens com o banco do projeto
    Dado o endereço do banco em DATABASE_URL
    Quando rodo "python soda/rodar.py"
    Então a Soda lê a conexão das variáveis de ambiente, sem gravar a senha em arquivo nem mostrá-la
    E o resultado diz o que passou, o que avisou e o que falhou

  Cenário: Cobrir o que o dbt cobre e o que só a Soda faz
    Quando leio o checks.yml
    Então ele checa registro único e preenchido, hora, dia da semana, gravidade e tipo válidos, vítimas não negativas
    E checa a hora no futuro, o volume diário baixo e o frescor, como avisos
    E checa o esquema da tabela (colunas obrigatórias), o que o dbt não faz sozinho

  Cenário: Não mexer no banco
    Quando as checagens rodam
    Então todas só leem (select), e o usuário usado pode ser o mesmo do projeto
