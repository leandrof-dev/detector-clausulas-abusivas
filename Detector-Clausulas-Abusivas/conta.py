# As páginas da conta: Entrar (senha, código ou link por e-mail e Google), Criar conta, Esqueci a senha, Sair (com a
# confirmação) e as páginas do menu do bonequinho: Histórico PDF (as análises guardadas e a página de cada uma), Meu
# pacote e Configurações (os dados da conta e a troca de senha). Também guarda cada análise no histórico de quem está
# logado e confere se a pessoa já analisou o mesmo PDF (o aviso de PDF repetido da página de envio).
# Tudo é ligado ao site por registrar_conta(app), chamada em app.py.

import re                                            # confere formatos. Ex.: re.fullmatch(r"[0-9a-f]{64}", texto)
import time                                          # a hora atual em segundos. Ex.: time.time() → 1765800000.0
from contextlib import suppress                      # ignora um erro de propósito. Ex.: with suppress(BancoErro): ...
from datetime import datetime, timedelta, timezone   # datas e fusos. Ex.: datetime.fromisoformat("2026-12-15T17:32")
from urllib.parse import urlparse                    # divide um endereço. Ex.: urlparse("https://a.com/x").path → "/x"

from flask import (   # páginas, avisos que aparecem uma vez (flash) e desvios. Ex.: redirect(url_for("historico"))
    flash,
    jsonify,
    redirect,
    render_template,
    request,
    session,
    url_for,
)

from banco import (
    BancoErro,
    achar_pdf_repetido,
    apagar_do_historico,
    buscar_no_historico,
    calcular_hash,
    guardar_no_historico,
    listar_historico,
)
from login import (
    LoginErro,
    conferir_email,
    conferir_formato_do_codigo,
    conferir_senha,
    conferir_senha_nova,
    criar_conta,
    endereco_do_google,
    entrar_com_codigo,
    entrar_com_google,
    entrar_com_link,
    entrar_com_senha,
    enviar_codigo,
    enviar_link_de_senha_nova,
    guardar_sessao,
    limpar_email,
    limpar_sessao,
    login_configurado,
    reenviar_confirmacao,
    renovar_sessao,
    sair_no_supabase,
    trocar_senha,
    trocar_senha_com_a_atual,
    usuario_conectado,
    usuario_da_sessao,
)


def aba_anterior():
    """A aba de onde a pessoa veio ("entrar", "criar" ou ""), para a pílula das abas Entrar e Criar conta deslizar
    dela até a aba atual. Vem do endereço da página anterior (Referer) e só vale se for deste site.
    Ex.: estava em https://site/entrar e clicou em "Criar conta" → "entrar\""""
    abas = {"/entrar": "entrar", "/criar-conta": "criar"}
    anterior = urlparse(request.referrer or "")
    aba = abas.get(anterior.path, "") if anterior.netloc == request.host else ""
    return aba


def pagina_de_login(tela, codigo_http=200, **dados):
    """A página de login (templates/entrar.html) numa das telas: "entrar", "criar", "codigo", "digitar", "esqueci",
    "enviado", "confirmar", "senha", "sair" ou "desligado". dados: o e-mail digitado, o erro, o campo com erro...
    Ex.: pagina_de_login("entrar", 400, email="ana@exemplo.com", erro="E-mail ou senha incorretos.")"""
    pagina = render_template("entrar.html", tela=tela, pagina_atual="conta", aba_anterior=aba_anterior(), **dados)
    resposta = (pagina, codigo_http)
    return resposta


def campo_do_erro(erro):
    """O campo do formulário que causou o erro, para marcá-lo e pôr o cursor nele: "email", "senha", "confirmacao",
    "codigo", "atual" (a senha atual, em Configurações) ou "" (erro geral).
    Ex.: LoginErro com o código "invalid_credentials" → "senha\""""
    campos = {
        "email_invalido": "email",
        "email_address_invalid": "email",
        "email_address_not_authorized": "email",
        "senha_atual_vazia": "atual",
        "senha_atual_errada": "atual",
        "senha_vazia": "senha",
        "senha_curta": "senha",
        "senha_longa": "senha",
        "weak_password": "senha",
        "same_password": "senha",
        "invalid_credentials": "senha",
        "invalid_grant": "senha",
        "senhas_diferentes": "confirmacao",
        "codigo_invalido": "codigo",
        "otp_expired": "codigo",
    }
    campo = campos.get(erro.codigo, "")
    return campo


def codigo_http_do_erro(erro):
    """O código HTTP da página que volta com um erro do login: 429 para muitas tentativas, 503 quando o Supabase não
    respondeu e 400 para o resto. Ex.: LoginErro com codigo_http 0 (sem conexão) → 503"""
    if erro.codigo_http == 429:
        codigo_http = 429
    elif erro.codigo_http == 0 or erro.codigo_http >= 500:
        codigo_http = 503
    else:
        codigo_http = 400

    return codigo_http


def tela_com_erro(tela, erro, **dados):
    """A tela de login de novo, com a mensagem do erro e o campo errado marcado (para o leitor de tela e o foco)."""
    resposta = pagina_de_login(
        tela, codigo_http_do_erro(erro), erro=erro.mensagem, campo_com_erro=campo_do_erro(erro), **dados
    )
    return resposta


def destino_seguro(texto):
    """Só aceita endereços deste site (começando com uma barra só e sem espaços), para o "depois" não levar a pessoa
    a outro site. Ex.: "/enviar_pdf" → "/enviar_pdf"; "//outro.site" ou "https://outro.site" → None"""
    limpo = (texto or "").strip()
    seguro = limpo if re.fullmatch(r"/(?!/)[\w\-./?=&#%]*", limpo, re.ASCII) else None
    return seguro


def guardar_destino():
    """Guarda para onde levar a pessoa depois de entrar (o "?depois=" do endereço), se for uma página deste site."""
    destino = destino_seguro(request.args.get("depois"))

    if destino:
        session["depois"] = destino


def entrar_e_seguir(dados, criar_senha=False):
    """Guarda a sessão de quem acabou de entrar e leva a pessoa à página certa: a tela de senha nova (criar_senha=True,
    depois do "Esqueci a senha"), a página de onde ela veio (o "depois") ou o Histórico PDF."""
    guardar_sessao(dados)
    depois = session.pop("depois", None)

    for chave in ("email_pendente", "motivo", "enviado_em", "pkce"):
        session.pop(chave, None)

    session["acabou_de_entrar"] = True    # o botão do menu mostra a animação de virar o ícone da conta
    if criar_senha:
        session["senha_nova"] = True
        depois = url_for("senha_nova")

    resposta = redirect(depois or url_for("historico"))
    return resposta


def mandar_email(email, motivo):
    """Manda o e-mail certo para o motivo: "cadastro" (confirmar a conta nova), "codigo" (entrar com código; cria a
    conta se o e-mail não tiver uma), "esqueci" (código, só para quem já tem conta) ou "senha" (link de senha nova).
    Os links dos e-mails abrem a página /entrar/confirmar deste site."""
    retorno = url_for("confirmar_link", _external=True)

    if motivo == "cadastro":
        reenviar_confirmacao(email, retorno)
    elif motivo == "senha":
        enviar_link_de_senha_nova(email, retorno)
    else:
        enviar_codigo(email, retorno, criar=motivo == "codigo")


def esperar_email(email, motivo):
    """Lembra o e-mail e o motivo do e-mail que foi mandado e leva para a tela seguinte: digitar o código ou, no link
    de senha nova, "Confira o seu e-mail"."""
    session["email_pendente"] = email
    session["motivo"] = motivo
    session["enviado_em"] = int(time.time())
    resposta = redirect(url_for("link_enviado" if motivo == "senha" else "digitar_codigo"))
    return resposta


def espera_para_reenviar():
    """Quantos segundos faltam para poder mandar o e-mail de novo (o Supabase pede 60 segundos entre um e outro)."""
    enviado_em = session.get("enviado_em") or 0
    espera = max(0, 60 - int(time.time() - enviado_em))
    return espera


def tela_entrar():
    """Página "Entrar" (/entrar): e-mail e senha, com os atalhos para o Google, o código por e-mail e o "Esqueci a
    senha". Quem já entrou vai direto para o Histórico PDF."""
    guardar_destino()
    email = limpar_email(request.values.get("email"))
    resposta = redirect(url_for("historico")) if usuario_da_sessao() else None

    if resposta is None and request.method == "POST":
        senha = request.form.get("senha", "")
        try:
            conferir_email(email)
            conferir_senha(senha)
            resposta = entrar_e_seguir(entrar_com_senha(email, senha))
        except LoginErro as erro:
            resposta = tela_com_erro("entrar", erro, email=email, nao_confirmado=erro.codigo == "email_not_confirmed")

    if resposta is None:
        resposta = pagina_de_login("entrar", email=email)

    return resposta


def tela_criar_conta():
    """Página "Criar conta" (/criar-conta): e-mail e senha. O Supabase manda um e-mail com o link e o código para
    confirmar. Quem já tem conta não recebe nada, e a tela não conta isso (assim ninguém descobre quais e-mails têm
    conta)."""
    guardar_destino()
    email = limpar_email(request.values.get("email"))
    resposta = redirect(url_for("historico")) if usuario_da_sessao() else None

    if resposta is None and request.method == "POST":
        senha = request.form.get("senha", "")
        try:
            conferir_email(email)
            conferir_senha_nova(senha)
            dados = criar_conta(email, senha, url_for("confirmar_link", _external=True))
            resposta = entrar_e_seguir(dados) if dados.get("access_token") else esperar_email(email, "cadastro")
        except LoginErro as erro:
            resposta = tela_com_erro("criar", erro, email=email)

    if resposta is None:
        resposta = pagina_de_login("criar", email=email)

    return resposta


def tela_pedir_codigo():
    """Página "Entrar com um código" (/entrar/codigo): manda um e-mail com um código e um link de acesso. Se o e-mail
    ainda não tiver conta, ela é criada sem senha (dá para criar uma depois, pelo "Esqueci a senha")."""
    guardar_destino()
    email = limpar_email(request.values.get("email"))
    resposta = redirect(url_for("historico")) if usuario_da_sessao() else None

    if resposta is None and request.method == "POST":
        try:
            conferir_email(email)
            mandar_email(email, "codigo")
            resposta = esperar_email(email, "codigo")
        except LoginErro as erro:
            resposta = tela_com_erro("codigo", erro, email=email)

    if resposta is None:
        resposta = pagina_de_login("codigo", email=email)

    return resposta


def tela_digitar_codigo():
    """Página "Digite o código" (/entrar/codigo/digitar), depois que o e-mail foi mandado. Com o código certo, a pessoa
    entra; se ela veio do "Esqueci a senha", segue para criar a senha nova."""
    email = session.get("email_pendente")
    motivo = session.get("motivo") or "codigo"
    resposta = None if email and motivo != "senha" else redirect(url_for("pedir_codigo"))

    if resposta is None and request.method == "POST":
        try:
            codigo = conferir_formato_do_codigo(request.form.get("codigo"))
            resposta = entrar_e_seguir(entrar_com_codigo(email, codigo), criar_senha=motivo == "esqueci")
        except LoginErro as erro:
            resposta = tela_com_erro("digitar", erro, email=email, motivo=motivo, espera=espera_para_reenviar())

    if resposta is None:
        resposta = pagina_de_login("digitar", email=email, motivo=motivo, espera=espera_para_reenviar())

    return resposta


def reenviar_email():
    """Botão "Mandar de novo" (/entrar/reenviar): manda o mesmo e-mail outra vez (confirmação da conta, código de
    acesso ou link de senha nova). Também atende o botão "Mandar a confirmação de novo" da tela Entrar, que manda o
    e-mail digitado lá."""
    email = limpar_email(request.form.get("email")) or session.get("email_pendente") or ""
    motivo = request.form.get("motivo") or session.get("motivo") or "codigo"
    motivo = motivo if motivo in ("cadastro", "codigo", "esqueci", "senha") else "codigo"
    resposta = None if email else redirect(url_for("entrar"))

    if resposta is None:
        try:
            conferir_email(email)
            mandar_email(email, motivo)
            flash("Mandamos o e-mail de novo. Se ele não chegar, confira a caixa de spam.")
            resposta = esperar_email(email, motivo)
        except LoginErro as erro:
            tela = "enviado" if motivo == "senha" else "digitar"
            resposta = tela_com_erro(tela, erro, email=email, motivo=motivo, espera=espera_para_reenviar())

    return resposta


def tela_esqueci_a_senha():
    """Página "Esqueci a senha" (/esqueci-a-senha): manda o link para criar uma senha nova ou, como alternativa, um
    código para entrar e criar a senha nova logo depois. A resposta é a mesma tendo conta ou não."""
    email = limpar_email(request.values.get("email"))
    resposta = None

    if request.method == "POST":
        motivo = "esqueci" if request.form.get("acao") == "codigo" else "senha"
        try:
            conferir_email(email)
            mandar_email(email, motivo)
            resposta = esperar_email(email, motivo)
        except LoginErro as erro:
            resposta = tela_com_erro("esqueci", erro, email=email)

    if resposta is None:
        resposta = pagina_de_login("esqueci", email=email)

    return resposta


def tela_link_enviado():
    """Página "Confira o seu e-mail" (/esqueci-a-senha/enviado), depois de mandar o link de senha nova."""
    email = session.get("email_pendente")

    if email and session.get("motivo") == "senha":
        resposta = pagina_de_login("enviado", email=email, motivo="senha", espera=espera_para_reenviar())
    else:
        resposta = redirect(url_for("esqueci_a_senha"))

    return resposta


def tela_confirmar_link():
    """Página que os links dos e-mails abrem (/entrar/confirmar?token_hash=...&type=...). Ela mostra um botão
    "Continuar" em vez de entrar sozinha, porque alguns serviços de e-mail abrem os links antes da pessoa (para checar
    vírus) e gastariam o link. Também atende os e-mails padrão do Supabase, em que o login vem depois do "#" do
    endereço: o JavaScript da página manda o token de renovação, que é conferido no Supabase."""
    tipo = request.values.get("type", "email")
    tipo = tipo if tipo in ("email", "recovery", "signup", "magiclink") else "email"
    token_hash = request.values.get("token_hash", "")
    renovacao = request.form.get("renovacao", "")
    resposta = None

    if request.method == "POST":
        try:
            dados = renovar_sessao(renovacao) if renovacao else entrar_com_link(token_hash, tipo)
            resposta = entrar_e_seguir(dados, criar_senha=tipo == "recovery")
        except LoginErro as erro:
            resposta = tela_com_erro("confirmar", erro, tipo=tipo, link_invalido=True)

    if resposta is None:
        resposta = pagina_de_login("confirmar", token_hash=token_hash, tipo=tipo)

    return resposta


def ir_para_o_google():
    """Botão "Continuar com o Google" (/entrar/google): leva para a tela do Google, passando pelo Supabase."""
    guardar_destino()
    resposta = redirect(endereco_do_google(url_for("voltar_do_google", _external=True)))
    return resposta


def voltar_do_google():
    """Volta do Google (/entrar/google/retorno?code=...): troca o código pela sessão e entra. Se a pessoa cancelou na
    tela do Google ou algo falhou, volta para a tela Entrar com o aviso."""
    codigo = request.args.get("code", "")

    if codigo:
        try:
            resposta = entrar_e_seguir(entrar_com_google(codigo))
        except LoginErro as erro:
            resposta = tela_com_erro("entrar", erro)
    else:
        cancelou = request.args.get("error") == "access_denied"
        mensagem = "Você cancelou o login com o Google." if cancelou else "Não deu para entrar com o Google."
        resposta = tela_com_erro("entrar", LoginErro(mensagem, "google"))

    return resposta


def sair():
    """Sair da conta (/sair). O "Sair" do menu do bonequinho abre a janela "Sair da conta?" (comum/menu-da-conta.js),
    que manda o POST: ele encerra a sessão no Supabase, apaga o cookie e volta para a tela Entrar. Sem JavaScript, o
    link abre esta mesma página (GET), com a mesma pergunta e o botão que confirma."""
    usuario = usuario_da_sessao()

    if request.method == "POST":
        sair_no_supabase()
        limpar_sessao()
        flash("Você saiu da sua conta.")
        resposta = redirect(url_for("entrar"))
    elif usuario:
        resposta = pagina_de_login("sair", email=usuario["email"])
    else:
        resposta = redirect(url_for("entrar"))

    return resposta


def data_por_extenso(texto):
    """A data e a hora do banco (em UTC) no horário de Brasília, por extenso.
    Ex.: "2026-12-15T17:32:10.123456+00:00" → "15 de dezembro de 2026, às 14:32\""""
    meses = [
        "janeiro", "fevereiro", "março", "abril", "maio", "junho",
        "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
    ]

    try:
        sem_fracao = re.sub(r"\.\d+", "", texto or "").replace("Z", "+00:00")    # o Python 3.10 não lê as frações
        momento = datetime.fromisoformat(sem_fracao).astimezone(timezone(timedelta(hours=-3)))
        dia = "1º" if momento.day == 1 else str(momento.day)
        por_extenso = f"{dia} de {meses[momento.month - 1]} de {momento.year}, às {momento:%H:%M}"
    except ValueError:
        por_extenso = ""

    return por_extenso


def resumo_da_analise(resultado):
    """O que a lista do histórico mostra de cada análise: o tipo do documento, a frase-resumo, quantos pontos de cada
    nível e a nota. Ex.: {"tipo_documento": "Cédula de crédito bancário", "manchete": "...",
    "contagem": {"atencao": 2, "verificar": 3, "ok": 5}, "nota": 81}"""
    leitura = resultado.get("leitura") or {}
    confiabilidade = resultado.get("confiabilidade") or {}
    contagem = {"atencao": 0, "verificar": 0, "ok": 0}

    for ponto in leitura.get("pontos") or []:
        nivel = ponto.get("nivel")
        if nivel in contagem:
            contagem[nivel] += 1

    resumo = {
        "tipo_documento": leitura.get("tipo_documento") or "",
        "manchete": leitura.get("manchete") or "",
        "contagem": contagem,
        "nota": confiabilidade.get("nota") if confiabilidade.get("disponivel") else None,
    }
    return resumo


def nivel_da_analise(contagem):
    """O nível mais sério que a análise achou, que dá a cor dela no Histórico PDF: "atencao" se achou algum ponto de
    atenção, "verificar" se achou algo para verificar e "ok" se estiver tudo certo.
    Ex.: nivel_da_analise({"atencao": 0, "verificar": 2, "ok": 5}) → "verificar\""""
    nivel = "ok"
    if int(contagem.get("verificar") or 0):
        nivel = "verificar"
    if int(contagem.get("atencao") or 0):
        nivel = "atencao"
    return nivel


def item_do_historico(linha):
    """Uma linha do histórico pronta para a página: nome do arquivo, data por extenso, resumo, o nível mais sério e o
    endereço. Ex.: {"id": "…", "nome": "contrato.pdf", "quando": "15 de dezembro de 2026, às 14:32", "nota": 81,
    "nivel": "atencao", ...}"""
    resumo = linha.get("resumo") or {}
    item = {
        "id": linha["id"],
        "nome": linha.get("nome_arquivo") or "contrato.pdf",
        "quando": data_por_extenso(linha.get("criado_em")),
        "quando_iso": linha.get("criado_em") or "",
        "tipo": resumo.get("tipo_documento") or "",
        "manchete": resumo.get("manchete") or "",
        "contagem": resumo.get("contagem") or {},
        "nota": resumo.get("nota"),
        "nivel": nivel_da_analise(resumo.get("contagem") or {}),
        "endereco": url_for("analise_da_conta", analise_id=linha["id"]),
    }
    return item


def ir_para_o_historico():
    """O endereço antigo de "Minha conta" (/conta): leva ao Histórico PDF, para os links e os favoritos antigos
    continuarem funcionando."""
    resposta = redirect(url_for("historico"))
    return resposta


def resumo_do_historico(analises):
    """Os números das três caixas do alto do Histórico PDF, que crescem conforme a pessoa usa o site: quantas análises
    estão guardadas, quantos pontos de atenção elas acharam ao todo e a data da mais recente.
    Ex.: {"total": 3, "atencao": 5, "ultima": "15 de dezembro de 2026, às 14:32"}"""
    numeros = {
        "total": len(analises),
        "atencao": sum(int(analise["contagem"].get("atencao") or 0) for analise in analises),
        "ultima": analises[0]["quando"] if analises else "",
    }
    return numeros


def pagina_do_historico():
    """Página "Histórico PDF" (/conta/historico): a explicação do que é a página, os números do histórico e as análises
    guardadas, da mais nova para a mais antiga."""
    usuario = usuario_conectado()
    analises = []
    problema = ""

    if usuario:
        session.pop("senha_nova", None)
        try:
            analises = [item_do_historico(linha) for linha in listar_historico(usuario["id"])]
        except BancoErro:
            problema = "Não consegui carregar o seu histórico agora. Tente de novo daqui a pouco."
        resposta = render_template(
            "historico.html",
            pagina_atual="historico",
            usuario=usuario,
            analises=analises,
            numeros=resumo_do_historico(analises),
            problema=problema,
        )
    else:
        resposta = redirect(url_for("entrar", depois=request.path))

    return resposta


def pagina_do_pacote():
    """Página "Meu pacote" (/conta/pacote): os pacotes ainda não existem, e a página avisa que eles vêm em breve."""
    usuario = usuario_conectado()

    if usuario:
        resposta = render_template("pacote.html", pagina_atual="pacote", usuario=usuario)
    else:
        resposta = redirect(url_for("entrar", depois=request.path))

    return resposta


def pagina_de_configuracoes():
    """Página "Configurações" (/conta/configuracoes): os dados da conta e a troca de senha. O nome, o nome do meio, o
    sobrenome e o celular ficam só no navegador (configuracoes.js); o e-mail é o da conta. A troca de senha (POST) pede
    a senha atual e volta para a própria página, com o aviso de que deu certo ou com o erro no campo certo."""
    usuario = usuario_conectado()
    resposta = None if usuario else redirect(url_for("entrar", depois=request.path))
    erro = None

    if resposta is None:
        session.pop("senha_nova", None)
    if resposta is None and request.method == "POST":
        try:
            trocar_senha_com_a_atual(
                usuario["email"],
                request.form.get("atual", ""),
                request.form.get("senha", ""),
                request.form.get("confirmacao", ""),
            )
            flash("Pronto! A sua senha nova já está valendo.")
            resposta = redirect(url_for("configuracoes", _anchor="senha"))
        except LoginErro as problema:
            erro = problema

    if resposta is None:
        pagina = render_template(
            "configuracoes.html",
            pagina_atual="configuracoes",
            usuario=usuario,
            erro=erro.mensagem if erro else "",
            campo_com_erro=campo_do_erro(erro) if erro else "",
        )
        resposta = (pagina, codigo_http_do_erro(erro) if erro else 200)

    return resposta


def tela_senha_nova():
    """Página "Crie uma senha nova" (/conta/senha), depois do "Esqueci a senha": a pessoa entrou pelo código ou pelo
    link do e-mail e cria a senha nova sem a antiga. Também serve para quem entrou com código ou com o Google e quer
    passar a entrar com senha (pelo mesmo "Esqueci a senha"). Fora desse caminho, a troca fica em Configurações, que
    pede a senha atual."""
    usuario = usuario_conectado()

    if not usuario:
        resposta = redirect(url_for("entrar", depois=request.path))
    elif not session.get("senha_nova"):
        resposta = redirect(url_for("configuracoes", _anchor="senha"))
    else:
        resposta = None

    if resposta is None and request.method == "POST":
        senha = request.form.get("senha", "")
        try:
            conferir_senha_nova(senha, request.form.get("confirmacao", ""))
            trocar_senha(senha)
            session.pop("senha_nova", None)
            flash("Pronto! A sua senha nova já está valendo.")
            resposta = redirect(url_for("historico"))
        except LoginErro as erro:
            resposta = tela_com_erro("senha", erro)

    if resposta is None:
        resposta = pagina_de_login("senha")

    return resposta


def pagina_da_analise(analise_id):
    """Página de uma análise guardada (/conta/analises/<id>): o mesmo resultado da página de envio, só para a conta
    que fez a análise. Mostra um aviso se ela não existir mais (404) ou se o banco não responder (503)."""
    usuario = usuario_conectado()
    resposta = None if usuario else redirect(url_for("entrar", depois=request.path))

    if resposta is None:
        try:
            linha = buscar_no_historico(str(analise_id), usuario["id"])
            codigo_http = 200 if linha else 404
        except BancoErro:
            linha = None
            codigo_http = 503
        dados = {"analise": item_do_historico(linha), "resultado": linha.get("resultado") or {}} if linha else {}
        pagina = render_template("analise.html", pagina_atual="historico", codigo_http=codigo_http, **dados)
        resposta = (pagina, codigo_http)

    return resposta


def apagar_analise(analise_id):
    """Botão "Apagar" de cada análise (/conta/analises/<id>/apagar): apaga do histórico, só se for desta conta."""
    usuario = usuario_conectado()

    if usuario:
        try:
            apagou = apagar_do_historico(str(analise_id), usuario["id"])
            flash("A análise foi apagada do seu histórico." if apagou else "Esta análise já tinha sido apagada.")
        except BancoErro:
            flash("Não consegui apagar a análise agora. Tente de novo daqui a pouco.", "erro")
        resposta = redirect(url_for("historico"))
    else:
        resposta = redirect(url_for("entrar", depois=url_for("historico")))

    return resposta


def analise_anterior(usuario, hash_pdf):
    """A análise mais recente que a pessoa já fez do PDF com esta impressão digital (hash SHA-256):
    {"id", "nome", "quando", "endereco"} ou None. Sem login, com um hash estranho ou com o banco fora do ar, devolve
    None: o aviso de PDF repetido é uma ajuda e não pode impedir ninguém de enviar."""
    repetido = None

    if usuario and re.fullmatch(r"[0-9a-f]{64}", hash_pdf or ""):
        with suppress(BancoErro):
            linha = achar_pdf_repetido(usuario["id"], hash_pdf)
            if linha:
                repetido = {
                    "id": linha["id"],
                    "nome": linha.get("nome_arquivo") or "",
                    "quando": data_por_extenso(linha.get("criado_em")),
                    "endereco": url_for("analise_da_conta", analise_id=linha["id"]),
                }

    return repetido


def conferir_pdf_repetido():
    """Pergunta da página de envio, antes de mandar o PDF (/conta/pdf-repetido?hash=...): a pessoa já analisou este
    arquivo? Recebe a impressão digital (SHA-256) calculada no navegador e devolve {"repetido": {...}} ou
    {"repetido": null}. Sem login, a resposta é sempre null."""
    repetido = analise_anterior(usuario_conectado(), (request.args.get("hash") or "").lower())
    resposta = jsonify({"repetido": repetido})
    return resposta


def guardar_na_conta(usuario, nome_arquivo, conteudo_pdf, resultado):
    """Guarda no histórico de quem está logado a análise que acabou de ser feita. Devolve o que a página de envio
    mostra: {"id", "endereco", "aviso"}, ou None sem login. Se o banco falhar, a análise aparece do mesmo jeito; só
    vem o aviso de que ela não ficou no histórico."""
    historico = None

    if usuario:
        registro = resultado.get("registro") or {}
        completo = {chave: valor for chave, valor in resultado.items() if chave not in ("registro", "historico")}
        try:
            historico_id = guardar_no_historico(
                usuario_id=usuario["id"],
                nome_arquivo=nome_arquivo,
                hash_pdf=calcular_hash(conteudo_pdf),
                resumo=resumo_da_analise(completo),
                resultado=completo,
                contrato_id=registro.get("contrato_id"),
                analise_id=registro.get("analise_id"),
            )
            endereco = url_for("analise_da_conta", analise_id=historico_id)
            historico = {"id": historico_id, "endereco": endereco, "aviso": None}
        except BancoErro:
            aviso = "A análise não ficou guardada no seu histórico, porque o banco de dados não respondeu."
            historico = {"id": None, "endereco": None, "aviso": aviso}

    return historico


def rotas_da_conta():
    """As páginas da conta: (endereço, nome da rota, função, métodos). O nome da rota é o que o url_for usa.
    Ex.: ("/entrar", "entrar", tela_entrar, ["GET", "POST"])"""
    ler_e_enviar = ["GET", "POST"]
    rotas = [
        ("/entrar", "entrar", tela_entrar, ler_e_enviar),
        ("/criar-conta", "criar_conta", tela_criar_conta, ler_e_enviar),
        ("/entrar/codigo", "pedir_codigo", tela_pedir_codigo, ler_e_enviar),
        ("/entrar/codigo/digitar", "digitar_codigo", tela_digitar_codigo, ler_e_enviar),
        ("/entrar/reenviar", "reenviar_email", reenviar_email, ["POST"]),
        ("/esqueci-a-senha", "esqueci_a_senha", tela_esqueci_a_senha, ler_e_enviar),
        ("/esqueci-a-senha/enviado", "link_enviado", tela_link_enviado, ["GET"]),
        ("/entrar/confirmar", "confirmar_link", tela_confirmar_link, ler_e_enviar),
        ("/entrar/google", "ir_para_o_google", ir_para_o_google, ["GET"]),
        ("/entrar/google/retorno", "voltar_do_google", voltar_do_google, ["GET"]),
        ("/sair", "sair", sair, ler_e_enviar),
        ("/conta", "conta", ir_para_o_historico, ["GET"]),
        ("/conta/historico", "historico", pagina_do_historico, ["GET"]),
        ("/conta/pacote", "pacote", pagina_do_pacote, ["GET"]),
        ("/conta/configuracoes", "configuracoes", pagina_de_configuracoes, ler_e_enviar),
        ("/conta/senha", "senha_nova", tela_senha_nova, ler_e_enviar),
        ("/conta/analises/<uuid:analise_id>", "analise_da_conta", pagina_da_analise, ["GET"]),
        ("/conta/analises/<uuid:analise_id>/apagar", "apagar_analise", apagar_analise, ["POST"]),
        ("/conta/pdf-repetido", "pdf_repetido", conferir_pdf_repetido, ["GET"]),
    ]
    return rotas


def login_desligado():
    """Antes de cada pedido: sem as chaves do login no .env, as páginas da conta mostram um aviso no lugar dos
    formulários (o resto do site continua igual)."""
    nomes = {rota[1] for rota in rotas_da_conta()}
    resposta = None

    if request.endpoint in nomes and not login_configurado():
        resposta = pagina_de_login("desligado", 503)

    return resposta


def recusar_pedido_de_outro_site():
    """Antes de cada pedido: recusa formulários e envios (POST) que saíram de outro site. O navegador sempre conta de
    onde o pedido saiu (o cabeçalho Origin); assim, um site de fora não consegue, por exemplo, apagar uma análise da
    pessoa nem entrar com outra conta no navegador dela."""
    origem = request.headers.get("Origin")
    resposta = None

    if request.method == "POST" and origem and origem != request.host_url.rstrip("/"):
        resposta = (jsonify({"erro": "Pedido recusado: ele saiu de outro site."}), 403)

    return resposta


def cabecalhos_de_privacidade(resposta):
    """Depois de cada pedido: as páginas da conta, e as páginas vistas por quem está logado, não ficam guardadas em
    cache (nem no navegador depois de sair, nem em servidores no caminho), porque mostram dados da pessoa."""
    if request.path.startswith(("/conta", "/entrar", "/criar-conta", "/esqueci-a-senha", "/sair")):
        resposta.headers["Cache-Control"] = "no-store"
    elif not request.path.startswith("/static") and usuario_da_sessao():
        resposta.headers["Cache-Control"] = "private, no-cache"

    return resposta


def registrar_conta(app):
    """Liga ao site as páginas da conta (rotas_da_conta) e as três proteções que rodam em todo pedido: a recusa de
    envios vindos de outro site, o aviso de login desligado e os cabeçalhos contra cache das páginas da pessoa."""
    for endereco, nome, funcao, metodos in rotas_da_conta():
        app.add_url_rule(endereco, nome, funcao, methods=metodos)

    app.before_request(recusar_pedido_de_outro_site)
    app.before_request(login_desligado)
    app.after_request(cabecalhos_de_privacidade)
