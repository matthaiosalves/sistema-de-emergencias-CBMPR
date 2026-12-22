"use strict";
// Faixas que não cabem na largura correm sozinhas para o lado e voltam, sem barra de rolagem.
// Nunca param: nem com o mouse ou o foco em cima, nem depois de mexer com o dedo ou a roda, nem nas pontas.
// Só ficam quietas quando cabem na tela ou quando o sistema pede menos movimento (acessibilidade).
// Os itens são os próprios elementos: continuam clicáveis.
const Passando = (() => {
  const reduzido = matchMedia("(prefers-reduced-motion: reduce)");

  function ligar(faixa, { velocidade = 32, laco = false } = {}) {
    let posicao = 0;
    let sentido = 1;
    let anterior = performance.now();

  function passo(agora) {
      const segundos = Math.min(agora - anterior, 100) / 1000;
      anterior = agora;
      let maximo = faixa.scrollWidth - faixa.clientWidth;
      if (laco) {
        // Esteira: a segunda metade repete a primeira; ao chegar nela voltamos ao começo sem salto.
        const copias = faixa.querySelectorAll("[data-copia]");
        const originais = [...faixa.children].filter((c) => !c.dataset.copia);
        const ultimo = originais[originais.length - 1];
        const gap = parseFloat(getComputedStyle(faixa).columnGap) || 0;
        // Largura de uma volta inteira: os itens originais mais o vão até a cópia.
        const uma = copias.length && ultimo ? ultimo.offsetLeft + ultimo.offsetWidth - originais[0].offsetLeft + gap : 0;
        const cabe = uma > 0 && uma <= faixa.clientWidth;
        for (const c of copias) c.hidden = cabe; // se uma só cópia cabe na tela, não há o que correr
        maximo = cabe ? 0 : uma;
        if (!cabe && uma > 0 && !reduzido.matches && !document.hidden) {
          if (Math.abs(faixa.scrollLeft - posicao) > 2) posicao = faixa.scrollLeft;
          posicao = (posicao + velocidade * segundos) % uma;
          faixa.scrollLeft = posicao;
          requestAnimationFrame(passo);
          return;
        }
        if (cabe) faixa.scrollLeft = posicao = 0;
        requestAnimationFrame(passo);
        return;
      }
      if (maximo > 2 && !reduzido.matches && !document.hidden) {
        // Quem rolou à mão manda: seguimos de onde ficou.
        if (Math.abs(faixa.scrollLeft - posicao) > 2) posicao = faixa.scrollLeft;
        posicao += sentido * velocidade * segundos;
        if (posicao >= maximo || posicao <= 0) {
          posicao = Math.min(Math.max(posicao, 0), maximo);
          sentido = -sentido;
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
