/* O menu de todas as páginas (templates/menu.html), preso no alto da tela:
     - a pílula de vidro que desliza até o link apontado pelo mouse ou pelo Tab e descansa na página aberta,
       esticando e balançando como uma gota a cada mudança;
     - o fundo de vidro e a altura menor com a página rolada (data-rolou; na página inicial, só depois do topo
       animado, que foi desenhado para ficar atrás do menu transparente);
     - o botão "Menu" do celular e do tablet (até 900px): os links ficam dentro dele e abrem numa lista embaixo do
       botão, no mesmo formato do painel de acessibilidade. O estado aberto/fechado é o aria-expanded do botão (o CSS
       esconde a lista quando ele está "false");
     - o login simulado: o clique recolhe o "Login" azul e deixa só o bonequinho (aria-pressed="true"); outro clique
       volta. É só o visual, por enquanto: não existe página de login e nada é salvo.
   O visual fica no comum.css (seção 2). */

/* ---------- botão "Menu" (celular e tablet) ---------- */

/** true quando a lista das páginas está aberta. Ex.: linksAbertos(estado) → false */
function linksAbertos(estado) {
  const aberta = estado.botao.getAttribute('aria-expanded') === 'true';
  return aberta;
}

/** Abre ou fecha a lista das páginas. Fechando pelo Esc, o foco volta para o botão "Menu".
    Ex.: mostrarLinks(estado, true) abre · mostrarLinks(estado, false, true) fecha e devolve o foco ao botão */
function mostrarLinks(estado, aberta, voltarFoco = false) {
  estado.botao.setAttribute('aria-expanded', String(aberta));
  if (!aberta && voltarFoco) estado.botao.focus();
}

/** Liga o botão "Menu": o clique abre e fecha; o Esc, um clique fora ou o foco saindo da lista (Tab) fecham.
    Ex.: ligarBotaoMenu(document.querySelector('.menu-paginas')) */
function ligarBotaoMenu(caixa) {
  const estado = { caixa, botao: caixa.querySelector('.menu-botao') };
  estado.botao.addEventListener('click', () => mostrarLinks(estado, !linksAbertos(estado)));
  caixa.addEventListener('keydown', (evento) => {
    if (evento.key === 'Escape' && linksAbertos(estado)) mostrarLinks(estado, false, true);
  });
  // clicar ou tocar fora do botão e da lista fecha (sem mexer no foco)
  document.addEventListener('pointerdown', (evento) => {
    if (linksAbertos(estado) && !caixa.contains(evento.target)) mostrarLinks(estado, false);
  });
  // o foco saiu da lista pelo teclado (Tab): fecha
  caixa.addEventListener('focusout', (evento) => {
    if (evento.relatedTarget && !caixa.contains(evento.relatedTarget)) mostrarLinks(estado, false);
  });
}

/* ---------- pílula de vidro que desliza entre os links (computador) ---------- */

/** Leva a pílula até o link `alvo`, ou a esconde (alvo null). Quando ela aparece (estava escondida) ou quando
    `semDeslizar` é true, vai direto para o lugar, sem atravessar o menu; nos outros casos, desliza de um link a outro.
    A cada link novo (menos nos ajustes de tamanho, `semDeslizar`), a gota recomeça: o data-gota troca entre "a" e "b",
    duas animações iguais (comum.css), e o navegador toca a nova do começo. A --pilula-luz é a posição do meio da
    pílula na fila, de 0 (começo) a 1 (fim): gira a luz da borda do vidro. O data-pilula-na-ativa diz se ela está na
    página aberta (o traço azul embaixo do nome se apaga).
    Ex.: moverPilula(estado, estado.ativo) · moverPilula(estado, null) esconde */
function moverPilula(estado, alvo, semDeslizar = false) {
  const { links } = estado;
  const direto = Boolean(alvo) && (semDeslizar || links.dataset.pilula !== 'visivel');
  if (direto) links.removeAttribute('data-deslizar');
  if (alvo) {
    links.style.setProperty('--pilula-x', alvo.offsetLeft + 'px');
    links.style.setProperty('--pilula-largura', alvo.offsetWidth + 'px');
    links.style.setProperty('--pilula-luz', ((alvo.offsetLeft + alvo.offsetWidth / 2) / links.offsetWidth).toFixed(3));
  }
  if (alvo && alvo !== estado.alvo && !semDeslizar) links.dataset.gota = links.dataset.gota === 'a' ? 'b' : 'a';
  links.toggleAttribute('data-pilula-na-ativa', Boolean(alvo) && alvo === estado.ativo);
  links.dataset.pilula = alvo ? 'visivel' : 'escondida';
  if (direto) {
    links.getBoundingClientRect(); // o navegador põe a pílula no lugar antes de o deslizar voltar
    links.setAttribute('data-deslizar', '');
  }
  estado.alvo = alvo;
}

/** Liga a pílula: ela segue o mouse e o Tab pelos links e, quando o mouse sai ou o foco vai embora, volta para a
    página aberta (em "Políticas e termos", que não está no menu, ela some). Se os links mudam de tamanho (a fonte
    carregou, a janela mudou), ela se ajusta sem deslizar. Ex.: ligarPilula(document.querySelector('.menu-links')) */
function ligarPilula(links) {
  const estado = { links, ativo: links.querySelector('a.ativo'), alvo: null };
  const voltar = () => moverPilula(estado, estado.ativo);
  links.querySelectorAll('a').forEach((link) => {
    link.addEventListener('pointerenter', () => moverPilula(estado, link));
    link.addEventListener('focus', () => moverPilula(estado, link));
  });
  links.addEventListener('pointerleave', voltar);
  links.addEventListener('focusout', (evento) => {
    if (!links.contains(evento.relatedTarget)) voltar();
  });
  new ResizeObserver(() => moverPilula(estado, estado.alvo, true)).observe(links);
  voltar();
}

/* ---------- menu rolado (vidro e altura menor) ---------- */

/** Liga o data-rolou do menu: com a página rolada, ele fica mais baixo e ganha o fundo de vidro (comum.css). Na
    página inicial, isso só acontece quando o topo animado (#trilho-topo) acaba de passar por trás do menu.
    Ex.: acompanharRolagem(document.querySelector('.menu')) */
function acompanharRolagem(menu) {
  const trilho = document.getElementById('trilho-topo');
  const medida = { limite: 8 };
  const medir = () => {
    medida.limite = trilho ? trilho.offsetTop + trilho.offsetHeight - menu.offsetHeight : 8;
  };
  const conferir = () => menu.toggleAttribute('data-rolou', scrollY > medida.limite);
  medir();
  conferir();
  addEventListener('scroll', conferir, { passive: true });
  addEventListener('resize', () => {
    medir();
    conferir();
  });
}

/* ---------- login simulado ---------- */

/** Cada clique troca entre "Login" (a cápsula azul com o bonequinho) e "conectado" (só o bonequinho, com a bolinha
    verde). O leitor de tela ouve "Login, botão, pressionado" ou "não pressionado". Ex.: ligarLogin(botao) */
function ligarLogin(botao) {
  botao.addEventListener('click', () => {
    const conectado = botao.getAttribute('aria-pressed') !== 'true';
    botao.setAttribute('aria-pressed', String(conectado));
  });
}

/** Liga o menu inteiro: a pílula, o vidro com a página rolada, o botão "Menu" do celular e o login.
    Ex.: iniciarMenu() no começo do script de cada página */
export function iniciarMenu() {
  const menu = document.querySelector('.menu');
  if (menu) {
    ligarBotaoMenu(menu.querySelector('.menu-paginas'));
    ligarPilula(menu.querySelector('.menu-links'));
    acompanharRolagem(menu);
    ligarLogin(menu.querySelector('.login'));
  }
}
