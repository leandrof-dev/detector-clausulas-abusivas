/* Giro parado do carro em vídeo (só no arranjo "computador"). Com a página parada no começo (vitrine) ou depois da
   etapa verde (fim), o carro gira num vídeo gravado da própria cena 3D e a cena 3D para de desenhar: o notebook
   descansa enquanto a pessoa lê. Ao rolar, a cena 3D volta no ângulo exato em que o vídeo estava.
   Cada vídeo (static/videos/topo) é uma volta inteira em 1080 quadros a 30 por segundo: 36 s por volta, a mesma
   velocidade do giro da cena 3D. Ângulos: na vitrine, o quadro k é o ângulo 0,75 − 2πk/1080; no fim, o quadro k é
   o giro extra 2πk/1080 (somado ao ângulo final da rolagem). */

/** Quadros e quadros por segundo dos vídeos de giro (iguais aos da gravação). */
function giro() {
  const valores = { quadros: 1080, porSegundo: 30 };
  return valores;
}

/** Velocidade do giro parado, em radianos por segundo (a cena 3D gira nela também). Ex.: velocidadeDoGiro() → 0.1745 */
export function velocidadeDoGiro() {
  const { quadros, porSegundo } = giro();
  const velocidade = (2 * Math.PI * porSegundo) / quadros;
  return velocidade;
}

/** Quadro (com fração) do vídeo da vitrine para um ângulo do carro. Ex.: quadroDaVitrine(0.75) → 0 */
export function quadroDaVitrine(angulo) {
  const { quadros } = giro();
  const quadro = (((((0.75 - angulo) / (2 * Math.PI)) * quadros) % quadros) + quadros) % quadros;
  return quadro;
}

/** Quadro (com fração) do vídeo do fim para o giro extra da cena. Ex.: quadroDoFim(Math.PI) → 540 */
export function quadroDoFim(giroExtra) {
  const { quadros } = giro();
  const quadro = ((((giroExtra / (2 * Math.PI)) * quadros) % quadros) + quadros) % quadros;
  return quadro;
}

/** Ângulo da vitrine e giro extra do fim para um quadro do vídeo (o caminho de volta das duas funções acima). */
export function anguloDoQuadro(nome, quadro) {
  const { quadros } = giro();
  const volta = (2 * Math.PI * quadro) / quadros;
  const angulo = nome === 'vitrine' ? 0.75 - volta : volta;
  return angulo;
}

/** Quadro que o vídeo está mostrando (de 0 a 1079). */
function quadroAtual(video) {
  const { quadros, porSegundo } = giro();
  const quadro = Math.round(video.currentTime * porSegundo - 0.5);
  const dentro = ((quadro % quadros) + quadros) % quadros;
  return dentro;
}

/** Leva o vídeo parado a um quadro exato. */
function irParaQuadro(video, quadro) {
  video.currentTime = (quadro + 0.5) / giro().porSegundo;
}

/** Faz o navegador preparar os quadros de um vídeo que só tem os dados básicos: o Safari (iPad) não carrega os
    quadros sozinho, só depois de um play(). Pausa na mesma hora, então nada se mexe (o vídeo ainda está escondido). */
function acordarVideo(video) {
  if (video.readyState === HTMLMediaElement.HAVE_METADATA) {
    video.play().catch(() => {}); // sem toque da pessoa, o modo de economia de energia recusa
    video.pause();
  }
}

/** Baixa um vídeo de giro inteiro, deixa no quadro 0 e o marca pronto. Se o giro for desligado no meio, para. */
async function carregarVideo(giroEmVideo, nome) {
  const sequencia = giroEmVideo.sequencias[nome];
  const resposta = await fetch(`/static/videos/topo/computador-${nome}.mp4`);
  if (!resposta.ok) throw new Error(`Vídeo do giro não encontrado (${resposta.status}): ${nome}`);
  const arquivo = await resposta.blob();
  if (!giroEmVideo.desligado) {
    sequencia.url = URL.createObjectURL(arquivo);
    const carregou = new Promise((pronto, erro) => {
      sequencia.video.addEventListener('loadeddata', pronto, { once: true });
      sequencia.video.addEventListener('error', erro, { once: true });
    });
    sequencia.video.preload = 'auto'; // o HTML diz "none" (o Safari e o Firefox obedecem); o arquivo já está na memória
    sequencia.video.src = sequencia.url;
    await carregou;
    irParaQuadro(sequencia.video, 0);
    sequencia.pronto = true;
  }
}

/** Carrega a vitrine e depois o fim (em segundo plano: a cena 3D já está girando enquanto isso). Enquanto algum
    vídeo não preparou os quadros, cada toque na tela tenta de novo (modo de economia de energia do iPad). */
export async function carregarGiro(giroEmVideo) {
  const eventos = ['touchstart', 'touchend', 'click', 'keydown'];
  const acordar = () => Object.values(giroEmVideo.sequencias).forEach((sequencia) => acordarVideo(sequencia.video));
  giroEmVideo.carregando = true;
  eventos.forEach((evento) => window.addEventListener(evento, acordar, { passive: true }));
  try {
    await carregarVideo(giroEmVideo, 'vitrine');
    if (!giroEmVideo.desligado) await carregarVideo(giroEmVideo, 'fim');
  } catch (erro) {
    console.error(erro); // sem os vídeos, a cena 3D continua girando sozinha (como antes)
  } finally {
    eventos.forEach((evento) => window.removeEventListener(evento, acordar));
  }
}

/** Prepara a troca da cena 3D pelo vídeo e a faz no momento certo. Como o vídeo leva um tempinho para chegar a um
    quadro, ele espera parado um pouco à frente de onde a cena está; quando a cena chega nesse quadro, o vídeo
    aparece e começa a tocar dali (sem salto). Devolve true no quadro em que o vídeo assumiu. */
export function tentarEntrar(giroEmVideo, nome, quadroDaCena) {
  const { quadros } = giro();
  const sequencia = giroEmVideo.sequencias[nome];
  const entrada = giroEmVideo.entrada;
  let entrou = false;
  if (sequencia.pronto && (!entrada || entrada.nome !== nome)) {
    giroEmVideo.entrada = { nome, quadro: (Math.floor(quadroDaCena) + 15) % quadros, margem: 15 };
    irParaQuadro(sequencia.video, giroEmVideo.entrada.quadro);
  } else if (sequencia.pronto && !sequencia.video.seeking) {
    const falta = (entrada.quadro - quadroDaCena + quadros) % quadros; // quadros até a cena chegar (perto de 1080: passou)
    if (falta > quadros / 2 && quadros - falta > 2) {
      entrada.margem += 15; // o vídeo demorou e a cena passou do ponto: espera mais à frente
      entrada.quadro = (Math.floor(quadroDaCena) + entrada.margem) % quadros;
      irParaQuadro(sequencia.video, entrada.quadro);
    } else if (falta < 1 || falta > quadros / 2) {
      sequencia.video.classList.add('visivel'); // aparece aos poucos, em 0,5 s (inicio.css)
      sequencia.video.play().catch(() => {}); // se o navegador recusar, o vídeo fica parado nesse quadro
      giroEmVideo.ativo = nome;
      giroEmVideo.entrada = null;
      giroEmVideo.aparecendo = true;
      giroEmVideo.limiteDaEntrada = performance.now() + 2000; // se o fim da transição não chegar, para de esperar
      entrou = true;
    }
  }
  return entrou;
}

/** Desiste de uma troca em preparo (a página voltou a mexer antes de o vídeo assumir). */
export function cancelarEntrada(giroEmVideo) {
  giroEmVideo.entrada = null;
}

/** Pausa o vídeo que está na tela e devolve o quadro em que ele parou: a cena 3D assume nesse ângulo e, depois de
    desenhar o primeiro quadro, esconderGiro tira o vídeo da frente. */
export function sairDoGiro(giroEmVideo) {
  const video = giroEmVideo.sequencias[giroEmVideo.ativo].video;
  video.pause();
  const quadro = quadroAtual(video);
  giroEmVideo.ativo = '';
  giroEmVideo.aparecendo = false;
  return quadro;
}

/** Tira os vídeos da frente na hora (a cena 3D já desenhou o quadro dela por baixo). */
export function esconderGiro(giroEmVideo) {
  Object.values(giroEmVideo.sequencias).forEach((sequencia) => sequencia.video.classList.remove('visivel'));
}

/** Pausa o vídeo na tela quando o topo sai da tela e volta a tocar quando ele reaparece. */
export function pausarGiro(giroEmVideo, pausar) {
  if (giroEmVideo.ativo) {
    const video = giroEmVideo.sequencias[giroEmVideo.ativo].video;
    if (pausar) video.pause();
    else video.play().catch(() => {});
  }
}

/** Monta o giro em vídeo nos vídeos de `elemento` (.giro-do-carro). Os vídeos só são baixados por carregarGiro. */
export function criarGiroEmVideo(elemento) {
  const giroEmVideo = {
    elemento,
    sequencias: {},
    ativo: '', // '', 'vitrine' ou 'fim': qual vídeo está na tela no lugar da cena 3D
    entrada: null, // troca em preparo: { nome, quadro, margem }
    aparecendo: false, // o vídeo que acabou de entrar ainda está aparecendo por cima da cena 3D (até o fim da transição)
    limiteDaEntrada: 0,
    carregando: false,
    desligado: false,
  };
  elemento.querySelectorAll('video').forEach((video) => {
    video.muted = true; // vídeo sem som: o navegador deixa tocar sozinho
    video.addEventListener('loadedmetadata', () => acordarVideo(video)); // no Safari, prepara os quadros
    video.addEventListener('transitionend', () => {
      giroEmVideo.aparecendo = false; // o vídeo terminou de aparecer: a cena 3D por baixo já pode descansar
    });
    giroEmVideo.sequencias[video.dataset.giro] = { video, pronto: false, url: '' };
  });
  return giroEmVideo;
}
