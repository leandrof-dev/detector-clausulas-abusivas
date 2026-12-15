/* Botão "Acessibilidade" do menu (em todas as páginas) e o painel que ele abre: tamanho do texto, alto contraste e
   pausa das animações. O HTML do botão e do painel fica em templates/acessibilidade-painel.html.

   As escolhas ficam salvas neste navegador (localStorage, chave "acessibilidade") e o
   templates/acessibilidade-preferencias.html as aplica no <html> antes de a página aparecer:
     --texto: 1.15               tamanho do texto (0.9, 1, 1.15 ou 1.3): o CSS multiplica as fontes por ele
     data-contraste="alto"       alto contraste
     data-movimento="pausado"    animações pausadas (sem escolha no painel, segue o "reduzir movimento" do sistema)
   Ao ligar o alto contraste, o <html> ganha também data-logo="acendendo" por um instante: o efeito da logo.
   O que se mexe pelo JavaScript (carro do topo, vídeos e cenas 3D) pergunta ao movimentoReduzido()
   (comum/utilidades.js); quem precisa parar ou voltar na hora ouve o evento "mudou-acessibilidade" da janela. */
import { limitar } from './utilidades.js';

/* ---------- escolhas salvas ---------- */

/** Chave do localStorage e os tamanhos de texto do painel (1 = normal). Ex.: opcoes().tamanhos[2] → 1.15 */
function opcoes() {
  const valores = { chave: 'acessibilidade', tamanhos: [0.9, 1, 1.15, 1.3] };
  return valores;
}

/** Escolhas salvas neste navegador. Ex.: { texto: 1.15, contraste: true } · nada escolhido → {} */
function lerEscolhas() {
  let escolhas = {};
  try {
    const salvas = JSON.parse(localStorage.getItem(opcoes().chave));
    if (salvas && typeof salvas === 'object') escolhas = salvas;
  } catch {
    escolhas = {}; // sem localStorage (ou com um valor estragado): tudo no padrão
  }
  return escolhas;
}

/** Guarda as escolhas neste navegador (sem nenhuma escolha, apaga a chave). */
function salvarEscolhas(escolhas) {
  try {
    if (Object.keys(escolhas).length) localStorage.setItem(opcoes().chave, JSON.stringify(escolhas));
    else localStorage.removeItem(opcoes().chave);
  } catch {
    // sem localStorage (navegação privada em alguns navegadores): a escolha vale até sair da página
  }
}

/** Tamanho do texto escolhido (1 = normal). Ex.: tamanhoDoTexto({ texto: 1.3 }) → 1.3 · tamanhoDoTexto({}) → 1 */
function tamanhoDoTexto(escolhas) {
  const tamanho = opcoes().tamanhos.includes(escolhas.texto) ? escolhas.texto : 1;
  return tamanho;
}

/** Um passo menor, o normal ou um passo maior (sem passar das pontas).
    Ex.: proximoTamanho(1, 'maior') → 1.15 · proximoTamanho(1.3, 'maior') → 1.3 · proximoTamanho(1.15, 'normal') → 1 */
function proximoTamanho(atual, pedido) {
  const { tamanhos } = opcoes();
  const indice = limitar(tamanhos.indexOf(atual) + (pedido === 'maior' ? 1 : -1), 0, tamanhos.length - 1);
  const tamanho = pedido === 'normal' ? 1 : tamanhos[indice];
  return tamanho;
}

/** true quando as animações ficam pausadas: a escolha do painel ou, sem escolha, o "reduzir movimento" do sistema. */
function animacoesPausadas(estado) {
  const { movimento } = estado.escolhas;
  const pausadas = typeof movimento === 'boolean' ? movimento : estado.sistema.matches;
  return pausadas;
}

/** Muda as escolhas conforme o botão do painel que foi apertado. */
function mudarEscolhas(estado, botao) {
  const { escolhas } = estado;
  const { texto, opcao } = botao.dataset;
  if (texto) {
    const novo = proximoTamanho(tamanhoDoTexto(escolhas), texto);
    if (novo === 1) delete escolhas.texto;
    else escolhas.texto = novo;
  } else if (opcao === 'contraste') {
    if (escolhas.contraste) delete escolhas.contraste;
    else escolhas.contraste = true;
  } else if (opcao === 'movimento') {
    // só guarda o que for diferente do sistema; igual a ele, a página volta a seguir o sistema
    const pausar = !animacoesPausadas(estado);
    if (pausar === estado.sistema.matches) delete escolhas.movimento;
    else escolhas.movimento = pausar;
  } else if (opcao === 'restaurar') {
    Object.keys(escolhas).forEach((chave) => delete escolhas[chave]);
  }
}

/* ---------- página e painel ---------- */

/** Põe as escolhas no <html>: o CSS e o movimentoReduzido() leem dali. */
function aplicarNaPagina(estado) {
  const raiz = document.documentElement;
  const texto = tamanhoDoTexto(estado.escolhas);
  if (texto === 1) raiz.style.removeProperty('--texto');
  else raiz.style.setProperty('--texto', String(texto));
  if (estado.escolhas.contraste === true) raiz.dataset.contraste = 'alto';
  else delete raiz.dataset.contraste;
  if (animacoesPausadas(estado)) raiz.dataset.movimento = 'pausado';
  else delete raiz.dataset.movimento;
}

/** Mostra no painel o que está valendo: o tamanho do texto (os botões das pontas apagam no limite) e as duas chaves. */
function atualizarPainel(estado) {
  const { tamanhos } = opcoes();
  const texto = tamanhoDoTexto(estado.escolhas);
  estado.valorDoTexto.textContent = Math.round(texto * 100) + '%';
  estado.tamanhos.menor.setAttribute('aria-disabled', String(texto === tamanhos[0]));
  estado.tamanhos.maior.setAttribute('aria-disabled', String(texto === tamanhos[tamanhos.length - 1]));
  estado.chaves.contraste.setAttribute('aria-checked', String(estado.escolhas.contraste === true));
  estado.chaves.movimento.setAttribute('aria-checked', String(animacoesPausadas(estado)));
}

/** Aplica as escolhas e avisa quem precisa reagir na hora. Se o texto mudou de tamanho, avisa também quem mede a
    página (como se a janela tivesse mudado de tamanho). */
function mostrarEscolhas(estado, textoAntes) {
  aplicarNaPagina(estado);
  atualizarPainel(estado);
  if (tamanhoDoTexto(estado.escolhas) !== textoAntes) dispatchEvent(new Event('resize'));
  dispatchEvent(new CustomEvent('mudou-acessibilidade'));
}

/** Efeito da logo ao ligar o alto contraste: as três partes do O acendem uma a uma e o ponteiro dá a volta (o CSS
    fica no comum.css, seções 10 e 11). Com as animações pausadas o CSS não anima nada e a logo já aparece acesa.
    Ex.: acenderLogo(estado) → <html data-logo="acendendo"> por 1,9 segundo */
function acenderLogo(estado) {
  const raiz = document.documentElement;
  clearTimeout(estado.esperaDaLogo);
  raiz.dataset.logo = 'acendendo';
  estado.esperaDaLogo = setTimeout(() => delete raiz.dataset.logo, 1900);
}

/** Um botão do painel foi apertado: muda a escolha, guarda, aplica e conta ao leitor de tela o que mudou no texto.
    Ligando o alto contraste, a logo faz o efeito dela. */
function responderAoBotao(estado, botao) {
  const textoAntes = tamanhoDoTexto(estado.escolhas);
  mudarEscolhas(estado, botao);
  salvarEscolhas(estado.escolhas);
  mostrarEscolhas(estado, textoAntes);
  if (botao.dataset.opcao === 'contraste' && estado.escolhas.contraste === true) acenderLogo(estado);
  if (botao.dataset.texto) {
    estado.aviso.textContent = 'Texto em ' + estado.valorDoTexto.textContent;
  } else if (botao.dataset.opcao === 'restaurar') {
    estado.aviso.textContent = 'Tamanho do texto, contraste e animações voltaram ao padrão';
  }
}

/** Abre ou fecha o painel. Fechando pelo Esc, o foco volta para o botão. */
function mostrarPainel(estado, aberto, voltarFoco = false) {
  estado.botao.setAttribute('aria-expanded', String(aberto));
  estado.painel.hidden = !aberto;
  if (!aberto && voltarFoco) estado.botao.focus();
}

/** Elementos do painel e as escolhas salvas. */
function criarEstado(caixa) {
  const painel = caixa.querySelector('.acess-painel');
  const estado = {
    caixa,
    painel,
    botao: caixa.querySelector('.acess-botao'),
    valorDoTexto: painel.querySelector('.acess-valor'),
    aviso: painel.querySelector('[aria-live]'),
    tamanhos: {
      menor: painel.querySelector('[data-texto=menor]'),
      maior: painel.querySelector('[data-texto=maior]'),
    },
    chaves: {
      contraste: painel.querySelector('[data-opcao=contraste]'),
      movimento: painel.querySelector('[data-opcao=movimento]'),
    },
    escolhas: lerEscolhas(),
    sistema: matchMedia('(prefers-reduced-motion: reduce)'),
    esperaDaLogo: 0, // relógio que tira o data-logo="acendendo" do <html> quando o efeito da logo termina
  };
  return estado;
}

/** Liga os cliques e as teclas do botão e do painel. */
function ligarPainel(estado) {
  const { caixa, botao, painel } = estado;
  botao.addEventListener('click', () => mostrarPainel(estado, painel.hidden));
  painel.addEventListener('click', (evento) => {
    const apertado = evento.target.closest('button');
    if (apertado && apertado.getAttribute('aria-disabled') !== 'true') responderAoBotao(estado, apertado);
  });
  caixa.addEventListener('keydown', (evento) => {
    if (evento.key === 'Escape' && !painel.hidden) mostrarPainel(estado, false, true);
  });
  // clicar ou tocar fora do painel fecha (sem mexer no foco)
  document.addEventListener('pointerdown', (evento) => {
    if (!painel.hidden && !caixa.contains(evento.target)) mostrarPainel(estado, false);
  });
  // o foco saiu do painel pelo teclado (Tab): fecha
  caixa.addEventListener('focusout', (evento) => {
    if (evento.relatedTarget && !caixa.contains(evento.relatedTarget)) mostrarPainel(estado, false);
  });
}

/** Liga o botão "Acessibilidade" do menu. A página segue na hora o "reduzir movimento" do sistema (quando não há
    escolha no painel) e as escolhas feitas em outra aba do site. */
export function iniciarAcessibilidade() {
  const caixa = document.querySelector('.acessibilidade');
  if (caixa) {
    const estado = criarEstado(caixa);
    aplicarNaPagina(estado);
    atualizarPainel(estado);
    ligarPainel(estado);
    estado.sistema.addEventListener('change', () => mostrarEscolhas(estado, tamanhoDoTexto(estado.escolhas)));
    addEventListener('storage', (evento) => {
      if (evento.key === opcoes().chave || evento.key === null) {
        const textoAntes = tamanhoDoTexto(estado.escolhas);
        estado.escolhas = lerEscolhas();
        mostrarEscolhas(estado, textoAntes);
      }
    });
  }
}
