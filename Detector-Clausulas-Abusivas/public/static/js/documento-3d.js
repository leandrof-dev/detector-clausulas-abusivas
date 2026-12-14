/* Pasta 3D da faixa "Tabela Price" da página "Envie seu PDF" (public/static/models/documento.glb).
   É só enfeite, para chamar a atenção: a pasta abre conforme a faixa sobe na tela (e fecha se a pessoa voltar) e
   mostra a folha com a tabela Price do exemplo do texto. A abertura vem dos alvos de forma do modelo (morph targets):
   cada um é um quadro da animação original da capa, e a pasta passa de um para o outro misturando os dois vizinhos.
   Com o mouse, ela se inclina um pouco para o lado do ponteiro. Com as animações pausadas, fica parada e aberta.
   O alto contraste não muda o 3D, só o fundo da faixa. */
import * as THREE from 'three'; // biblioteca 3D. Ex.: new THREE.PerspectiveCamera(24, 1, 0.1, 30)
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'; // reflexos. Ex.: new RoomEnvironment()
import { criarRitmo, quadroDaVez, resolucoesDoAparelho } from './comum/desempenho.js';
import { carregarModelo } from './comum/modelo-3d.js';
import {
  limitar,
  movimentoReduzido,
  observarVisibilidade,
  seguir,
  suavizar,
  telaComMouse,
} from './comum/utilidades.js';

/* ---------- a pasta: pose e abertura ---------- */

/** A pose da pasta, em radianos: o modelo vem deitado (folhas para cima) e é inclinado para a câmera; a vista é a de
    quem olha um pouco de cima e da direita; ponteiro e rolagem dizem o quanto ela vira com o mouse e ao rolar.
    Ex.: poseDaPasta().vista → { x: 0.35, y: -0.25 } */
function poseDaPasta() {
  const pose = {
    inclinacao: 0.95,
    vista: { x: 0.35, y: -0.25 },
    ponteiro: { x: 0.08, y: 0.2 },
    rolagem: 0.22,
  };
  return pose;
}

/** Abre a pasta de 0 (fechada) a 1 (aberta): mistura os dois quadros da capa mais perto dessa abertura.
    Ex.: abrirPasta(malha, 0.5) com 15 quadros → só o 8º quadro (índice 7), inteiro */
function abrirPasta(malha, abertura) {
  const pesos = malha.morphTargetInfluences;
  const posicao = limitar(abertura) * (pesos.length - 1);
  const anterior = Math.floor(posicao);
  const fracao = posicao - anterior;
  pesos.fill(0);
  pesos[anterior] = 1 - fracao;
  if (fracao > 0) pesos[anterior + 1] = fracao;
}

/** Onde o elemento está na passagem pela tela: 0 quando ele aparece embaixo, 0,5 com o meio dele no meio da tela e 1
    quando ele some em cima. Ex.: passagemNaTela(quadro) → 0.5 */
function passagemNaTela(elemento) {
  const caixa = elemento.getBoundingClientRect();
  const passagem = limitar((innerHeight - caixa.top) / (innerHeight + caixa.height));
  return passagem;
}

/** Para onde a pasta vai: aberta conforme a faixa sobe (fechada quando ela aparece embaixo, aberta um pouco antes de
    chegar ao meio da tela), virada para o ponteiro e para a rolagem. Com as animações pausadas, aberta e reta.
    Ex.: com as animações pausadas, alvoDaPasta(estado) → { abertura: 1, x: 0.35, y: -0.25 } */
function alvoDaPasta(estado) {
  const pose = estado.pose;
  const parado = movimentoReduzido();
  const passagem = passagemNaTela(estado.quadro);
  const alvo = {
    abertura: parado ? 1 : suavizar(0.12, 0.42, passagem),
    x: pose.vista.x + (parado ? 0 : estado.ponteiro.y * pose.ponteiro.x),
    y: pose.vista.y + (parado ? 0 : estado.ponteiro.x * pose.ponteiro.y + (0.5 - passagem) * pose.rolagem),
  };
  return alvo;
}

/** Abre, inclina e balança a pasta até o alvo (com as animações pausadas, vai direto e não balança). Devolve true
    enquanto ela ainda está indo para o alvo. Ex.: posicionar(estado, agora, 0.016) → false */
function posicionar(estado, agora, segundos) {
  const alvo = alvoDaPasta(estado);
  const atual = estado.atual;
  const parado = movimentoReduzido();
  const tempo = agora / 1000;
  const balanco = parado ? 0 : Math.sin(tempo * 1.1);
  const distancia = Math.abs(alvo.abertura - atual.abertura) + Math.abs(alvo.x - atual.x) + Math.abs(alvo.y - atual.y);
  const indo = distancia > 0.002;
  atual.abertura = parado || !indo ? alvo.abertura : seguir(atual.abertura, alvo.abertura, segundos, 3.5);
  atual.x = parado || !indo ? alvo.x : seguir(atual.x, alvo.x, segundos, 4);
  atual.y = parado || !indo ? alvo.y : seguir(atual.y, alvo.y, segundos, 4);
  if (estado.malha) abrirPasta(estado.malha, atual.abertura);
  estado.grupo.rotation.set(atual.x + balanco * 0.012, atual.y, parado ? 0 : Math.sin(tempo * 0.7) * 0.015);
  estado.grupo.position.y = balanco * 0.012;
  return indo;
}

/* ---------- cena ---------- */

/** Câmera com a pasta aberta inteira no quadro (com uma folga para ela balançar), qualquer que seja a proporção
    dele. Ex.: num quadro de 600 × 480, a câmera fica a 2,4 do centro da pasta (quem decide é a largura dela) */
function ajustarTamanho(estado) {
  const pecas = estado.pecas;
  const { centro, tamanho, caixa } = estado.medidas;
  const largura = pecas.canvas.clientWidth;
  const altura = pecas.canvas.clientHeight;
  const proporcao = largura / Math.max(1, altura);
  const meiaAbertura = Math.tan(THREE.MathUtils.degToRad(pecas.camera.fov / 2));
  const folga = 1.12;
  const distancia =
    Math.max((tamanho.y / 2) * folga, ((tamanho.x / 2) * folga) / proporcao) / meiaAbertura + (caixa.max.z - centro.z);
  pecas.camera.aspect = proporcao;
  pecas.camera.position.set(centro.x, centro.y, centro.z + distancia);
  pecas.camera.lookAt(centro);
  pecas.camera.updateProjectionMatrix();
  pecas.renderizador.setSize(largura, altura, false);
  estado.sujo = true;
}

/** Prepara o modelo: acha a capa (a malha "pasta", com os alvos de forma), deixa a tabela nítida vista de lado
    (anisotropia), centraliza a pasta aberta e mede o tamanho dela na pose de base (para a câmera enquadrar).
    Ex.: prepararModelo(gltf, estado) → estado.medidas.tamanho ≈ (1,06; 0,73; 0,39) */
function prepararModelo(gltf, estado) {
  const modelo = gltf.scene;
  const apoio = new THREE.Group(); // gira a pasta deitada para a câmera, em volta do centro dela
  const caixa = new THREE.Box3();
  const nitidez = Math.min(8, estado.pecas.renderizador.capabilities.getMaxAnisotropy());

  modelo.traverse((objeto) => {
    if (objeto.isMesh && objeto.material.map) objeto.material.map.anisotropy = nitidez;
  });
  estado.malha = modelo.getObjectByName('pasta');
  abrirPasta(estado.malha, 1);
  modelo.updateMatrixWorld(true);
  caixa.setFromObject(modelo, true); // a pasta aberta, com os alvos de forma aplicados
  modelo.position.copy(caixa.getCenter(new THREE.Vector3())).multiplyScalar(-1);
  apoio.scale.setScalar(1 / Math.max(...caixa.getSize(new THREE.Vector3()).toArray()));
  apoio.rotation.x = estado.pose.inclinacao;
  apoio.add(modelo);
  estado.grupo.add(apoio);
  // medida da pasta aberta, já inclinada e vista de cima e de lado (parada: sem o balanço)
  estado.grupo.rotation.set(estado.pose.vista.x, estado.pose.vista.y, 0);
  estado.grupo.position.set(0, 0, 0);
  estado.grupo.updateMatrixWorld(true);
  caixa.setFromObject(estado.grupo, true);
  estado.medidas = { caixa, centro: caixa.getCenter(new THREE.Vector3()), tamanho: caixa.getSize(new THREE.Vector3()) };
  abrirPasta(estado.malha, estado.atual.abertura);
  ajustarTamanho(estado);
}

/** Com o mouse, a pasta se inclina para o lado do ponteiro (em telas de toque, fica só com a rolagem). */
function ligarPonteiro(estado) {
  if (telaComMouse()) {
    addEventListener(
      'pointermove',
      (evento) => {
        const caixa = estado.pecas.canvas.getBoundingClientRect();
        estado.ponteiro.x = limitar(((evento.clientX - caixa.left) / caixa.width) * 2 - 1, -1.4, 1.4) / 1.4;
        estado.ponteiro.y = limitar(((evento.clientY - caixa.top) / caixa.height) * 2 - 1, -1.4, 1.4) / 1.4;
      },
      { passive: true },
    );
  }
}

/** Um quadro: abre e mexe a pasta e desenha. Com a página parada, no máximo 30 quadros por segundo; com as animações
    pausadas, só desenha quando algo muda (comum/desempenho.js). */
function desenharQuadro(estado, agora) {
  const segundos = limitar((agora - estado.ultimoPasso) / 1000, 0, 0.05);
  estado.ultimoPasso = agora;
  const indo = posicionar(estado, agora, segundos);
  const mudou = estado.sujo || indo || !movimentoReduzido();
  if (mudou && quadroDaVez(estado.ritmo, agora, indo)) {
    estado.sujo = false;
    estado.pecas.renderizador.render(estado.pecas.cena, estado.pecas.camera);
  }
}

/** Monta a cena da pasta e liga a animação (só desenha enquanto o quadro está na tela). Se o modelo não carregar, o
    quadro some e a faixa fica só com o texto. */
export function iniciarDocumento3D() {
  const quadro = document.getElementById('price-documento');
  const canvas = document.getElementById('tela-documento');
  const renderizador = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  const cena = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 30);
  const luz = new THREE.DirectionalLight(0xfff3e4, 1.5);
  const contraluz = new THREE.DirectionalLight(0xffd8a8, 1.1);
  const grupo = new THREE.Group();
  const pose = poseDaPasta();
  const estado = {
    quadro,
    pecas: { canvas, renderizador, cena, camera },
    grupo,
    malha: null, // a capa, com os alvos de forma (chega com o modelo)
    pose,
    atual: { abertura: movimentoReduzido() ? 1 : 0, ...pose.vista }, // começa fechada (aberta, se pausadas)
    ponteiro: { x: 0, y: 0 },
    // até o modelo chegar, uma medida aproximada da pasta aberta (a de verdade vem do prepararModelo)
    medidas: {
      caixa: new THREE.Box3(new THREE.Vector3(-0.5, -0.35, -0.3), new THREE.Vector3(0.5, 0.35, 0.3)),
      centro: new THREE.Vector3(),
      tamanho: new THREE.Vector3(1, 0.7, 0.6),
    },
    ritmo: criarRitmo(null), // resolução fixa; só limita os quadros com a página parada
    ultimoPasso: performance.now(), // último quadro pedido (o tempo das animações)
    sujo: true, // algo mudou e precisa ser desenhado
  };

  renderizador.setClearColor(0x000000, 0);
  renderizador.setPixelRatio(resolucoesDoAparelho().inicial);
  renderizador.toneMapping = THREE.ACESFilmicToneMapping;
  cena.environment = new THREE.PMREMGenerator(renderizador).fromScene(new RoomEnvironment(), 0.04).texture;
  cena.add(new THREE.HemisphereLight(0xfff4e6, 0x1a2440, 0.4));
  luz.position.set(-2.5, 3, 4);
  contraluz.position.set(3, 1.5, -3);
  cena.add(luz, contraluz, grupo);
  carregarModelo(
    '/static/models/documento.glb',
    (gltf) => prepararModelo(gltf, estado),
    () => quadro.classList.add('sem-3d'),
  );
  ligarPonteiro(estado);
  new ResizeObserver(() => ajustarTamanho(estado)).observe(canvas);
  ajustarTamanho(estado);
  observarVisibilidade(quadro, (visivel) => {
    estado.ultimoPasso = performance.now();
    renderizador.setAnimationLoop(visivel ? (tempo) => desenharQuadro(estado, tempo) : null);
  });
}
