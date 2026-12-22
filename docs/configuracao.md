# Configuração, Discord e problemas comuns

[← Voltar ao README](../README.md)

## Avisos no Discord

Cada ocorrência é enviada uma única vez:

```text
🚗 Acidente de Transito - Colisão
📍 RUA DAS ARAUCÁRIAS, nº 100 — CURITIBA
🕐 19/12/2026 23:50 · DEMO1000
```

- Na primeira vez vão só as **10 mais recentes**, para não lotar o canal.
- Se o Discord ou o site falharem, o envio é tentado de novo depois.
- Após **5 falhas seguidas**, o canal recebe um aviso, e outro quando voltar.
- **Site fora do ar ou IP bloqueado:** depois de **3 falhas de conexão seguidas**, o monitor para de consultar a grade e só testa se a porta do site abre, com espera crescente (1, 2, 5, 10 e no máximo 15 minutos). Se a falha durar mais de 1 hora com a internet funcionando, o diagnóstico vira **provável bloqueio de IP** e a espera passa para 30 a 60 minutos (um bloqueio silencioso aparece como timeout, igual a uma queda do site). Resposta 403 ou 429 já é tratada como bloqueio, e falta de internet tem o próprio diagnóstico. O painel e o aviso do Discord dizem o diagnóstico e a próxima verificação; o botão de atualizar força uma tentativa. Para não ser bloqueado, prefira um intervalo de **60 s ou mais**: o mínimo de 10 s é um limite técnico, não um ritmo seguro para um serviço público.

## Ajustes

Edite `backend/.env` e rode `docker compose up -d` de novo.

| Variável | Padrão | Para que serve |
|---|---|---|
| `DISCORD_WEBHOOK_URL` | vazio | canal que recebe as mensagens |
| `INTERVALO_SEGUNDOS` | `90` | tempo entre consultas (mínimo 10) |
| `ENVIAR_AO_INICIAR` | `10` | quantas enviar na primeira execução |
| `MUNICIPIOS` | todos | enviar ao Discord só estas cidades, ex.: `Cascavel,Toledo` |

O filtro `MUNICIPIOS` vale para o Discord; o painel e o banco continuam com o estado inteiro.

### Brasão no cabeçalho

O projeto usa um emblema próprio. Se quiser ver outro brasão **apenas no seu computador**, salve a imagem como `backend/public/local/brasao.png` e rode `docker compose up -d --build`. Essa pasta fica fora do Git. Brasões oficiais são de uso restrito: não publique o painel com eles sem autorização.

## Problemas comuns

| O que acontece | O que fazer |
|---|---|
| O painel não abre | confirme que o Docker Desktop está aberto e rode `docker compose ps` |
| "Sem conexão com o monitor" | veja o motivo em `docker compose logs monitor` |
| Uma etapa aparece vermelha | o aviso no topo do painel diz o motivo |
| Não toca som | clique na página uma vez; o navegador só libera o som depois disso |
| Não aparece notificação | permita no navegador e confira o "Não incomodar" do Windows |
| Nada chega no Discord | confira a URL no `backend/.env` e rode `docker compose up -d` |
| Porta 8787 ou 5433 ocupada | troque o primeiro número da porta no `docker-compose.yml` |
