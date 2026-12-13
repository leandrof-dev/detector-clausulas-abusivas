/* Calculadora do financiamento (faixa "Calculadora" da página "Envie seu PDF", templates/enviar_pdf.html).
   Para quem ainda não quer enviar o PDF: a pessoa digita o valor do carro, a entrada, as parcelas e a parcela ou a
   taxa (e, se quiser, tarifas, seguros, IOF e CET em "Mais detalhes", que abre e fecha deslizando). A calculadora
   mostra quanto pagaria na média do mercado, o custo real da parcela, os pontos que vale conferir e o quanto deu para
   comparar (análise básica, parcial ou completa). O cartão muda de arrumação com o resultado (data-arranjo): vazio,
   básica (sem os valores de "Mais detalhes") ou detalhada (com eles, e com "Para onde vai o total pago").
   O botão "Testar com um exemplo" abre a janela com 4 exemplos de carros reais: 2 de análise básica e 2 de completa.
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
import { formatarDecimal, formatarReais, movimentoReduzido, parcelaPrice } from './comum/utilidades.js';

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

/** Uma data ano-mês-dia escrita por extenso. Ex.: dataPorExtenso('2026-12-13') → "13 de dezembro de 2026" */
function dataPorExtenso(iso) {
  const [ano, mes, dia] = iso.split('-').map(Number);
  const data = new Date(ano, mes - 1, dia);
  const texto = data.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });
  return texto;
}

/** Uma lista em texto, com vírgulas e "e" antes do último. Ex.: juntarComE(['a taxa', 'o IOF', 'o CET']) →
    "a taxa, o IOF e o CET" */
function juntarComE(itens) {
  const texto = itens.length > 1 ? itens.slice(0, -1).join(', ') + ' e ' + itens.at(-1) : itens.join('');
  return texto;
}

/** Diferença em reais, com o sinal na frente. Ex.: comSinal(-402.3) → "−R$ 402" · comSinal(50) → "+R$ 50" */
function comSinal(valor) {
  const texto = (valor < 0 ? '−' : '+') + formatarReais(Math.abs(valor));
  return texto;
}

/** Quanto a taxa da média é menor (ou maior) que a do contrato. Ex.: diferencaDeTaxa(0.026, 0.0197) → "24% menor" */
function diferencaDeTaxa(doContrato, daMedia) {
  const texto =
    doContrato === 0
      ? '—'
      : daMedia <= doContrato
        ? Math.round((1 - daMedia / doContrato) * 100) + '% menor'
        : Math.round((daMedia / doContrato - 1) * 100) + '% maior';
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
    corpo: porId('calc-corpo'),
    detalhes: porId('calc-detalhes'),
    erro: porId('calc-erro'),
    resultado: porId('calc-resultado'),
    espera: porId('calc-espera'),
    esperaLista: porId('calc-espera-lista'),
    pronto: porId('calc-pronto'),
    veiculo: porId('calc-veiculo-nome'),
    respostaRotulo: porId('calc-resposta-rotulo'),
    respostaValor: porId('calc-resposta-valor'),
    respostaDetalhe: porId('calc-resposta-detalhe'),
    custoValor: porId('calc-custo-valor'),
    custoDetalhe: porId('calc-custo-detalhe'),
    tabela: porId('calc-tabela'),
    notaDaMedia: porId('calc-nota-media'),
    barras: porId('calc-barras'),
    composicao: porId('calc-composicao'),
    analise: porId('calc-analise'),
    contagem: porId('calc-contagem'),
    pontos: porId('calc-pontos'),
    fonte: porId('calc-fonte'),
    consulta: porId('calc-consulta'),
    cidade: porId('calc-cidade'),
    nivel: porId('calc-nivel'),
    profundidade: porId('calc-profundidade'),
    janela: porId('calc-exemplos'),
    abrirExemplos: document.querySelectorAll('[data-calc="exemplo"]'),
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

/** Mostra o problema embaixo do formulário, marca o campo (abrindo os detalhes, se ele estiver lá) e põe o foco nele.
    Ex.: mostrarErro(tela, { campo: 'valor', mensagem: 'Informe o valor do veículo.' }) */
function mostrarErro(tela, problema) {
  const campo = tela.campos[problema.campo];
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

/** O quanto a análise conseguiu comparar com os números informados: os juros com a média (sempre), a parcela com a
    taxa (com as duas) e, com os valores de "Mais detalhes", as tarifas, os seguros, o IOF e o CET. Sem nenhum desses
    detalhes, a análise é básica; com tudo, completa; no meio, parcial. O texto diz o que mais números trariam.
    Ex.: profundidadeDaAnalise(dados, contas) → { nivel: 'basica', nome: 'Análise básica', conta: '1 de 6 comparações',
    comparacoes: [{ nome: 'Juros × média', feita: true }, …], texto: 'Só com a parcela, …' } */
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
    parcial: `Para a análise completa, falta informar ${juntarComE(faltam)}.`,
    completa: [
      'Com todos os números, a calculadora separou os juros das tarifas, dos seguros e do IOF, conferiu se a parcela',
      'bate com a taxa e se o CET cobre o custo real.',
    ].join(' '),
  };
  const profundidade = {
    nivel,
    nome: { basica: 'Análise básica', parcial: 'Análise parcial', completa: 'Análise completa' }[nivel],
    conta: `${feitas} de ${comparacoes.length} comparações`,
    comparacoes,
    texto: textos[nivel],
  };
  return profundidade;
}

/* ---------- resultado ---------- */

/** A resposta em destaque: quanto daria para economizar na média do mercado (ou que o contrato já está na média).
    Ex.: respostaDoResultado({ economia: 19366, parcela: 2407.63 }).valor → "R$ 19.366" */
function respostaDoResultado(contas) {
  const economia = contas.economia;
  const parcelas = economia < contas.parcela * 0.75 ? 'menos de uma parcela' : emParcelas(economia, contas.parcela);
  const resposta =
    economia >= 50
      ? {
          rotulo: 'Economia possível com a média do mercado',
          valor: formatarReais(economia),
          detalhe: `O mesmo que ${parcelas} do seu contrato.`,
        }
      : {
          rotulo: 'Comparado à média do mercado',
          valor: economia <= -50 ? 'Abaixo da média' : 'Na média',
          detalhe:
            economia <= -50
              ? `Seu contrato custa ${formatarReais(-economia)} a menos que um financiamento na média.`
              : 'Seu contrato custa o mesmo que um financiamento na média.',
        };
  return resposta;
}

/** O custo real da parcela, o segundo número em destaque: a taxa ao mês (o "ao mês" já está na página) e, embaixo,
    ao ano. Ex.: destaqueDoCusto({ custoReal: 0.0254 }) → { valor: '2,54%',
    detalhe: '35,16% ao ano, com tudo o que foi financiado' } */
function destaqueDoCusto(contas) {
  const destaque = {
    valor: formatarTaxa(contas.custoReal),
    detalhe: `${formatarTaxa(taxaAoAno(contas.custoReal))} ao ano, com tudo o que foi financiado`,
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
      diferenca: comSinal(contas.media.parcela - contas.parcela),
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
    As partes somam o total, e as que dão zero ficam de fora. Cada uma tem a chave da cor (calculadora.css), o nome e o
    valor. Ex.: partesDoTotal({ tarifas: 2398, seguros: 2890, iof: 1835.78 }, contas)[1] →
    { chave: 'juros', nome: 'Juros', valor: 30976.1 } */
function partesDoTotal(dados, contas) {
  const folga = Math.max(100, contas.base * 0.005);
  const semNome = contas.embutido === null ? 0 : contas.embutido - contas.extras;
  const embutido = semNome > folga ? semNome : 0;
  const partes = [
    { chave: 'carro', nome: 'Carro', valor: contas.base },
    {
      chave: 'juros',
      nome: contas.taxaEstimada ? 'Juros (estimados)' : 'Juros',
      valor: Math.max(0, contas.total - contas.base - contas.extras - embutido),
    },
    { chave: 'tarifas', nome: 'Tarifas', valor: dados.tarifas || 0 },
    { chave: 'seguros', nome: 'Seguros', valor: dados.seguros || 0 },
    { chave: 'iof', nome: 'IOF', valor: dados.iof || 0 },
    { chave: 'embutido', nome: 'Outros embutidos', valor: embutido },
  ].filter((parte) => parte.valor > 0);
  return partes;
}

/** Preenche a tabela "seu contrato × média" e as barras do total, na mesma escala (o que o contrato paga a mais que a
    média fica tracejado no fim da barra da média). Ex.: preencherComparacao(tela, contas, referencia, dados) */
function preencherComparacao(tela, contas, referencia, dados) {
  const linhas = linhasDaTabela(contas, referencia);
  const maior = Math.max(contas.total, contas.media.total);
  const barra = (lado) => tela.barras.querySelector(`.calc-barra.${lado}`);
  const iof = dados.iof > 0 ? ' e o IOF' : '';
  tela.tabela.querySelector('[data-linha="juros"] [role="rowheader"]').textContent = contas.taxaEstimada
    ? 'Juros ao mês (estimados)'
    : 'Juros ao mês';
  tela.tabela.querySelectorAll('[data-linha]').forEach((linha) => {
    linha.querySelectorAll('[data-coluna]').forEach((celula) => {
      celula.textContent = linhas[linha.dataset.linha][celula.dataset.coluna];
    });
  });
  tela.notaDaMedia.textContent =
    `Na média: o mesmo carro${iof} financiado na taxa média do Banco Central ` +
    `(${formatarTaxa(referencia.aoMes)} ao mês em ${referencia.mes}), sem tarifas nem seguros.`;
  tela.barras.querySelector('[data-campo="titulo"]').textContent = `Total pago nas ${dados.parcelas} parcelas`;
  tela.barras.classList.toggle('sem-diferenca', contas.total <= contas.media.total);
  barra('seu').style.setProperty('--total', (contas.total / maior) * 100 + '%');
  barra('media').style.setProperty('--total', (contas.media.total / maior) * 100 + '%');
  barra('seu').querySelector('[data-campo="total"]').textContent = formatarReais(contas.total);
  barra('media').querySelector('[data-campo="total"]').textContent = formatarReais(contas.media.total);
}

/** Preenche "Para onde vão os R$ … das parcelas": a barra com um pedaço por parte, do tamanho do valor dela, e a lista
    com a cor, o nome e o valor de cada uma.
    Ex.: preencherComposicao(tela, partesDoTotal(dados, contas), contas.total) */
function preencherComposicao(tela, partes, total) {
  const bloco = tela.composicao;
  campoDe(bloco, 'titulo').textContent = `Para onde vão os ${formatarReais(total)} das parcelas`;
  campoDe(bloco, 'barra').replaceChildren(
    ...partes.map((parte) => {
      const pedaco = criar('i');
      pedaco.dataset.parte = parte.chave;
      pedaco.style.flexGrow = String(parte.valor);
      return pedaco;
    }),
  );
  campoDe(bloco, 'lista').replaceChildren(
    ...partes.map((parte) => {
      const item = criar('li');
      item.dataset.parte = parte.chave;
      item.append(criar('span', '', parte.nome), criar('b', '', formatarReais(parte.valor)));
      return item;
    }),
  );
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

/** Preenche o quanto a análise comparou: a etiqueta do resultado ("Análise básica") e o quadro das comparações, com a
    conta ("1 de 6 comparações"), as 6 comparações (feitas acesas, as que faltam apagadas), o texto e o botão para
    comparar mais: num exemplo, ele abre os exemplos completos; nos números da pessoa, leva ao primeiro campo que falta.
    Ex.: preencherProfundidade(tela, profundidadeDaAnalise(dados, contas), null) */
function preencherProfundidade(tela, profundidade, exemplo) {
  const bloco = tela.profundidade;
  const botao = campoDe(bloco, 'completar');
  bloco.dataset.nivel = profundidade.nivel;
  tela.nivel.dataset.nivel = profundidade.nivel;
  tela.nivel.textContent = profundidade.nome;
  campoDe(bloco, 'conta').textContent = profundidade.conta;
  campoDe(bloco, 'comparacoes').replaceChildren(
    ...profundidade.comparacoes.map((comparacao) => {
      const item = criar('li', comparacao.feita ? 'feita' : '', comparacao.nome);
      item.append(criar('span', 'so-leitor', comparacao.feita ? ': comparado' : ': falta informar'));
      return item;
    }),
  );
  campoDe(bloco, 'texto').textContent = profundidade.texto;
  botao.hidden = profundidade.nivel === 'completa';
  botao.textContent = exemplo ? 'Ver um exemplo completo' : 'Completar os números';
}

/** Faz as contas e preenche o resultado inteiro (resposta, custo real, tabela, barras, "Para onde vai o total pago",
    pontos e o quanto deu para comparar). Escolhe a arrumação do cartão: básica, sem os valores de "Mais detalhes", ou
    detalhada, com eles (e só então aparece "Para onde vai o total pago"). As cores do seu contrato seguem o nível dos
    juros; num exemplo, aparece a cidade dele. Ex.: mostrarContas(tela, lerFormulario(tela), null) */
function mostrarContas(tela, dados, exemplo) {
  const referencia = referenciaDoMercado();
  const contas = contasDoFinanciamento(dados, referencia);
  const resposta = respostaDoResultado(contas);
  const custo = destaqueDoCusto(contas);
  const profundidade = profundidadeDaAnalise(dados, contas);
  const detalhada = profundidade.nivel !== 'basica';
  const barras = [tela.barras, tela.composicao];

  tela.corpo.dataset.arranjo = detalhada ? 'detalhada' : 'basica';
  tela.resultado.style.setProperty('--cor-contrato', corDoContrato(pontoDaTaxa(contas, referencia).nivel));
  tela.veiculo.textContent = dados.veiculo ? ` · ${dados.veiculo}` : '';
  tela.cidade.textContent = exemplo ? `Exemplo em ${exemplo.cidade}` : '';
  tela.cidade.hidden = !exemplo;
  tela.respostaRotulo.textContent = resposta.rotulo;
  tela.respostaValor.textContent = resposta.valor;
  tela.respostaDetalhe.textContent = resposta.detalhe;
  tela.custoValor.textContent = custo.valor;
  tela.custoDetalhe.textContent = custo.detalhe;
  preencherComparacao(tela, contas, referencia, dados);
  preencherComposicao(tela, partesDoTotal(dados, contas), contas.total);
  preencherAnalise(tela, pontosAConferir(dados, contas, referencia));
  preencherProfundidade(tela, profundidade, exemplo);
  tela.composicao.hidden = !detalhada;
  tela.espera.hidden = true;
  tela.pronto.hidden = false;
  tela.profundidade.hidden = false;
  tela.analise.hidden = false;
  // as barras crescem depois de aparecer (dois quadros: o navegador precisa desenhar a largura zero antes)
  barras.forEach((bloco) => bloco.classList.remove('visivel'));
  requestAnimationFrame(() => requestAnimationFrame(() => barras.forEach((bloco) => bloco.classList.add('visivel'))));
}

/** Rola a página até o resultado, se o começo dele não estiver na metade de cima da tela. */
function rolarAteOResultado(tela) {
  const topo = tela.resultado.getBoundingClientRect().top;
  if (topo < 0 || topo > innerHeight * 0.5) {
    window.scrollTo({
      top: Math.max(0, topo + window.scrollY - 16),
      behavior: movimentoReduzido() ? 'auto' : 'smooth',
    });
  }
}

/** Confere o formulário e calcula. Pedido pelo botão (ou pelo exemplo), mostra o erro ou leva o foco ao resultado;
    nas mudanças depois da primeira conta, só refaz as contas quando está tudo certo (sem mexer no foco).
    Ex.: calcular(estado, true) */
function calcular(estado, pedido) {
  const dados = lerFormulario(estado.tela);
  const problema = problemaDosDados(dados);
  if (pedido) {
    limparErro(estado.tela);
    if (problema) {
      mostrarErro(estado.tela, problema);
    } else {
      mostrarContas(estado.tela, dados, estado.exemplo);
      estado.calculou = true;
      estado.tela.resultado.focus({ preventScroll: true });
      rolarAteOResultado(estado.tela);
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

/** Monta os cartões da janela dos exemplos, cada um na lista do seu tipo de análise (básica ou completa), e liga o
    clique de cada um. Ex.: preencherExemplos(estado, referenciaDoMercado()) */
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

/** Abre a janela dos exemplos com o foco no primeiro exemplo do tipo pedido ('basica' ou 'completa').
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

/** Preenche o formulário com um exemplo (os detalhes ficam abertos só nos de análise completa), fecha a janela e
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

/** O botão para comparar mais, embaixo do quanto a análise comparou: num exemplo, abre os exemplos completos; nos
    números da pessoa, leva ao primeiro que falta (a taxa, a parcela ou um dos detalhes, abrindo "Mais detalhes").
    Ex.: compararMais(estado) */
function compararMais(estado) {
  const tela = estado.tela;
  const dados = lerFormulario(tela);
  const nome = ['taxa', 'parcela', 'tarifas', 'seguros', 'iof', 'cet'].find((campo) => dados[campo] === null);
  const campo = tela.campos[nome ?? 'tarifas'];
  if (estado.exemplo) {
    abrirExemplos(estado, 'completa');
  } else {
    if (tela.detalhes.contains(campo)) alternarDetalhes(tela.detalhes, true, true);
    campo.focus();
  }
}

/** Escreve a média do Banco Central usada nas contas: a taxa e o mês dela no selo da explicação e, no rodapé do
    cartão, o dia em que ela foi consultada. Ex.: preencherReferencia(tela, referenciaDoMercado()) → "1,97% ao mês",
    "Taxa de outubro de 2026" e "13 de dezembro de 2026" */
function preencherReferencia(tela, referencia) {
  campoDe(tela.fonte, 'taxa').textContent = `${formatarTaxa(referencia.aoMes)} ao mês`;
  campoDe(tela.fonte, 'mes').textContent = `Taxa de ${referencia.mes}`;
  tela.consulta.dateTime = referencia.consultadaEm;
  tela.consulta.textContent = dataPorExtenso(referencia.consultadaEm);
}

/** Mede o caminho do ponto branco do aviso "O resultado computará:", da primeira à última bolinha (--percurso, que o
    CSS usa na animação), e mede de novo quando a lista muda de tamanho (texto maior, tela girada, aviso que volta).
    Ex.: medirPercursoDaEspera(tela) */
function medirPercursoDaEspera(tela) {
  const lista = tela.esperaLista;
  const observador = new ResizeObserver(() => {
    const itens = lista.children;
    lista.style.setProperty('--percurso', `${itens[itens.length - 1].offsetTop - itens[0].offsetTop}px`);
  });
  observador.observe(lista);
}

/** Volta ao começo (botão Limpar): sem erro, sem contas pendentes e o aviso "O resultado computará:" no lugar do
    resultado (os campos são esvaziados pelo próprio navegador). Ex.: recomecar(estado) */
function recomecar(estado) {
  const tela = estado.tela;
  clearTimeout(estado.espera);
  estado.calculou = false;
  estado.exemplo = null;
  limparErro(tela);
  tela.corpo.dataset.arranjo = 'vazio';
  tela.espera.hidden = false;
  tela.pronto.hidden = true;
  tela.profundidade.hidden = true;
  tela.analise.hidden = true;
}

/* ---------- início ---------- */

/** Liga a calculadora: botão Calcular (ou Enter), Limpar, a janela dos exemplos, o botão para comparar mais, o
    "Mais detalhes" que desliza, a arrumação dos números ao sair de um campo e as contas refeitas a cada mudança depois
    da primeira (que deixam de ser um exemplo assim que a pessoa mexe nos números). Escreve também a média usada, com o
    mês e o dia da consulta, e mede o caminho do ponto branco do aviso.
    Ex.: iniciarCalculadora() (uma vez, quando a página abre) */
export function iniciarCalculadora() {
  const tela = elementosDaCalculadora();
  const estado = { tela, calculou: false, espera: 0, exemplo: null };
  const referencia = referenciaDoMercado();
  const tipos = tiposDosCampos();

  preencherReferencia(tela, referencia);
  preencherExemplos(estado, referencia);
  medirPercursoDaEspera(tela);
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
    clearTimeout(estado.espera);
    estado.espera = setTimeout(() => calcular(estado, false), 300);
  });
  Object.entries(tela.campos).forEach(([nome, campo]) => {
    campo.addEventListener('blur', () => arrumarCampo(campo, tipos[nome]));
  });
  tela.abrirExemplos.forEach((botao) => botao.addEventListener('click', () => abrirExemplos(estado, 'basica')));
  tela.janela.addEventListener('click', (evento) => fecharAoClicarFora(evento, tela.janela));
  campoDe(tela.profundidade, 'completar').addEventListener('click', () => compararMais(estado));
}
