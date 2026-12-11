/* Cena 3D do carro do "Antes × depois" (public/static/models/polo.glb): luzes, reflexos, sombra, modelo e câmera.
   No cartão, o carro gira num vídeo gravado desta mesma cena (public/static/videos/comparacao), bem mais leve que
   desenhar o 3D o tempo todo. A cena só é montada de verdade na tela cheia (inicio/carro-tela-cheia.js), onde a
   pessoa gira e aproxima o carro inteiro. */
import * as THREE from 'three'; // biblioteca 3D. Ex.: new THREE.PerspectiveCamera(24, 2, 0.05, 100)
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'; // "sala" que dá reflexos realistas. Ex.: new RoomEnvironment()
import { carregarModelo } from '../comum/modelo-3d.js';

/** Sombra redonda no chão (é esticada no tamanho do carro quando o modelo carrega). */
function criarSombra() {
  const tela = document.createElement('canvas');
  tela.width = 128;
  tela.height = 128;
  const contexto = tela.getContext('2d');
  const gradiente = contexto.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradiente.addColorStop(0, 'rgba(0,0,0,.6)');
  gradiente.addColorStop(0.6, 'rgba(0,0,0,.25)');
  gradiente.addColorStop(1, 'rgba(0,0,0,0)');
  contexto.fillStyle = gradiente;
  contexto.fillRect(0, 0, 128, 128);
  const sombra = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(tela), transparent: true, depthWrite: false }),
  );
  sombra.rotation.x = -Math.PI / 2;
  sombra.position.y = 0.005;
  return sombra;
}

/** Monta a cena com o fundo transparente (atrás do carro aparece o fundo da página). */
export function montarCenaDoCarro(canvas) {
  const renderizador = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
  const cena = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(24, 2, 0.05, 100);
  const luzPrincipal = new THREE.DirectionalLight(0xffffff, 1.6);
  const contraluz = new THREE.DirectionalLight(0x7fd4ff, 1.7);
  const sombra = criarSombra();
  const carro = new THREE.Group();
  const pecas = { canvas, renderizador, cena, camera, sombra, carro };

  renderizador.setClearColor(0x000000, 0);
  renderizador.toneMapping = THREE.ACESFilmicToneMapping;
  renderizador.toneMappingExposure = 1.05;
  cena.environment = new THREE.PMREMGenerator(renderizador).fromScene(new RoomEnvironment(), 0.04).texture;
  luzPrincipal.position.set(-3, 4, 3);
  cena.add(luzPrincipal);
  contraluz.position.set(4, 2, -4);
  cena.add(contraluz);
  carro.add(sombra);
  cena.add(carro);
  return pecas;
}

/** Coloca o modelo: centralizado, com 4,4 de comprimento, apoiado no chão; a sombra acompanha o tamanho.
    Devolve as medidas do carro já na escala da cena. */
function colocarModelo(gltf, pecas) {
  const modelo = gltf.scene;
  modelo.traverse((objeto) => {
    if (objeto.isMesh) objeto.frustumCulled = false;
  });
  modelo.updateMatrixWorld(true);
  const limites = new THREE.Box3().setFromObject(modelo);
  const tamanho = limites.getSize(new THREE.Vector3());
  const centro = limites.getCenter(new THREE.Vector3());
  const escala = 4.4 / Math.max(tamanho.x, tamanho.z);
  const ajuste = new THREE.Group();
  const medidas = { comprimento: 4.4, altura: tamanho.y * escala, largura: Math.min(tamanho.x, tamanho.z) * escala };
  ajuste.add(modelo);
  ajuste.scale.setScalar(escala);
  ajuste.position.set(-centro.x * escala, -limites.min.y * escala, -centro.z * escala);
  pecas.carro.add(ajuste);
  if (tamanho.x > tamanho.z) {
    pecas.sombra.scale.set(medidas.comprimento * 1.12, medidas.largura * 1.5, 1);
  } else {
    pecas.sombra.scale.set(medidas.largura * 1.5, medidas.comprimento * 1.12, 1);
  }
  return medidas;
}

/** Baixa o modelo e coloca na cena. Devolve uma promessa com as medidas do carro (ou com o erro, se falhar). */
export function carregarCarro(pecas, endereco) {
  const carregado = new Promise((resolver, rejeitar) => {
    carregarModelo(endereco, (gltf) => resolver(colocarModelo(gltf, pecas)), rejeitar);
  });
  return carregado;
}

/** Ajusta o tamanho do desenho e a proporção da câmera à largura e à altura do canvas (em pixels do CSS). */
export function ajustarTamanho(pecas, largura, altura) {
  pecas.renderizador.setSize(largura, altura, false);
  pecas.camera.aspect = largura / altura;
  pecas.camera.updateProjectionMatrix();
}

/** Distância da câmera na tela cheia: o carro inteiro aparece, com folga, em qualquer proporção de tela (a altura
    medida inclui a antena do teto). */
export function distanciaDaTelaCheia(pecas, medidas) {
  const { camera } = pecas;
  const tangente = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)); // metade do campo de visão vertical
  const distancia = Math.max(
    (medidas.comprimento * 0.62) / (tangente * camera.aspect),
    (medidas.altura * 1.25) / tangente,
  );
  return distancia;
}
