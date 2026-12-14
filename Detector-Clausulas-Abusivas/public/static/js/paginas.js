/* Páginas informativas (FAQ, Sobre nós, Contato e Políticas e termos): o menu do celular, o botão "Acessibilidade" e
   os cartões de vidro, que inclinam com o mouse e brilham, como na página inicial e na página de envio. */
import { iniciarAcessibilidade } from './comum/acessibilidade.js';
import { iniciarCartoes3D } from './comum/cartoes-3d.js';
import { iniciarModoDeDesempenho } from './comum/desempenho.js';
import { iniciarMenu } from './comum/menu.js';

iniciarMenu(); // botão "Menu" do celular (os links das páginas ficam dentro dele)
iniciarAcessibilidade(); // botão "Acessibilidade" do menu
iniciarModoDeDesempenho(); // aparelhos modestos: brilhos dos títulos mais leves (CSS)
iniciarCartoes3D();
