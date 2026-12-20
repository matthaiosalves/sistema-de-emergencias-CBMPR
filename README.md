# 🚒 Monitoramento de Ocorrências - Discord

Consulta a [grade de imprensa dos Bombeiros](http://www.bombeiroscascavel.com.br/sysbmnew/grid_imprensa/) (ocorrências do Paraná) e publica as novas em um canal do Discord. Roda sozinho: não precisa de navegador, extensão nem Tampermonkey.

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

Com o monitor ligado, abra **http://localhost:8787**. A página mostra as etapas do ETL (extrair, transformar, carregar), indicadores, gráficos, a lista de ocorrências com filtros e o histórico de consultas.

Clique em **Ativar alertas** para receber som e notificação do sistema a cada ocorrência nova. Os alertas só funcionam com a aba aberta. O painel aceita acesso apenas deste computador.

## Configuração (`backend/.env`)

| Variável              | Padrão  | Para que serve                                                   |
| --------------------- | ------- | ---------------------------------------------------------------- |
| `DISCORD_WEBHOOK_URL` | vazio   | Canal que recebe as mensagens                                    |
| `INTERVALO_SEGUNDOS`  | `90`    | Tempo entre consultas (mínimo 30)                                |
| `ENVIAR_AO_INICIAR`   | `10`    | Quantas ocorrências recentes enviar na primeira execução         |
| `MUNICIPIOS`          | todos   | Lista separada por vírgula, por exemplo `Cascavel,Toledo`        |

Depois de alterar o `.env`, rode `docker compose up -d` de novo.

## O que é enviado

Cada ocorrência vai uma única vez, com registro, município, endereço, natureza e data/hora. Os registros já enviados ficam guardados (volume `estado` no Docker, `backend/estado.json` fora dele). Se o Discord ou o site estiverem fora do ar, o envio é tentado de novo na consulta seguinte.

Depois de 5 consultas seguidas com falha, o monitor avisa no canal, e avisa de novo quando voltar a funcionar.

## Testes

```sh
cd backend
npm test           # unidade
npm install        # só na primeira vez, para os testes de tela
npm run test:tela  # Playwright, usa o Chrome instalado
```

Os cenários em Gherkin estão em `backend/features/`.

## Licença

MIT.
