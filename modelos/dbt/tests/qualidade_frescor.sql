{{ config(severity='warn') }}
-- Frescor: a ocorrência mais recente deve ter menos de 6 horas (monitor parado ou site fora do ar deixam os dados velhos).
select max(data_hora) as ultima
from {{ source('monitor', 'ocorrencias') }}
having max(data_hora) < now() - interval '6 hours'
