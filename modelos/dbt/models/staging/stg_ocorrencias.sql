-- Uma linha por ocorrência, no horário do Paraná. Endereço e veículos ficam de fora.
with base as (
    select *, data_hora at time zone 'America/Sao_Paulo' as local
    from {{ source('monitor', 'ocorrencias') }}
)
select
    registro,
    local::date as dia,
    extract(hour from local)::int as hora,
    extract(isodow from local)::int as dia_semana,
    replace(translate(upper(trim(municipio)), 'ÁÀÂÃÉÊÍÓÔÕÚÜÇ', 'AAAAEEIOOOUUC'), '`', '''') as municipio,
    trim(split_part(natureza, ' - ', 1)) as grupo,
    natureza,
    obm,
    vitimas_total,
    gravidade,
    vitimas_total > 0 as com_vitima,
    gravidade in ('Grave', 'Óbito') as grave
from base
