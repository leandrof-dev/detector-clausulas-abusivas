/* Carro do topo em vídeo: três vídeos gravados da cena 3D do carro (pasta static/videos/topo), um por vez na tela.
   - vitrine: uma volta completa, girando enquanto a página está parada no começo;
   - rolagem: amarrado à rolagem (descer avança, subir volta, parar pausa);
   - fim: uma volta completa, girando depois da etapa verde.
   Fluidez: descendo, o vídeo da rolagem TOCA para frente, na velocidade da rolagem (tocando, o navegador mostra
   todos os quadros em sequência, sem o custo de pular de quadro em quadro); subindo, pula de quadro em quadro
   (vídeo não toca de trás para frente). Um salto grande (subir a página inteira de uma vez, por exemplo) passa
   com uma transição suave em vez de girar o carro às pressas.
   Ao começar a rolar (ou ao subir de volta do fim), o carro sai do giro e vira pelo caminho mais curto até a
   posição em que o vídeo da rolagem começa (ou termina), como fazia a cena 3D: para frente tocando, para trás
   pulando de quadro. Cada vídeo parado fica esperando no quadro da troca, então trocar de vídeo é só mostrar um
   e esconder o outro, sem salto.
   Duas versões: "computador" (16:9, carro à direita) e "celular" (carro no centro, bordas que somem no fundo). */
import { limitar, movimentoReduzido, seguir, suavizar } from '../comum/utilidades.js';

/** Quadros e quadros por segundo de cada vídeo (iguais aos da gravação). */
function sequencias() {
  const lista = {
    vitrine: { quadros: 1080, porSegundo: 30 }, // uma volta em 36 s, como a cena 3D
    rolagem: { quadros: 1078, porSegundo: 30 },
    fim: { quadros: 1080, porSegundo: 30 },
  };
  return lista;
}

/** Números do movimento (em quadros e segundos): quando tocar, quão rápido alcançar e quando usar a transição. */
function ajustes() {
  const valores = {
    tocarAcimaDe: 2.5, // a partir dessa distância à frente, o vídeo toca em vez de pular de quadro
    pararAbaixoDe: 1, // perto assim do alvo, para de tocar e acerta o quadro exato
    alcance: 0.09, // tempo para alcançar a rolagem tocando (quanto menor, mais colado na rolagem)
    alcanceDaVolta: 0.22, // o mesmo, ao virar até a posição de troca
    taxaMinima: 0.6, // velocidade mínima tocando (vezes a normal)
    taxaMaxima: 12, // velocidade máxima tocando
    velocidadeMinima: 40, // quadros por segundo, no mínimo, até parar (o carro não fica se arrastando no fim)
    salto: 220, // distância (~90° de giro) até a página a partir da qual o carro passa com uma transição
    saltoParaTras: 120, // o mesmo subindo (~50°): para trás o vídeo só pula de quadro, e pulos grandes aparecem
    mudancaNoSalto: 30, // durante a transição, se a página andar mais que isso, o pulo muda de destino
    duracaoDoSalto: 0.7, // segundos, no máximo, com a foto por cima esperando a rolagem assentar
  };
  return valores;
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

/** Aproxima `valor` de `alvo` como a cena 3D (rápido no começo, suave no fim), mas com uma velocidade mínima por
    segundo, para não se arrastar no fim. Ex.: aproximar(0, 1, 0.016, 0.04) → 0.106 */
function aproximar(valor, alvo, segundos, minimo) {
  const suave = seguir(valor, alvo, segundos, 8);
  const passo = Math.max(Math.abs(suave - valor), minimo * segundos);
  const novo = valor + Math.sign(alvo - valor) * Math.min(Math.abs(alvo - valor), passo);
  return novo;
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

/** Posição que o vídeo está mostrando agora, em quadros (com fração enquanto toca). */
function posicaoAtual(sequencia) {
  const posicao = sequencia.video.currentTime * sequencia.porSegundo - 0.5;
  return posicao;
}

/** Quadro que o vídeo está mostrando agora (de 0 a quadros − 1). */
function quadroAtual(sequencia) {
  const quadro = Math.round(posicaoAtual(sequencia));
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

/** Toca um vídeo para frente. Se o navegador recusar de vez (o modo de economia de energia do iPhone recusa vídeo
    que toca sozinho), marca a sequência para só pular de quadro dali em diante. */
function tocarParaFrente(sequencia) {
  sequencia.video.play().catch((erro) => {
    if (erro && erro.name === 'NotAllowedError') sequencia.semTocar = true;
  });
}

/** Toca um vídeo de volta completa (com "reduzir movimento" ligado no sistema, fica parado). */
function tocar(sequencia) {
  if (sequencia.pronto && !movimentoReduzido()) tocarParaFrente(sequencia);
}

/** Para de tocar e guarda o quadro em que parou (os próximos pulos de quadro partem dele). */
function pararDeTocar(sequencia) {
  sequencia.video.pause();
  sequencia.mostrando = quadroAtual(sequencia);
  sequencia.pedido = sequencia.mostrando;
}

/** Muda a velocidade de um vídeo tocando só quando a diferença vale a pena (mudar a cada quadro à toa pesa). */
function mudarTaxa(video, taxa) {
  if (Math.abs(video.playbackRate - taxa) > taxa * 0.08) video.playbackRate = taxa;
}

/** Mostra só o vídeo pedido (os outros ficam escondidos, parados no quadro da troca). */
function mostrar(tocador, nome) {
  Object.entries(tocador.sequencias).forEach(([outro, sequencia]) => {
    sequencia.video.classList.toggle('visivel', outro === nome && sequencia.pronto);
  });
}

/** Congela a imagem do vídeo numa foto por cima dos vídeos, no mesmo enquadramento que o vídeo tem na tela. */
function fotografar(tocador, video) {
  const foto = tocador.foto;
  const caixa = video.getBoundingClientRect();
  const densidade = Math.min(1.5, devicePixelRatio || 1);
  const largura = Math.max(1, Math.round(caixa.width * densidade));
  const altura = Math.max(1, Math.round(caixa.height * densidade));
  if (video.videoWidth) {
    const cobrir = getComputedStyle(video).objectFit === 'cover';
    const proporcao = [largura / video.videoWidth, altura / video.videoHeight];
    const escala = cobrir ? Math.max(...proporcao) : Math.min(...proporcao);
    const tamanho = [video.videoWidth * escala, video.videoHeight * escala];
    foto.width = largura;
    foto.height = altura;
    foto.getContext('2d').drawImage(video, (largura - tamanho[0]) / 2, (altura - tamanho[1]) / 2, ...tamanho);
    foto.classList.add('na-frente');
  }
}

/** A foto some aos poucos (transição do CSS), revelando o vídeo que já está no lugar certo por baixo. */
function soltarFoto(tocador) {
  tocador.foto.classList.remove('na-frente');
  tocador.saltando = false;
}

/** Começa a volta de um vídeo de giro até o quadro da troca (0, que é o mesmo lugar do último + 1), pelo lado mais
    perto: para frente, tocando cada vez mais rápido; para trás, pulando de quadro. */
function comecarVolta(tocador, nome, proximoModo) {
  const sequencia = tocador.sequencias[nome];
  const video = sequencia.video;
  const posicao = posicaoAtual(sequencia);
  const paraFrente = sequencia.quadros - posicao <= posicao;
  const tocando = paraFrente && !video.paused && !sequencia.semTocar && !movimentoReduzido();
  if (tocando)
    video.loop = false; // toca até o último quadro e para nele (dali, o quadro 0 fecha a volta)
  else pararDeTocar(sequencia);
  tocador.volta = {
    nome,
    tocando,
    posicao: tocando ? posicao : quadroAtual(sequencia),
    alvo: paraFrente ? sequencia.quadros : 0,
    inicio: performance.now(),
    partida: posicao,
    esperado: 0, // quadros que o vídeo deveria ter andado tocando (para saber se o navegador acompanha)
  };
  tocador.modo = proximoModo;
}

/** Desfaz o que a volta mudou no vídeo de giro (volta a repetir sozinho, na velocidade normal). */
function encerrarVolta(tocador) {
  if (tocador.volta) {
    const video = tocador.sequencias[tocador.volta.nome].video;
    video.loop = true;
    video.playbackRate = 1;
    tocador.volta = null;
  }
}

/** Volta tocando: acelera e freia perto do fim, como a cena 3D. Chegando ao último quadro (ou se o navegador não
    acompanhar a velocidade pedida, como alguns celulares), passa a pular de quadro até o quadro da troca. */
function tocarVolta(volta, sequencia, segundos) {
  const { alcanceDaVolta, taxaMaxima, pararAbaixoDe } = ajustes();
  const video = sequencia.video;
  const posicao = posicaoAtual(sequencia);
  const falta = sequencia.quadros - 1 - posicao;
  const decorrido = (performance.now() - volta.inicio) / 1000;
  const naoAcompanha = decorrido > 0.25 && posicao - volta.partida < volta.esperado * 0.5;
  if (video.ended || video.paused || falta <= pararAbaixoDe || naoAcompanha || sequencia.semTocar) {
    pararDeTocar(sequencia);
    volta.tocando = false;
    volta.posicao = posicao;
  } else {
    const taxa = limitar(falta / (sequencia.porSegundo * alcanceDaVolta), 1, taxaMaxima);
    mudarTaxa(video, taxa);
    volta.esperado += video.playbackRate * sequencia.porSegundo * segundos;
  }
}

/** Avança a volta até o quadro da troca. Pulando de quadro: rápido no começo e devagar no fim, com uma velocidade
    mínima para sempre terminar. Devolve true quando chegou e o quadro da troca já está na tela. */
function avancarVolta(tocador, segundos) {
  const volta = tocador.volta;
  const sequencia = tocador.sequencias[volta.nome];
  if (volta.tocando) tocarVolta(volta, sequencia, segundos);
  if (!volta.tocando) {
    const falta = volta.alvo - volta.posicao;
    const passo = movimentoReduzido()
      ? Math.abs(falta)
      : Math.max(Math.abs(falta) * (1 - Math.exp(-segundos * 4)), 270 * segundos);
    volta.posicao += Math.sign(falta) * Math.min(Math.abs(falta), passo);
    irParaQuadro(sequencia, ((Math.round(volta.posicao) % sequencia.quadros) + sequencia.quadros) % sequencia.quadros);
  }
  const chegou =
    !volta.tocando &&
    Math.abs(volta.alvo - volta.posicao) < 0.5 &&
    !sequencia.video.seeking &&
    sequencia.mostrando === sequencia.pedido;
  return chegou;
}

/** Começa um salto: a rolagem vai num pulo só para onde a página está agora; quando o quadro chegar, a foto some e
    o carro volta a acompanhar a rolagem normalmente. */
function comecarSalto(tocador, alvo) {
  const ultimo = tocador.sequencias.rolagem.quadros - 1;
  tocador.saltando = true;
  tocador.inicioDoSalto = performance.now();
  tocador.progressoDoVideo = alvo;
  tocador.quadroDoSalto = Math.round(posicaoNoVideo(alvo) * ultimo);
}

/** Passa de um vídeo de giro para a rolagem com uma transição: congela a imagem numa foto por cima, põe a rolagem
    por baixo e a foto some quando o quadro certo estiver na tela. O giro, escondido, volta ao quadro da troca. */
function saltarParaRolagem(tocador, de, alvo) {
  const origem = tocador.sequencias[de];
  fotografar(tocador, origem.video);
  encerrarVolta(tocador);
  pararDeTocar(origem);
  irParaQuadro(origem, 0);
  comecarSalto(tocador, alvo);
  tocador.modo = 'rolagem';
  mostrar(tocador, 'rolagem');
}

/** Leva o vídeo da rolagem até `destino` (em quadros): à frente, toca na velocidade certa para alcançar; atrás (ou
    já perto), pula de quadro. Devolve true quando chegou e parou no quadro exato. */
function conduzir(sequencia, destino) {
  const { tocarAcimaDe, pararAbaixoDe, alcance, taxaMinima, taxaMaxima } = ajustes();
  const video = sequencia.video;
  const quadro = Math.round(limitar(destino, 0, sequencia.quadros - 1));
  const diferenca = destino - posicaoAtual(sequencia);
  const podeTocar = !movimentoReduzido() && !sequencia.semTocar;
  const taxa = limitar(diferenca / (sequencia.porSegundo * alcance), taxaMinima, taxaMaxima);
  if (!video.paused) {
    if (diferenca > pararAbaixoDe && podeTocar) mudarTaxa(video, taxa);
    else pararDeTocar(sequencia);
  } else if (diferenca > tocarAcimaDe && podeTocar && !video.seeking) {
    video.playbackRate = taxa;
    tocarParaFrente(sequencia);
  }
  if (video.paused) irParaQuadro(sequencia, quadro);
  const chegou = video.paused && !video.seeking && sequencia.mostrando === quadro;
  return chegou;
}

/** Modo "vitrine": girando parado no topo. Ao começar a rolar, vira até a posição inicial da rolagem (ou, se a
    rolagem já foi longe, passa com a transição direto para lá). */
function atualizarVitrine(tocador, alvo, parado) {
  const { vitrine, rolagem } = tocador.sequencias;
  const destino = posicaoNoVideo(alvo) * (rolagem.quadros - 1);
  if (!parado) {
    if (vitrine.pronto && rolagem.pronto && destino > ajustes().salto) {
      saltarParaRolagem(tocador, 'vitrine', alvo);
    } else if (vitrine.pronto) {
      comecarVolta(tocador, 'vitrine', 'para-rolagem');
    } else if (rolagem.pronto) {
      tocador.modo = 'rolagem'; // sem o vídeo da vitrine, a imagem parada já mostra a posição inicial
      mostrar(tocador, 'rolagem');
    }
  }
}

/** Modo "para-rolagem": a vitrine vira até a posição inicial; chegando lá, o vídeo da rolagem assume. */
function atualizarIdaParaRolagem(tocador, alvo, parado, segundos) {
  const { vitrine, rolagem } = tocador.sequencias;
  const destino = posicaoNoVideo(alvo) * (rolagem.quadros - 1);
  if (parado) {
    encerrarVolta(tocador);
    tocador.modo = 'vitrine'; // voltou ao topo antes de terminar a volta: continua girando dali
    tocar(vitrine);
  } else if (rolagem.pronto && destino > ajustes().salto) {
    saltarParaRolagem(tocador, 'vitrine', alvo);
  } else if (avancarVolta(tocador, segundos) && rolagem.pronto) {
    encerrarVolta(tocador);
    tocador.modo = 'rolagem';
    tocador.progressoDoVideo = 0;
    mostrar(tocador, 'rolagem');
  }
}

/** Modo "rolagem": o vídeo segue a rolagem. No começo (parado) volta para a vitrine; no fim, entra no giro final.
    Se a distância até a rolagem ficar grande demais, passa com a transição. */
function atualizarRolagem(tocador, alvo, parado, noFim, segundos) {
  const { vitrine, rolagem, fim } = tocador.sequencias;
  const { velocidadeMinima, salto, saltoParaTras, mudancaNoSalto, duracaoDoSalto } = ajustes();
  const ultimo = rolagem.quadros - 1;
  const quadroDaPagina = Math.round(posicaoNoVideo(alvo) * ultimo); // onde a página está de verdade
  if (!tocador.saltando) {
    tocador.progressoDoVideo = aproximar(tocador.progressoDoVideo, alvo, segundos, velocidadeMinima / ultimo);
    const distancia = quadroDaPagina - posicaoAtual(rolagem);
    if (distancia > salto || -distancia > saltoParaTras) {
      fotografar(tocador, rolagem.video);
      comecarSalto(tocador, alvo);
    }
  }
  if (tocador.saltando) {
    if (Math.abs(quadroDaPagina - tocador.quadroDoSalto) > mudancaNoSalto) {
      tocador.progressoDoVideo = alvo; // a página continua indo longe: o pulo muda de destino
      tocador.quadroDoSalto = quadroDaPagina;
    }
    if (!rolagem.video.paused) pararDeTocar(rolagem);
    irParaQuadro(rolagem, tocador.quadroDoSalto);
    tocador.rolagemParada = !rolagem.video.seeking && rolagem.mostrando === tocador.quadroDoSalto;
    // a foto sai quando o quadro chegou e a rolagem assentou perto dele (ou, no máximo, depois de duracaoDoSalto)
    const assentou = tocador.rolagemParada && Math.abs(quadroDaPagina - tocador.quadroDoSalto) <= 5;
    if (assentou || performance.now() - tocador.inicioDoSalto > duracaoDoSalto * 1000) soltarFoto(tocador);
  } else {
    tocador.rolagemParada = conduzir(rolagem, posicaoNoVideo(tocador.progressoDoVideo) * ultimo);
  }
  const quadro = rolagem.mostrando;
  const livre = tocador.rolagemParada && !tocador.saltando; // troca de vídeo só sem a foto por cima
  if (parado && livre && quadro === 0 && vitrine.pronto) {
    tocador.modo = 'vitrine';
    mostrar(tocador, 'vitrine');
    tocar(vitrine);
  } else if (noFim && livre && quadro === ultimo && fim.pronto) {
    tocador.modo = 'fim';
    tocador.velocidade = 0.15; // o giro final começa devagar e acelera, como na cena 3D
    fim.video.playbackRate = tocador.velocidade;
    mostrar(tocador, 'fim');
    tocar(fim);
  }
}

/** Modo "fim": girando depois da etapa verde. Ao subir, vira até a posição final da rolagem (ou, se subiu muito
    de uma vez, passa com a transição direto para lá). */
function atualizarFim(tocador, alvo, noFim, segundos) {
  const { fim, rolagem } = tocador.sequencias;
  const ultimo = rolagem.quadros - 1;
  if (noFim) {
    tocador.velocidade += (1 - tocador.velocidade) * (1 - Math.exp(-segundos * 1.6));
    if (Math.abs(fim.video.playbackRate - tocador.velocidade) > 0.01) fim.video.playbackRate = tocador.velocidade;
  } else if (ultimo - posicaoNoVideo(alvo) * ultimo > ajustes().salto) {
    saltarParaRolagem(tocador, 'fim', alvo);
  } else {
    comecarVolta(tocador, 'fim', 'saindo-do-fim');
  }
}

/** Modo "saindo-do-fim": o giro final vira até a posição final da rolagem; chegando lá, a rolagem assume. */
function atualizarSaidaDoFim(tocador, alvo, noFim, segundos) {
  const { fim, rolagem } = tocador.sequencias;
  const ultimo = rolagem.quadros - 1;
  if (noFim) {
    encerrarVolta(tocador);
    tocador.modo = 'fim'; // desceu de novo antes de terminar a volta: continua girando dali
    fim.video.playbackRate = tocador.velocidade;
    tocar(fim);
  } else if (ultimo - posicaoNoVideo(alvo) * ultimo > ajustes().salto) {
    saltarParaRolagem(tocador, 'fim', alvo);
  } else if (avancarVolta(tocador, segundos)) {
    encerrarVolta(tocador);
    tocador.modo = 'rolagem';
    tocador.progressoDoVideo = 1;
    mostrar(tocador, 'rolagem');
  }
}

/** Atualiza o carro para este quadro da animação do topo (`alvo`: onde a rolagem está, de 0 a 1). Devolve true
    enquanto ainda há movimento para acompanhar (quando devolve false, o topo pode parar de pedir quadros: os
    vídeos de giro tocam sozinhos). */
export function atualizarTocador(tocador, { alvo, parado, noFim, segundos }) {
  const modo = tocador.modo;
  if (modo === 'vitrine') atualizarVitrine(tocador, alvo, parado);
  else if (modo === 'para-rolagem') atualizarIdaParaRolagem(tocador, alvo, parado, segundos);
  else if (modo === 'rolagem') atualizarRolagem(tocador, alvo, parado, noFim, segundos);
  else if (modo === 'fim') atualizarFim(tocador, alvo, noFim, segundos);
  else atualizarSaidaDoFim(tocador, alvo, noFim, segundos);
  const emMovimento =
    tocador.modo !== modo ||
    tocador.saltando ||
    tocador.modo === 'para-rolagem' ||
    tocador.modo === 'saindo-do-fim' ||
    (tocador.modo === 'rolagem' && (!tocador.rolagemParada || tocador.progressoDoVideo !== alvo)) ||
    (tocador.modo === 'fim' && tocador.velocidade < 0.99);
  return emMovimento;
}

/** Pausa os vídeos quando o topo sai da tela e volta a tocar os giros quando ele reaparece. */
export function pausarTocador(tocador, pausar) {
  const { vitrine, rolagem, fim } = tocador.sequencias;
  if (pausar) {
    [vitrine, rolagem, fim].forEach((sequencia) => {
      if (!sequencia.video.paused) pararDeTocar(sequencia);
    });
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
        if (nome !== 'rolagem') tocar(tocador.sequencias[nome]); // o vídeo da rolagem só toca para alcançar a rolagem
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
  const foto = document.createElement('canvas'); // imagem congelada usada nas transições
  const tocador = {
    elemento,
    foto,
    variante: varianteDoTopo(elemento),
    sequencias: {},
    modo: 'vitrine', // vitrine · para-rolagem · rolagem · fim · saindo-do-fim
    progressoDoVideo: 0,
    rolagemParada: true,
    saltando: false,
    volta: null,
    velocidade: 1,
    desligado: false,
    aoMudar,
  };
  foto.className = 'foto-do-carro';
  foto.setAttribute('aria-hidden', 'true');
  foto.addEventListener('transitionend', () => {
    if (!foto.classList.contains('na-frente')) foto.width = foto.height = 0; // libera a memória da foto
  });
  elemento.append(foto);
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
      semTocar: false,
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
  tocador.foto.remove();
  encerrarVolta(tocador); // o vídeo de giro volta a repetir sozinho
  Object.values(tocador.sequencias).forEach((sequencia) => {
    sequencia.pronto = false; // os pedidos de quadro que ainda chegarem deste tocador não mexem mais no vídeo
    sequencia.video.pause();
    sequencia.video.playbackRate = 1;
    sequencia.video.classList.remove('visivel');
    sequencia.video.removeAttribute('src');
    sequencia.video.load();
    if (sequencia.url) URL.revokeObjectURL(sequencia.url);
  });
}
