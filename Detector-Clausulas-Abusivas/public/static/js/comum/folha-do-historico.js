/* A folha da prancheta 3D do alto do Histórico PDF (comum/pdf-3d.js, opção aoMontar). O texto do contrato, as caixas
   e os certos saem, e a folha ganha uma imagem desenhada aqui, num <canvas>:
     - no alto, uma faixa azul-escura com o relógio e a frase "Seu histórico", em letras que mudam de cor devagar (as
       cores do site correndo pelas letras, como um RGB) e, embaixo dela, quantas análises estão guardadas;
     - depois, uma linha para cada análise guardada (até 5), com a bolinha na cor do nível mais sério dela (vermelho:
       atenção; amarelo: verificar; verde: tudo certo). Sem análises, três linhas tracejadas esperam a primeira.
   A cor da frase é pintada no shader da folha: uma segunda imagem (a máscara) marca onde ficam as letras e o relógio,
   e o tempo (uTempo) faz as cores andarem. Assim, a imagem não precisa ser desenhada de novo a cada quadro. Com as
   animações pausadas, as cores ficam paradas. */
import * as THREE from 'three'; // biblioteca 3D. Ex.: new THREE.CanvasTexture(canvas)
import { movimentoReduzido } from './utilidades.js';

/* ---------- medidas e cores ---------- */

/** O tamanho da imagem da folha, em pixels (a mesma proporção da folha do modelo, 0,7 : 1), a margem e a fonte.
    Ex.: medidasDaFolha().largura → 768 */
function medidasDaFolha() {
  const medidas = { largura: 768, altura: 1086, margem: 46, fonte: 'Inter, "Segoe UI", system-ui, sans-serif' };
  return medidas;
}

/** A cor da bolinha de cada nível, um pouco mais escura que a do site para aparecer bem no papel branco.
    Ex.: corDoNivel('atencao') → "#f2475a" */
function corDoNivel(nivel) {
  const cores = { atencao: '#f2475a', verificar: '#f5a524', ok: '#22c47e' };
  const cor = cores[nivel] || cores.ok;
  return cor;
}

/** A frase embaixo de "Seu histórico". Ex.: textoDaContagem(1) → "1 análise guardada" */
function textoDaContagem(total) {
  let texto = `${total} análises guardadas`;
  if (total === 1) texto = '1 análise guardada';
  if (!total) texto = 'Pronto para a primeira análise';
  return texto;
}

/* ---------- o desenho ---------- */

/** Um retângulo de cantos redondos no caminho do desenho (sem o roundRect, os cantos ficam retos).
    Ex.: retanguloRedondo(ctx, 46, 124, 676, 262, 30); ctx.fill() */
function retanguloRedondo(ctx, x, y, largura, altura, raio) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, largura, altura, raio);
  else ctx.rect(x, y, largura, altura);
}

/** Onde fica a frase "Seu histórico": o maior tamanho de letra que cabe na faixa (até 104px), no meio dela.
    Ex.: lugarDaFrase(ctx, medidas) → { tamanho: 100, x: 384, y: 298 } */
function lugarDaFrase(ctx, medidas) {
  const larguraMaxima = medidas.largura - medidas.margem * 2 - 70;
  ctx.font = `800 100px ${medidas.fonte}`;
  const tamanho = Math.min(104, Math.floor((100 * larguraMaxima) / ctx.measureText('Seu histórico').width));
  const lugar = { tamanho, x: medidas.largura / 2, y: 298 };
  return lugar;
}

/** O relógio da faixa (um círculo com os ponteiros), no meio, acima da frase. Ex.: desenharRelogio(ctx, medidas) */
function desenharRelogio(ctx, medidas) {
  const x = medidas.largura / 2;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(x, 162, 22, 0, Math.PI * 2);
  ctx.moveTo(x, 149);
  ctx.lineTo(x, 162);
  ctx.lineTo(x + 10, 169);
  ctx.stroke();
}

/** A faixa azul-escura do alto, com o brilho leve na borda de cima e a contagem embaixo da frase (a frase e o relógio
    vêm da máscara, com a cor que anda). Ex.: desenharFaixa(ctx, medidas, 3) */
function desenharFaixa(ctx, medidas, total) {
  const { largura, margem, fonte } = medidas;
  const degrade = ctx.createLinearGradient(margem, 124, largura - margem, 386);
  degrade.addColorStop(0, '#0f1a35');
  degrade.addColorStop(1, '#1c2c58');
  ctx.fillStyle = degrade;
  retanguloRedondo(ctx, margem, 124, largura - margem * 2, 262, 30);
  ctx.fill();
  ctx.strokeStyle = 'rgba(160, 200, 255, 0.28)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#d5deef';
  ctx.font = `700 40px ${fonte}`;
  ctx.textAlign = 'center';
  ctx.fillText(textoDaContagem(total), largura / 2, 362);
}

/** Uma linha da lista: a bolinha na cor do nível, a barra do nome do arquivo, a da data e, à direita, a "nota". As
    barras mudam de tamanho de uma linha para a outra, como nomes de verdade. Tracejada (vazia), ela espera a
    primeira análise. Ex.: desenharLinha(ctx, medidas, 0, 'atencao') */
function desenharLinha(ctx, medidas, indice, nivel) {
  const { largura, margem } = medidas;
  const topo = 440 + indice * 112;
  const vazia = !nivel;
  const barras = [
    [136, topo + 24, 300 + ((indice * 97) % 170), 24, 12, '#1d2a44'],
    [136, topo + 62, 150 + ((indice * 53) % 90), 16, 8, '#aab4c6'],
    [largura - margem - 122, topo + 28, 122, 34, 17, vazia ? '' : `${corDoNivel(nivel)}38`],
  ];
  ctx.setLineDash(vazia ? [14, 12] : []);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#b8c2d3';
  ctx.fillStyle = vazia ? 'transparent' : `${corDoNivel(nivel)}30`;
  ctx.beginPath();
  ctx.arc(92, topo + 46, 27, 0, Math.PI * 2);
  ctx.fill();
  if (vazia) ctx.stroke();
  ctx.fillStyle = vazia ? 'transparent' : corDoNivel(nivel);
  ctx.beginPath();
  ctx.arc(92, topo + 46, 17, 0, Math.PI * 2);
  ctx.fill();
  barras.forEach(([x, y, w, h, raio, cor]) => {
    retanguloRedondo(ctx, x, y, w, h, raio);
    ctx.fillStyle = vazia ? 'transparent' : cor;
    ctx.fill();
    if (vazia) ctx.stroke();
  });
  ctx.setLineDash([]);
  if (!vazia) {
    ctx.fillStyle = corDoNivel(nivel);
    retanguloRedondo(ctx, largura - margem - 98, topo + 40, 74, 10, 5);
    ctx.fill();
  }
  ctx.strokeStyle = '#e1e6ef';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(margem, topo + 106);
  ctx.lineTo(largura - margem, topo + 106);
  ctx.stroke();
}

/** As linhas da lista: uma por análise guardada (até 5, e "+ N" embaixo quando há mais) ou, sem nenhuma, três linhas
    tracejadas com o convite no meio. Ex.: desenharLista(ctx, medidas, ['atencao', 'ok'], 2) */
function desenharLista(ctx, medidas, niveis, total) {
  const { largura, margem, fonte } = medidas;
  const linhas = niveis.length ? niveis.slice(0, 5) : ['', '', ''];
  linhas.forEach((nivel, indice) => desenharLinha(ctx, medidas, indice, nivel));
  ctx.fillStyle = '#6f7b92';
  ctx.font = `600 28px ${fonte}`;
  if (!niveis.length) {
    ctx.textAlign = 'center';
    ctx.fillText('A primeira análise aparece aqui', largura / 2, 440 + 3 * 112 + 52);
  } else if (total > 5) {
    ctx.textAlign = 'right';
    ctx.fillText(`+ ${total - 5} ${total - 5 === 1 ? 'análise' : 'análises'}`, largura - margem, 1010);
  }
}

/** A imagem da folha: o papel, a faixa do alto, a lista e o nome do site no pé da folha.
    Ex.: desenharPapel(canvas, medidas, { niveis: ['ok'], total: 1 }) */
function desenharPapel(canvas, medidas, folha) {
  const ctx = canvas.getContext('2d');
  const { largura, altura, fonte } = medidas;
  ctx.fillStyle = '#f5f7fb';
  ctx.fillRect(0, 0, largura, altura);
  desenharFaixa(ctx, medidas, folha.total);
  desenharLista(ctx, medidas, folha.niveis, folha.total);
  ctx.fillStyle = '#9aa5b8';
  ctx.font = `600 22px ${fonte}`;
  ctx.textAlign = 'center';
  ctx.fillText('Detector de Cláusulas Abusivas', largura / 2, 1058);
}

/** A máscara: tudo preto, com a frase "Seu histórico" e o relógio em branco (onde o shader pinta a cor que anda).
    As letras ganham uma luz macia em volta, que vira o brilho colorido na faixa.
    Ex.: desenharMascara(canvas, medidas) */
function desenharMascara(canvas, medidas) {
  const ctx = canvas.getContext('2d');
  const lugar = lugarDaFrase(ctx, medidas);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, medidas.largura, medidas.altura);
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = '#fff';
  ctx.font = `800 ${lugar.tamanho}px ${medidas.fonte}`;
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(255, 255, 255, 0.7)';
  ctx.shadowBlur = 18;
  ctx.fillText('Seu histórico', lugar.x, lugar.y);
  desenharRelogio(ctx, medidas);
  ctx.shadowBlur = 0;
  ctx.fillText('Seu histórico', lugar.x, lugar.y);
  desenharRelogio(ctx, medidas);
}

/* ---------- a folha no 3D ---------- */

/** A folha do modelo não tem coordenadas de imagem (UV): elas saem da posição de cada ponto, de frente (x da
    esquerda para a direita e y de baixo para cima, de 0 a 1). Ex.: criarUvs(folha.geometry) */
function criarUvs(geometria) {
  const posicoes = geometria.getAttribute('position');
  const uvs = new Float32Array(posicoes.count * 2);
  geometria.computeBoundingBox();
  const { min, max } = geometria.boundingBox;
  for (let indice = 0; indice < posicoes.count; indice += 1) {
    uvs[indice * 2] = (posicoes.getX(indice) - min.x) / (max.x - min.x);
    uvs[indice * 2 + 1] = (posicoes.getY(indice) - min.y) / (max.y - min.y);
  }
  geometria.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

/** Código GLSL da cor que anda: as cores do site (ciano, lilás, rosa, dourado e verde) em degradê, andando na
    diagonal com o tempo, pintadas onde a máscara é branca (por cima da luz da cena, para as letras brilharem).
    Ex.: codigoDaFrase().corpo.includes('uMascara') → true */
function codigoDaFrase() {
  const codigo = {
    declaracoes: `
      uniform sampler2D uMascara;
      uniform float uTempo;
      vec3 corDaFrase(float posicao) {
        float trecho = fract(posicao) * 5.0;
        vec3 cor = mix(vec3(0.498, 0.831, 1.0), vec3(0.725, 0.635, 1.0), smoothstep(0.0, 1.0, trecho));
        cor = mix(cor, vec3(1.0, 0.541, 0.588), smoothstep(1.0, 2.0, trecho));
        cor = mix(cor, vec3(0.965, 0.765, 0.373), smoothstep(2.0, 3.0, trecho));
        cor = mix(cor, vec3(0.247, 0.941, 0.651), smoothstep(3.0, 4.0, trecho));
        return mix(cor, vec3(0.498, 0.831, 1.0), smoothstep(4.0, 5.0, trecho));
      }`,
    corpo: `
      float letra = texture2D(uMascara, vMapUv).r;
      vec3 corDaLetra = corDaFrase(vMapUv.x * 0.9 - vMapUv.y * 0.6 - uTempo * 0.12);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, corDaLetra, letra);`,
  };
  return codigo;
}

/** Junta a cor que anda ao shader da folha, sem perder o traço dourado do pdf-3d.js: a cor entra logo depois das
    cores finais e o traço continua passando por cima dela. Ex.: prepararFrase(folha.material, uniformes) */
function prepararFrase(material, uniformes) {
  const anterior = material.onBeforeCompile;
  const { declaracoes, corpo } = codigoDaFrase();
  material.onBeforeCompile = (shader, renderizador) => {
    anterior.call(material, shader, renderizador);
    Object.assign(shader.uniforms, uniformes);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${declaracoes}`)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>${corpo}`);
  };
  material.customProgramCacheKey = () => 'folha-do-historico';
}

/** Troca a folha da prancheta pela do histórico: esconde o texto do contrato, as caixas e os certos, desenha o papel
    e a máscara, põe a imagem na folha e liga a cor que anda. `folha` diz o nível de cada análise guardada (da mais
    nova para a mais antiga) e quantas são. Devolve o que fazer a cada quadro (andar com as cores), ou null se o
    modelo não tiver a folha. Ex.: montarFolhaDoHistorico(modelo, { niveis: ['atencao', 'ok'], total: 2 }) */
export function montarFolhaDoHistorico(modelo, folha) {
  const medidas = medidasDaFolha();
  const malha = modelo.getObjectByName('folha');
  let aCadaQuadro = null;

  modelo.traverse((objeto) => {
    if (['linhas', 'certos', 'caixas-verdes', 'caixa-vermelha'].includes(objeto.name)) objeto.visible = false;
  });
  if (malha && malha.isMesh) {
    const papel = Object.assign(document.createElement('canvas'), { width: medidas.largura, height: medidas.altura });
    const mascara = Object.assign(document.createElement('canvas'), { width: medidas.largura, height: medidas.altura });
    const texturas = { papel: new THREE.CanvasTexture(papel), mascara: new THREE.CanvasTexture(mascara) };
    const uniformes = { uMascara: { value: texturas.mascara }, uTempo: { value: 0 } };
    const desenhar = () => {
      desenharPapel(papel, medidas, folha);
      desenharMascara(mascara, medidas);
      texturas.papel.needsUpdate = true;
      texturas.mascara.needsUpdate = true;
    };
    texturas.papel.colorSpace = THREE.SRGBColorSpace;
    texturas.papel.anisotropy = 4;
    texturas.mascara.anisotropy = 4;
    criarUvs(malha.geometry);
    desenhar();
    // a Inter costuma já estar carregada (é a fonte do site); se não estiver, a folha é desenhada de novo com ela
    document.fonts.load(`800 100px ${medidas.fonte}`).then(desenhar, () => {});
    malha.material.color.set(0xffffff);
    malha.material.map = texturas.papel;
    malha.material.needsUpdate = true;
    prepararFrase(malha.material, uniformes);
    aCadaQuadro = (agora) => {
      uniformes.uTempo.value = movimentoReduzido() ? 0 : agora / 1000;
    };
  }

  return aCadaQuadro;
}
