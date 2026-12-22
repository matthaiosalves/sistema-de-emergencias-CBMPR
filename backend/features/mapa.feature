# language: pt
Funcionalidade: Mapa das ocorrências
  Como quem acompanha o painel
  Quero ver onde as ocorrências acontecem
  Para entender a região e traçar uma rota

  Cenário: Ver o mapa por cidade
    Quando abro as Ocorrências e troco "Lista" por "Mapa"
    Então o menu continua em "Ocorrências", sem uma aba de Mapa à parte
    E vejo um círculo por cidade com ocorrências
    E ao clicar em um círculo a lista é filtrada por aquela cidade

  Cenário: Ver o local no modal com rota
    Quando abro os detalhes de uma ocorrência
    Então vejo um mini mapa do endereço
    E tenho botões para o Google Maps e para o Waze

  Cenário: Endereço não encontrado
    Quando o endereço não é localizado
    Então o mapa mostra o centro da cidade e avisa que o local é aproximado

  Cenário: Respeitar o serviço gratuito de localização
    Quando vários endereços são consultados
    Então há no máximo uma consulta por segundo
    E o mesmo endereço não é consultado duas vezes

  Cenário: Descobrir o bairro pelo mapa
    Quando o endereço de uma ocorrência é localizado no mapa
    Então o bairro que o mapa informa para aquele ponto fica guardado junto da ocorrência
    E só vale quando o endereço foi achado perto da cidade, nunca quando caiu no centro dela

  Cenário: Descobrir o bairro de todas as ocorrências aos poucos
    Quando chegam ocorrências novas
    Então os bairros são buscados um de cada vez, respeitando a espera do serviço, e a lista é atualizada em lotes
    E abrir os detalhes de uma ocorrência não espera a fila inteira

  Cenário: Mostrar, buscar e filtrar pelo bairro
    Dado que as ocorrências têm o bairro descoberto
    Então o bairro aparece junto do endereço, na lista e nos detalhes
    E a busca encontra pelo nome do bairro
    E posso filtrar a lista, o mapa e os gráficos por um bairro

