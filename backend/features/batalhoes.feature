# language: pt
Funcionalidade: Contatos dos Bombeiros
  Como quem acompanha as ocorrências
  Quero ver endereço e telefone de cada unidade
  Para saber com quem falar

  Cenário: Consultar os batalhões
    Quando abro a visão Batalhões
    Então vejo o 193 em destaque e cada unidade com endereço, telefone, mapa e fonte oficial
    E quando a página oficial não informa um dado, o painel diz isso em vez de completar

  Cenário: Procurar um batalhão
    Quando digito uma cidade na busca
    Então só as unidades daquela cidade aparecem
