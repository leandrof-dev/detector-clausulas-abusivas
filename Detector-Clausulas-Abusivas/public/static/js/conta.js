/* Minha conta (templates/conta.html): o histórico das análises. O botão "Apagar" de cada análise abre uma janela de
   confirmação antes de mandar o pedido ao servidor (sem JavaScript, o formulário apaga direto). O foco começa no
   "Cancelar", a escolha mais segura. */
import { iniciarAcessibilidade } from './comum/acessibilidade.js';
import { iniciarCartoes3D } from './comum/cartoes-3d.js';
import { iniciarModoDeDesempenho } from './comum/desempenho.js';
import { iniciarMenu } from './comum/menu.js';

/** Liga a janela "Apagar esta análise?": cada formulário "Apagar" abre a janela com o nome do arquivo e a data; o
    "Apagar" da janela manda aquele formulário; o "Cancelar", o "×", o Esc e o clique fora fecham sem apagar.
    Ex.: ligarApagar() no começo do script */
function ligarApagar() {
  const dialogo = document.getElementById('conta-apagar-dialogo');
  const confirmar = document.getElementById('conta-apagar-confirmar');
  const escolhido = { formulario: null }; // o formulário da análise que a pessoa quer apagar

  document.querySelectorAll('form.conta-apagar').forEach((formulario) => {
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
  dialogo.querySelectorAll('[data-fechar]').forEach((botao) => botao.addEventListener('click', () => dialogo.close()));
  dialogo.addEventListener('click', (evento) => {
    if (evento.target === dialogo) dialogo.close(); // clicar fora da janela fecha
  });
}

ligarApagar();
iniciarMenu(); // menu preso no alto: pílula dos links, vidro ao rolar, botão "Menu" do celular e login
iniciarAcessibilidade(); // botão "Acessibilidade" do menu
iniciarModoDeDesempenho(); // aparelhos modestos: brilhos dos títulos mais leves (CSS)
iniciarCartoes3D(); // a borda do cartão do histórico acende e o brilho segue o mouse
