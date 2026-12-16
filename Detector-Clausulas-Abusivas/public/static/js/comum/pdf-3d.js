/* PDF 3D (public/static/models/pdf.glb): uma prancheta com a folha de um contrato, nas cores de um PDF (placa
   vermelha, folha branca e texto escuro). É o símbolo do envio do contrato: fica embaixo do botão "Enviar meu PDF",
   na página inicial, e ao lado da janela de envio, na página "Envie seu PDF". No alto do Histórico PDF, a folha troca
   o contrato por uma lista de análises (a opção aoMontar, com o comum/folha-do-historico.js).
   Entra na tela subindo e girando até a pose, flutua devagar e se inclina para o lado do mouse e da rolagem. Quando o
   mouse passa por cima dele (ou de um dos "gatilhos", como o botão "Enviar meu PDF"), um traço dourado passa na
   diagonal, do canto de cima, à esquerda, até o de baixo, à direita (o brilho de desenho animado), e ele dá uma
   mexidinha para os lados. O traço é desenhado no próprio PDF (no shader de cada peça), então só aparece em cima dele
   e acompanha a inclinação e a mexida. Em telas de toque, sem mouse, o traço passa uma vez quando o PDF termina de
   entrar. Com as animações pausadas, fica parado: o traço aparece no meio e apaga, sem andar e sem a mexida. O alto
   contraste não muda o 3D, só tira a luz de trás dele (CSS).
   Nítido em qualquer tela: desenha com pelo menos 2 pixels por ponto da tela (o modelo é leve) e com antisserrilhado,
   sem a resolução que se adapta dos outros 3D. */
import * as THREE from 'three'; // biblioteca 3D. Ex.: new THREE.PerspectiveCamera(22, 1, 0.1, 30)
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'; // reflexos. Ex.: new RoomEnvironment()
import { criarRitmo, modoLeve, quadroDaVez } from './desempenho.js';
import { carregarModelo } from './modelo-3d.js';
import { limitar, movimentoReduzido, observarVisibilidade, seguir, suave, telaComMouse } from './utilidades.js';

/* ---------- tempos, curvas e resolução ---------- */

/** Durações dos efeitos, em milissegundos: a entrada, a passagem do traço dourado e a mexidinha.
    Ex.: duracoes().traco → 650 */
function duracoes() {
  const tempos = { entrada: 1500, traco: 650, mexida: 950 };
  return tempos;
}

/** Curva de 0 a 1 que passa um pouco do fim e volta: a entrada "assenta" no lugar. Ex.: passarEVoltar(1) → 1 ·
    passarEVoltar(0.7) → 1,04 */
function passarEVoltar(x) {
  const forca = 1.3;
  const curva = 1 + (forca + 1) * Math.pow(x - 1, 3) + forca * Math.pow(x - 1, 2);
  return curva;
}

/** Pixels por ponto da tela: pelo menos 2 (numa tela comum, o 3D é desenhado com o dobro de pixels e reduzido, sem
    serrilhado nem borrão) e no máximo 3; no modo leve, de 1,5 a 2. Ex.: numa tela comum, resolucaoNitida() → 2 */
function resolucaoNitida() {
  const densidade = window.devicePixelRatio || 1;
  const resolucao = modoLeve() ? Math.min(Math.max(densidade, 1.5), 2) : Math.min(Math.max(densidade, 2), 3);
  return resolucao;
}

/* ---------- o movimento: entrada, flutuação, ponteiro e brilho ---------- */

/** Quanto da entrada já passou, de 0 a 1 (com as animações pausadas, já está no fim).
    Ex.: na metade da entrada, progressoDaEntrada(estado, agora) → 0.5 */
function progressoDaEntrada(estado, agora) {
  const inicio = estado.entrada.inicio;
  let progresso = inicio === null ? 0 : limitar((agora - inicio) / duracoes().entrada);
  if (movimentoReduzido()) progresso = 1;
  return progresso;
}

/** Começa a entrada quando o modelo já chegou e pelo menos um terço do quadro está na tela (o quadro aparece junto,
    pelo CSS da classe .apareceu). Em telas de toque, que não têm o mouse para acender o brilho, o traço dourado fica
    marcado para passar quando o PDF assenta, perto do fim da entrada.
    Ex.: comecarEntrada(estado, quadro.getBoundingClientRect(), agora) */
function comecarEntrada(estado, caixa, agora) {
  const visivel = Math.min(caixa.bottom, innerHeight) - Math.max(caixa.top, 0);
  if (estado.carregado && estado.entrada.inicio === null && visivel > caixa.height / 3) {
    estado.entrada.inicio = agora;
    estado.quadro.classList.add('apareceu');
    if (!telaComMouse()) estado.brilho.inicio = agora + duracoes().entrada * 0.8;
  }
}

/** Liga o traço dourado e a mexidinha, se os anteriores já tiverem terminado (passar o mouse várias vezes seguidas
    não faz o traço voltar do começo no meio do caminho). Ex.: acender(estado, performance.now()) */
function acender(estado, agora) {
  const tempos = duracoes();
  if (agora - estado.brilho.inicio > Math.max(tempos.traco, tempos.mexida)) {
    estado.brilho.inicio = agora;
  }
}

/** O traço e a mexida neste instante. `traco` é a posição do traço na diagonal do PDF: -1 no canto de cima, à
    esquerda, e 1 no de baixo, à direita (ele começa e termina fora do PDF, de -1,2 a 1,3, rápido e com uma leve
    freada nas pontas, como um brilho de desenho animado); `forca` vai de 0 (apagado) a 1. A mexida vai de -1 a 1,
    duas vezes e meia para cada lado, cada vez menor. Com as animações pausadas, o traço fica parado no meio e só
    acende e apaga, sem mexida. Antes do começo (o traço marcado para o fim da entrada), tudo fica parado.
    Ex.: efeitoDoBrilho(estado, inicioDoBrilho + 325) → { traco: 0.05, forca: 1, mexida: -0.34, ativo: true } */
function efeitoDoBrilho(estado, agora) {
  const tempos = duracoes();
  const passado = agora - estado.brilho.inicio;
  const parado = movimentoReduzido();
  const passagem = limitar(passado / tempos.traco);
  const mexida = limitar(passado / tempos.mexida);
  const passando = passado >= 0 && passagem < 1;
  let forca = passando ? 1 : 0;
  if (parado) forca = passando ? Math.sin(passagem * Math.PI) : 0;
  const efeito = {
    traco: parado ? 0 : -1.2 + (passagem + suave(passagem)) * 1.25,
    forca,
    mexida: parado || passado < 0 || mexida >= 1 ? 0 : Math.sin(mexida * Math.PI * 5) * Math.pow(1 - mexida, 2),
    ativo: passado >= 0 && passado < Math.max(tempos.traco, tempos.mexida),
  };
  return efeito;
}

/** Pinta o traço dourado: passa a posição e a força dele para o shader das peças do PDF e, enquanto ele aparece, a
    conta que leva cada ponto da tela para as medidas do próprio PDF (o traço acompanha a inclinação e a mexida).
    Ex.: pintarTraco(estado, { traco: -1.2, forca: 0 }) → PDF nas cores normais */
function pintarTraco(estado, efeito) {
  const { uniformes, apoio } = estado.brilho;
  uniformes.uTraco.value = efeito.traco;
  uniformes.uForcaDoTraco.value = efeito.forca;
  if (apoio && efeito.forca > 0) {
    estado.grupo.updateMatrixWorld(true);
    uniformes.uParaOPdf.value.copy(apoio.matrixWorld).invert();
  }
}

/** Move o PDF: a entrada (sobe girando, de um pouco menor, até a pose), a flutuação, a inclinação para o ponteiro e
    para a rolagem, a mexidinha e o traço dourado. Devolve true enquanto algo ainda está indo (além da flutuação).
    Ex.: posicionar(estado, agora, 0.016) → false */
function posicionar(estado, agora, segundos) {
  const parado = movimentoReduzido();
  const pose = estado.pose;
  const caixa = estado.quadro.getBoundingClientRect();
  const passagemNaTela = limitar((innerHeight - caixa.top) / (innerHeight + caixa.height)); // 0 entrando, 1 saindo
  const alvo = {
    x: pose.x + (parado ? 0 : estado.ponteiro.y * 0.12),
    y: pose.y + (parado ? 0 : estado.ponteiro.x * 0.26 + (0.5 - passagemNaTela) * 0.3),
  };
  comecarEntrada(estado, caixa, agora);
  const entrada = progressoDaEntrada(estado, agora);
  const falta = 1 - passarEVoltar(entrada); // 1 no começo da entrada e 0 no fim (passa um pouco do zero e volta)
  const efeito = efeitoDoBrilho(estado, agora);
  const tempo = agora / 1000;
  const balanco = parado ? 0 : Math.sin(tempo * 1.1);
  estado.atual.x = parado ? alvo.x : seguir(estado.atual.x, alvo.x, segundos, 4);
  estado.atual.y = parado ? alvo.y : seguir(estado.atual.y, alvo.y, segundos, 4);
  estado.grupo.rotation.set(
    estado.atual.x + balanco * 0.02 + falta * 0.45,
    estado.atual.y - falta * 1.1 + efeito.mexida * 0.13,
    pose.z + (parado ? 0 : Math.sin(tempo * 0.7) * 0.02) + efeito.mexida * 0.07,
  );
  estado.grupo.position.set(efeito.mexida * 0.015, balanco * 0.018 - falta * 0.32, 0);
  estado.grupo.scale.setScalar(1 - limitar(falta) * 0.14);
  pintarTraco(estado, efeito);
  const indo =
    Math.abs(alvo.x - estado.atual.x) + Math.abs(alvo.y - estado.atual.y) > 0.002 ||
    (entrada > 0 && entrada < 1) ||
    efeito.ativo;
  return indo;
}

/* ---------- o traço dourado, desenhado no próprio PDF ---------- */

/** Código GLSL do traço, que entra no fim do shader de cada peça do PDF (por cima das cores finais): uma faixa larga e
    um fio fino logo atrás dela, os dois inclinados como uma "/", com uma luz macia em volta. `diagonal` vai de -1, no
    canto de cima à esquerda, a 1, no de baixo à direita, e a faixa fica em `uTraco`. As bordas saem lisas, sem
    serrilhado (fwidth: quanto a diagonal muda de um pixel para o outro).
    Ex.: codigoDoTraco().includes('uTraco') → true */
function codigoDoTraco() {
  const codigo = `
    float diagonal = vNoPdf.x / uMedida.x - vNoPdf.y / uMedida.y;
    float borda = max(fwidth(diagonal), 0.0001);
    float distancia = abs(diagonal - uTraco);
    float faixa = 1.0 - smoothstep(0.1 - borda, 0.1 + borda, distancia);
    float fio = 1.0 - smoothstep(0.028 - borda, 0.028 + borda, abs(diagonal - uTraco + 0.24));
    float luzMacia = pow(1.0 - smoothstep(0.0, 0.32, distancia), 2.0) * 0.3;
    float traco = max(max(faixa * 0.82, fio * 0.75), luzMacia);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.0, 0.83, 0.38), traco * uForcaDoTraco);`;
  return codigo;
}

/** Põe o traço dourado no shader de uma peça do PDF: o vertex shader passa adiante onde cada ponto fica nas medidas
    do próprio PDF (vNoPdf) e o fragment shader pinta o traço por cima. Os `uniformes` são os mesmos objetos em todas
    as peças: mudar um valor muda o traço no PDF inteiro. Ex.: prepararTraco(malha.material, estado.brilho.uniformes) */
function prepararTraco(material, uniformes) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniformes);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform mat4 uParaOPdf;
        varying vec3 vNoPdf;`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vNoPdf = (uParaOPdf * modelMatrix * vec4(transformed, 1.0)).xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uMedida;
        uniform float uTraco;
        uniform float uForcaDoTraco;
        varying vec3 vNoPdf;`,
      )
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>${codigoDoTraco()}`);
  };
}

/* ---------- cena ---------- */

/** Câmera com o PDF inteiro no quadro (com uma folga para a flutuação, a mexida e o mouse), qualquer que seja a
    proporção do quadro. Ex.: num quadro de 500 × 600, quem decide a distância é a altura do PDF */
function ajustarTamanho(estado) {
  const pecas = estado.pecas;
  const { centro, tamanho, caixa } = estado.medidas;
  const largura = pecas.canvas.clientWidth;
  const altura = pecas.canvas.clientHeight;
  const proporcao = largura / Math.max(1, altura);
  const meiaAbertura = Math.tan(THREE.MathUtils.degToRad(pecas.camera.fov / 2));
  const folga = 1.2;
  const distancia =
    Math.max((tamanho.y / 2) * folga, ((tamanho.x / 2) * folga) / proporcao) / meiaAbertura + (caixa.max.z - centro.z);
  pecas.camera.aspect = proporcao;
  pecas.camera.position.set(centro.x, centro.y, centro.z + distancia);
  pecas.camera.lookAt(centro);
  pecas.camera.updateProjectionMatrix();
  pecas.renderizador.setSize(largura, altura, false);
  estado.sujo = true;
}

/** Prepara o modelo: centraliza o PDF, deixa a maior medida dele em 1, põe o traço dourado no shader de cada peça
    (com as medidas do PDF, para o traço ir de um canto ao outro), deixa a página mudar as peças (aoMontar) e mede o
    PDF na pose de base (para a câmera enquadrar). Ex.: prepararModelo(gltf, estado) → estado.medidas.tamanho ≈
    (0,78; 1,02; 0,4) */
function prepararModelo(gltf, estado) {
  const modelo = gltf.scene;
  const apoio = new THREE.Group(); // a escala do PDF (a maior medida dele vira 1)
  const caixa = new THREE.Box3().setFromObject(modelo);
  const pose = estado.pose;

  // no apoio, o PDF fica centralizado no zero e com as medidas do arquivo (a escala é do próprio apoio)
  estado.brilho.uniformes.uMedida.value.copy(caixa.getSize(new THREE.Vector3()));
  estado.brilho.apoio = apoio;
  modelo.position.copy(caixa.getCenter(new THREE.Vector3())).multiplyScalar(-1);
  apoio.scale.setScalar(1 / Math.max(...caixa.getSize(new THREE.Vector3()).toArray()));
  apoio.add(modelo);
  modelo.traverse((objeto) => {
    if (objeto.isMesh) prepararTraco(objeto.material, estado.brilho.uniformes);
  });
  // depois do traço: a página pode trocar a folha e devolver o que fazer a cada quadro (a cor que anda, por exemplo)
  if (estado.aoMontar) estado.aCadaQuadro = estado.aoMontar(modelo) || null;
  estado.grupo.add(apoio);
  // medida na pose de base: sem a entrada, a flutuação e o mouse
  estado.grupo.rotation.set(pose.x, pose.y, pose.z);
  estado.grupo.position.set(0, 0, 0);
  estado.grupo.scale.setScalar(1);
  estado.grupo.updateMatrixWorld(true);
  caixa.setFromObject(estado.grupo, true);
  estado.medidas = { caixa, centro: caixa.getCenter(new THREE.Vector3()), tamanho: caixa.getSize(new THREE.Vector3()) };
  estado.carregado = true;
  ajustarTamanho(estado);
}

/** true quando o ponteiro está em cima do PDF (dentro da caixa dele na tela, não só do quadro).
    Ex.: sobreOModelo(estado, eventoDoMouse) → true */
function sobreOModelo(estado, evento) {
  const pecas = estado.pecas;
  const caixa = pecas.canvas.getBoundingClientRect();
  const ponto = new THREE.Vector2(
    ((evento.clientX - caixa.left) / caixa.width) * 2 - 1,
    -((evento.clientY - caixa.top) / caixa.height) * 2 + 1,
  );
  let emCima = false;
  if (estado.carregado) {
    estado.raio.setFromCamera(ponto, pecas.camera);
    emCima = estado.raio.ray.intersectsBox(new THREE.Box3().setFromObject(estado.grupo));
  }
  return emCima;
}

/** Liga o ponteiro: com o mouse, o PDF se inclina para o lado dele, e o traço dourado passa quando ele entra no PDF;
    clicar no PDF faz o mesmo que o botão dele (aoClicar), com a mãozinha em cima. Em telas de toque, tocar no PDF
    também. */
function ligarPonteiro(estado, aoClicar) {
  const canvas = estado.pecas.canvas;
  if (telaComMouse()) {
    addEventListener(
      'pointermove',
      (evento) => {
        const caixa = canvas.getBoundingClientRect();
        estado.ponteiro.x = limitar(((evento.clientX - caixa.left) / caixa.width) * 2 - 1, -1.4, 1.4) / 1.4;
        estado.ponteiro.y = limitar(((evento.clientY - caixa.top) / caixa.height) * 2 - 1, -1.4, 1.4) / 1.4;
      },
      { passive: true },
    );
    canvas.addEventListener('pointermove', (evento) => {
      const emCima = sobreOModelo(estado, evento);
      if (emCima && !estado.emCima) acender(estado, performance.now());
      estado.emCima = emCima;
      canvas.style.cursor = emCima && aoClicar ? 'pointer' : '';
    });
    canvas.addEventListener('pointerleave', () => {
      estado.emCima = false;
      canvas.style.cursor = '';
    });
  }
  if (aoClicar) {
    canvas.addEventListener('click', (evento) => {
      if (sobreOModelo(estado, evento)) aoClicar();
    });
  }
}

/** Gatilhos do brilho: elementos da página (o botão "Enviar meu PDF", a área de envio...) que fazem o traço dourado
    passar no PDF quando o mouse entra neles, quando recebem o foco do teclado ou quando um arquivo é arrastado até
    eles. */
function ligarGatilhos(estado, gatilhos) {
  gatilhos.forEach((gatilho) => {
    ['pointerenter', 'focusin', 'dragenter'].forEach((nome) =>
      gatilho.addEventListener(nome, () => acender(estado, performance.now())),
    );
  });
}

/** Um quadro: mexe o PDF e desenha. Com a página parada, no máximo 30 quadros por segundo; com as animações
    pausadas, só desenha quando algo muda (comum/desempenho.js). */
function desenharQuadro(estado, agora) {
  const segundos = limitar((agora - estado.ultimoPasso) / 1000, 0, 0.05);
  estado.ultimoPasso = agora;
  const indo = posicionar(estado, agora, segundos);
  const mudou = estado.sujo || indo || !movimentoReduzido();
  if (mudou && quadroDaVez(estado.ritmo, agora, indo)) {
    estado.sujo = false;
    if (estado.aCadaQuadro) estado.aCadaQuadro(agora);
    estado.pecas.renderizador.render(estado.pecas.cena, estado.pecas.camera);
  }
}

/** Monta a cena do PDF no `quadro` (um elemento .pdf-3d com um <canvas> dentro) e liga a animação, que só desenha
    enquanto o quadro está na tela. `pose` é a inclinação de base em radianos ({ x, y, z }; y negativo vira a frente
    do PDF para a esquerda); `gatilhos`, os elementos que fazem o traço passar; `aoClicar`, o que clicar nele faz;
    `aoMontar(modelo)`, chamado quando o modelo chega, para a página mudar as peças (pode devolver uma função, chamada
    a cada quadro desenhado com o tempo em milissegundos). Se o modelo não carregar, o quadro some (classe .sem-3d).
    Devolve o controle do brilho, para a página acender o PDF quando quiser.
    Ex.: iniciarPdf3D({ quadro, pose: { x: -0.1, y: -0.3, z: 0.04 } }).acender() */
export function iniciarPdf3D({ quadro, pose, gatilhos = [], aoClicar = null, aoMontar = null }) {
  const canvas = quadro.querySelector('canvas');
  const renderizador = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  const cena = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(22, 1, 0.1, 30);
  const luz = new THREE.DirectionalLight(0xfff6ec, 1.55);
  const contraluz = new THREE.DirectionalLight(0xffd8c8, 1.1);
  const grupo = new THREE.Group();
  const estado = {
    quadro,
    pecas: { canvas, renderizador, cena, camera },
    grupo,
    pose,
    atual: { x: pose.x, y: pose.y },
    ponteiro: { x: 0, y: 0 },
    entrada: { inicio: null }, // começa quando o modelo chega e o quadro aparece na tela
    // o traço dourado: quando ele começou, o apoio do PDF (vem do prepararModelo) e os valores do shader das peças
    brilho: {
      inicio: -1e9,
      apoio: null,
      uniformes: {
        uParaOPdf: { value: new THREE.Matrix4() }, // leva um ponto da cena para as medidas do PDF (pintarTraco)
        uMedida: { value: new THREE.Vector3(1, 1, 1) }, // largura, altura e espessura do PDF
        uTraco: { value: -2 }, // onde o traço está na diagonal (-1 a 1 dentro do PDF)
        uForcaDoTraco: { value: 0 }, // 0 apagado, 1 aceso
      },
    },
    emCima: false, // o mouse está em cima do PDF
    carregado: false,
    aoMontar, // a página muda as peças quando o modelo chega (opcional)
    aCadaQuadro: null, // o que a página faz a cada quadro desenhado (devolvido pelo aoMontar)
    raio: new THREE.Raycaster(),
    // até o modelo chegar, uma medida aproximada do PDF (a de verdade vem do prepararModelo)
    medidas: {
      caixa: new THREE.Box3(new THREE.Vector3(-0.4, -0.5, -0.2), new THREE.Vector3(0.4, 0.5, 0.2)),
      centro: new THREE.Vector3(),
      tamanho: new THREE.Vector3(0.8, 1, 0.4),
    },
    ritmo: criarRitmo(null), // resolução fixa; só limita os quadros com a página parada
    ultimoPasso: performance.now(), // último quadro pedido (o tempo das animações)
    sujo: true, // algo mudou e precisa ser desenhado
  };
  const controle = { acender: () => acender(estado, performance.now()) };

  renderizador.setClearColor(0x000000, 0);
  renderizador.setPixelRatio(resolucaoNitida());
  renderizador.toneMapping = THREE.ACESFilmicToneMapping;
  renderizador.toneMappingExposure = 1.08;
  cena.environment = new THREE.PMREMGenerator(renderizador).fromScene(new RoomEnvironment(), 0.04).texture;
  cena.add(new THREE.HemisphereLight(0xfff4e6, 0x1a2440, 0.45));
  luz.position.set(-2.5, 3, 4);
  contraluz.position.set(3, 1.5, -3);
  cena.add(luz, contraluz, grupo);
  carregarModelo(
    '/static/models/pdf.glb',
    (gltf) => prepararModelo(gltf, estado),
    () => quadro.classList.add('sem-3d'),
  );
  ligarPonteiro(estado, aoClicar);
  ligarGatilhos(estado, gatilhos);
  new ResizeObserver(() => ajustarTamanho(estado)).observe(canvas);
  ajustarTamanho(estado);
  observarVisibilidade(quadro, (visivel) => {
    estado.ultimoPasso = performance.now();
    renderizador.setAnimationLoop(visivel ? (tempo) => desenharQuadro(estado, tempo) : null);
  });
  return controle;
}
