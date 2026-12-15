/* Páginas informativas (FAQ, Sobre nós, Contato e Políticas e termos): o menu, o botão "Acessibilidade", os cartões
   de vidro, que inclinam com o mouse e brilham, como na página inicial e na página de envio, e as caixas da página
   "Políticas e termos", que sobem de leve quando chegam na tela. */
import { iniciarAcessibilidade } from './comum/acessibilidade.js';
import { iniciarCartoes3D } from './comum/cartoes-3d.js';
import { iniciarModoDeDesempenho } from './comum/desempenho.js';
import { iniciarMenu } from './comum/menu.js';
import { movimentoReduzido } from './comum/utilidades.js';

/** Políticas e termos: cada caixa (.doc-caixa) começa um pouco mais abaixo e apagada (data-revelar) e sobe quando
    chega na tela (.revelada, paginas.css). Com as animações pausadas, as caixas já aparecem no lugar.
    Ex.: revelarCaixas() no começo do script */
function revelarCaixas() {
  const caixas = document.querySelectorAll('.doc-caixa');
  if (caixas.length && !movimentoReduzido()) {
    const observador = new IntersectionObserver(
      (entradas) => {
        entradas
          .filter((entrada) => entrada.isIntersecting)
          .forEach((entrada) => {
            entrada.target.classList.add('revelada');
            observador.unobserve(entrada.target);
          });
      },
      { rootMargin: '0px 0px -6% 0px' },
    );
    caixas.forEach((caixa) => {
      caixa.dataset.revelar = '';
      observador.observe(caixa);
    });
  }
}

iniciarMenu(); // menu preso no alto: pílula dos links, vidro ao rolar, botão "Menu" do celular e login
iniciarAcessibilidade(); // botão "Acessibilidade" do menu
iniciarModoDeDesempenho(); // aparelhos modestos: brilhos dos títulos mais leves (CSS)
iniciarCartoes3D();
revelarCaixas(); // caixas da página "Políticas e termos"
