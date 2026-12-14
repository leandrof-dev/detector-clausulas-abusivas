/* Calculadora 3D da faixa "Calculadora" da página inicial (public/static/models/calculadora.glb).
   É a porta de entrada da calculadora de verdade (página "Envie seu PDF"): as teclas se apertam sozinhas e o visor faz
   a conta que ela faz com um contrato, a parcela menos a mesma parcela na média do Banco Central, vezes as parcelas.
   O contrato é o primeiro exemplo da calculadora e a média é a dela (comum/financiamento.js): mudou um dos dois, a
   conta do visor muda junto. Clicar numa tecla também aperta (a conta de exemplo volta depois de uns segundos); com o
   mouse, ela se inclina para o lado do ponteiro. Com as animações pausadas, fica parada com a conta pronta no visor.
   O alto contraste não muda o 3D, só o fundo da faixa. */
import * as THREE from 'three'; // biblioteca 3D. Ex.: new THREE.PerspectiveCamera(22, 1, 0.1, 20)
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'; // reflexos. Ex.: new RoomEnvironment()
import { criarRitmo, quadroDaVez, resolucoesDoAparelho } from '../comum/desempenho.js';
import { contasDoFinanciamento, exemplosDaCalculadora, referenciaDoMercado } from '../comum/financiamento.js';
import { carregarModelo } from '../comum/modelo-3d.js';
import {
  formatarReais,
  limitar,
  movimentoReduzido,
  observarVisibilidade,
  seguir,
  telaComMouse,
} from '../comum/utilidades.js';

/* ---------- a conta: o que cada tecla faz ---------- */

/** O que cada tecla faz (pelo nome do nó no modelo, sem o "tecla-"): algarismo, vírgula, operação, igual, limpar,
    trocar o sinal, porcentagem e memória. Ex.: acaoDaTecla('7') → { tipo: 'numero', valor: '7' } ·
    acaoDaTecla('menos') → { tipo: 'operacao', valor: '−' } */
function acaoDaTecla(nome) {
  const acoes = {
    virgula: { tipo: 'virgula' },
    mais: { tipo: 'operacao', valor: '+' },
    menos: { tipo: 'operacao', valor: '−' },
    vezes: { tipo: 'operacao', valor: '×' },
    dividir: { tipo: 'operacao', valor: '÷' },
    igual: { tipo: 'igual' },
    ac: { tipo: 'limpar' },
    sinal: { tipo: 'sinal' },
    porcento: { tipo: 'porcento' },
    mc: { tipo: 'memoria', valor: 'limpar' },
    mr: { tipo: 'memoria', valor: 'ler' },
    'm-mais': { tipo: 'memoria', valor: 'somar' },
    'm-menos': { tipo: 'memoria', valor: 'subtrair' },
  };
  const acao = /^\d$/.test(nome) ? { tipo: 'numero', valor: nome } : acoes[nome];
  return acao;
}

/** Faz uma operação de dois números. Ex.: operar(1914, '−', 1549) → 365 */
function operar(primeiro, operacao, segundo) {
  const resultados = {
    '+': primeiro + segundo,
    '−': primeiro - segundo,
    '×': primeiro * segundo,
    '÷': segundo === 0 ? NaN : primeiro / segundo,
  };
  return resultados[operacao];
}

/** Um número como o visor mostra: até 8 algarismos, vírgula decimal e sem zeros sobrando; grande demais (ou conta
    impossível, como dividir por zero) vira "E".
    Ex.: numeroNoVisor(2.8 - 1.97) → "0,83" · numeroNoVisor(17520) → "17520" · numeroNoVisor(1 / 0) → "E" */
function numeroNoVisor(numero) {
  const inteiros = Math.max(1, Math.floor(Math.log10(Math.abs(numero) || 1)) + 1);
  const fixo = Number.isFinite(numero) ? numero.toFixed(Math.max(0, 8 - inteiros)) : '';
  const limpo = (fixo.includes('.') ? fixo.replace(/0+$/, '').replace(/\.$/, '') : fixo).replace(/^-0$/, '0');
  const texto = !Number.isFinite(numero) || Math.abs(numero) >= 1e8 ? 'E' : limpo.replace('.', ',');
  return texto;
}

/** O número que está no visor. Ex.: lerVisor('1,97') → 1,97 */
function lerVisor(texto) {
  const numero = Number(texto.replace(',', '.'));
  return numero;
}

/** Uma conta do começo: visor zerado e nenhuma operação guardada (a memória continua).
    Ex.: contaZerada(0).visor → "0" */
function contaZerada(memoria) {
  const conta = { visor: '0', guardado: null, operacao: null, novo: true, memoria };
  return conta;
}

/** Aperta uma tecla na conta e devolve a conta nova: o que o visor mostra, o número e a operação guardados, se o
    próximo algarismo começa um número novo e a memória. Ex.: apertarNaConta(contaZerada(0), '7').visor → "7" */
function apertarNaConta(conta, nome) {
  const acao = acaoDaTecla(nome);
  const atual = lerVisor(conta.visor);
  const algarismos = conta.visor.replace(/\D/g, '').length;
  const comecando = conta.novo || conta.visor === '0';
  const memorias = { limpar: 0, ler: conta.memoria, somar: conta.memoria + atual, subtrair: conta.memoria - atual };
  const pendente = conta.operacao && !conta.novo ? operar(conta.guardado, conta.operacao, atual) : atual;
  const novas = {
    numero: () => ({
      visor: comecando ? acao.valor : algarismos < 8 ? conta.visor + acao.valor : conta.visor,
      novo: false,
    }),
    virgula: () => ({
      visor: conta.novo ? '0,' : conta.visor.includes(',') ? conta.visor : conta.visor + ',',
      novo: false,
    }),
    operacao: () => ({ visor: numeroNoVisor(pendente), guardado: pendente, operacao: acao.valor, novo: true }),
    igual: () => ({ visor: numeroNoVisor(pendente), guardado: null, operacao: null, novo: true }),
    limpar: () => contaZerada(conta.memoria),
    sinal: () => ({ visor: numeroNoVisor(-atual) }),
    porcento: () => ({ visor: numeroNoVisor(atual / 100), novo: true }),
    memoria: () => ({
      memoria: memorias[acao.valor],
      visor: acao.valor === 'ler' ? numeroNoVisor(conta.memoria) : conta.visor,
      novo: true,
    }),
  };
  const nova = acao ? { ...conta, ...novas[acao.tipo]() } : conta;
  return nova;
}

/* ---------- o roteiro: a conta que a calculadora digita sozinha ---------- */

/** A conta de exemplo que a calculadora digita sozinha, tecla por tecla: a parcela do primeiro exemplo da calculadora
    (um HB20 2023 em Recife) menos a mesma parcela na média do Banco Central dá quanto ela custa a mais por mês; vezes
    as parcelas, a mais no total. Cada passo tem a tecla, a legenda do visor (quando muda) e a pausa depois dele, em
    milissegundos. Ex.: roteiroDaConta().total → 17.520 · roteiroDaConta().passos[0].tecla → "ac" */
function roteiroDaConta() {
  const contrato = exemplosDaCalculadora()[0].contrato;
  const contas = contasDoFinanciamento(contrato, referenciaDoMercado());
  const parcela = Math.round(contas.parcela);
  const naMedia = Math.round(contas.media.parcela);
  const digitar = (numero, pausaNoFim) =>
    [...String(numero)].map((algarismo, indice, todos) => ({
      tecla: algarismo,
      pausa: indice === todos.length - 1 ? pausaNoFim : 190,
    }));
  const passos = [
    { tecla: 'ac', legenda: 'Parcela do contrato (R$)', pausa: 650 },
    ...digitar(parcela, 800),
    { tecla: 'menos', legenda: 'Média do Banco Central (R$)', pausa: 450 },
    ...digitar(naMedia, 800),
    { tecla: 'igual', legenda: 'A mais por mês (R$)', pausa: 1700 },
    { tecla: 'vezes', legenda: `Em ${contrato.parcelas} parcelas`, pausa: 450 },
    ...digitar(contrato.parcelas, 700),
    { tecla: 'igual', legenda: 'A mais no total (R$)', pausa: 4200 },
  ];
  const roteiro = {
    passos,
    parcela,
    naMedia,
    parcelas: contrato.parcelas,
    total: (parcela - naMedia) * contrato.parcelas,
    indice: 0,
    proximoEm: 0,
  };
  return roteiro;
}

/** A conta do roteiro já pronta (para as animações pausadas): o visor com o total e a última legenda.
    Ex.: contaPronta(roteiroDaConta()) → { conta: { visor: '17520', … }, legenda: 'A mais no total (R$)' } */
function contaPronta(roteiro) {
  const pronta = roteiro.passos.reduce(
    (atual, passo) => ({
      conta: apertarNaConta(atual.conta, passo.tecla),
      legenda: passo.legenda ?? atual.legenda,
    }),
    { conta: contaZerada(0), legenda: '' },
  );
  return pronta;
}

/** O que o visor mostra, em texto, para os leitores de tela (o 3D fica escondido deles).
    Ex.: descricaoDaConta(roteiroDaConta()) → "Ilustração: uma calculadora faz a conta de um contrato de exemplo. …" */
function descricaoDaConta(roteiro) {
  const porMes = roteiro.parcela - roteiro.naMedia;
  const texto = [
    'Ilustração: uma calculadora faz a conta de um contrato de exemplo.',
    `Parcela de ${formatarReais(roteiro.parcela)} menos a mesma parcela na média do Banco Central,`,
    `${formatarReais(roteiro.naMedia)}: ${formatarReais(porMes)} a mais por mês.`,
    `Em ${roteiro.parcelas} parcelas, ${formatarReais(roteiro.total)} a mais.`,
  ].join(' ');
  return texto;
}

/* ---------- o visor: algarismos de 7 segmentos desenhados num canvas ---------- */

/** Medidas do desenho do visor, em pixels do canvas (o visor do modelo tem 3,2 de largura para 1 de altura).
    Ex.: medidasDoVisor().casas → 8 */
function medidasDoVisor() {
  const medidas = {
    largura: 1024,
    altura: 320,
    margem: 46,
    linhaDaLegenda: 84, // linha de base da legenda (em cima)
    letraDaLegenda: 48,
    casas: 8,
    larguraDoAlgarismo: 74,
    alturaDoAlgarismo: 148,
    espessura: 15,
    folga: 3,
    inclinacao: 0.08,
    espaco: 30, // entre um algarismo e outro (cabe o ponto ou a vírgula)
    topo: 132,
    direita: 958,
    cor: '#ffb454',
    corApagada: 'rgba(255, 180, 84, 0.075)',
    corDaLegenda: 'rgba(255, 206, 140, 0.92)',
    fonte: 'Inter, "Segoe UI", system-ui, sans-serif',
  };
  return medidas;
}

/** Os segmentos acesos de cada caractere (a em cima, b e c à direita, d embaixo, e e f à esquerda, g no meio).
    Ex.: segmentosDe('7') → "abc" · segmentosDe('-') → "g" */
function segmentosDe(caractere) {
  const mapa = {
    0: 'abcdef',
    1: 'bc',
    2: 'abdeg',
    3: 'abcdg',
    4: 'bcfg',
    5: 'acdfg',
    6: 'acdefg',
    7: 'abc',
    8: 'abcdefg',
    9: 'abcdfg',
    '-': 'g',
    E: 'adefg',
  };
  const segmentos = mapa[caractere] ?? '';
  return segmentos;
}

/** As casas do visor, alinhadas à direita: cada algarismo com o separador que vem depois dele (o ponto dos milhares
    ou a vírgula decimal). Ex.: casasDoVisor('1914')[4] → { caractere: '1', separador: 'ponto' } */
function casasDoVisor(texto) {
  const medidas = medidasDoVisor();
  const negativo = texto.startsWith('-');
  const [inteira, decimal] = texto.replace('-', '').split(',');
  const casasInteiras = [...inteira].map((caractere, indice) => {
    const faltam = inteira.length - 1 - indice;
    const separador =
      decimal !== undefined && faltam === 0 ? 'virgula' : faltam > 0 && faltam % 3 === 0 ? 'ponto' : null;
    return { caractere, separador };
  });
  const casasDecimais = [...(decimal ?? '')].map((caractere) => ({ caractere, separador: null }));
  const ocupadas = [...(negativo ? [{ caractere: '-', separador: null }] : []), ...casasInteiras, ...casasDecimais];
  const vazias = Array.from({ length: Math.max(0, medidas.casas - ocupadas.length) }, () => ({
    caractere: '',
    separador: null,
  }));
  const casas = [...vazias, ...ocupadas].slice(-medidas.casas);
  return casas;
}

/** Os pontos de um segmento (um hexágono comprido) entre dois cantos do algarismo, sem a inclinação.
    Ex.: pontosDoSegmento([0, 0], [74, 0], medidasDoVisor()) → 6 pontos [x, y] */
function pontosDoSegmento(inicio, fim, medidas) {
  const meia = medidas.espessura / 2;
  const folga = medidas.folga + meia * 0.15;
  const deitado = inicio[1] === fim[1];
  const [x1, y1] = deitado ? [inicio[0] + folga, inicio[1]] : [inicio[0], inicio[1] + folga];
  const [x2, y2] = deitado ? [fim[0] - folga, fim[1]] : [fim[0], fim[1] - folga];
  const pontos = deitado
    ? [
        [x1, y1],
        [x1 + meia, y1 - meia],
        [x2 - meia, y2 - meia],
        [x2, y2],
        [x2 - meia, y2 + meia],
        [x1 + meia, y1 + meia],
      ]
    : [
        [x1, y1],
        [x1 + meia, y1 + meia],
        [x2 + meia, y2 - meia],
        [x2, y2],
        [x2 - meia, y2 - meia],
        [x1 - meia, y1 + meia],
      ];
  return pontos;
}

/** Pinta um polígono no canvas, aceso (com brilho) ou apagado. Ex.: pintar(contexto, pontos, true, medidasDoVisor()) */
function pintar(contexto, pontos, aceso, medidas) {
  contexto.beginPath();
  pontos.forEach(([x, y], indice) => (indice === 0 ? contexto.moveTo(x, y) : contexto.lineTo(x, y)));
  contexto.closePath();
  contexto.fillStyle = aceso ? medidas.cor : medidas.corApagada;
  contexto.shadowColor = 'rgba(255, 180, 84, 0.6)';
  contexto.shadowBlur = aceso ? 16 : 0;
  contexto.fill();
}

/** Desenha um algarismo de 7 segmentos (os apagados bem fracos, como nas calculadoras de verdade) e o separador
    depois dele: o ponto dos milhares ou a vírgula.
    Ex.: desenharAlgarismo(contexto, 142, { caractere: '7', separador: null }, medidas) */
function desenharAlgarismo(contexto, x, casa, medidas) {
  const largura = medidas.larguraDoAlgarismo;
  const altura = medidas.alturaDoAlgarismo;
  const acesos = segmentosDe(casa.caractere);
  const inclinar = ([px, py]) => [x + px + (altura - py) * medidas.inclinacao, medidas.topo + py];
  const cantos = {
    a: [
      [0, 0],
      [largura, 0],
    ],
    b: [
      [largura, 0],
      [largura, altura / 2],
    ],
    c: [
      [largura, altura / 2],
      [largura, altura],
    ],
    d: [
      [0, altura],
      [largura, altura],
    ],
    e: [
      [0, altura / 2],
      [0, altura],
    ],
    f: [
      [0, 0],
      [0, altura / 2],
    ],
    g: [
      [0, altura / 2],
      [largura, altura / 2],
    ],
  };
  const raio = medidas.espessura * 0.62;
  const centro = [x + largura + medidas.espaco / 2, medidas.topo + altura - raio];
  const rabo = [
    [centro[0] + raio * 0.2, centro[1]],
    [centro[0] + raio * 0.95, centro[1]],
    [centro[0] - raio * 0.55, centro[1] + raio * 2.6],
    [centro[0] - raio * 1.1, centro[1] + raio * 2.6],
  ];
  Object.entries(cantos).forEach(([nome, [inicio, fim]]) => {
    pintar(contexto, pontosDoSegmento(inicio, fim, medidas).map(inclinar), acesos.includes(nome), medidas);
  });
  pintar(contexto, circulo(centro, raio), casa.separador !== null, medidas);
  if (casa.separador === 'virgula') pintar(contexto, rabo, true, medidas);
}

/** Os pontos de um círculo (um polígono de 16 lados). Ex.: circulo([10, 10], 5).length → 16 */
function circulo(centro, raio) {
  const pontos = Array.from({ length: 16 }, (_, indice) => {
    const angulo = (indice / 16) * Math.PI * 2;
    return [centro[0] + Math.cos(angulo) * raio, centro[1] + Math.sin(angulo) * raio];
  });
  return pontos;
}

/** Escreve um texto do visor (a legenda, a operação guardada ou o "M" da memória), diminuindo a letra até ele caber
    na largura dada. Ex.: escreverNoVisor(contexto, 'A MAIS POR MÊS (R$)', 46, 84, 48, 900, medidas) */
function escreverNoVisor(contexto, texto, x, y, tamanho, larguraMaxima, medidas) {
  contexto.font = `600 ${tamanho}px ${medidas.fonte}`;
  const largura = contexto.measureText(texto).width;
  const cabe = largura > larguraMaxima ? Math.floor((tamanho * larguraMaxima) / largura) : tamanho;
  contexto.font = `600 ${cabe}px ${medidas.fonte}`;
  contexto.shadowColor = 'rgba(255, 180, 84, 0.5)';
  contexto.shadowBlur = 10;
  contexto.fillStyle = medidas.corDaLegenda;
  contexto.fillText(texto, x, y);
}

/** Desenha o visor inteiro no canvas da textura: o fundo de cristal líquido, a legenda em cima, os 8 algarismos, a
    operação guardada à esquerda e o "M" quando há algo na memória.
    Ex.: desenharVisor(painel, contaZerada(0), 'Parcela do contrato (R$)') */
function desenharVisor(painel, conta, legenda) {
  const medidas = medidasDoVisor();
  const contexto = painel.contexto;
  const fundo = contexto.createLinearGradient(0, 0, 0, medidas.altura);
  const passo = medidas.larguraDoAlgarismo + medidas.espaco;
  const inicio = medidas.direita - medidas.casas * passo + medidas.espaco;
  fundo.addColorStop(0, '#0f1b2e');
  fundo.addColorStop(1, '#070e1a');
  contexto.shadowBlur = 0;
  contexto.fillStyle = fundo;
  contexto.fillRect(0, 0, medidas.largura, medidas.altura);
  contexto.textBaseline = 'alphabetic';
  if (legenda) {
    escreverNoVisor(
      contexto,
      legenda.toUpperCase(),
      medidas.margem,
      medidas.linhaDaLegenda,
      medidas.letraDaLegenda,
      medidas.largura - medidas.margem * 2 - 70,
      medidas,
    );
  }
  if (conta.memoria !== 0) {
    escreverNoVisor(contexto, 'M', medidas.largura - medidas.margem - 40, medidas.linhaDaLegenda, 44, 60, medidas);
  }
  if (conta.operacao) {
    escreverNoVisor(contexto, conta.operacao, medidas.margem - 4, medidas.topo + 116, 84, 90, medidas);
  }
  casasDoVisor(conta.visor).forEach((casa, indice) =>
    desenharAlgarismo(contexto, inicio + indice * passo, casa, medidas),
  );
  painel.textura.needsUpdate = true;
}

/** Cria o canvas do visor e a textura dele (no segundo jogo de coordenadas do modelo, que cobre o visor de ponta a
    ponta). Ex.: criarPainel(renderizador).textura → THREE.CanvasTexture */
function criarPainel(renderizador) {
  const medidas = medidasDoVisor();
  const canvas = document.createElement('canvas');
  const textura = new THREE.CanvasTexture(canvas);
  canvas.width = medidas.largura;
  canvas.height = medidas.altura;
  textura.colorSpace = THREE.SRGBColorSpace;
  textura.channel = 1;
  textura.flipY = false; // as coordenadas do modelo começam em cima, como as do canvas
  textura.anisotropy = Math.min(8, renderizador.capabilities.getMaxAnisotropy());
  const painel = { canvas, contexto: canvas.getContext('2d'), textura };
  return painel;
}

/** Material do visor: o desenho do canvas brilha sozinho (como um visor iluminado) e o vidro reflete um pouco a sala.
    Ex.: materialDoVisor(painel.textura) */
function materialDoVisor(textura) {
  const material = new THREE.MeshStandardMaterial({
    color: 0x000000,
    emissive: 0xffffff,
    emissiveMap: textura,
    roughness: 0.22,
    metalness: 0,
    envMapIntensity: 0.35,
  });
  material.toneMapped = false; // o âmbar sai igual ao do site
  return material;
}

/* ---------- cena ---------- */

/** Guarda as teclas do modelo (pelo nome, sem o "tecla-"), troca o material do visor e põe a calculadora na cena.
    Ex.: prepararModelo(gltf, estado) → estado.teclas['7'].malha */
function prepararModelo(gltf, estado) {
  const modelo = gltf.scene;
  modelo.traverse((objeto) => {
    if (objeto.isMesh && objeto.name.startsWith('tecla-')) {
      estado.teclas[objeto.name.slice(6)] = { malha: objeto, base: objeto.position.z, afundado: 0, soltarEm: 0 };
    }
  });
  modelo.getObjectByName('visor').material = materialDoVisor(estado.painel.textura);
  estado.grupo.add(modelo);
  estado.sujo = true;
}

/** Afunda a tecla por um instante e faz a conta dela no visor. Ex.: apertarTecla(estado, '7', performance.now()) */
function apertarTecla(estado, nome, agora) {
  const tecla = estado.teclas[nome];
  if (tecla) tecla.soltarEm = agora + 130;
  estado.conta = apertarNaConta(estado.conta, nome);
  desenharVisor(estado.painel, estado.conta, estado.legenda);
  estado.sujo = true;
}

/** Anda o roteiro: aperta a próxima tecla quando chega a hora (e a pessoa não está usando a calculadora). Com as
    animações pausadas, mostra a conta pronta, parada. Ex.: avancarRoteiro(estado, performance.now()) */
function avancarRoteiro(estado, agora) {
  const roteiro = estado.roteiro;
  const parado = movimentoReduzido();
  const livre = agora >= estado.pausaAte; // a pessoa não apertou nada nos últimos segundos
  if (parado && livre && !estado.mostrandoPronta) {
    const pronta = contaPronta(roteiro);
    estado.conta = pronta.conta;
    estado.legenda = pronta.legenda;
    estado.mostrandoPronta = true;
    desenharVisor(estado.painel, estado.conta, estado.legenda);
    estado.sujo = true;
  } else if (!parado && estado.mostrandoPronta) {
    // as animações voltaram: a conta recomeça do zero
    estado.mostrandoPronta = false;
    roteiro.indice = 0;
    roteiro.proximoEm = agora + 600;
  } else if (!parado && livre && agora >= roteiro.proximoEm) {
    const passo = roteiro.passos[roteiro.indice];
    if (passo.legenda !== undefined) estado.legenda = passo.legenda;
    apertarTecla(estado, passo.tecla, agora);
    roteiro.proximoEm = agora + passo.pausa;
    roteiro.indice = (roteiro.indice + 1) % roteiro.passos.length;
  }
}

/** Move as teclas: a apertada desce um pouco e volta. Devolve true enquanto alguma está se mexendo.
    Ex.: moverTeclas(estado, agora, 0.016) → false */
function moverTeclas(estado, agora, segundos) {
  const teclas = Object.values(estado.teclas);
  teclas.forEach((tecla) => {
    const alvo = agora < tecla.soltarEm ? -0.011 : 0;
    tecla.afundado = Math.abs(alvo - tecla.afundado) < 0.0002 ? alvo : seguir(tecla.afundado, alvo, segundos, 40);
    tecla.malha.position.z = tecla.base + tecla.afundado;
  });
  const mexendo = teclas.some((tecla) => tecla.afundado !== 0 || agora < tecla.soltarEm);
  return mexendo;
}

/** Inclina e balança a calculadora: deitada para trás e virada para o texto, um pouco para o lado do ponteiro e da
    rolagem, flutuando devagar. Com as animações pausadas, fica parada. Devolve true enquanto ela ainda está indo para
    a inclinação certa. Ex.: posicionar(estado, agora, 0.016) → false */
function posicionar(estado, agora, segundos) {
  const parado = movimentoReduzido();
  const caixa = estado.quadro.getBoundingClientRect();
  const passagem = limitar((innerHeight - caixa.top) / (innerHeight + caixa.height)); // 0 entrando, 1 saindo
  const alvo = {
    x: -0.36 + (parado ? 0 : -estado.ponteiro.y * 0.1),
    y: -0.32 + (parado ? 0 : estado.ponteiro.x * 0.22 + (0.5 - passagem) * 0.35),
  };
  const tempo = agora / 1000;
  const balanco = parado ? 0 : Math.sin(tempo * 1.1);
  estado.pose.x = seguir(estado.pose.x, alvo.x, segundos, 4);
  estado.pose.y = seguir(estado.pose.y, alvo.y, segundos, 4);
  estado.grupo.rotation.set(
    estado.pose.x + balanco * 0.015,
    estado.pose.y,
    -0.07 + (parado ? 0 : Math.sin(tempo * 0.7) * 0.02),
  );
  estado.grupo.position.y = balanco * 0.02;
  const indo = Math.abs(alvo.x - estado.pose.x) + Math.abs(alvo.y - estado.pose.y) > 0.002;
  return indo;
}

/** Câmera com a calculadora inteira no quadro, qualquer que seja a proporção dele. */
function ajustarTamanho(estado) {
  const pecas = estado.pecas;
  const largura = pecas.canvas.clientWidth;
  const altura = pecas.canvas.clientHeight;
  const proporcao = largura / Math.max(1, altura);
  const meiaAbertura = Math.tan(THREE.MathUtils.degToRad(pecas.camera.fov / 2));
  const distancia = Math.max(0.66 / meiaAbertura, 0.5 / (meiaAbertura * proporcao));
  pecas.camera.aspect = proporcao;
  pecas.camera.position.set(0, 0.06, distancia);
  pecas.camera.lookAt(0, -0.02, 0);
  pecas.camera.updateProjectionMatrix();
  pecas.renderizador.setSize(largura, altura, false);
  estado.sujo = true;
}

/** A tecla embaixo do ponteiro (nome sem o "tecla-"), ou null. Ex.: teclaNoPonteiro(estado, evento) → "7" */
function teclaNoPonteiro(estado, evento) {
  const caixa = estado.pecas.canvas.getBoundingClientRect();
  const ponto = new THREE.Vector2(
    ((evento.clientX - caixa.left) / caixa.width) * 2 - 1,
    -((evento.clientY - caixa.top) / caixa.height) * 2 + 1,
  );
  const malhas = Object.values(estado.teclas).map((tecla) => tecla.malha);
  estado.raio.setFromCamera(ponto, estado.pecas.camera);
  const acerto = estado.raio.intersectObjects(malhas, false)[0];
  const nome = acerto ? acerto.object.name.slice(6) : null;
  return nome;
}

/** Liga o ponteiro: clicar numa tecla aperta (e pausa a conta de exemplo por uns segundos), a mãozinha aparece em cima
    das teclas e, com o mouse, a calculadora se inclina para o lado dele. */
function ligarPonteiro(estado) {
  const canvas = estado.pecas.canvas;
  canvas.addEventListener('pointerdown', (evento) => {
    const nome = teclaNoPonteiro(estado, evento);
    const agora = performance.now();
    if (nome) {
      if (agora >= estado.pausaAte) {
        // a conta agora é da pessoa: o visor começa zerado e sem legenda
        estado.legenda = '';
        estado.conta = contaZerada(estado.conta.memoria);
      }
      estado.pausaAte = agora + 7000;
      estado.roteiro.indice = 0;
      estado.roteiro.proximoEm = 0;
      estado.mostrandoPronta = false;
      apertarTecla(estado, nome, agora);
    }
  });
  if (telaComMouse()) {
    canvas.addEventListener('pointermove', (evento) => {
      canvas.style.cursor = teclaNoPonteiro(estado, evento) ? 'pointer' : '';
    });
    addEventListener(
      'pointermove',
      (evento) => {
        const caixa = canvas.getBoundingClientRect();
        estado.ponteiro.x = limitar(((evento.clientX - caixa.left) / caixa.width) * 2 - 1, -1.4, 1.4) / 1.4;
        estado.ponteiro.y = limitar(((evento.clientY - caixa.top) / caixa.height) * 2 - 1, -1.4, 1.4) / 1.4;
      },
      { passive: true },
    );
  }
}

/** Um quadro: anda o roteiro, mexe as teclas e a calculadora e desenha. Com a página parada, no máximo 30 quadros por
    segundo; com as animações pausadas, só desenha quando algo muda (comum/desempenho.js). */
function desenharQuadro(estado, agora) {
  const segundos = limitar((agora - estado.ultimoPasso) / 1000, 0, 0.05);
  estado.ultimoPasso = agora;
  avancarRoteiro(estado, agora);
  const teclasMexendo = moverTeclas(estado, agora, segundos);
  const indo = posicionar(estado, agora, segundos);
  const mudou = estado.sujo || teclasMexendo || indo || !movimentoReduzido();
  if (mudou && quadroDaVez(estado.ritmo, agora, teclasMexendo || indo)) {
    estado.sujo = false;
    estado.pecas.renderizador.render(estado.pecas.cena, estado.pecas.camera);
  }
}

/** Monta a cena da calculadora e liga a animação (só desenha enquanto o quadro está na tela). Se o modelo não
    carregar, o quadro some e a faixa fica só com o texto. */
export function iniciarCalculadora3D() {
  const quadro = document.getElementById('calculadora-3d');
  const canvas = document.getElementById('tela-calculadora');
  const renderizador = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  const cena = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(22, 1, 0.1, 30);
  const luz = new THREE.DirectionalLight(0xfff3e4, 1.5);
  const contraluz = new THREE.DirectionalLight(0xffd8a8, 1.1);
  const grupo = new THREE.Group();
  const roteiro = roteiroDaConta();
  const estado = {
    quadro,
    pecas: { canvas, renderizador, cena, camera },
    grupo,
    painel: criarPainel(renderizador),
    teclas: {},
    conta: contaZerada(0),
    legenda: roteiro.passos[0].legenda,
    roteiro,
    pausaAte: 0,
    mostrandoPronta: false,
    ponteiro: { x: 0, y: 0 },
    pose: { x: -0.36, y: -0.32 },
    raio: new THREE.Raycaster(),
    ritmo: criarRitmo(null), // resolução fixa; só limita os quadros com a página parada
    ultimoPasso: performance.now(), // último quadro pedido (o tempo das animações)
    sujo: true, // algo mudou e precisa ser desenhado
  };

  document.getElementById('calculadora-3d-descricao').textContent = descricaoDaConta(roteiro);
  renderizador.setClearColor(0x000000, 0);
  renderizador.setPixelRatio(resolucoesDoAparelho().inicial);
  renderizador.toneMapping = THREE.ACESFilmicToneMapping;
  cena.environment = new THREE.PMREMGenerator(renderizador).fromScene(new RoomEnvironment(), 0.04).texture;
  cena.add(new THREE.HemisphereLight(0xfff4e6, 0x1a2440, 0.4));
  luz.position.set(-2.5, 3, 4);
  contraluz.position.set(3, 1.5, -3);
  cena.add(luz, contraluz, grupo);
  desenharVisor(estado.painel, estado.conta, estado.legenda);
  document.fonts.ready.then(() => desenharVisor(estado.painel, estado.conta, estado.legenda)); // legenda na Inter
  carregarModelo(
    '/static/models/calculadora.glb',
    (gltf) => prepararModelo(gltf, estado),
    () => quadro.classList.add('sem-3d'),
  );
  ligarPonteiro(estado);
  new ResizeObserver(() => ajustarTamanho(estado)).observe(canvas);
  ajustarTamanho(estado);
  observarVisibilidade(quadro, (visivel) => {
    estado.ultimoPasso = performance.now();
    estado.roteiro.proximoEm = Math.max(estado.roteiro.proximoEm, performance.now() + 500);
    renderizador.setAnimationLoop(visivel ? (tempo) => desenharQuadro(estado, tempo) : null);
  });
}
