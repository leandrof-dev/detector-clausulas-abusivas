/* Página "Envie seu PDF": escolhe o arquivo, manda para o servidor (POST /ler-pdf) e mostra o resultado em 3 faixas
   (preenchidas pelo comum/resultado.js, o mesmo das análises guardadas na conta).
   Com a conta aberta, antes de mandar o arquivo, confere se este PDF já está no histórico: se estiver, abre a janela
   "Este PDF já foi analisado" e só manda depois que a pessoa marca a caixinha e confirma. Depois da análise, avisa
   que ela ficou guardada no Histórico PDF.
   Todo texto que vem do servidor entra na página com textContent (nunca innerHTML): o contrato não consegue
   injetar HTML na página. A calculadora fica em calculadora.js; a pasta 3D da faixa "Tabela Price", logo abaixo
   dela, em documento-3d.js (baixada, com o Three.js, só quando a pessoa chega perto). O PDF 3D ao lado da janela de
   envio fica em comum/pdf-3d.js (o mesmo da página inicial): brilha com a área de envio e com o arquivo escolhido. */
import { iniciarCalculadora } from './calculadora.js';
import { iniciarAcessibilidade } from './comum/acessibilidade.js';
import { iniciarCartoes3D } from './comum/cartoes-3d.js';
import { iniciarModoDeDesempenho } from './comum/desempenho.js';
import { iniciarMenu } from './comum/menu.js';
import { elementosDoResultado, ligarJanelaDaNota, preencherResultado } from './comum/resultado.js';
import { alturaDoMenu, criar, movimentoReduzido, quandoChegarPerto, telaComMouse } from './comum/utilidades.js';

/* ---------- textos e elementos da tela ---------- */

/** Mensagens da tela, todas juntas para ficar fácil de mudar. Em telas de toque (celular), a área de envio não fala
    em arrastar nem em clicar: "Toque para escolher o arquivo". */
function textosDaTela(limiteEmMb) {
  const comMouse = telaComMouse();
  const textos = {
    tituloVazio: 'Selecione o contrato em PDF',
    subtituloVazio: comMouse ? 'Arraste o arquivo até esta área ou ' : '',
    acaoVazia: comMouse ? 'clique para procurar' : 'Toque para escolher o arquivo',
    tituloArrastando: 'Solte o arquivo para anexar',
    acaoComArquivo: comMouse ? 'clique para trocar' : 'toque para trocar',
    semArquivo: 'Selecione um PDF primeiro.',
    naoEPdf: 'O arquivo precisa ser um PDF.',
    arquivoVazio: 'Este arquivo está vazio.',
    grandeDemais: `O PDF passa de ${limiteEmMb} MB.`,
    grandeDemaisNoServidor:
      'O PDF é grande demais para o servidor. Na versão publicada na internet, o limite é de 4 MB.',
    demorouDemais: 'A análise demorou mais do que o servidor permite. Tente de novo em instantes ou use um PDF menor.',
    conferindo: 'Conferindo se este PDF já está no seu histórico…',
    carregando: 'Lendo o contrato e comparando com a base. Isso pode levar até um minuto…',
    falhaDeRede: 'Não consegui falar com o servidor. Confira se o site está rodando e tente de novo.',
    respostaInesperada: 'O servidor respondeu algo inesperado. Tente de novo.',
  };
  return textos;
}

/** Os elementos da página que o código usa: a janela de envio, as 3 faixas do resultado (comum/resultado.js) e a
    janela "Este PDF já foi analisado" (só existe com a conta aberta). */
function elementosDaTela() {
  const porId = (id) => document.getElementById(id);
  const tela = {
    ...elementosDoResultado(),
    principal: porId('env-principal'),
    formulario: porId('env-formulario'),
    areaDeSoltar: porId('env-solta'),
    campoArquivo: porId('env-arquivo'),
    titulo: porId('env-solta-titulo'),
    subtitulo: porId('env-solta-sub'),
    dica: porId('env-solta-dica'),
    botao: porId('env-analisar'),
    carregando: porId('env-estado'),
    carregandoTexto: porId('env-estado-texto'),
    erro: porId('env-erro'),
    guardada: porId('env-guardada'), // "Análise guardada no seu histórico", na faixa da leitura
    guardadaLink: porId('env-guardada-link'),
    repetido: porId('env-repetido'), // a janela "Este PDF já foi analisado"
    repetidoNome: porId('env-repetido-nome'),
    repetidoQuando: porId('env-repetido-quando'),
    repetidoLink: porId('env-repetido-link'),
    repetidoFormulario: porId('env-repetido-formulario'),
    repetidoMarcar: porId('env-repetido-marcar'),
    repetidoDica: porId('env-repetido-dica'),
    repetidoConfirmar: porId('env-repetido-confirmar'),
    pdf3d: porId('env-pdf-3d'), // o PDF 3D ao lado da janela de envio (comum/pdf-3d.js)
    pastaDaTabelaPrice: porId('price-documento'), // a pasta 3D da última faixa (documento-3d.js)
  };
  return tela;
}

/* ---------- pequenas ajudas ---------- */

/** Tamanho do arquivo para mostrar na tela. Ex.: 1536 → "1,5 KB"; 3145728 → "3,0 MB" */
function formatarTamanho(bytes) {
  const texto =
    bytes < 1024 * 1024
      ? `${(bytes / 1024).toFixed(1).replace('.', ',')} KB`
      : `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
  return texto;
}

/** Um endereço deste site que veio do servidor (ex.: "/conta/analises/…"), ou `reserva` se ele não começar com uma
    barra só (o navegador leria "//outro.site" e "/\outro.site" como outro site).
    Ex.: enderecoDoSite('//outro.site', '/conta/historico') → '/conta/historico' */
function enderecoDoSite(endereco, reserva) {
  const certo = typeof endereco === 'string' && /^\/(?![/\\])/.test(endereco) ? endereco : reserva;
  return certo;
}

function mostrarErro(estado, mensagem) {
  estado.tela.erro.textContent = mensagem;
  estado.tela.erro.hidden = false;
}

function limparErro(estado) {
  estado.tela.erro.textContent = '';
  estado.tela.erro.hidden = true;
}

/** Rola a página (e não um quadro interno) até o topo de um elemento, logo abaixo do menu preso no alto. */
function rolarAte(elemento) {
  const topo = elemento.getBoundingClientRect().top + window.scrollY - alturaDoMenu() - 16;
  window.scrollTo({ top: Math.max(0, topo), behavior: movimentoReduzido() ? 'auto' : 'smooth' });
}

/* ---------- escolha do arquivo ---------- */

/** Devolve o texto do problema, ou "" se o arquivo serve. */
function problemaDoArquivo(estado, arquivo) {
  let problema = '';
  if (!arquivo) {
    problema = estado.textos.semArquivo;
  } else if (!arquivo.name.toLowerCase().endsWith('.pdf')) {
    problema = estado.textos.naoEPdf;
  } else if (arquivo.size === 0) {
    problema = estado.textos.arquivoVazio;
  } else if (arquivo.size > estado.limiteEmBytes) {
    problema = estado.textos.grandeDemais;
  }
  return problema;
}

/** Atualiza a área de envio: sem arquivo, "Selecione o contrato em PDF"; com um arquivo sendo arrastado por cima,
    "Solte o arquivo para anexar"; com o PDF escolhido, o nome dele no título e o tamanho no subtítulo.
    Ex.: com contrato.pdf (1,2 MB) → título "contrato.pdf" e subtítulo "1,2 MB · clique para trocar" */
function atualizarJanelaDeEnvio(estado) {
  const { tela, arquivo, textos } = estado;
  const temArquivo = arquivo !== null;
  let titulo = temArquivo ? arquivo.name : textos.tituloVazio;
  if (estado.arrastando) titulo = textos.tituloArrastando;
  tela.areaDeSoltar.classList.toggle('tem-arquivo', temArquivo);
  tela.areaDeSoltar.classList.toggle('arrastando', estado.arrastando);
  tela.titulo.textContent = titulo;
  // o subtítulo termina com a ação sublinhada ("clique para procurar" ou, com o arquivo, "clique para trocar")
  tela.subtitulo.replaceChildren(
    temArquivo ? `${formatarTamanho(arquivo.size)} · ` : textos.subtituloVazio,
    criar('u', null, temArquivo ? textos.acaoComArquivo : textos.acaoVazia),
  );
  tela.dica.hidden = temArquivo;
  tela.botao.disabled = !temArquivo || estado.enviando;
}

function esconderResultado(estado) {
  estado.tela.resultado.hidden = true;
  estado.tela.principal.classList.remove('tem-resultado');
}

/** Confere o arquivo escolhido (clique ou arrastar): com problema (não é PDF, vazio, grande demais), mostra o erro;
    certo, guarda o arquivo e o PDF 3D dá a brilhada dourada. Ex.: escolherArquivo(estado, contratoPdf) */
function escolherArquivo(estado, arquivo) {
  const problema = problemaDoArquivo(estado, arquivo);
  limparErro(estado);
  esconderResultado(estado);
  if (problema) {
    estado.arquivo = null;
    estado.tela.campoArquivo.value = '';
    mostrarErro(estado, problema);
  } else {
    estado.arquivo = arquivo;
    if (estado.pdf3d) estado.pdf3d.acender(); // o PDF 3D comemora o arquivo escolhido com o brilho dourado
  }
  atualizarJanelaDeEnvio(estado);
}

/* ---------- PDF repetido (só com a conta aberta) ---------- */

/** Impressão digital do arquivo (SHA-256, em 64 letras e números), calculada no navegador: o mesmo PDF sempre dá o
    mesmo código, igual ao que o servidor calcula (banco.py, calcular_hash). Ex.: await impressaoDigital(pdf) →
    "9f86d081884c7d65…" */
async function impressaoDigital(arquivo) {
  const resumo = await crypto.subtle.digest('SHA-256', await arquivo.arrayBuffer());
  const codigo = [...new Uint8Array(resumo)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return codigo;
}

/** Pergunta ao servidor se este PDF já está no histórico, antes de mandar o arquivo inteiro: vai só a impressão
    digital (GET /conta/pdf-repetido?hash=…). Devolve a análise anterior ({ nome, quando, endereco }) ou null.
    Sem conta, sem o crypto.subtle (página sem HTTPS) ou com qualquer falha, devolve null: o servidor confere de novo
    quando o PDF chega (resposta 409) e, se nem isso der certo, a análise segue normalmente. */
async function procurarPdfRepetido(estado) {
  let repetido = null;
  if (estado.conectado && window.crypto && crypto.subtle) {
    try {
      const codigo = await impressaoDigital(estado.arquivo);
      const resposta = await fetch(`/conta/pdf-repetido?hash=${codigo}`, { headers: { Accept: 'application/json' } });
      const corpo = resposta.ok ? await lerJson(resposta) : null;
      repetido = corpo && corpo.repetido ? corpo.repetido : null;
    } catch {
      repetido = null;
    }
  }
  return repetido;
}

/** "Analisar de novo" só vale com a caixinha marcada: sem ela, o botão fica apagado (aria-disabled, mas continua no
    Tab) e a dica "Marque a caixa acima para continuar." aparece embaixo da caixinha. */
function atualizarJanelaDeRepetido(tela) {
  const marcado = tela.repetidoMarcar.checked;
  tela.repetidoConfirmar.setAttribute('aria-disabled', String(!marcado));
  tela.repetidoDica.hidden = marcado;
}

/** Abre a janela "Este PDF já foi analisado" com o nome do arquivo, a data da análise anterior e o link para ela
    (abre em outra aba, para a pessoa não perder o arquivo escolhido). A caixinha começa desmarcada e recebe o foco.
    Ex.: abrirJanelaDeRepetido(estado, { nome: 'contrato.pdf', quando: '15 de dezembro de 2026, 14:32', ... }) */
function abrirJanelaDeRepetido(estado, repetido) {
  const { tela } = estado;
  tela.repetidoNome.textContent = repetido.nome || estado.arquivo.name;
  tela.repetidoQuando.textContent = repetido.quando || 'outro dia';
  tela.repetidoLink.href = enderecoDoSite(repetido.endereco, '/conta/historico');
  tela.repetidoMarcar.checked = false;
  tela.repetido.returnValue = '';
  atualizarJanelaDeRepetido(tela);
  tela.repetido.showModal();
}

/** A caixinha treme de leve quando a pessoa tenta confirmar sem marcar (data-tremer, tirado no fim da animação) e o
    foco vai para ela. */
function pedirAMarcacao(tela) {
  tela.repetidoMarcar.closest('.env-repetido-caixa').setAttribute('data-tremer', '');
  tela.repetidoMarcar.focus();
}

/** Liga a janela "Este PDF já foi analisado": a caixinha, o "Analisar de novo" (manda o PDF com a confirmação), o
    "Cancelar", o "×" e o clique fora da janela (fecham sem mandar). */
function ligarJanelaDeRepetido(estado) {
  const { tela } = estado;
  const caixa = tela.repetidoMarcar.closest('.env-repetido-caixa');
  caixa.addEventListener('animationend', () => caixa.removeAttribute('data-tremer'));
  tela.repetidoMarcar.addEventListener('change', () => atualizarJanelaDeRepetido(tela));
  tela.repetidoFormulario.addEventListener('submit', (evento) => {
    if (!tela.repetidoMarcar.checked) {
      evento.preventDefault();
      pedirAMarcacao(tela);
    }
  });
  tela.repetido.querySelectorAll('[data-fechar]').forEach((botao) => {
    botao.addEventListener('click', () => tela.repetido.close('cancelar'));
  });
  tela.repetido.addEventListener('click', (evento) => {
    if (evento.target === tela.repetido) tela.repetido.close('cancelar'); // clicar fora da janela fecha
  });
  // fechou: com a confirmação, manda o PDF; sem ela, o foco volta para o "Analisar contrato" (o botão ficou
  // desligado enquanto a página conferia o arquivo e perdeu o foco)
  tela.repetido.addEventListener('close', () => {
    if (tela.repetido.returnValue === 'confirmar' && tela.repetidoMarcar.checked) {
      analisarContrato(estado, true);
    } else {
      tela.botao.focus();
    }
  });
}

/* ---------- envio ---------- */

/** Liga ou desliga o "carregando" embaixo da janela de envio, com o texto do momento.
    Ex.: mostrarCarregando(estado, true, estado.textos.carregando) */
function mostrarCarregando(estado, ligado, texto = '') {
  estado.enviando = ligado;
  estado.tela.carregando.hidden = !ligado;
  estado.tela.carregandoTexto.textContent = ligado ? texto : '';
  estado.tela.formulario.setAttribute('aria-busy', String(ligado));
  atualizarJanelaDeEnvio(estado);
}

/** Lê a resposta como JSON; se não for JSON (ex.: página de erro do servidor), devolve null. */
async function lerJson(resposta) {
  let corpo = null;
  try {
    corpo = await resposta.json();
  } catch {
    corpo = null;
  }
  return corpo;
}

/** Explica o problema de uma resposta que não deu certo. */
function mensagemDeErro(estado, resposta, corpo) {
  let mensagem = estado.textos.respostaInesperada;
  if (corpo && corpo.erro) {
    mensagem = corpo.erro;
  } else if (resposta.status === 413) {
    mensagem = estado.textos.grandeDemaisNoServidor; // a Vercel recusa pedidos maiores que 4,5 MB
  } else if (resposta.status === 504) {
    mensagem = estado.textos.demorouDemais; // a Vercel corta funções que demoram demais
  }
  return mensagem;
}

/** Manda o PDF para a análise e mostra o resultado. Com a conta aberta, antes confere se o PDF já está no histórico
    (abre a janela de PDF repetido em vez de mandar); confirmouRepeticao = true quando a pessoa marcou a caixinha e
    confirmou (o servidor também recebe a confirmação). Ex.: analisarContrato(estado) */
async function analisarContrato(estado, confirmouRepeticao = false) {
  const problema = problemaDoArquivo(estado, estado.arquivo);
  if (!estado.enviando) {
    limparErro(estado);
    if (problema) {
      mostrarErro(estado, problema);
    } else {
      try {
        mostrarCarregando(estado, true, estado.conectado ? estado.textos.conferindo : estado.textos.carregando);
        const repetido = confirmouRepeticao ? null : await procurarPdfRepetido(estado);
        if (repetido) {
          abrirJanelaDeRepetido(estado, repetido);
        } else {
          const dados = new FormData();
          dados.append('pdf', estado.arquivo);
          if (confirmouRepeticao) dados.append('confirmou_repeticao', 'sim');
          mostrarCarregando(estado, true, estado.textos.carregando);
          const resposta = await fetch('/ler-pdf', { method: 'POST', body: dados });
          const corpo = await lerJson(resposta);
          if (resposta.status === 409 && corpo && corpo.repetido) {
            abrirJanelaDeRepetido(estado, corpo.repetido); // o servidor achou o PDF no histórico
          } else if (!resposta.ok) {
            mostrarErro(estado, mensagemDeErro(estado, resposta, corpo));
          } else if (!corpo || !corpo.leitura) {
            mostrarErro(estado, estado.textos.respostaInesperada);
          } else {
            mostrarResultado(estado, corpo);
          }
        }
      } catch {
        mostrarErro(estado, estado.textos.falhaDeRede);
      } finally {
        mostrarCarregando(estado, false);
      }
    }
  }
}

/* ---------- resultado ---------- */

/** Mostra as 3 faixas do resultado (e, com a conta aberta, o aviso de que a análise ficou guardada) e rola até elas. */
function mostrarResultado(estado, analise) {
  const { tela } = estado;
  const guardada = analise.historico && analise.historico.endereco;
  preencherResultado(tela, analise);
  tela.guardada.hidden = !guardada;
  if (guardada) tela.guardadaLink.href = enderecoDoSite(analise.historico.endereco, '/conta/historico');
  tela.principal.classList.add('tem-resultado');
  tela.resultado.focus({ preventScroll: true });
  rolarAte(tela.resultado);
}

/* ---------- início ---------- */

/** Liga a página: escolha do arquivo (clique ou arrastar), envio, as janelas "Como é calculada?" e "Este PDF já foi
    analisado", a calculadora, os cartões 3D, o PDF 3D ao lado da janela de envio e a pasta 3D da tabela Price. */
function iniciarPaginaDeEnvio() {
  const tela = elementosDaTela();
  const limiteEmMb = Number(tela.formulario.dataset.limiteMb || 50); // vem do servidor (app.py)
  const estado = {
    tela,
    textos: textosDaTela(limiteEmMb),
    limiteEmBytes: limiteEmMb * 1024 * 1024,
    conectado: tela.formulario.hasAttribute('data-conectado') && tela.repetido !== null, // conta aberta (servidor)
    arquivo: null,
    enviando: false,
    arrastando: false, // um arquivo está sendo arrastado por cima da área de envio
    pdf3d: null, // o controle do brilho do PDF 3D (chega com o comum/pdf-3d.js)
  };
  const marcarArrasto = (arrastando) => {
    estado.arrastando = arrastando;
    atualizarJanelaDeEnvio(estado);
  };

  tela.campoArquivo.addEventListener('change', () => escolherArquivo(estado, tela.campoArquivo.files[0] || null));
  tela.formulario.addEventListener('submit', (evento) => {
    evento.preventDefault();
    analisarContrato(estado);
  });
  ligarJanelaDaNota(tela);
  if (estado.conectado) ligarJanelaDeRepetido(estado);
  // arrastar e soltar: o navegador não pode abrir o PDF por conta própria se ele cair fora da área
  window.addEventListener('dragover', (evento) => evento.preventDefault());
  window.addEventListener('drop', (evento) => evento.preventDefault());
  // com o arquivo por cima, a área acende e o título vira "Solte o arquivo para anexar"; passar de um texto para outro
  // dentro da área não conta como sair dela
  tela.areaDeSoltar.addEventListener('dragenter', () => marcarArrasto(true));
  tela.areaDeSoltar.addEventListener('dragleave', (evento) => {
    if (!tela.areaDeSoltar.contains(evento.relatedTarget)) marcarArrasto(false);
  });
  tela.areaDeSoltar.addEventListener('drop', (evento) => {
    const arquivo = evento.dataTransfer.files[0];
    marcarArrasto(false);
    if (arquivo) escolherArquivo(estado, arquivo);
  });
  atualizarJanelaDeEnvio(estado);
  iniciarCalculadora(); // a calculadora do financiamento, para quem ainda não quer enviar o PDF
  iniciarMenu(); // menu preso no alto: pílula dos links, vidro ao rolar, botão "Menu" do celular e login
  iniciarAcessibilidade(); // botão "Acessibilidade" do menu
  iniciarModoDeDesempenho(); // aparelhos modestos: brilhos dos títulos mais leves (CSS)
  iniciarCartoes3D(); // os cartões da direita inclinam com o mouse e brilham, como na página inicial
  // o PDF 3D ao lado da janela de envio (e o Three.js): brilha quando o mouse passa pela área de envio e quando o
  // arquivo é escolhido; clicar nele abre a escolha do arquivo. Sem 3D (WebGL), a janela fica sozinha
  quandoChegarPerto(tela.pdf3d, '100%', () =>
    import('./comum/pdf-3d.js')
      .then((modulo) => {
        estado.pdf3d = modulo.iniciarPdf3D({
          quadro: tela.pdf3d,
          pose: { x: -0.08, y: -0.36, z: 0.04 },
          gatilhos: [tela.areaDeSoltar],
          aoClicar: () => tela.campoArquivo.click(),
        });
      })
      .catch((erro) => {
        console.error(erro);
        tela.pdf3d.classList.add('sem-3d');
      }),
  );
  // a pasta 3D da tabela Price só é baixada quando a pessoa chega perto da última faixa; se o aparelho não tiver 3D
  // (WebGL) ou o arquivo não vier, a faixa fica só com o texto
  quandoChegarPerto(tela.pastaDaTabelaPrice, '100%', () =>
    import('./documento-3d.js')
      .then((modulo) => modulo.iniciarDocumento3D())
      .catch((erro) => {
        console.error(erro);
        tela.pastaDaTabelaPrice.classList.add('sem-3d');
      }),
  );
}

iniciarPaginaDeEnvio();
