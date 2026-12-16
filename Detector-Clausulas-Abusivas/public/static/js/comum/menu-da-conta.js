/* O menu da conta, que o bonequinho do canto de cima abre quando a pessoa está conectada (templates/menu.html):
     - o mini menu (Histórico PDF, Meu pacote, Configurações e Sair) é um "popover" do navegador: abre e fecha pelo
       próprio bonequinho, e o Esc e o clique fora fecham, mesmo sem JavaScript. Aqui ele ganha o lugar certo, embaixo
       do bonequinho (também quando o menu muda de altura ao rolar a página), fecha quando o foco sai dele pelo Tab e
       deixa o bonequinho aceso enquanto está aberto (data-aberto). Nos navegadores sem popover, ele abre e fecha
       pela classe .aberto;
     - o "Sair" (do mini menu ou da lateral da página Configurações) abre a janela "Sair da conta?" (sem JavaScript,
       o link abre a página /sair, com a mesma pergunta). O foco começa no "Cancelar", a escolha mais segura, e volta
       para quem abriu a janela (o bonequinho, no caso do mini menu) quando ela fecha sem sair.
   O visual fica no comum.css (seção 2). */

/** true quando o navegador conhece o popover (quase todos desde 2024). Ex.: temPopover() → true */
function temPopover() {
  const tem = Object.hasOwn(HTMLElement.prototype, 'popover');
  return tem;
}

/** true quando o mini menu está aberto. Ex.: menuAberto(estado) → false */
function menuAberto(estado) {
  const aberto = temPopover() ? estado.menu.matches(':popover-open') : estado.menu.classList.contains('aberto');
  return aberto;
}

/** Põe o mini menu embaixo do bonequinho, alinhado à direita dele (a pelo menos 12px da borda da tela). O lugar vai
    para --conta-menu-topo e --conta-menu-direita (comum.css). Ex.: com o bonequinho em 1180–1220 × 22–62 numa tela
    de 1260px, o menu fica a 72px do alto e a 40px da direita */
function posicionarMenu(estado) {
  const caixa = estado.botao.getBoundingClientRect();
  const larguraDaTela = document.documentElement.clientWidth;
  estado.menu.style.setProperty('--conta-menu-topo', Math.round(caixa.bottom + 10) + 'px');
  estado.menu.style.setProperty('--conta-menu-direita', Math.round(Math.max(12, larguraDaTela - caixa.right)) + 'px');
}

/** Abre ou fecha o mini menu. Fechando, o foco pode voltar para o bonequinho (voltarFoco), como no Esc.
    Ex.: mostrarMenu(estado, false, true) */
function mostrarMenu(estado, aberto, voltarFoco = false) {
  if (aberto !== menuAberto(estado)) {
    if (temPopover() && aberto) estado.menu.showPopover();
    else if (temPopover()) estado.menu.hidePopover();
    else estado.menu.classList.toggle('aberto', aberto);
  }
  if (!temPopover()) avisarMudanca(estado, aberto);
  if (!aberto && voltarFoco) estado.botao.focus();
}

/** O mini menu abriu ou fechou: o bonequinho acende (data-aberto) e, nos navegadores sem popover, conta o estado ao
    leitor de tela (aria-expanded; com o popover, o próprio navegador conta). Ex.: avisarMudanca(estado, true) */
function avisarMudanca(estado, aberto) {
  estado.botao.toggleAttribute('data-aberto', aberto);
  if (!temPopover()) estado.botao.setAttribute('aria-expanded', String(aberto));
  if (aberto) posicionarMenu(estado);
}

/** Liga o mini menu: o lugar certo antes de abrir, o bonequinho aceso, o fechar quando o foco sai pelo Tab e o
    reposicionar quando a página rola ou muda de tamanho (o menu do alto fica mais baixo com a página rolada). Nos
    navegadores sem popover, o clique no bonequinho, o Esc e o clique fora também ficam por aqui. */
function ligarMenu(estado) {
  const { caixa, botao, menu } = estado;
  const ajustar = () => {
    if (menuAberto(estado)) posicionarMenu(estado);
  };
  if (temPopover()) {
    menu.addEventListener('beforetoggle', (evento) => {
      if (evento.newState === 'open') posicionarMenu(estado);
    });
    menu.addEventListener('toggle', (evento) => avisarMudanca(estado, evento.newState === 'open'));
  } else {
    botao.setAttribute('aria-expanded', 'false');
    botao.setAttribute('aria-controls', menu.id);
    botao.addEventListener('click', () => mostrarMenu(estado, !menuAberto(estado)));
    caixa.addEventListener('keydown', (evento) => {
      if (evento.key === 'Escape' && menuAberto(estado)) mostrarMenu(estado, false, true);
    });
    document.addEventListener('pointerdown', (evento) => {
      if (menuAberto(estado) && !caixa.contains(evento.target)) mostrarMenu(estado, false);
    });
  }
  caixa.addEventListener('focusout', (evento) => {
    if (evento.relatedTarget && !caixa.contains(evento.relatedTarget)) mostrarMenu(estado, false);
  });
  addEventListener('scroll', ajustar, { passive: true });
  addEventListener('resize', ajustar);
  document.querySelector('.menu')?.addEventListener('transitionend', ajustar);
}

/** Liga a janela "Sair da conta?": cada link "Sair" da página (data-sair) fecha o mini menu e abre a janela; o
    "Cancelar", o Esc e o clique fora fecham sem sair, e o foco volta para quem abriu a janela (o "Sair" do mini menu
    some com o menu fechado: aí o foco vai para o bonequinho). O "Sair" da janela manda o formulário com o círculo
    girando (e um segundo clique não manda de novo). */
function ligarSair(estado) {
  const { dialogo, botao } = estado;
  const formulario = dialogo.querySelector('form');
  const confirmar = dialogo.querySelector('[type="submit"]');
  document.querySelectorAll('[data-sair]').forEach((link) => {
    link.addEventListener('click', (evento) => {
      evento.preventDefault();
      estado.voltar = estado.caixa.contains(link) ? botao : link;
      mostrarMenu(estado, false);
      confirmar.removeAttribute('aria-busy');
      dialogo.showModal();
    });
  });
  dialogo
    .querySelectorAll('[data-fechar]')
    .forEach((fechar) => fechar.addEventListener('click', () => dialogo.close()));
  dialogo.addEventListener('click', (evento) => {
    if (evento.target === dialogo) dialogo.close(); // clicar fora da janela fecha
  });
  dialogo.addEventListener('close', () => {
    if (!formulario.dataset.enviando) (estado.voltar || botao).focus();
  });
  formulario.addEventListener('submit', (evento) => {
    if (formulario.dataset.enviando) evento.preventDefault();
    formulario.dataset.enviando = 'sim';
    confirmar.setAttribute('aria-busy', 'true');
  });
  // voltou para a página pelo botão "Voltar" do navegador (a página veio da memória): o "Sair" destrava
  addEventListener('pageshow', (evento) => {
    if (evento.persisted) {
      delete formulario.dataset.enviando;
      confirmar.removeAttribute('aria-busy');
    }
  });
}

/** Liga o menu da conta, se a pessoa estiver conectada (sem conta aberta, o botão do login é só um link).
    Ex.: iniciarMenuDaConta() pelo iniciarMenu(), no começo do script de cada página */
export function iniciarMenuDaConta() {
  const caixa = document.querySelector('.conta-atalho');
  const dialogo = document.getElementById('sair-dialogo');
  if (caixa && dialogo) {
    const estado = { caixa, botao: caixa.querySelector('.login'), menu: caixa.querySelector('.conta-menu'), dialogo };
    ligarMenu(estado);
    ligarSair(estado);
  }
}
