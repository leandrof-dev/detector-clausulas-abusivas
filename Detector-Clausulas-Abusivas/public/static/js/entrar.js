/* Página de login (templates/entrar.html): Entrar, Criar conta, código por e-mail, Esqueci a senha e senha nova.
   Os formulários funcionam sem JavaScript (o servidor confere tudo e responde com a mensagem certa). Este script só
   deixa a página mais rápida e clara:
     - o botão do olho, para ver a senha digitada;
     - a conferência antes de mandar, com as mesmas mensagens do servidor (conta.py e login.py): o erro aparece na
       caixa de erro, que o leitor de tela anuncia, e o cursor vai para o campo com problema;
     - o círculo girando no botão enquanto o servidor responde (e nada de mandar duas vezes);
     - a contagem do "Mandar de novo" (o Supabase só manda outro e-mail depois de 60 segundos);
     - o e-mail digitado vai junto ao trocar entre Entrar e Criar conta e para as telas do "Esqueci a senha" e do
       código (guardado só nesta aba do navegador);
     - os links dos e-mails padrão do Supabase, em que o login vem depois do "#" do endereço.
   Mensagens que vêm do servidor nunca viram HTML: tudo entra com textContent. */
import { iniciarAcessibilidade } from './comum/acessibilidade.js';
import { iniciarCartoes3D } from './comum/cartoes-3d.js';
import { iniciarModoDeDesempenho } from './comum/desempenho.js';
import { iniciarMenu } from './comum/menu.js';

/* ---------- mensagens ---------- */

/** As mensagens da conferência, iguais às do servidor (login.py), para a pessoa ver o mesmo texto com ou sem
    JavaScript. Ex.: mensagensDeErro().senhaCurta → "A senha precisa ter pelo menos 8 caracteres." */
function mensagensDeErro() {
  const mensagens = {
    emailVazio: 'Digite o seu e-mail.',
    emailErrado: 'Este e-mail não parece certo. Confira se ficou como nome@exemplo.com.',
    senhaVazia: 'Digite a sua senha.',
    senhaCurta: 'A senha precisa ter pelo menos 8 caracteres.',
    senhaLonga: 'A senha pode ter no máximo 72 caracteres.',
    senhasDiferentes: 'As duas senhas estão diferentes. Digite a mesma senha nos dois campos.',
    codigoVazio: 'Digite o código que chegou no seu e-mail.',
    codigoErrado: 'O código tem só números (6 dígitos). Confira e digite de novo.',
  };
  return mensagens;
}

/* ---------- conferência dos campos ---------- */

/** O problema do e-mail, ou "" se ele estiver certo. Ex.: problemaDoEmail('ana') → "Este e-mail não parece certo…" */
function problemaDoEmail(email) {
  const mensagens = mensagensDeErro();
  const limpo = email.trim();
  let problema = '';
  if (!limpo) problema = mensagens.emailVazio;
  else if (limpo.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(limpo)) problema = mensagens.emailErrado;
  return problema;
}

/** O problema de uma senha nova, ou "" se ela servir: pelo menos 8 caracteres e no máximo 72 bytes (o limite do
    Supabase). Ex.: problemaDaSenhaNova('abc') → "A senha precisa ter pelo menos 8 caracteres." */
function problemaDaSenhaNova(senha) {
  const mensagens = mensagensDeErro();
  let problema = '';
  if ([...senha].length < 8) problema = mensagens.senhaCurta;
  else if (new TextEncoder().encode(senha).length > 72) problema = mensagens.senhaLonga;
  return problema;
}

/** O problema do código, ou "" se ele estiver certo: só números (de 6 a 10), sem contar espaços e traços.
    Ex.: problemaDoCodigo('123 456') → "" */
function problemaDoCodigo(codigo) {
  const mensagens = mensagensDeErro();
  const limpo = codigo.replace(/[\s-]/g, '');
  let problema = '';
  if (!limpo) problema = mensagens.codigoVazio;
  else if (!/^\d{6,10}$/.test(limpo)) problema = mensagens.codigoErrado;
  return problema;
}

/** Confere o formulário do jeito que o data-conferir pede ("entrar", "criar", "email", "codigo" ou "senha") e devolve
    o primeiro problema ({ mensagem, campo }) ou null. Ex.: no Entrar sem a senha → { mensagem: "Digite a sua
    senha.", campo: <input name="senha"> } */
function problemaDoFormulario(formulario) {
  const { email, senha, confirmacao, codigo } = formulario.elements;
  const tipo = formulario.dataset.conferir;
  const mensagens = mensagensDeErro();
  const conferencias = [];

  if (['entrar', 'criar', 'email'].includes(tipo)) conferencias.push([email, problemaDoEmail(email.value)]);
  if (tipo === 'entrar') conferencias.push([senha, senha.value ? '' : mensagens.senhaVazia]);
  if (['criar', 'senha'].includes(tipo)) conferencias.push([senha, problemaDaSenhaNova(senha.value)]);
  if (tipo === 'senha') {
    conferencias.push([confirmacao, confirmacao.value === senha.value ? '' : mensagens.senhasDiferentes]);
  }
  if (tipo === 'codigo') conferencias.push([codigo, problemaDoCodigo(codigo.value)]);

  const primeiro = conferencias.find(([, mensagem]) => mensagem);
  const problema = primeiro ? { campo: primeiro[0], mensagem: primeiro[1] } : null;
  return problema;
}

/* ---------- a caixa de erro e os campos marcados ---------- */

/** Liga ou desliga a marca de erro de um campo: aria-invalid (borda vermelha) e a caixa de erro na descrição dele
    (aria-describedby), sem perder a dica que ele já tinha (ex.: "Pelo menos 8 caracteres.").
    Ex.: marcarCampo(campoDaSenha, true) */
function marcarCampo(campo, comErro) {
  const ids = (campo.getAttribute('aria-describedby') || '').split(/\s+/);
  const descricao = ids.filter((id) => id && id !== 'conta-erro').concat(comErro ? ['conta-erro'] : []);
  if (comErro) campo.setAttribute('aria-invalid', 'true');
  else campo.removeAttribute('aria-invalid');
  if (descricao.length) campo.setAttribute('aria-describedby', descricao.join(' '));
  else campo.removeAttribute('aria-describedby');
}

/** Mostra o erro na caixa de erro (o leitor de tela anuncia, porque ela é role="alert"), marca o campo e põe o
    cursor nele. Se a caixa já estava aparecendo, ela treme de novo (data-tremer troca a animação, conta.css).
    Ex.: mostrarErro(formulario, { mensagem: 'Digite a sua senha.', campo: campoDaSenha }) */
function mostrarErro(formulario, problema) {
  const caixa = document.getElementById('conta-erro');
  formulario.querySelectorAll('[aria-invalid]').forEach((campo) => marcarCampo(campo, false));
  if (caixa.hidden) caixa.hidden = false;
  else caixa.toggleAttribute('data-tremer');
  caixa.textContent = problema.mensagem;
  marcarCampo(problema.campo, true);
  problema.campo.focus();
}

/* ---------- formulários ---------- */

/** Liga cada formulário com data-conferir: confere antes de mandar e, se estiver tudo certo, deixa o botão clicado
    com o círculo girando (aria-busy) até a próxima página chegar. Os botões não são desligados: o que tem nome e
    valor (ex.: acao=codigo, no Esqueci a senha) precisa ir junto. Um segundo clique não manda de novo. */
function ligarFormularios() {
  document.querySelectorAll('form[data-conferir]').forEach((formulario) => {
    formulario.addEventListener('submit', (evento) => {
      const problema = problemaDoFormulario(formulario);
      if (formulario.dataset.enviando || problema) evento.preventDefault();
      if (problema) mostrarErro(formulario, problema);
      if (!formulario.dataset.enviando && !problema) {
        const botao = evento.submitter || formulario.querySelector('[type="submit"]');
        formulario.dataset.enviando = 'sim';
        if (botao) botao.setAttribute('aria-busy', 'true');
        esconderSenhas(formulario); // o gerenciador de senhas só guarda o que foi mandado num campo de senha
      }
    });
    // ao corrigir um campo marcado, a borda vermelha sai (a mensagem continua na caixa até a próxima tentativa)
    formulario.addEventListener('input', (evento) => {
      if (evento.target.hasAttribute('aria-invalid')) marcarCampo(evento.target, false);
    });
  });
}

/** Voltou para esta página pelo botão "Voltar" do navegador (a página veio da memória, como estava): o círculo
    girando e a trava de envio saem, para a pessoa poder tentar de novo. */
function destravarFormularios(evento) {
  if (evento.persisted) {
    document.querySelectorAll('[aria-busy="true"]').forEach((botao) => botao.removeAttribute('aria-busy'));
    document.querySelectorAll('form[data-enviando]').forEach((formulario) => delete formulario.dataset.enviando);
  }
}

/* ---------- o olho da senha ---------- */

/** Esconde de novo as senhas mostradas pelo olho. Ex.: esconderSenhas(formulario) */
function esconderSenhas(raiz) {
  raiz.querySelectorAll('.conta-mostrar').forEach((botao) => {
    document.getElementById(botao.getAttribute('aria-controls')).type = 'password';
    botao.setAttribute('aria-pressed', 'false');
  });
}

/** O botão do olho (fica escondido sem JavaScript): cada clique mostra ou esconde a senha digitada. O leitor de tela
    ouve "Mostrar a senha, botão de alternância, pressionado" ou "não pressionado". */
function ligarOlhos() {
  document.querySelectorAll('.conta-mostrar').forEach((botao) => {
    const campo = document.getElementById(botao.getAttribute('aria-controls'));
    botao.hidden = false;
    botao.addEventListener('click', () => {
      const mostrar = campo.type === 'password';
      campo.type = mostrar ? 'text' : 'password';
      botao.setAttribute('aria-pressed', String(mostrar));
    });
  });
}

/* ---------- "Mandar de novo" ---------- */

/** O "Mandar de novo" espera o tempo que falta (data-espera, em segundos, vindo do servidor): enquanto isso, fica
    apagado (aria-disabled, mas continua no Tab) e diz quanto falta. Ex.: data-espera="42" → "Mandar de novo em
    42 s", "41 s"... até voltar a "Mandar de novo" */
function contarEspera(botao) {
  const texto = botao.textContent.trim();
  const estado = { restante: Math.max(0, Math.round(Number(botao.dataset.espera) || 0)) };
  const atualizar = () => {
    const esperando = estado.restante > 0;
    botao.textContent = esperando ? `${texto} em ${estado.restante} s` : texto;
    if (esperando) botao.setAttribute('aria-disabled', 'true');
    else botao.removeAttribute('aria-disabled');
  };
  const relogio = setInterval(() => {
    estado.restante -= 1;
    atualizar();
    if (estado.restante <= 0) clearInterval(relogio);
  }, 1000);

  botao.form.addEventListener('submit', (evento) => {
    if (estado.restante > 0) evento.preventDefault();
  });
  if (estado.restante <= 0) clearInterval(relogio);
  atualizar();
}

/* ---------- o e-mail digitado vai junto para a próxima tela ---------- */

/** Lê, guarda ou apaga um valor só desta aba (sessionStorage). Em janela anônima ou com o armazenamento bloqueado,
    não faz nada. Ex.: lembrarNaAba('conta-email', 'ana@exemplo.com'); lembrarNaAba('conta-email') → o e-mail */
function lembrarNaAba(chave, valor) {
  let lido = '';
  try {
    if (valor === undefined) {
      lido = sessionStorage.getItem(chave) || '';
      sessionStorage.removeItem(chave);
    } else if (valor) {
      sessionStorage.setItem(chave, valor);
    }
  } catch {
    lido = '';
  }
  return lido;
}

/** As abas Entrar | Criar conta, o "Esqueci a senha" e o "Receber um código por e-mail" levam o e-mail já digitado
    para a próxima tela, que chega com o campo preenchido. O e-mail fica guardado só nesta aba, uma vez, e não vai no
    endereço da página. */
function levarEmail() {
  const campo = document.getElementById('conta-email');
  document.querySelectorAll('a[data-levar-email]').forEach((link) => {
    link.addEventListener('click', () => lembrarNaAba('conta-email', campo ? campo.value.trim() : ''));
  });
  const levado = lembrarNaAba('conta-email');
  if (campo && !campo.value && levado) campo.value = levado;
}

/* ---------- links dos e-mails padrão do Supabase ---------- */

/** Nos e-mails padrão do Supabase, o login vem depois do "#" do endereço (o servidor não vê essa parte). Se vier o
    token de renovação, ele vai para o formulário escondido (o servidor confere no Supabase), o botão "Continuar"
    aparece e o endereço é limpo (o token sai da barra e do histórico do navegador). */
function entrarPeloEndereco() {
  const formulario = document.getElementById('conta-pelo-endereco');
  const dados = new URLSearchParams(location.hash.slice(1));
  const renovacao = dados.get('refresh_token');
  if (formulario && renovacao) {
    formulario.elements.renovacao.value = renovacao;
    formulario.elements.type.value = dados.get('type') || 'magiclink';
    formulario.hidden = false;
    document.getElementById('conta-link-incompleto').hidden = true;
    history.replaceState(null, '', location.pathname + location.search);
  }
}

/* ---------- início ---------- */

/** Liga a página de login: os formulários, o olho da senha, a contagem do "Mandar de novo", o e-mail que vai junto e
    os links do Supabase; e o menu, o botão "Acessibilidade" e o brilho do cartão, como nas outras páginas. */
function iniciarPaginaDeLogin() {
  ligarOlhos();
  ligarFormularios();
  document.querySelectorAll('[data-espera]').forEach(contarEspera);
  levarEmail();
  entrarPeloEndereco();
  addEventListener('pageshow', destravarFormularios);
  iniciarMenu(); // menu preso no alto: pílula dos links, vidro ao rolar, botão "Menu" do celular e login
  iniciarAcessibilidade(); // botão "Acessibilidade" do menu
  iniciarModoDeDesempenho(); // aparelhos modestos: brilhos dos títulos mais leves (CSS)
  iniciarCartoes3D(); // a borda do cartão acende e o brilho segue o mouse
}

iniciarPaginaDeLogin();
