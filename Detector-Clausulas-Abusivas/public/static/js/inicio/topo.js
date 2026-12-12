/* Topo da página: textos que trocam por etapa, painel "Análise do seu contrato" e a animação do carro.
   A rolagem dentro de #trilho-topo (430vh no CSS) controla tudo: progresso 0 = começo do topo, 1 = fim.
   Cena 3D em topo-cena.js · giro parado em vídeo (computador) em topo-giro.js · cores em topo-cores.js ·
   textos e números em conteudo.js. */
import * as THREE from 'three'; // biblioteca 3D. Ex.: THREE.MathUtils.lerp(0, 10, 0.5) → 5
import { conteudoDoTopo } from './conteudo.js';
import { criarCenaDoTopo, enquadramentoDoComputador, mudarResolucao } from './topo-cena.js';
import { corDaEtapa, luminancia, misturarOklab, paletaDoTopo } from './topo-cores.js';
import {
  anguloDoQuadro,
  cancelarEntrada,
  carregarGiro,
  criarGiroEmVideo,
  esconderGiro,
  pausarGiro,
  quadroDaVitrine,
  quadroDoFim,
  sairDoGiro,
  tentarEntrar,
  velocidadeDoGiro,
} from './topo-giro.js';
import { criarRitmo, quadroDaVez } from '../comum/desempenho.js';
import {
  formatarDecimal,
  formatarReais,
  limitar,
  movimentoReduzido,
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

/* ---------- giro do carro ---------- */

/** Ângulo do carro para um progresso de rolagem: começa virado para o painel, dá uma volta e termina virado para o texto. */
function anguloPelaRolagem(progresso) {
  const anguloInicial = 0.75;
  const giroTotal = 1.5 + 2 * Math.PI;
  const angulo = anguloInicial - giroTotal * suavizar(0, 1, progresso);
  return angulo;
}

/** Ângulo equivalente entre -π e π. */
function normalizarAngulo(angulo) {
  const normalizado = ((((angulo + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
  return normalizado;
}

/** Rotação: vitrine em repouso → giro guiado pela rolagem → depois do verde continua girando;
    ao subir, esse giro extra se desfaz suavemente até a volta inteira mais próxima.
    Com as animações pausadas, o carro só gira com a rolagem (parado no começo e no fim). */
function girarCarro(estado, segundos, parado) {
  const velocidade = movimentoReduzido() ? 0 : velocidadeDoGiro(); // como no vídeo do giro parado: uma volta em 36 s
  if (estado.chegouAoFim) {
    estado.velocidadeGiro += (velocidade - estado.velocidadeGiro) * (1 - Math.exp(-segundos * 1.6));
    estado.giroExtra += estado.velocidadeGiro * segundos;
  } else {
    const voltaInteira = Math.round(estado.giroExtra / (2 * Math.PI)) * 2 * Math.PI;
    estado.velocidadeGiro = 0;
    estado.giroExtra += (voltaInteira - estado.giroExtra) * (1 - Math.exp(-segundos * 3));
  }
  if (parado) {
    if (!estado.estavaParado) {
      estado.anguloVitrine = anguloPelaRolagem(estado.progresso) + estado.deslize + estado.giroExtra;
      estado.deslize = 0;
      estado.giroExtra = 0;
    }
    estado.anguloVitrine -= velocidade * segundos;
    estado.angulo = estado.anguloVitrine;
  } else {
    if (estado.estavaParado) {
      estado.deslize = normalizarAngulo(estado.anguloVitrine - anguloPelaRolagem(estado.progresso));
      estado.giroExtra = 0;
    }
    estado.deslize *= Math.exp(-segundos * 2.5);
    estado.angulo = anguloPelaRolagem(estado.progresso) + estado.deslize + estado.giroExtra;
  }
  estado.estavaParado = parado;
  estado.pecas.carro.rotation.y = estado.angulo;
}

/** Câmera: distância que enquadra o carro; aproxima um pouco no fim.
    Computador e celular deitado: o carro ocupa cerca de 46% da largura da tela. No computador a câmera é fixa
    (quadro 4:3 de inicio/topo-cena.js, o mesmo dos vídeos do giro parado); no celular deitado, vem da largura.
    Celular em pé: cerca de 86% da largura, cabendo (com o reflexo) no espaço reservado para ele; a câmera
    sobe junto com a distância para olhar o carro do mesmo ângulo que no computador. */
function posicionarCamera(estado) {
  const { camera, arranjo, alturaDaTela, alturaDoLugar } = estado.pecas;
  const progresso = estado.progresso;
  const vistaPorUnidade = 2 * Math.tan(0.2618); // altura vista a 1 de distância (campo de visão de 30°)

  if (arranjo === 'empilhado') {
    const pelaLargura = 4.6 / (0.86 * vistaPorUnidade * camera.aspect);
    const pelaAltura = (2.3 * alturaDaTela) / (alturaDoLugar * vistaPorUnidade);
    const distancia = limitar(Math.max(pelaLargura, pelaAltura), 7, 30);
    camera.position.set(
      0,
      0.8 + 0.9 * (distancia / 10.9) * (1 - 0.167 * progresso),
      distancia * (1 - 0.05 * progresso),
    );
  } else {
    const distancia =
      arranjo === 'computador'
        ? enquadramentoDoComputador().distancia
        : limitar(4.3 / (0.46 * vistaPorUnidade * camera.aspect), 7, 14);
    camera.position.set(0, 1.7 - 0.15 * progresso, distancia * (1 - 0.05 * progresso));
  }
  camera.lookAt(0, 0.8, 0);
}

/** Luzes, cores da interface e valores do painel (só quando o progresso ou a atividade mudaram). */
function atualizarCoresEPainel(estado) {
  const { pecas, paleta, progresso, atividade } = estado;
  const avanco = suavizar(0.1, 0.96, progresso); // 0 → valores "antes", 1 → valores "depois"
  const corDaLuz = corDaEtapa(paleta.luz, progresso);
  const forca = 0.1 + 0.9 * atividade;

  /* luzes: a principal fica quase branca (o carro mantém a cor real dele);
     a cor da etapa vai para o contraluz, o brilho do chão e o ambiente */
  const corPrincipal = paleta.brancoDaLuz.clone().lerp(corDaLuz, 0.1 * forca);
  pecas.luzPrincipal.color.copy(corPrincipal);
  pecas.luzPrincipal.intensity = limitar(2.4 / luminancia(corPrincipal), 3, 6);
  pecas.luzPrincipal.position.set(
    THREE.MathUtils.lerp(-5, 2, suavizar(0.1, 1, progresso)),
    2.3 + 0.5 * progresso,
    5 - 1.4 * progresso,
  );
  pecas.luzPrincipal.lookAt(0, 0.7, 0);
  const corContraluz = paleta.azulContraluz.clone().lerp(misturarOklab(paleta.azulContraluz, corDaLuz, 0.5), forca);
  pecas.contraluz.color.copy(corContraluz);
  pecas.contraluz.intensity = limitar(1.3 / Math.max(0.05, luminancia(corContraluz)), 3, 9);
  pecas.brilho.material.color
    .copy(paleta.neutra)
    .multiplyScalar(0.25)
    .lerp(corDaLuz.clone().multiplyScalar(0.2 / Math.max(0.08, luminancia(corDaLuz))), forca * 0.4);
  pecas.brilho.material.opacity = 0.3 + 0.25 * atividade;

  /* interface: brilho perolado do carro, tom do ambiente (desenhado no 3D) e cor de destaque (--cor-etapa).
     A cor do CSS anda em 48 degraus ao longo do topo: a diferença não se vê, mas o navegador só redesenha
     textos e painel quando a cor muda de verdade (e não a cada quadro da rolagem). */
  const corDaInterface = corDaEtapa(paleta.interface, progresso);
  const corDoCss = corDaEtapa(paleta.interface, Math.round(progresso * 48) / 48);
  const tom = pecas.tom.material.uniforms;
  pecas.perolado.cor.value
    .copy(paleta.neutra)
    .lerp(corDaInterface.clone().multiplyScalar(0.3 / Math.max(0.12, luminancia(corDaInterface))), forca * 0.5);
  pecas.perolado.forca.value = 0.1 + 0.1 * atividade;
  tom.uCor.value.copy(corDaInterface).convertLinearToSRGB();
  tom.uForca.value = 0.75 * atividade;
  tom.uCobertura.value = atividade; // o chão escurece e clareia aos poucos, junto com o tom (topo-cena.js)
  pecas.tom.visible = atividade > 0.002;
  mudarEstilo(estado.pagina.topo, '--cor-etapa', '#' + corDoCss.getHexString());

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
    estado.pecas.canvas.style.opacity = 1 - saidaSuave * 0.15;
    estado.giro.elemento.style.opacity = 1 - saidaSuave * 0.15; // o vídeo do giro esmaece junto com a cena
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

/** O vídeo do giro parado continua na tela? Vitrine: a página ainda está no começo. Fim: a página está no fim do
    topo (ou depois dele). Com as animações pausadas, o vídeo sai e o carro para. */
function giroContinua(estado, alvo) {
  const nome = estado.giro.ativo;
  const continua =
    estado.pecas.arranjo === 'computador' && !movimentoReduzido() && (nome === 'vitrine' ? alvo < 0.004 : alvo >= 1);
  return continua;
}

/** O vídeo do giro sai e a cena 3D assume no ângulo exato em que o vídeo parou. */
function voltarParaCena(estado) {
  const nome = estado.giro.ativo;
  const angulo = anguloDoQuadro(nome, sairDoGiro(estado.giro));
  estado.pecas.reflexo.redesenhar = true; // o reflexo guardado é de antes do vídeo, com o carro em outro ângulo
  if (nome === 'vitrine') {
    estado.anguloVitrine = angulo;
  } else {
    estado.giroExtra = angulo;
    estado.deslize = 0;
    estado.velocidadeGiro = velocidadeDoGiro();
  }
}

/** Com o carro girando parado (no começo, já sem o efeito da rolagem; no fim, já na velocidade final), prepara a
    troca da cena 3D pelo vídeo do giro (topo-giro.js). Os vídeos só são baixados no computador, depois do carro 3D.
    O vídeo entra aos poucos por cima da cena 3D, que continua desenhando, no mesmo ângulo, até ele cobrir tudo.
    Com as animações pausadas, o carro não gira sozinho: nada de vídeo (nem de baixar os vídeos). */
function prepararGiroEmVideo(estado, alvo) {
  const { giro, pecas } = estado;
  const pode = pecas.arranjo === 'computador' && pecas.carroPronto && !movimentoReduzido();
  const naVitrine = pode && alvo < 0.004 && estado.progresso < 0.01 && estado.atividade < 0.002;
  const noFim =
    pode &&
    alvo >= 1 &&
    estado.progresso >= 1 &&
    Math.abs(estado.deslize) < 0.003 && // até 0,17° de sobra (o quadro do vídeo já conta com ela)
    Math.abs(estado.velocidadeGiro - velocidadeDoGiro()) < 0.002; // até 1% de diferença de velocidade
  if (pode && !giro.carregando) carregarGiro(giro);
  let entrou = false;
  if (naVitrine) entrou = tentarEntrar(giro, 'vitrine', quadroDaVitrine(estado.anguloVitrine));
  else if (noFim) entrou = tentarEntrar(giro, 'fim', quadroDoFim(estado.giroExtra + estado.deslize));
  else cancelarEntrada(giro);
}

/** Um pedido de quadro do navegador. Com a página parada, desenha no máximo 30 quadros por segundo;
    rolando (ou com o carro ainda alcançando a rolagem), desenha todos (comum/desempenho.js).
    Com o giro parado em vídeo na tela, a cena 3D não desenha nada (fica escondida: no fim do topo o vídeo esmaece um
    pouco, e o último quadro da cena, com o carro em outro ângulo, apareceria por trás dele); só a saída do topo
    acompanha a rolagem. Enquanto o vídeo ainda está aparecendo, a cena continua girando por baixo, junto com ele. */
function desenharQuadro(estado, agora) {
  const alturaRolavel = Math.max(1, estado.pagina.trilho.offsetHeight - innerHeight);
  const alvo = limitar(scrollY / alturaRolavel);
  const noVideo = estado.giro.ativo !== '' && giroContinua(estado, alvo);
  const saindoDoVideo = estado.giro.ativo !== '' && !noVideo;
  const videoAparecendo = noVideo && estado.giro.aparecendo && agora < estado.giro.limiteDaEntrada;

  if (noVideo && !videoAparecendo) {
    if (estado.pecas.canvas.style.visibility !== 'hidden') estado.pecas.canvas.style.visibility = 'hidden';
    atualizarSaida(estado, alturaRolavel); // depois do fim do topo, a rolagem ainda esmaece texto e painel
    atualizarSeta(estado);
  } else if (saindoDoVideo || quadroDaVez(estado.ritmo, agora, Math.abs(alvo - estado.progresso) > 0.0005)) {
    if (saindoDoVideo) voltarParaCena(estado);
    const segundos = limitar((agora - estado.ultimoQuadro) / 1000, 0, 0.05); // tempo desde o último quadro
    estado.ultimoQuadro = agora;
    /* o progresso segue a rolagem nos dois sentidos, suavizado (sem saltos): descer avança, subir retrocede */
    estado.progresso = seguir(estado.progresso, alvo, segundos, 7);
    if (Math.abs(alvo - estado.progresso) < 1e-4) estado.progresso = alvo;
    estado.chegouAoFim = estado.progresso > 0.985;
    const parado = alvo < 0.004 && estado.progresso < 0.01;
    estado.atividade = seguir(estado.atividade, parado ? 0 : 1, segundos, 2.4);

    girarCarro(estado, segundos, parado);
    posicionarCamera(estado);
    escolherEtapa(estado);
    if (
      Math.abs(estado.progresso - estado.ultimoProgresso) > 1e-4 ||
      Math.abs(estado.atividade - estado.ultimaAtividade) > 1e-4
    ) {
      estado.ultimoProgresso = estado.progresso;
      estado.ultimaAtividade = estado.atividade;
      atualizarCoresEPainel(estado);
    }
    atualizarSaida(estado, alturaRolavel);
    atualizarSeta(estado);
    estado.pecas.renderizador.render(estado.pecas.cena, estado.pecas.camera);
    if (saindoDoVideo) {
      // o vídeo sai da frente e a cena reaparece depois de desenhar o quadro novo (no mesmo quadro da tela)
      esconderGiro(estado.giro);
      estado.pecas.canvas.style.visibility = '';
    } else if (!videoAparecendo) {
      prepararGiroEmVideo(estado, alvo);
    }
  }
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
    giro: document.querySelector('.giro-do-carro'), // vídeos do giro parado (computador)
    etiqueta: document.getElementById('etapa-texto'),
  };
  return elementos;
}

/** Liga o topo: textos, painel e a cena 3D (o desenho para quando o topo sai da tela). */
export function iniciarTopo() {
  const conteudo = conteudoDoTopo();
  const agora = performance.now();
  // ritmo dos quadros e resolução que se adapta ao aparelho (a função abaixo só é chamada depois, com o estado pronto)
  const ritmo = criarRitmo((valor) => mudarResolucao(estado.pecas, valor));
  const estado = {
    conteudo,
    ritmo,
    pagina: elementosDoTopo(),
    titulos: criarFrases(document.getElementById('titulo-topo'), conteudo.titulos),
    subtitulos: criarFrases(document.getElementById('subtitulo-topo'), conteudo.subtitulos),
    linhasDoPainel: criarLinhasDoPainel(conteudo.painel),
    pecas: criarCenaDoTopo(ritmo.resolucao),
    giro: null, // giro parado em vídeo (logo abaixo)
    paleta: paletaDoTopo(),
    etapaAtual: 0,
    progresso: 0, // 0 a 1, segue a rolagem com suavidade
    atividade: 0, // 0 = vitrine (página parada no começo), 1 = rolando
    anguloVitrine: 0.75, // giro lento enquanto ninguém rola
    deslize: 0, // diferença que some aos poucos ao sair da vitrine (evita salto)
    giroExtra: 0, // giro que continua depois do fim da animação
    velocidadeGiro: 0,
    angulo: 0.75,
    estavaParado: true,
    chegouAoFim: false,
    legendaAtual: -1,
    ultimoQuadro: agora,
    // últimos valores aplicados (só mexe na página quando algo mudou)
    ultimoProgresso: -1,
    ultimaAtividade: -1,
    ultimaSaida: -1,
    ultimaSeta: -1,
  };

  try {
    history.scrollRestoration = 'manual'; // ao recarregar, volta ao começo (a animação depende da rolagem)
  } catch {
    // navegador antigo sem essa opção: segue normalmente
  }
  scrollTo(0, 0);
  estado.giro = criarGiroEmVideo(estado.pagina.giro);
  medirFrases(document.getElementById('titulo-topo'), estado.titulos);
  medirFrases(document.getElementById('subtitulo-topo'), estado.subtitulos);
  estado.pecas.renderizador.setAnimationLoop((tempo) => desenharQuadro(estado, tempo));
  // fora da tela, o topo para de desenhar (e volta de onde parou quando reaparece)
  observarVisibilidade(estado.pagina.topo, (visivel) => {
    estado.ultimoQuadro = performance.now();
    pausarGiro(estado.giro, !visivel);
    estado.pecas.renderizador.setAnimationLoop(visivel ? (tempo) => desenharQuadro(estado, tempo) : null);
  });
}
