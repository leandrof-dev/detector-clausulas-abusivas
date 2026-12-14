/* Contas de financiamento de veículo, usadas pela calculadora da página "Envie seu PDF" (calculadora.js) e pela
   calculadora 3D da página inicial (inicio/calculadora-3d.js): a média do mercado, os exemplos, a taxa que uma parcela
   cobra de verdade e a comparação com a média. As parcelas seguem a tabela Price (parcelas iguais), como nos
   financiamentos de veículos. Tudo roda no navegador: nenhum número digitado sai do aparelho. */
import { parcelaPrice } from './utilidades.js';

/** Média do mercado: a taxa média de juros que o Banco Central publica para a compra de veículos por pessoa física
    (série 20749 do SGS, em % ao ano), o mês dessa taxa e o dia em que ela foi consultada (a calculadora mostra a taxa
    e o mês; o dia da consulta fica só aqui, para quem atualiza saber de quando é o número). Para atualizar, abra
    https://www3.bcb.gov.br/sgspub, procure a série 20749 e troque aqui a taxa, o mês e o dia da consulta. O Banco
    Central publica cada mês uns dois meses depois. A taxa ao mês é a anual convertida.
    Ex.: referenciaDoMercado().aoMes → 0,0197 (1,97% ao mês) · referenciaDoMercado().consultadaEm → "2026-12-13" */
export function referenciaDoMercado() {
  const aoAno = 0.2632; // 26,32% ao ano
  const referencia = {
    aoAno,
    aoMes: taxaAoMes(aoAno, 'ano'),
    mes: 'outubro de 2026', // o mês da taxa (o último publicado no dia da consulta)
    consultadaEm: '2026-12-13', // o dia da consulta, como ano-mês-dia
  };
  return referencia;
}

/** Os 4 exemplos do botão "Testar com um exemplo": contratos simulados com carros reais, o valor da tabela FIPE de
    novembro de 2026 e as taxas de registro do Detran de cada estado. Os dois primeiros só têm o que toda proposta
    mostra (análise básica); os dois últimos também têm tarifas, seguros, IOF e CET (análise completa). A cidade só
    mostra onde o exemplo se passa: ela não entra nas contas. Os números estão como a pessoa digita (taxas em %), e o
    que o exemplo não informa fica null. Nos básicos, tarifas, seguro e IOF também foram financiados, só que a
    proposta não mostra: a calculadora descobre isso pela parcela.
    Ex.: exemplosDaCalculadora()[0].cidade → "Recife (PE)" · exemplosDaCalculadora()[2].analise → "completa" */
export function exemplosDaCalculadora() {
  const semDetalhes = {
    taxa: null,
    unidadeDaTaxa: 'mes',
    tarifas: null,
    seguros: null,
    iof: null,
    cet: null,
    unidadeDoCet: 'ano',
  };
  const exemplos = [
    {
      id: 'hb20',
      analise: 'basica',
      cidade: 'Recife (PE)',
      informa: 'Só a parcela da proposta',
      // FIPE 015215-3. Juros de 2,39% ao mês, com R$ 2.348 de tarifas, R$ 2.400 de seguro e o IOF embutidos
      contrato: {
        ...semDetalhes,
        veiculo: 'Hyundai HB20 Comfort 1.0 2023',
        valor: 62837,
        entrada: 15000,
        parcelas: 48,
        parcela: 1913.83,
      },
    },
    {
      id: 'strada',
      analise: 'basica',
      cidade: 'Porto Alegre (RS)',
      informa: 'A parcela e a taxa de juros',
      // FIPE 001530-0. Embutidos: cadastro (R$ 1.199), registro no Detran-RS (R$ 228,02), seguro (R$ 3.100) e o IOF
      contrato: {
        ...semDetalhes,
        veiculo: 'Fiat Strada Freedom 1.3 2024',
        valor: 98306,
        entrada: 40000,
        parcelas: 60,
        parcela: 1863.11,
        taxa: 1.99,
      },
    },
    {
      id: 'polo',
      analise: 'completa',
      cidade: 'Curitiba (PR)',
      informa: 'Parcela, taxa, tarifas, seguro, IOF e CET',
      // FIPE 005540-9. Tarifas: cadastro (R$ 1.199), registro no Detran-PR (R$ 350) e avaliação do carro (R$ 849)
      contrato: {
        veiculo: 'Volkswagen Polo Track 1.0 2025',
        valor: 73315,
        entrada: 22000,
        parcelas: 48,
        parcela: 1862.82,
        taxa: 1.89,
        unidadeDaTaxa: 'mes',
        tarifas: 2398,
        seguros: 2890,
        iof: 1835.78,
        cet: 35.16,
        unidadeDoCet: 'ano',
      },
    },
    {
      id: 'creta',
      analise: 'completa',
      cidade: 'Goiânia (GO)',
      informa: 'Parcela, taxa, tarifas, seguro, IOF e CET',
      // FIPE 015200-5. Tarifas: cadastro (R$ 756), registro no Detran-GO (R$ 251,22 + R$ 66,35 do gravame) e avaliação
      // do carro (R$ 600)
      contrato: {
        veiculo: 'Hyundai Creta Comfort 1.0 Turbo 2024',
        valor: 107113,
        entrada: 45000,
        parcelas: 36,
        parcela: 2811.89,
        taxa: 2.35,
        unidadeDaTaxa: 'mes',
        tarifas: 1673.57,
        seguros: 1950,
        iof: 2065.96,
        cet: 41.28,
        unidadeDoCet: 'ano',
      },
    },
  ];
  return exemplos;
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
    Ex.: contasDoFinanciamento(exemplosDaCalculadora()[2].contrato, referenciaDoMercado()).economia → 6.812 */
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
