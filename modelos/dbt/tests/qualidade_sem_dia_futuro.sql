-- Nenhuma ocorrência pode ter data depois de hoje (relógio errado ou leitura de data trocada).
select registro, dia from {{ ref('stg_ocorrencias') }} where dia > (now() at time zone 'America/Sao_Paulo')::date
