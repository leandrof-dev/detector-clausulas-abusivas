/* Página inicial: liga cada parte na ordem certa.
   As cenas 3D das seções (e o vídeo do carro do antes × depois) só são montadas quando a pessoa chega perto delas
   (ou quando o navegador fica ocioso): a página abre mais rápido e o computador não desenha o que ninguém está vendo. */
import { iniciarAcessibilidade } from '../comum/acessibilidade.js';
import { iniciarCartoes3D } from '../comum/cartoes-3d.js';
import { iniciarModoDeDesempenho } from '../comum/desempenho.js';
import { iniciarMenu } from '../comum/menu.js';
import { quandoChegarPerto } from '../comum/utilidades.js';
import { iniciarEfeitos } from './efeitos.js';
import { iniciarSecoes } from './secoes.js';
import { iniciarTopo } from './topo.js';

/** Monta uma cena 3D uma única vez, carregando o arquivo dela só nessa hora (`opcoes` vai para a função que monta).
    Ex.: criarMontadorDeCena('./iceberg.js', 'iniciarIceberg')() → baixa o iceberg.js e chama iniciarIceberg() */
function criarMontadorDeCena(arquivo, funcao, opcoes) {
  const cena = { montada: false };
  const montar = () => {
    if (!cena.montada) {
      cena.montada = true;
      import(arquivo).then((modulo) => modulo[funcao](opcoes));
    }
  };
  return montar;
}

/** Chama `acao` quando o navegador tiver um tempo livre (no máximo depois de `limite` milissegundos). */
function quandoOcioso(acao, limite) {
  if ('requestIdleCallback' in window) {
    requestIdleCallback(acao, { timeout: limite });
  } else {
    setTimeout(acao, limite);
  }
}

/** Liga a página inicial: primeiro o menu, o botão "Acessibilidade" e o modo de desempenho, depois os efeitos, os
    cartões e as seções; as cenas 3D e o vídeo do carro esperam a pessoa chegar perto. */
function iniciarPaginaInicial() {
  const montarIceberg = criarMontadorDeCena('./iceberg.js', 'iniciarIceberg');
  const montarMontanha = criarMontadorDeCena('./montanha.js', 'iniciarMontanha');
  const montarCarro = criarMontadorDeCena('./carro-comparacao.js', 'iniciarCarroComparacao');
  const montarCalculadora = criarMontadorDeCena('./calculadora-3d.js', 'iniciarCalculadora3D');
  const quadroDoPdf = document.getElementById('pdf-3d-inicio');
  // o PDF 3D da chamada final: brilha com o mouse em cima do botão "Enviar meu PDF"; clicar nele leva à página de envio
  const montarPdf = criarMontadorDeCena('../comum/pdf-3d.js', 'iniciarPdf3D', {
    quadro: quadroDoPdf,
    pose: { x: -0.1, y: -0.24, z: 0.05 },
    gatilhos: [document.getElementById('botao-enviar-pdf')],
    aoClicar: () => location.assign('/enviar_pdf'),
  });

  iniciarMenu(); // menu preso no alto: pílula dos links, vidro ao rolar, botão "Menu" do celular e login
  iniciarAcessibilidade(); // botão "Acessibilidade" do menu (as escolhas já valem desde o <head>)
  iniciarModoDeDesempenho(); // decide se a página usa os efeitos leves (aparelhos modestos)
  iniciarEfeitos();
  iniciarCartoes3D();
  iniciarSecoes();
  iniciarTopo();
  // o iceberg é a primeira seção depois do topo: é montado logo que sobrar um tempo (o modelo é pequeno)
  addEventListener('load', () => quandoOcioso(montarIceberg, 2500));
  quandoChegarPerto(document.getElementById('iceberg'), '150%', montarIceberg);
  quandoChegarPerto(document.getElementById('cartao-montanha'), '150%', montarMontanha);
  quandoChegarPerto(document.getElementById('palco-carro'), '200%', montarCarro);
  quandoChegarPerto(document.getElementById('calculadora-3d'), '150%', montarCalculadora);
  quandoChegarPerto(quadroDoPdf, '150%', montarPdf);
}

iniciarPaginaInicial();
