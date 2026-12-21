# language: pt
Funcionalidade: Não insistir no site dos Bombeiros quando ele não responde

  Cenário: Diferenciar site fora do ar, bloqueio e falta de internet
    Dado que uma consulta ao site falhou
    Quando o monitor diagnostica a falha
    Então "O site respondeu 403" ou "429" é classificado como bloqueio
    E conexão recusada, tempo esgotado ou erro 5xx com internet funcionando é "site fora do ar"
    E falha na conexão quando nem o endereço de controle responde é "sem internet"
    E qualquer outro erro (formato do site mudou) não ativa a espera

  Cenário: Esperar cada vez mais enquanto o site não volta
    Dado que o site falhou 3 vezes seguidas
    Então o monitor para de consultar a grade e só testa se a porta do site abre
    E a espera entre testes cresce (1, 2, 5, 10 e no máximo 15 minutos)
    E no bloqueio a espera começa em 30 minutos e chega a 60
    E quando a porta abre, o monitor volta ao ciclo normal

  Cenário: Mostrar o diagnóstico
    Dado que o monitor está em espera
    Então o painel e o aviso do Discord dizem o diagnóstico e quando será a próxima verificação
