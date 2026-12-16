# Guarda os envios no Supabase, nas tabelas: o texto do contrato (com os dados pessoais escondidos), a análise e as
# cláusulas. O PDF não é guardado: ele é lido na memória e descartado depois da leitura.
# Com login, cada análise também vai para o histórico da conta (tabela historico, da migração criar_historico).
# Teste de conexão (só lê, não grava nada):  python banco.py

import hashlib                       # "impressão digital" (hash) do PDF. Ex.: hashlib.sha256(b"abc").hexdigest()
import os                            # lê as variáveis do arquivo .env. Ex.: os.getenv("SUPABASE_URL")
import uuid                          # cria um código único. Ex.: str(uuid.uuid4()) → "9b2c…-…"
from contextlib import suppress      # ignora um erro de propósito. Ex.: with suppress(Exception): int("x")
from functools import lru_cache      # guarda o resultado de uma função. Ex.: @lru_cache em cima da função de conexão

from dotenv import load_dotenv       # carrega o arquivo .env para dentro do programa. Ex.: load_dotenv()
from supabase import create_client   # biblioteca do Supabase (banco de dados). Ex.: create_client(url, chave)

load_dotenv()


class BancoErro(Exception):
    """Erro do banco, com a mensagem em português."""


@lru_cache(maxsize=1)
def conectar_supabase():
    """Cria o cliente do Supabase com a URL e a chave secret do .env (só na primeira vez; depois reaproveita)."""
    url = os.getenv("SUPABASE_URL")
    chave = os.getenv("SUPABASE_SECRET_KEY")

    if not url or not chave:
        raise BancoErro("Faltam SUPABASE_URL e/ou SUPABASE_SECRET_KEY no arquivo .env.")

    try:
        cliente = create_client(url, chave)
    except Exception as erro:
        raise BancoErro(f"Não consegui conectar ao Supabase (confira a URL e a chave do .env): {erro}") from erro

    return cliente


def calcular_hash(conteudo_pdf):
    """Impressão digital do PDF: o mesmo arquivo sempre dá o mesmo código de 64 caracteres."""
    codigo = hashlib.sha256(conteudo_pdf).hexdigest()
    return codigo


def formatar_vetor(vetor):
    """Transforma a lista de números no texto que o banco entende: "[0.1,0.2,...]"."""
    texto = "[" + ",".join(str(numero) for numero in vetor) + "]"
    return texto


def guardar_contrato(nome_arquivo, conteudo_pdf, texto, paginas, origem="teste"):
    """Cria o registro do contrato e devolve o id dele. O PDF não é guardado: ficam só o texto, já com CPF, CNPJ,
    e-mail e telefone escondidos, e os dados do arquivo (nome, impressão digital, tamanho e páginas).

    O mesmo PDF pode ser enviado várias vezes: cada envio vira um contrato novo.
    origem: "teste" enquanto o projeto está em testes; troque para "producao" quando for para valer.
    """
    contrato_id = str(uuid.uuid4())
    linha = {
        "id": contrato_id,
        "nome_arquivo": nome_arquivo,
        "hash_sha256": calcular_hash(conteudo_pdf),
        "caminho_storage": None,    # vazio: o PDF é descartado depois da leitura
        "tamanho_bytes": len(conteudo_pdf),
        "paginas": paginas,
        "texto_extraido": texto.replace("\x00", ""),    # o banco não aceita o caractere nulo
        "anonimizado": False,    # nomes e endereços ainda não são escondidos
        "origem": origem,
        "status": "lido",
    }
    cliente = conectar_supabase()

    try:
        cliente.table("contratos").insert(linha).execute()
    except Exception as erro:
        raise BancoErro(f"Não consegui registrar o contrato no banco: {erro}") from erro

    return contrato_id


def guardar_analise(contrato_id, resultado, modelo, versao_prompt, nota=None):
    """Guarda uma análise do contrato (pode haver várias por contrato). Devolve o id da análise.

    resultado: lista ou dicionário simples com o que a análise encontrou.
    modelo e versao_prompt: quem fez a análise e com qual versão do prompt (ficam registrados para comparar depois).
    nota: de 0 a 100, ou None.
    """
    linha = {
        "contrato_id": contrato_id,
        "modelo": modelo,
        "versao_prompt": versao_prompt,
        "resultado": resultado,
        "nota_confiabilidade": nota,
    }
    cliente = conectar_supabase()

    try:
        resposta = cliente.table("analises").insert(linha).execute()
        cliente.table("contratos").update({"status": "analisado"}).eq("id", contrato_id).execute()
    except Exception as erro:
        raise BancoErro(f"Não consegui guardar a análise: {erro}") from erro

    analise_id = resposta.data[0]["id"]
    return analise_id


def guardar_clausulas(contrato_id, clausulas):
    """Guarda as cláusulas de um contrato e devolve quantas foram guardadas.

    clausulas: lista de {"ordem", "tipo", "texto", "embedding"}; o embedding pode ser None.
    """
    tamanho_do_lote = 50    # envia aos poucos para não ficar pesado
    linhas = []
    cliente = conectar_supabase()

    for clausula in clausulas:
        linhas.append({
            "contrato_id": contrato_id,
            "ordem": clausula["ordem"],
            "tipo": clausula["tipo"],
            "texto": clausula["texto"],
            "embedding": formatar_vetor(clausula["embedding"]) if clausula["embedding"] is not None else None,
        })

    try:
        for inicio in range(0, len(linhas), tamanho_do_lote):
            cliente.table("clausulas").insert(linhas[inicio:inicio + tamanho_do_lote]).execute()
    except Exception as erro:
        raise BancoErro(f"Não consegui guardar as cláusulas: {erro}") from erro

    quantidade = len(linhas)
    return quantidade


def marcar_erro(contrato_id):
    """Marca o contrato com status "erro" (usado quando algo falha depois de ele já estar guardado)."""
    with suppress(Exception):
        conectar_supabase().table("contratos").update({"status": "erro"}).eq("id", contrato_id).execute()


def buscar_clausulas_parecidas(vetor, limite=5, tipo=None):
    """Para as comparações futuras: devolve as cláusulas guardadas mais parecidas com o vetor.

    tipo: "juros", "multa"... para procurar só naquele assunto (ou None para todos).
    Cada item tem tipo, texto e similaridade (1.0 = idêntica).
    """
    parametros = {"consulta": formatar_vetor(vetor), "limite": limite, "tipo_filtro": tipo}
    cliente = conectar_supabase()

    try:
        resposta = cliente.rpc("buscar_clausulas_parecidas", parametros).execute()
    except Exception as erro:
        raise BancoErro(f"Não consegui buscar cláusulas parecidas: {erro}") from erro

    parecidas = resposta.data
    return parecidas


def contar_contratos_da_base(hash_excluido):
    """Quantos PDFs DIFERENTES há na base, sem contar o PDF de hash_excluido.

    Os reenvios do mesmo arquivo contam uma vez só (eles têm o mesmo hash).
    """
    cliente = conectar_supabase()

    try:
        resposta = (
            cliente.table("contratos").select("hash_sha256").neq("hash_sha256", hash_excluido).limit(1000).execute()
        )
    except Exception as erro:
        raise BancoErro(f"Não consegui contar os contratos da base: {erro}") from erro

    quantidade = len({linha["hash_sha256"] for linha in resposta.data})
    return quantidade


def buscar_clausulas_de_outros_contratos(vetor, hash_excluido, limite=3, tipo=None):
    """Acha as cláusulas mais parecidas com o vetor, só em contratos de outro PDF (hash diferente).

    Cada item tem tipo, similaridade (1.0 = idêntica), clausula_id e contrato_id.
    """
    parametros = {
        "consulta": formatar_vetor(vetor),
        "hash_excluido": hash_excluido,
        "limite": limite,
        "tipo_filtro": tipo,
    }
    cliente = conectar_supabase()

    try:
        resposta = cliente.rpc("buscar_clausulas_de_outros_contratos", parametros).execute()
    except Exception as erro:
        raise BancoErro(f"Não consegui comparar com os outros contratos: {erro}") from erro

    parecidas = resposta.data
    return parecidas


def guardar_no_historico(usuario_id, nome_arquivo, hash_pdf, resumo, resultado, *, contrato_id=None, analise_id=None):
    """Guarda uma análise no histórico da conta (tabela historico) e devolve o id dela.

    resumo: o que a lista do Histórico PDF mostra (tipo do documento, manchete, pontos de cada nível e nota).
    resultado: a análise completa, como a página de envio mostra, para abrir de novo depois.
    contrato_id e analise_id (sempre com o nome, como contrato_id=...): os registros do mesmo envio nas tabelas
    contratos e analises, ou None.
    """
    linha = {
        "usuario_id": usuario_id,
        "nome_arquivo": nome_arquivo,
        "hash_sha256": hash_pdf,
        "contrato_id": contrato_id,
        "analise_id": analise_id,
        "resumo": resumo,
        "resultado": resultado,
    }
    cliente = conectar_supabase()

    try:
        resposta = cliente.table("historico").insert(linha).execute()
    except Exception as erro:
        raise BancoErro(f"Não consegui guardar a análise no histórico: {erro}") from erro

    historico_id = resposta.data[0]["id"]
    return historico_id


def listar_historico(usuario_id, limite=100):
    """As análises da conta, da mais nova para a mais antiga, sem o resultado completo (que é pesado).
    Cada item tem id, criado_em, nome_arquivo e resumo.
    """
    cliente = conectar_supabase()

    try:
        resposta = (
            cliente.table("historico")
            .select("id, criado_em, nome_arquivo, resumo")
            .eq("usuario_id", usuario_id)
            .order("criado_em", desc=True)
            .limit(limite)
            .execute()
        )
    except Exception as erro:
        raise BancoErro(f"Não consegui ler o histórico: {erro}") from erro

    analises = resposta.data
    return analises


def buscar_no_historico(historico_id, usuario_id):
    """Uma análise do histórico, com o resultado completo, só se ela for da conta de usuario_id.
    Devolve None se ela não existir ou for de outra conta.
    """
    cliente = conectar_supabase()

    try:
        resposta = (
            cliente.table("historico")
            .select("id, criado_em, nome_arquivo, resumo, resultado")
            .eq("id", historico_id)
            .eq("usuario_id", usuario_id)
            .limit(1)
            .execute()
        )
    except Exception as erro:
        raise BancoErro(f"Não consegui abrir a análise do histórico: {erro}") from erro

    analise = resposta.data[0] if resposta.data else None
    return analise


def achar_pdf_repetido(usuario_id, hash_pdf):
    """A análise mais recente que a conta já fez do mesmo PDF (mesma impressão digital), com id, criado_em e
    nome_arquivo, ou None.
    """
    cliente = conectar_supabase()

    try:
        resposta = (
            cliente.table("historico")
            .select("id, criado_em, nome_arquivo")
            .eq("usuario_id", usuario_id)
            .eq("hash_sha256", hash_pdf)
            .order("criado_em", desc=True)
            .limit(1)
            .execute()
        )
    except Exception as erro:
        raise BancoErro(f"Não consegui procurar o PDF no histórico: {erro}") from erro

    anterior = resposta.data[0] if resposta.data else None
    return anterior


def apagar_do_historico(historico_id, usuario_id):
    """Apaga uma análise do histórico, só se ela for da conta de usuario_id. Devolve True se apagou."""
    cliente = conectar_supabase()

    try:
        resposta = cliente.table("historico").delete().eq("id", historico_id).eq("usuario_id", usuario_id).execute()
    except Exception as erro:
        raise BancoErro(f"Não consegui apagar a análise do histórico: {erro}") from erro

    apagou = bool(resposta.data)
    return apagou


def testar_conexao():
    """Lê a tabela de contratos, sem gravar nada. Devolve a mensagem de sucesso."""
    cliente = conectar_supabase()

    cliente.table("contratos").select("id", count="exact").limit(1).execute()

    mensagem = "Conexão com o Supabase OK."
    return mensagem


if __name__ == "__main__":
    try:
        resultado = testar_conexao()
    except BancoErro as erro:
        resultado = f"Erro: {erro}"
    except Exception as erro:
        resultado = f"Não foi possível conectar: {erro}"

    print(resultado)
