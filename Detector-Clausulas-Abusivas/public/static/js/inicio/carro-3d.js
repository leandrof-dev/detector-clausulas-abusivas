/* Cena 3D do carro do "Antes × depois" (public/static/models/polo.glb): o carro num pódio redondo, com luzes,
   reflexos, sombra e câmera. No cartão, o carro gira num vídeo gravado desta mesma cena
   (public/static/videos/comparacao), bem mais leve que desenhar o 3D o tempo todo. A cena só é montada de verdade na
   tela cheia (inicio/carro-tela-cheia.js), onde a pessoa gira e aproxima o carro inteiro. */
import * as THREE from 'three'; // biblioteca 3D. Ex.: new THREE.PerspectiveCamera(24, 2, 0.05, 100)
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'; // "sala" que dá reflexos realistas. Ex.: new RoomEnvironment()
import { Reflector } from 'three/addons/objects/Reflector.js'; // superfície espelhada. Ex.: new Reflector(new THREE.CircleGeometry(2, 64))
import { carregarModelo } from '../comum/modelo-3d.js';

/** Medidas do pódio, na escala da cena (o carro tem 4,4 de comprimento): cabe o carro em qualquer ângulo do giro. */
function medidasDoPodio() {
  const medidas = { raio: 2.75, altura: 0.18 };
  return medidas;
}

/** Textura redonda feita num canvas: um degradê do centro para a borda. `cores`: [posição, cor] do centro à borda. */
function texturaRedonda(cores) {
  const tela = document.createElement('canvas');
  tela.width = 256;
  tela.height = 256;
  const contexto = tela.getContext('2d');
  const gradiente = contexto.createRadialGradient(128, 128, 0, 128, 128, 128);
  cores.forEach(([posicao, cor]) => gradiente.addColorStop(posicao, cor));
  contexto.fillStyle = gradiente;
  contexto.fillRect(0, 0, 256, 256);
  const textura = new THREE.CanvasTexture(tela);
  textura.colorSpace = THREE.SRGBColorSpace;
  return textura;
}

/** Plano deitado no chão com uma textura redonda (sombra ou brilho). */
function planoNoChao(textura, opcoes) {
  const plano = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: textura, transparent: true, depthWrite: false, ...opcoes }),
  );
  plano.rotation.x = -Math.PI / 2;
  return plano;
}

/** Sombra embaixo do carro, em cima do pódio (é esticada no tamanho do carro quando o modelo carrega). */
function criarSombra() {
  const sombra = planoNoChao(
    texturaRedonda([
      [0, 'rgba(0,0,0,.7)'],
      [0.6, 'rgba(0,0,0,.3)'],
      [1, 'rgba(0,0,0,0)'],
    ]),
  );
  sombra.position.y = 0.005;
  return sombra;
}

/** Tampo do pódio (no formato de shader do Reflector): escuro e brilhante, mais claro no meio (como sob um holofote),
    com um reflexo fraco e um pouco borrado do carro, que some perto da borda. `color` é a cor do tampo. */
function shaderDoTampo(raio) {
  const shader = {
    name: 'TampoDoPodio',
    uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
    vertexShader: `
    uniform mat4 textureMatrix;
    varying vec4 vUv;
    varying vec3 vW;
    void main() {
      vUv = textureMatrix * vec4(position, 1.0);
      vW = (modelMatrix * vec4(position, 1.0)).xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
    fragmentShader: `
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    varying vec4 vUv;
    varying vec3 vW;
    vec4 amostra(vec2 desvio) {
      return texture2DProj(tDiffuse, vUv + vec4(desvio * vUv.w, 0.0, 0.0));
    }
    void main() {
      vec4 reflexo = amostra(vec2(0.0)) * 0.36;
      reflexo += (amostra(vec2(0.003, 0.0)) + amostra(vec2(-0.003, 0.0))) * 0.16;
      reflexo += (amostra(vec2(0.0, 0.004)) + amostra(vec2(0.0, -0.004))) * 0.16;
      vec3 refletido = min(reflexo.rgb, vec3(0.85)); // brilhos fortes (rodas, cromados) não estouram
      float borda = length(vW.xz) / ${raio.toFixed(3)};
      vec3 tampo = color * (1.0 + 0.9 * (1.0 - smoothstep(0.0, 1.0, borda)));
      vec3 cor = tampo + refletido * 0.26 * (1.0 - smoothstep(0.5, 0.92, borda));
      gl_FragColor = vec4(cor, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  };
  return shader;
}

/** Tampo espelhado do pódio: o reflexo é desenhado com o fundo transparente (só o carro aparece nele). */
function criarTampo(raio, altura) {
  const tampo = new Reflector(new THREE.CircleGeometry(raio, 160), {
    shader: shaderDoTampo(raio),
    textureWidth: 1024,
    textureHeight: 1024,
    color: new THREE.Color(0x111827),
    clipBias: 0.002,
  });
  const desenharReflexo = tampo.onBeforeRender;
  const corDeFundo = new THREE.Color();
  tampo.onBeforeRender = function (renderer, ...resto) {
    const alfa = renderer.getClearAlpha();
    renderer.getClearColor(corDeFundo);
    renderer.setClearColor(0x000000, 0);
    desenharReflexo.call(this, renderer, ...resto);
    renderer.setClearColor(corDeFundo, alfa);
  };
  tampo.rotation.x = -Math.PI / 2;
  tampo.position.y = altura + 0.001;
  return tampo;
}

/** Pódio: tampo escuro e espelhado, lateral metálica, um filete de luz na borda de cima e um brilho suave no chão em
    volta, como num salão de exposição. */
function criarPodio() {
  const { raio, altura } = medidasDoPodio();
  const podio = new THREE.Group();
  const lateral = new THREE.MeshStandardMaterial({ color: 0x151c2b, metalness: 0.75, roughness: 0.32 });
  // CylinderGeometry tem três partes de material: lateral, tampo e fundo (só a lateral aparece; o tampo é o espelho)
  const corpo = new THREE.Mesh(new THREE.CylinderGeometry(raio, raio * 1.015, altura, 160, 1, true), lateral);
  const filete = new THREE.Mesh(
    new THREE.TorusGeometry(raio, 0.009, 8, 200),
    new THREE.MeshBasicMaterial({ color: 0x86a3d0, toneMapped: false }),
  );
  const brilho = planoNoChao(
    texturaRedonda([
      [0, 'rgba(120,170,255,.34)'],
      [0.42, 'rgba(110,160,245,.16)'],
      [1, 'rgba(90,140,230,0)'],
    ]),
    { blending: THREE.AdditiveBlending, toneMapped: false },
  );
  corpo.position.y = altura / 2;
  filete.rotation.x = Math.PI / 2;
  filete.position.y = altura;
  brilho.scale.setScalar(raio * 3.4);
  brilho.position.y = 0.002;
  podio.add(brilho, corpo, criarTampo(raio, altura), filete);
  return podio;
}

/** Monta a cena com o fundo transparente (atrás do carro aparece o fundo da página). O carro fica em cima do pódio. */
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
  cena.add(criarPodio());
  carro.position.y = medidasDoPodio().altura;
  carro.add(sombra);
  cena.add(carro);
  return pecas;
}

/** Contorno do carro, para enquadrar a câmera: o carro dividido em faixas de altura e, em cada faixa, o maior raio
    (distância até o eixo do giro) que ele alcança; girando, o carro nunca sai desse contorno. Devolve [raio, altura]
    de cada faixa (a altura é a do topo da faixa, contada a partir do pódio), na escala da cena. */
function contornoDoCarro(ajuste, alturaDoCarro) {
  const faixas = 12;
  const raios = new Array(faixas).fill(0);
  const ponto = new THREE.Vector3();
  ajuste.updateMatrixWorld(true);
  ajuste.traverse((objeto) => {
    const posicoes = objeto.isMesh ? objeto.geometry.attributes.position : null;
    for (let indice = 0; posicoes && indice < posicoes.count; indice += 1) {
      ponto.fromBufferAttribute(posicoes, indice).applyMatrix4(objeto.matrixWorld);
      const faixa = Math.min(faixas - 1, Math.max(0, Math.floor((ponto.y / alturaDoCarro) * faixas)));
      raios[faixa] = Math.max(raios[faixa], Math.hypot(ponto.x, ponto.z));
    }
  });
  const contorno = raios.map((raio, faixa) => [raio, ((faixa + 1) / faixas) * alturaDoCarro]);
  return contorno;
}

/** Coloca o modelo: centralizado, com 4,4 de comprimento, apoiado no pódio; a sombra acompanha o tamanho.
    Devolve as medidas do carro já na escala da cena, com o contorno (`contorno`) e as medidas do pódio (`podio`). */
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
  const medidas = {
    comprimento: 4.4,
    altura: tamanho.y * escala,
    largura: Math.min(tamanho.x, tamanho.z) * escala,
    contorno: [],
    podio: medidasDoPodio(),
  };
  ajuste.add(modelo);
  ajuste.scale.setScalar(escala);
  ajuste.position.set(-centro.x * escala, -limites.min.y * escala, -centro.z * escala);
  medidas.contorno = contornoDoCarro(ajuste, medidas.altura);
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

/** Pontos que cercam o pódio e o carro em qualquer ângulo do giro: círculos em volta do eixo, dois do pódio (embaixo e
    em cima) e um em cada faixa do contorno do carro. */
function pontosParaEnquadrar(medidas) {
  const { raio, altura } = medidas.podio;
  const circulos = [
    [raio, 0],
    [raio, altura],
    ...medidas.contorno.map(([raioDaFaixa, topo]) => [raioDaFaixa, altura + topo]),
  ];
  const pontos = [];
  circulos.forEach(([raioDoCirculo, alturaDoCirculo]) => {
    for (let passo = 0; passo < 48; passo += 1) {
      const angulo = (passo / 48) * Math.PI * 2;
      pontos.push(
        new THREE.Vector3(Math.cos(angulo) * raioDoCirculo, alturaDoCirculo, Math.sin(angulo) * raioDoCirculo),
      );
    }
  });
  return pontos;
}

/** Até onde os pontos chegam na tela da câmera (de -1 a 1 nos dois eixos; o centro da tela é 0). */
function limitesNaTela(camera, pontos) {
  const limites = { esquerda: Infinity, direita: -Infinity, baixo: Infinity, cima: -Infinity };
  const projetado = new THREE.Vector3();
  camera.updateMatrixWorld();
  pontos.forEach((ponto) => {
    projetado.copy(ponto).project(camera);
    limites.esquerda = Math.min(limites.esquerda, projetado.x);
    limites.direita = Math.max(limites.direita, projetado.x);
    limites.baixo = Math.min(limites.baixo, projetado.y);
    limites.cima = Math.max(limites.cima, projetado.y);
  });
  return limites;
}

/** Enquadramento do pódio com o carro em cima, em qualquer ângulo do giro: a câmera fica de frente, olhando de cima
    (`elevacao`, em radianos), e o conjunto ocupa a tela centralizado, menos as margens (`margens.lados` e
    `margens.altura`: 0,1 = 10% da metade da tela, de cada lado). Leva em conta a perspectiva (a borda da frente do
    pódio, mais perto, parece maior). Devolve { alvo, distancia }: a altura do ponto do eixo do giro para onde a câmera
    olha e a distância da câmera até ele. Ex.: enquadrarPodio(pecas, medidas, 0.28, { lados: 0.07, altura: 0.07 }) */
export function enquadrarPodio(pecas, medidas, elevacao, margens) {
  const camera = pecas.camera.clone();
  const pontos = pontosParaEnquadrar(medidas);
  const tangente = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)); // metade do campo de visão vertical
  const enquadramento = { alvo: medidas.podio.altura + medidas.altura / 2, distancia: 12 };
  // a cada volta, centraliza na altura (sobe ou desce o alvo) e ajusta o tamanho (afasta ou aproxima a câmera)
  for (let volta = 0; volta < 24; volta += 1) {
    camera.position.set(
      0,
      enquadramento.alvo + Math.sin(elevacao) * enquadramento.distancia,
      Math.cos(elevacao) * enquadramento.distancia,
    );
    camera.lookAt(0, enquadramento.alvo, 0);
    const limites = limitesNaTela(camera, pontos);
    const ocupacao = Math.max(
      (limites.direita - limites.esquerda) / 2 / (1 - margens.lados),
      (limites.cima - limites.baixo) / 2 / (1 - margens.altura),
    );
    enquadramento.alvo +=
      (((limites.cima + limites.baixo) / 2) * tangente * enquadramento.distancia) / Math.cos(elevacao);
    enquadramento.distancia *= ocupacao;
  }
  return enquadramento;
}
