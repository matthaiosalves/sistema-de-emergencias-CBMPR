select municipio,
       count(*) as total,
       count(*) filter (where com_vitima) as com_vitima,
       count(*) filter (where grave) as graves,
       round(100.0 * count(*) filter (where grave) / nullif(count(*) filter (where com_vitima), 0), 1) as pct_grave
from {{ ref('stg_ocorrencias') }}
group by 1
