/* Desempenho do site (vale para todas as páginas):
   1. modo leve: em aparelhos modestos (placa de vídeo integrada simples ou desenho sem placa de vídeo), o site
      troca alguns efeitos por versões mais leves. O CSS lê <html data-desempenho="leve">; as cenas 3D também;
   2. ritmo dos quadros: com a página parada, as cenas 3D desenham 30 quadros por segundo (o movimento continua
      suave e o computador esquenta bem menos); rolando a página, voltam ao ritmo cheio da tela;
   3. resolução que se adapta: só diminui se a lentidão continuar por alguns segundos e volta a subir quando o
      aparelho folga. No celular, nunca fica abaixo da resolução normal da tela. */
import { telaComMouse } from './utilidades.js';

/* ---------- 1. modo leve ---------- */

/** Nome da placa de vídeo informado pelo navegador (vazio se ele não informar).
    Ex.: "ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)" */
function nomeDaPlacaDeVideo() {
  let nome = '';
  try {
    const contexto = document.createElement('canvas').getContext('webgl');
    if (contexto) {
      const informacoes = contexto.getExtension('WEBGL_debug_renderer_info');
      nome = String(contexto.getParameter(informacoes ? informacoes.UNMASKED_RENDERER_WEBGL : contexto.RENDERER) || '');
      const liberar = contexto.getExtension('WEBGL_lose_context');
      if (liberar) liberar.loseContext(); // devolve o contexto na hora (o navegador limita quantos existem)
    }
  } catch {
    nome = ''; // navegador sem WebGL: o 3D nem aparece, então tanto faz o modo
  }
  return nome;
}

/** true para aparelhos modestos: placa de vídeo integrada mais simples (Intel, AMD Radeon Graphics/Vega,
    celulares de entrada), desenho por software (sem placa de vídeo) ou, quando o navegador esconde o nome da
    placa, processador de até 2 núcleos. Placas Apple (iPhone, Mac M1…) e placas dedicadas ficam no modo normal. */
function aparelhoModesto() {
  const placa = nomeDaPlacaDeVideo();
  const integrada =
    /intel(?!.*\barc\b)|radeon\(tm\) graphics|radeon graphics|vega \d+ graphics|radeon r\d|mali-[4t]|mali-g(31|51|52|57)|adreno \(tm\) [345]\d\d|powervr/i.test(
      placa,
    );
  const semPlaca = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(placa);
  const nomeEscondido = !placa || /^(webkit webgl|webgl|mozilla)$/i.test(placa.trim());
  const nucleos = navigator.hardwareConcurrency || 4;
  const modesto = integrada || semPlaca || (nomeEscondido && nucleos <= 2);
  return modesto;
}

/** Decide o modo da página uma vez, logo no começo: <html data-desempenho="leve"> ou "normal". */
export function iniciarModoDeDesempenho() {
  const raiz = document.documentElement;
  if (!raiz.dataset.desempenho) {
    raiz.dataset.desempenho = aparelhoModesto() ? 'leve' : 'normal';
  }
}

/** true quando o site está no modo leve. */
export function modoLeve() {
  const leve = document.documentElement.dataset.desempenho === 'leve';
  return leve;
}

/** Passa para o modo leve com a página aberta (o 3D não aguentou o ritmo nem na menor resolução)
    e avisa as cenas com o evento "modo-leve". */
function ativarModoLeve() {
  if (!modoLeve()) {
    document.documentElement.dataset.desempenho = 'leve';
    dispatchEvent(new Event('modo-leve'));
  }
}

/* ---------- resolução do 3D ---------- */

/** Resoluções do 3D para este aparelho, em pixels por ponto da tela: a inicial, a maior e a menor.
    Celular e tablet: até 2 (telas densas, como a do iPhone, ficam nítidas) e nunca abaixo de 1.
    Computador: até 1,5 e no mínimo 1 (abaixo disso o carro fica pixelado; se o aparelho não aguentar nem em 1, entra
    o modo leve); no modo leve começa em 1,25 (pode subir se o aparelho folgar).
    Ex.: iPhone (densidade 3) → { inicial: 2, maxima: 2, minima: 1 } */
export function resolucoesDoAparelho() {
  const densidade = window.devicePixelRatio || 1;
  const toque = !telaComMouse();
  const maxima = Math.min(densidade, toque ? 2 : 1.5);
  const minima = Math.min(densidade, 1);
  const inicial = modoLeve() ? Math.min(maxima, 1.25) : maxima;
  const resolucoes = { inicial, maxima, minima };
  return resolucoes;
}

/* ---------- 2 e 3. ritmo dos quadros e resolução que se adapta ---------- */

/** Cria o controle de ritmo de uma cena 3D. `aoMudarResolucao(valor)` é chamada quando a resolução deve mudar;
    use null nas cenas de resolução fixa (aí o ritmo só limita os quadros com a página parada). */
export function criarRitmo(aoMudarResolucao) {
  const resolucoes = resolucoesDoAparelho();
  const ritmo = {
    ...resolucoes,
    resolucao: resolucoes.inicial,
    aoMudarResolucao,
    inicio: performance.now(),
    ultimaRolagem: -1e9, // última rolagem, roda do mouse, toque arrastando ou tecla
    ultimoPedido: 0, // último pedido de quadro do navegador
    ultimoDesenho: 0, // último quadro realmente desenhado
    intervaloDaTela: Infinity, // menor intervalo visto entre pedidos de quadro = ritmo da tela
    // medição em janelas de cerca de 1 segundo
    janela: { soma: 0, esperado: 0, quadros: 0, plenos: 0 },
    lentas: 0, // janelas lentas seguidas
    folgadas: 0, // janelas folgadas seguidas (no ritmo cheio)
    pausaAte: 0, // depois de mudar a resolução, espera um pouco antes de medir de novo
    subidaBloqueadaAte: 0, // depois de baixar, demora para tentar subir de novo (evita ficar trocando)
    esperaParaSubir: 20000,
    ultimaSubida: -1e9,
  };
  const marcarRolagem = () => {
    ritmo.ultimaRolagem = performance.now();
  };
  ['scroll', 'wheel', 'touchmove', 'keydown'].forEach((evento) =>
    addEventListener(evento, marcarRolagem, { passive: true, capture: true }),
  );
  return ritmo;
}

/** Muda a resolução um degrau (0,25) para cima (+1) ou para baixo (-1), respeitando os limites do aparelho.
    Depois de baixar, espera 20 s antes de tentar subir; se acabou de subir e já teve de baixar (está oscilando),
    a espera dobra a cada vez. */
function mudarDegrau(ritmo, sentido, agora) {
  const nova = Math.min(ritmo.maxima, Math.max(ritmo.minima, ritmo.resolucao + 0.25 * sentido));
  if (Math.abs(nova - ritmo.resolucao) > 0.01) {
    ritmo.resolucao = nova;
    ritmo.aoMudarResolucao(nova);
    ritmo.pausaAte = agora + 1500;
  }
  if (sentido > 0) {
    ritmo.ultimaSubida = agora;
  } else {
    if (agora - ritmo.ultimaSubida < 15000) ritmo.esperaParaSubir *= 2;
    ritmo.subidaBloqueadaAte = agora + ritmo.esperaParaSubir;
  }
}

/** Fecha uma janela de medição: 2 janelas lentas seguidas baixam a resolução; 4 folgadas seguidas (no ritmo cheio)
    sobem. Lenta = bem abaixo do ritmo esperado ou, em qualquer caso, menos de ~22 quadros por segundo.
    Lento mesmo na menor resolução → modo leve. */
function avaliarJanela(ritmo, agora) {
  const janela = ritmo.janela;
  const razao = janela.soma / janela.esperado; // 1 = no ritmo esperado; 2 = metade dos quadros
  const intervaloMedio = janela.soma / janela.quadros;
  const quaseTudoPleno = janela.plenos >= janela.quadros * 0.8;

  if (razao > 1.5 || intervaloMedio > 45) {
    ritmo.lentas += 1;
    ritmo.folgadas = 0;
  } else if (razao < 1.15 && quaseTudoPleno) {
    ritmo.folgadas += 1;
    ritmo.lentas = 0;
  } else {
    ritmo.lentas = 0;
  }
  if (ritmo.lentas >= 2) {
    if (ritmo.resolucao <= ritmo.minima + 0.01) {
      ativarModoLeve();
    }
    mudarDegrau(ritmo, -1, agora);
    ritmo.lentas = 0;
    ritmo.folgadas = 0;
  } else if (ritmo.folgadas >= 4 && agora > ritmo.subidaBloqueadaAte) {
    mudarDegrau(ritmo, 1, agora);
    ritmo.folgadas = 0;
  }
  ritmo.janela = { soma: 0, esperado: 0, quadros: 0, plenos: 0 };
}

/** Soma um quadro desenhado na janela de medição. Ignora os primeiros segundos, em que o modelo ainda carrega, e as
    pausas de mais de 1 segundo (aba escondida, topo fora da tela, giro em vídeo), mais os 2 s depois delas: os
    primeiros quadros depois de uma pausa costumam sair lentos e não querem dizer que o aparelho não aguenta. */
function medirQuadro(ritmo, agora, intervalo, pleno) {
  const tela = Math.max(1000 / 60, Math.min(ritmo.intervaloDaTela, 1000 / 20)); // ritmo da tela, no máximo 60 por segundo
  const esperado = pleno ? tela : Math.max(1000 / 30, tela);
  if (intervalo > 1000) {
    ritmo.janela = { soma: 0, esperado: 0, quadros: 0, plenos: 0 };
    ritmo.lentas = 0;
    ritmo.pausaAte = agora + 2000;
  } else if (agora - ritmo.inicio > 2500 && agora > ritmo.pausaAte) {
    ritmo.janela.soma += intervalo;
    ritmo.janela.esperado += esperado;
    ritmo.janela.quadros += 1;
    ritmo.janela.plenos += pleno ? 1 : 0;
    if (ritmo.janela.soma >= 1000) avaliarJanela(ritmo, agora);
  }
}

/** Diz se este pedido de quadro deve ser desenhado. Ritmo cheio quando a cena está em movimento (`emMovimento`)
    ou quando a página acabou de rolar; parada, no máximo 30 quadros por segundo. Também mede o ritmo real. */
export function quadroDaVez(ritmo, agora, emMovimento) {
  const intervaloDoPedido = agora - ritmo.ultimoPedido;
  const pleno = emMovimento || agora - ritmo.ultimaRolagem < 700;
  const espera = pleno ? 0 : 1000 / 30 - 4; // 4 ms de folga: numa tela de 60 Hz, desenha 1 de cada 2 pedidos
  const desenhar = agora - ritmo.ultimoDesenho >= espera;

  ritmo.ultimoPedido = agora;
  if (intervaloDoPedido > 4 && intervaloDoPedido < 100) {
    ritmo.intervaloDaTela = Math.min(ritmo.intervaloDaTela, intervaloDoPedido);
  }
  if (desenhar) {
    if (ritmo.aoMudarResolucao) medirQuadro(ritmo, agora, agora - ritmo.ultimoDesenho, pleno);
    ritmo.ultimoDesenho = agora;
  }
  return desenhar;
}
