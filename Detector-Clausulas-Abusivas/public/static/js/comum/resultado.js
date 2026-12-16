/* O resultado da análise em 3 faixas (templates/resultado.html): a Leitura da IA, os Pontos a conferir e a Nota de
   confiabilidade, com a janela "Como é calculada?". Usado pela página de envio (enviar-pdf.js), logo depois da
   análise, e pela página de cada análise guardada na conta (analise.js), com o resultado guardado.
   Todo texto que vem do servidor entra na página com textContent (nunca innerHTML): o contrato não consegue injetar
   HTML na página. */
import { criar } from './utilidades.js';

/* ---------- cores, nomes e números ---------- */

/** Cor e nome de cada nível de um ponto. Ex.: niveisDosPontos().atencao → { cor: '#ff5566', nome: 'Atenção' } */
function niveisDosPontos() {
  const niveis = {
    atencao: { cor: '#ff5566', nome: 'Atenção' },
    verificar: { cor: '#ffb454', nome: 'Verificar' },
    ok: { cor: '#3ff0a6', nome: 'Tudo certo' },
  };
  return niveis;
}

/** Cor da nota: vermelho abaixo de 45, roxo abaixo de 75, verde daí em diante. Ex.: corDaNota(80) → '#3ff0a6' */
function corDaNota(nota) {
  const cor = nota < 45 ? '#ff5566' : nota < 75 ? '#a78bfa' : '#3ff0a6';
  return cor;
}

/** Número com separador de milhar. Ex.: 42553 → "42.553" */
function formatarNumero(numero) {
  const texto = Number(numero).toLocaleString('pt-BR');
  return texto;
}

/** Os elementos das 3 faixas e da janela "Como é calculada?". Ex.: elementosDoResultado().manchete → o <p> da frase
    principal da leitura */
export function elementosDoResultado() {
  const porId = (id) => document.getElementById(id);
  const tela = {
    resultado: porId('env-resultado'),
    tipo: porId('env-leitura-tipo'),
    manchete: porId('env-manchete'),
    resumo: porId('env-resumo'),
    paginas: porId('env-fato-paginas'),
    caracteres: porId('env-fato-caracteres'),
    avisos: porId('env-avisos'),
    contagem: porId('env-contagem'),
    lista: porId('env-lista'),
    vazio: porId('env-vazio'),
    faixaNota: porId('env-faixa-nota'),
    rosca: porId('env-rosca-valor'),
    roscaNumero: porId('env-rosca-numero'),
    situacao: porId('env-nota-situacao'),
    notaTexto: porId('env-nota-texto'),
    barras: porId('env-barras'),
    base: porId('env-base'),
    comoNota: porId('env-como-nota'),
    dialogo: porId('env-dialogo'),
    ficha: porId('env-ficha'),
  };
  return tela;
}

/* ---------- faixa 1: a leitura da IA ---------- */

/** A leitura da IA em linguagem simples: o tipo do documento, a frase principal, o resumo, as páginas e os caracteres
    lidos e os avisos (os do servidor, o do registro na base e o do histórico da conta). */
function preencherLeitura(tela, analise) {
  const leitura = analise.leitura;
  const avisos = [...(analise.avisos || [])];
  if (analise.registro && analise.registro.aviso) avisos.push(analise.registro.aviso);
  if (analise.historico && analise.historico.aviso) avisos.push(analise.historico.aviso);
  tela.tipo.textContent = leitura.tipo_documento || '';
  tela.manchete.textContent = leitura.manchete || '';
  tela.resumo.replaceChildren(...(leitura.resumo || []).map((frase) => criar('li', '', frase)));
  tela.paginas.textContent = `${formatarNumero(analise.paginas)} ${analise.paginas === 1 ? 'página' : 'páginas'}`;
  tela.caracteres.textContent = `${formatarNumero(analise.caracteres)} caracteres lidos`;
  tela.avisos.textContent = avisos.join(' ');
  tela.avisos.hidden = avisos.length === 0;
}

/* ---------- faixa 2: os pontos a conferir ---------- */

function fecharPontos(tela) {
  tela.lista.querySelectorAll('.env-ponto').forEach((botao) => {
    botao.setAttribute('aria-expanded', 'false');
    botao.parentElement.querySelector('.env-detalhe').hidden = true;
  });
}

function abrirPonto(botao) {
  if (botao) {
    botao.setAttribute('aria-expanded', 'true');
    botao.parentElement.querySelector('.env-detalhe').hidden = false;
  }
}

/** Um ponto a conferir: botão (título + nível) que abre a explicação, o trecho do contrato e a norma. */
function criarPonto(tela, ponto, nivel, indice) {
  const niveis = niveisDosPontos();
  const item = criar('li');
  const botao = criar('button', 'env-ponto');
  const detalhe = criar('div', 'env-detalhe');

  item.style.setProperty('--cor-ponto', niveis[nivel].cor);
  botao.type = 'button';
  botao.setAttribute('aria-expanded', 'false');
  botao.setAttribute('aria-controls', `env-detalhe-${indice}`);
  botao.append(
    criar('span', 'env-ponto-cor'),
    criar('span', 'env-ponto-titulo', ponto.titulo),
    criar('span', 'env-ponto-nivel', niveis[nivel].nome),
    criar('span', 'env-ponto-seta', '›'),
  );
  detalhe.id = `env-detalhe-${indice}`;
  detalhe.hidden = true;
  detalhe.append(criar('p', '', ponto.explicacao));
  if (ponto.trecho) detalhe.append(criar('blockquote', '', `“${ponto.trecho}”`));
  if (ponto.norma) detalhe.append(criar('span', 'selo', ponto.norma));
  botao.addEventListener('click', () => {
    const abrir = botao.getAttribute('aria-expanded') !== 'true';
    fecharPontos(tela);
    if (abrir) abrirPonto(botao);
  });
  item.append(botao, detalhe);
  return item;
}

/** Lista de pontos (um abre por vez) e a contagem por nível. */
function preencherPontos(tela, pontos) {
  const niveis = niveisDosPontos();
  const contagem = { atencao: 0, verificar: 0, ok: 0 };
  const itens = pontos.map((ponto, indice) => {
    const nivel = niveis[ponto.nivel] ? ponto.nivel : 'verificar';
    contagem[nivel] += 1;
    return criarPonto(tela, ponto, nivel, indice);
  });
  const resumoDaContagem = ['atencao', 'verificar', 'ok']
    .filter((nivel) => contagem[nivel] > 0)
    .map((nivel) => {
      const etiqueta = criar('span', '', `${contagem[nivel]} ${niveis[nivel].nome.toLowerCase()}`);
      const bolinha = criar('i');
      bolinha.style.setProperty('--cor-ponto', niveis[nivel].cor);
      etiqueta.prepend(bolinha);
      return etiqueta;
    });

  tela.lista.replaceChildren(...itens);
  tela.contagem.replaceChildren(...resumoDaContagem);
  tela.vazio.hidden = pontos.length > 0;
  abrirPonto(tela.lista.querySelector('.env-ponto'));
}

/* ---------- faixa 3: a nota de confiabilidade ---------- */

/** Uma barra do gráfico: assunto, trilho com a similaridade e o número. */
function criarBarra(item) {
  const linha = criar('li', 'env-barra-linha');
  const trilho = criar('div', 'env-barra-trilho');
  const preenchido = criar('i');
  trilho.append(preenchido);
  linha.append(criar('span', '', item.rotulo), trilho, criar('span', 'env-barra-valor', `${item.similaridade}%`));
  // espera dois quadros para a barra "crescer" com animação
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      preenchido.style.width = `${item.similaridade}%`;
    }),
  );
  return linha;
}

/** Nota, rosca e barras por assunto; embaixo, a base de comparação e, na janela, o modelo de IA usado. */
function preencherConfiabilidade(tela, dados, analise) {
  const cor = dados.disponivel ? corDaNota(dados.nota) : '#8d99ae';
  const valor = dados.disponivel ? dados.nota : 0;
  const medidos = (dados.itens || []).filter((item) => item.similaridade !== null && item.similaridade !== undefined);
  const contratos = `${formatarNumero(dados.base || 0)} ${dados.base === 1 ? 'contrato' : 'contratos'}`;
  const minimo = formatarNumero(dados.minimo || 0);
  const modelo = analise.modelo || '—';
  const versao = analise.versao_prompt || '—';

  tela.faixaNota.style.setProperty('--cor', cor);
  tela.barras.replaceChildren(...medidos.map(criarBarra));
  if (dados.disponivel) {
    tela.roscaNumero.textContent = String(dados.nota);
    tela.situacao.textContent = `Nota ${dados.nota} de 100`;
    tela.notaTexto.textContent =
      'Quanto maior, mais as cláusulas deste contrato se parecem com as de contratos já analisados. ' +
      'Notas baixas indicam um contrato fora do comum.';
  } else {
    tela.roscaNumero.textContent = '–';
    tela.situacao.textContent = 'Sem nota por enquanto';
    tela.notaTexto.textContent = dados.mensagem || 'Não foi possível calcular a nota.';
  }
  // sem nota, o arco some (a ponta redonda viraria um pontinho)
  tela.rosca.style.display = dados.disponivel ? '' : 'none';
  tela.rosca.style.stroke = cor;
  tela.rosca.style.strokeDasharray = '0 100';
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      tela.rosca.style.strokeDasharray = `${valor} 100`;
    }),
  );
  tela.base.textContent = `Base de comparação: ${contratos} (mínimo para a nota: ${minimo}).`;
  tela.ficha.textContent = `Modelo de IA: ${modelo} · versão das instruções: ${versao}`;
  tela.ficha.hidden = false;
}

/* ---------- para as páginas ---------- */

/** Preenche as 3 faixas com uma análise (a resposta do POST /ler-pdf ou o resultado guardado) e mostra o bloco.
    Ex.: preencherResultado(elementosDoResultado(), analise) */
export function preencherResultado(tela, analise) {
  preencherLeitura(tela, analise);
  preencherPontos(tela, analise.leitura.pontos || []);
  preencherConfiabilidade(tela, analise.confiabilidade || {}, analise);
  tela.resultado.hidden = false;
}

/** Liga a janela "Como é calculada?": abre pelo botão da faixa da nota e fecha pelo "×", pelo Esc ou com um clique
    fora dela. Ex.: ligarJanelaDaNota(elementosDoResultado()) */
export function ligarJanelaDaNota(tela) {
  tela.comoNota.addEventListener('click', () => tela.dialogo.showModal());
  tela.dialogo.addEventListener('click', (evento) => {
    if (evento.target === tela.dialogo) tela.dialogo.close(); // clicar fora da janela fecha
  });
}
