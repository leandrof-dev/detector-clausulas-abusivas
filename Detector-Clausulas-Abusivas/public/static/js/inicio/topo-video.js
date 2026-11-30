/* Carro do topo em vídeo: três vídeos gravados da cena 3D do carro (pasta static/videos/topo), um por vez na tela.
   - vitrine: uma volta completa, girando enquanto a página está parada no começo;
   - rolagem: amarrado à rolagem (descer avança, subir volta, parar pausa);
   - fim: uma volta completa, girando depois da etapa verde.
   Ao começar a rolar (ou ao subir de volta do fim), o carro sai do giro e vira pelo caminho mais curto até a
   posição em que o vídeo da rolagem começa (ou termina), como fazia a cena 3D. Cada vídeo parado fica esperando
   no quadro da troca, então trocar de vídeo é só mostrar um e esconder o outro, sem salto.
   Duas versões: "computador" (16:9, carro à direita) e "celular" (carro no centro, bordas que somem no fundo). */
import { movimentoReduzido, seguir, suavizar } from '../comum/utilidades.js';

/** Quadros e quadros por segundo de cada vídeo (iguais aos da gravação). */
function sequencias() {
  const lista = {
    vitrine: { quadros: 360, porSegundo: 20 },
    rolagem: { quadros: 360, porSegundo: 30 },
    fim: { quadros: 360, porSegundo: 20 },
  };
  return lista;
}

/** Posição no vídeo da rolagem (0 a 1) para um progresso de 0 a 1: o vídeo tem mais quadros onde o carro gira
    mais rápido (a mesma conta usada na gravação). Ex.: posicaoNoVideo(0.5) → 0.5 */
function posicaoNoVideo(progresso) {
  const posicao = 0.7 * suavizar(0, 1, progresso) + 0.3 * progresso;
  return posicao;
}

/** Versão dos vídeos para o arranjo do topo (variável --arranjo do CSS). Ex.: "computador" ou "celular" */
export function varianteDoTopo(elemento) {
  const arranjo = getComputedStyle(elemento.parentElement).getPropertyValue('--arranjo').trim();
  const variante = arranjo === 'computador' || arranjo === '' ? 'computador' : 'celular';
  return variante;
}

/** Pede um quadro exato do vídeo. Se o vídeo ainda está indo para outro quadro, guarda o pedido e só vai para
    o último pedido quando terminar (pedidos acumulados travariam o vídeo, principalmente no iPhone). */
function irParaQuadro(sequencia, quadro) {
  sequencia.pedido = quadro;
  if (sequencia.pronto && !sequencia.video.seeking && sequencia.mostrando !== quadro) {
    sequencia.mostrando = quadro;
    sequencia.video.currentTime = (quadro + 0.5) / sequencia.porSegundo;
  }
}

/** Quadro que o vídeo está mostrando agora (de 0 a quadros − 1). */
function quadroAtual(sequencia) {
  const quadro = Math.round(sequencia.video.currentTime * sequencia.porSegundo - 0.5);
  const dentro = ((quadro % sequencia.quadros) + sequencia.quadros) % sequencia.quadros;
  return dentro;
}

/** Faz o navegador preparar os quadros de um vídeo que só tem os dados básicos (duração e tamanho): o Safari do
    iPhone não carrega os quadros sozinho, só depois de um play(). Pausa na mesma hora, então nada se mexe (o vídeo
    ainda está escondido). Ex.: acordarVideo(video) */
function acordarVideo(video) {
  if (video.readyState === HTMLMediaElement.HAVE_METADATA) {
    video.play().catch(() => {}); // sem toque da pessoa, o modo de economia de energia do iPhone recusa
    video.pause();
  }
}

/** Enquanto algum vídeo não carregou, cada toque na tela (ou clique, ou tecla) tenta acordá-lo de novo: no modo de
    economia de energia, o iPhone só deixa preparar um vídeo durante um toque da pessoa. Se o vídeo nem recebeu os
    dados básicos, recomeça o carregamento uma vez, já com o toque. Devolve a função que para. */
function acordarNosToques(tocador) {
  const eventos = ['touchstart', 'touchend', 'click', 'keydown'];
  const acordarPendentes = () => {
    Object.values(tocador.sequencias).forEach((sequencia) => {
      const semDados = sequencia.url && sequencia.video.readyState === HTMLMediaElement.HAVE_NOTHING;
      if (semDados && !sequencia.recarregado) {
        sequencia.recarregado = true;
        sequencia.video.load();
      } else if (!sequencia.pronto) {
        acordarVideo(sequencia.video);
      }
    });
  };
  eventos.forEach((evento) => window.addEventListener(evento, acordarPendentes, { passive: true }));
  const parar = () => eventos.forEach((evento) => window.removeEventListener(evento, acordarPendentes));
  return parar;
}

/** Toca um vídeo de volta completa (com "reduzir movimento" ligado no sistema, fica parado). */
function tocar(sequencia) {
  if (sequencia.pronto && !movimentoReduzido()) {
    sequencia.video.play().catch(() => {}); // o navegador pode recusar tocar antes de a pessoa tocar na página
  }
}

/** Mostra só o vídeo pedido (os outros ficam escondidos, parados no quadro da troca). */
function mostrar(tocador, nome) {
  Object.entries(tocador.sequencias).forEach(([outro, sequencia]) => {
    sequencia.video.classList.toggle('visivel', outro === nome && sequencia.pronto);
  });
}

/** Começa a volta de um vídeo de giro até o quadro da troca (0 ou o último + 1, que é o mesmo lugar), pelo lado
    mais perto. */
function comecarVolta(tocador, nome, proximoModo) {
  const sequencia = tocador.sequencias[nome];
  const atual = quadroAtual(sequencia);
  sequencia.video.pause();
  sequencia.mostrando = atual;
  sequencia.pedido = atual;
  tocador.volta = { nome, posicao: atual, alvo: atual < sequencia.quadros / 2 ? 0 : sequencia.quadros };
  tocador.modo = proximoModo;
}

/** Avança a volta em direção ao quadro da troca: rápido no começo e devagar no fim (como a cena 3D), com uma
    velocidade mínima para sempre terminar. Devolve true quando chegou. */
function avancarVolta(tocador, segundos) {
  const volta = tocador.volta;
  const sequencia = tocador.sequencias[volta.nome];
  const falta = volta.alvo - volta.posicao;
  const passo = movimentoReduzido()
    ? Math.abs(falta)
    : Math.max(Math.abs(falta) * (1 - Math.exp(-segundos * 4)), 90 * segundos);
  volta.posicao += Math.sign(falta) * Math.min(Math.abs(falta), passo);
  irParaQuadro(sequencia, ((Math.round(volta.posicao) % sequencia.quadros) + sequencia.quadros) % sequencia.quadros);
  const chegou = Math.abs(volta.alvo - volta.posicao) < 0.5;
  return chegou;
}

/** Modo "vitrine": girando parado no topo. Ao começar a rolar, vira até a posição inicial da rolagem. */
function atualizarVitrine(tocador, parado) {
  const { vitrine, rolagem } = tocador.sequencias;
  if (!parado) {
    if (vitrine.pronto) {
      comecarVolta(tocador, 'vitrine', 'para-rolagem');
    } else if (rolagem.pronto) {
      tocador.modo = 'rolagem'; // sem o vídeo da vitrine, a imagem parada já mostra a posição inicial
      mostrar(tocador, 'rolagem');
    }
  }
}

/** Modo "para-rolagem": a vitrine vira até a posição inicial; chegando lá, o vídeo da rolagem assume. */
function atualizarIdaParaRolagem(tocador, parado, segundos) {
  const { vitrine, rolagem } = tocador.sequencias;
  if (parado) {
    tocador.modo = 'vitrine'; // voltou ao topo antes de terminar a volta: continua girando dali
    tocar(vitrine);
  } else if (avancarVolta(tocador, segundos) && rolagem.pronto) {
    tocador.modo = 'rolagem';
    tocador.progressoDoVideo = 0;
    mostrar(tocador, 'rolagem');
  }
}

/** Modo "rolagem": o vídeo segue a rolagem. No começo (parado) volta para a vitrine; no fim, entra no giro final. */
function atualizarRolagem(tocador, progresso, parado, noFim, segundos) {
  const { vitrine, rolagem, fim } = tocador.sequencias;
  tocador.progressoDoVideo = seguir(tocador.progressoDoVideo, progresso, segundos, 9);
  if (Math.abs(progresso - tocador.progressoDoVideo) < 1e-4) tocador.progressoDoVideo = progresso;
  irParaQuadro(rolagem, Math.round(posicaoNoVideo(tocador.progressoDoVideo) * (rolagem.quadros - 1)));
  if (parado && tocador.progressoDoVideo < 0.003 && vitrine.pronto) {
    tocador.modo = 'vitrine';
    mostrar(tocador, 'vitrine');
    tocar(vitrine);
  } else if (noFim && tocador.progressoDoVideo > 0.997 && fim.pronto) {
    tocador.modo = 'fim';
    tocador.velocidade = 0.15; // o giro final começa devagar e acelera, como na cena 3D
    fim.video.playbackRate = tocador.velocidade;
    mostrar(tocador, 'fim');
    tocar(fim);
  }
}

/** Modo "fim": girando depois da etapa verde. Ao subir, vira até a posição final da rolagem. */
function atualizarFim(tocador, noFim, segundos) {
  const fim = tocador.sequencias.fim;
  if (noFim) {
    tocador.velocidade += (1 - tocador.velocidade) * (1 - Math.exp(-segundos * 1.6));
    if (Math.abs(fim.video.playbackRate - tocador.velocidade) > 0.01) fim.video.playbackRate = tocador.velocidade;
  } else {
    comecarVolta(tocador, 'fim', 'saindo-do-fim');
  }
}

/** Modo "saindo-do-fim": o giro final vira até a posição final da rolagem; chegando lá, a rolagem assume. */
function atualizarSaidaDoFim(tocador, noFim, segundos) {
  if (noFim) {
    tocador.modo = 'fim'; // desceu de novo antes de terminar a volta: continua girando dali
    tocar(tocador.sequencias.fim);
  } else if (avancarVolta(tocador, segundos)) {
    tocador.modo = 'rolagem';
    tocador.progressoDoVideo = 1;
    mostrar(tocador, 'rolagem');
  }
}

/** Atualiza o carro para este quadro da animação do topo. Devolve true enquanto ainda há movimento para
    acompanhar (quando devolve false, o topo pode parar de pedir quadros: os vídeos de giro tocam sozinhos). */
export function atualizarTocador(tocador, { progresso, parado, noFim, segundos }) {
  const modo = tocador.modo;
  if (modo === 'vitrine') atualizarVitrine(tocador, parado);
  else if (modo === 'para-rolagem') atualizarIdaParaRolagem(tocador, parado, segundos);
  else if (modo === 'rolagem') atualizarRolagem(tocador, progresso, parado, noFim, segundos);
  else if (modo === 'fim') atualizarFim(tocador, noFim, segundos);
  else atualizarSaidaDoFim(tocador, noFim, segundos);
  const emMovimento =
    tocador.modo !== modo ||
    tocador.modo === 'para-rolagem' ||
    tocador.modo === 'saindo-do-fim' ||
    (tocador.modo === 'rolagem' && tocador.progressoDoVideo !== progresso) ||
    (tocador.modo === 'fim' && tocador.velocidade < 0.99);
  return emMovimento;
}

/** Pausa os giros quando o topo sai da tela e volta a tocar quando ele reaparece. */
export function pausarTocador(tocador, pausar) {
  const { vitrine, fim } = tocador.sequencias;
  if (pausar) {
    vitrine.video.pause();
    fim.video.pause();
  } else if (tocador.modo === 'vitrine') {
    tocar(vitrine);
  } else if (tocador.modo === 'fim') {
    tocar(fim);
  }
}

/** Baixa um vídeo inteiro antes de usar (pular de quadro em quadro só fica suave com o arquivo todo na memória)
    e o deixa parado no quadro da troca. Se o tocador for desligado no meio (troca de versão), não mexe mais no
    vídeo, que já é do tocador novo. */
async function carregarVideo(tocador, nome) {
  const sequencia = tocador.sequencias[nome];
  const resposta = await fetch(`/static/videos/topo/${tocador.variante}-${nome}.mp4`);
  if (!resposta.ok) throw new Error(`Vídeo do topo não encontrado (${resposta.status}): ${nome}`);
  const arquivo = await resposta.blob();
  if (!tocador.desligado) {
    sequencia.url = URL.createObjectURL(arquivo);
    const carregou = new Promise((pronto, erro) => {
      sequencia.video.addEventListener('loadeddata', pronto, { once: true });
      sequencia.video.addEventListener('error', erro, { once: true });
    });
    sequencia.video.preload = 'auto'; // o HTML diz "none" (o Safari e o Firefox obedecem); o arquivo já está na memória
    sequencia.video.src = sequencia.url;
    await carregou;
  }
  if (!tocador.desligado) {
    sequencia.pronto = true;
    sequencia.mostrando = -1;
    irParaQuadro(
      sequencia,
      nome === 'rolagem' ? Math.round(posicaoNoVideo(tocador.progressoDoVideo) * (sequencia.quadros - 1)) : 0,
    );
  }
}

/** Carrega os vídeos na ordem em que aparecem (vitrine, rolagem, fim) e avisa o topo a cada um que fica pronto. */
async function carregarTudo(tocador) {
  try {
    for (const nome of ['vitrine', 'rolagem', 'fim']) {
      await carregarVideo(tocador, nome);
      if (tocador.desligado) break;
      if (tocador.modo === nome) {
        mostrar(tocador, nome);
        if (nome !== 'rolagem') tocar(tocador.sequencias[nome]); // o vídeo da rolagem nunca toca sozinho
      }
      tocador.aoMudar();
    }
  } catch (erro) {
    console.error(erro); // sem os vídeos, a imagem parada do carro continua aparecendo
  } finally {
    tocador.pararDeAcordar();
  }
}

/** Monta o tocador nos vídeos de `elemento` (.lugar-do-carro). `aoMudar` é chamada quando um vídeo fica pronto. */
export function criarTocadorDoTopo(elemento, aoMudar) {
  const configuracao = sequencias();
  const tocador = {
    elemento,
    variante: varianteDoTopo(elemento),
    sequencias: {},
    modo: 'vitrine', // vitrine · para-rolagem · rolagem · fim · saindo-do-fim
    progressoDoVideo: 0,
    volta: null,
    velocidade: 1,
    desligado: false,
    aoMudar,
  };
  elemento.querySelectorAll('video').forEach((video) => {
    const nome = video.dataset.sequencia;
    const sequencia = {
      video,
      ...configuracao[nome],
      pronto: false,
      pedido: 0,
      mostrando: -1,
      url: '',
      recarregado: false,
    };
    video.muted = true; // vídeo sem som: o navegador deixa tocar sozinho
    video.addEventListener('seeked', () => {
      if (sequencia.pedido !== sequencia.mostrando) irParaQuadro(sequencia, sequencia.pedido);
    });
    video.addEventListener('loadedmetadata', () => {
      if (!tocador.desligado && !sequencia.pronto) acordarVideo(video); // no iPhone, prepara os quadros
    });
    tocador.sequencias[nome] = sequencia;
  });
  tocador.pararDeAcordar = acordarNosToques(tocador);
  carregarTudo(tocador);
  return tocador;
}

/** Desliga o tocador (ao trocar de versão, por exemplo ao girar o tablet) e libera a memória dos vídeos. */
export function desligarTocador(tocador) {
  tocador.desligado = true;
  tocador.pararDeAcordar();
  Object.values(tocador.sequencias).forEach((sequencia) => {
    sequencia.pronto = false; // os pedidos de quadro que ainda chegarem deste tocador não mexem mais no vídeo
    sequencia.video.pause();
    sequencia.video.classList.remove('visivel');
    sequencia.video.removeAttribute('src');
    sequencia.video.load();
    if (sequencia.url) URL.revokeObjectURL(sequencia.url);
  });
}
