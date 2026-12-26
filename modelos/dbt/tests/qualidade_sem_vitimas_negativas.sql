-- Número de vítimas nunca é negativo.
select registro from {{ ref('stg_ocorrencias') }} where vitimas_total < 0
