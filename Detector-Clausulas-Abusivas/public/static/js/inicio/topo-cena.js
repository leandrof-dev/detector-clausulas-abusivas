/* Cena 3D do topo: fundo, piso espelhado, luzes, o tom colorido do ambiente e o carro (public/static/models/car.glb).
   criarCenaDoTopo() monta tudo e devolve as peças que a animação (topo.js) controla.
   Arranjos (o CSS escolhe, na variável --arranjo do #topo): "computador" = texto à esquerda e carro à direita;
   "empilhado" = celular em pé, carro em cima e texto embaixo; "deitado" = celular deitado. */
import * as THREE from 'three'; // biblioteca 3D. Ex.: new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material)
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js'; // prepara as luzes retangulares. Ex.: RectAreaLightUniformsLib.init()
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'; // "sala" que dá reflexos realistas. Ex.: new RoomEnvironment()
import { Reflector } from 'three/addons/objects/Reflector.js'; // superfície espelhada. Ex.: new Reflector(new THREE.PlaneGeometry(9, 9))
import { modoLeve } from '../comum/desempenho.js';
import { carregarModelo } from '../comum/modelo-3d.js';
import { telaComMouse } from '../comum/utilidades.js';

/** Cor de fundo da cena (a mesma do fundo da página). */
function corDeFundo() {
  const cor = 0x04070d;
  return cor;
}

/* Shader do piso espelhado: borra o reflexo aos poucos com a distância, clareia perto do carro
   e some longe; sem "tone mapping" e com mistura neutra = mesma cor do fundo, sem emenda no horizonte. */
function shaderDoPiso() {
  const shader = {
    name: 'Refl',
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
    vec4 tp(vec2 o) {
      return texture2DProj(tDiffuse, vUv + vec4(o * vUv.w, 0.0, 0.0));
    }
    void main() {
      float d = length(vW.xz);
      float rd = 0.0016 + 0.0105 * smoothstep(0.2, 5.5, d);
      float a0 = 6.2831 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      vec4 b = tp(vec2(0.0)) * 0.16;
      for (int i = 0; i < 8; i++) {
        float a = a0 + float(i) * 0.785398;
        vec2 o = vec2(cos(a), sin(a)) * rd * (i % 2 == 0 ? 1.0 : 0.55);
        b += tp(o * vec2(0.5625, 1.0)) * 0.105;
      }
      vec3 c = b.rgb / max(b.a, 0.0001);
      c = c * (1.0 + c / 4.0) / (1.0 + c);
      float f = 1.0 - smoothstep(2.0, 9.0, d);
      float near = 1.0 + 0.35 * (1.0 - smoothstep(0.0, 2.4, d));
      gl_FragColor = vec4(c * color, b.a * f * 0.62 * near);
      #include <colorspace_fragment>
    }`,
  };
  return shader;
}

/* Brilho "perolado" só nas bordas e curvas da lataria (a cor original não muda).
   uPc = cor do brilho, uPk = força; `termoBrilho` decide o quanto superfícies ásperas brilham. */
function brilhoPerolado(termoBrilho) {
  const trecho = `#include <emissivemap_fragment>
  {
    float fr = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.2);
    float gl = clamp((metalnessFactor * 0.6 + 0.4) * ${termoBrilho} * 1.6, 0.0, 1.0);
    totalEmissiveRadiance += uPc * uPk * fr * gl;
  }`;
  return trecho;
}

/** Textura com um degradê redondo (para o brilho e a sombra no chão). */
function gradienteRedondo(paradas) {
  const tela = document.createElement('canvas');
  tela.width = 256;
  tela.height = 256;
  const contexto = tela.getContext('2d');
  const gradiente = contexto.createRadialGradient(128, 128, 0, 128, 128, 128);
  paradas.forEach(([posicao, cor]) => gradiente.addColorStop(posicao, cor));
  contexto.fillStyle = gradiente;
  contexto.fillRect(0, 0, 256, 256);
  const textura = new THREE.CanvasTexture(tela);
  textura.colorSpace = THREE.SRGBColorSpace;
  return textura;
}

/** Fundo: escuro onde há texto, cinza-azulado claro ao redor do carro e no piso (o piso espelha este fundo).
    `margem` (em pixels) estende o desenho para cima e para baixo, sem esticar nada: é o fundo do quadro 4:3 do
    computador, em que o desenho original fica na faixa 16:9 do meio.
    Ex.: desenharFundo() → 1024×512 · desenharFundo(85) → 1024×682, com o desenho de sempre entre y 85 e 597 */
function desenharFundo(margem = 0) {
  const tela = document.createElement('canvas');
  tela.width = 1024;
  tela.height = 512 + 2 * margem;
  const contexto = tela.getContext('2d');
  contexto.translate(0, margem); // daqui em diante, as mesmas coordenadas do desenho original (0 a 512)
  // degradê vertical (acima e abaixo dele continuam as cores das pontas)
  const vertical = contexto.createLinearGradient(0, 0, 0, 512);
  [
    [0, '#060a13'],
    [0.12, '#0b1220'],
    [0.24, '#18223a'],
    [0.34, '#2e3a52'],
    [0.42, '#566279'],
    [0.49, '#7a869d'],
    [0.56, '#6c7890'],
    [0.66, '#4c5871'],
    [0.78, '#333d54'],
    [0.9, '#1f2739'],
    [1, '#161d2c'],
  ].forEach(([posicao, cor]) => vertical.addColorStop(posicao, cor));
  contexto.fillStyle = vertical;
  contexto.fillRect(0, -margem, 1024, 512 + 2 * margem);
  // clarão atrás do carro
  const clarao = contexto.createRadialGradient(640, 230, 0, 640, 230, 430);
  clarao.addColorStop(0, 'rgba(215,226,247,.34)');
  clarao.addColorStop(0.6, 'rgba(150,170,205,.1)');
  clarao.addColorStop(1, 'rgba(150,170,205,0)');
  contexto.fillStyle = clarao;
  contexto.fillRect(0, -margem, 1024, 512 + 2 * margem);
  // escurece a esquerda, onde fica o texto
  const lateral = contexto.createLinearGradient(0, 0, 1024, 0);
  lateral.addColorStop(0, 'rgba(4,7,13,.66)');
  lateral.addColorStop(0.25, 'rgba(4,7,13,.5)');
  lateral.addColorStop(0.5, 'rgba(4,7,13,.28)');
  lateral.addColorStop(0.78, 'rgba(4,7,13,0)');
  contexto.fillStyle = lateral;
  contexto.fillRect(0, -margem, 1024, 512 + 2 * margem);
  // arcos de luz e a linha do horizonte
  contexto.shadowColor = 'rgba(150,190,255,.8)';
  contexto.shadowBlur = 24;
  contexto.lineWidth = 3;
  [
    [1010, -110, 540, 430, 0.3],
    [1180, -40, 360, 330, 0.2],
  ].forEach(([x, y, raioX, raioY, opacidade]) => {
    contexto.strokeStyle = 'rgba(190,215,255,' + opacidade + ')';
    contexto.beginPath();
    contexto.ellipse(x, y, raioX, raioY, 0, 0, 6.283);
    contexto.stroke();
  });
  contexto.strokeStyle = 'rgba(235,243,255,.55)';
  contexto.beginPath();
  contexto.moveTo(0, 398);
  contexto.bezierCurveTo(260, 410, 640, 452, 1024, 520);
  contexto.stroke();
  const textura = new THREE.CanvasTexture(tela);
  textura.colorSpace = THREE.SRGBColorSpace;
  return textura;
}

/** Fundo do celular em pé, desenhado na proporção da tela (esticar o fundo deitado borrava tudo).
    `centro` = altura do carro na tela (0 = topo, 1 = base): a faixa clara fica atrás do carro e o chão
    escurece embaixo dele, onde fica o texto. Ex.: desenharFundoEmPe(0.3, 0.59) */
function desenharFundoEmPe(centro, proporcao) {
  const tela = document.createElement('canvas');
  const largura = 640;
  const altura = Math.round(largura / Math.min(1, Math.max(0.4, proporcao)));
  const contexto = tela.getContext('2d');
  const y = (fracao) => Math.min(1, Math.max(0, fracao));
  tela.width = largura;
  tela.height = altura;
  // degradê vertical: as mesmas cores do fundo do computador, com a parte clara na altura do carro
  const vertical = contexto.createLinearGradient(0, 0, 0, altura);
  [
    [0, '#060a13'],
    [y(centro - 0.24), '#0b1220'],
    [y(centro - 0.13), '#18223a'],
    [y(centro - 0.06), '#2e3a52'],
    [y(centro - 0.01), '#566279'],
    [y(centro + 0.05), '#7a869d'],
    [y(centro + 0.1), '#6c7890'],
    [y(centro + 0.16), '#4c5871'],
    [y(centro + 0.24), '#2a3348'],
    [y(centro + 0.36), '#141b2a'],
    [1, '#0a0f1a'],
  ].forEach(([posicao, cor]) => vertical.addColorStop(posicao, cor));
  contexto.fillStyle = vertical;
  contexto.fillRect(0, 0, largura, altura);
  // clarão atrás do carro
  const clarao = contexto.createRadialGradient(
    largura * 0.5,
    altura * centro,
    0,
    largura * 0.5,
    altura * centro,
    largura * 0.62,
  );
  clarao.addColorStop(0, 'rgba(215,226,247,.3)');
  clarao.addColorStop(0.6, 'rgba(150,170,205,.09)');
  clarao.addColorStop(1, 'rgba(150,170,205,0)');
  contexto.fillStyle = clarao;
  contexto.fillRect(0, 0, largura, altura);
  // arcos de luz no alto, à direita, e a linha do horizonte passando embaixo do carro
  contexto.shadowColor = 'rgba(150,190,255,.8)';
  contexto.shadowBlur = 18;
  contexto.lineWidth = 2.5;
  [
    [largura * 1.02, altura * (centro - 0.3), largura * 0.72, altura * 0.3, 0.28],
    [largura * 1.2, altura * (centro - 0.26), largura * 0.5, altura * 0.22, 0.18],
  ].forEach(([x, cy, raioX, raioY, opacidade]) => {
    contexto.strokeStyle = 'rgba(190,215,255,' + opacidade + ')';
    contexto.beginPath();
    contexto.ellipse(x, cy, raioX, raioY, 0, 0, 6.283);
    contexto.stroke();
  });
  contexto.strokeStyle = 'rgba(235,243,255,.4)';
  contexto.beginPath();
  contexto.moveTo(0, altura * (centro + 0.1));
  contexto.bezierCurveTo(
    largura * 0.3,
    altura * (centro + 0.105),
    largura * 0.66,
    altura * (centro + 0.125),
    largura,
    altura * (centro + 0.165),
  );
  contexto.stroke();
  const textura = new THREE.CanvasTexture(tela);
  textura.colorSpace = THREE.SRGBColorSpace;
  return textura;
}

/** Deita um objeto no chão (plano XZ), na altura pedida, e o coloca na cena. */
function deitar(cena, objeto, altura) {
  objeto.rotation.x = -Math.PI / 2;
  objeto.position.y = altura;
  cena.add(objeto);
  return objeto;
}

/** Piso espelhado; o reflexo é desenhado a cada `reflexo.saltos` quadros (2 no normal, 3 no modo leve)
    e sem o fundo: só o carro aparece no piso. */
function criarPiso(cena, reflexo) {
  const piso = new Reflector(new THREE.PlaneGeometry(60, 60), {
    shader: shaderDoPiso(),
    textureWidth: 512,
    textureHeight: 512,
    color: new THREE.Color(1, 1, 1),
    clipBias: 0.003,
  });
  const desenharReflexo = piso.onBeforeRender;
  const contagem = { quadro: 0 };

  deitar(cena, piso, 0);
  piso.material.transparent = true;
  piso.material.depthWrite = false;
  piso.renderOrder = 2;
  piso.onBeforeRender = function (renderer, scene, ...resto) {
    const naVez = contagem.quadro++ % reflexo.saltos === 0;
    if (naVez || reflexo.redesenhar) {
      reflexo.redesenhar = false; // pedido avulso (o reflexo guardado ficou velho ou foi apagado)
      const fundo = scene.background;
      const alfa = renderer.getClearAlpha();
      scene.background = null;
      renderer.setClearColor(0x000000, 0);
      desenharReflexo.call(this, renderer, scene, ...resto);
      scene.background = fundo;
      renderer.setClearColor(corDeFundo(), alfa);
    }
  };
  return piso;
}

/** Brilho colorido no chão (a cor muda com a etapa) e dois anéis finos em volta do carro. */
function criarBrilhoEAneis(cena) {
  const brilho = deitar(
    cena,
    new THREE.Mesh(
      new THREE.PlaneGeometry(15, 15),
      new THREE.MeshBasicMaterial({
        map: gradienteRedondo([
          [0, '#fff'],
          [1, 'rgba(255,255,255,0)'],
        ]),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    ),
    0.004,
  );
  brilho.renderOrder = 3;
  [
    [3.4, 0.3],
    [4.5, 0.16],
  ].forEach(([raio, opacidade]) =>
    deitar(
      cena,
      new THREE.Mesh(
        new THREE.RingGeometry(raio, raio + 0.025, 160),
        new THREE.MeshBasicMaterial({
          color: 0x9cc2ff,
          transparent: true,
          opacity: opacidade,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      ),
      0.006,
    ),
  );
  return brilho;
}

/* Tom colorido do ambiente: duas manchas de luz na cor da etapa, somadas à imagem como a mistura "screen"
   (clareia sem escurecer nada). Antes era uma camada do CSS com mix-blend-mode, que obrigava o navegador a
   misturar a tela inteira a cada quadro; desenhada aqui, custa um retângulo só. Mancha = centro x, centro y,
   raio x, raio y, em frações da tela (y de cima para baixo), como no radial-gradient do CSS.
   O retângulo também entra no desenho do reflexo do piso, e lá o alfa dele (uCobertura) decide o quanto o chão
   espelhado cobre o fundo: rolando, o chão vira um espelho escuro na cor da etapa; parado no começo, mostra o
   fundo claro. Com o alfa sempre 1, o chão ficava escuro até o tom desligar e então clareava de uma vez. */
function shaderDoTom() {
  const shader = {
    vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }`,
    fragmentShader: `
    uniform vec3 uCor;
    uniform float uForca;
    uniform float uCobertura;
    uniform vec4 uMancha1;
    uniform vec4 uMancha2;
    varying vec2 vUv;
    float mancha(vec4 m, float alfa, float fim) {
      float r = length((vec2(vUv.x, 1.0 - vUv.y) - m.xy) / m.zw);
      return alfa * (1.0 - clamp(r / fim, 0.0, 1.0));
    }
    void main() {
      float a1 = mancha(uMancha1, 0.22, 0.72);
      float a2 = mancha(uMancha2, 0.16, 0.70);
      gl_FragColor = vec4(uCor * (a1 + a2 - a1 * a2) * uForca, uCobertura);
    }`,
  };
  return shader;
}

/** Retângulo do tamanho da tela com o tom do ambiente (desenhado por último, sem profundidade). */
function criarTomDoAmbiente(cena) {
  const uniforms = {
    uCor: { value: new THREE.Color(1, 0.33, 0.4) }, // cor da etapa, já em sRGB (como no CSS)
    uForca: { value: 0 }, // 0 parado no começo; até 0,75 rolando
    uCobertura: { value: 0 }, // quanto o chão espelhado cobre o fundo: 0 parado no começo; até 1 rolando
    uMancha1: { value: new THREE.Vector4(0.66, 0.62, 0.38, 0.48) },
    uMancha2: { value: new THREE.Vector4(0.66, 0.92, 0.6, 0.3) },
  };
  const tom = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      ...shaderDoTom(),
      uniforms,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcColorFactor, // resultado = tom + imagem × (1 − tom): a mistura "screen"
      // no alfa, uma camada comum: no reflexo do piso, o chão fica coberto na medida de uCobertura
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    }),
  );
  tom.frustumCulled = false;
  tom.renderOrder = 10;
  tom.visible = false;
  cena.add(tom);
  return tom;
}

/** Grupo do carro (é ele que gira); a sombra embaixo gira junto. */
function criarGrupoDoCarro(cena) {
  const carro = new THREE.Group();
  const sombra = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 6.4),
    new THREE.MeshBasicMaterial({
      map: gradienteRedondo([
        [0, '#000'],
        [1, 'rgba(0,0,0,0)'],
      ]),
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  sombra.rotation.x = -Math.PI / 2;
  sombra.position.y = 0.008;
  carro.add(sombra);
  cena.add(carro);
  return carro;
}

/** Vidro sem passe de transmissão (bem mais leve): escuro, liso e meio transparente. */
function ajustarVidro(material) {
  material.transmission = 0;
  material.transmissionMap = null;
  material.thickness = 0;
  material.transparent = true;
  material.opacity = 0.55;
  material.color.multiplyScalar(0.15);
  material.roughness = Math.min(material.roughness, 0.08);
  material.depthWrite = false;
  material.envMapIntensity = 1;
}

/** Pintura fosca acetinada: sem verniz, aspereza alta e "sheen" suave; a cor original continua. */
function ajustarPintura(material) {
  material.roughnessMap = null;
  material.metalnessMap = null;
  material.roughness = 0.5;
  material.metalness = 0.4;
  material.envMapIntensity = 0.6;
  if ('clearcoat' in material) material.clearcoat = 0;
  if ('specularIntensity' in material) material.specularIntensity = 0.32;
  if ('sheen' in material) {
    material.sheen = 0.4;
    material.sheenRoughness = 0.6;
    material.sheenColor = new THREE.Color(0.34, 0.4, 0.52);
  }
  material.aoMapIntensity = 0.3;
}

/** Materiais do modelo: brilho perolado nas bordas, pintura fosca e vidro leve. Faróis e luzes ficam como estão. */
function ajustarMaterial(material, perolado, anisotropia) {
  if (material) {
    ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap'].forEach((mapa) => {
      if (material[mapa]) material[mapa].anisotropy = anisotropia;
    });
    if (material.transmission > 0) {
      ajustarVidro(material);
    } else if (!(material.emissive && material.emissive.getHex() !== 0)) {
      const pintura = material.name === 'CarPaint';
      // pintura: o brilho perolado não depende da aspereza (0.55 fixo); nos demais, superfícies lisas brilham mais
      const termoBrilho = pintura ? '0.55' : '(1.0-roughnessFactor)';
      material.envMapIntensity = 0.45;
      material.onBeforeCompile = (shader) => {
        shader.uniforms.uPc = perolado.cor;
        shader.uniforms.uPk = perolado.forca;
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform vec3 uPc;uniform float uPk;')
          .replace('#include <emissivemap_fragment>', brilhoPerolado(termoBrilho));
      };
      if (pintura) {
        ajustarPintura(material);
        material.customProgramCacheKey = () => 'pearl-matte';
      } else {
        material.customProgramCacheKey = () => 'pearl';
      }
      material.needsUpdate = true;
    }
  }
}

/** Coloca o modelo no grupo do carro: centralizado, com 4,6 de comprimento e apoiado no chão. */
function colocarModelo(gltf, carro, perolado, anisotropia) {
  const modelo = gltf.scene;
  modelo.updateMatrixWorld(true);
  const limites = new THREE.Box3().setFromObject(modelo);
  const tamanho = limites.getSize(new THREE.Vector3());
  const centro = limites.getCenter(new THREE.Vector3());
  const escala = 4.6 / Math.max(tamanho.z, tamanho.x);
  const ajuste = new THREE.Group();
  ajuste.add(modelo);
  ajuste.scale.setScalar(escala);
  ajuste.position.set(-centro.x * escala, -limites.min.y * escala, -centro.z * escala);
  modelo.traverse((objeto) => {
    if (objeto.isMesh) {
      objeto.frustumCulled = false;
      [].concat(objeto.material).forEach((material) => ajustarMaterial(material, perolado, anisotropia));
    }
  });
  carro.add(ajuste);
}

/** Arranjo do topo escolhido pelo CSS (variável --arranjo do #topo). Ex.: "computador", "empilhado" ou "deitado" */
function arranjoDoTopo(canvas) {
  const arranjo = getComputedStyle(canvas.parentElement).getPropertyValue('--arranjo').trim() || 'computador';
  return arranjo;
}

/** Celular em pé: o fundo é redesenhado na proporção da tela, com a parte clara na altura do carro
    (só quando muda de verdade, por exemplo ao girar o aparelho). */
function trocarFundoEmPe(pecas, centro, proporcao) {
  const fundo = pecas.fundoEmPe;
  if (!fundo.textura || Math.abs(fundo.centro - centro) > 0.015 || Math.abs(fundo.proporcao - proporcao) > 0.03) {
    if (fundo.textura) fundo.textura.dispose();
    fundo.textura = desenharFundoEmPe(centro, proporcao);
    fundo.centro = centro;
    fundo.proporcao = proporcao;
  }
  pecas.cena.background = fundo.textura;
}

/** Enquadramento do carro no computador: um quadro virtual 4:3 visto por uma câmera fixa, com a mesma largura de cena
    à vista do 16:9 de antes (o carro ocupa a mesma fração da largura) e mais cena acima e abaixo. Em telas 16:9 ou
    mais largas aparece a faixa do meio desse quadro (igual a antes); nas mais estreitas, até 4:3, aparece mais da
    altura e o carro continua do mesmo tamanho (com o quadro 16:9, ele era ampliado para cobrir a altura: numa janela
    de 1263×900, ficava 27% maior). Os vídeos do giro parado são gravados nesse quadro (1920×1440), com esta câmera.
    Ex.: enquadramentoDoComputador() → { proporcao: 1.33, campoDeVisao: 39.3, distancia: 9.81, faixa16por9: 0.75, … } */
export function enquadramentoDoComputador() {
  const meiaAltura = Math.tan(0.2618); // campo de visão de 30° no quadro 16:9 de antes
  const proporcao = 4 / 3;
  const enquadramento = {
    proporcao,
    campoDeVisao: THREE.MathUtils.radToDeg(2 * Math.atan((meiaAltura * 16) / 9 / proporcao)),
    distancia: 4.3 / (0.46 * 2 * meiaAltura * (16 / 9)), // a mesma do 16:9 de antes
    faixa16por9: (9 / 16) * proporcao, // altura da faixa 16:9 dentro do quadro (as manchas de cor ficam nela)
    // reflexo do piso no quadro inteiro: o mesmo dos vídeos do giro (metade de 1920×1440), em qualquer tela. Pela
    // resolução da tela, o chão da cena 3D saía mais borrado ("fosco") que o do vídeo em telas menores, no modo leve
    // ou com a resolução reduzida, e mudava de repente quando o vídeo assumia
    reflexo: { largura: 960, altura: 720 },
  };
  return enquadramento;
}

/** Fundo do quadro 4:3: o desenho de sempre na faixa 16:9 do meio, continuando acima e abaixo (feito uma vez só). */
function fundoDoComputador(pecas, faixa16por9) {
  if (!pecas.fundoComputador) {
    pecas.fundoComputador = desenharFundo(Math.round((512 * (1 / faixa16por9 - 1)) / 2));
  }
  return pecas.fundoComputador;
}

/** Computador: mostra a parte da tela do quadro virtual 4:3, como o object-fit: cover do CSS faz com o vídeo do giro
    (o quadro cobre a tela e as sobras são cortadas igualmente dos dois lados), mas desenhando só a parte que aparece.
    O carro fica 7% à direita do meio do quadro; o fundo e as manchas de cor acompanham o quadro. */
function enquadrarComputador(pecas, largura, altura) {
  const { proporcao, campoDeVisao, faixa16por9, reflexo } = enquadramentoDoComputador();
  const quadro = { largura: Math.max(largura, altura * proporcao) };
  quadro.altura = quadro.largura / proporcao;
  const sobra = { x: (quadro.largura - largura) / 2, y: (quadro.altura - altura) / 2 }; // cortado de cada lado
  const inicioDaFaixa = (1 - faixa16por9) / 2;
  const fundo = fundoDoComputador(pecas, faixa16por9);
  // o desenho original (512 de altura) fica exatamente na faixa 16:9 (corrige o arredondamento da margem)
  const escalaVertical = 512 / fundo.image.height / faixa16por9;
  const tom = pecas.tom.material.uniforms;
  // mancha de cor (centro e raios em frações da faixa 16:9) → frações da parte que aparece
  const mancha = (x, y, raioX, raioY) => [
    (x * quadro.largura - sobra.x) / largura,
    ((inicioDaFaixa + y * faixa16por9) * quadro.altura - sobra.y) / altura,
    (raioX * quadro.largura) / largura,
    (raioY * faixa16por9 * quadro.altura) / altura,
  ];

  pecas.camera.aspect = proporcao;
  pecas.camera.fov = campoDeVisao;
  pecas.camera.setViewOffset(quadro.largura, quadro.altura, sobra.x - quadro.largura * 0.07, sobra.y, largura, altura);
  pecas.cena.background = fundo;
  fundo.repeat.set(largura / quadro.largura, (altura / quadro.altura) * escalaVertical);
  fundo.offset.set(sobra.x / quadro.largura, 0.5 - (0.5 - sobra.y / quadro.altura) * escalaVertical);
  tom.uMancha1.value.set(...mancha(0.66, 0.62, 0.38, 0.48));
  tom.uMancha2.value.set(...mancha(0.66, 0.92, 0.6, 0.3));
  pecas.piso
    .getRenderTarget()
    .setSize(
      Math.round((reflexo.largura * largura) / quadro.largura),
      Math.round((reflexo.altura * altura) / quadro.altura),
    );
}

/** Ajusta o desenho à tela e ao arranjo. Computador: carro um pouco à direita do meio (o texto ocupa a esquerda).
    Celular em pé: carro centralizado no espaço reservado para ele (.lugar-do-carro), acima do texto.
    Celular deitado: carro bem à direita. */
function ajustarTamanho(pecas) {
  const largura = Math.max(1, pecas.canvas.clientWidth);
  const altura = Math.max(1, pecas.canvas.clientHeight);
  const arranjo = arranjoDoTopo(pecas.canvas);
  const deslocamento = { x: -largura * 0.07, y: 0 };
  const tom = pecas.tom.material.uniforms;

  pecas.arranjo = arranjo;
  pecas.alturaDaTela = altura;
  pecas.renderizador.setSize(largura, altura, false);
  pecas.camera.aspect = largura / altura;
  pecas.camera.fov = 30;
  if (arranjo === 'computador') {
    enquadrarComputador(pecas, largura, altura);
  } else if (arranjo === 'empilhado' && pecas.lugarDoCarro) {
    const lugar = pecas.lugarDoCarro.getBoundingClientRect();
    const tela = pecas.canvas.getBoundingClientRect();
    const centro = Math.min(0.6, Math.max(0.15, (lugar.top - tela.top + lugar.height * 0.47) / altura));
    pecas.alturaDoLugar = Math.max(60, lugar.height);
    deslocamento.x = 0;
    deslocamento.y = altura * (0.5 - centro); // sobe a imagem até o carro ficar no meio do espaço dele
    trocarFundoEmPe(pecas, centro, largura / altura);
    tom.uMancha1.value.set(0.5, centro + 0.05, 0.62, 0.2);
    tom.uMancha2.value.set(0.5, centro + 0.14, 0.9, 0.1);
  } else {
    if (arranjo === 'deitado') deslocamento.x = -largura * 0.22;
    pecas.cena.background = pecas.fundoDeitado;
    tom.uMancha1.value.set(arranjo === 'deitado' ? 0.76 : 0.66, 0.62, 0.38, 0.48);
    tom.uMancha2.value.set(arranjo === 'deitado' ? 0.76 : 0.66, 0.92, 0.6, 0.3);
  }
  if (arranjo !== 'computador') {
    // celular: o desenho tem o formato da tela e o reflexo acompanha a resolução dele
    pecas.camera.setViewOffset(largura, altura, deslocamento.x, deslocamento.y, largura, altura);
    pecas.piso
      .getRenderTarget()
      .setSize(largura * pecas.resolucao * pecas.reflexo.escala, altura * pecas.resolucao * pecas.reflexo.escala);
  }
  pecas.reflexo.redesenhar = true; // mudar o tamanho apaga o reflexo guardado: redesenha já no próximo quadro
}

/** Muda a resolução do desenho (a regra que decide quando fica em comum/desempenho.js). */
export function mudarResolucao(pecas, valor) {
  pecas.resolucao = valor;
  pecas.renderizador.setPixelRatio(valor);
  ajustarTamanho(pecas);
}

/** Reflexo do piso: desenhado a cada 2 quadros (3 no modo leve). No celular, com um pouco menos de resolução que o
    desenho (no modo leve, ainda menor). No computador, a resolução é fixa, a mesma dos vídeos do giro
    (enquadramentoDoComputador); a escala abaixo só vale se uma janela pequena virar um arranjo de celular. */
function configurarReflexo(reflexo) {
  const leve = modoLeve();
  reflexo.escala = leve ? 0.3 : telaComMouse() ? 0.5 : 0.35;
  reflexo.saltos = leve ? 3 : 2;
}

/** Monta a cena do topo e devolve as peças que a animação controla. `resolucao` vem de comum/desempenho.js. */
export function criarCenaDoTopo(resolucao) {
  const canvas = document.getElementById('tela-topo');
  const renderizador = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const cena = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  // luzes: principal (quase branca, à frente) e contraluz (atrás, na cor da etapa)
  const luzPrincipal = new THREE.RectAreaLight(0xffffff, 6, 6, 2.6);
  const contraluz = new THREE.RectAreaLight(0x2f7dff, 6, 7, 2.2);
  const perolado = { cor: { value: new THREE.Color() }, forca: { value: 0 } };
  const reflexo = { escala: 0.5, saltos: 2, redesenhar: false };

  configurarReflexo(reflexo);
  renderizador.setPixelRatio(resolucao);
  renderizador.setClearColor(corDeFundo(), 1);
  renderizador.toneMapping = THREE.ACESFilmicToneMapping;
  renderizador.toneMappingExposure = 1;
  RectAreaLightUniformsLib.init();
  cena.environment = new THREE.PMREMGenerator(renderizador).fromScene(new RoomEnvironment(), 0.04).texture;
  contraluz.position.set(5, 2.4, -4.5);
  contraluz.lookAt(0, 0.8, 0);
  cena.add(luzPrincipal, contraluz);

  const pecas = {
    canvas,
    lugarDoCarro: document.querySelector('.lugar-do-carro'),
    renderizador,
    cena,
    camera,
    luzPrincipal,
    contraluz,
    reflexo,
    piso: criarPiso(cena, reflexo),
    brilho: criarBrilhoEAneis(cena),
    carro: criarGrupoDoCarro(cena),
    tom: criarTomDoAmbiente(cena),
    fundoDeitado: desenharFundo(),
    fundoComputador: null, // feito na primeira vez que o arranjo do computador aparece
    fundoEmPe: { textura: null, centro: 0, proporcao: 0 },
    perolado,
    resolucao,
    arranjo: 'computador',
    carroPronto: false,
    alturaDaTela: 1,
    alturaDoLugar: 200,
  };
  const anisotropia = Math.min(8, renderizador.capabilities.getMaxAnisotropy());
  const observador = new ResizeObserver(() => ajustarTamanho(pecas));
  carregarModelo('/static/models/car.glb', (gltf) => {
    colocarModelo(gltf, pecas.carro, perolado, anisotropia);
    pecas.carroPronto = true; // daqui em diante o giro parado pode passar para o vídeo (a cena 3D sabe voltar)
  });
  observador.observe(canvas);
  if (pecas.lugarDoCarro) observador.observe(pecas.lugarDoCarro); // o espaço do carro muda quando o texto muda
  // o aparelho não aguentou o ritmo: reflexo mais leve a partir de agora
  addEventListener('modo-leve', () => {
    configurarReflexo(reflexo);
    ajustarTamanho(pecas);
  });
  ajustarTamanho(pecas);
  return pecas;
}
