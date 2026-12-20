-- As tabelas resumidas têm de somar o mesmo que a base. Falha se devolver linhas.
select *
from (select count(*) as base from {{ ref('stg_ocorrencias') }}) b
cross join (select sum(total) as resumo from {{ ref('fct_ocorrencias_dia') }}) r
where b.base <> r.resumo
