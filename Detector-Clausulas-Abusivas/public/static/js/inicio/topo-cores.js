/* Cores das três etapas do topo (vermelho → roxo → verde) e como misturar uma na outra.
   Cada cor é uma lista [r, g, b] linear, de 0 a 1 (a conta de mistura precisa da cor linear, sem a correção de
   brilho da tela). O topo usa estas cores no CSS (--cor-etapa). */
import { suavizar } from '../comum/utilidades.js';

/** '#ff5566' → [r, g, b] linear. Ex.: deHexadecimal('#ffffff') → [1, 1, 1] */
function deHexadecimal(hexadecimal) {
  const cor = [1, 3, 5].map((inicio) => {
    const canal = parseInt(hexadecimal.slice(inicio, inicio + 2), 16) / 255;
    const linear = canal <= 0.04045 ? canal / 12.92 : Math.pow((canal + 0.055) / 1.055, 2.4);
    return linear;
  });
  return cor;
}

/** [r, g, b] linear → '#ff5566'. Ex.: paraHexadecimal([1, 1, 1]) → '#ffffff' */
export function paraHexadecimal(cor) {
  const texto =
    '#' +
    cor
      .map((linear) => {
        const valor = Math.min(1, Math.max(0, linear));
        const canal = valor <= 0.0031308 ? valor * 12.92 : 1.055 * Math.pow(valor, 1 / 2.4) - 0.055;
        return Math.round(canal * 255)
          .toString(16)
          .padStart(2, '0');
      })
      .join('');
  return texto;
}

/** Cores da interface (textos e painel) em cada etapa. */
export function coresDasEtapas() {
  const cores = {
    vermelho: deHexadecimal('#ff5566'),
    roxo: deHexadecimal('#b496ff'),
    verde: deHexadecimal('#3ff0a6'),
  };
  return cores;
}

/* Mistura no espaço de cor OKLab: o caminho do roxo ao verde não passa por azul/ciano
   (misturar direto em RGB ou HSL dava um efeito "arco-íris"). */
function paraOklab([r, g, b]) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const oklab = [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
  return oklab;
}

function deOklab(L, a, b) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const cor = [
    Math.max(0, 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    Math.max(0, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    Math.max(0, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
  return cor;
}

/** Mistura a cor `a` com `b` (t = 0 → a, t = 1 → b), passando pelo caminho natural entre elas. */
function misturarOklab(a, b, t) {
  const A = paraOklab(a);
  const B = paraOklab(b);
  const mistura = deOklab(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
  return mistura;
}

/** Cor da etapa para um progresso de rolagem de 0 a 1:
    vermelho até 0,22 · mistura até 0,42 · roxo até 0,58 · mistura até 0,82 · verde até o fim. */
export function corDaEtapa(cores, progresso) {
  let cor;

  if (progresso < 0.22) {
    cor = cores.vermelho;
  } else if (progresso < 0.42) {
    cor = misturarOklab(cores.vermelho, cores.roxo, suavizar(0.22, 0.42, progresso));
  } else if (progresso < 0.58) {
    cor = cores.roxo;
  } else if (progresso < 0.82) {
    cor = misturarOklab(cores.roxo, cores.verde, suavizar(0.58, 0.82, progresso));
  } else {
    cor = cores.verde;
  }

  return cor;
}
