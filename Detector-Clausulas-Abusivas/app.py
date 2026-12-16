# O servidor do site: mostra as páginas e recebe os PDFs enviados.
# As páginas da conta (Entrar, Histórico PDF, Meu pacote e Configurações) ficam em conta.py, e a conversa com o
# login, em login.py.
# Para abrir no computador:  python app.py   e acesse http://localhost:5000
# Os arquivos do site (CSS, JavaScript, modelos 3D) ficam em public/static: no computador o Flask os entrega;
# na Vercel, a pasta public/ é entregue direto pela CDN (mais rápido, com compressão e cache).

import os    # lê as variáveis do arquivo .env. Ex.: os.getenv("CONTATO_EMAIL")

from dotenv import load_dotenv    # carrega o arquivo .env para dentro do programa. Ex.: load_dotenv()
from flask import (    # cria o site e as rotas. Ex.: app.add_url_rule("/", ...)
    Flask,
    jsonify,
    redirect,
    render_template,
    request,
    session,
    url_for,
)

from banco import calcular_hash
from conta import analise_anterior, guardar_na_conta, registrar_conta
from login import configurar_login, usuario_conectado, usuario_da_sessao
from main_detector import ErroDeEnvio, detectar

load_dotenv()


def limite_de_envio_em_mb():
    """Maior PDF aceito: 50 MB no computador; 4 MB na Vercel, que recusa pedidos maiores que 4,5 MB."""
    na_vercel = bool(os.getenv("VERCEL") or os.getenv("VERCEL_ENV"))
    limite = 4 if na_vercel else 50
    return limite


def paginas_do_menu():
    """As páginas do menu e do rodapé, na ordem: (endereço, nome, chave). A chave é a mesma "pagina_atual" que cada
    rota manda para o HTML, e marca no menu a página que está aberta. Ex.: ("/faq", "FAQ", "faq")"""
    paginas = [
        ("/", "Início", "index"),
        ("/enviar_pdf", "Envie seu PDF", "enviar_pdf"),
        ("/faq", "FAQ", "faq"),
        ("/sobre", "Sobre nós", "sobre"),
        ("/contato", "Contato", "contato"),
    ]
    return paginas


def dados_de_todas_as_paginas():
    """O que todas as páginas recebem, além do que cada rota manda: a lista do menu e do rodapé
    (templates/menu.html e templates/rodape.html) e quem está logado, para o botão do menu virar o ícone da conta.
    recolher_login: a pessoa acabou de entrar, e o botão mostra a animação de virar o ícone (só uma vez)."""
    usuario = usuario_da_sessao()
    dados = {
        "paginas_do_menu": paginas_do_menu(),
        "usuario": usuario,
        "recolher_login": bool(usuario and session.pop("acabou_de_entrar", False)),
    }
    return dados


def perguntas_do_faq():
    """As perguntas e respostas da página FAQ, na ordem em que aparecem: (pergunta, resposta, link). O link é um botão
    embaixo da resposta, como (texto, endereço), ou None."""
    calculadora = ("Abrir a calculadora", "/enviar_pdf#calculadora")
    perguntas = [
        (
            "O que este site faz?",
            "Você envia o PDF de um contrato de financiamento de veículo e uma IA explica o documento em linguagem "
            "simples, aponta os pontos que vale conferir e mostra a norma que sustenta cada um.",
            None,
        ),
        (
            "Isso é um parecer jurídico?",
            "Não. É uma leitura assistida, que serve para você entender melhor o contrato. Em caso de dúvida ou "
            "de conflito com o banco, procure um advogado ou um órgão de defesa do consumidor.",
            None,
        ),
        (
            "Que tipo de PDF posso enviar?",
            f"PDFs com texto selecionável, de até {limite_de_envio_em_mb()} MB. PDFs digitalizados (fotos de papel) "
            "ainda não são lidos, porque o sistema não faz OCR.",
            None,
        ),
        (
            "Dá para ter uma estimativa sem enviar o PDF?",
            "Dá, com a calculadora do financiamento, na página Envie seu PDF. Você digita o valor do carro, a entrada, "
            "as parcelas e a parcela ou a taxa (e, se quiser, tarifas, seguros, IOF e CET). É uma conta rápida, que "
            "mostra quanto o financiamento custa de verdade, compara com a média do Banco Central e aponta o que "
            "vale conferir: quanto mais números, mais comparações. As contas são feitas no seu navegador: nada do "
            "que você digita é enviado ou guardado. Para ler as cláusulas, só enviando o PDF.",
            calculadora,
        ),
        (
            "De onde vem a média que a calculadora usa?",
            "É a taxa média de juros que o Banco Central publica para a compra de veículos por pessoa física (série "
            "20749); a calculadora mostra a taxa e o mês dela. Juros mais de 10% acima dela aparecem como Verificar "
            "e, a partir de uma vez e meia a média, como Atenção. As contas seguem a tabela Price (explicada logo "
            "abaixo da calculadora) e são uma estimativa, não um parecer jurídico.",
            None,
        ),
        (
            "O que significam Atenção, Verificar e Tudo certo?",
            "Atenção: pode haver cobrança ou cláusula irregular ou abusiva segundo as normas. Verificar: falta "
            "clareza ou informação, vale confirmar com o banco. Tudo certo: o ponto está claro e de acordo.",
            None,
        ),
        (
            "Como é calculada a nota de confiabilidade?",
            "Cada cláusula do seu contrato é comparada com as de contratos já analisados. A nota é a média de quão "
            "parecida cada assunto é com o mais parecido que o sistema já viu. Ela só aparece quando há contratos "
            "suficientes na base.",
            None,
        ),
        (
            "O que acontece com o meu arquivo?",
            "O site lê o texto do PDF e esconde CPF, CNPJ, e-mail e telefone. Depois, guarda só esse texto, as "
            "cláusulas, o nome do arquivo e o resultado da análise, num banco de dados privado, para comparar com "
            "outros contratos. O PDF é descartado. Nomes e endereços ainda não são escondidos. Se você estiver na "
            "sua conta, a análise também fica no seu histórico, até você apagar.",
            ("Ler a política de privacidade", "/politicas#privacidade"),
        ),
        (
            "Preciso criar uma conta?",
            "Não: a análise funciona sem conta. Com a conta, as suas análises ficam guardadas no Histórico PDF, para "
            "abrir de novo quando quiser, e o site avisa se você mandar o mesmo PDF duas vezes. Dá para entrar com "
            "e-mail e senha, com um código ou um link mandado por e-mail ou com o Google.",
            ("Entrar ou criar uma conta", "/entrar"),
        ),
        (
            "A IA pode errar?",
            "Pode. Ela usa apenas o texto do documento e as normas de referência do projeto, mas pode interpretar "
            "algo de forma incompleta. Por isso cada ponto mostra o trecho do contrato, para você conferir.",
            None,
        ),
    ]
    return perguntas


def pagina_inicio():
    """Página inicial. Se um login chegar por aqui (quando o endereço de volta não está liberado no Supabase, ele
    manda para o endereço principal do site), passa adiante para a página certa da conta."""
    if request.args.get("token_hash"):
        dados = {chave: request.args[chave] for chave in ("token_hash", "type") if chave in request.args}
        pagina = redirect(url_for("confirmar_link", **dados))
    elif request.args.get("code") or request.args.get("error_description"):
        nomes = ("code", "error", "error_description")
        dados = {chave: request.args[chave] for chave in nomes if chave in request.args}
        pagina = redirect(url_for("voltar_do_google", **dados))
    else:
        pagina = render_template("index.html", pagina_atual="index")

    return pagina


def pagina_enviar_pdf():
    """Página de envio do PDF."""
    pagina = render_template("enviar_pdf.html", pagina_atual="enviar_pdf", limite_mb=limite_de_envio_em_mb())
    return pagina


def pagina_faq():
    """Página de perguntas frequentes."""
    pagina = render_template("faq.html", pagina_atual="faq", perguntas=perguntas_do_faq())
    return pagina


def pagina_sobre():
    """Página "Sobre nós"."""
    pagina = render_template("sobre.html", pagina_atual="sobre")
    return pagina


def pagina_contato():
    """Página de contato."""
    email = (os.getenv("CONTATO_EMAIL") or "").strip()
    pagina = render_template("contato.html", pagina_atual="contato", email_contato=email)
    return pagina


def pagina_politicas():
    """Página "Políticas e termos": termos de uso, privacidade e cookies (o link fica no rodapé)."""
    pagina = render_template("politicas.html", pagina_atual="politicas")
    return pagina


def receber_pdf():
    """Recebe o PDF enviado (campo "pdf" do formulário), roda o detector e devolve o resultado em JSON.

    Com login: se a pessoa já analisou este mesmo PDF, devolve 409 com a análise anterior, até ela marcar que quer
    analisar de novo (campo "confirmou_repeticao"). Depois da análise, guarda o resultado no histórico da conta
    (campo "historico" da resposta: o endereço da análise guardada ou o aviso de que ela não foi guardada).
    """
    arquivo = request.files.get("pdf")
    nome_arquivo = arquivo.filename if arquivo else ""
    conteudo_pdf = arquivo.read() if arquivo else b""
    usuario = usuario_conectado()
    confirmou = request.form.get("confirmou_repeticao") == "sim"
    repetido = None if confirmou else analise_anterior(usuario, calcular_hash(conteudo_pdf))

    if repetido:
        resposta = {"erro": "Você já analisou este PDF. Confirme se quer analisar de novo.", "repetido": repetido}
        codigo = 409
    else:
        try:
            resposta = detectar(nome_arquivo, conteudo_pdf)
            resposta["historico"] = guardar_na_conta(usuario, nome_arquivo, conteudo_pdf, resposta)
            codigo = 200
        except ErroDeEnvio as erro:
            resposta = {"erro": erro.mensagem}
            codigo = erro.codigo

    return jsonify(resposta), codigo


def arquivo_grande_demais(erro):
    """Resposta quando o PDF passa do limite de tamanho (o Flask recusa antes de chegar ao detector)."""
    resposta = {"erro": f"O PDF passa do limite de {limite_de_envio_em_mb()} MB."}
    return jsonify(resposta), 413


def erro_inesperado(erro):
    """Resposta em JSON para erros inesperados (com debug=True o Flask mostra o erro completo no lugar disto)."""
    resposta = {"erro": "Erro inesperado no servidor. Tente de novo."}
    return jsonify(resposta), 500


def criar_app():
    """Monta o site: limite de tamanho, cookie do login, endereços das páginas (também as da conta), a rota que recebe
    o PDF e o menu de todas as páginas."""
    app = Flask(__name__, static_folder="public/static", static_url_path="/static")
    # limite do PDF + 1 MB de folga para o resto do formulário
    app.config["MAX_CONTENT_LENGTH"] = (limite_de_envio_em_mb() + 1) * 1024 * 1024
    configurar_login(app)

    app.add_url_rule("/", "index", pagina_inicio)
    app.add_url_rule("/enviar_pdf", "enviar_pdf", pagina_enviar_pdf)
    app.add_url_rule("/faq", "faq", pagina_faq)
    app.add_url_rule("/sobre", "sobre", pagina_sobre)
    app.add_url_rule("/contato", "contato", pagina_contato)
    app.add_url_rule("/politicas", "politicas", pagina_politicas)
    app.add_url_rule("/ler-pdf", "ler_pdf", receber_pdf, methods=["POST"])
    registrar_conta(app)
    app.context_processor(dados_de_todas_as_paginas)
    app.register_error_handler(413, arquivo_grande_demais)
    app.register_error_handler(500, erro_inesperado)

    return app


# Única variável fora de uma função: o Flask e a Vercel procuram uma variável chamada "app" neste arquivo.
app = criar_app()

if __name__ == "__main__":
    app.run(debug=True, port=5000)
