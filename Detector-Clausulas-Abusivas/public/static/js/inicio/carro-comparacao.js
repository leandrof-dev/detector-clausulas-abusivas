/* Seção "Antes × depois": o carro do palco gira no pódio num vídeo gravado da cena 3D (inicio/carro-3d.js), bem mais
   leve que desenhar o 3D o tempo todo (quem trabalha é o decodificador de vídeo do aparelho). Cada vídeo
   (public/static/videos/comparacao) é uma volta inteira em 630 quadros a 30 por segundo (21 s); o quadro k mostra o
   carro no ângulo −0,5 − 2πk/630. São dois, na proporção do palco (3:2, inicio.css): computador (1200×800) e celular
   (840×560, até 600px de largura). A capa de cada um (.webp) é o primeiro quadro.
   O botão de tela cheia abre o carro em 3D (inicio/carro-tela-cheia.js, baixado quando o mouse ou o dedo chega no
   botão): a câmera começa no ângulo do vídeo e, ao fechar, o vídeo continua do ângulo em que a pessoa deixou. */
import { movimentoReduzido, observarVisibilidade } from '../comum/utilidades.js';

/** Quadros, quadros por segundo e ângulo do primeiro quadro dos vídeos do giro (iguais aos da gravação). */
function giroDoVideo() {
  const valores = { quadros: 630, porSegundo: 30, anguloInicial: -0.5 };
  return valores;
}

/** Ângulo do carro no ponto em que o vídeo está. Ex.: no começo do vídeo → −0,5 */
function anguloDoVideo(video) {
  const { quadros, porSegundo, anguloInicial } = giroDoVideo();
  const angulo = anguloInicial - (2 * Math.PI * video.currentTime * porSegundo) / quadros;
  return angulo;
}

/** Leva o vídeo ao quadro com o ângulo mais perto do pedido (o caminho de volta da função acima). */
function irParaAngulo(video, angulo) {
  const { quadros, porSegundo, anguloInicial } = giroDoVideo();
  const quadro = Math.round(((anguloInicial - angulo) / (2 * Math.PI)) * quadros);
  const dentroDaVolta = ((quadro % quadros) + quadros) % quadros;
  video.currentTime = (dentroDaVolta + 0.5) / porSegundo;
}

/** Qual vídeo combina com a tela agora: o do celular (mais leve) até 600px de largura, o do computador acima. */
function varianteDaTela(estado) {
  const variante = estado.telaEstreita.matches ? 'celular' : 'computador';
  return variante;
}

/** Se o navegador recusou tocar sozinho (economia de energia do iPhone), tenta de novo no próximo toque na tela. */
function esperarToque(estado) {
  if (!estado.esperandoToque) {
    const tentarDeNovo = () => {
      estado.esperandoToque = false;
      removeEventListener('touchend', tentarDeNovo);
      removeEventListener('click', tentarDeNovo);
      atualizarReproducao(estado);
    };
    estado.esperandoToque = true;
    addEventListener('touchend', tentarDeNovo, { passive: true });
    addEventListener('click', tentarDeNovo);
  }
}

/** Toca o vídeo só quando ele está pronto, com o palco na tela e a tela cheia fechada; senão, pausa (o decodificador
    descansa). Com as animações pausadas, o carro fica parado (na tela cheia, a pessoa gira com a mão). */
function atualizarReproducao(estado) {
  const { video } = estado;
  const tocar = estado.pronto && estado.visivel && !estado.telaCheiaAberta && !movimentoReduzido();
  if (tocar && video.paused) {
    video.play().catch((erro) => {
      if (erro.name === 'NotAllowedError') esperarToque(estado);
    });
  } else if (!tocar && !video.paused) {
    video.pause();
  }
}

/** Baixa o vídeo que combina com a tela inteiro (o giro fica todo na memória: a volta não engasga e os saltos são na
    hora) e o põe no palco, no ângulo em que o carro estava. Enquanto isso, aparece a capa (o primeiro quadro). */
async function carregarVideo(estado) {
  const variante = varianteDaTela(estado);
  const { video } = estado;
  estado.variante = variante;
  if (!estado.pronto) video.poster = `/static/videos/comparacao/${variante}.webp`;
  const resposta = await fetch(`/static/videos/comparacao/${variante}.mp4`);
  if (!resposta.ok) throw new Error(`Vídeo do carro não encontrado (${resposta.status}): ${variante}`);
  const arquivo = await resposta.blob();
  // se a tela mudou de tamanho enquanto baixava, o outro vídeo já está a caminho e este fica de fora
  if (variante === estado.variante) {
    const angulo = estado.pronto ? anguloDoVideo(video) : giroDoVideo().anguloInicial;
    const carregou = new Promise((pronto, erro) => {
      video.addEventListener('loadedmetadata', pronto, { once: true });
      video.addEventListener('error', erro, { once: true });
    });
    if (estado.endereco) URL.revokeObjectURL(estado.endereco);
    estado.endereco = URL.createObjectURL(arquivo);
    estado.pronto = false;
    video.poster = `/static/videos/comparacao/${variante}.webp`;
    video.preload = 'auto'; // o HTML diz "none" (o Safari e o Firefox obedecem); o arquivo já está na memória
    video.src = estado.endereco;
    await carregou;
    irParaAngulo(video, angulo);
    estado.pronto = true;
    atualizarReproducao(estado);
  }
}

/** Baixa o código da tela cheia (que já começa a baixar o modelo 3D), uma vez só. É chamada quando o mouse ou o
    dedo chega no botão: na hora do clique, quase tudo já está pronto. Devolve a promessa da tela cheia. */
function prepararTelaCheia(estado) {
  if (!estado.telaCheia) {
    estado.telaCheia = import('./carro-tela-cheia.js')
      .then((modulo) => modulo.criarTelaCheia())
      .catch((erro) => {
        estado.telaCheia = null; // no próximo clique, tenta de novo
        throw erro;
      });
  }
  return estado.telaCheia;
}

/** Volta da tela cheia: o vídeo continua do ângulo em que a pessoa deixou o carro. */
function fecharTelaCheia(estado, angulo) {
  estado.telaCheiaAberta = false;
  if (estado.pronto) irParaAngulo(estado.video, angulo);
  estado.botao.focus();
  atualizarReproducao(estado);
}

/** Abre a tela cheia no ângulo em que o vídeo está (o vídeo pausa enquanto isso). */
async function abrirTelaCheia(estado) {
  if (!estado.telaCheiaAberta) {
    const { botao, video } = estado;
    estado.telaCheiaAberta = true;
    atualizarReproducao(estado);
    botao.classList.add('carregando');
    try {
      const telaCheia = await prepararTelaCheia(estado);
      telaCheia.abrir(anguloDoVideo(video), (angulo) => fecharTelaCheia(estado, angulo));
    } catch (erro) {
      console.error(erro); // sem a tela cheia, o vídeo volta a girar no cartão
      estado.telaCheiaAberta = false;
      atualizarReproducao(estado);
    }
    botao.classList.remove('carregando');
  }
}

/** Liga o vídeo do palco (baixado agora, quando a pessoa chega perto da seção) e o botão de tela cheia. */
export function iniciarCarroComparacao() {
  const palco = document.getElementById('palco-carro');
  const estado = {
    video: palco.querySelector('.giro-comparacao'),
    botao: palco.querySelector('.botao-tela-cheia'),
    telaEstreita: matchMedia('(max-width: 600px)'),
    variante: '', // 'computador' ou 'celular': o último vídeo pedido
    endereco: '', // endereço do vídeo na memória (URL.createObjectURL)
    pronto: false,
    visivel: false,
    telaCheiaAberta: false,
    telaCheia: null, // promessa da tela cheia (inicio/carro-tela-cheia.js), criada na primeira vez
    esperandoToque: false,
  };
  const carregar = () => carregarVideo(estado).catch((erro) => console.error(erro)); // sem o vídeo, a capa fica
  const preparar = () => prepararTelaCheia(estado).catch(() => {}); // se falhar aqui, o clique tenta de novo

  estado.video.muted = true; // vídeo sem som: o navegador deixa tocar sozinho
  carregar();
  estado.telaEstreita.addEventListener('change', carregar); // girou o celular ou mudou o tamanho da janela
  observarVisibilidade(palco, (visivel) => {
    estado.visivel = visivel;
    atualizarReproducao(estado);
  });
  ['pointerenter', 'focus', 'touchstart'].forEach((evento) =>
    estado.botao.addEventListener(evento, preparar, { passive: true }),
  );
  estado.botao.addEventListener('click', () => abrirTelaCheia(estado));
  addEventListener('mudou-acessibilidade', () => atualizarReproducao(estado)); // pausou ou voltou as animações
}
