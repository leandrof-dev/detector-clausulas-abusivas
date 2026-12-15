/* Calculadora do financiamento (faixa "Calculadora" da página "Envie seu PDF", templates/enviar_pdf.html).
   Para quem ainda não quer enviar o PDF: a pessoa digita o valor do carro, a entrada, as parcelas e a parcela ou a
   taxa (e, se quiser, tarifas, seguros, IOF e CET em "Mais detalhes", que abre e fecha deslizando). A calculadora
   mostra quanto pagaria com o mesmo valor financiado na taxa média do mercado, o custo real da parcela, para onde vai
   o dinheiro das parcelas (num gráfico), os pontos que vale conferir e o quanto deu para comparar (estimativa simples,
   parcial ou detalhada). É uma conta rápida, sem inteligência artificial: a leitura do contrato fica com o PDF.
   O cartão tem quatro seções, uma embaixo da outra, que abrem e fecham pelo topo: os dados (começa aberta) e, depois
   da conta, o resultado, as comparações e os pontos a conferir, que aparecem fechadas, uma de cada vez.
   O botão "Testar com um exemplo" abre a janela com 4 exemplos de carros reais: 2 de estimativa simples e 2 de
   detalhada. Com um exemplo na tela, o botão mostra a cidade dele e serve para trocar de exemplo.
   As contas ficam em comum/financiamento.js e rodam no navegador: nada do que a pessoa digita vai para o servidor.
   Os textos entram na página com textContent (nunca innerHTML). */
import {
  contasDoFinanciamento,
  emParcelas,
  exemplosDaCalculadora,
  referenciaDoMercado,
  taxaAoAno,
  taxaDaParcela,
} from './comum/financiamento.js';
import { alturaDoMenu, formatarDecimal, formatarReais, movimentoReduzido, parcelaPrice } from './comum/utilidades.js';

/* ---------- formatos, níveis e elementos da tela ---------- */

/** Cor e nome de cada nível de um ponto (as mesmas cores dos pontos da leitura do PDF) e a ordem em que aparecem.
    Ex.: niveis().ok.nome → "Tudo certo" */
function niveis() {
  const lista = {
    atencao: { cor: '#ff5566', nome: 'Atenção', ordem: 0 },
    verificar: { cor: '#ffb454', nome: 'Verificar', ordem: 1 },
    ok: { cor: '#3ff0a6', nome: 'Tudo certo', ordem: 2 },
  };
  return lista;
}

/** Cor do "Seu contrato" na tabela e nas barras, conforme os juros: vermelho bem acima da média, âmbar acima e azul
    dentro dela (o verde fica para a média). Ex.: corDoContrato('verificar') → "#ffb454" */
function corDoContrato(nivel) {
  const cor = { atencao: '#ff6b7a', verificar: '#ffb454', ok: '#7fd4ff' }[nivel];
  return cor;
}

/** Taxa em %, com duas casas. Ex.: formatarTaxa(0.0197) → "1,97%" */
function formatarTaxa(taxa) {
  const texto = formatarDecimal(taxa * 100, 2) + '%';
  return texto;
}

/** Uma fração em porcentagem inteira (abaixo de 1%, "menos de 1%").
    Ex.: formatarPorcentagem(0.318) → "32%" · formatarPorcentagem(0.004) → "menos de 1%" */
function formatarPorcentagem(fracao) {
  const texto = fracao < 0.01 ? 'menos de 1%' : Math.round(fracao * 100) + '%';
  return texto;
}

/** Uma lista em texto, com vírgulas e "e" antes do último. Ex.: juntarComE(['a taxa', 'o IOF', 'o CET']) →
    "a taxa, o IOF e o CET" */
function juntarComE(itens) {
  const texto = itens.length > 1 ? itens.slice(0, -1).join(', ') + ' e ' + itens.at(-1) : itens.join('');
  return texto;
}

/** Quanto o contrato paga a mais (ou a menos) que a média, em reais (o "a mais" com espaço sem quebra: numa coluna
    estreita, ele desce inteiro para a linha de baixo).
    Ex.: diferencaEmReais(365.4) → "R$ 365 a mais" · diferencaEmReais(-29) → "R$ 29 a menos" · diferencaEmReais(0.2) →
    "igual" */
function diferencaEmReais(valor) {
  const lado = valor > 0 ? 'a\u00a0mais' : 'a\u00a0menos';
  const texto = Math.round(valor) === 0 ? 'igual' : `${formatarReais(Math.abs(valor))} ${lado}`;
  return texto;
}

/** Quanto a taxa do contrato está acima (ou abaixo) da média, na mesma conta do ponto dos juros (pontoDaTaxa).
    Ex.: diferencaDeTaxa(0.0306, 0.0197) → "56% acima" · diferencaDeTaxa(0.0189, 0.0197) → "4% abaixo" */
function diferencaDeTaxa(doContrato, daMedia) {
  const porcentagem = Math.round((doContrato / daMedia - 1) * 100);
  const lado = porcentagem > 0 ? 'acima' : 'abaixo';
  const texto = porcentagem === 0 ? 'igual' : `${Math.abs(porcentagem)}% ${lado}`;
  return texto;
}

/** Lê um número digitado do jeito brasileiro (ou com ponto decimal), sem "R$", "%" e espaços. Vazio → null; algo que
    não é número → NaN. Nos valores em reais, "70.876" é setenta mil; nas taxas, o ponto é sempre a vírgula decimal.
    Ex.: lerNumero('R$ 70.876,50', 'reais') → 70876,5 · lerNumero('70.876', 'reais') → 70876 ·
    lerNumero('2.8', 'taxa') → 2,8 · lerNumero('', 'reais') → null · lerNumero('abc', 'reais') → NaN */
function lerNumero(texto, tipo) {
  const escrito = String(texto ?? '').trim();
  const limpo = escrito.replace(/[^\d.,]/g, '');
  const milhares = tipo === 'reais' && /^\d{1,3}(\.\d{3})+$/.test(limpo);
  const normalizado = limpo.includes(',')
    ? limpo.replace(/\./g, '').replace(',', '.')
    : milhares
      ? limpo.replace(/\./g, '')
      : limpo;
  const numero = escrito === '' ? null : limpo === '' ? NaN : Number(normalizado);
  return numero;
}

/** Um número escrito do jeito brasileiro, para voltar ao campo depois de digitado.
    Ex.: escreverNumero(70876, 'reais') → "70.876" · escreverNumero(2407.6, 'reais') → "2.407,60" ·
    escreverNumero(2.6, 'taxa') → "2,6" */
function escreverNumero(numero, tipo) {
  const casas =
    tipo === 'taxa'
      ? { maximumFractionDigits: 4 }
      : Number.isInteger(numero)
        ? { maximumFractionDigits: 0 }
        : { minimumFractionDigits: 2, maximumFractionDigits: 2 };
  const texto = numero.toLocaleString('pt-BR', casas);
  return texto;
}

/** Os campos do formulário (pelo name) e o tipo de cada um: texto, unidade da taxa, reais, taxa ou inteiro.
    Ex.: tiposDosCampos().parcela → "reais" */
function tiposDosCampos() {
  const tipos = {
    veiculo: 'texto',
    valor: 'reais',
    entrada: 'reais',
    parcelas: 'inteiro',
    parcela: 'reais',
    taxa: 'taxa',
    unidadeDaTaxa: 'unidade',
    tarifas: 'reais',
    seguros: 'reais',
    iof: 'reais',
    cet: 'taxa',
    unidadeDoCet: 'unidade',
  };
  return tipos;
}

/** Os elementos da calculadora que o código usa. Ex.: elementosDaCalculadora().campos.valor → o campo do valor */
function elementosDaCalculadora() {
  const porId = (id) => document.getElementById(id);
  const formulario = porId('calc-formulario');
  const tela = {
    formulario,
    campos: Object.fromEntries(Object.keys(tiposDosCampos()).map((nome) => [nome, formulario.elements[nome]])),
    secoes: {
      dados: porId('calc-dados'),
      resultado: porId('calc-resultado'),
      comparacoes: porId('calc-profundidade'),
      pontos: porId('calc-analise'),
    },
    detalhes: porId('calc-detalhes'),
    erro: porId('calc-erro'),
    espera: porId('calc-espera'),
    esperaLista: porId('calc-espera-lista'),
    veiculo: porId('calc-veiculo-nome'),
    respostaRotulo: porId('calc-resposta-rotulo'),
    respostaValor: porId('calc-resposta-valor'),
    respostaDetalhe: porId('calc-resposta-detalhe'),
    custoValor: porId('calc-custo-valor'),
    custoDetalhe: porId('calc-custo-detalhe'),
    tabela: porId('calc-tabela'),
    barras: porId('calc-barras'),
    composicao: porId('calc-composicao'),
    contagem: porId('calc-contagem'),
    pontos: porId('calc-pontos'),
    fonte: porId('calc-fonte'),
    nivel: porId('calc-nivel'),
    profundidade: porId('calc-profundidade'),
    janela: porId('calc-exemplos'),
    trocarExemplo: porId('calc-trocar-exemplo'),
  };
  return tela;
}

/** Um pedaço marcado com data-campo dentro de um bloco.
    Ex.: campoDe(tela.fonte, 'taxa') → o <span data-campo="taxa"> */
function campoDe(bloco, nome) {
  const campo = bloco.querySelector(`[data-campo="${nome}"]`);
  return campo;
}

/** Cria um elemento com classe e texto (sempre como texto puro). Ex.: criar('li', 'calc-dica', 'Informe a taxa.') */
function criar(tag, classe, texto) {
  const elemento = document.createElement(tag);
  if (classe) elemento.className = classe;
  if (texto !== undefined) elemento.textContent = texto;
  return elemento;
}

/* ---------- leitura e conferência do formulário ---------- */

/** Os números digitados (campos vazios viram null; texto e unidade ficam como texto).
    Ex.: lerFormulario(tela) → { veiculo: '', valor: 80000, entrada: null, parcelas: 48, … } */
function lerFormulario(tela) {
  const tipos = tiposDosCampos();
  const dados = Object.fromEntries(
    Object.entries(tela.campos).map(([nome, campo]) => {
      const tipo = tipos[nome];
      const valor = tipo === 'texto' || tipo === 'unidade' ? campo.value.trim() : lerNumero(campo.value, tipo);
      return [nome, valor];
    }),
  );
  return dados;
}

/** O resumo do que foi digitado, no topo da seção "Dados do financiamento" (aparece com ela fechada): o carro, o valor,
    as parcelas e a taxa, só o que já está preenchido, com os números como estão nos campos (centavos inclusive).
    Ex.: resumoDosDados({ veiculo: 'Polo 2021', valor: 80000, parcelas: 48, parcela: 2150.5, taxa: null, … }) →
    "Polo 2021 · R$ 80.000 · 48 × R$ 2.150,50" */
function resumoDosDados(dados) {
  const tem = (valor) => Number.isFinite(valor) && valor > 0;
  const reais = (valor) => `R$\u00a0${escreverNumero(valor, 'reais')}`; // o "R$" não se separa do número
  const quantas = tem(dados.parcelas) ? dados.parcelas.toLocaleString('pt-BR') : '';
  const prazo = quantas // "48 × R$ 2.150" não quebra no meio
    ? `${quantas}\u00a0×\u00a0${tem(dados.parcela) ? reais(dados.parcela) : 'parcelas'}`
    : tem(dados.parcela)
      ? `parcela de ${reais(dados.parcela)}`
      : '';
  const taxa = tem(dados.taxa)
    ? `${escreverNumero(dados.taxa, 'taxa')}% ${dados.unidadeDaTaxa === 'ano' ? 'ao ano' : 'ao mês'}`
    : '';
  const partes = [dados.veiculo, tem(dados.valor) ? reais(dados.valor) : '', prazo, taxa].filter(Boolean);
  const resumo = partes.length > 0 ? partes.join(' · ') : 'Nenhum número digitado ainda';
  return resumo;
}

/** Escreve no topo da seção "Dados do financiamento" o resumo do que está nos campos agora.
    Ex.: preencherResumoDosDados(tela) */
function preencherResumoDosDados(tela) {
  campoDe(tela.secoes.dados, 'resumo').textContent = resumoDosDados(lerFormulario(tela));
}

/** Aviso de juros ou CET altos demais (ao mês, talvez a pessoa tenha digitado a taxa ao ano).
    Ex.: avisoDeTaxaAlta('juros', 26, 'mes') → "Juros de 26% ao mês são altos demais. A taxa não é ao ano? …" */
function avisoDeTaxaAlta(qual, taxa, unidade) {
  const numero = escreverNumero(taxa || 0, 'taxa');
  const avisos = {
    juros: {
      ano: 'Confira os juros: eles passam de 500% ao ano.',
      mes: `Juros de ${numero}% ao mês são altos demais. A taxa não é ao ano? Troque a unidade ao lado.`,
    },
    cet: {
      ano: 'Confira o CET: ele passa de 500% ao ano.',
      mes: `Um CET de ${numero}% ao mês é alto demais. Ele não é ao ano? Troque a unidade ao lado.`,
    },
  };
  const texto = avisos[qual][unidade === 'ano' ? 'ano' : 'mes'];
  return texto;
}

/** O primeiro problema do que foi digitado ({ campo, mensagem }) ou null se está tudo certo.
    Ex.: problemaDosDados({ valor: null, … }) → { campo: 'valor', mensagem: 'Informe o valor do veículo.' } */
function problemaDosDados(dados) {
  const preenchido = (valor) => valor !== null;
  const invalido = (valor) => preenchido(valor) && !(valor >= 0);
  const altaDemais = (taxa, unidade) => preenchido(taxa) && taxa > (unidade === 'ano' ? 500 : 10);
  const base = dados.valor - (dados.entrada || 0);
  const regras = [
    ['valor', () => !preenchido(dados.valor), 'Informe o valor do veículo.'],
    ['valor', () => !(dados.valor >= 1000), 'Digite o valor do veículo em reais, como 80.000.'],
    ['entrada', () => invalido(dados.entrada), 'Digite a entrada em reais, como 20.000, ou deixe em branco.'],
    ['entrada', () => dados.entrada >= dados.valor, 'A entrada precisa ser menor que o valor do veículo.'],
    ['parcelas', () => !preenchido(dados.parcelas), 'Informe o número de parcelas.'],
    [
      'parcelas',
      () => !(Number.isInteger(dados.parcelas) && dados.parcelas >= 1 && dados.parcelas <= 120),
      'O número de parcelas vai de 1 a 120.',
    ],
    [
      'parcela',
      () => !preenchido(dados.parcela) && !preenchido(dados.taxa),
      'Informe o valor da parcela, a taxa de juros ou os dois.',
    ],
    ['parcela', () => preenchido(dados.parcela) && !(dados.parcela > 0), 'Digite a parcela em reais, como 2.150.'],
    ['taxa', () => invalido(dados.taxa), 'Digite a taxa de juros só com números, como 2,5.'],
    [
      'taxa',
      () => altaDemais(dados.taxa, dados.unidadeDaTaxa),
      avisoDeTaxaAlta('juros', dados.taxa, dados.unidadeDaTaxa),
    ],
    [
      'parcela',
      () => preenchido(dados.parcela) && dados.parcela * dados.parcelas < base - 0.5,
      'Somadas, as parcelas não pagam nem o valor financiado. Confira a parcela, a entrada e o prazo.',
    ],
    [
      'parcela',
      () => preenchido(dados.parcela) && taxaDaParcela(base, dados.parcela, dados.parcelas) > 0.1,
      'Com essa parcela, os juros passam de 10% ao mês. Confira a parcela, a entrada e o número de parcelas.',
    ],
    ['tarifas', () => invalido(dados.tarifas), 'Digite as tarifas em reais, como 1.200, ou deixe em branco.'],
    ['seguros', () => invalido(dados.seguros), 'Digite os seguros em reais, como 2.400, ou deixe em branco.'],
    ['iof', () => invalido(dados.iof), 'Digite o IOF em reais, como 1.900, ou deixe em branco.'],
    ['cet', () => invalido(dados.cet), 'Digite o CET só com números, como 3,1, ou deixe em branco.'],
    ['cet', () => altaDemais(dados.cet, dados.unidadeDoCet), avisoDeTaxaAlta('cet', dados.cet, dados.unidadeDoCet)],
  ];
  const regra = regras.find(([, falhou]) => falhou());
  const problema = regra ? { campo: regra[0], mensagem: regra[2] } : null;
  return problema;
}

/** Apaga o aviso de erro e as marcas de campo errado. */
function limparErro(tela) {
  tela.erro.textContent = '';
  tela.erro.hidden = true;
  Object.values(tela.campos).forEach((campo) => campo.removeAttribute('aria-invalid'));
}

/** Abre ou fecha o "Mais detalhes". Com animar, a altura desliza da atual até a nova (0,35 s), e no fechamento o
    conteúdo continua à mostra até o fim; com as animações pausadas, ou sem animar, ele só abre ou fecha. O data-estado
    muda na hora, e o "+" gira junto com o deslize (calculadora.css). Clicar de novo no meio do deslize volta dali.
    Ex.: alternarDetalhes(tela.detalhes, true, true) */
function alternarDetalhes(detalhes, abrir, animar) {
  const atual = detalhes.offsetHeight;
  detalhes.getAnimations().forEach((animacao) => animacao.cancel());
  detalhes.style.overflow = '';
  detalhes.dataset.estado = abrir ? 'aberto' : 'fechado';
  // as duas alturas, medidas fechado e aberto (o navegador não desenha nada no meio)
  detalhes.open = false;
  const fechado = detalhes.offsetHeight;
  detalhes.open = true;
  const aberto = detalhes.offsetHeight;
  const alvo = abrir ? aberto : fechado;
  if (animar && !movimentoReduzido() && Math.abs(alvo - atual) > 1) {
    detalhes.style.overflow = 'hidden';
    const deslize = detalhes.animate(
      { height: [`${atual}px`, `${alvo}px`] },
      { duration: 350, easing: 'cubic-bezier(0.25, 0.8, 0.25, 1)' },
    );
    deslize.onfinish = () => {
      detalhes.style.overflow = '';
      detalhes.open = abrir;
    };
  } else {
    detalhes.open = abrir;
  }
}

/** Abre ou fecha uma das quatro seções do cartão (os dados, o resultado, as comparações e os pontos). O botão do topo
    diz se ela está aberta (aria-expanded) e troca o "Ocultar" pelo "Mostrar" (calculadora.css). Com animar, o conteúdo
    desliza da altura atual até a nova (0,38 s) e, ao fechar, só some no fim; com as animações pausadas, ou sem animar,
    ele só aparece ou some. Clicar de novo no meio do deslize volta dali (como no "Mais detalhes").
    Ex.: alternarSecao(tela.secoes.resultado, true, true) */
function alternarSecao(secao, abrir, animar) {
  const conteudo = secao.querySelector('.calc-secao-conteudo');
  const atual = conteudo.hidden ? 0 : conteudo.offsetHeight;
  conteudo.getAnimations().forEach((animacao) => animacao.cancel());
  conteudo.style.overflow = '';
  secao.dataset.estado = abrir ? 'aberto' : 'fechado';
  secao.querySelector('.calc-secao-botao').setAttribute('aria-expanded', String(abrir));
  conteudo.hidden = false;
  const alvo = abrir ? conteudo.offsetHeight : 0;
  if (animar && !movimentoReduzido() && Math.abs(alvo - atual) > 1) {
    conteudo.style.overflow = 'hidden';
    const deslize = conteudo.animate(
      { height: [`${atual}px`, `${alvo}px`] },
      { duration: 380, easing: 'cubic-bezier(0.25, 0.8, 0.25, 1)' },
    );
    deslize.onfinish = () => {
      conteudo.style.overflow = '';
      conteudo.hidden = !abrir;
    };
  } else {
    conteudo.hidden = !abrir;
  }
}

/** Mostra o problema embaixo do formulário, marca o campo (abrindo a seção dos dados e os detalhes, se ele estiver lá)
    e põe o foco nele. Ex.: mostrarErro(tela, { campo: 'valor', mensagem: 'Informe o valor do veículo.' }) */
function mostrarErro(tela, problema) {
  const campo = tela.campos[problema.campo];
  if (tela.secoes.dados.dataset.estado !== 'aberto') alternarSecao(tela.secoes.dados, true, false);
  if (tela.detalhes.contains(campo)) alternarDetalhes(tela.detalhes, true, false);
  tela.erro.textContent = problema.mensagem;
  tela.erro.hidden = false;
  campo.setAttribute('aria-invalid', 'true');
  campo.focus();
}

/* ---------- análise: os pontos a conferir ---------- */

/** Juros × média do mercado: até 10% acima da média, tudo certo; até uma vez e meia, verificar; daí em diante, atenção
    (em várias decisões, taxas a partir de uma vez e meia a média foram consideradas abusivas).
    Ex.: pontoDaTaxa({ taxa: 0.026, taxaEstimada: false }, referenciaDoMercado()).nivel → "verificar" */
function pontoDaTaxa(contas, referencia) {
  const razao = contas.taxa / referencia.aoMes;
  const nivel = razao >= 1.5 ? 'atencao' : razao > 1.1 ? 'verificar' : 'ok';
  const qual = contas.taxaEstimada ? 'A taxa estimada pela parcela' : 'A taxa de juros do contrato';
  const juros = `${qual} (${formatarTaxa(contas.taxa)} ao mês)`;
  const mediaAoMes = `${formatarTaxa(referencia.aoMes)} ao mês em ${referencia.mes}`;
  const media = `da média do Banco Central para veículos (${mediaAoMes})`;
  const acima = `${juros} está ${Math.round((razao - 1) * 100)}% acima ${media}.`;
  const textos = {
    atencao: {
      titulo: 'Juros muito acima da média',
      texto: [
        acima,
        'Em várias decisões, taxas a partir de uma vez e meia a média foram consideradas abusivas:',
        'vale procurar orientação.',
      ].join(' '),
      norma: 'STJ, REsp 1.061.530/RS',
    },
    verificar: {
      titulo: 'Juros acima da média',
      texto: `${acima} Vale negociar ou comparar com a proposta de outros bancos.`,
      norma: 'Banco Central, série 20749',
    },
    ok: {
      titulo: 'Juros dentro da média',
      texto: `${juros} está ${razao < 0.95 ? 'abaixo' : 'perto'} ${media}.`,
      norma: 'Banco Central, série 20749',
    },
  };
  const ponto = { nivel, ...textos[nivel] };
  return ponto;
}

/** A parcela bate com a taxa? Com as duas informadas, a parcela diz quanto foi financiado de verdade: o que passa do
    carro e dos extras informados foi embutido sem aparecer (folga de R$ 100 ou 0,5% do carro, pelos arredondamentos).
    Sem a parcela ou sem a taxa, não dá para conferir (null).
    Ex.: pontoDaParcela({ embutido: 5590, extras: 5590, … }, dados).titulo → "A parcela bate com a taxa" */
function pontoDaParcela(contas, dados) {
  const folga = Math.max(100, contas.base * 0.005);
  const semExplicacao = contas.embutido - contas.extras;
  const taxa = `Com ${formatarTaxa(contas.taxa)} ao mês`;
  const casos = {
    bate: {
      nivel: 'ok',
      titulo: 'A parcela bate com a taxa',
      texto:
        contas.extras > 0
          ? `${taxa}, a parcela paga o carro e os ${formatarReais(contas.extras)} de IOF, tarifas e seguros que ` +
            'você informou, e nada além disso.'
          : `${taxa}, a parcela paga só o carro: nada mais foi embutido no financiamento.`,
    },
    embutiu: {
      nivel: 'verificar',
      titulo: 'Valores embutidos na parcela',
      texto: [
        `${taxa}, a parcela paga ${formatarReais(contas.financiado)}:`,
        `${formatarReais(semExplicacao)} além do carro${contas.extras > 0 ? ' e dos valores que você informou' : ''}.`,
        'Pode ser IOF, tarifa ou seguro. Peça ao banco a lista de tudo o que foi financiado.',
      ].join(' '),
      norma: 'CDC, art. 6º, III',
    },
    naoBate: {
      nivel: 'verificar',
      titulo: 'A parcela não bate com a taxa',
      texto: [
        `${taxa}, ${dados.parcelas} parcelas de ${formatarReais(contas.parcela)} pagam só`,
        `${formatarReais(contas.financiado)}, menos que os ${formatarReais(contas.base)} do carro.`,
        'Confira se a taxa é ao mês ou ao ano, a entrada e o número de parcelas.',
      ].join(' '),
    },
    faltou: {
      nivel: 'verificar',
      titulo: 'Valores informados fora da parcela',
      texto: [
        `${taxa}, a parcela paga ${formatarReais(Math.max(0, contas.embutido))} além do carro,`,
        `menos que os ${formatarReais(contas.extras)} de IOF, tarifas e seguros informados.`,
        'Confira se eles foram mesmo financiados ou pagos à parte.',
      ].join(' '),
    },
  };
  const caso =
    Math.abs(semExplicacao) <= folga
      ? 'bate'
      : semExplicacao > 0
        ? 'embutiu'
        : contas.embutido < -folga
          ? 'naoBate'
          : 'faltou';
  const ponto = contas.embutido === null ? null : casos[caso];
  return ponto;
}

/** O CET informado cobre o que a parcela cobra sobre o carro? (O CET soma juros, tarifas, seguros e impostos; com tudo
    financiado, ele é o próprio custo real.) Sem CET, null.
    Ex.: pontoDoCet({ cet: 0.0308, custoReal: 0.0307 }).nivel → "ok" */
function pontoDoCet(contas) {
  const cet = `${formatarTaxa(contas.cet ?? 0)} ao mês`;
  const custo = `${formatarTaxa(contas.custoReal)} ao mês`;
  const abaixo = contas.custoReal > (contas.cet ?? 0) + 0.0005;
  const ponto =
    contas.cet === null
      ? null
      : abaixo
        ? {
            nivel: 'verificar',
            titulo: 'CET menor que o custo da parcela',
            texto: [
              `A parcela cobra ${custo} sobre o carro, mais que o CET informado (${cet}).`,
              'O CET precisa somar juros, tarifas, seguros e impostos: confira se digitou o CET certo (ao mês ou ao',
              'ano) e peça ao banco o cálculo.',
            ].join(' '),
            norma: 'Resolução CMN 3.517/2007',
          }
        : {
            nivel: 'ok',
            titulo: 'O CET cobre o custo da parcela',
            texto: `O CET informado (${cet}) cobre o que a parcela cobra sobre o carro (${custo}).`,
            norma: 'Resolução CMN 3.517/2007',
          };
  return ponto;
}

/** Quanto um valor financiado custa no fim, com os juros do contrato. Ex.: comJuros(2400, 0.026, 48) → 3.900 */
function comJuros(valor, taxa, parcelas) {
  const total = parcelaPrice(valor, taxa, parcelas) * parcelas;
  return total;
}

/** Seguro, tarifas e IOF financiados (só os informados): o seguro é opcional e de livre escolha; as tarifas têm regras;
    o IOF pode ser financiado. Ex.: pontosDosExtras({ seguros: 2400, tarifas: 1290, iof: 1900 }, contas).length → 3 */
function pontosDosExtras(dados, contas) {
  const custoNoFim = (valor) => formatarReais(comJuros(valor, contas.taxa, dados.parcelas));
  const pontos = [];
  if (dados.seguros > 0) {
    pontos.push({
      nivel: 'verificar',
      titulo: 'Seguro financiado',
      texto: [
        `O seguro de ${formatarReais(dados.seguros)} entra no financiamento e, com os juros, custa`,
        `${custoNoFim(dados.seguros)} ao longo das parcelas. Ele é opcional, e você pode escolher a seguradora:`,
        'impor a do banco é venda casada.',
      ].join(' '),
      norma: 'STJ, Tema 972 · CDC, art. 39, I',
    });
  }
  if (dados.tarifas > 0) {
    pontos.push({
      nivel: 'verificar',
      titulo: 'Tarifas financiadas',
      texto: [
        `As tarifas (${formatarReais(dados.tarifas)}) entram no financiamento e, com os juros, custam`,
        `${custoNoFim(dados.tarifas)}. A de cadastro só vale no início do relacionamento com o banco; a de`,
        'avaliação do veículo e a de registro, só se o serviço foi feito e com valor razoável.',
      ].join(' '),
      norma: 'STJ, Súmula 566 · Tema 958',
    });
  }
  if (dados.iof > 0) {
    pontos.push({
      nivel: 'ok',
      titulo: 'IOF financiado',
      texto: [
        `O IOF (${formatarReais(dados.iof)}) é um imposto cobrado em todo financiamento e pode ser pago junto`,
        'com as parcelas, desde que apareça no contrato.',
      ].join(' '),
      norma: 'STJ, Tema 621',
    });
  }
  return pontos;
}

/** Todos os pontos a conferir, do mais grave ao tudo certo.
    Ex.: pontosAConferir(dados, contas, referenciaDoMercado())[0].nivel → "verificar" */
function pontosAConferir(dados, contas, referencia) {
  const ordem = niveis();
  const pontos = [
    pontoDaTaxa(contas, referencia),
    pontoDaParcela(contas, dados),
    pontoDoCet(contas),
    ...pontosDosExtras(dados, contas),
  ]
    .filter(Boolean)
    .sort((a, b) => ordem[a.nivel].ordem - ordem[b.nivel].ordem);
  return pontos;
}

/** O quanto a calculadora conseguiu comparar com os números informados: os juros com a média (sempre), a parcela com
    a taxa (com as duas) e, com os valores de "Mais detalhes", as tarifas, os seguros, o IOF e o CET. Sem nenhum desses
    detalhes, a estimativa é simples; com tudo, detalhada; no meio, parcial. O texto diz o que mais números trariam.
    Ex.: profundidadeDaAnalise(dados, contas) → { nivel: 'basica', nome: 'Estimativa simples',
    conta: '1 de 6 comparações', comparacoes: [{ nome: 'Juros × média', feita: true }, …],
    texto: 'Só com a parcela, …' } */
function profundidadeDaAnalise(dados, contas) {
  const informado = (valor) => valor !== null && valor !== undefined;
  const comparacoes = [
    { nome: 'Juros × média', feita: true },
    {
      nome: 'Parcela × taxa',
      feita: !contas.taxaEstimada && !contas.parcelaCalculada,
      falta: contas.taxaEstimada ? 'a taxa' : 'a parcela',
    },
    { nome: 'Tarifas', feita: informado(dados.tarifas), falta: 'as tarifas' },
    { nome: 'Seguros', feita: informado(dados.seguros), falta: 'os seguros' },
    { nome: 'IOF', feita: informado(dados.iof), falta: 'o IOF' },
    { nome: 'CET × custo real', feita: informado(dados.cet), falta: 'o CET' },
  ];
  const feitas = comparacoes.filter((comparacao) => comparacao.feita).length;
  const comDetalhes = comparacoes.slice(2).some((comparacao) => comparacao.feita);
  const nivel = feitas === comparacoes.length ? 'completa' : comDetalhes ? 'parcial' : 'basica';
  const faltam = comparacoes.filter((comparacao) => !comparacao.feita).map((comparacao) => comparacao.falta);
  const basica = contas.taxaEstimada
    ? [
        'Só com a parcela, os juros foram estimados: o que foi embutido nela (tarifas, seguros e IOF) entra na conta',
        'como se fosse juros. Com a taxa e os valores de “Mais detalhes”, a calculadora separa cada custo.',
      ]
    : contas.parcelaCalculada
      ? [
          'Sem a parcela oferecida, a calculadora usou a da taxa e não tem como saber se algo foi embutido. Informe a',
          'parcela e os valores de “Mais detalhes” para comparar mais.',
        ]
      : [
          'Com a parcela e a taxa, a calculadora descobre se algo foi embutido, mas não o quê. Com tarifas, seguros,',
          'IOF e CET (em “Mais detalhes”), ela confere item por item.',
        ];
  const textos = {
    basica: basica.join(' '),
    parcial: `Para a estimativa detalhada, falta informar ${juntarComE(faltam)}.`,
    completa: [
      'Com todos os números, a calculadora separou os juros das tarifas, dos seguros e do IOF, conferiu se a parcela',
      'bate com a taxa e se o CET cobre o custo real.',
    ].join(' '),
  };
  const profundidade = {
    nivel,
    nome: { basica: 'Estimativa simples', parcial: 'Estimativa parcial', completa: 'Estimativa detalhada' }[nivel],
    conta: `${feitas} de ${comparacoes.length} comparações`,
    comparacoes,
    texto: textos[nivel],
  };
  return profundidade;
}

/* ---------- resultado ---------- */

/** A resposta em destaque: quanto daria para economizar com o mesmo valor financiado na taxa média do mercado (ou que
    o contrato já está na média), e o resumo dela para o topo da seção "Resultado".
    Ex.: respostaDoResultado({ economia: 19366, parcela: 2407.63 }) →
    { valor: 'R$ 19.366', resumo: 'Economia possível de R$ 19.366', … } */
function respostaDoResultado(contas) {
  const economia = contas.economia;
  const parcelas = economia < contas.parcela * 0.75 ? 'menos de uma parcela' : emParcelas(economia, contas.parcela);
  const resposta =
    economia >= 50
      ? {
          rotulo: 'Economia possível na taxa média',
          valor: formatarReais(economia),
          detalhe: `O mesmo que ${parcelas} do seu contrato.`,
          resumo: `Economia possível de ${formatarReais(economia)}`,
        }
      : {
          rotulo: 'Comparado à taxa média',
          valor: economia <= -50 ? 'Abaixo da média' : 'Na média',
          detalhe:
            economia <= -50
              ? `Seu contrato custa ${formatarReais(-economia)} a menos do que custaria na taxa média.`
              : 'Seu contrato custa o mesmo que custaria na taxa média.',
          resumo: economia <= -50 ? 'Abaixo da média do mercado' : 'Na média do mercado',
        };
  return resposta;
}

/** O custo real da parcela, o segundo número em destaque: a taxa ao mês (o "ao mês" já está na página) e, embaixo,
    ao ano e o que faz ele passar dos juros (as partes do total além do carro e dos juros, como no gráfico).
    Ex.: destaqueDoCusto(contas, partesDoTotal(dados, contas)) no exemplo do Polo → { valor: '2,54%',
    detalhe: '35,16% ao ano: os juros de 1,89% ao mês mais os seguros, as tarifas e o IOF' } */
function destaqueDoCusto(contas, partes) {
  const alem = partes.filter((parte) => parte.chave !== 'carro' && parte.chave !== 'juros');
  const anual = `${formatarTaxa(taxaAoAno(contas.custoReal))} ao ano`;
  const juros = `${contas.taxaEstimada ? 'os juros estimados' : 'os juros'} de ${formatarTaxa(contas.taxa)} ao mês`;
  const destaque = {
    valor: formatarTaxa(contas.custoReal),
    detalhe:
      alem.length > 0
        ? `${anual}: ${juros} mais ${juntarComE(alem.map((parte) => parte.naFrase))}`
        : `${anual}, com tudo o que foi financiado`,
  };
  return destaque;
}

/** O que cada linha da tabela mostra no seu contrato, na média e na diferença (o total fica nas barras).
    Ex.: linhasDaTabela(contas, referenciaDoMercado()).juros.media → "1,97%" */
function linhasDaTabela(contas, referencia) {
  const linhas = {
    parcela: {
      seu: formatarReais(contas.parcela),
      media: formatarReais(contas.media.parcela),
      diferenca: diferencaEmReais(contas.parcela - contas.media.parcela),
    },
    juros: {
      seu: formatarTaxa(contas.taxa),
      media: formatarTaxa(referencia.aoMes),
      diferenca: diferencaDeTaxa(contas.taxa, referencia.aoMes),
    },
  };
  return linhas;
}

/** Para onde vai o total pago: o carro, os juros, as tarifas, os seguros, o IOF e, quando a taxa e a parcela foram
    informadas, o que a parcela paga além disso sem aparecer (outros embutidos, com a mesma folga do pontoDaParcela).
    As partes somam o total, vêm da maior para a menor, e as que dão zero ficam de fora. Cada uma tem a chave da cor
    (calculadora.css), o nome, o jeito de escrever no meio de uma frase e o valor.
    Ex.: partesDoTotal({ tarifas: 2398, seguros: 2890, iof: 1835.78 }, contas)[1] →
    { chave: 'juros', nome: 'Juros', naFrase: 'os juros', valor: 30976.1 } */
function partesDoTotal(dados, contas) {
  const folga = Math.max(100, contas.base * 0.005);
  const semNome = contas.embutido === null ? 0 : contas.embutido - contas.extras;
  const embutido = semNome > folga ? semNome : 0;
  const partes = [
    { chave: 'carro', nome: 'Carro', naFrase: 'o carro', valor: contas.base },
    {
      chave: 'juros',
      nome: contas.taxaEstimada ? 'Juros (estimados)' : 'Juros',
      naFrase: contas.taxaEstimada ? 'os juros (estimados)' : 'os juros',
      valor: Math.max(0, contas.total - contas.base - contas.extras - embutido),
    },
    { chave: 'tarifas', nome: 'Tarifas', naFrase: 'as tarifas', valor: dados.tarifas || 0 },
    { chave: 'seguros', nome: 'Seguros', naFrase: 'os seguros', valor: dados.seguros || 0 },
    { chave: 'iof', nome: 'IOF', naFrase: 'o IOF', valor: dados.iof || 0 },
    { chave: 'embutido', nome: 'Outros embutidos', naFrase: 'outros valores embutidos', valor: embutido },
  ]
    .filter((parte) => parte.valor > 0)
    .sort((a, b) => b.valor - a.valor);
  return partes;
}

/** Preenche a tabela "seu contrato × média" e as barras do total, na mesma escala (o que o contrato paga a mais que a
    média fica tracejado no fim da barra da média). Ex.: preencherComparacao(tela, contas, referencia, dados) */
function preencherComparacao(tela, contas, referencia, dados) {
  const linhas = linhasDaTabela(contas, referencia);
  const maior = Math.max(contas.total, contas.media.total);
  const barra = (lado) => tela.barras.querySelector(`.calc-barra.${lado}`);
  tela.tabela.querySelector('[data-linha="juros"] [role="rowheader"]').textContent = contas.taxaEstimada
    ? 'Juros ao mês (estimados)'
    : 'Juros ao mês';
  tela.tabela.querySelectorAll('[data-linha]').forEach((linha) => {
    linha.querySelectorAll('[data-coluna]').forEach((celula) => {
      celula.textContent = linhas[linha.dataset.linha][celula.dataset.coluna];
    });
  });
  tela.barras.querySelector('[data-campo="titulo"]').textContent = `Total pago nas ${dados.parcelas} parcelas`;
  tela.barras.classList.toggle('sem-diferenca', contas.total <= contas.media.total);
  barra('seu').style.setProperty('--total', (contas.total / maior) * 100 + '%');
  barra('media').style.setProperty('--total', (contas.media.total / maior) * 100 + '%');
  barra('seu').querySelector('[data-campo="total"]').textContent = formatarReais(contas.total);
  barra('media').querySelector('[data-campo="total"]').textContent = formatarReais(contas.media.total);
}

/** Preenche o gráfico "Para onde vão os R$ … das parcelas": uma linha por parte, da maior para a menor, com o nome, a
    barra do tamanho da parte no total (--parte; o trilho apagado é o total) e o valor. A porcentagem fica na dica do
    mouse e, para quem usa leitor de tela, no fim da linha. Embaixo, quanto vai além do carro e para onde.
    Ex.: preencherComposicao(tela, partesDoTotal(dados, contas), contas.total) */
function preencherComposicao(tela, partes, total) {
  const bloco = tela.composicao;
  const alemDoCarro = partes.filter((parte) => parte.chave !== 'carro');
  const resto = alemDoCarro.reduce((soma, parte) => soma + parte.valor, 0);
  campoDe(bloco, 'titulo').textContent = `Para onde vão os ${formatarReais(total)} das parcelas`;
  campoDe(bloco, 'lista').replaceChildren(
    ...partes.map((parte, ordem) => {
      const item = criar('li');
      const trilho = criar('span', 'calc-grafico-trilho');
      const porcentagem = formatarPorcentagem(parte.valor / total);
      item.dataset.parte = parte.chave;
      item.dataset.porcentagem = porcentagem;
      item.style.setProperty('--parte', `${(parte.valor / total) * 100}%`);
      item.style.setProperty('--ordem', String(ordem));
      trilho.setAttribute('aria-hidden', 'true');
      trilho.append(criar('i'));
      item.append(
        criar('span', 'calc-grafico-nome', parte.nome),
        trilho,
        criar('b', '', formatarReais(parte.valor)),
        criar('span', 'so-leitor', `, ${porcentagem} do total`),
      );
      return item;
    }),
  );
  campoDe(bloco, 'conclusao').textContent =
    resto > 0
      ? `Além do carro, ${formatarReais(resto)} (${formatarPorcentagem(resto / total)} do total) vão para ` +
        `${juntarComE(alemDoCarro.map((parte) => parte.naFrase))}.`
      : 'Todo o valor das parcelas paga o carro.';
}

/** Mostra a dica do gráfico perto do mouse, com o valor em destaque, o nome e a porcentagem da linha que está embaixo
    dele, e acende essa linha; fora das linhas (ou quando o mouse sai do gráfico), apaga a dica.
    Ex.: moverDicaDoGrafico(tela, evento) */
function moverDicaDoGrafico(tela, evento) {
  const bloco = tela.composicao;
  const dica = campoDe(bloco, 'dica');
  const linha = evento.type === 'pointerleave' ? null : evento.target.closest('.calc-grafico li');
  bloco.querySelectorAll('.calc-grafico li').forEach((item) => item.classList.toggle('acesa', item === linha));
  dica.hidden = !linha;
  if (linha) {
    const caixa = bloco.getBoundingClientRect();
    const nome = linha.querySelector('.calc-grafico-nome').textContent;
    dica.dataset.parte = linha.dataset.parte;
    campoDe(dica, 'dica-valor').textContent = linha.querySelector('b').textContent;
    campoDe(dica, 'dica-nome').textContent = `${nome} · ${linha.dataset.porcentagem} do total`;
    const metade = dica.offsetWidth / 2;
    const x = Math.min(Math.max(evento.clientX - caixa.left, metade), caixa.width - metade);
    dica.style.left = `${x}px`;
    dica.style.top = `${linha.getBoundingClientRect().top - caixa.top}px`;
  }
}

/** Um ponto a conferir: bolinha, título, nível, explicação e a norma (quando há).
    Ex.: criarPonto(pontoDoCet(contas)) */
function criarPonto(ponto) {
  const nivel = niveis()[ponto.nivel];
  const item = criar('li', 'calc-ponto');
  const topo = criar('div', 'calc-ponto-topo');
  item.style.setProperty('--cor-ponto', nivel.cor);
  topo.append(
    criar('span', 'calc-ponto-cor'),
    criar('b', '', ponto.titulo),
    criar('span', 'calc-ponto-nivel', nivel.nome),
  );
  item.append(topo, criar('p', '', ponto.texto));
  if (ponto.norma) item.append(criar('span', 'selo', ponto.norma));
  return item;
}

/** Preenche os pontos a conferir e a contagem por nível. A lista guarda quantos são (data-quantos): o CSS arruma os
    cartões por esse número, sem sobrar espaço na linha. Ex.: preencherAnalise(tela, pontos) */
function preencherAnalise(tela, pontos) {
  const lista = niveis();
  const contagem = ['atencao', 'verificar', 'ok']
    .map((nivel) => ({ nivel, quantos: pontos.filter((ponto) => ponto.nivel === nivel).length }))
    .filter((item) => item.quantos > 0)
    .map((item) => {
      const etiqueta = criar('span', '', `${item.quantos} ${lista[item.nivel].nome.toLowerCase()}`);
      const bolinha = criar('i');
      bolinha.style.setProperty('--cor-ponto', lista[item.nivel].cor);
      etiqueta.prepend(bolinha);
      return etiqueta;
    });
  tela.contagem.replaceChildren(...contagem);
  tela.pontos.replaceChildren(...pontos.map(criarPonto));
  tela.pontos.dataset.quantos = String(pontos.length);
}

/** Preenche a seção do quanto a calculadora comparou. No topo, a conta ("1 de 6 comparações"), o tipo de estimativa
    ("Estimativa simples") e os 6 tracinhos (acesos os das comparações feitas); dentro, as 6 comparações (feitas
    acesas, as que faltam tracejadas), o texto e o botão para comparar mais: num exemplo, ele abre os exemplos
    detalhados; nos números da pessoa, leva ao primeiro campo que falta.
    Ex.: preencherProfundidade(tela, profundidadeDaAnalise(dados, contas), null) */
function preencherProfundidade(tela, profundidade, exemplo) {
  const bloco = tela.profundidade;
  const botao = campoDe(bloco, 'completar');
  bloco.dataset.nivel = profundidade.nivel;
  tela.nivel.textContent = profundidade.nome;
  campoDe(bloco, 'conta').textContent = profundidade.conta;
  campoDe(bloco, 'medidor').replaceChildren(
    ...profundidade.comparacoes.map((comparacao) => criar('i', comparacao.feita ? 'feita' : '')),
  );
  campoDe(bloco, 'comparacoes').replaceChildren(
    ...profundidade.comparacoes.map((comparacao) => {
      const item = criar('li', comparacao.feita ? 'feita' : '', comparacao.nome);
      item.append(criar('span', 'so-leitor', comparacao.feita ? ': comparado' : ': falta informar'));
      return item;
    }),
  );
  campoDe(bloco, 'texto').textContent = profundidade.texto;
  botao.hidden = profundidade.nivel === 'completa';
  botao.textContent = exemplo ? 'Ver um exemplo detalhado' : 'Completar os números';
}

/** As barras do resultado (o total das parcelas e o gráfico de para onde vai o dinheiro) crescem do zero, uma depois da
    outra (calculadora.css). Dois quadros de espera: o navegador precisa desenhar a largura zero antes.
    Ex.: crescerBarras(tela) (quando a seção "Resultado" abre ou as contas mudam com ela aberta) */
function crescerBarras(tela) {
  const blocos = [tela.barras, tela.composicao];
  blocos.forEach((bloco) => bloco.classList.remove('visivel'));
  requestAnimationFrame(() => requestAnimationFrame(() => blocos.forEach((bloco) => bloco.classList.add('visivel'))));
}

/** Faz as contas e preenche as seções do resultado (resposta, custo real, tabela, barras, o gráfico de para onde vai o
    dinheiro, pontos e o quanto deu para comparar) e os resumos dos topos. As cores do seu contrato seguem o nível dos
    juros; num exemplo, a cidade dele aparece no botão dos exemplos.
    Ex.: mostrarContas(tela, lerFormulario(tela), null) */
function mostrarContas(tela, dados, exemplo) {
  const referencia = referenciaDoMercado();
  const contas = contasDoFinanciamento(dados, referencia);
  const partes = partesDoTotal(dados, contas);
  const resposta = respostaDoResultado(contas);
  const custo = destaqueDoCusto(contas, partes);
  const resultado = tela.secoes.resultado;

  resultado.style.setProperty('--cor-contrato', corDoContrato(pontoDaTaxa(contas, referencia).nivel));
  tela.veiculo.textContent = dados.veiculo ? ` · ${dados.veiculo}` : '';
  marcarExemplo(tela, exemplo);
  campoDe(resultado, 'resumo').textContent = `${resposta.resumo} · custo real de ${custo.valor} ao mês`;
  tela.respostaRotulo.textContent = resposta.rotulo;
  tela.respostaValor.textContent = resposta.valor;
  tela.respostaDetalhe.textContent = resposta.detalhe;
  tela.custoValor.textContent = custo.valor;
  tela.custoDetalhe.textContent = custo.detalhe;
  preencherComparacao(tela, contas, referencia, dados);
  preencherComposicao(tela, partes, contas.total);
  preencherAnalise(tela, pontosAConferir(dados, contas, referencia));
  preencherProfundidade(tela, profundidadeDaAnalise(dados, contas), exemplo);
  preencherResumoDosDados(tela);
  if (resultado.dataset.estado === 'aberto') crescerBarras(tela);
}

/** Mostra as seções do resultado depois de uma conta pedida (botão Calcular ou exemplo), no lugar do aviso "O resultado
    computará:". Na primeira vez, elas aparecem fechadas, uma de cada vez, subindo com um brilho que atravessa o topo
    (calculadora.css); nas outras, ficam abertas ou fechadas como a pessoa deixou, e só o brilho passa de novo, para
    mostrar que os números mudaram. Com as animações pausadas, só aparecem. Ex.: apresentarSecoes(tela) */
function apresentarSecoes(tela) {
  const secoes = [tela.secoes.resultado, tela.secoes.comparacoes, tela.secoes.pontos];
  const novas = secoes[0].hidden;
  tela.espera.hidden = true;
  secoes.forEach((secao) => {
    if (novas) alternarSecao(secao, false, false);
    secao.hidden = false;
    secao.classList.remove('surgindo', 'atualizando');
    if (!movimentoReduzido()) {
      secao.getBoundingClientRect(); // o navegador registra a retirada da classe, e a animação recomeça do zero
      secao.classList.add(novas ? 'surgindo' : 'atualizando');
    }
  });
}

/** Rola a página até as seções do resultado ficarem à vista (do topo da primeira ao fim da última), sem passar do topo
    da primeira, que fica logo abaixo do menu preso no alto. Ex.: rolarAteAsSecoes(tela) */
function rolarAteAsSecoes(tela) {
  const topo = tela.secoes.resultado.getBoundingClientRect().top - alturaDoMenu() - 16;
  const fim = tela.secoes.pontos.getBoundingClientRect().bottom + 16 - innerHeight;
  const deslocamento = topo < 0 ? topo : fim > 0 ? Math.min(fim, topo) : 0;
  if (deslocamento !== 0) {
    window.scrollBy({ top: deslocamento, behavior: movimentoReduzido() ? 'auto' : 'smooth' });
  }
}

/** Confere o formulário e calcula. Pedido pelo botão (ou pelo exemplo), mostra o erro ou as seções do resultado, com o
    foco no topo da primeira; nas mudanças depois da primeira conta, só refaz as contas quando está tudo certo (sem
    mexer no foco nem nas seções). Ex.: calcular(estado, true) */
function calcular(estado, pedido) {
  const dados = lerFormulario(estado.tela);
  const problema = problemaDosDados(dados);
  if (pedido) {
    limparErro(estado.tela);
    if (problema) {
      mostrarErro(estado.tela, problema);
    } else {
      mostrarContas(estado.tela, dados, estado.exemplo);
      apresentarSecoes(estado.tela);
      estado.calculou = true;
      estado.tela.secoes.resultado.querySelector('.calc-secao-botao').focus({ preventScroll: true });
      rolarAteAsSecoes(estado.tela);
    }
  } else if (estado.calculou && !problema) {
    mostrarContas(estado.tela, dados, estado.exemplo);
  }
}

/** Escreve de novo o número do campo do jeito brasileiro quando a pessoa sai dele ("80000" vira "80.000"). Texto,
    unidade e o que não é número ficam como estão. Ex.: arrumarCampo(campo, 'reais') */
function arrumarCampo(campo, tipo) {
  const numerico = tipo === 'reais' || tipo === 'taxa' || tipo === 'inteiro';
  const numero = numerico ? lerNumero(campo.value, tipo) : null;
  if (numero !== null && Number.isFinite(numero)) {
    campo.value = tipo === 'inteiro' ? String(numero) : escreverNumero(numero, tipo);
  }
}

/** Um cartão da janela dos exemplos: a cidade, o carro, o valor na FIPE, as parcelas, o que a proposta informa e
    quantas comparações ele permite (as bolinhas acesas). Ex.: criarCartaoDeExemplo(exemplosDaCalculadora()[0], ref) */
function criarCartaoDeExemplo(exemplo, referencia) {
  const contrato = exemplo.contrato;
  const profundidade = profundidadeDaAnalise(contrato, contasDoFinanciamento(contrato, referencia));
  const item = criar('li');
  const botao = criar('button', 'calc-exemplo');
  const medidor = criar('span', 'calc-medidor');
  const comparacoes = criar('span', 'calc-exemplo-comparacoes');
  botao.type = 'button';
  medidor.setAttribute('aria-hidden', 'true');
  medidor.append(...profundidade.comparacoes.map((comparacao) => criar('i', comparacao.feita ? 'feita' : '')));
  comparacoes.append(medidor, criar('span', '', profundidade.conta));
  botao.append(
    criar('span', 'calc-cidade', exemplo.cidade),
    criar('b', 'calc-exemplo-carro', contrato.veiculo),
    criar(
      'span',
      'calc-exemplo-numeros',
      `${formatarReais(contrato.valor)} na FIPE · ${contrato.parcelas} × ${formatarReais(contrato.parcela)}`,
    ),
    criar('span', 'calc-exemplo-informa', exemplo.informa),
    comparacoes,
  );
  item.append(botao);
  return item;
}

/** Monta os cartões da janela dos exemplos, cada um na lista do seu tipo de estimativa (simples ou detalhada), e liga
    o clique de cada um. Ex.: preencherExemplos(estado, referenciaDoMercado()) */
function preencherExemplos(estado, referencia) {
  const exemplos = exemplosDaCalculadora();
  estado.tela.janela.querySelectorAll('[data-grupo]').forEach((lista) => {
    const doGrupo = exemplos.filter((exemplo) => exemplo.analise === lista.dataset.grupo);
    lista.replaceChildren(
      ...doGrupo.map((exemplo) => {
        const item = criarCartaoDeExemplo(exemplo, referencia);
        item.querySelector('button').addEventListener('click', () => usarExemplo(estado, exemplo));
        return item;
      }),
    );
  });
}

/** Abre a janela dos exemplos com o foco no primeiro exemplo do tipo pedido ('basica', da estimativa simples, ou
    'completa', da detalhada).
    Ex.: abrirExemplos(estado, 'completa') */
function abrirExemplos(estado, grupo) {
  const janela = estado.tela.janela;
  if (!janela.open) janela.showModal();
  janela.querySelector(`[data-grupo="${grupo}"] button`).focus();
}

/** Fecha a janela dos exemplos quando o clique cai no fundo escurecido, fora da caixa dela.
    Ex.: fecharAoClicarFora(evento, tela.janela) */
function fecharAoClicarFora(evento, janela) {
  const caixa = janela.getBoundingClientRect();
  const fora =
    evento.clientX < caixa.left ||
    evento.clientX > caixa.right ||
    evento.clientY < caixa.top ||
    evento.clientY > caixa.bottom;
  if (evento.target === janela && fora) janela.close();
}

/** O botão dos exemplos, no topo do cartão: sem exemplo, o link "Testar com um exemplo"; com um, a cidade dele num
    botão de troca, que abre a janela para escolher outro (a cidade não entra nas contas).
    Ex.: marcarExemplo(tela, exemplosDaCalculadora()[0]) → o botão mostra "Recife (PE)" · marcarExemplo(tela, null) */
function marcarExemplo(tela, exemplo) {
  const botao = tela.trocarExemplo;
  campoDe(botao, 'cidade').textContent = exemplo ? exemplo.cidade : '';
  campoDe(botao, 'sem').hidden = Boolean(exemplo);
  campoDe(botao, 'com').hidden = !exemplo;
  botao.classList.toggle('com-exemplo', Boolean(exemplo));
}

/** Preenche o formulário com um exemplo (os detalhes ficam abertos só nos de estimativa detalhada), fecha a janela e
    calcula. Ex.: usarExemplo(estado, exemplosDaCalculadora()[0]) */
function usarExemplo(estado, exemplo) {
  const tipos = tiposDosCampos();
  clearTimeout(estado.espera);
  Object.entries(estado.tela.campos).forEach(([nome, campo]) => {
    const valor = exemplo.contrato[nome];
    const numerico = tipos[nome] === 'reais' || tipos[nome] === 'taxa';
    campo.value = valor === null ? '' : numerico ? escreverNumero(valor, tipos[nome]) : String(valor);
  });
  alternarDetalhes(estado.tela.detalhes, exemplo.analise === 'completa', false);
  estado.exemplo = exemplo;
  estado.tela.janela.close();
  calcular(estado, true);
}

/** O botão para comparar mais, na seção das comparações: num exemplo, abre os exemplos detalhados; nos números da
    pessoa, leva ao primeiro que falta (a taxa, a parcela ou um dos detalhes), abrindo a seção dos dados e o "Mais
    detalhes", se estiverem fechados. Ex.: compararMais(estado) */
function compararMais(estado) {
  const tela = estado.tela;
  const dados = lerFormulario(tela);
  const nome = ['taxa', 'parcela', 'tarifas', 'seguros', 'iof', 'cet'].find((campo) => dados[campo] === null);
  const campo = tela.campos[nome ?? 'tarifas'];
  if (estado.exemplo) {
    abrirExemplos(estado, 'completa');
  } else {
    if (tela.secoes.dados.dataset.estado !== 'aberto') alternarSecao(tela.secoes.dados, true, true);
    if (tela.detalhes.contains(campo)) alternarDetalhes(tela.detalhes, true, true);
    campo.focus();
  }
}

/** Escreve no selo do topo a média do Banco Central usada nas contas: a taxa e o mês dela.
    Ex.: preencherReferencia(tela, referenciaDoMercado()) → "1,97% ao mês" e "Taxa de outubro de 2026" */
function preencherReferencia(tela, referencia) {
  campoDe(tela.fonte, 'taxa').textContent = `${formatarTaxa(referencia.aoMes)} ao mês`;
  campoDe(tela.fonte, 'mes').textContent = `Taxa de ${referencia.mes}`;
}

/** Mede o caminho do ponto branco do aviso "O resultado computará:", da primeira à última bolinha: na largura, quando
    os itens estão lado a lado (--percurso-x), e na altura, quando estão um embaixo do outro (--percurso-y). O CSS usa
    os dois na animação, e o calculadora.js mede de novo quando a lista muda de tamanho (texto maior, tela girada,
    aviso que volta). Ex.: medirPercursoDaEspera(tela) */
function medirPercursoDaEspera(tela) {
  const lista = tela.esperaLista;
  const observador = new ResizeObserver(() => {
    const primeiro = lista.firstElementChild;
    const ultimo = lista.lastElementChild;
    lista.style.setProperty('--percurso-x', `${ultimo.offsetLeft - primeiro.offsetLeft}px`);
    lista.style.setProperty('--percurso-y', `${ultimo.offsetTop - primeiro.offsetTop}px`);
  });
  observador.observe(lista);
}

/** Volta ao começo (botão Limpar): sem erro, sem contas pendentes, as seções do resultado escondidas (na próxima conta
    elas voltam fechadas) e o aviso "O resultado computará:" no lugar delas. Os campos são esvaziados pelo próprio
    navegador, logo depois: só então o resumo da seção dos dados é escrito de novo. Ex.: recomecar(estado) */
function recomecar(estado) {
  const tela = estado.tela;
  clearTimeout(estado.espera);
  estado.calculou = false;
  estado.exemplo = null;
  marcarExemplo(tela, null);
  limparErro(tela);
  tela.espera.hidden = false;
  [tela.secoes.resultado, tela.secoes.comparacoes, tela.secoes.pontos].forEach((secao) => {
    secao.hidden = true;
    secao.classList.remove('surgindo', 'atualizando');
  });
  setTimeout(() => preencherResumoDosDados(tela));
}

/* ---------- início ---------- */

/** Liga a calculadora: botão Calcular (ou Enter), Limpar, a janela dos exemplos, o botão para comparar mais, as
    seções e o "Mais detalhes" que abrem e fecham deslizando, a dica do gráfico, a arrumação dos números ao sair de um
    campo e as contas refeitas a cada mudança depois da primeira (que deixam de ser um exemplo assim que a pessoa mexe
    nos números). Escreve também a média usada e o mês dela, o resumo dos dados e mede o caminho do ponto branco do
    aviso. Ex.: iniciarCalculadora() (uma vez, quando a página abre) */
export function iniciarCalculadora() {
  const tela = elementosDaCalculadora();
  const estado = { tela, calculou: false, espera: 0, exemplo: null };
  const referencia = referenciaDoMercado();
  const tipos = tiposDosCampos();
  const grafico = campoDe(tela.composicao, 'lista');

  preencherReferencia(tela, referencia);
  preencherExemplos(estado, referencia);
  preencherResumoDosDados(tela);
  medirPercursoDaEspera(tela);
  Object.values(tela.secoes).forEach((secao) => {
    secao.querySelector('.calc-secao-botao').addEventListener('click', () => {
      const abrir = secao.dataset.estado !== 'aberto';
      alternarSecao(secao, abrir, true);
      if (abrir && secao === tela.secoes.resultado) crescerBarras(tela);
    });
  });
  grafico.addEventListener('pointermove', (evento) => moverDicaDoGrafico(tela, evento));
  grafico.addEventListener('pointerleave', (evento) => moverDicaDoGrafico(tela, evento));
  tela.detalhes.querySelector('summary').addEventListener('click', (evento) => {
    evento.preventDefault(); // quem abre e fecha é o alternarDetalhes, deslizando
    alternarDetalhes(tela.detalhes, tela.detalhes.dataset.estado !== 'aberto', true);
  });
  // se o navegador abrir os detalhes sozinho (a busca da página, por exemplo), o "+" acompanha
  tela.detalhes.addEventListener('toggle', () => {
    if (tela.detalhes.getAnimations().length === 0) {
      tela.detalhes.dataset.estado = tela.detalhes.open ? 'aberto' : 'fechado';
    }
  });
  tela.formulario.addEventListener('submit', (evento) => {
    evento.preventDefault();
    calcular(estado, true);
  });
  tela.formulario.addEventListener('reset', () => recomecar(estado));
  tela.formulario.addEventListener('input', () => {
    estado.exemplo = null; // a pessoa mudou um número: já não é o exemplo
    marcarExemplo(tela, null);
    preencherResumoDosDados(tela);
    clearTimeout(estado.espera);
    estado.espera = setTimeout(() => calcular(estado, false), 300);
  });
  Object.entries(tela.campos).forEach(([nome, campo]) => {
    campo.addEventListener('blur', () => arrumarCampo(campo, tipos[nome]));
  });
  tela.trocarExemplo.addEventListener('click', () => abrirExemplos(estado, 'basica'));
  tela.janela.addEventListener('click', (evento) => fecharAoClicarFora(evento, tela.janela));
  campoDe(tela.profundidade, 'completar').addEventListener('click', () => compararMais(estado));
}
