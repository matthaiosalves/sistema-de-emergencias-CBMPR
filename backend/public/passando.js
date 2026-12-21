"use strict";
// Faixas que não cabem na largura correm sozinhas para o lado e voltam, sem barra de rolagem.
// Param com o mouse ou o foco em cima, por um tempo depois de mexer com o dedo ou a roda, com a aba escondida
// e quando o sistema pede menos movimento. Os itens são os próprios elementos: continuam clicáveis.
const Passando = (() => {
  const reduzido = matchMedia("(prefers-reduced-motion: reduce)");

  function ligar(faixa, { velocidade = 32, pausaMs = 1800, esperaMexerMs = 6000 } = {}) {
    let posicao = 0;
    let sentido = 1;
    let parada = false;
    let ate = performance.now() + 1200;
    let anterior = performance.now();
    const pausar = () => { parada = true; };
    const soltar = () => { parada = false; };
    faixa.addEventListener("mouseenter", pausar);
    faixa.addEventListener("mouseleave", soltar);
    faixa.addEventListener("focusin", pausar);
    faixa.addEventListener("focusout", soltar);
    for (const tipo of ["wheel", "touchstart", "pointerdown"]) {
      faixa.addEventListener(tipo, () => { ate = performance.now() + esperaMexerMs; }, { passive: true });
    }

    function passo(agora) {
      const segundos = Math.min(agora - anterior, 100) / 1000;
      anterior = agora;
      const maximo = faixa.scrollWidth - faixa.clientWidth;
      if (maximo > 2 && !parada && !reduzido.matches && !document.hidden && agora >= ate) {
        // Quem rolou à mão manda: seguimos de onde ficou.
        if (Math.abs(faixa.scrollLeft - posicao) > 2) posicao = faixa.scrollLeft;
        posicao += sentido * velocidade * segundos;
        if (posicao >= maximo || posicao <= 0) {
          posicao = Math.min(Math.max(posicao, 0), maximo);
          sentido = -sentido;
          ate = agora + pausaMs;
        }
        faixa.scrollLeft = posicao;
      } else if (maximo <= 2) {
        posicao = 0;
      }
      requestAnimationFrame(passo);
    }
    requestAnimationFrame(passo);
  }

  return { ligar };
})();
