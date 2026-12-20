select dia_semana, hora, grupo, count(*) as total
from {{ ref('stg_ocorrencias') }}
group by 1, 2, 3
