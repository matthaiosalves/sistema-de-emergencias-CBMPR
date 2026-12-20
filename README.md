# 🚒 Monitoramento de Ocorrências - Discord

![Emblema](backend/public/emblema.svg)

Consulta a [grade de imprensa dos Bombeiros](http://www.bombeiroscascavel.com.br/sysbmnew/grid_imprensa/) (ocorrências do Paraná) e publica as novas em um canal do Discord. Roda sozinho (sem extensão nem Tampermonkey) e tem um painel web em tempo real.

## Como usar

1. Crie um webhook no Discord: *Editar canal → Integrações → Webhooks → Novo webhook → Copiar URL*.
2. Copie `backend/.env.example` para `backend/.env` e cole a URL em `DISCORD_WEBHOOK_URL`.
3. Inicie com Docker, na raiz do projeto:

   ```sh
   docker compose up -d --build
   docker compose logs -f     # acompanhar
   docker compose down        # parar
   ```

   O container reinicia sozinho em caso de queda ou quando o Docker é reiniciado.

Sem Docker (Node.js 20.12 ou mais novo, não há dependências para instalar):

```sh
cd backend
npm start
```

Sem a URL do webhook, o programa roda em **modo simulação** e só mostra as mensagens no terminal.

## Painel em tempo real

Com o monitor ligado, abra **http://localhost:8787**.

- **Topo:** situação da conexão, contagem para a próxima consulta, etapas do ETL (extrair, transformar, carregar) e indicadores.
- **Lista:** ocorrências mais recentes, com busca e filtros por município e tipo. Clique em uma linha (ou use Enter) para ver os detalhes e abrir o endereço no mapa.
- **Gráficos e histórico:** por hora, por tipo e por município, e o resultado de cada consulta.

No computador tudo cabe em uma tela, com a lista ao lado dos gráficos. No celular e no tablet, essas áreas viram abas.

Quando surge uma ocorrência nova, um **modal com os detalhes** abre sozinho; se chegarem várias, navegue entre elas. Para receber só um aviso no canto, desmarque *Abrir detalhes no alerta*. Atualizações são enviadas do monitor para a página por SSE, e o site dos Bombeiros é consultado a cada 90 segundos.

O painel usa as cores dos bombeiros e um emblema próprio; **não é um sistema oficial**.

Clique em **Ativar alertas** para receber som e notificação do sistema a cada ocorrência nova. Os alertas só funcionam com a aba aberta. O painel aceita acesso apenas deste computador.

## Banco de dados

Com o Docker, toda ocorrência coletada é gravada em um **PostgreSQL** local, sem nenhum serviço externo. Das vítimas são guardadas apenas a quantidade e a maior gravidade.

| Dado de acesso | Valor |
|---|---|
| Endereço | `localhost:5433` |
| Banco e usuário | `chamados` |
| Senha | `chamados` (troque com `POSTGRES_PASSWORD` antes da primeira subida) |

Tabela `ocorrencias`: `registro`, `data_hora`, `municipio`, `endereco`, `natureza`, `obm`, `veiculos`, `vitimas_total`, `gravidade`, `coletada_em`, `atualizada_em`.

Terminal SQL:

```sh
docker compose exec banco psql -U chamados
```

```sql
SELECT municipio, count(*) FROM ocorrencias GROUP BY 1 ORDER BY 2 DESC LIMIT 10;
```

### Carregar o histórico

O site permite consultar dias antigos. A carga busca um dia por vez, com 5 segundos de pausa, e pula o que já foi carregado:

```sh
docker compose run --rm monitor node historico.js --de 2025-01-01 --ate 2025-01-31
```

Carregue aos poucos: o site é um serviço público pequeno.

**Cuidado:** `docker compose down` mantém os dados, mas `docker compose down -v` **apaga o banco**.

## Configuração (`backend/.env`)

| Variável              | Padrão  | Para que serve                                                   |
| --------------------- | ------- | ---------------------------------------------------------------- |
| `DISCORD_WEBHOOK_URL` | vazio   | Canal que recebe as mensagens                                    |
| `INTERVALO_SEGUNDOS`  | `90`    | Tempo entre consultas (mínimo 30)                                |
| `ENVIAR_AO_INICIAR`   | `10`    | Quantas ocorrências recentes enviar na primeira execução         |
| `MUNICIPIOS`          | todos   | Lista separada por vírgula, por exemplo `Cascavel,Toledo`        |

Depois de alterar o `.env`, rode `docker compose up -d` de novo.

## O que é enviado

Cada ocorrência vai uma única vez para o Discord, em um bloco com ícone do tipo, natureza, endereço, município, data/hora e registro. Os registros já enviados ficam guardados (volume `estado` no Docker, `backend/estado.json` fora dele). Se o Discord ou o site estiverem fora do ar, o envio é tentado de novo na consulta seguinte.

Depois de 5 consultas seguidas com falha, o monitor avisa no canal, e avisa de novo quando voltar a funcionar.

## Testes

```sh
cd backend
npm test           # unidade (BANCO_TESTE_URL=postgres://chamados:chamados@localhost:5433/chamados inclui o teste do banco)
npm install        # só na primeira vez, para os testes de tela
npm run test:tela  # Playwright, usa o Chrome instalado
```

Os cenários em Gherkin estão em `backend/features/`.

## Licença

MIT.
