/* Tela cheia do carro do "Antes × depois": o Polo em 3D no pódio (a mesma cena do vídeo do cartão, inicio/carro-3d.js),
   que a pessoa gira e aproxima. Este arquivo só é baixado quando o mouse ou o dedo chega no botão de tela cheia
   (inicio/carro-comparacao.js); o modelo começa a baixar junto, e a cena 3D só é montada na primeira vez que a tela
   cheia abre. A câmera começa no ângulo em que o vídeo estava e o carro continua girando devagar, como no vídeo, até
   a pessoa pegar nele. Ao fechar, a cena para de desenhar (fica guardada para a próxima vez).
   Os controles giram a câmera em volta do carro, mas a cena é desenhada como no vídeo: a câmera fica na frente e quem
   gira é o carro. Assim as luzes e os reflexos batem no carro do mesmo jeito que no vídeo, em qualquer ângulo. */
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'; // girar a câmera com mouse/dedos. Ex.: new OrbitControls(camera, canvas)
import { resolucoesDoAparelho } from '../comum/desempenho.js';
import { movimentoReduzido } from '../comum/utilidades.js';
import { ajustarTamanho, carregarCarro, enquadrarPodio, montarCenaDoCarro } from './carro-3d.js';
import { conteudoDoAntesDepois } from './conteudo.js';

/** Endereço do modelo 3D, velocidade do giro sozinho em radianos por segundo (a do vídeo: uma volta em 21 s), quanto
    a câmera olha de cima no começo (16°, a mesma do vídeo) e a folga em volta do pódio: pouca nos lados e mais em
    cima e embaixo, onde ficam o nome do carro e a dica. */
function configuracao() {
  const valores = {
    modelo: '/static/models/polo.glb',
    giroPorSegundo: (2 * Math.PI) / 21,
    elevacao: (16 * Math.PI) / 180,
    margens: { lados: 0.06, altura: 0.14 },
  };
  return valores;
}

/** Enquadramento do pódio inteiro na tela de agora (veja enquadrarPodio no inicio/carro-3d.js): { alvo, distancia }. */
function enquadramentoDaTela(telaCheia) {
  const { elevacao, margens } = configuracao();
  const enquadramento = enquadrarPodio(telaCheia.pecas, telaCheia.medidas, elevacao, margens);
  return enquadramento;
}

/** Monta a camada da tela cheia: o canvas do 3D, nome e resumo do carro, botão de fechar, aviso de carregando e dica. */
function criarCamada() {
  const textos = conteudoDoAntesDepois().carro;
  const camada = document.createElement('div');
  const canvas = document.createElement('canvas');
  const topo = document.createElement('div');
  const titulo = document.createElement('div');
  const nome = document.createElement('b');
  const resumo = document.createElement('small');
  const botaoFechar = document.createElement('button');
  const aviso = document.createElement('div');
  const dica = document.createElement('div');
  camada.className = 'tela-cheia';
  camada.setAttribute('role', 'dialog');
  camada.setAttribute('aria-modal', 'true');
  camada.setAttribute('aria-label', 'Modelo 3D do veículo');
  canvas.className = 'tela-carro-3d';
  topo.className = 'tela-cheia-topo';
  nome.textContent = textos.nome;
  resumo.textContent = textos.resumo;
  titulo.append(nome, document.createElement('br'), resumo);
  botaoFechar.type = 'button';
  botaoFechar.className = 'botao-tela-cheia';
  botaoFechar.setAttribute('aria-label', 'Fechar tela cheia');
  botaoFechar.title = 'Minimizar (Esc)';
  botaoFechar.innerHTML = "<svg viewBox='0 0 24 24'><path d='M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5'/></svg>";
  topo.append(titulo, botaoFechar);
  aviso.className = 'tela-cheia-aviso';
  aviso.setAttribute('role', 'status');
  aviso.textContent = 'Carregando o carro em 3D…';
  dica.className = 'tela-cheia-dica';
  dica.textContent = textos.dica;
  camada.append(canvas, topo, aviso, dica);
  return camada;
}

/** Controles de órbita: sem arrastar para os lados e sem olhar por baixo do chão. O carro gira sozinho até a pessoa
    pegar nele (autoRotate; a velocidade negativa gira para o mesmo lado do vídeo). */
function criarControles(camera, canvas) {
  const controles = new OrbitControls(camera, canvas);
  controles.enableDamping = true;
  controles.dampingFactor = 0.08;
  controles.enablePan = false;
  controles.maxPolarAngle = Math.PI / 2 - 0.04;
  controles.autoRotateSpeed = (-configuracao().giroPorSegundo * 60) / (2 * Math.PI);
  controles.addEventListener('start', () => {
    controles.autoRotate = false;
  });
  return controles;
}

/** Limites do zoom: de perto sem entrar no pódio; de longe até um pouco além do enquadramento do pódio inteiro. */
function ajustarLimites(telaCheia) {
  const { controles, medidas } = telaCheia;
  controles.minDistance = medidas.podio.raio * 1.2;
  controles.maxDistance = enquadramentoDaTela(telaCheia).distancia * 1.5;
}

/** Acompanha o tamanho da tela (girar o celular, redimensionar a janela). */
function aoRedimensionar(telaCheia) {
  const { pecas } = telaCheia;
  if (pecas.canvas.clientWidth && pecas.canvas.clientHeight) {
    ajustarTamanho(pecas, pecas.canvas.clientWidth, pecas.canvas.clientHeight);
    if (telaCheia.medidas) ajustarLimites(telaCheia);
  }
}

/** Monta a cena 3D (na primeira vez que a tela cheia abre) e começa a pôr o modelo nela. */
function montarCena(telaCheia) {
  const canvas = telaCheia.camada.querySelector('canvas');
  const pecas = montarCenaDoCarro(canvas);
  telaCheia.pecas = pecas;
  telaCheia.controles = criarControles(pecas.camera, canvas);
  telaCheia.vista = pecas.camera.clone();
  pecas.renderizador.setPixelRatio(resolucoesDoAparelho().inicial);
  telaCheia.carregamento = carregarCarro(pecas, configuracao().modelo).then((medidas) => {
    telaCheia.medidas = medidas;
  });
  new ResizeObserver(() => aoRedimensionar(telaCheia)).observe(canvas);
}

/** Põe a câmera no ângulo pedido (o do vídeo), olhando de cima como no vídeo, à distância em que o pódio inteiro (e o
    carro em cima dele) aparece com folga. */
function posicionarCamera(telaCheia, angulo) {
  const { pecas, controles } = telaCheia;
  const { elevacao } = configuracao();
  const { alvo, distancia } = enquadramentoDaTela(telaCheia);
  const noChao = Math.cos(elevacao) * distancia; // distância medida no chão, do eixo do giro até a câmera
  controles.target.set(0, alvo, 0);
  pecas.camera.position.set(
    Math.sin(-angulo) * noChao,
    alvo + Math.sin(elevacao) * distancia,
    Math.cos(-angulo) * noChao,
  );
  controles.update();
}

/** Um quadro: os controles giram a câmera (sozinhos ou pela pessoa); para desenhar, a câmera volta para a frente
    (`vista`, na mesma altura e distância) e o carro gira o ângulo que ela andou. O carro fica no eixo do giro. */
function desenharQuadro(telaCheia, tempo) {
  const { pecas, controles, vista } = telaCheia;
  const segundos = Math.max(0, Math.min(0.1, (tempo - telaCheia.ultimoQuadro) / 1000)); // no máximo 0,1 s por quadro
  const posicao = pecas.camera.position;
  telaCheia.ultimoQuadro = tempo;
  controles.update(segundos);
  vista.copy(pecas.camera);
  vista.position.set(0, posicao.y, Math.hypot(posicao.x, posicao.z));
  vista.lookAt(controles.target);
  pecas.carro.rotation.y = -Math.atan2(posicao.x, posicao.z);
  pecas.renderizador.render(pecas.cena, vista);
}

/** Com o modelo pronto: câmera no ângulo do vídeo e a cena começa a desenhar (o carro aparece aos poucos). */
function mostrarCarro(telaCheia) {
  if (telaCheia.aberta && !telaCheia.desenhando) {
    aoRedimensionar(telaCheia);
    posicionarCamera(telaCheia, telaCheia.anguloDeEntrada);
    telaCheia.desenhando = true;
    telaCheia.ultimoQuadro = performance.now();
    telaCheia.pecas.renderizador.setAnimationLoop((tempo) => desenharQuadro(telaCheia, tempo));
    telaCheia.camada.classList.add('pronto');
  }
}

/** Se o modelo não carregou (sem internet, por exemplo), o aviso diz isso; dá para fechar normalmente. */
function avisarFalha(telaCheia) {
  telaCheia.camada.classList.add('falhou');
  telaCheia.camada.querySelector('.tela-cheia-aviso').textContent = 'Não foi possível carregar o carro em 3D agora.';
}

/** Abre a tela cheia com o carro no ângulo pedido (o do vídeo). Na primeira vez, monta a cena; o carro aparece quando
    o modelo termina de carregar. Ao fechar, chama `aoFechar(angulo)`. */
function abrir(telaCheia, angulo, aoFechar) {
  if (!telaCheia.aberta) {
    const { camada } = telaCheia;
    telaCheia.aberta = true;
    telaCheia.anguloDeEntrada = angulo;
    telaCheia.aoFechar = aoFechar;
    document.body.append(camada);
    document.documentElement.style.overflow = 'hidden';
    if (!telaCheia.pecas) montarCena(telaCheia);
    telaCheia.controles.autoRotate = !movimentoReduzido();
    camada.querySelector('.botao-tela-cheia').focus();
    addEventListener('keydown', telaCheia.aoApertarTecla);
    requestAnimationFrame(() => camada.classList.add('ativo'));
    telaCheia.carregamento.then(
      () => mostrarCarro(telaCheia),
      () => avisarFalha(telaCheia),
    );
  }
}

/** Fecha a tela cheia: a cena para de desenhar (fica guardada) e o cartão recebe o ângulo em que a pessoa deixou o
    carro. */
function fechar(telaCheia) {
  if (telaCheia.aberta) {
    const { pecas, camada } = telaCheia;
    // ângulo do carro visto pela câmera (o caminho de volta do posicionarCamera)
    const angulo = telaCheia.desenhando
      ? -Math.atan2(pecas.camera.position.x, pecas.camera.position.z)
      : telaCheia.anguloDeEntrada;
    telaCheia.aberta = false;
    telaCheia.desenhando = false;
    pecas.renderizador.setAnimationLoop(null);
    removeEventListener('keydown', telaCheia.aoApertarTecla);
    camada.classList.remove('ativo', 'pronto');
    camada.remove();
    document.documentElement.style.overflow = '';
    telaCheia.aoFechar(angulo);
  }
}

/** Cria a tela cheia e já começa a baixar o modelo (fica no cache do navegador). A camada e a cena só entram na
    página quando ela abre: `telaCheia.abrir(angulo, aoFechar)`; ao fechar, chama `aoFechar(angulo)`. */
export function criarTelaCheia() {
  const telaCheia = {
    camada: criarCamada(),
    pecas: null,
    controles: null,
    vista: null, // câmera usada para desenhar (veja desenharQuadro)
    medidas: null,
    carregamento: null, // promessa do modelo na cena
    aberta: false,
    desenhando: false,
    anguloDeEntrada: 0,
    ultimoQuadro: 0,
    aoFechar: () => {},
    aoApertarTecla: null,
    abrir: null,
  };
  const botaoFechar = telaCheia.camada.querySelector('.botao-tela-cheia');

  telaCheia.aoApertarTecla = (evento) => {
    if (evento.key === 'Escape') fechar(telaCheia);
    if (evento.key === 'Tab') {
      evento.preventDefault(); // o foco fica na tela cheia (o único botão dela é o de fechar)
      botaoFechar.focus();
    }
  };
  telaCheia.abrir = (angulo, aoFechar) => abrir(telaCheia, angulo, aoFechar);
  botaoFechar.addEventListener('click', () => fechar(telaCheia));
  fetch(configuracao().modelo)
    .then((resposta) => resposta.arrayBuffer())
    .catch(() => {}); // só adianta o download; quem avisa se faltar o modelo é o carregamento da cena
  return telaCheia;
}
