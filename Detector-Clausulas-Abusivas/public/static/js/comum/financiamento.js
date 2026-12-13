/* Contas de financiamento de veículo, usadas pela calculadora da página "Envie seu PDF" (calculadora.js) e pela prévia
   dela na página inicial (inicio/secoes.js): a média do mercado, o contrato de exemplo, a taxa que uma parcela cobra
   de verdade e a comparação com a média. As parcelas seguem a tabela Price (parcelas iguais), como nos financiamentos
   de veículos. Tudo roda no navegador: nenhum número digitado sai do aparelho. */
import { parcelaPrice } from './utilidades.js';

/** Média do mercado: a taxa média de juros que o Banco Central publica para a compra de veículos por pessoa física
    (série 20749 do SGS, em % ao ano). Atualize todo mês em https://www3.bcb.gov.br/sgspub (série 20749): mude a taxa
    e o mês. A taxa ao mês é a anual convertida. Ex.: referenciaDoMercado().aoMes → 0,0197 (1,97% ao mês) */
export function referenciaDoMercado() {
  const aoAno = 0.2632; // 26,32% ao ano
  const referencia = { aoAno, aoMes: taxaAoMes(aoAno, 'ano'), mes: 'outubro de 2026' };
  return referencia;
}

/** Contrato de exemplo do botão "Testar com um exemplo" da calculadora e da prévia dela na página inicial, com os
    números como a pessoa digita (taxas em %): carro de R$ 80.000 com R$ 20.000 de entrada, em 48 parcelas, juros de
    2,6% ao mês e, financiados junto, IOF, tarifas e seguro. A parcela é a da tabela Price sobre tudo isso
    (R$ 65.590) e o CET é o que essa parcela cobra, com um pouco de folga. Ex.: contratoDeExemplo().parcelas → 48 */
export function contratoDeExemplo() {
  const contrato = {
    veiculo: 'Carro de exemplo',
    valor: 80000,
    entrada: 20000,
    parcelas: 48,
    parcela: 2407.63,
    taxa: 2.6,
    unidadeDaTaxa: 'mes',
    tarifas: 1290,
    seguros: 2400,
    iof: 1900,
    cet: 43.9,
    unidadeDoCet: 'ano',
  };
  return contrato;
}

/** Taxa ao mês, em decimal, de uma taxa ao mês ou ao ano (juros compostos).
    Ex.: taxaAoMes(0.02, 'mes') → 0,02 · taxaAoMes(0.2682, 'ano') → 0,02 */
export function taxaAoMes(taxa, unidade) {
  const mensal = unidade === 'ano' ? Math.pow(1 + taxa, 1 / 12) - 1 : taxa;
  return mensal;
}

/** Taxa ao ano equivalente a uma taxa ao mês (juros compostos). Ex.: taxaAoAno(0.02) → 0,2682 (26,8% ao ano) */
export function taxaAoAno(taxaMensal) {
  const anual = Math.pow(1 + taxaMensal, 12) - 1;
  return anual;
}

/** Quanto de dívida as parcelas pagam, na taxa dada (o valor presente da tabela Price).
    Ex.: valorPresente(945.6, 0.02, 12) → 10.000 */
export function valorPresente(parcela, taxa, parcelas) {
  const valor = taxa === 0 ? parcela * parcelas : (parcela * (1 - Math.pow(1 + taxa, -parcelas))) / taxa;
  return valor;
}

/** A taxa ao mês que as parcelas cobram sobre o valor financiado. É achada por bissecção: o valor que as parcelas
    pagam cai quando a taxa sobe. Parcelas que só somam o financiado (ou menos) dão 0.
    Ex.: taxaDaParcela(10000, 945.6, 12) → 0,02 */
export function taxaDaParcela(financiado, parcela, parcelas) {
  const intervalo = { menor: 0, maior: 1 };
  for (let passo = 0; passo < 80; passo++) {
    const meio = (intervalo.menor + intervalo.maior) / 2;
    if (valorPresente(parcela, meio, parcelas) > financiado) intervalo.menor = meio;
    else intervalo.maior = meio;
  }
  const taxa = (intervalo.menor + intervalo.maior) / 2;
  return taxa;
}

/** Um valor contado em parcelas, arredondado para a meia parcela mais perto (a economia da calculadora e a do
    "Antes × depois" da página inicial).
    Ex.: emParcelas(11929, 2154) → "mais de 5 parcelas e meia" · emParcelas(15716, 3221) → "quase 5 parcelas" */
export function emParcelas(valor, parcela) {
  const quantas = valor / parcela;
  const meias = Math.max(1, Math.round(quantas * 2) / 2); // 5,54 → 5,5
  const inteiras = Math.floor(meias);
  const prefixo = quantas < meias - 0.03 ? 'quase ' : quantas > meias + 0.03 ? 'mais de ' : '';
  const texto = prefixo + inteiras + (inteiras === 1 ? ' parcela' : ' parcelas') + (meias > inteiras ? ' e meia' : '');
  return texto;
}

/** As contas da calculadora para um contrato com os números como a pessoa digita (taxas em %, ao mês ou ao ano;
    campos vazios como null). Precisa do valor do carro, do número de parcelas e da parcela ou da taxa (ou das duas).
      base           o que falta pagar do carro (valor − entrada)
      extras         IOF, tarifas e seguros informados
      parcela        a informada ou, sem ela, a da tabela Price com a taxa, sobre o carro e os extras
      taxa           juros ao mês: a taxa informada ou, sem ela, a que a parcela cobra sobre o carro e os extras
      financiado     o que as parcelas pagam (com a parcela e a taxa, o valor presente; sem as duas, carro + extras)
      embutido       com a parcela e a taxa, o que elas pagam além do carro (null sem as duas)
      custoReal      a taxa ao mês que a parcela cobra sobre o carro: o custo de verdade, com tudo o que foi financiado
      cet            o CET informado, ao mês (null sem ele)
      media          o mesmo carro (e o IOF, que todo financiamento tem) na taxa média do mercado: parcela e total
      economia       quanto o total das parcelas passa do total na média (negativo: o contrato sai mais barato)
    Ex.: contasDoFinanciamento(contratoDeExemplo(), referenciaDoMercado()).economia → 19.366 */
export function contasDoFinanciamento(dados, referencia) {
  const informado = (valor) => valor !== null && valor !== undefined;
  const base = dados.valor - (dados.entrada || 0);
  const extras = (dados.tarifas || 0) + (dados.seguros || 0) + (dados.iof || 0);
  const temTaxa = informado(dados.taxa);
  const temParcela = informado(dados.parcela);
  const taxaInformada = temTaxa ? taxaAoMes(dados.taxa / 100, dados.unidadeDaTaxa) : null;
  const parcela = temParcela ? dados.parcela : parcelaPrice(base + extras, taxaInformada, dados.parcelas);
  const taxa = temTaxa ? taxaInformada : taxaDaParcela(base + extras, parcela, dados.parcelas);
  const financiado = temTaxa && temParcela ? valorPresente(parcela, taxa, dados.parcelas) : base + extras;
  const parcelaNaMedia = parcelaPrice(base + (dados.iof || 0), referencia.aoMes, dados.parcelas);
  const contas = {
    base,
    extras,
    parcela,
    parcelaCalculada: !temParcela,
    taxa,
    taxaEstimada: !temTaxa,
    financiado,
    embutido: temTaxa && temParcela ? financiado - base : null,
    total: parcela * dados.parcelas,
    custoReal: taxaDaParcela(base, parcela, dados.parcelas),
    cet: informado(dados.cet) ? taxaAoMes(dados.cet / 100, dados.unidadeDoCet) : null,
    media: { parcela: parcelaNaMedia, total: parcelaNaMedia * dados.parcelas },
    economia: (parcela - parcelaNaMedia) * dados.parcelas,
  };
  return contas;
}
