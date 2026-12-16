/* Página "Histórico PDF" (templates/historico.html):
     - a prancheta 3D do alto (comum/pdf-3d.js), com a folha do histórico (comum/folha-do-historico.js): a frase
       "Seu histórico" com as cores andando e uma linha para cada análise guardada. O traço dourado passa nela quando o
       mouse entra numa das caixas dos números. Sem 3D (WebGL), ela some;
     - as caixas dos números e os cartões da lista sobem um depois do outro quando chegam na tela, e os números
       "correm" do zero até o valor. Com as animações pausadas, tudo já aparece no lugar, com o valor final;
     - a janela "Apagar esta análise?": o "Apagar" de cada análise pede a confirmação antes de mandar o pedido ao
       servidor (sem JavaScript, o formulário apaga direto). O foco começa no "Cancelar", a escolha mais segura. */
import { iniciarAcessibilidade } from './comum/acessibilidade.js';
import { iniciarCartoes3D } from './comum/cartoes-3d.js';
import { iniciarModoDeDesempenho } from './comum/desempenho.js';
import { iniciarMenu } from './comum/menu.js';
import { movimentoReduzido } from './comum/utilidades.js';

/* ---------- a prancheta 3D ---------- */

/** O que a folha da prancheta mostra, lido do HTML: o nível de cada análise (até 5) e quantas são.
    Ex.: lerFolha(quadro) → { niveis: ['atencao', 'ok'], total: 2 } */
function lerFolha(quadro) {
  const folha = {
    niveis: (quadro.dataset.niveis || '').split(/\s+/).filter(Boolean),
    total: Number(quadro.dataset.total) || 0,
  };
  return folha;
}

/** Monta a prancheta 3D do alto (e baixa o Three.js) com a folha do histórico. O traço dourado passa nela quando o
    mouse entra numa caixa dos números. Sem 3D (WebGL) ou se o arquivo não vier, ela some (classe .sem-3d). */
function montarPrancheta() {
  const quadro = document.getElementById('historico-pdf-3d');
  if (quadro) {
    Promise.all([import('./comum/pdf-3d.js'), import('./comum/folha-do-historico.js')])
      .then(([pdf3d, folhaDoHistorico]) => {
        pdf3d.iniciarPdf3D({
          quadro,
          pose: { x: -0.05, y: -0.18, z: 0.03 },
          gatilhos: [...document.querySelectorAll('.historico-numero')],
          aoMontar: (modelo) => folhaDoHistorico.montarFolhaDoHistorico(modelo, lerFolha(quadro)),
        });
      })
      .catch((erro) => {
        console.error(erro);
        quadro.classList.add('sem-3d');
      });
  }
}

/* ---------- as caixas que sobem e os números que correm ---------- */

/** O número de uma caixa "corre" do zero até o valor dela (data-contar), em 1,2 s, freando no fim.
    Ex.: contarAteOValor(<span data-contar="12">) → 0, 3, 7… 12 */
function contarAteOValor(elemento) {
  const alvo = Number(elemento.dataset.contar) || 0;
  const inicio = performance.now();
  const passo = (agora) => {
    const andou = Math.min(1, (agora - inicio) / 1200);
    elemento.textContent = String(Math.round(alvo * (1 - Math.pow(1 - andou, 3))));
    if (andou < 1) requestAnimationFrame(passo);
  };
  if (alvo > 0 && !movimentoReduzido()) {
    elemento.textContent = '0';
    requestAnimationFrame(passo);
  }
}

/** As caixas dos números e os cartões da lista começam um pouco abaixo e apagados (data-revelar) e sobem quando
    chegam na tela (.revelada, conta-paginas.css). Os que chegam juntos sobem um depois do outro (--atraso), e o
    número de cada caixa corre do zero quando ela aparece. Com as animações pausadas, tudo já aparece no lugar. */
function revelarAoRolar() {
  const elementos = document.querySelectorAll('.historico-numero, .historico-item, .historico-vazio');
  if (elementos.length && !movimentoReduzido()) {
    const observador = new IntersectionObserver(
      (entradas) => {
        entradas
          .filter((entrada) => entrada.isIntersecting)
          .forEach((entrada, ordem) => {
            const elemento = entrada.target;
            const atraso = Math.min(ordem, 6) * 0.09;
            elemento.style.setProperty('--atraso', `${atraso}s`);
            elemento.classList.add('revelada');
            elemento.querySelectorAll('[data-contar]').forEach((numero) => {
              setTimeout(() => contarAteOValor(numero), 250 + atraso * 1000);
            });
            observador.unobserve(elemento);
          });
      },
      { rootMargin: '0px 0px -6% 0px' },
    );
    elementos.forEach((elemento) => {
      elemento.dataset.revelar = '';
      observador.observe(elemento);
    });
  }
}

/* ---------- a janela "Apagar esta análise?" ---------- */

/** Liga a janela "Apagar esta análise?": cada formulário "Apagar" abre a janela com o nome do arquivo e a data; o
    "Apagar" da janela manda aquele formulário; o "Cancelar", o "×", o Esc e o clique fora fecham sem apagar. */
function ligarApagar() {
  const dialogo = document.getElementById('conta-apagar-dialogo');
  const confirmar = document.getElementById('conta-apagar-confirmar');
  const escolhido = { formulario: null }; // o formulário da análise que a pessoa quer apagar

  if (dialogo && confirmar) {
    document.querySelectorAll('form.historico-apagar').forEach((formulario) => {
      formulario.addEventListener('submit', (evento) => {
        evento.preventDefault();
        escolhido.formulario = formulario;
        document.getElementById('conta-apagar-nome').textContent = formulario.dataset.nome || 'este PDF';
        document.getElementById('conta-apagar-quando').textContent = formulario.dataset.quando || '';
        confirmar.removeAttribute('aria-busy');
        dialogo.showModal();
      });
    });
    confirmar.addEventListener('click', () => {
      if (escolhido.formulario && !confirmar.hasAttribute('aria-busy')) {
        confirmar.setAttribute('aria-busy', 'true'); // o círculo girando até a página voltar (conta.css)
        escolhido.formulario.submit(); // submit() não dispara o evento "submit": a janela não abre de novo
      }
    });
    dialogo
      .querySelectorAll('[data-fechar]')
      .forEach((botao) => botao.addEventListener('click', () => dialogo.close()));
    dialogo.addEventListener('click', (evento) => {
      if (evento.target === dialogo) dialogo.close(); // clicar fora da janela fecha
    });
  }
}

/* ---------- início ---------- */

/** Liga a página Histórico PDF: a janela do "Apagar", as caixas que sobem, a prancheta 3D; e o menu, o botão
    "Acessibilidade" e os cartões que inclinam com o mouse, como nas outras páginas. */
function iniciarPaginaDoHistorico() {
  ligarApagar();
  revelarAoRolar();
  montarPrancheta();
  iniciarMenu(); // menu preso no alto: pílula dos links, vidro ao rolar, botão "Menu" do celular e o mini menu da conta
  iniciarAcessibilidade(); // botão "Acessibilidade" do menu
  iniciarModoDeDesempenho(); // aparelhos modestos: brilhos dos títulos mais leves (CSS)
  iniciarCartoes3D(); // as caixas e os cartões da lista inclinam de leve com o mouse e brilham
}

iniciarPaginaDoHistorico();
