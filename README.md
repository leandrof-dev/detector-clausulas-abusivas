# Detector de Cláusulas Abusivas em Contrato

Site que lê o PDF de um **contrato de financiamento de veículo** e explica o documento em linguagem simples:
o que o contrato diz, quais pontos vale conferir (cada um com o trecho do contrato e a norma que o sustenta) e
uma **nota de confiabilidade**, calculada comparando o contrato com outros já analisados.

- **Site publicado:** <https://detector-clausulas-abusivas.vercel.app/>
- **Projeto Integrador** – Fatec Taquaritinga (2026)
- **Autores:** Leandro Felipe Reis e Daniel Cabau · **Orientadora:** Daniela Gibertoni

> É uma leitura assistida, com caráter informativo. Não é parecer jurídico e não substitui um advogado.

---

## Sumário

1.  [Como o site funciona](#1-como-o-site-funciona)
2.  [Pastas do repositório](#2-pastas-do-repositório)
3.  [O servidor (Python)](#3-o-servidor-python)
4.  [As páginas (HTML, CSS e JavaScript)](#4-as-páginas-html-css-e-javascript)
5.  [Banco de dados (Supabase)](#5-banco-de-dados-supabase)
6.  [Inteligência artificial](#6-inteligência-artificial)
7.  [Nota de confiabilidade](#7-nota-de-confiabilidade)
8.  [Privacidade e segurança](#8-privacidade-e-segurança)
9.  [Como rodar no computador](#9-como-rodar-no-computador)
10. [Variáveis de ambiente (.env)](#10-variáveis-de-ambiente-env)
11. [Publicação na Vercel](#11-publicação-na-vercel)
12. [Desempenho](#12-desempenho)
13. [Padrões de organização do código](#13-padrões-de-organização-do-código)
14. [Limitações e próximos passos](#14-limitações-e-próximos-passos)

---

## 1. Como o site funciona

```text
Navegador                         Servidor (Flask)                                Serviços externos
─────────                         ────────────────                                ─────────────────
página "Envie seu PDF"
  └─ POST /ler-pdf  ───────────▶  app.py → receber_pdf()
                                    ├─ com login: analise_anterior()   já analisou este PDF? → aviso (409)
                                    ├─ main_detector.detectar()
                                    │    1. validar_arquivo()   é PDF? tem conteúdo?
                                    │    2. ler_texto()         PyMuPDF extrai o texto
                                    │       └─ anonimizar_texto()  CPF, CNPJ, e-mail e telefone → [CPF]...
                                    │    3. ler_com_ia()        3 tarefas AO MESMO TEMPO ──────▶  API da OpenAI
                                    │         • leitura em linguagem simples (essencial)
                                    │         • assunto de cada cláusula (plano B: palavras-chave)
                                    │         • embeddings (vetores) de cada cláusula
                                    │    4. comparar_com_a_base()   busca vetorial ────────────▶  Supabase (pgvector)
                                    │    5. guardar_no_banco()      texto + análise + cláusulas ▶ Supabase
                                    └─ com login: guardar_na_conta()   guarda no histórico ────▶  Supabase (historico)
  ◀── JSON com o resultado  ─────  jsonify(resultado)
enviar-pdf.js monta 3 faixas:
  leitura da IA · pontos a conferir · nota de confiabilidade
```

Se a leitura principal da IA falhar, o envio falha com uma mensagem clara. Se só a classificação ou os embeddings
falharem, o site continua e avisa (sem embeddings não há nota).

A mesma página tem a **calculadora do financiamento**, para quem ainda não quer enviar o PDF: a pessoa digita os
números do contrato e as contas são feitas no próprio navegador, sem passar pelo servidor (seção 4). Logo abaixo, a
faixa **"Tabela Price"** explica em poucas linhas a conta das parcelas.

**A conta é opcional.** Quem quiser entra pelo "Login" do menu (`/entrar`): com e-mail e senha, com um código ou um
link mandado por e-mail ou com o Google. Com a conta aberta, cada análise fica guardada no "Histórico PDF"
(`/conta/historico`), que abre pelo mini menu do bonequinho, no canto do menu.
Antes de enviar, a página calcula a impressão digital do arquivo (SHA-256, no próprio navegador) e pergunta ao
servidor se a pessoa já analisou aquele PDF (`/conta/pdf-repetido`); se já analisou, uma janela mostra a análise
anterior e só deixa enviar de novo depois de marcar uma caixinha. O servidor confere outra vez (`analise_anterior()`,
a resposta 409 do diagrama), caso a conferência da página não tenha rodado. Sem conta, tudo funciona como antes.

## 2. Pastas do repositório

```text
detector-clausulas-abusivas/
├── README.md                       este arquivo
├── .gitignore                      o que nunca vai para o Git (.env, __pycache__, venv...)
├── documentos/                     trabalho escrito do Projeto Integrador
│   ├── Projeto Integrador Fatec.docx
│   ├── Projeto Integrador Fatec.pdf
│   └── Apresentação Fatec Formatada ABNT.pdf   (apresentação do anteprojeto)
├── contratos-de-exemplo/           contratos PÚBLICOS usados para alimentar a base de comparação
│   ├── 01-sicoob ... 05-bradesco   (cinco contratos de financiamento de veículos)
│   ├── Revisao-de-Contrato Publico Volkswagen SA.pdf   (laudo pericial público)
│   └── resumo-do-laudo-volkswagen.md                   (resumo do laudo: o "caso real" do site)
└── Detector-Clausulas-Abusivas/    O SITE (é esta pasta que a Vercel publica)
    ├── app.py                      rotas do site e recebimento do PDF
    ├── main_detector.py            passo a passo da análise (o "maestro")
    ├── pdf_leitor.py               extrai o texto do PDF
    ├── ia.py                       instruções da IA, anonimização, leitura, assuntos e embeddings
    ├── comparacao.py               compara com a base e calcula a nota
    ├── banco.py                    tudo que fala com o banco do Supabase (também o histórico das contas)
    ├── login.py                    o login: fala com o Supabase Auth e guarda quem entrou num cookie assinado
    ├── conta.py                    páginas da conta, histórico das análises e o aviso de PDF repetido
    ├── requirements.txt            bibliotecas Python
    ├── .env.example                modelo do .env (só os NOMES das variáveis, sem chaves)
    ├── templates/                  páginas HTML (Jinja2)
    │   ├── index.html              página inicial
    │   ├── enviar_pdf.html         envio do PDF, resultado, calculadora do financiamento e tabela Price
    │   ├── resultado.html          o resultado de uma análise (na página de envio e no histórico)
    │   ├── base_info.html          molde das páginas informativas (também das páginas da conta)
    │   ├── entrar.html             Entrar, Criar conta, código por e-mail, Esqueci a senha e Senha nova
    │   ├── campos.html             peças dos formulários da conta (e-mail, senha com o olho, código, Google)
    │   ├── desenhos.html           desenhos 2D das telas do login e a porta do "Sair da conta?"
    │   ├── atalhos-da-conta.html   atalhos da conta (Histórico PDF, Meu pacote, Configurações e Sair)
    │   ├── historico.html          Histórico PDF: a explicação, os números e a lista das análises guardadas
    │   ├── configuracoes.html      Configurações: os dados da conta (com os lápis) e a troca de senha
    │   ├── pacote.html             Meu pacote: o aviso de que os pacotes ainda não estão disponíveis
    │   ├── analise.html            uma análise guardada no histórico
    │   ├── faq.html · sobre.html · contato.html · politicas.html (termos de uso, privacidade e cookies)
    │   ├── menu.html · rodape.html menu e rodapé de todas as páginas (a lista das páginas vem do app.py)
    │   ├── logo.html               a logo (DETECTOR com o O desenhado), usada no menu e no rodapé
    │   ├── icones.html             ícone da aba (só o medidor, fundo transparente) e do atalho no iPhone
    │   ├── acessibilidade-painel.html        botão "Acessibilidade" do menu e o painel dele
    │   └── acessibilidade-preferencias.html  aplica as escolhas salvas antes de a página aparecer
    └── public/static/              arquivos do navegador (na Vercel, entregues pela CDN)
        ├── css/
        │   ├── comum.css           base, menu, logo, faixas, cartões e rodapé (todas as páginas)
        │   ├── inicio.css          só a página inicial
        │   ├── enviar-pdf.css      só a página de envio (classes "env-")
        │   ├── calculadora.css     calculadora e faixa "Tabela Price", na página de envio ("calc-" e "price-")
        │   ├── conta.css           só as páginas da conta (classes "conta-")
        │   ├── conta-paginas.css   Histórico PDF, Meu pacote e Configurações (junto do conta.css)
        │   └── paginas.css         só FAQ, Sobre, Contato e Políticas (classes "info-")
        ├── js/
        │   ├── comum/              usado por mais de uma página
        │   │   ├── utilidades.js   contas pequenas, formatação de números, preferências da tela
        │   │   ├── financiamento.js  contas do financiamento (tabela Price) e a média do Banco Central
        │   │   ├── resultado.js    monta o resultado de uma análise (página de envio e histórico)
        │   │   ├── acessibilidade.js  painel de acessibilidade: tamanho do texto, alto contraste, pausar animações
        │   │   ├── menu.js         menu preso no alto: pílula de vidro dos links, vidro ao rolar, botão "Menu", login
        │   │   ├── menu-da-conta.js  mini menu do bonequinho e a janela "Sair da conta?"
        │   │   ├── formularios.js  formulários da conta: olho da senha, conferência antes de mandar, círculo girando
        │   │   ├── desempenho.js   modo leve, 30 quadros por segundo parado e resolução que se adapta
        │   │   ├── cartoes-3d.js   cartões de vidro que inclinam com o mouse (ou não: data-inclinacao="nenhuma")
        │   │   ├── modelo-3d.js    baixa e abre um modelo 3D (.glb) comprimido
        │   │   ├── pdf-3d.js       PDF 3D da página inicial, da página de envio e do Histórico PDF
        │   │   └── folha-do-historico.js  a folha da prancheta do Histórico PDF ("Seu histórico" colorido)
        │   ├── inicio/             página inicial
        │   │   ├── principal.js    liga tudo e monta as cenas 3D só quando a pessoa chega perto
        │   │   ├── efeitos.js      aparecer ao rolar, títulos palavra por palavra, parallax, barra de progresso
        │   │   ├── secoes.js       interações de cada faixa (iceberg, caso real, quiz, antes × depois...)
        │   │   ├── conteudo.js     textos e números que o JavaScript coloca na página
        │   │   ├── topo.js         topo da página (etapas, painel e animação do carro)
        │   │   ├── topo-cena.js    cena 3D do topo (piso espelhado, luzes, tom do ambiente, carro)
        │   │   ├── topo-giro.js    giro parado do carro em vídeo no computador (a cena 3D descansa)
        │   │   ├── topo-cores.js   cores das 3 etapas do topo
        │   │   ├── iceberg.js      iceberg 3D da faixa "O problema"
        │   │   ├── montanha.js     montanha 3D da faixa "Nota de confiabilidade"
        │   │   ├── carro-comparacao.js  carro girando em vídeo na faixa "Antes × depois"
        │   │   ├── carro-tela-cheia.js  o mesmo carro em 3D, em tela cheia (baixado só quando a pessoa pede)
        │   │   ├── carro-3d.js     cena 3D do carro do "Antes × depois" (pódio espelhado, luzes, sombra e câmera)
        │   │   └── calculadora-3d.js  calculadora 3D da faixa "Calculadora" (faz sozinha a conta de um exemplo)
        │   ├── enviar-pdf.js       página de envio: escolhe o arquivo, avisa do PDF repetido, envia e monta o resultado
        │   ├── calculadora.js      calculadora do financiamento (o enviar-pdf.js liga)
        │   ├── documento-3d.js     pasta 3D da faixa "Tabela Price" (o enviar-pdf.js baixa quando a pessoa chega perto)
        │   ├── paginas.js          FAQ, Sobre, Contato e Políticas: liga o menu, a acessibilidade e os cartões 3D
        │   ├── entrar.js           página Entrar: confere os campos, olho da senha, espera do "Mandar de novo"
        │   ├── historico.js        Histórico PDF: a prancheta 3D, os números que sobem e a janela de "Apagar"
        │   ├── configuracoes.js    Configurações: os lápis dos dados (guardados só no navegador) e a senha
        │   └── analise.js          uma análise guardada: monta o resultado com o comum/resultado.js
        ├── fontes/                 Inter (texto, latin e latin-ext) e Mona Sans (menu), com as licenças: vêm do site
        ├── imagens/                vidro-ciano.webp: o papel de parede ciano visto pela pílula de vidro do menu
        ├── logo/                   ícone da aba: icone.svg e favicon.ico (16, 32 e 48 px), transparentes; icone-180.png
        │                           (iPhone, com o quadrado escuro: o iPhone pinta de preto o que for transparente)
        ├── models/                 modelos 3D: car.glb (topo), polo.glb (antes × depois), ice.glb (iceberg),
        │                           calculadora.glb (faixa "Calculadora"), documento.glb (faixa "Tabela Price") e
        │                           pdf.glb (o PDF 3D do botão "Enviar meu PDF" e da janela de envio)
        ├── videos/topo/            giro parado do carro do topo em vídeo (computador): vitrine e fim
        ├── videos/comparacao/      carro do "Antes × depois" girando em vídeo (computador e celular) e as capas
        └── vendor/three/           biblioteca Three.js r160 (cópia local, sem depender de CDN externa)
```

## 3. O servidor (Python)

| Arquivo | O que faz | Funções principais |
| --- | --- | --- |
| `app.py` | Cria o site Flask, as rotas e as respostas de erro em JSON. Liga o login (`configurar_login()` e `registrar_conta()`). | `criar_app()`, `receber_pdf()`, `limite_de_envio_em_mb()`, `perguntas_do_faq()`, `paginas_do_menu()` |
| `main_detector.py` | O passo a passo de uma análise. Também roda pelo terminal. | `detectar()`, `ler_texto()`, `ler_com_ia()`, `guardar_no_banco()` |
| `pdf_leitor.py` | Lê o PDF direto da memória (sem salvar arquivo). | `ler_pdf()` |
| `ia.py` | Instruções da IA (versão, normas, assuntos), anonimização, chamadas à OpenAI, embeddings e separação em cláusulas. | `instrucoes_da_ia()`, `anonimizar_texto()`, `ler_contrato()`, `classificar_clausulas()`, `gerar_embeddings()`, `separar_clausulas()` |
| `comparacao.py` | Compara as cláusulas com a base e calcula a nota. | `comparar_com_a_base()`, `comparar_assunto()` |
| `banco.py` | Guarda e busca no Supabase (tabelas e funções de busca vetorial). O PDF não é guardado. Também guarda, lista e apaga o histórico das contas. | `guardar_contrato()`, `guardar_analise()`, `guardar_clausulas()`, `buscar_clausulas_de_outros_contratos()`, `guardar_no_historico()`, `listar_historico()`, `achar_pdf_repetido()`, `apagar_do_historico()` |
| `login.py` | O login: fala com o Supabase Auth pelo servidor (o navegador nunca recebe as chaves) e guarda quem entrou num cookie assinado (a sessão do Flask). | `configurar_login()`, `entrar_com_senha()`, `criar_conta()`, `enviar_codigo()`, `entrar_com_codigo()`, `entrar_com_link()`, `enviar_link_de_senha_nova()`, `trocar_senha()`, `trocar_senha_com_a_atual()`, `endereco_do_google()`, `entrar_com_google()`, `usuario_conectado()` |
| `conta.py` | As páginas da conta, o histórico, o aviso de PDF repetido e as proteções que rodam em todo pedido (envios de outro site e cache das páginas da pessoa). | `registrar_conta()`, `rotas_da_conta()`, `analise_anterior()`, `guardar_na_conta()`, `pagina_do_historico()`, `pagina_de_configuracoes()` |

**Rotas do site**

| Endereço | Página |
| --- | --- |
| `/` | Página inicial (conteúdo educativo e interativo) |
| `/enviar_pdf` | Envio do PDF, resultado e calculadora do financiamento (`/enviar_pdf#calculadora`) |
| `/ler-pdf` (POST) | Recebe o PDF (campo `pdf`) e devolve o resultado em JSON |
| `/faq`, `/sobre`, `/contato` | Páginas informativas |
| `/politicas` | Políticas e termos: termos de uso (`#termos`), privacidade (`#privacidade`) e cookies (`#cookies`) |
| `/entrar`, `/criar-conta` | Entrar com e-mail e senha e Criar conta (duas abas na mesma página), com o botão do Google |
| `/entrar/codigo`, `/entrar/codigo/digitar` | A entrada rápida: pede o código por e-mail e depois digita o código (o mesmo e-mail traz um link) |
| `/entrar/reenviar` (POST) | Manda o último e-mail de novo (um por minuto) |
| `/esqueci-a-senha`, `/esqueci-a-senha/enviado` | Pede o link de senha nova ou, como alternativa, um código para entrar na hora |
| `/entrar/confirmar` | Aonde os links dos e-mails levam: o botão "Continuar" termina a entrada |
| `/entrar/google`, `/entrar/google/retorno` | Entrar com o Google (a ida e a volta) |
| `/sair` | Sair da conta: a janela "Sair da conta?" do mini menu manda o POST; aberto direto (GET), mostra a mesma pergunta numa página |
| `/conta` | Leva ao Histórico PDF (o endereço antigo de "Minha conta") |
| `/conta/historico` | Histórico PDF: a explicação, os números e a lista das análises guardadas |
| `/conta/configuracoes` | Configurações: nome, nome do meio, sobrenome, e-mail e celular, e a troca de senha (`#senha`, pede a senha atual) |
| `/conta/pacote` | Meu pacote: avisa que os pacotes ainda não estão disponíveis |
| `/conta/senha` | Criar a senha nova, depois do "Esqueci a senha" (fora disso, leva a Configurações) |
| `/conta/analises/<id>` | Uma análise do histórico (`/conta/analises/<id>/apagar`, em POST, tira do histórico) |
| `/conta/pdf-repetido?hash=` | Diz, em JSON, se a pessoa já analisou o PDF com essa impressão digital |

As rotas da conta ficam em `rotas_da_conta()` (`conta.py`) e entram no site por `registrar_conta(app)`, chamada no
`criar_app()`. Sem as chaves do login (seção 10), elas mostram o aviso "O login está desligado", e o resto do site
funciona normalmente.

As perguntas do FAQ ficam em `perguntas_do_faq()` (`app.py`): cada uma tem a resposta e, quando precisa, um botão
com link, como o "Abrir a calculadora".

O menu e o rodapé são os mesmos em todas as páginas (`templates/menu.html` e `templates/rodape.html`). A lista das
páginas fica em `paginas_do_menu()` (`app.py`) e chega a todas elas pelo `context_processor`; cada rota manda o
`pagina_atual`, que marca no menu a página aberta. O rodapé repete as páginas do menu e, ao lado, os links das três
partes de "Políticas e termos"; a logo e o projeto ficam à direita. O ícone da aba (`templates/icones.html`) é só o
medidor da logo, com o fundo transparente.

**Bibliotecas** (`requirements.txt`): `flask` (site), `pymupdf` (PDF), `python-dotenv` (lê o `.env`),
`supabase` (banco de dados), `httpx` (os pedidos do login ao Supabase Auth) e `openai` (IA). Python 3.10 ou mais novo.

## 4. As páginas (HTML, CSS e JavaScript)

- Cada linguagem fica no seu arquivo: HTML em `templates/`, CSS em `public/static/css/`, JavaScript em
  `public/static/js/`. No HTML ficam só alguns valores pontuais de estilo (uma cor ou uma variável de CSS num
  elemento, como `style="--cor: #3ff0a6"`).
- **Cada página carrega só o que usa:** a página inicial usa `comum.css` + `inicio.css` e um único script,
  `inicio/principal.js`; a página de envio usa `comum.css` + `enviar-pdf.css` + `calculadora.css` e `enviar-pdf.js`
  (que importa `calculadora.js`); as informativas usam `comum.css` + `enviar-pdf.css` + `paginas.css` e `paginas.js`;
  as da conta usam os estilos das informativas mais o `conta.css` (e o `conta-paginas.css` no Histórico PDF, em Meu
  pacote e em Configurações), e um script cada (`entrar.js`, `historico.js`, `configuracoes.js` ou `analise.js`;
  Meu pacote usa o `paginas.js`).
- Os scripts são **módulos JavaScript** (`import`/`export`), sem framework e sem etapa de build.
- O Three.js é importado pelos nomes `three` e `three/addons/...`, definidos no `<script type="importmap">` da
  página inicial e da página de envio (que usa 3D em dois lugares: no PDF ao lado da janela de envio e na pasta da
  faixa "Tabela Price").
- **Segurança:** tudo o que vem do servidor entra na página com `textContent` (nunca `innerHTML`), então um contrato
  com HTML malicioso não consegue executar nada no navegador.
- **Variáveis do CSS mais usadas:** `--cor` (cor de destaque da faixa), `--cor-tela` (cor da faixa no meio da tela,
  definida pelo JavaScript), `--posicao` (parallax, de -1 a 1), `--cor-nota` (cor da nota na montanha), `--texto`
  (tamanho do texto escolhido no painel de acessibilidade). A lista completa está no início do `comum.css`.
- **Acessibilidade:** o botão "Acessibilidade", no canto do menu de todas as páginas, abre um painel com o tamanho do
  texto (A−, A e A+: de 90% a 130%), alto contraste, pausar animações (carro 3D, vídeos e efeitos) e um botão para
  voltar ao padrão (`comum/acessibilidade.js`). As escolhas ficam salvas no navegador e valem para todas as páginas;
  um script curto no `<head>` as aplica antes de a página aparecer, sem piscar. No CSS, elas viram
  `<html data-contraste="alto">`, `<html data-movimento="pausado">` e a variável `--texto`, que multiplica todos os
  tamanhos de letra. Sem escolha no painel, as animações seguem o "reduzir movimento" do aparelho. O site também tem
  o link "Pular para o conteúdo" (primeiro Tab), foco visível no teclado, um título principal (`h1`) por página, o
  balão do glossário lido pelo leitor de tela e fechado com Esc, e contraste dos textos no mínimo da WCAG (4,5:1 no
  texto comum), conferido nas seis páginas e nas da conta (computador e celular, nos três modos).
- **Menu e logo:** o menu fica preso no alto da tela e desce junto com a rolagem. No computador, a logo fica na ponta
  esquerda, os links no meio e, na direita, o botão "Acessibilidade" e o login. Uma pílula de vidro líquido (no
  estilo do iPhone) desliza até o link apontado pelo mouse ou pelo Tab e descansa na página aberta. Pelo vidro aparece
  um papel de parede ciano (`static/imagens/vidro-ciano.webp`) parado atrás dos links, como uma janela que anda sobre
  ele, com o reflexo espelhado da mesma imagem, o brilho do alto e a borda que pega a luz; ao mudar de link, a pílula
  estica e balança como uma gota, e o nome fica azul-marinho bem onde o vidro passa (ela leva uma cópia dos nomes,
  escondida do leitor de tela). No celular, a página aberta aparece no mesmo vidro, na lista do botão "Menu"; no alto
  contraste, a pílula vira um contorno branco. Com a página rolada, o menu fica mais baixo e ganha um fundo de
  vidro (na página inicial, só depois do topo animado, que foi desenhado para ficar atrás do menu transparente). As
  âncoras (`/politicas#privacidade`) e as rolagens feitas pelo JavaScript param abaixo dele (`scroll-padding-top` no
  `comum.css` e `alturaDoMenu()` em `comum/utilidades.js`). Sem conta aberta, o "Login" azul leva à página Entrar;
  com a conta aberta, ele vira o bonequinho com uma bolinha verde, que abre o mini menu da conta: Histórico PDF, Meu
  pacote, Configurações e Sair (`comum/menu-da-conta.js`; logo depois de entrar, o "Login" recolhe até o
  bonequinho). No celular e no tablet (até 900px), os links ficam dentro do botão "Menu", que
  abre uma lista no mesmo formato do painel de acessibilidade e fecha com Esc, com um clique fora ou quando o foco sai
  dela (`comum/menu.js`).
  Ao abrir a página, o ponteiro da logo do menu sobe a escala inteira; com o mouse em cima, ele mede de novo.
  A logo (`templates/logo.html`) é a palavra DETECTOR com o O desenhado: três partes douradas e um ponteiro que aponta
  para o fim da escala. No alto contraste, o dourado vira amarelo e brilha; ao ligar o modo, as partes acendem uma a
  uma e o ponteiro dá a volta no O (`acenderLogo()` em `comum/acessibilidade.js`; o efeito fica no `comum.css`). Com
  as animações pausadas, a logo já aparece acesa, e o menu não anima.
- **Login** (`templates/entrar.html`, `campos.html` e `desenhos.html`; `conta.css`; `entrar.js` e
  `comum/formularios.js`): a página Entrar vai direto ao ponto, com o fundo, as cores e as animações do site: o
  título, as abas "Entrar" e "Criar conta" (uma pílula clara desliza de uma para a outra) e um cartão com o
  formulário. Cada tela do login tem a sua cor e um desenho 2D animado em cima do título (o cadeado que abre no
  Entrar, o celular com o código na entrada rápida, a chave que dá a volta no "Esqueci a senha", o envelope do
  "Confira o seu e-mail"...), e enfeites flutuam dos lados do cartão no computador. Além do
  "Continuar com o Google", dá para entrar com e-mail e senha, com um código de 6 números mandado por e-mail ("Receber
  um código por e-mail") ou pelo link que chega no mesmo e-mail do código. Em "Esqueci a senha", a pessoa recebe um
  link para criar a senha nova ou, como caminho alternativo, um código para entrar na hora e criar a senha nova logo
  em seguida. Os campos são conferidos antes de enviar, com as mesmas mensagens do servidor: o erro aparece numa caixa
  vermelha que treme, e o campo errado fica marcado e recebe o foco. A senha tem um olho para mostrar e esconder, o
  "Mandar de novo" conta os segundos até poder mandar outro e-mail (o Supabase deixa um por minuto) e o e-mail
  digitado passa de uma tela para a outra. **Acessibilidade:** cada campo tem o nome, a ajuda e o erro ligados
  (`aria-describedby` e `aria-invalid`), os erros são lidos pelo leitor de tela (`role="alert"`), o botão mostra um
  círculo girando enquanto espera (`aria-busy`), o olho diz se a senha está à mostra (`aria-pressed`), os campos
  aceitam o preenchimento automático do navegador e do gerenciador de senhas (inclusive o código do e-mail) e tudo
  funciona pelo teclado; o painel de acessibilidade vale aqui também.
- **Conta** (`templates/menu.html`, `atalhos-da-conta.html`, `historico.html`, `configuracoes.html`, `pacote.html`
  e `analise.html`; `conta.css` e `conta-paginas.css`; `comum/menu-da-conta.js`, `historico.js`,
  `configuracoes.js` e `analise.js`): com a conta aberta, o bonequinho do menu abre um mini menu com os atalhos da
  conta. O **Histórico PDF** (`/conta/historico`) começa explicando a página, com a prancheta 3D do PDF escrita
  "Seu histórico" (as letras mudam de cor) e três números (análises, pontos de atenção e a última análise); embaixo,
  a lista das análises, no meio da tela, da mais nova para a mais antiga, com o tipo do documento, a manchete, os
  pontos de cada nível e a nota. As caixas aparecem uma depois da outra ao rolar e inclinam de leve com o mouse.
  Cada análise abre na página dela, com o mesmo resultado da página de envio (`comum/resultado.js`), e pode ser
  apagada do histórico (uma janela pede a confirmação). Em **Configurações** (`/conta/configuracoes`) ficam o nome,
  o nome do meio, o sobrenome, o e-mail e o celular. O e-mail é o da conta; os outros têm um lápis para escrever,
  e o que a pessoa escreve fica só no navegador dela (localStorage), sem ir para o servidor. Ali também fica a
  troca de senha, que pede a senha atual, a nova e a confirmação. **Meu pacote** (`/conta/pacote`) mostra um carrinho de
  compras e avisa que os pacotes ainda não estão disponíveis. O **Sair** pede a confirmação ("Sair da conta?") antes
  de sair.
- **Aviso de PDF repetido:** com a conta aberta, a página de envio confere se o PDF escolhido já está no histórico
  antes de mandar. Se estiver, uma janela mostra o nome do arquivo, quando ele foi analisado e um link para a análise
  anterior; o botão "Analisar de novo" só funciona depois de marcar a caixinha "Entendi e quero analisar este PDF de
  novo" (sem ela, a caixinha treme e recebe o foco). "Cancelar", Esc ou um clique fora fecham sem enviar. Depois da
  análise, a página avisa que ela ficou guardada, com o link para ela no "Histórico PDF".
- **Fontes:** o texto usa a Inter; o menu, a Mona Sans (do GitHub) na largura semiexpandida, mais larga e com mais
  presença (a logo continua na Inter). As duas ficam em `public/static/fontes/` (os mesmos arquivos que o Google Fonts
  entrega, com a licença OFL de cada uma) e são declaradas no `comum.css` (`@font-face`); as páginas fazem o `preload`
  dos arquivos principais. Assim, o navegador de quem visita o site não pede nada a outro servidor para mostrar as
  letras.
- **PDF 3D, botão "Enviar meu PDF" e janela de envio:** uma prancheta 3D com as cores de um PDF (folha branca e placa
  vermelha) representa o envio do PDF no site (`comum/pdf-3d.js` e `models/pdf.glb`). Na página inicial, ela fica
  embaixo do botão "Enviar meu PDF" da última faixa ("Antes de assinar"); na página de envio, à direita da janela de
  envio (no celular, embaixo dela), do tamanho da calculadora. Ela sobe girando quando aparece, flutua e inclina com o
  mouse. Com o mouse no botão, na janela de envio ou nela mesma, um traço dourado passa na diagonal, do canto de cima
  à esquerda até o de baixo à direita (o brilho de desenho animado, desenhado no próprio 3D), e ela dá uma mexidinha
  para os lados; o mesmo acontece ao arrastar um arquivo para a janela e ao escolher o PDF. No celular, sem mouse, o
  traço passa uma vez quando ela termina de entrar. Um clique nela leva à página de envio (na inicial) ou abre a
  escolha do arquivo (na de envio). O botão "Enviar meu PDF" da página inicial, quando aparece, ganha listras
  diagonais que passam devagar trocando de cor, nas cores do site; cada listra é uma linha clara com uma sombra
  escura do lado, para aparecer em todas as cores (o texto escuro fica com contraste de 7,4 : 1 ou mais em qualquer
  uma). A janela de envio mostra o ícone de um PDF, o título "Selecione o contrato em PDF", a borda tracejada colorida
  que anda devagar e duas etiquetas com o que o arquivo precisa ter (texto selecionável e o limite de tamanho). Ao
  arrastar um arquivo, o título vira "Solte o arquivo para anexar"; com o arquivo escolhido, a borda fica verde e o
  ícone ganha um ✓. No celular, os textos falam em tocar, não em arrastar. No alto contraste, o botão e a janela
  ficam lisos e o PDF perde a aura; com as animações pausadas, tudo fica parado (o traço dourado só acende e apaga no
  meio do PDF, sem andar e sem a mexidinha).
- **Calculadora do financiamento** (`calculadora.js` e `calculadora.css`): é a penúltima faixa da página de envio
  (`/enviar_pdf#calculadora`), para quem ainda não quer enviar o PDF. A pessoa digita o valor do veículo, a entrada, o
  número de parcelas e a parcela, a taxa ou as duas (e, se quiser, tarifas, seguros, IOF e CET em "Mais detalhes", que
  abre e fecha deslizando, sem a página pular). A calculadora mostra quanto daria para economizar com o mesmo valor
  financiado na taxa média do Banco Central (só os juros mudam: tarifas, seguros e o que foi embutido ficam nos pontos e
  no gráfico), o custo real da parcela (a taxa que ela esconde), o total pago e os pontos que vale conferir, cada um com
  a norma: juros mais de 10% acima da média pedem "Verificar"; 1,5 vez a média ou mais, "Atenção" (STJ, REsp
  1.061.530/RS). Na tabela seu contrato × média, a diferença é sempre a do contrato ("R$ 365 a mais", "56% acima"), na
  mesma conta dos pontos. É uma conta rápida, sem inteligência artificial: as contas são da tabela Price, ficam em
  `comum/financiamento.js` e rodam no navegador (nada do que a pessoa digita é enviado ou guardado); a leitura de cada
  cláusula fica com o envio do PDF, que a frase embaixo do cartão lembra. A calculadora também aparece na página inicial
  (faixa "Calculadora", com uma calculadora 3D que digita sozinha a conta do primeiro exemplo e um botão para ela), no
  FAQ (duas perguntas) e na última faixa do Sobre nós ("Vamos tentar?"), que leva ao envio do PDF ou à calculadora.
- **Seções do cartão da calculadora** (`.calc-secao`, abertas e fechadas pelo `calculadora.js`): acima do cartão, ao
  lado do título, ficam a caixa "Como funciona" (no estilo das do FAQ, que inclina e brilha com o mouse) e o selo da
  média do Banco Central. O cartão inclina bem pouco com o mouse (só a metade do `data-inclinacao="suave"`, para os
  campos quase não se mexerem), com o mesmo brilho dos outros; no celular e nas telas de toque, fica reto. Ele não usa o
  `preserve-3d` dos outros cartões, que fazia o navegador errar o alvo do clique depois que uma seção abria ou fechava.
  Ele é uma pilha de quatro seções na largura toda, cada uma com um topo que abre e fecha ("Mostrar"/"Ocultar"; o
  conteúdo desliza e o botão tem `aria-expanded`). Em cima, **Dados do financiamento**, o formulário, que começa aberto;
  fechado, o topo resume o que foi digitado. Antes da conta, embaixo dele, só o que o resultado vai mostrar ("O
  resultado computará:", com três bolinhas coloridas e uma branca que passa por elas). Depois da conta, surgem as outras
  três, fechadas, uma de cada vez e com um brilho que atravessa o topo: **Resultado** (a economia possível, o custo real
  da parcela num cartão dourado, a tabela seu contrato × média, o total pago e o gráfico "Para onde vão os R$ … das
  parcelas", com uma barra por parte, da maior para a menor, no meio da altura da coluna quando são poucas, e a
  porcentagem na dica do mouse), **N de 6 comparações** (as feitas e as que faltam) e **Pontos a conferir** (os cartões
  numa grade, 3 × 2 no computador). Fechada, cada seção mostra um resumo no topo: a economia e o custo real, o tipo de
  estimativa com seis tracinhos, a contagem dos pontos. Nas contas seguintes, as seções ficam como a pessoa deixou; com
  as animações pausadas, tudo só aparece, sem deslizar.
- **Exemplos da calculadora e tipo de estimativa:** o botão "Testar com um exemplo" abre quatro contratos simulados com
  carros reais (valor da tabela FIPE de novembro de 2026 e as taxas do Detran de cada estado): dois de **estimativa
  simples** (só o que toda proposta mostra: valor, entrada, prazo e parcela, às vezes a taxa) e dois de **estimativa
  detalhada** (com tarifas, seguros, IOF e CET). Cada cartão mostra a cidade de onde o exemplo é (ela não entra nas
  contas). Com um exemplo na tela, o botão do topo vira uma pílula com a cidade dele e um ícone de troca, que abre a
  janela para escolher outro; quando a pessoa muda um número, ele volta a ser "Testar com um exemplo". O resultado diz o
  tipo de estimativa e quantas das 6 comparações ela conseguiu fazer (juros × média, parcela × taxa, tarifas, seguros,
  IOF e CET × custo real): quanto mais números, mais comparações. Embaixo do cartão, fora dele, uma frase leva ao envio
  do PDF para a leitura de cada cláusula. Os exemplos ficam em `exemplosDaCalculadora()`, no `comum/financiamento.js`.
- **Faixa "Tabela Price"** (`/enviar_pdf#tabela-price`, logo abaixo da calculadora): explica em duas frases o que é a
  tabela Price, com uma pasta 3D que abre conforme a faixa sobe na tela e mostra a tabela do exemplo do texto (R$ 40.000
  em 48 parcelas de R$ 1.304,07, a 2% ao mês). O exemplo compara a 1ª parcela (R$ 800,00 de juros, em vermelho) com a
  última (só R$ 25,57), com uma barrinha que mostra quanto de cada parcela vai para os juros e quanto abate a dívida.
  Esse exemplo fica num cartão de vidro que inclina e brilha com o mouse, como os outros da página.
- **Média do Banco Central (atualizar todo mês):** fica em `referenciaDoMercado()`, no `comum/financiamento.js`:
  a taxa ao ano (`aoAno`, hoje 26,32%), o mês dela (`mes`, outubro de 2026) e o dia em que foi consultada
  (`consultadaEm`, 2026-12-13). É a taxa média de juros para a compra de veículos por pessoa física, série 20749 do
  [SGS do Banco Central](https://www3.bcb.gov.br/sgspub). Todo mês, troque ali os três: a calculadora mostra a taxa
  e o mês dela no topo ("Média do Banco Central: 1,97% ao mês · Taxa de outubro de 2026"), e a conta da calculadora
  3D da página inicial muda junto. O dia da consulta não aparece no site: fica ali para quem atualiza saber de quando
  é o número.

## 5. Banco de dados (Supabase)

PostgreSQL com a extensão **pgvector**.

| Tabela | Guarda | Colunas principais |
| --- | --- | --- |
| `contratos` | Um registro por PDF enviado | `nome_arquivo`, `hash_sha256`, `caminho_storage`, `paginas`, `texto_extraido` (já anonimizado), `anonimizado`, `origem` (`teste`/`producao`), `status` (`recebido`/`lido`/`analisado`/`erro`) |
| `analises` | O resultado de cada análise | `contrato_id`, `modelo`, `versao_prompt`, `resultado` (JSON), `nota_confiabilidade` |
| `clausulas` | Cada cláusula do contrato | `contrato_id`, `ordem`, `tipo` (`juros`, `tarifa`, `seguro`, `multa`, `cancelamento`, `cet`, `outro`), `texto`, `embedding` (vetor de 1.536 números) |
| `historico` | As análises de cada conta (o "Histórico PDF") | `usuario_id`, `criado_em`, `nome_arquivo`, `hash_sha256` (a impressão digital do PDF, para o aviso de PDF repetido), `contrato_id`, `analise_id`, `resumo` (o que a lista mostra), `resultado` (a análise completa, em JSON) |

- **O PDF não é guardado:** ele é lido na memória e descartado depois da leitura; a coluna `caminho_storage` fica
  vazia. O bucket `contratos` (privado) ainda tem os PDFs dos envios antigos, de antes dessa mudança: os envios novos
  não vão para lá, e ele pode ser esvaziado no painel do Supabase.
- **Funções de busca** (chamadas por `banco.py` com `rpc`): `buscar_clausulas_parecidas` e
  `buscar_clausulas_de_outros_contratos` (similaridade de cosseno, com índice HNSW).
- **RLS ativada sem políticas públicas:** só o servidor, com a chave secreta, lê e grava. No histórico, ele sempre
  filtra pelo id de quem está conectado, então uma conta nunca vê nem apaga a análise de outra.
- **Contas:** ficam no Supabase Auth (`auth.users`, cuidada pelo próprio Supabase): o e-mail, a senha embaralhada (o
  site nunca guarda nem vê a senha guardada) e, para quem entra com o Google, o nome e a foto que o Google manda. O
  histórico fica na tabela `historico` (criada pela migração `criar_historico`). Apagar uma análise do histórico não
  tira o contrato da base de comparação: ele continua lá só com o texto já anonimizado. Apagar a conta (em
  *Authentication → Users*) apaga o histórico dela junto.

**Login: o que configurar no Supabase (uma vez)**

1. Se o projeto estiver pausado (no plano grátis, ele pausa depois de uma semana sem uso), abra o painel e clique em
   *Restore project*.
2. *Database → Migrations*: confira se a migração `criar_historico` está na lista: é ela que cria a tabela
   `historico` (no projeto do site, ela já foi feita).
3. *Authentication → URL Configuration*: *Site URL* `https://detector-clausulas-abusivas.vercel.app` e, em
   *Redirect URLs*, `https://detector-clausulas-abusivas.vercel.app/**`, `http://127.0.0.1:5000/**` e
   `http://localhost:5000/**` (os links dos e-mails e a volta do Google só podem levar para esses endereços).
4. *Authentication → Emails → Templates*: os três e-mails do login ficam em português. Os de *Magic link* e
   *Confirm sign up* levam o código (`{{ .Token }}`; sem ele, o código não aparece no e-mail) e o link
   `{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=email`. O de *Reset password* leva só o link, com
   `type=recovery` no lugar de `type=email`. Os links abrem a página `/entrar/confirmar` do site. No plano grátis do
   Supabase, os e-mails só podem ser trocados depois do passo 5. Em *Authentication → Sign In / Providers → Email*,
   o código tem 6 números (*Email OTP Length*) e vale 1 hora (*Email OTP Expiration* `3600`), como dizem os e-mails.
5. *Authentication → Emails → SMTP Settings*: ligue um serviço de e-mail próprio (SMTP). O serviço que vem com o
   Supabase só manda e-mail para os membros da equipe do projeto, e poucos por hora: serve para testar, não para o
   público. No projeto, o serviço é o Gmail da conta `detector.clausulas@gmail.com`, com uma senha de app do Google
   (*Host* `smtp.gmail.com`, *Port* `587`). Se trocar de serviço, mude o nome dele na página "Políticas e termos"
   (em "E-mails do login" e em "Quem participa").
6. *Authentication → Sign In / Providers → Google*: ligue e cole o *Client ID* e o *Client Secret* de um "ID do
   cliente OAuth" do tipo "Aplicativo da Web", criado no Google Cloud Console. Lá no Google, o endereço de
   redirecionamento autorizado é o *Callback URL* que o Supabase mostra nessa mesma tela
   (`https://SEU-PROJETO.supabase.co/auth/v1/callback`).
7. *Authentication → Rate Limits → IP Address Forwarding*: ligue. Como o login passa pelo servidor, o site manda o
   IP de quem acessa (cabeçalho `Sb-Forwarded-For`); sem isso, o limite de tentativas conta todo mundo como um só.
8. Coloque a `FLASK_SECRET_KEY` no `.env` e na Vercel (seção 10).

## 6. Inteligência artificial

- **Modelos:** definidos no `.env` (`MODELO_IA_ANALISE` para a leitura e `MODELO_IA_REPETITIVO` para classificar
  as cláusulas). Os embeddings usam `text-embedding-3-large` com 1.536 dimensões (pode mudar no `.env`).
- **Instruções:** ficam em `instrucoes_da_ia()` (`ia.py`), com **versão** (hoje `v2`). A versão é gravada com cada
  análise (coluna `versao_prompt`); mude a versão sempre que mudar o texto das instruções.
- **Normas que a IA pode citar (v2):** CDC art. 6º, III (informação clara); art. 39, I (venda casada); art. 51
  (cláusulas abusivas); art. 51, IV, e art. 101, I (foro distante do domicílio do consumidor); art. 52, § 1º (multa de
  até 2%); art. 52, § 2º (quitação antecipada com redução dos juros); Resolução CMN nº 3.517/2007 (CET); STJ Súmulas
  472 e 566 e Temas 621 e 972.
- **Limite:** a IA lê até 120.000 caracteres do contrato; se passar disso, o site avisa.
- **Saída sempre em JSON**, conferida e normalizada no servidor antes de ir para a página.

## 7. Nota de confiabilidade

A nota diz o quanto o contrato "está na curva", isto é, o quanto as cláusulas dele se parecem com as de contratos
já guardados (100% = igual).

1. É preciso ter pelo menos **3 contratos diferentes** na base (reenvios do mesmo PDF contam uma vez, pelo hash).
2. Para cada assunto (juros, tarifas, seguro, multa, cancelamento, CET), o sistema pega as 2 cláusulas mais completas
   do contrato e procura a cláusula mais parecida **em outros contratos**, do mesmo assunto.
3. A similaridade do assunto é a maior encontrada; a **nota é a média dos assuntos** (precisa de pelo menos 2).

Com poucos contratos na base, a nota indica pouco. Por isso o site explica como ela é calculada.

## 8. Privacidade e segurança

- **Anonimização parcial:** antes de ir para a IA e para o banco, o texto tem **CPF, CNPJ, e-mail e telefone**
  trocados por marcas como `[CPF]` (`anonimizar_texto()` em `ia.py`). Números com formato de telefone (10 ou 11
  dígitos seguidos) também viram `[TELEFONE]`.
- **Ainda não:** nomes e endereços não são detectados (por isso a coluna `anonimizado` continua `false`). O PDF em
  si é descartado depois da leitura: fica guardado só o texto, já com os dados escondidos. A página inicial, o FAQ e a
  página "Políticas e termos" (`/politicas#privacidade`) avisam isso.
- **Página "Políticas e termos"** (`templates/politicas.html`): termos de uso (a conta é opcional), privacidade (o
  que é guardado, também o que a conta guarda, quem participa, por quanto tempo e como pedir para apagar) e cookies (o
  cookie `sessao` do login; no navegador, a escolha de acessibilidade, o que a pessoa escreve nos lápis de
  Configurações e o e-mail que passa de uma tela do login para a outra). Se o código mudar o que é guardado ou
  enviado, este texto precisa mudar junto.
- **Login pelo servidor:** o navegador nunca fala direto com o Supabase nem recebe as chaves dele. Quem entrou fica
  num cookie só (`sessao`), assinado com a `FLASK_SECRET_KEY`: dura 30 dias, o JavaScript não consegue ler
  (`HttpOnly`), não vai junto em pedidos feitos por outros sites (`SameSite=Lax`) e, na Vercel, só anda por https
  (`Secure`). O "Sair" (depois da confirmação) encerra a sessão também no Supabase e apaga o cookie.
- **Troca de senha:** em Configurações, a senha só muda com a senha atual. O servidor confere a senha atual com um
  login novo no Supabase, troca a senha nessa sessão nova e encerra a anterior (`trocar_senha_com_a_atual()` em
  `login.py`). A senha nova sem a antiga só vale logo depois do "Esqueci a senha" (`/conta/senha`).
- **Envios de outro site:** todo POST que chega com o cabeçalho `Origin` de outro endereço é recusado (403), então
  um site de fora não consegue, por exemplo, apagar uma análise da pessoa (`recusar_pedido_de_outro_site()` em
  `conta.py`). O "?depois=" do login só aceita endereços do próprio site.
- **Sem cache das páginas da pessoa:** as páginas da conta vão com `Cache-Control: no-store`, e as outras, vistas por
  quem está logado, com `private, no-cache` (assim, depois do "Sair", o "Voltar" do navegador não mostra o histórico).
- **Sem revelar quem tem conta:** "Esqueci a senha" e "Criar conta" respondem igual tendo conta ou não.
- **Links dos e-mails:** abrem uma página com o botão "Continuar", em vez de entrar sozinhos, porque alguns serviços
  de e-mail abrem os links antes da pessoa (para procurar vírus) e gastariam o link, que vale uma vez só.
- **Chaves:** ficam só no `.env` (no computador) ou nas variáveis da Vercel. O `.env` está no `.gitignore` e
  **nunca** deve ir para o GitHub. A chave secreta do Supabase só existe no servidor, nunca no navegador.

## 9. Como rodar no computador

No Windows (PowerShell), dentro da pasta `Detector-Clausulas-Abusivas`:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env     # depois abra o .env e preencha as chaves
python -c "import secrets; print(secrets.token_urlsafe(48))"   # gera a FLASK_SECRET_KEY do .env
python app.py                   # abra http://127.0.0.1:5000
```

Testes rápidos pelo terminal:

```powershell
python ia.py                                          # faz uma chamada mínima a cada modelo do .env
python banco.py                                       # testa a conexão com o Supabase
python main_detector.py "..\contratos-de-exemplo\03-safra-financeira-ccb-veiculos-pf.pdf"            # analisa sem gravar
python main_detector.py "..\contratos-de-exemplo\03-safra-financeira-ccb-veiculos-pf.pdf" --salvar   # analisa e grava
```

## 10. Variáveis de ambiente (.env)

Só os nomes aparecem aqui. Os valores ficam no seu `.env` (computador) ou no painel da Vercel.

| Variável | Obrigatória | Para quê |
| --- | --- | --- |
| `SUPABASE_URL` | sim | Endereço do projeto no Supabase |
| `SUPABASE_SECRET_KEY` | sim | Chave secreta do Supabase (só no servidor) |
| `SUPABASE_PUBLISHABLE_KEY` | não | Chave pública (reservada; o site não usa hoje) |
| `IA_API_KEY` | sim | Chave da API da OpenAI |
| `MODELO_IA_ANALISE` | sim | Modelo que faz a leitura do contrato |
| `MODELO_IA_REPETITIVO` | sim | Modelo que classifica as cláusulas por assunto |
| `MODELO_EMBEDDING` | não | Modelo de embeddings (padrão: `text-embedding-3-large`) |
| `EMBEDDING_DIMENSOES` | não | Tamanho do vetor (padrão: `1536`, igual à coluna do banco) |
| `CONTATO_EMAIL` | não | E-mail mostrado na página Contato (vazio = formulário desativado) |
| `FLASK_SECRET_KEY` | para o login | Assina o cookie do login. Um texto longo e aleatório (o comando está na seção 9); trocar desconecta todo mundo. Vazia = login desligado (o resto do site funciona) |

## 11. Publicação na Vercel

- O repositório está ligado à Vercel: **cada envio ao GitHub publica uma nova versão**.
- Na Vercel, a **pasta raiz do projeto** (Root Directory) é `Detector-Clausulas-Abusivas`. A Vercel reconhece o
  Flask pelo `app.py` e roda o servidor como uma função.
- As variáveis da seção 10 ficam em *Settings → Environment Variables* da Vercel (nunca no código). Sem a
  `FLASK_SECRET_KEY`, o login fica desligado na versão publicada. O site reconhece a Vercel pela variável `VERCEL`,
  que ela mesma cria: lá, o cookie do login só anda por https, e o IP de quem acessa vem do cabeçalho da Vercel.
- Os arquivos do navegador ficam em `public/`: a Vercel os entrega direto pela CDN, com cache e compressão,
  sem passar pelo Python. No computador, o Flask entrega a mesma pasta (`static_folder="public/static"`).
- **Limite de tamanho:** a Vercel recusa requisições maiores que 4,5 MB. Por isso, na versão publicada, o site aceita
  PDFs de **até 4 MB** (no computador, até 50 MB). O limite aparece na página de envio, é conferido antes de enviar e,
  se o servidor recusar, a mensagem explica o motivo. A Vercel também limita o tempo de cada requisição; se a
  análise demorar demais, o site avisa.
- Documentação usada: [Flask na Vercel](https://vercel.com/docs/frameworks/backend/flask) e
  [guia de publicação de Flask](https://vercel.com/kb/guide/ship-a-flask-app-on-vercel).

## 12. Desempenho

A página inicial tem cinco cenas 3D (carro do topo, iceberg, montanha, calculadora e o PDF da última faixa); o carro
do "Antes × depois" gira em vídeo e só vira 3D na tela cheia. A página de envio tem duas (o PDF ao lado da janela de
envio e a pasta da faixa "Tabela Price"). Para rodar bem em notebooks:

- **Cenas montadas sob demanda:** iceberg, montanha, calculadora e PDF só são criados (e o vídeo do carro do "Antes
  × depois" só é baixado) quando a pessoa chega perto deles (`inicio/principal.js`). Na página de envio, o PDF 3D é
  montado logo ao abrir, porque fica ao lado da janela de envio (o Three.js é o mesmo arquivo da página inicial e
  pode já estar no cache do navegador); a pasta da tabela Price só é baixada quando a pessoa chega perto da última
  faixa (`enviar-pdf.js`).
- **Nada é desenhado fora da tela:** cada cena para quando sai da tela, e as animações de CSS das faixas que não
  aparecem ficam pausadas (classe `.fora-da-tela`).
- **30 quadros por segundo com a página parada:** sem rolagem, as cenas 3D desenham metade dos quadros (o
  carro continua girando suave e o notebook esquenta bem menos); rolando a página, voltam ao ritmo cheio da tela
  (`comum/desempenho.js`).
- **Resolução que se adapta:** só diminui se a lentidão durar alguns segundos e volta a subir quando o aparelho folga.
  No celular e no tablet vai até 2 pixels por ponto (nítido em telas densas, como a do iPhone); no computador, até
  1,5. Nunca fica abaixo de 1 (no computador ia até 0,7, e o carro ficava pixelado). Depois de uma pausa (giro em
  vídeo na tela, aba escondida), os primeiros 2 s não contam: os primeiros quadros costumam sair lentos. O PDF 3D
  fica fora dessa regra: pequeno, ele desenha sempre com 2 a 3 pixels por ponto (1,5 a 2 no modo leve), para as
  linhas e os ✓ não borrarem.
- **Modo leve automático:** em placas de vídeo integradas mais simples (Intel, AMD Radeon Graphics/Vega) ou sem placa
  de vídeo, o `comum/desempenho.js` põe `<html data-desempenho="leve">`. Aí o brilho que corre nos títulos anda em
  12 passos por segundo, os elementos entram sem desfoque, o menu rolado fica com o fundo opaco (sem o desfoque do
  vidro), o reflexo do piso do topo é desenhado a cada 3 quadros (no celular, também menor) e o 3D começa em
  resolução 1,25. O modo leve também liga sozinho se o 3D não aguentar o ritmo nem na menor resolução.
- **Giro parado em vídeo (computador):** com a página parada no começo ou depois da etapa verde, o carro do topo
  gira num vídeo gravado da própria cena 3D (uma volta em 36 s, 30 quadros por segundo) e a cena 3D para de desenhar:
  tocar vídeo é trabalho do decodificador da placa de vídeo, bem mais leve. O vídeo entra aos poucos (0,5 s) por cima
  da cena 3D, que gira junto por baixo até ele cobrir tudo; ao rolar, a cena 3D volta na hora, no ângulo exato em que
  o vídeo estava (`inicio/topo-giro.js`). A rolagem continua toda em 3D, fluida e nítida. No celular, o topo continua
  só em 3D.
  - **Mesmo quadro no 3D e no vídeo:** no computador, a cena 3D usa o quadro dos vídeos, um 4:3 de câmera fixa, e
    mostra a parte dele que cabe na tela, como o `object-fit: cover` faz com o vídeo (`inicio/topo-cena.js`). Assim
    o carro tem o mesmo tamanho em telas de 4:3 até as mais largas (com um quadro 16:9, telas mais estreitas, como
    uma janela de 1263×900, mostravam o carro até 27% maior).
  - **Mesmo chão:** o reflexo do piso tem a resolução dos vídeos em qualquer tela. Pela resolução da tela, o chão
    da cena 3D ficava mais borrado ("fosco") que o do vídeo e mudava de repente na troca.
  - Conferido imagem por imagem: na troca, a diferença no carro fica abaixo do que ele muda sozinho em 0,1 s. Os
    vídeos (1920×1440; vitrine 6,2 MB e fim 6,6 MB) só são baixados no computador, depois do carro 3D.
- **Carro do "Antes × depois" em vídeo:** o Polo Plus 2021 do cartão gira em cima de um pódio escuro e espelhado,
  num vídeo gravado da própria cena 3D (`inicio/carro-3d.js`): uma volta em 21 s, 30 quadros por segundo, emendando
  sem corte. Cada quadro é desenhado 1,5 vez maior e reduzido na montagem do vídeo, o que deixa o carro mais nítido.
  São dois vídeos 3:2, escolhidos pela largura da tela: computador (1200×800, 2,7 MB) e celular (840×560, 1,6 MB),
  cada um com uma capa WebP (38 KB e 23 KB) que aparece enquanto o vídeo baixa. O vídeo só é baixado quando a pessoa
  chega perto da faixa, só toca enquanto aparece na tela e pausa com a tela cheia aberta
  (`inicio/carro-comparacao.js`). O cartão não inclina com o mouse (`data-inclinacao="nenhuma"`): inclinado, o vídeo
  perdia nitidez.
  - **3D só na tela cheia:** o `polo.glb` (3,2 MB) e o código da tela cheia só são baixados quando a pessoa passa o
    mouse, toca ou chega com o teclado no botão de tela cheia, e a cena só é montada quando ela abre
    (`inicio/carro-tela-cheia.js`). Ali dá para ver o carro inteiro em cima do pódio, girar e aproximar: a câmera
    mede o carro e o pódio na tela e enquadra os dois em qualquer formato (`enquadrarPodio`). A tela cheia começa no
    ângulo em que o vídeo estava e gira no mesmo ritmo até a pessoa pegar o carro; ao fechar (botão ou Esc), o vídeo
    continua do ângulo em que o carro ficou. As luzes acompanham a câmera, então o carro tem o mesmo brilho e as
    mesmas cores do vídeo em qualquer ângulo.
  - **Medido** (Chrome sem placa de vídeo, 6 s parado na faixa): o navegador trabalhou 0,3 s, contra 6,2 s com o
    carro antigo em 3D; a página passou de 11 para 60 quadros por segundo; e a faixa baixa 2,8 MB no computador
    (1,6 MB no celular), contra 4,1 MB.
  - Com as animações pausadas (painel "Acessibilidade" ou "reduzir movimento" do aparelho), o carro fica parado (na
    tela cheia, só gira com a mão).
- **Menos trabalho por quadro:** a cor das faixas e a cor das etapas do topo só são atualizadas quando mudam de
  verdade; o tom colorido do topo é desenhado dentro da cena 3D (antes era uma camada do CSS com `mix-blend-mode`,
  que obrigava o navegador a misturar a tela inteira a cada quadro); o ponto da linha dos passos anda com
  `translate`; a montanha calcula o relevo uma vez só e depois apenas mistura; a rolagem mede tudo primeiro e só
  depois altera o CSS.
- **Celular em pé, no estilo da Apple:** o carro fica em cima, o texto embaixo dele e os valores do painel viram
  cartões que deslizam para o lado (nada fica por cima do carro). O fundo da cena é desenhado em pé e o texto do topo
  não usa filtros (no Safari do iPhone, filtros deixavam o texto borrado). Celular deitado: texto à esquerda e carro
  à direita, sem o painel.
- **Modelos 3D comprimidos** (meshopt + texturas WebP sem perda), com o visual conferido imagem por imagem:

  | Modelo | Antes | Depois |
  | --- | --- | --- |
  | `polo.glb` (Antes × depois, tela cheia) | 12,3 MB · 213 chamadas de desenho por quadro | 3,2 MB · 23 chamadas |
  | `car.glb` (topo) | 7,5 MB · 79 chamadas de desenho por quadro | 4,3 MB · 46 chamadas |
  | `ice.glb` (iceberg) | 0,9 MB | sem mudança |
  | `calculadora.glb` (faixa "Calculadora") | 2,8 MB | 94 KB |
  | `documento.glb` (faixa "Tabela Price") | 51,5 MB (texturas de 4096 px) | 182 KB |
  | `pdf.glb` (PDF 3D do envio) | 10,3 MB | 136 KB |

  Os modelos foram otimizados com [glTF-Transform](https://gltf-transform.dev/) (Node.js, fora do projeto). O
  navegador abre o formato comprimido com o `meshopt_decoder` que acompanha o Three.js
  (`vendor/three/addons/libs/`). O `car.glb` original continua no histórico do Git; o Polo original ficou fora do
  repositório. No Polo, a pintura amarela virou prata, as placas ficaram em branco e os vidros trocaram a
  transmissão (que obriga o Three.js a desenhar o carro duas vezes por quadro) por uma transparência simples.
- **Calculadora, pasta e PDF (Sketchfab, licença CC BY 4.0; o crédito fica aqui no README, e não no site):**
  [“Calculadora”, de ACFT][modelo-calculadora] ganhou o dourado do site, teclas novas e um visor desenhado pelo
  `inicio/calculadora-3d.js`; [“Document File Folder”, de Kami Rapacz][modelo-pasta] virou uma pasta dourada lisa,
  com a tabela Price desenhada na folha de cima e só a abertura da animação original (15 quadros, misturados pelo
  `documento-3d.js` conforme a rolagem). As duas ficam iguais no alto contraste (só o fundo muda) e, com as animações
  pausadas, paradas: a calculadora com a conta pronta e a pasta aberta. [“3D document object and document board”,
  de MZA3DDesign][modelo-pdf] virou o PDF 3D: ganhou as cores de um PDF (folha branca, placa vermelha e prendedor
  prateado; os ✓ continuam verdes) e teve a malha simplificada sem mudar o desenho.

  [modelo-calculadora]: https://sketchfab.com/3d-models/calculadora-8b37ec7df0844654ab35673c3ebfec04
  [modelo-pasta]: https://sketchfab.com/3d-models/document-file-folder-11390179bba7462484d344e2fe22c703
  [modelo-pdf]: https://sketchfab.com/3d-models/3d-document-object-and-document-board-c7704ab405794c778374c57c36fddd77

## 13. Padrões de organização do código

- **Linguagens:** servidor só em Python; navegador só em HTML, CSS e JavaScript. Linguagem nova no projeto, só com
  combinação prévia da equipe.
- **Nomes em português claro**, sem abreviações: funções (`limite_de_envio_em_mb`), variáveis (`conteudo_pdf`),
  classes de CSS (`.faixa`, `.cartao`, `.rodape`), ids (`#trilho-topo`) e variáveis de CSS (`--cor-tela`).
- **Um único `return` por função**, no final. As variáveis ficam dentro das funções (a única exceção é o `app` do
  `app.py`, que o Flask e a Vercel procuram pelo nome).
- **Cada função tem um comentário** dizendo o que faz. Cada arquivo começa com um comentário explicando para que serve.
- **Bibliotecas no topo do arquivo**, cada uma com um comentário curto e um exemplo de uso. Ex.:
  `import json  # transforma texto JSON em dicionário. Ex.: json.loads('{"ok": true}') → {"ok": True}`
- **Formatação:** Python conferido com Ruff (linhas de até 120 caracteres); JavaScript e CSS formatados com Prettier
  (largura 120; aspas simples no JavaScript) e JavaScript conferido com ESLint.

## 14. Limitações e próximos passos

- PDFs digitalizados (fotos de papel) não são lidos: falta OCR.
- A anonimização é parcial: nomes e endereços ainda não são escondidos.
- Na versão publicada, o limite é de 4 MB por PDF. Para aceitar arquivos maiores, o plano é enviar o PDF direto ao
  armazenamento do Supabase e apagá-lo logo depois da leitura.
- A conta guarda só o histórico das análises. Ainda não dá para apagar a conta pelo site: por enquanto, a pessoa
  pede pela página Contato, e a equipe apaga em *Authentication → Users* (o histórico vai junto). O Histórico PDF
  mostra as 100 análises mais recentes.
- O nome, o nome do meio, o sobrenome e o celular de Configurações ficam só no navegador: ainda não vão para o
  banco, então não aparecem em outro aparelho.
- "Meu pacote" ainda não foi feito: por enquanto, a página só avisa que os pacotes estão a caminho.
- Os e-mails do login saem por um Gmail do projeto (seção 5): às vezes caem no spam, e o Gmail manda no máximo uns
  500 por dia.
- As normas e as instruções da IA ainda não passaram por revisão jurídica, e a IA pode errar.
- A base de comparação ainda é pequena, então a nota indica pouco.
- A calculadora é uma estimativa (tabela Price, sem datas exatas nem carência), e a média do Banco Central é
  atualizada à mão, uma vez por mês. Os exemplos usam a FIPE de novembro de 2026 e envelhecem com ela. A leitura do
  PDF ainda não compara a taxa do contrato com essa média.
- A página "Políticas e termos" foi escrita pela equipe e ainda não passou por revisão jurídica.
