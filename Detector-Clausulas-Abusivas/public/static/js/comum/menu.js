/* Botão "Menu" do celular e do tablet (até 900px): os links das páginas ficam dentro dele e abrem numa lista embaixo
   do botão, no mesmo formato do painel de acessibilidade. No computador o botão fica escondido e os links aparecem
   direto no menu (comum.css, seção 2). O HTML fica em templates/menu.html; o estado aberto/fechado é o
   aria-expanded do botão (o CSS esconde a lista quando ele está "false"). */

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
    Ex.: iniciarMenu() no começo do script de cada página */
export function iniciarMenu() {
  const caixa = document.querySelector('.menu-paginas');
  if (caixa) {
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
}
