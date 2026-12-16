# O login do site: conversa com o Supabase Auth (conta com e-mail e senha, link ou código por e-mail, Google e senha
# nova) e guarda quem entrou num cookie assinado pelo próprio site (a "sessão" do Flask).
# Tudo passa pelo servidor: o navegador nunca recebe as chaves do Supabase.
# Precisa de SUPABASE_URL, SUPABASE_SECRET_KEY e FLASK_SECRET_KEY no .env; sem elas, as páginas da conta avisam que o
# login está desligado (o resto do site funciona normalmente).

import base64                        # texto seguro para endereços. Ex.: base64.urlsafe_b64encode(b"\xfb") → b"-w=="
import hashlib                       # resumo SHA-256 do segredo do Google. Ex.: hashlib.sha256(b"abc").digest()
import os                            # lê as variáveis do arquivo .env. Ex.: os.getenv("FLASK_SECRET_KEY")
import re                            # procura padrões num texto. Ex.: re.search(r"(\d+) seconds", "after 42 seconds")
import secrets                       # sorteia segredos impossíveis de adivinhar. Ex.: secrets.token_urlsafe(48)
import time                          # a hora atual em segundos. Ex.: time.time() → 1765800000.0
from contextlib import suppress      # ignora um erro de propósito. Ex.: with suppress(LoginErro): chamar_supabase(...)
from datetime import timedelta       # um intervalo de tempo. Ex.: timedelta(days=30)
from urllib.parse import urlencode   # monta o "?a=1&b=2" de um endereço. Ex.: urlencode({"a": 1, "b": 2}) → "a=1&b=2"

import httpx                         # faz pedidos HTTP ao Supabase. Ex.: httpx.request("POST", endereco, json={...})
from dotenv import load_dotenv       # carrega o arquivo .env para dentro do programa. Ex.: load_dotenv()
from flask import has_request_context, request, session   # o pedido atual e o cookie. Ex.: session["usuario"]
from werkzeug.middleware.proxy_fix import ProxyFix   # IP e https reais atrás da Vercel. Ex.: ProxyFix(app.wsgi_app)

load_dotenv()


class LoginErro(Exception):
    """Problema no login: a mensagem para a pessoa, o código do erro (do Supabase ou nosso, como "email_invalido") e
    o código HTTP da resposta (0 quando o Supabase nem respondeu)."""

    def __init__(self, mensagem, codigo="", codigo_http=400):
        super().__init__(mensagem)
        self.mensagem = mensagem
        self.codigo = codigo
        self.codigo_http = codigo_http


def login_configurado():
    """Diz se o login pode funcionar: precisa do endereço e da chave secret do Supabase e da chave da sessão."""
    configurado = all(os.getenv(nome) for nome in ("SUPABASE_URL", "SUPABASE_SECRET_KEY", "FLASK_SECRET_KEY"))
    return configurado


def configurar_login(app):
    """Liga o cookie da sessão, assinado com FLASK_SECRET_KEY: dura 30 dias, só o servidor lê (HttpOnly), não vai
    junto em pedidos de outros sites (SameSite=Lax) e, na Vercel, só anda por https. Na Vercel também lê o IP e o
    endereço reais de quem acessa (eles chegam nos cabeçalhos X-Forwarded-*)."""
    na_vercel = bool(os.getenv("VERCEL") or os.getenv("VERCEL_ENV"))
    app.config.update(
        SECRET_KEY=os.getenv("FLASK_SECRET_KEY") or None,
        SESSION_COOKIE_NAME="sessao",
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE="Lax",
        SESSION_COOKIE_SECURE=na_vercel,
        PERMANENT_SESSION_LIFETIME=timedelta(days=30),
    )

    if na_vercel:
        app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)


def mensagens_de_erro():
    """Os erros do Supabase Auth em português, pelo código do erro.
    Ex.: mensagens_de_erro()["invalid_credentials"] → "E-mail ou senha incorretos. Confira e tente de novo.\""""
    senha_errada = "E-mail ou senha incorretos. Confira e tente de novo."
    sessao_acabou = "A sua sessão terminou. Entre de novo."
    mensagens = {
        "invalid_credentials": senha_errada,
        "invalid_grant": senha_errada,
        "email_not_confirmed": "Este e-mail ainda não foi confirmado. Abra o e-mail que mandamos quando a conta "
        "foi criada, ou peça outro abaixo.",
        "user_already_exists": "Já existe uma conta com este e-mail. Entre com a senha ou use o Esqueci a senha.",
        "email_exists": "Já existe uma conta com este e-mail. Entre com a senha ou use o Esqueci a senha.",
        "weak_password": "A senha é fraca. Use pelo menos 8 caracteres, misturando letras e números.",
        "same_password": "A senha nova precisa ser diferente da atual.",
        "otp_expired": "O código está errado ou não vale mais. Confira o e-mail ou peça outro.",
        "email_address_invalid": "Este e-mail não parece certo. Confira e tente de novo.",
        "email_address_not_authorized": "O site ainda não consegue mandar e-mail para este endereço. Por enquanto, "
        "entre com o Google.",
        "over_email_send_rate_limit": "Muitos e-mails mandados agora. Espere alguns minutos e tente de novo.",
        "over_request_rate_limit": "Muitas tentativas seguidas. Espere alguns minutos e tente de novo.",
        "signup_disabled": "A criação de contas está desligada no momento.",
        "email_provider_disabled": "O login com e-mail está desligado no momento. Tente entrar com o Google.",
        "provider_disabled": "O login com o Google está desligado no momento. Tente entrar com o e-mail.",
        "user_banned": "Esta conta está bloqueada.",
        "reauthentication_needed": "Por segurança, crie a senha nova pelo Esqueci a senha.",
        "request_timeout": "O servidor de login demorou para responder. Tente de novo.",
        "validation_failed": "Confira os dados digitados e tente de novo.",
        "session_not_found": sessao_acabou,
        "session_expired": sessao_acabou,
        "refresh_token_not_found": sessao_acabou,
        "refresh_token_already_used": sessao_acabou,
        "user_not_found": sessao_acabou,
        "bad_jwt": sessao_acabou,
    }
    return mensagens


def explicar_erro(resposta):
    """Transforma uma resposta de erro do Supabase num LoginErro com a mensagem em português.
    Ex.: 400 {"error_code": "invalid_credentials"} → LoginErro("E-mail ou senha incorretos...", "invalid_credentials")
    """
    try:
        dados = resposta.json()
    except ValueError:
        dados = {}

    dados = dados if isinstance(dados, dict) else {}
    codigo = str(dados.get("error_code") or "")
    if not codigo and isinstance(dados.get("code"), str):
        codigo = dados["code"]
    if not codigo:
        codigo = str(dados.get("error") or ("over_request_rate_limit" if resposta.status_code == 429 else ""))
    original = str(dados.get("msg") or dados.get("message") or dados.get("error_description") or "")
    espera = re.search(r"after (\d+) seconds?", original)

    if espera:
        mensagem = f"Por segurança, espere {espera.group(1)} segundos antes de pedir outro e-mail."
    else:
        mensagem = mensagens_de_erro().get(codigo, "Não deu certo agora. Tente de novo daqui a pouco.")

    erro = LoginErro(mensagem, codigo, resposta.status_code)
    return erro


def chamar_supabase(metodo, caminho, dados=None, parametros=None, token=None):
    """Faz um pedido ao Supabase Auth e devolve o JSON da resposta ({} quando vem vazia). Se der errado, gera
    LoginErro. token: o token de acesso da pessoa, para agir em nome dela (trocar a senha, sair).
    Ex.: chamar_supabase("POST", "token", {"email": "ana@exemplo.com", "password": "..."}, {"grant_type": "password"})
    """
    endereco = f"{os.getenv('SUPABASE_URL', '').rstrip('/')}/auth/v1/{caminho}"
    cabecalhos = {"apikey": os.getenv("SUPABASE_SECRET_KEY", "")}

    if token:
        cabecalhos["Authorization"] = f"Bearer {token}"
    if has_request_context() and request.remote_addr:
        cabecalhos["Sb-Forwarded-For"] = request.remote_addr    # o IP de quem acessa, para o limite de tentativas

    try:
        resposta = httpx.request(metodo, endereco, json=dados, params=parametros, headers=cabecalhos, timeout=20)
    except httpx.HTTPError as erro:
        raise LoginErro(
            "Não consegui falar com o servidor de login. Tente de novo daqui a pouco.", "sem_conexao", 0
        ) from erro

    if resposta.is_error:
        raise explicar_erro(resposta)

    try:
        conteudo = resposta.json()
    except ValueError:
        conteudo = {}

    return conteudo


def guardar_sessao(dados):
    """Guarda no cookie quem entrou e os tokens do Supabase (o de acesso vale 1 hora; o de renovação traz outro).
    dados: a resposta de um login que deu certo. Ex.: {"access_token": "...", "refresh_token": "...",
    "expires_in": 3600, "user": {"id": "...", "email": "ana@exemplo.com"}}"""
    usuario = dados.get("user") or {}

    if not dados.get("access_token") or not usuario.get("id"):
        raise LoginErro("O servidor de login respondeu de um jeito inesperado. Tente de novo.", "sem_sessao", 502)

    validade = int(dados.get("expires_in") or 3600)
    session.permanent = True
    session["usuario"] = {"id": usuario["id"], "email": usuario.get("email") or ""}
    session["tokens"] = {
        "acesso": dados["access_token"],
        "renovacao": dados.get("refresh_token") or "",
        "expira_em": int(dados.get("expires_at") or time.time() + validade),
    }


def limpar_sessao():
    """Esquece quem entrou: apaga tudo o que estava no cookie da sessão."""
    session.clear()


def usuario_da_sessao():
    """Quem está logado, só pelo cookie, sem falar com o Supabase: {"id", "email"} ou None. Serve para o menu."""
    usuario = session.get("usuario") if has_request_context() else None

    if not isinstance(usuario, dict) or not usuario.get("id"):
        usuario = None

    return usuario


def renovar_sessao(renovacao):
    """Troca o token de renovação por tokens novos e devolve a sessão nova. O antigo deixa de valer."""
    dados = chamar_supabase("POST", "token", {"refresh_token": renovacao}, {"grant_type": "refresh_token"})
    return dados


def usuario_conectado():
    """Quem está logado, conferindo se a sessão ainda vale no Supabase: quando o token de acesso está para vencer, ele
    é renovado. Se a sessão acabou (senha trocada em outro lugar, conta apagada...), sai e devolve None.
    Se o Supabase não responder, continua com o cookie: um problema passageiro não desconecta ninguém."""
    usuario = usuario_da_sessao()
    tokens = session.get("tokens") or {}

    if usuario and tokens.get("expira_em", 0) - time.time() < 60:
        try:
            guardar_sessao(renovar_sessao(tokens.get("renovacao")))
        except LoginErro as erro:
            if 400 <= erro.codigo_http < 500 and erro.codigo_http != 429:
                limpar_sessao()
                usuario = None

    return usuario


def token_de_acesso():
    """O token de acesso de quem está logado (renovado se estiver para vencer), ou "" sem login."""
    usuario_conectado()
    token = (session.get("tokens") or {}).get("acesso") or ""
    return token


def entrar_com_senha(email, senha):
    """Entra com e-mail e senha e devolve a sessão do Supabase (tokens e usuário)."""
    dados = chamar_supabase("POST", "token", {"email": email, "password": senha}, {"grant_type": "password"})
    return dados


def criar_conta(email, senha, retorno):
    """Cria a conta com e-mail e senha. O Supabase manda o e-mail de confirmação, com o link (que abre o endereço
    "retorno") e o código. Devolve a resposta, que só traz "access_token" quando a confirmação de e-mail está
    desligada no Supabase (aí a pessoa já entra)."""
    dados = chamar_supabase("POST", "signup", {"email": email, "password": senha}, {"redirect_to": retorno})
    return dados


def reenviar_confirmacao(email, retorno):
    """Manda de novo o e-mail de confirmação de quem criou a conta e ainda não confirmou."""
    chamar_supabase("POST", "resend", {"type": "signup", "email": email}, {"redirect_to": retorno})


def enviar_codigo(email, retorno, criar=True):
    """Manda o e-mail com o código e o link de acesso. criar=True cria a conta se o e-mail ainda não tiver uma;
    criar=False (no "Esqueci a senha") só manda para quem já tem conta, sem contar se o e-mail existe ou não."""
    try:
        chamar_supabase("POST", "otp", {"email": email, "create_user": criar}, {"redirect_to": retorno})
    except LoginErro as erro:
        if criar or erro.codigo not in ("otp_disabled", "user_not_found", "signup_disabled"):
            raise


def entrar_com_codigo(email, codigo):
    """Confere o código de 6 dígitos que chegou por e-mail e devolve a sessão (a pessoa entra)."""
    dados = chamar_supabase("POST", "verify", {"type": "email", "email": email, "token": codigo})
    return dados


def entrar_com_link(token_hash, tipo):
    """Confere o link do e-mail (o token_hash que vem nele) e devolve a sessão.
    tipo: "email" (acesso ou confirmação da conta) ou "recovery" (senha nova)."""
    if not token_hash:
        raise LoginErro("Este link está incompleto. Peça outro e-mail.", "link_incompleto")

    try:
        dados = chamar_supabase("POST", "verify", {"type": tipo, "token_hash": token_hash})
    except LoginErro as erro:
        if erro.codigo in ("otp_expired", "validation_failed", "flow_state_not_found"):
            raise LoginErro(
                "Este link não vale mais: ele venceu ou já foi usado. Peça outro e-mail.", erro.codigo, erro.codigo_http
            ) from erro
        raise

    return dados


def enviar_link_de_senha_nova(email, retorno):
    """Manda o e-mail com o link para criar uma senha nova. Se o e-mail não tiver conta, nada é mandado, e a resposta
    é a mesma (assim ninguém descobre quais e-mails têm conta)."""
    chamar_supabase("POST", "recover", {"email": email}, {"redirect_to": retorno})


def trocar_senha(senha):
    """Troca a senha de quem está logado (age em nome da pessoa, com o token de acesso dela). Serve para a senha nova
    do "Esqueci a senha", em que a pessoa não sabe a senha antiga."""
    chamar_supabase("PUT", "user", {"password": senha}, token=token_de_acesso())


def trocar_senha_com_a_atual(email, atual, nova, confirmacao):
    """Troca a senha pela página Configurações, que pede a senha atual. A senha atual é conferida com um login novo
    no Supabase (e-mail e senha); a troca usa essa sessão nova, que fica valendo no cookie, e a anterior é encerrada.
    Gera LoginErro se faltar a senha atual, se a nova não servir ou se a atual estiver errada.
    Ex.: trocar_senha_com_a_atual("ana@exemplo.com", "senha-antiga", "senha-nova-123", "senha-nova-123")"""
    if not atual:
        raise LoginErro("Digite a sua senha atual.", "senha_atual_vazia")

    conferir_senha_nova(nova, confirmacao)
    if nova == atual:
        raise LoginErro("A senha nova precisa ser diferente da atual.", "same_password")

    try:
        dados = entrar_com_senha(email, atual)
    except LoginErro as erro:
        if erro.codigo in ("invalid_credentials", "invalid_grant"):
            raise LoginErro(
                "A senha atual não confere. Confira e tente de novo.", "senha_atual_errada", erro.codigo_http
            ) from erro
        raise

    anterior = (session.get("tokens") or {}).get("acesso")
    try:
        chamar_supabase("PUT", "user", {"password": nova}, token=dados.get("access_token"))
    except LoginErro:
        sair_no_supabase(dados.get("access_token"))    # a sessão aberta só para conferir a senha não fica sobrando
        raise

    guardar_sessao(dados)
    sair_no_supabase(anterior)


def sair_no_supabase(token=None):
    """Encerra uma sessão também no Supabase (o token de renovação dela deixa de valer): a do token dado ou, sem ele,
    a de quem está logado. Os erros são ignorados: a pessoa sai do site de qualquer jeito, porque o cookie é apagado
    logo depois."""
    token = token or (session.get("tokens") or {}).get("acesso")

    if token:
        with suppress(LoginErro):
            chamar_supabase("POST", "logout", parametros={"scope": "local"}, token=token)


def endereco_do_google(retorno):
    """Endereço da tela de login do Google, passando pelo Supabase. Guarda na sessão um segredo (PKCE) que, na volta,
    prova que o login começou neste mesmo navegador.
    Ex.: endereco_do_google("https://site/entrar/google/retorno") → "https://xyz.supabase.co/auth/v1/authorize?..."
    """
    verificador = secrets.token_urlsafe(48)
    desafio = base64.urlsafe_b64encode(hashlib.sha256(verificador.encode()).digest()).decode().rstrip("=")
    session["pkce"] = verificador
    parametros = {
        "provider": "google",
        "redirect_to": retorno,
        "code_challenge": desafio,
        "code_challenge_method": "s256",
    }
    endereco = f"{os.getenv('SUPABASE_URL', '').rstrip('/')}/auth/v1/authorize?{urlencode(parametros)}"
    return endereco


def entrar_com_google(codigo):
    """Troca o código que voltou do Google (pelo Supabase) pela sessão, usando o segredo guardado na ida."""
    verificador = session.pop("pkce", "")

    try:
        dados = chamar_supabase(
            "POST", "token", {"auth_code": codigo, "code_verifier": verificador}, {"grant_type": "pkce"}
        )
    except LoginErro as erro:
        raise LoginErro("Não deu para entrar com o Google. Tente de novo.", erro.codigo, erro.codigo_http) from erro

    return dados


def limpar_email(email):
    """O e-mail digitado sem espaços nas pontas e em letras minúsculas. Ex.: " Ana@Exemplo.com " → "ana@exemplo.com\""""
    limpo = (email or "").strip().lower()
    return limpo


def conferir_email(email):
    """Gera LoginErro se o e-mail estiver vazio ou fora do formato nome@dominio.
    Ex.: conferir_email("ana") → LoginErro("Este e-mail não parece certo...")"""
    if not email:
        raise LoginErro("Digite o seu e-mail.", "email_invalido")
    if len(email) > 254 or not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        raise LoginErro("Este e-mail não parece certo. Confira se ficou como nome@exemplo.com.", "email_invalido")


def conferir_senha(senha):
    """Gera LoginErro se a senha não foi digitada (na tela Entrar)."""
    if not senha:
        raise LoginErro("Digite a sua senha.", "senha_vazia")


def conferir_senha_nova(senha, confirmacao=None):
    """Gera LoginErro se a senha nova tiver menos de 8 caracteres ou mais de 72 bytes (o limite do Supabase) ou, quando
    há o campo de confirmação, se as duas senhas forem diferentes."""
    if len(senha) < 8:
        raise LoginErro("A senha precisa ter pelo menos 8 caracteres.", "senha_curta")
    if len(senha.encode()) > 72:
        raise LoginErro("A senha pode ter no máximo 72 caracteres.", "senha_longa")
    if confirmacao is not None and confirmacao != senha:
        raise LoginErro("As duas senhas estão diferentes. Digite a mesma senha nos dois campos.", "senhas_diferentes")


def conferir_formato_do_codigo(codigo):
    """Tira espaços e traços do código digitado e confere se sobraram só números (6 por padrão; o Supabase aceita até
    10). Devolve o código limpo ou gera LoginErro. Ex.: "123 456" → "123456\""""
    limpo = re.sub(r"[\s-]", "", codigo or "")

    if not limpo:
        raise LoginErro("Digite o código que chegou no seu e-mail.", "codigo_invalido")
    if not re.fullmatch(r"\d{6,10}", limpo):
        raise LoginErro("O código tem só números (6 dígitos). Confira e digite de novo.", "codigo_invalido")

    return limpo
