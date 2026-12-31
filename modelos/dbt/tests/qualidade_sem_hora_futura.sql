{{ config(severity='warn') }}
-- Hora no futuro: ocorrência com hora mais de 1 hora depois de agora é erro da origem (relógio de uma unidade, ou hora digitada errada).
select registro, obm, data_hora
from {{ source('monitor', 'ocorrencias') }}
where data_hora > now() + interval '1 hour'
