/* Topo da página: textos que trocam por etapa, painel "Análise do seu contrato" e o carro.
   A rolagem dentro de #trilho-topo (430vh no CSS) controla tudo: progresso 0 = começo do topo, 1 = fim.
   Carro em vídeo em topo-video.js · cores em topo-cores.js · textos e números em conteudo.js. */
import { conteudoDoTopo } from './conteudo.js';
import { coresDasEtapas, corDaEtapa, paraHexadecimal } from './topo-cores.js';
import { atualizarTocador, criarTocadorDoTopo, desligarTocador, pausarTocador, varianteDoTopo } from './topo-video.js';
import {
  formatarDecimal,
  formatarReais,
  limitar,
  observarVisibilidade,
  seguir,
  suavizar,
} from '../comum/utilidades.js';

/** Muda uma propriedade de estilo só se o valor for outro (mudar à toa faz o navegador redesenhar o topo). */
function mudarEstilo(elemento, nome, valor) {
  if (elemento.style.getPropertyValue(nome) !== valor) {
    elemento.style.setProperty(nome, valor);
  }
}

/* ---------- textos por etapa: seguem a rolagem real, nos dois sentidos ---------- */

/** Coloca as frases empilhadas dentro da caixa (só a primeira aparece) e devolve a lista delas. */
function criarFrases(caixa, frases) {
  const elementos = frases.map((frase, indice) => {
    const elemento = document.createElement('span');
    elemento.innerHTML = frase; // as frases vêm do conteudo.js (texto fixo do site)
    if (indice === 0) elemento.className = 'ativo';
    caixa.append(elemento);
    return elemento;
  });
  return elementos;
}

/** Mede a frase mais alta da caixa e guarda em --altura-frases (o CSS do celular em pé usa esse valor para a caixa
    ter a altura certa, sem sobrar espaço). Mede de novo quando a largura muda e quando a fonte termina de carregar. */
function medirFrases(caixa, frases) {
  const medir = () => {
    const maior = Math.max(...frases.map((frase) => frase.offsetHeight));
    if (maior > 0) caixa.style.setProperty('--altura-frases', maior + 'px');
  };
  new ResizeObserver(medir).observe(caixa);
  if (document.fonts) document.fonts.ready.then(medir);
}

/** A frase antiga sai para um lado e a nova entra do outro, esmaecendo (direcao: 1 descendo, -1 subindo).
    Sem desfoque: no Safari do iPhone o desfoque deixava o texto borrado mesmo depois da troca. */
function trocarFrase(frases, de, para, direcao) {
  const saindo = frases[de];
  const entrando = frases[para];
  entrando.style.transition = 'none'; // posiciona a nova frase sem animar…
  entrando.style.opacity = 0;
  entrando.style.transform = 'translateY(' + 22 * direcao + 'px)';
  void entrando.offsetWidth; // …força o navegador a aplicar…
  entrando.style.transition = ''; // …e então anima até a posição final
  entrando.style.opacity = 1;
  entrando.style.transform = 'none';
  saindo.style.opacity = 0;
  saindo.style.transform = 'translateY(' + -22 * direcao + 'px)';
}

function mudarEtapa(estado, nova) {
  if (nova !== estado.etapaAtual) {
    const direcao = nova > estado.etapaAtual ? 1 : -1;
    trocarFrase(estado.titulos, estado.etapaAtual, nova, direcao);
    trocarFrase(estado.subtitulos, estado.etapaAtual, nova, direcao);
    estado.etapaAtual = nova;
    estado.pagina.etiqueta.style.opacity = 0;
    setTimeout(() => {
      estado.pagina.etiqueta.textContent = estado.conteudo.etiquetas[estado.etapaAtual];
      estado.pagina.etiqueta.style.opacity = 1;
    }, 220);
  }
}

/** Etapa dos textos pela rolagem; a margem (histerese) evita piscar perto dos limites. */
function escolherEtapa(estado) {
  const sobe = [0.32, 0.7];
  const desce = [0.28, 0.66];
  let etapa = estado.etapaAtual;
  while (etapa < 2 && estado.progresso >= sobe[etapa]) etapa++;
  while (etapa > 0 && estado.progresso < desce[etapa - 1]) etapa--;
  mudarEtapa(estado, etapa);
}

/* ---------- painel "Análise do seu contrato": os valores vão de "antes" para "depois" com a rolagem ---------- */

/** Como cada tipo de valor aparece no painel. */
function formatosDoPainel() {
  const formatos = {
    reais: formatarReais,
    taxa: (valor) => formatarDecimal(valor, 1) + '% a.m.',
    porcentagem: (valor) => Math.round(valor) + '%',
  };
  return formatos;
}

/** Cria as linhas do painel (rótulo à esquerda, valor à direita) e devolve a lista com o elemento de cada valor. */
function criarLinhasDoPainel(itens) {
  const formatos = formatosDoPainel();
  const caixa = document.getElementById('painel-linhas');
  const linhas = itens.map((item) => {
    const linha = document.createElement('div');
    const rotulo = document.createElement('span');
    const valor = document.createElement('b');
    linha.className = 'painel-linha';
    rotulo.textContent = item.rotulo;
    linha.append(rotulo, valor);
    caixa.append(linha);
    return { ...item, valor, formatar: formatos[item.formato] };
  });
  return linhas;
}

/** Legenda do painel conforme a rolagem (com a mesma margem anti-pisca das etapas). */
function atualizarLegenda(estado) {
  const sobe = [0.3, 0.78];
  const desce = [0.27, 0.75];
  const progresso = estado.progresso;
  let legenda = estado.legendaAtual;
  if (legenda < 0) {
    legenda = progresso < 0.3 ? 0 : progresso < 0.78 ? 1 : 2;
  }
  while (legenda < 2 && progresso >= sobe[legenda]) legenda++;
  while (legenda > 0 && progresso < desce[legenda - 1]) legenda--;
  if (legenda !== estado.legendaAtual) {
    estado.legendaAtual = legenda;
    estado.pagina.legendaDoPainel.textContent = estado.conteudo.legendasDoPainel[legenda];
  }
}

/** Cor de destaque (--cor-etapa) e valores do painel (só quando o progresso mudou).
    A cor do CSS anda em 48 degraus ao longo do topo: a diferença não se vê, mas o navegador só redesenha
    textos e painel quando a cor muda de verdade (e não a cada quadro da rolagem). */
function atualizarCoresEPainel(estado) {
  const progresso = estado.progresso;
  const avanco = suavizar(0.1, 0.96, progresso); // 0 → valores "antes", 1 → valores "depois"
  const corDoCss = corDaEtapa(estado.cores, Math.round(progresso * 48) / 48);
  mudarEstilo(estado.pagina.topo, '--cor-etapa', paraHexadecimal(corDoCss));

  /* painel: cada valor só é reescrito quando o texto muda */
  estado.linhasDoPainel.forEach((linha) => {
    const texto = linha.formatar(linha.antes + (linha.depois - linha.antes) * avanco);
    if (linha.valor.textContent !== texto) linha.valor.textContent = texto;
  });
  mudarEstilo(estado.pagina.barraDoPainel, 'width', Math.round((32 + 62 * avanco) * 2) / 2 + '%');
  mudarEstilo(estado.pagina.iconeAlerta, 'opacity', String(+(1 - suavizar(0.7, 0.95, progresso)).toFixed(2)));
  mudarEstilo(estado.pagina.iconeConferido, 'opacity', String(+suavizar(0.7, 0.95, progresso).toFixed(2)));
  atualizarLegenda(estado);
  mudarEstilo(estado.pagina.topo, '--largura-linha', 6 + Math.round(progresso * 32) / 4 + 'vw'); // linha embaixo do título
}

/** Fim do topo: texto e painel esmaecem enquanto a página seguinte sobe (sem desfoque, que pesava e borrava). */
function atualizarSaida(estado, alturaRolavel) {
  const saida = limitar((scrollY - (alturaRolavel - innerHeight * 0.5)) / (innerHeight * 0.42));
  const saidaSuave = saida * saida * (3 - 2 * saida);
  if (saidaSuave !== estado.ultimaSaida) {
    const texto = estado.pagina.texto;
    const painel = estado.pagina.painel;
    // só durante a saída texto e painel viram camadas próprias: esmaecer e deslocar fica leve, e fora dela
    // o texto volta a ser desenhado junto com o topo (nítido também no Safari)
    const saindo = saidaSuave > 0 && saidaSuave < 1;
    estado.ultimaSaida = saidaSuave;
    texto.style.willChange = saindo ? 'opacity, translate' : '';
    painel.style.willChange = saindo ? 'opacity, scale' : '';
    texto.style.opacity = 1 - saidaSuave;
    texto.style.translate = '0 ' + (-saidaSuave * 46).toFixed(1) + 'px';
    painel.style.opacity = 1 - saidaSuave; // some de vez (sem desfoque, um resto do painel ficaria aparecendo)
    painel.style.scale = saidaSuave ? String(1 - saidaSuave * 0.04) : '';
    estado.pagina.carro.style.opacity = 1 - saidaSuave * 0.15;
  }
}

/** Seta "role para baixo": some assim que a pessoa começa a rolar. */
function atualizarSeta(estado) {
  const opacidade = estado.chegouAoFim ? 0 : +limitar(1 - scrollY / 70).toFixed(2);
  if (opacidade !== estado.ultimaSeta) {
    estado.ultimaSeta = opacidade;
    estado.pagina.seta.style.opacity = opacidade;
  }
}

/** Um quadro da animação do topo. Devolve true enquanto ainda há movimento (a rolagem sendo alcançada ou o carro
    virando); parado, o topo não pede mais quadros: os vídeos de giro tocam sozinhos. */
function desenharQuadro(estado, agora) {
  const alturaRolavel = Math.max(1, estado.pagina.trilho.offsetHeight - innerHeight);
  const alvo = limitar(scrollY / alturaRolavel);
  const segundos = limitar((agora - estado.ultimoQuadro) / 1000, 0, 0.05); // tempo desde o último quadro

  estado.ultimoQuadro = agora;
  /* o progresso segue a rolagem nos dois sentidos, suavizado (sem saltos): descer avança, subir retrocede */
  estado.progresso = seguir(estado.progresso, alvo, segundos, 7);
  if (Math.abs(alvo - estado.progresso) < 1e-4) estado.progresso = alvo;
  estado.chegouAoFim = estado.progresso > 0.985;
  escolherEtapa(estado);
  if (Math.abs(estado.progresso - estado.ultimoProgresso) > 1e-4) {
    estado.ultimoProgresso = estado.progresso;
    atualizarCoresEPainel(estado);
  }
  atualizarSaida(estado, alturaRolavel);
  atualizarSeta(estado);
  const carroEmMovimento = atualizarTocador(estado.tocador, {
    progresso: estado.progresso,
    parado: alvo < 0.004 && estado.progresso < 0.01,
    noFim: estado.chegouAoFim,
    segundos,
  });
  const continuar = carroEmMovimento || estado.progresso !== alvo;
  return continuar;
}

/** Roda um quadro e pede o próximo só se ainda houver movimento. */
function rodarQuadro(estado, agora) {
  estado.pedido = 0;
  if (desenharQuadro(estado, agora) && estado.visivel) {
    estado.pedido = requestAnimationFrame((proximo) => rodarQuadro(estado, proximo));
  }
}

/** Volta a animar (ao rolar, ao mudar o tamanho da janela ou quando um vídeo termina de carregar). */
function pedirQuadros(estado) {
  if (!estado.pedido && estado.visivel) {
    estado.ultimoQuadro = performance.now();
    estado.pedido = requestAnimationFrame((agora) => rodarQuadro(estado, agora));
  }
}

/** Ao mudar o tamanho da janela (por exemplo, ao girar o tablet), troca a versão dos vídeos se o arranjo mudou. */
function conferirVersaoDosVideos(estado) {
  if (varianteDoTopo(estado.pagina.carro) !== estado.tocador.variante) {
    desligarTocador(estado.tocador);
    estado.tocador = criarTocadorDoTopo(estado.pagina.carro, () => pedirQuadros(estado));
  }
  pedirQuadros(estado);
}

/** Elementos da página usados pelo topo. */
function elementosDoTopo() {
  const elementos = {
    trilho: document.getElementById('trilho-topo'), // a altura dele define quanto se rola dentro do topo
    topo: document.getElementById('topo'),
    painel: document.getElementById('painel'),
    legendaDoPainel: document.getElementById('painel-legenda'),
    barraDoPainel: document.getElementById('painel-barra-cheia'),
    iconeAlerta: document.getElementById('icone-alerta'),
    iconeConferido: document.getElementById('icone-conferido'),
    seta: document.getElementById('seta-rolar'),
    texto: document.querySelector('.texto-topo'),
    carro: document.querySelector('.lugar-do-carro'), // os três vídeos do carro
    etiqueta: document.getElementById('etapa-texto'),
  };
  return elementos;
}

/** Liga o topo: textos, painel e o carro em vídeo. Fora da tela, o topo para de animar e os giros pausam. */
export function iniciarTopo() {
  const conteudo = conteudoDoTopo();
  const estado = {
    conteudo,
    pagina: elementosDoTopo(),
    titulos: criarFrases(document.getElementById('titulo-topo'), conteudo.titulos),
    subtitulos: criarFrases(document.getElementById('subtitulo-topo'), conteudo.subtitulos),
    linhasDoPainel: criarLinhasDoPainel(conteudo.painel),
    cores: coresDasEtapas(),
    tocador: null,
    etapaAtual: 0,
    progresso: 0, // 0 a 1, segue a rolagem com suavidade
    chegouAoFim: false,
    legendaAtual: -1,
    ultimoQuadro: performance.now(),
    pedido: 0, // pedido de quadro em andamento (0 = nenhum)
    visivel: true,
    // últimos valores aplicados (só mexe na página quando algo mudou)
    ultimoProgresso: -1,
    ultimaSaida: -1,
    ultimaSeta: -1,
  };

  try {
    history.scrollRestoration = 'manual'; // ao recarregar, volta ao começo (a animação depende da rolagem)
  } catch {
    // navegador antigo sem essa opção: segue normalmente
  }
  scrollTo(0, 0);
  estado.tocador = criarTocadorDoTopo(estado.pagina.carro, () => pedirQuadros(estado));
  medirFrases(document.getElementById('titulo-topo'), estado.titulos);
  medirFrases(document.getElementById('subtitulo-topo'), estado.subtitulos);
  addEventListener('scroll', () => pedirQuadros(estado), { passive: true });
  addEventListener('resize', () => conferirVersaoDosVideos(estado));
  // fora da tela, o topo para de animar e os giros pausam (e voltam de onde pararam quando ele reaparece)
  observarVisibilidade(estado.pagina.topo, (visivel) => {
    estado.visivel = visivel;
    pausarTocador(estado.tocador, !visivel);
    pedirQuadros(estado);
  });
  pedirQuadros(estado);
}
