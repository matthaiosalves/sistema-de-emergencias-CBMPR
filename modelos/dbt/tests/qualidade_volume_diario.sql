{{ config(severity='warn') }}
-- Volume: um dia fechado, nos últimos 90, com menos de 150 ocorrências é suspeito (o menor desde 2022 foi 189): coleta incompleta.
select dia, count(*) as total
from {{ ref('stg_ocorrencias') }}
where dia >= (now() at time zone 'America/Sao_Paulo')::date - 90
  and dia < (now() at time zone 'America/Sao_Paulo')::date
group by dia
having count(*) < 150
