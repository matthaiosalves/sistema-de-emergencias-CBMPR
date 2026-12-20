select dia, municipio, grupo,
       count(*) as total,
       count(*) filter (where com_vitima) as com_vitima,
       count(*) filter (where grave) as graves
from {{ ref('stg_ocorrencias') }}
group by 1, 2, 3
