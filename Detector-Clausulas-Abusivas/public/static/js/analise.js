/* Uma análise guardada na conta (templates/analise.html): preenche as 3 faixas do resultado (comum/resultado.js, o
   mesmo da página de envio) com o resultado guardado, que vem no fim da página como JSON
   (<script type="application/json" id="analise-dados">). Se a análise não existir (404) ou o banco não responder
   (503), a página não tem o JSON e fica só com o aviso. */
import { iniciarAcessibilidade } from './comum/acessibilidade.js';
import { iniciarCartoes3D } from './comum/cartoes-3d.js';
import { iniciarModoDeDesempenho } from './comum/desempenho.js';
import { iniciarMenu } from './comum/menu.js';
import { elementosDoResultado, ligarJanelaDaNota, preencherResultado } from './comum/resultado.js';

/** O resultado guardado, lido do JSON da página, ou null (sem o JSON ou com ele estragado).
    Ex.: resultadoGuardado() → { leitura: {...}, confiabilidade: {...}, paginas: 12, ... } */
function resultadoGuardado() {
  const dados = document.getElementById('analise-dados');
  let resultado = null;
  try {
    resultado = dados ? JSON.parse(dados.textContent) : null;
  } catch {
    resultado = null;
  }
  return resultado;
}

/** Liga a página: as 3 faixas e a janela "Como é calculada?", o menu, o botão "Acessibilidade" e os cartões. */
function iniciarPaginaDaAnalise() {
  const resultado = resultadoGuardado();
  if (resultado && resultado.leitura) {
    const tela = elementosDoResultado();
    preencherResultado(tela, resultado);
    ligarJanelaDaNota(tela);
  }
  iniciarMenu(); // menu preso no alto: pílula dos links, vidro ao rolar, botão "Menu" do celular e login
  iniciarAcessibilidade(); // botão "Acessibilidade" do menu
  iniciarModoDeDesempenho(); // aparelhos modestos: brilhos dos títulos mais leves (CSS)
  iniciarCartoes3D(); // os cartões do resultado inclinam com o mouse e brilham, como na página de envio
}

iniciarPaginaDaAnalise();
