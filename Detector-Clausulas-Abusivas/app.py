# O servidor do site: mostra as páginas e recebe os PDFs enviados.
# Para abrir no computador:  python app.py   e acesse http://localhost:5000
# Os arquivos do site (CSS, JavaScript, modelos 3D) ficam em public/static: no computador o Flask os entrega;
# na Vercel, a pasta public/ é entregue direto pela CDN (mais rápido, com compressão e cache).

import os    # lê as variáveis do arquivo .env. Ex.: os.getenv("CONTATO_EMAIL")

from dotenv import load_dotenv    # carrega o arquivo .env para dentro do programa. Ex.: load_dotenv()
from flask import Flask, jsonify, render_template, request    # cria o site e as rotas. Ex.: app.add_url_rule("/", ...)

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
    (templates/menu.html e templates/rodape.html)."""
    dados = {"paginas_do_menu": paginas_do_menu()}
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
            "Antes da análise, CPF, CNPJ, e-mail e telefone são escondidos no texto. O PDF e o texto extraído são "
            "guardados em um armazenamento privado, usado para a análise e para a comparação entre contratos. "
            "Evite enviar documentos com dados pessoais que você não queira guardar.",
            ("Ler a política de privacidade", "/politicas#privacidade"),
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
    """Página inicial."""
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
    """Recebe o PDF enviado (campo "pdf" do formulário), roda o detector e devolve o resultado em JSON."""
    arquivo = request.files.get("pdf")
    nome_arquivo = arquivo.filename if arquivo else ""
    conteudo_pdf = arquivo.read() if arquivo else b""

    try:
        resposta = detectar(nome_arquivo, conteudo_pdf)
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
    """Monta o site: limite de tamanho, endereços das páginas, a rota que recebe o PDF e o menu de todas as páginas."""
    app = Flask(__name__, static_folder="public/static", static_url_path="/static")
    # limite do PDF + 1 MB de folga para o resto do formulário (50 MB é também o limite do armazenamento no Supabase)
    app.config["MAX_CONTENT_LENGTH"] = (limite_de_envio_em_mb() + 1) * 1024 * 1024

    app.add_url_rule("/", "index", pagina_inicio)
    app.add_url_rule("/enviar_pdf", "enviar_pdf", pagina_enviar_pdf)
    app.add_url_rule("/faq", "faq", pagina_faq)
    app.add_url_rule("/sobre", "sobre", pagina_sobre)
    app.add_url_rule("/contato", "contato", pagina_contato)
    app.add_url_rule("/politicas", "politicas", pagina_politicas)
    app.add_url_rule("/ler-pdf", "ler_pdf", receber_pdf, methods=["POST"])
    app.context_processor(dados_de_todas_as_paginas)
    app.register_error_handler(413, arquivo_grande_demais)
    app.register_error_handler(500, erro_inesperado)

    return app


# Única variável fora de uma função: o Flask e a Vercel procuram uma variável chamada "app" neste arquivo.
app = criar_app()

if __name__ == "__main__":
    app.run(debug=True, port=5000)
