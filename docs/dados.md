# Banco de dados e análise

[← Voltar ao README](../README.md)

## Banco de dados e histórico

Toda ocorrência é guardada em um **PostgreSQL** que sobe junto com o Docker.

| Acesso | |
|---|---|
| Endereço | `localhost:5433` |
| Banco e usuário | `chamados` |
| Senha | `chamados` |

Para trocar a senha, defina `POSTGRES_PASSWORD` em um `.env` na raiz **antes da primeira subida**.

**Abrir o terminal SQL e fazer uma consulta:**

```sh
docker compose exec banco psql -U chamados
```

```sql
-- As 10 cidades com mais ocorrências
SELECT municipio, count(*) FROM ocorrencias GROUP BY 1 ORDER BY 2 DESC LIMIT 10;

-- Em que hora do dia acontece mais
SELECT extract(hour FROM data_hora) AS hora, count(*) FROM ocorrencias GROUP BY 1 ORDER BY 1;
```

<details>
<summary><b>Colunas da tabela <code>ocorrencias</code></b></summary>

| Coluna | Conteúdo |
|---|---|
| `registro` | número da ocorrência (não repete) |
| `data_hora` | quando foi recebida |
| `municipio`, `endereco` | onde foi |
| `natureza` | o que aconteceu |
| `obm` | unidade dos bombeiros |
| `veiculos` | veículos envolvidos |
| `vitimas_total`, `gravidade` | quantidade e maior gravidade |
| `coletada_em`, `atualizada_em` | quando o monitor gravou e atualizou |

</details>

### Dias sem coleta e cópia de segurança

- Ao ligar, e a cada 12 horas, o monitor busca de novo os dias que ficaram para trás (computador desligado), até 60 dias. A *Análise* avisa se ainda houver buraco.
- O serviço `backup` salva uma cópia do banco por dia na pasta `backups/` e guarda os últimos 7 dias. Para restaurar:

```sh
docker compose exec -T banco pg_restore -U chamados -d chamados --clean --if-exists < backups/chamados-AAAA-MM-DD.dump
```

> No PowerShell o `<` não funciona: rode o comando no Git Bash ou no `cmd`.

### Trazer dias antigos

O site permite consultar datas passadas. A carga busca um dia por vez, com pausa, e pula o que já foi feito. Se o site demorar a responder, a carga espera e tenta de novo (até 5 vezes):

```sh
docker compose run --rm monitor node historico.js --de 2025-01-01 --ate 2025-01-31
```

Cada dia leva cerca de 15 segundos (um ano, por volta de 1h30). Carregue com moderação: é um serviço público pequeno.

> ⚠️ `docker compose down` mantém os dados. **`docker compose down -v` apaga o banco inteiro.**

### Explorar os dados no Jupyter

O notebook [analise/01-exploracao.ipynb](../analise/01-exploracao.ipynb) percorre o histórico com texto explicativo, gráficos e as respostas. Com o banco no ar (`docker compose up -d banco`):

```sh
cd analise
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt     # no Linux/macOS: .venv/bin/pip
.venv\Scripts\jupyter lab 01-exploracao.ipynb
```

O notebook de previsão (`02-previsao.ipynb`) usa o código de `modelos/`, então abra-o com o ambiente dele: `pip install -r modelos/requirements.txt matplotlib jupyterlab`.

### Tabelas de análise (dbt) e Metabase

O serviço `modelos` sobe com o `docker compose up -d` e, a cada 6 horas, recria as tabelas do esquema `analytics` com [dbt](https://www.getdbt.com/) (com testes de dados), a previsão e a cobertura. Para rodar na hora:

```sh
docker compose run --rm modelos python executar.py --uma-vez
```

| Tabela | Conteúdo |
|---|---|
| `analytics.stg_ocorrencias` | uma linha por ocorrência, sem endereço |
| `analytics.fct_ocorrencias_dia` | totais por dia, município e tipo |
| `analytics.fct_ocorrencias_hora` | totais por dia da semana e hora |
| `analytics.dim_municipio` | totais e percentual de graves por município |
| `modelos.previsoes` | cada previsão registrada antes do dia, para conferir depois |

Para explorar com dashboards, o [Metabase](https://www.metabase.com/) é opcional (usa cerca de 1,5 GB de memória):

1. Crie um `.env` na raiz com `METABASE_SENHA=uma-senha-forte` (o arquivo fica fora do Git).
2. `docker compose --profile bi up -d`
3. `docker compose run --rm modelos python metabase.py`
4. Abra <http://localhost:3000> com o usuário `admin@painel.local`.

## Qualidade dos dados (testes do dbt)

O `dbt build` de cada ciclo também roda testes de qualidade em `analytics.stg_ocorrencias` (arquivos em `modelos/dbt/`). Os que **falham o ciclo**: `registro` único e preenchido; `dia`, `municipio`, `grupo` e `vitimas_total` preenchidos; `hora` de 0 a 23; `dia_semana` de 1 a 7; `gravidade` só vazia, Leve, Moderado, Grave ou Óbito; nenhum dia no futuro; nenhuma vítima negativa; e as tabelas resumidas somando o mesmo que a base. Os que **só avisam**: tipo de ocorrência novo (fora dos 6 conhecidos), dia fechado dos últimos 90 com menos de 150 ocorrências (o menor desde 2022 foi 189, e um dia assim indica coleta incompleta) e dados com mais de 6 horas de atraso (monitor parado ou site fora do ar). Em 25/12/2026 todos passaram com os dados reais.

### Soda ao lado do dbt

A mesma lista de regras também está escrita em **SodaCL** (`modelos/soda/checks.yml`), para comparar as duas ferramentas sobre o mesmo banco. A Soda roda num ambiente Python à parte (`modelos/.venv-soda`, ver `modelos/soda/requirements.txt`) porque prende versões que conflitam com o pandas 3 dos modelos, e precisa do `setuptools` por causa do `distutils` que o Python 3.12 removeu.

```sh
cd modelos
python -m venv .venv-soda && .venv-soda/Scripts/pip install -r soda/requirements.txt
DATABASE_URL=postgres://usuario:senha@localhost:5433/chamados .venv-soda/Scripts/python soda/rodar.py
```

A senha vem do ambiente (`rodar.py` a repassa à Soda) e nunca vai para arquivo. Em 31/12/2026: 16 de 17 checagens passaram e 1 avisou.

**O que cada uma facilita (primeira impressão):** a Soda traz a checagem de **esquema** (colunas obrigatórias) e as métricas prontas (`duplicate_count`, `missing_count`, `invalid_count` com limites e lista de valores) em poucas linhas, e imprime um resumo claro. O dbt já está no ciclo (o `dbt build` falha o ciclo se um teste de erro falhar) e não pede ambiente extra. Para este projeto o dbt basta; a Soda ficou como estudo e para ver outra forma de escrever as regras. A detecção de anomalia da Soda depende do serviço dela (Soda Cloud) e não foi usada.

**Achado nos dados reais:** as duas ferramentas apontaram os mesmos **2 registros do 9º BBM (Foz do Iguaçu) com hora no futuro** (20:16 e 20:38 de 31/12, às 12h18). É erro da origem (relógio da unidade ou hora digitada errada). Entram como aviso, não derrubam o ciclo, e o servidor MCP os conta à parte sem tratá-los como "mais recentes".
