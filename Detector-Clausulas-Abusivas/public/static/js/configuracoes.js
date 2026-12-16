/* Página "Configurações" (templates/configuracoes.html):
     - os lápis de "Seus dados": cada lápis abre um campo para escrever o nome, o nome do meio, o sobrenome ou o
       celular. O que a pessoa escreve fica guardado só neste navegador (localStorage), separado por conta, e nunca
       vai para o servidor. Enter, o "certo" ou sair do campo guardam; Esc desiste. O celular ganha a máscara
       (11) 91234-5678 enquanto a pessoa digita;
     - o "Trocar a senha" abre e fecha o formulário da senha. O olho, a conferência antes de mandar e o círculo
       girando vêm do comum/formularios.js, os mesmos do login.
   O que a pessoa escreve entra na página com textContent (nunca vira HTML). */
import { iniciarAcessibilidade } from './comum/acessibilidade.js';
import { iniciarCartoes3D } from './comum/cartoes-3d.js';
import { iniciarModoDeDesempenho } from './comum/desempenho.js';
import { iniciarFormularios } from './comum/formularios.js';
import { iniciarMenu } from './comum/menu.js';

/* ---------- os dados guardados no navegador ---------- */

/** A chave do localStorage com os dados de uma conta. Ex.: chaveDosDados('3f2a') → "detector-dados-3f2a" */
function chaveDosDados(conta) {
  const chave = `detector-dados-${conta}`;
  return chave;
}

/** Os dados guardados desta conta ({ nome, meio, sobrenome, celular }), ou {} se não houver nada (ou se o navegador
    bloquear o armazenamento). Ex.: lerDados('3f2a') → { nome: 'Ana' } */
function lerDados(conta) {
  let dados = {};
  try {
    const lido = JSON.parse(localStorage.getItem(chaveDosDados(conta)) || '{}');
    if (lido && typeof lido === 'object' && !Array.isArray(lido)) dados = lido;
  } catch {
    dados = {};
  }
  return dados;
}

/** Guarda um dado desta conta (vazio apaga) e diz se deu certo (em janela anônima ou com o armazenamento bloqueado,
    não dá). Ex.: guardarDado('3f2a', 'nome', 'Ana') → true */
function guardarDado(conta, campo, valor) {
  let guardou = true;
  try {
    const dados = lerDados(conta);
    if (valor) dados[campo] = valor;
    else delete dados[campo];
    if (Object.keys(dados).length) localStorage.setItem(chaveDosDados(conta), JSON.stringify(dados));
    else localStorage.removeItem(chaveDosDados(conta));
  } catch {
    guardou = false;
  }
  return guardou;
}

/* ---------- o celular ---------- */

/** O celular com a máscara do Brasil: o DDD entre parênteses e o traço antes dos 4 últimos números.
    Ex.: mascararCelular('11912345678') → "(11) 91234-5678"; mascararCelular('119') → "(11) 9" */
function mascararCelular(texto) {
  const numeros = texto.replace(/\D/g, '').slice(0, 11);
  const resto = numeros.slice(2);
  const corte = resto.length > 8 ? 5 : 4;
  let mascarado = numeros ? `(${numeros.slice(0, 2)}` : '';
  if (numeros.length > 2) mascarado += `) ${resto.slice(0, corte)}`;
  if (resto.length > corte) mascarado += `-${resto.slice(corte)}`;
  return mascarado;
}

/* ---------- os lápis ---------- */

/** Mostra o valor de um dado na linha. Vazio, a caixa ganha o data-vazio e o CSS escreve "---" no lugar.
    Ex.: mostrarValor(linha, 'Ana') */
function mostrarValor(linha, valor) {
  const caixa = linha.querySelector('.config-valor');
  caixa.textContent = valor;
  caixa.toggleAttribute('data-vazio', !valor);
}

/** A linha pisca em verde quando o dado fica guardado (data-guardado, conta-paginas.css); a marca sai quando a
    piscada acaba. Ex.: piscarGuardado(linha) */
function piscarGuardado(linha) {
  const tirarMarca = (evento) => {
    if (evento.animationName === 'config-guardado') {
      linha.removeAttribute('data-guardado');
      linha.removeEventListener('animationend', tirarMarca);
    }
  };
  linha.setAttribute('data-guardado', '');
  linha.addEventListener('animationend', tirarMarca);
}

/** Abre ou fecha o campo de uma linha. Aberto, o valor dá lugar ao campo (com o que já estava escrito) e o lápis
    vira o "certo", que guarda. Ex.: abrirCampo(linha, true) */
function abrirCampo(linha, aberto) {
  const campo = linha.querySelector('.config-entrada');
  const lapis = linha.querySelector('.config-lapis');
  const valor = linha.querySelector('.config-valor');
  linha.toggleAttribute('data-escrevendo', aberto);
  campo.hidden = !aberto;
  valor.hidden = aberto;
  lapis.setAttribute('aria-label', `${aberto ? 'Guardar' : 'Escrever'} ${lapis.dataset.nome}`);
  if (aberto) {
    campo.value = valor.textContent;
    campo.focus();
  }
}

/** O aviso depois de guardar, lido pelo leitor de tela (role="status").
    Ex.: avisoDeGuardado('o nome', 'Ana', true) → "Pronto: o nome ficou guardado neste navegador." */
function avisoDeGuardado(nome, valor, guardou) {
  let aviso = `Pronto: ${nome} ${valor ? 'ficou guardado neste navegador' : 'foi apagado'}.`;
  if (!guardou) aviso = 'Este navegador não deixou guardar (janela anônima?). O dado some ao sair da página.';
  return aviso;
}

/** Liga os lápis de "Seus dados": mostra o que já estava guardado, abre o campo, guarda (Enter, o "certo" ou sair
    do campo) ou desiste (Esc) e avisa o que aconteceu (sem mudança no texto, não avisa nada). O cursor volta para o
    lápis no fim. */
function ligarLapis(cartao) {
  const conta = cartao.dataset.conta;
  const status = document.getElementById('config-status');
  const guardados = lerDados(conta);
  cartao.querySelectorAll('.config-lapis').forEach((lapis) => {
    const linha = lapis.closest('.config-dado');
    const campo = linha.querySelector('.config-entrada');
    const nome = linha.dataset.campo;
    const terminar = (guardar) => {
      if (linha.hasAttribute('data-escrevendo')) {
        const valor = campo.value.trim().replace(/\s+/g, ' ');
        if (guardar && valor !== linha.querySelector('.config-valor').textContent) {
          const guardou = guardarDado(conta, nome, valor);
          mostrarValor(linha, valor);
          status.textContent = avisoDeGuardado(lapis.dataset.nome, valor, guardou);
          status.toggleAttribute('data-erro', !guardou);
          if (guardou) piscarGuardado(linha);
        }
        abrirCampo(linha, false);
      }
    };
    const guardado = guardados[nome];
    mostrarValor(linha, typeof guardado === 'string' ? guardado.slice(0, 40) : '');
    lapis.hidden = false;
    // com o campo aberto, o clique no "certo" não tira o cursor do campo (assim, quem guarda é o clique)
    lapis.addEventListener('pointerdown', (evento) => {
      if (linha.hasAttribute('data-escrevendo')) evento.preventDefault();
    });
    lapis.addEventListener('click', () => {
      if (linha.hasAttribute('data-escrevendo')) {
        terminar(true);
        lapis.focus();
      } else {
        abrirCampo(linha, true);
      }
    });
    campo.addEventListener('keydown', (evento) => {
      if (evento.key === 'Enter' || evento.key === 'Escape') {
        evento.preventDefault();
        terminar(evento.key === 'Enter');
        lapis.focus();
      }
    });
    campo.addEventListener('blur', (evento) => {
      if (evento.relatedTarget !== lapis) terminar(true);
    });
    if (nome === 'celular') {
      campo.addEventListener('input', () => {
        campo.value = mascararCelular(campo.value);
      });
    }
  });
}

/* ---------- a senha ---------- */

/** O "Trocar a senha" abre e fecha o formulário da senha (sem JavaScript, ele já aparece aberto). A página volta com
    ele aberto quando o servidor acusou um erro (data-aberto); ao abrir pelo botão, o cursor vai para a senha atual. */
function ligarTrocaDeSenha() {
  const botao = document.querySelector('.config-abrir');
  const formulario = document.getElementById('config-senha-form');
  const abrir = (aberto, focar) => {
    formulario.hidden = !aberto;
    botao.setAttribute('aria-expanded', String(aberto));
    if (aberto && focar) formulario.elements.atual.focus();
  };
  if (botao && formulario) {
    botao.hidden = false;
    abrir(formulario.hasAttribute('data-aberto'), false);
    botao.addEventListener('click', () => abrir(formulario.hidden, true));
  }
}

/* ---------- início ---------- */

/** Liga a página Configurações: os lápis dos dados, o "Trocar a senha" e os formulários; e o menu, o botão
    "Acessibilidade" e o brilho dos cartões, como nas outras páginas. */
function iniciarPaginaDeConfiguracoes() {
  const cartao = document.querySelector('.config-cartao[data-conta]');
  if (cartao) ligarLapis(cartao);
  ligarTrocaDeSenha();
  iniciarFormularios();
  iniciarMenu(); // menu preso no alto: pílula dos links, vidro ao rolar, botão "Menu" do celular e o mini menu da conta
  iniciarAcessibilidade(); // botão "Acessibilidade" do menu
  iniciarModoDeDesempenho(); // aparelhos modestos: brilhos dos títulos mais leves (CSS)
  iniciarCartoes3D(); // a borda dos cartões acende e o brilho segue o mouse
}

iniciarPaginaDeConfiguracoes();
