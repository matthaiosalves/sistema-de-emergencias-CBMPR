---
name: novo-experimento-de-modelo
description: Protocolo para mexer no modelo de previsão do total do dia (modelos/diario.py) sem vazamento de dados nem autoengano. Use ao testar variável, ajuste, modelo novo ou qualquer mudança que prometa reduzir o erro da previsão.
---

# Experimento no modelo do total do dia

Siga nesta ordem. O objetivo é que um ganho anunciado seja um ganho de verdade.

1. **Antes de mexer, rode o teste de vazamento:** `cd modelos && .venv/Scripts/python -m unittest test_modelos.SemVazamento`.
   Ele muda o "futuro" (totais e clima observado depois de um dia de corte) e exige que as previsões até o corte não se mexam.
   Se a mudança nova der vazamento, esse teste falha. Se a variável nova usar `shift` negativo, janela centrada ou o valor do próprio dia, é vazamento.
2. **Cada variável nova responde a uma pergunta:** "eu saberia isso na véspera, à noite?". Clima: só a previsão da véspera
   (`clima.buscar` devolve observado para treino e previsão da véspera para teste), nunca o observado do dia testado.
   Normalização, pesos e correção do erro vêm só do treino.
3. **Teste com `experimentos.py`**, não à mão: `python experimentos.py "NOME=valor,OUTRO=valor"` (com `DATABASE_URL`).
   Ele testa 730 dias semana a semana, deixa os últimos 90 fechados, dá a diferença com erro-padrão e registra a tentativa em `experimentos.csv`.
   - Menos de 2 erros-padrão é **ruído**: não entra, por mais bonito que o número pareça.
   - Anote quantas tentativas já houve: a melhor entre 50 é, em parte, sorte.
4. **Confirme fora da escolha:** o ganho precisa aparecer também em anos antigos que não participaram da seleção (com o clima observado nos dois lados, igual para ambos).
   Em 2026-12 o v4 deu 3,1% na escolha e só ~1% nos anos antigos: o número da escolha infla.
5. **Só então abra o período congelado, uma vez:** `python experimentos.py --final "..."`. Ele recusa abrir duas vezes na mesma versão.
   Se abriu e não gostou, a versão seguinte (`VERSAO_MODELO` em `diario.py`) é o que permite olhar de novo, não a insistência.
6. **Se entrar:** suba `VERSAO_MODELO`, atualize os testes e o README (o que entrou, o que não entrou, quantos testes foram feitos e os números honestos).
   A medida que vale é a das previsões guardadas antes de cada dia (aba *Acertos e erros*), que não têm como vazar.
7. **Conferências de graves e óbitos** usam o total **previsto** pelo modelo, nunca o real do dia. Mantenha assim.
