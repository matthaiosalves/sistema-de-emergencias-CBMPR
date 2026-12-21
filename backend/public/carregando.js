// Tela de carregando: aparece ao abrir ou recarregar a página e some quando o painel conecta e recebe as ocorrências.
const Carregando = (() => {
  const tela = document.getElementById("carregando");
  const inicio = performance.now();
  const MINIMO_MS = 600;     // não pisca: se tudo chegar rápido, a tela ainda aparece um instante
  const AVISO_MS = 6000;     // sem conexão até aqui, avisa e oferece ver o painel assim mesmo
  const LIMITE_MS = 10000;   // conectou mas as ocorrências não vieram: deixa ver o painel
  let conectou = false;
  let saiu = false;

  function etapa(nome) {
    const item = tela?.querySelector(`[data-etapa="${nome}"]`);
    if (!item) return;
    item.setAttribute("data-feito", "");
    const proximo = item.nextElementSibling;
    if (proximo) proximo.setAttribute("data-ativo", "");
    if (nome === "conectar") {
      conectou = true;
      tela.querySelector("#carga-aviso").hidden = true;
      setTimeout(sair, LIMITE_MS);
    }
  }

  function sair() {
    if (saiu || !tela) return;
    saiu = true;
    tela.classList.add("saindo");
    tela.setAttribute("aria-busy", "false");
    setTimeout(() => tela.remove(), 500);
  }

  // Chamada quando as ocorrências chegam: espera o mínimo para a animação não piscar.
  function pronto() {
    etapa("ocorrencias");
    setTimeout(sair, Math.max(0, MINIMO_MS - (performance.now() - inicio)));
  }

  if (tela) {
    tela.querySelector('[data-etapa="conectar"]').setAttribute("data-ativo", "");
    tela.querySelector("#carga-ver").onclick = sair;
    setTimeout(() => { if (!conectou && !saiu) tela.querySelector("#carga-aviso").hidden = false; }, AVISO_MS);
  }
  return { etapa, pronto, sair };
})();
