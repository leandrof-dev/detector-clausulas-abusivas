/* Página de login (templates/entrar.html): Entrar, Criar conta, código por e-mail, Esqueci a senha, senha nova e a
   confirmação do Sair. Os formulários funcionam sem JavaScript (o servidor confere tudo e responde com a mensagem
   certa). Este script só deixa a página mais rápida e clara:
     - o olho da senha, a conferência antes de mandar e o círculo girando no botão (comum/formularios.js, os mesmos
       da troca de senha da página Configurações);
     - a contagem do "Mandar de novo" (o Supabase só manda outro e-mail depois de 60 segundos);
     - o e-mail digitado vai junto ao trocar entre Entrar e Criar conta e para as telas do "Esqueci a senha" e do
       código (guardado só nesta aba do navegador);
     - os links dos e-mails padrão do Supabase, em que o login vem depois do "#" do endereço;
     - os enfeites dos lados do cartão, que andam um pouco com o mouse.
   Mensagens que vêm do servidor nunca viram HTML: tudo entra com textContent. */
import { iniciarAcessibilidade } from './comum/acessibilidade.js';
import { iniciarCartoes3D } from './comum/cartoes-3d.js';
import { iniciarModoDeDesempenho } from './comum/desempenho.js';
import { iniciarFormularios } from './comum/formularios.js';
import { iniciarMenu } from './comum/menu.js';

/* ---------- "Mandar de novo" ---------- */

/** O "Mandar de novo" espera o tempo que falta (data-espera, em segundos, vindo do servidor): enquanto isso, fica
    apagado (aria-disabled, mas continua no Tab) e diz quanto falta. Ex.: data-espera="42" → "Mandar de novo em
    42 s", "41 s"... até voltar a "Mandar de novo" */
function contarEspera(botao) {
  const texto = botao.textContent.trim();
  const estado = { restante: Math.max(0, Math.round(Number(botao.dataset.espera) || 0)) };
  const atualizar = () => {
    const esperando = estado.restante > 0;
    botao.textContent = esperando ? `${texto} em ${estado.restante} s` : texto;
    if (esperando) botao.setAttribute('aria-disabled', 'true');
    else botao.removeAttribute('aria-disabled');
  };
  const relogio = setInterval(() => {
    estado.restante -= 1;
    atualizar();
    if (estado.restante <= 0) clearInterval(relogio);
  }, 1000);

  botao.form.addEventListener('submit', (evento) => {
    if (estado.restante > 0) evento.preventDefault();
  });
  if (estado.restante <= 0) clearInterval(relogio);
  atualizar();
}

/* ---------- o e-mail digitado vai junto para a próxima tela ---------- */

/** Lê, guarda ou apaga um valor só desta aba (sessionStorage). Em janela anônima ou com o armazenamento bloqueado,
    não faz nada. Ex.: lembrarNaAba('conta-email', 'ana@exemplo.com'); lembrarNaAba('conta-email') → o e-mail */
function lembrarNaAba(chave, valor) {
  let lido = '';
  try {
    if (valor === undefined) {
      lido = sessionStorage.getItem(chave) || '';
      sessionStorage.removeItem(chave);
    } else if (valor) {
      sessionStorage.setItem(chave, valor);
    }
  } catch {
    lido = '';
  }
  return lido;
}

/** As abas Entrar | Criar conta, o "Esqueci a senha" e o "Receber um código por e-mail" levam o e-mail já digitado
    para a próxima tela, que chega com o campo preenchido. O e-mail fica guardado só nesta aba, uma vez, e não vai no
    endereço da página. */
function levarEmail() {
  const campo = document.getElementById('conta-email');
  document.querySelectorAll('a[data-levar-email]').forEach((link) => {
    link.addEventListener('click', () => lembrarNaAba('conta-email', campo ? campo.value.trim() : ''));
  });
  const levado = lembrarNaAba('conta-email');
  if (campo && !campo.value && levado) campo.value = levado;
}

/* ---------- links dos e-mails padrão do Supabase ---------- */

/** Nos e-mails padrão do Supabase, o login vem depois do "#" do endereço (o servidor não vê essa parte). Se vier o
    token de renovação, ele vai para o formulário escondido (o servidor confere no Supabase), o botão "Continuar"
    aparece e o endereço é limpo (o token sai da barra e do histórico do navegador). */
function entrarPeloEndereco() {
  const formulario = document.getElementById('conta-pelo-endereco');
  const dados = new URLSearchParams(location.hash.slice(1));
  const renovacao = dados.get('refresh_token');
  if (formulario && renovacao) {
    formulario.elements.renovacao.value = renovacao;
    formulario.elements.type.value = dados.get('type') || 'magiclink';
    formulario.hidden = false;
    document.getElementById('conta-link-incompleto').hidden = true;
    history.replaceState(null, '', location.pathname + location.search);
  }
}

/* ---------- os enfeites que andam com o mouse ---------- */

/** Os enfeites dos lados do cartão (templates/desenhos.html) andam um pouco com o mouse: o conta.css usa
    --ponteiro-x e --ponteiro-y, de -1 a 1 a partir do meio da tela. Só em telas com mouse, com os enfeites
    aparecendo (telas largas) e com as animações ligadas; no máximo uma conta por quadro.
    Ex.: mouse no canto de cima, à esquerda → --ponteiro-x: -1 e --ponteiro-y: -1 */
function moverEnfeites() {
  const enfeites = document.querySelector('.conta-enfeites');
  const estado = { quadro: 0, x: 0, y: 0 };
  const atualizar = () => {
    const parado = document.documentElement.dataset.movimento === 'pausado' || !enfeites.offsetParent;
    estado.quadro = 0;
    enfeites.style.setProperty('--ponteiro-x', parado ? '0' : estado.x.toFixed(3));
    enfeites.style.setProperty('--ponteiro-y', parado ? '0' : estado.y.toFixed(3));
  };
  if (enfeites && matchMedia('(hover: hover) and (pointer: fine)').matches) {
    addEventListener(
      'pointermove',
      (evento) => {
        estado.x = (evento.clientX / innerWidth) * 2 - 1;
        estado.y = (evento.clientY / innerHeight) * 2 - 1;
        if (!estado.quadro) estado.quadro = requestAnimationFrame(atualizar);
      },
      { passive: true },
    );
  }
}

/* ---------- início ---------- */

/** Liga a página de login: os formulários e o olho da senha, a contagem do "Mandar de novo", o e-mail que vai junto,
    os links do Supabase e os enfeites; e o menu, o botão "Acessibilidade" e o brilho do cartão, como nas outras
    páginas. */
function iniciarPaginaDeLogin() {
  iniciarFormularios();
  document.querySelectorAll('[data-espera]').forEach(contarEspera);
  levarEmail();
  entrarPeloEndereco();
  moverEnfeites();
  iniciarMenu(); // menu preso no alto: pílula dos links, vidro ao rolar, botão "Menu" do celular e login
  iniciarAcessibilidade(); // botão "Acessibilidade" do menu
  iniciarModoDeDesempenho(); // aparelhos modestos: brilhos dos títulos mais leves (CSS)
  iniciarCartoes3D(); // a borda do cartão acende e o brilho segue o mouse
}

iniciarPaginaDeLogin();
