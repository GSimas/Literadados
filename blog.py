"""Blog do Literadados (spec RF-49, design D65): lê blog/*.md, valida e monta as páginas de /blog/.

Texto é escapado antes de virar HTML; só um subconjunto do Markdown é reconhecido. Rascunho não sai no build:
`python server.py rascunhos` mostra os rascunhos no servidor local.
"""
import html
import re
import shutil
import unicodedata
from datetime import date
from email.utils import format_datetime
from datetime import datetime, timezone
from pathlib import Path

import seo

e = seo.e
NOME = "Blog"  # DB-44: nome da seção no cabeçalho, nos títulos e no RSS
TIPOS = {"analise": "Análise", "opiniao": "Opinião", "relatorio": "Relatório", "resenha": "Resenha"}
ORIGENS = {"redacao", "leitor"}
OBRIGATORIOS = ["titulo", "data", "autor", "tipo", "lugares", "resumo"]
CAMPOS = {*OBRIGATORIOS, "subtitulo", "bio", "autor_link", "origem", "rascunho", "resposta_a", "atualizado"}
MESES = "janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro".split()
LIMITE_ARQUIVO_MB, ARQUIVOS = 10, ("docx", "odt", "pdf", "txt", "md")  # os mesmos do Worker (MAX_ARQUIVO, ARQUIVOS)

ICONE = "M6 3.5h8.5l4 4v13H6zM14.5 3.5v4h4M9 12h6.5M9 16h6.5"


# ---------- Markdown (CA-49.3) ----------
def _inline(t: str, ugc: bool) -> str:
    guardados = []

    def link(m):
        rel = ' rel="nofollow ugc noopener"' if ugc else ' rel="noopener"'
        guardados.append(f'<a href="{m[2]}"{rel if m[2].startswith("http") else ""}>{m[1]}</a>')
        return f"\0{len(guardados) - 1}\0"

    t = e(t.replace("\0", ""))
    t = re.sub(r"\[([^\]]+)\]\(((?:https?://|/(?!/)|#)[^\s)]*)\)", link, t)
    t = re.sub(r"(https?://[^\s<\0]*[^\s<\0.,;:!?)])()", lambda m: link([None, m[1], m[1]]), t)  # endereço solto também vira link
    t = re.sub(r"\*\*(?=\S)(.+?)(?<=\S)\*\*", r"<b>\1</b>", t)
    t = re.sub(r"\*(?=\S)(.+?)(?<=\S)\*", r"<i>\1</i>", t)
    for _ in guardados:  # um link pode estar dentro do texto de outro trecho já guardado
        t = re.sub("\0(\\d+)\0", lambda m: guardados[int(m[1])], t)
    return re.sub(r"(<a [^>]*>)(.*?)</a>", lambda m: m[1] + re.sub(r"\*(?=\S)(.+?)(?<=\S)\*", r"<i>\1</i>", m[2]) + "</a>", t)


def _celulas(linha: str) -> list[str]:
    return [c.strip() for c in linha.strip().strip("|").split("|")]


def barras(linhas: list[str], ugc=False) -> str:
    """Bloco `barras` (CA-49.4): 1ª linha = título | coluna do nome | coluna do número; as outras = nome | número | nota.
    `*` no começo destaca a linha; a nota diz por quê, para a cor não ser a única informação."""
    cab = _celulas(linhas[0]) if linhas else []
    if len(cab) != 3 or len(linhas) < 2:
        raise ValueError("bloco barras: a 1ª linha é 'título | coluna do nome | coluna do número', e falta ao menos uma linha de dados")
    dados = []
    for l in linhas[1:]:
        c = [*_celulas(l.lstrip("* ")), ""][:3]
        if len(c) < 2 or not re.fullmatch(r"\d+(\.\d+)?", c[1]):
            raise ValueError(f"bloco barras: número inválido em '{l.strip()}' (use só dígitos, com ponto decimal)")
        dados.append((c[0], float(c[1]), c[2], l.lstrip().startswith("*")))
    maior = max(v for _, v, *_ in dados) or 1
    num = lambda v: seo.fmt(int(v)) if v == int(v) else f"{v}".replace(".", ",")
    corpo = "".join(f'<tr{" class=bl-destaque" if d else ""}><th scope="row">{_inline(n, ugc)}{f" <span class=bl-nota>{_inline(nota, ugc)}</span>" if nota else ""}'
                    f'<span class="bl-barra" aria-hidden="true" style="--v:{100 * v / maior:.1f}%"></span></th><td class="num">{num(v)}</td></tr>' for n, v, nota, d in dados)
    return (f'<table class="tabela bl-barras"><caption>{_inline(cab[0], ugc)}</caption><thead><tr><th scope="col">{_inline(cab[1], ugc)}</th>'
            f'<th scope="col" class="num">{_inline(cab[2], ugc)}</th></tr></thead><tbody>{corpo}</tbody></table>')


def _medidas(arq: Path) -> tuple[int, int]:
    """Largura e altura de um WebP com perda (o que o cwebp grava), para a página não pular quando a foto chega."""
    b = arq.read_bytes()[:30] if arq.exists() else b""
    if b[8:16] != b"WEBPVP8 ":
        raise ValueError(f"imagem '{arq.name}': não está em blog/imagens/ ou não é WebP (use cwebp -q 78 -resize 1280 0)")
    return tuple(int.from_bytes(b[k:k + 2], "little") & 0x3FFF for k in (26, 28))


IMAGEM = re.compile(r"!\[(.*)\]\(([a-z0-9-]+\.webp)\)$")


def figura(alt: str, nome: str, legenda: str, pasta: Path, base: str) -> str:
    """Foto (CA-49.13): `![descrição](arquivo.webp)` e, na linha de baixo, a legenda com o crédito."""
    if not alt.strip() or not legenda:
        raise ValueError(f"imagem '{nome}': falta a descrição entre colchetes ou a legenda com o crédito na linha de baixo")
    w, h = _medidas(pasta / nome)
    return (f'<figure class="bl-figura"><img src="{base}{nome}" alt="{e(alt.strip())}" width="{w}" height="{h}" loading="lazy" decoding="async">'
            f"<figcaption>{_inline(legenda, False)}</figcaption></figure>")


def markdown(txt: str, ugc=False, imagens: Path | None = None, base="") -> str:
    """Títulos (## e ###), parágrafo, listas, citação, tabela, `barras`, negrito, itálico e link. O resto fica como texto.
    Foto só com a pasta `imagens`, que o texto de leitor não recebe."""
    saida, linhas, i = [], txt.replace("\r\n", "\n").split("\n"), 0
    ini = re.compile(r"-{3,}$|#{1,6} |[-*] |\d+[.)] |>|\||```")
    while i < len(linhas):
        l = linhas[i].rstrip()
        if not l.strip():
            i += 1
        elif l.startswith("```"):
            fim = next((k for k in range(i + 1, len(linhas)) if linhas[k].startswith("```")), None)
            if fim is None:
                raise ValueError("bloco ``` sem fechamento")
            bloco = linhas[i + 1:fim]
            saida.append(barras([b for b in bloco if b.strip()], ugc) if l[3:].strip() == "barras" else f"<pre>{e(chr(10).join(bloco))}</pre>")
            i = fim + 1
        elif re.fullmatch(r"-{3,}", l):
            saida.append("<hr>")
            i += 1
        elif m := re.match(r"(#{1,6}) +(.+)", l):
            n = 2 if len(m[1]) < 3 else 3  # o h1 é o título da página
            saida.append(f"<h{n}>{_inline(m[2], ugc)}</h{n}>")
            i += 1
        elif re.match(r"[-*] |\d+[.)] ", l):
            tag, padrao = ("ol", r"\d+[.)] +") if l[0].isdigit() else ("ul", r"[-*] +")
            itens = []
            while i < len(linhas) and re.match(padrao, linhas[i]):
                itens.append(re.sub(padrao, "", linhas[i].rstrip(), count=1))
                i += 1
            saida.append(f"<{tag}>" + "".join(f"<li>{_inline(x, ugc)}</li>" for x in itens) + f"</{tag}>")
        elif l.startswith(">"):
            cit = []
            while i < len(linhas) and linhas[i].startswith(">"):
                cit.append(linhas[i].lstrip("> ").rstrip())
                i += 1
            saida.append(f"<blockquote><p>{'<br>'.join(_inline(x, ugc) for x in cit)}</p></blockquote>")
        elif l.startswith("|") and i + 1 < len(linhas) and re.fullmatch(r"\|[\s:|-]+", linhas[i + 1].strip()):
            cab, alin = _celulas(l), [c.endswith(":") for c in _celulas(linhas[i + 1])]
            cls = lambda k: ' class="num"' if k < len(alin) and alin[k] else ""
            i += 2
            corpo = []
            while i < len(linhas) and linhas[i].startswith("|"):
                corpo.append(_celulas(linhas[i]))
                i += 1
            saida.append('<div class="rolagem" tabindex="0" role="region" aria-label="Tabela"><table class="tabela"><thead><tr>' + "".join(f'<th scope="col"{cls(k)}>{_inline(c, ugc)}</th>' for k, c in enumerate(cab)) + "</tr></thead><tbody>"
                         + "".join("<tr>" + "".join(f"<td{cls(k)}>{_inline(c, ugc)}</td>" for k, c in enumerate(r)) + "</tr>" for r in corpo) + "</tbody></table></div>")
        else:
            par = [l]
            i += 1
            foto = imagens and IMAGEM.match(l)
            while i < len(linhas) and linhas[i].strip() and not ini.match(linhas[i]):
                par.append(linhas[i].rstrip())
                i += 1
            if foto:
                saida.append(figura(foto[1], foto[2], " ".join(p.strip() for p in par[1:]), imagens, base))
            else:
                saida.append(f"<p>{_inline(' '.join(p.strip() for p in par), ugc)}</p>")
    return "\n".join(saida)


# ---------- links para o que existe no site (CA-49.15) ----------
def _chave(s: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", s.replace("’", "'").lower()) if unicodedata.category(c) != "Mn").strip()


def _unicos(pares) -> dict:
    """{chave: valor} só do que não se repete: nome de dois donos não diz para onde levar."""
    vistos = {}
    for k, v in pares:
        vistos.setdefault(k, set()).add(v)
    return {k: next(iter(v)) for k, v in vistos.items() if len(v) == 1}


def indice_links(con) -> tuple[dict, dict]:
    """(nomes, livros): {nome: endereço} e {título sem acento nem caixa: (endereço, autores)}. Os mesmos endereços da busca (build.exportar_busca)."""
    nomes = _unicos(con.execute("""
        WITH premiaveis AS (SELECT pessoa_id FROM v_participacao UNION SELECT pessoa_id FROM jurado UNION SELECT pessoa_id FROM distincao),
             cenario AS (SELECT municipio FROM v_cenario)
        SELECT nome, CASE WHEN id IN (FROM premiaveis) THEN '/pessoas/' || id || '/' ELSE '/mapeamento.html#/pessoa/' || id END FROM pessoa
        UNION ALL SELECT nome, url FROM autor_ufsc WHERE pessoa_id IS NULL AND url IS NOT NULL
        UNION ALL SELECT nome, '/premios.html#/editora/' || id FROM editora WHERE id IN (SELECT editora_id FROM indicacao)
        UNION ALL SELECT nome, CASE WHEN municipio IN (FROM cenario) THEN '/mapeamento.html#/livraria/' ELSE '/livrarias.html#/livraria/' END || id FROM livraria
        UNION ALL SELECT nome, CASE WHEN municipio IN (FROM cenario) THEN '/mapeamento.html#/clube/' ELSE '/clubes.html#/clube/' END || id FROM clube
        UNION ALL SELECT nome, '/eventos.html#/evento/' || id FROM evento
        UNION ALL SELECT nome, '/concursos.html#/concurso/' || id FROM concurso
        UNION ALL SELECT nome, '/premios/' || id || '/' FROM premio""").fetchall())
    # Nome de uma palavra só confunde ("Todavia", "Rede"): esse o texto liga à mão. Jabuti e Oceanos não têm outro sentido no blog.
    nomes = {n: u for n, u in nomes.items() if " " in n} | {"Jabuti": "/premios/jabuti/", "Oceanos": "/premios/oceanos/"}
    livros = _unicos((_chave(t), (u, a or "")) for t, u, a in con.execute("""
        SELECT o.titulo, CASE WHEN o.id IN (SELECT obra_id FROM indicacao) THEN '/premios.html#/obra/' ELSE '/mapeamento.html#/obra/' END || o.id,
               (SELECT string_agg(DISTINCT p.nome, '|' ORDER BY p.nome) FROM (SELECT obra_id, pessoa_id, papel FROM autoria UNION SELECT obra_id, pessoa_id, papel FROM mapeamento_autoria) a
                JOIN pessoa p ON p.id = a.pessoa_id WHERE a.obra_id = o.id AND a.papel = 'autor') FROM obra o""").fetchall())
    return nomes, livros


def ligar(corpo: str, nomes: dict, livros: dict, lugares: dict) -> str:
    """Liga cada menção a algo do site. Livro: só título em itálico ou nome de linha de `barras`; título de uma palavra pede o autor no texto.
    Pessoa, editora, livraria, clube, evento, concurso e prêmio: nome completo e único na base. Cidade e estado: só os de `lugares`.
    O link escrito à mão vale mais. ponytail: homônimo de fora da base não é percebido; a prévia mostra os links para conferir."""
    texto = html.unescape(re.sub(r"<[^>]+>", " ", corpo))
    alvos = {n: f'<a href="{e(u)}"{" rel=noopener" if u.startswith("http") else ""}>{e(n)}</a>' for n, u in nomes.items() if n in texto} | lugares
    rx = re.compile(rf"(?<!\w)(?:{'|'.join(re.escape(n) for n in sorted(alvos, key=len, reverse=True))})(?!\w)") if alvos else None

    def trecho(t, tag):
        limpo = html.unescape(t)
        if tag in ("<i>", '<th scope="row">') and (livro := livros.get(_chave(limpo))):
            url, autores = livro
            if " " in limpo.strip() or any(a in texto for a in autores.split("|") if a):
                return f'<a href="{e(url)}">{t.strip()}</a>' + (" " if t.endswith(" ") else "")
        if not rx:
            return t
        r, fim = "", 0
        for m in rx.finditer(limpo):
            r += e(limpo[fim:m.start()]) + alvos[m[0]]
            fim = m.end()
        return r + e(limpo[fim:]) if fim else t

    saida, fora, tag = [], True, ""
    for p in re.split(r"(<[^>]+>)", corpo):
        if p.startswith("<"):
            tag = p
            if re.match(r"</?(a|pre)\b", p):
                fora = p[1] == "/"
        elif fora and p.strip():
            p = trecho(p, tag)
        saida.append(p)
    return "".join(saida)


# ---------- leitura e validação (CA-49.1, CA-49.2) ----------
def _data(v: str) -> date:
    try:
        return date.fromisoformat(v)
    except ValueError:
        raise ValueError(f"data inválida: '{v}' (use AAAA-MM-DD)") from None


def ler_texto(arq: Path, terr: dict) -> dict:
    m = re.match(r"---\n(.*?)\n---\n(.*)", arq.read_text(encoding="utf-8").replace("\r\n", "\n"), re.S)
    if not m:
        raise ValueError("falta o cabeçalho entre linhas ---")
    t = {}
    for l in m[1].split("\n"):
        if not l.strip() or l.startswith("#"):
            continue
        k, sep, v = l.partition(":")
        k, v = k.strip(), v.strip()
        if not sep or k not in CAMPOS:
            raise ValueError(f"campo desconhecido no cabeçalho: '{k}'")
        t[k] = v
    if faltam := [k for k in OBRIGATORIOS if not t.get(k)]:
        raise ValueError(f"falta no cabeçalho: {', '.join(faltam)}")
    if not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", arq.stem) or arq.stem in ("enviar", "recebido"):
        raise ValueError("nome do arquivo vira endereço: use letras minúsculas sem acento, números e hífen")
    if t["tipo"] not in TIPOS:
        raise ValueError(f"tipo '{t['tipo']}' não existe (use {', '.join(TIPOS)})")
    t["origem"] = t.get("origem") or "redacao"
    if t["origem"] not in ORIGENS:
        raise ValueError(f"origem '{t['origem']}' não existe (use redacao ou leitor)")
    if t.get("rascunho", "sim") not in ("sim", "nao"):
        raise ValueError("rascunho: use sim ou nao")
    if t.get("autor_link") and not re.match(r"https?://", t["autor_link"]):
        raise ValueError("autor_link: use um endereço http(s)")
    t["rascunho"] = t.get("rascunho", "sim") == "sim"
    t["data"] = _data(t["data"])
    t["atualizado"] = _data(t["atualizado"]) if t.get("atualizado") else None
    t["lugares"] = [c.strip() for c in t["lugares"].split(",") if c.strip()]
    if ruins := [c for c in t["lugares"] if c not in terr]:
        raise ValueError(f"lugar fora da base: {', '.join(ruins)} (use BR ou o código do IBGE da região, UF ou município)")
    t["slug"], t["url"] = arq.stem, f"/blog/{arq.stem}/"
    da_redacao = t["origem"] == "redacao"
    t["html"] = markdown(m[2].strip(), not da_redacao, arq.parent / "imagens" if da_redacao else None, t["url"])
    # Capa (CA-49.17): a foto que abre o texto. Está à vista logo de cara, então não espera a rolagem.
    capa = re.match(r'<figure class="bl-figura"><img src="([^"]+)" alt="[^"]*" width="(\d+)" height="(\d+)"', t["html"])
    t["capa"] = {"src": capa[1], "w": int(capa[2]), "h": int(capa[3])} if capa else None
    if capa:
        t["html"] = t["html"].replace('loading="lazy" decoding="async"', 'fetchpriority="high"', 1)
    t["imagens"] = [arq.parent / "imagens" / n for n in re.findall(r'<img src="[^"]*/([^"/]+)"', t["html"])]
    if not t["html"]:
        raise ValueError("o texto está vazio")
    # Versão em áudio (CA-49.21). ponytail: a duração sai do tamanho, porque o arquivo é sempre MP3 de 64 kbps constantes (spec/design.md).
    audio = arq.parent / "audio" / f"{arq.stem}.mp3"
    t["audio"] = {"arq": audio, "src": f"{t['url']}audio.mp3", "s": audio.stat().st_size // 8000} if audio.exists() else None
    t["palavras"] = len(m[2].split())
    t["corpo"] = m[2].strip()  # o que a Diadorim lê (CA-49.16)
    return t


def territorios(con) -> dict:
    return {r["codigo"]: r for r in seo._linhas(con, "SELECT codigo, nome, tipo, pai, sigla FROM territorio")}


def ler(con, pasta: Path, rascunhos=False) -> list[dict]:
    """Textos publicáveis, do mais novo para o mais antigo. Todo arquivo de blog/ é validado, inclusive o rascunho.
    Rascunho da redação fica em blog/, com `rascunho: sim`. blog/rascunhos/ guarda texto de leitor ainda não aceito,
    fica fora do git (o repositório é público) e só é lida na prévia."""
    terr, textos = territorios(con), []
    for arq in [*sorted(pasta.glob("*.md")), *(sorted((pasta / "rascunhos").glob("*.md")) if rascunhos else [])]:
        try:
            t = ler_texto(arq, terr)
        except ValueError as x:
            raise ValueError(f"{arq.relative_to(pasta.parent).as_posix()}: {x}") from None
        t["rascunho"] = t["rascunho"] or arq.parent.name == "rascunhos"
        textos.append(t)
    slugs, indice = {t["slug"] for t in textos}, indice_links(con) if textos else ()
    for t in textos:
        if t.get("resposta_a") and t["resposta_a"] not in slugs:
            raise ValueError(f"blog/{t['slug']}.md: resposta_a '{t['resposta_a']}' não existe")
        t["nomes"] = [nome_lugar(terr, c) for c in t["lugares"]]
        t["acima"] = sorted({a for c in t["lugares"] for a in ascendentes(terr, c)})
        t["html"] = ligar(t["html"], *indice, {terr[c]["nome"]: seo.lnk_mun(c, terr[c]["nome"]) if len(c) == 7 else f'<a href="/premios.html#/uf/{terr[c]["sigla"]}">{e(terr[c]["nome"])}</a>'
                                               for c in t["lugares"] if terr[c]["tipo"] in ("municipio", "uf")})
    return sorted((t for t in textos if rascunhos or not t["rascunho"]), key=lambda t: (-t["data"].toordinal(), t["slug"]))


def ascendentes(terr: dict, codigo: str) -> list[str]:
    """O lugar e os que o contêm, sem o país: texto nacional não aparece no filtro de um estado, nem o contrário."""
    r = [codigo]
    while (p := terr[r[-1]]["pai"]) and terr[p]["tipo"] != "pais":
        r.append(p)
    return r


def nome_lugar(terr: dict, c: str) -> str:
    t = terr[c]
    return f"{t['nome']} ({terr[t['pai']]['sigla']})" if t["tipo"] == "municipio" else t["nome"]


# ---------- páginas ----------
def por_extenso(d: date) -> str:
    return f"{d.day}{'º' if d.day == 1 else ''} de {MESES[d.month - 1]} de {d.year}"


def leitura(t) -> str:
    return f"{max(1, round(t['palavras'] / 200))} min de leitura"


def _lugares_html(t) -> str:
    return ", ".join(seo.lnk_mun(c, n) if len(c) == 7 else e(n) for c, n in zip(t["lugares"], t["nomes"]))


def _selos(t) -> str:
    return f'<span class="bl-selo">{TIPOS[t["tipo"]]}</span>' + ('<span class="bl-selo leitor">Texto de leitor</span>' if t["origem"] == "leitor" else "") + ('<span class="bl-selo rascunho">Rascunho</span>' if t["rascunho"] else "")


def _capa(t) -> str:
    """Capa no cartão (CA-49.17). Descrição e crédito estão no texto, a um clique; aqui a imagem repete o título, então fica muda.
    ponytail: a mesma foto de 1280 px da página, com loading=lazy; miniatura se a lista ficar pesada."""
    if not (c := t["capa"]):
        return f'<span class="bl-capa bl-capa-padrao" aria-hidden="true">{seo.icone_modulo("blog/")}</span>'
    return f'<img class="bl-capa" src="{c["src"]}" alt="" width="{c["w"]}" height="{c["h"]}" loading="lazy" decoding="async">'


def _cartao(t) -> str:
    return (f'<li class="bl-cartao" data-tipo="{t["tipo"]}" data-lugares="{" ".join(t["acima"])}">{_capa(t)}<div><p class="bl-meta">{_selos(t)} <span>{e(", ".join(t["nomes"]))}</span></p>'
            f'<h2><a href="{t["url"]}">{e(t["titulo"])}</a></h2><p>{e(t["resumo"])}</p>'
            f'<p class="muted pequeno">{e(t["autor"])} · <time datetime="{t["data"]}">{por_extenso(t["data"])}</time> · {leitura(t)}</p></div></li>')


def _opcoes(terr, textos) -> str:
    grupos = {"pais": "País", "regiao": "Regiões", "uf": "Estados", "municipio": "Municípios"}
    codigos = {c for t in textos for c in t["acima"]}
    r = ""
    for tipo, rot in grupos.items():
        do_tipo = sorted((nome_lugar(terr, c), c) for c in codigos if terr[c]["tipo"] == tipo)
        if do_tipo:
            r += f'<optgroup label="{rot}">' + "".join(f'<option value="{c}">{e(n)}</option>' for n, c in do_tipo) + "</optgroup>"
    return r


def chat() -> dict:
    """O chat da Diadorim (CA-49.19): o painel e a janela de exportar vêm da página de Prêmios, onde são escritos."""
    s = (Path(__file__).parent / "web" / "premios.html").read_text(encoding="utf-8")
    painel, janela = (re.search(rx, s, re.S)[0] for rx in (r"<!-- Diadorim.*?</section>", r'<dialog id="exportar".*?</dialog>'))
    return {"modulo": "blog", "fim": f"""\n{painel}\n{janela}\n<script type="module" src="/blog.js"></script>"""}


def pagina_lista(textos, terr) -> str:
    tipos = [k for k in TIPOS if any(t["tipo"] == k for t in textos)]
    filtros = f"""<form class="bl-filtros" id="bl-filtros" hidden>
<label>Tipo <select id="bl-tipo"><option value="">Todos</option>{"".join(f'<option value="{k}">{TIPOS[k]}</option>' for k in tipos)}</select></label>
<label>Lugar <select id="bl-lugar"><option value="">Todos</option>{_opcoes(terr, textos)}</select></label>
<p id="bl-conta" class="muted pequeno" role="status"></p></form>""" if textos else ""
    lista = f'<ul class="bl-lista" id="bl-lista">{"".join(map(_cartao, textos))}</ul>' if textos else '<p class="cartao">Os primeiros textos estão em revisão. O seu pode ser um deles.</p>'
    corpo = f"""<section class="secao"><header class="secao-cab"><p class="sobretitulo">{NOME}</p><h1>Os dados, lidos e discutidos</h1>
<p class="lead">Os módulos do Literadados mostram os números. Aqui eles viram análise, opinião e resenha, do país inteiro ou de uma cidade só, também com textos de quem lê o site.</p>
<p class="bl-acoes"><a class="botao" href="/blog/enviar/">Enviar um texto</a> <a class="chip-link" href="/blog/feed.xml">RSS</a></p></header>
{filtros}
{lista}</section>
"""
    ld = [{"@context": "https://schema.org", "@type": "Blog", "name": f"{NOME} do Literadados", "url": f"{seo.SITE}/blog/", "inLanguage": "pt-BR", "publisher": seo.AUTOR,
           "blogPost": [{"@type": "BlogPosting", "headline": t["titulo"], "url": seo.SITE + t["url"], "datePublished": str(t["data"])} for t in textos]}]
    return seo.pagina("/blog/", f"{NOME}: análise, opinião e resenha sobre literatura e leitura | Literadados",
                      "Análises, opiniões, relatórios e resenhas sobre literatura e leitura no Brasil, com recorte por cidade, estado ou região, da redação e de leitores.",
                      corpo, ld, [(NOME, "/blog/")], cabeca=FEED, **chat())


def comentarios(t) -> str:
    """Seção de comentários (CA-49.20): o Garrul se monta em #garrul quando blog.js o carrega. O endereço do texto é a chave da conversa: se mudar, os comentários ficam órfãos."""
    return f"""<section class="bl-comentarios" id="comentarios" aria-labelledby="bl-com-t"><h2 id="bl-com-t">Reações e comentários</h2>
<p class="muted">Reaja com um toque ou escreva um comentário. Não precisa de conta: para comentar, assine com seu nome ou um apelido. Todo comentário é lido antes de aparecer aqui.</p>
<div id="garrul" data-slug="{t["slug"]}" data-api="{seo.COMENTARIOS}" data-title="{e(t["titulo"])}" data-url="{seo.SITE + t["url"]}" data-published="{t["data"]}T12:00:00Z" data-lang="pt" data-remember="off"></div>
<p id="bl-com-erro" class="muted" role="status" hidden>Os comentários e as reações não carregaram. Tente de novo mais tarde.</p>
<noscript><p>Os comentários e as reações precisam de JavaScript.</p></noscript>
<details class="pequeno muted"><summary>O que fica guardado</summary><p>O comentário, o nome que você escrever, a data, o navegador usado e um código feito a partir do seu endereço de internet (IP), que serve para barrar spam. O IP em si não é guardado. O navegador é apagado do comentário depois de 90 dias; o código continua ligado ao nome que você usou. Da reação ficam só qual foi, a data e o mesmo código, para não contar duas vezes: quem usa a mesma internet divide a mesma reação. Se você entrar com a conta do Google, ficam também o nome, o e-mail, a foto e o número da conta, e um cookie que mantém a entrada por 30 dias: o nome e a foto aparecem no comentário, o e-mail não. A verificação antispam é do Cloudflare. Para apagar um comentário seu, use <a href="/sobre.html#sugerir">Corrigir um dado</a>.</p></details>
</section>"""


def player(t) -> str:
    """Player da versão em áudio (CA-49.21). Sem JavaScript fica o do navegador; web/blog.js troca pelo do Literadados."""
    if not (a := t["audio"]):
        return ""
    tempo = f"{a['s'] // 60}:{a['s'] % 60:02}"
    icone = lambda d, cls="": f'<svg{cls} viewBox="0 0 24 24" aria-hidden="true"><path d="{d}"/></svg>'
    volta = lambda dir, d, rot: f'<button type="button" class="bl-som-pulo" data-pulo="{dir}15" aria-label="{rot} 15 segundos">{icone(d)}<span aria-hidden="true">15</span></button>'
    return f"""<section class="bl-som" id="bl-som" aria-labelledby="bl-som-t">
<audio src="{a["src"]}" controls preload="none"></audio>
<div class="bl-som-ui" hidden>
<button type="button" class="bl-som-tocar" aria-label="Ouvir">{icone("M8 5v14l11-7z", ' class="tocar"')}{icone("M7 5h4v14H7zM13 5h4v14h-4z", ' class="pausar"')}</button>
<input type="range" min="0" max="{a["s"]}" step="1" value="0" aria-label="Posição no áudio">
<p class="bl-som-tempo" aria-hidden="true"><span>0:00</span> / <span>{tempo}</span></p>
<p class="bl-som-botoes">{volta("-", "M4 4v5h5M4.6 9A8 8 0 1 1 4 13", "Voltar")}{volta("", "M20 4v5h-5M19.4 9A8 8 0 1 0 20 13", "Avançar")}<button type="button" class="bl-som-ritmo" aria-label="Velocidade: 1×">1×</button></p>
</div>
<p class="bl-som-rotulo"><b id="bl-som-t">Ouça este texto</b> <span>Voz sintética, feita com ElevenLabs</span> <a href="{a["src"]}" download="{t["slug"]}.mp3">Baixar o MP3</a></p>
<p class="bl-som-erro" role="status" hidden>O áudio não carregou. Tente de novo ou baixe o MP3.</p>
</section>"""


def pagina_texto(t, terr, por_slug) -> str:
    url = seo.SITE + t["url"]
    autor = f'<a href="{e(t["autor_link"])}" rel="noopener{" nofollow ugc" if t["origem"] == "leitor" else ""}">{e(t["autor"])}</a>' if t.get("autor_link") else e(t["autor"])
    aviso = '<p class="cartao bl-aviso"><b>Rascunho.</b> Ainda não foi publicado nem revisado pelo autor.</p>' if t["rascunho"] else ""
    resposta = por_slug.get(t.get("resposta_a"))
    em_resposta = f'<p class="muted">Em resposta a <a href="{resposta["url"]}">{e(resposta["titulo"])}</a>.</p>' if resposta else ""
    de_leitor = "<p>Texto enviado por leitor e revisado antes de sair. A opinião é de quem assina.</p>" if t["origem"] == "leitor" else ""
    corpo = f"""<article class="secao bl-texto"><header class="secao-cab"><p class="bl-meta">{_selos(t)} <span>{_lugares_html(t)}</span></p><h1>{e(t["titulo"])}</h1>
{f'<p class="lead">{e(t["subtitulo"])}</p>' if t.get("subtitulo") else ""}
<p class="muted">Por {autor} · <time datetime="{t["data"]}">{por_extenso(t["data"])}</time>{f' · atualizado em {por_extenso(t["atualizado"])}' if t["atualizado"] else ""} · {leitura(t)}</p></header>
{aviso}{em_resposta}{player(t)}
<div class="bl-corpo">
{t["html"]}
</div>
<aside class="cartao bl-fim" aria-label="Sobre este texto">
{f'<p><b>{e(t["autor"])}</b>: {e(t["bio"])}</p>' if t.get("bio") else ""}{de_leitor}
<p><b>Discorda, ou conhece os números da sua cidade?</b> Escreva uma resposta. Ela passa por revisão antes de sair aqui.</p>
<p class="bl-acoes"><a class="botao" href="/blog/enviar/?resposta={t["slug"]}">Responder com um texto</a> <a class="chip-link" href="/sobre.html#sugerir">Corrigir um dado</a></p>
<p class="muted pequeno">Texto sob <a href="{seo.LICENCA_URL}deed.pt-br" rel="license noopener">{seo.LICENCA}</a>: republique com crédito e link. Para citar: {e(t["autor"])}. {e(t["titulo"])}. <i>Literadados</i>, {por_extenso(t["data"])}. Disponível em: {url}.</p>
</aside>
{comentarios(t)}</article>"""
    ld = [{"@context": "https://schema.org", "@type": "BlogPosting", "headline": t["titulo"], "description": t["resumo"], "url": url, "mainEntityOfPage": url, "inLanguage": "pt-BR",
           "datePublished": str(t["data"]), "dateModified": str(t["atualizado"] or t["data"]), "author": {"@type": "Person", "name": t["autor"], **({"url": t["autor_link"]} if t.get("autor_link") else {})},
           "publisher": seo.AUTOR, "license": seo.LICENCA_URL, "articleSection": TIPOS[t["tipo"]], "wordCount": t["palavras"], **({"image": seo.SITE + t["capa"]["src"]} if t["capa"] else {}),
           **({"audio": {"@type": "AudioObject", "contentUrl": seo.SITE + t["audio"]["src"], "encodingFormat": "audio/mpeg", "duration": f"PT{t['audio']['s']}S"}} if t["audio"] else {}),
           "contentLocation": [{"@type": "Place", "name": n} for n in t["nomes"]], "isPartOf": {"@type": "Blog", "name": f"{NOME} do Literadados", "url": f"{seo.SITE}/blog/"}}]
    return seo.pagina(t["url"], f"{t['titulo']} | Literadados", t["resumo"][:300], corpo, ld, [(NOME, "/blog/"), (t["titulo"], t["url"])], og_tipo="article", imagem=seo.SITE + t["capa"]["src"] if t["capa"] else None,
                      cabeca=FEED + ('\n<meta name="robots" content="noindex">' if t["rascunho"] else ""), robots=not t["rascunho"], **chat())


def pagina_enviar() -> str:
    campo = lambda rot, dica, controle, id_: f'<label><span>{rot}{f" <span class=muted id={id_}-dica>({dica})</span>" if dica else ""}</span> {controle}</label>'
    corpo = f"""<section class="secao"><header class="secao-cab"><p class="sobretitulo">{NOME}</p><h1>Envie o seu texto</h1>
<p class="lead">Resenha, opinião, análise ou relatório sobre literatura e leitura. Pode ser sobre o Brasil todo ou sobre a biblioteca do seu bairro.</p></header>
<div class="bl-passos"><ol>
<li><b>Você envia</b> o arquivo do texto pelo formulário, sem cadastro.</li>
<li><b>Uma pessoa lê.</b> Se o texto for sair ou pedir algum ajuste, escrevemos para você antes.</li>
<li><b>O texto sai</b> no {NOME.lower()} com a sua assinatura.</li></ol>
<p>Usou número? Diga de onde veio. Raça de uma pessoa só entra com autodeclaração pública, como no resto do site.</p></div>
<!-- O Worker recebe em /contribuir, guarda o arquivo no R2 e os campos no D1 (tabela texto) e avisa por e-mail (CA-49.10, D65). Nada é publicado sozinho. -->
<form class="cartao form-sugerir bl-form" id="bl-form" method="POST" action="/contribuir" enctype="multipart/form-data">
<p class="sr"><label>Não preencha: <input name="campo-isca" tabindex="-1" autocomplete="off"></label></p>
<input type="hidden" name="resposta" id="bl-resposta"><p id="bl-resposta-nota" class="muted" hidden></p>
<label>Tipo <select name="tipo" id="bl-f-tipo" required>{"".join(f'<option value="{k}">{r}</option>' for k, r in sorted(TIPOS.items(), key=lambda x: x[0] != "resenha"))}</select></label>
{campo("Lugar", "opcional", '<input name="lugar" id="bl-f-lugar" maxlength="120" placeholder="Cidade, estado ou região de que o texto fala" aria-describedby="bl-f-lugar-dica">', "bl-f-lugar")}
<label class="bl-toda">Título <input name="titulo" id="bl-f-titulo" required maxlength="160"></label>
<label class="bl-toda">Arquivo do texto <span class="bl-arq"><input type="file" name="arquivo" id="bl-f-arquivo" required accept="{",".join("." + x for x in ARQUIVOS)}" data-max-mb="{LIMITE_ARQUIVO_MB}" aria-describedby="bl-f-arquivo-dica"><span class="bl-arq-botao" aria-hidden="true">Escolher arquivo</span><span class="bl-arq-nome" id="bl-f-arquivo-nome" aria-hidden="true">Nenhum arquivo escolhido</span></span></label>
<p id="bl-f-arquivo-dica" class="muted pequeno">Word (.docx), LibreOffice (.odt), PDF, .txt ou .md, com até {LIMITE_ARQUIVO_MB} MB. No Google Docs, use Arquivo › Fazer download.</p>
{campo("Descrição e observações", "opcional, não é publicado", '<textarea name="descricao" id="bl-f-descricao" rows="5" maxlength="2000" placeholder="Do que o texto trata e o que precisamos saber antes de ler" aria-describedby="bl-f-descricao-dica"></textarea>', "bl-f-descricao")}
{campo("Fontes", "opcional", '<textarea name="fontes" id="bl-f-fontes" rows="3" maxlength="2000" placeholder="Links, livros e documentos que você usou" aria-describedby="bl-f-fontes-dica"></textarea>', "bl-f-fontes")}
{campo("Assinatura", "publicada", '<input name="assinatura" id="bl-f-assinatura" required maxlength="120" placeholder="Nome, nome literário ou pseudônimo" aria-describedby="bl-f-assinatura-dica">', "bl-f-assinatura")}
{campo("Uma linha sobre você", "opcional, publicada", '<input name="bio" id="bl-f-bio" maxlength="200" placeholder="Ex.: bibliotecária em Lages" aria-describedby="bl-f-bio-dica">', "bl-f-bio")}
{campo("E-mail", "não é publicado", '<input name="email" id="bl-f-email" type="email" required maxlength="200" autocomplete="email" aria-describedby="bl-f-email-dica">', "bl-f-email")}
<p class="bl-aceite"><input type="checkbox" name="aceite" id="bl-f-aceite" value="sim" required><label for="bl-f-aceite">O texto é meu, e aceito que ele saia no Literadados sob a licença <a href="{seo.LICENCA_URL}deed.pt-br" rel="license noopener">{seo.LICENCA}</a>.</label></p>
<p class="muted pequeno">Com essa licença o texto continua seu, e qualquer pessoa pode republicar com o seu crédito. O e-mail serve só para falarmos sobre este texto. Para retirar o texto ou apagar os seus dados, é só pedir, antes ou depois de publicado, em <a href="mailto:contato@guma.digital">contato@guma.digital</a>.</p>
<p id="bl-erro" class="bl-erro" role="alert" hidden></p>
<p class="bl-enviar"><span id="bl-espera" class="muted pequeno" role="status"></span><button type="submit" class="botao">Enviar para revisão</button></p>
</form></section>
<script type="module" src="/blog-enviar.js"></script>"""
    return seo.pagina("/blog/enviar/", f"Envie o seu texto para o {NOME.lower()} | Literadados",
                      "Envie resenha, opinião, análise ou relatório sobre literatura e leitura, do Brasil ou da sua cidade. Todo texto passa por revisão antes de sair.",
                      corpo, [], [(NOME, "/blog/"), ("Enviar um texto", "/blog/enviar/")])


def pagina_recebido() -> str:
    corpo = """<section class="secao"><header class="secao-cab"><p class="sobretitulo">Obrigado</p><h1>Recebemos o seu texto</h1>
<p class="lead">Uma pessoa vai ler. Se ele for sair ou pedir algum ajuste, escrevemos para o e-mail que você deixou. Nada é publicado sozinho.</p></header>
<p><a class="botao" href="/blog/">Voltar ao blog</a></p></section>"""
    return seo.pagina("/blog/recebido/", "Texto recebido | Literadados", "O texto foi recebido e vai para revisão.", corpo, [], [(NOME, "/blog/"), ("Texto recebido", "/blog/recebido/")], robots=False)


FEED = f'\n<link rel="alternate" type="application/rss+xml" title="{NOME} do Literadados" href="/blog/feed.xml">'


def paginas(textos, terr) -> dict:
    por_slug = {t["slug"]: t for t in textos}
    return {"blog/index.html": pagina_lista(textos, terr), "blog/enviar/index.html": pagina_enviar(), "blog/recebido/index.html": pagina_recebido(),
            **{f"blog/{t['slug']}/index.html": pagina_texto(t, terr, por_slug) for t in textos}}


def copiar_midia(textos, web: Path):
    """Fotos e áudio vão para a pasta da página: os de um rascunho só saem na prévia (CA-49.2)."""
    for t in textos:
        for arq in t["imagens"]:
            shutil.copyfile(arq, web / "blog" / t["slug"] / arq.name)
        if t["audio"]:
            shutil.copyfile(t["audio"]["arq"], web / "blog" / t["slug"] / "audio.mp3")


def feed(textos) -> str:
    quando = lambda d: format_datetime(datetime(d.year, d.month, d.day, 12, tzinfo=timezone.utc))
    itens = "".join(f"<item><title>{e(t['titulo'])}</title><link>{seo.SITE}{t['url']}</link><guid>{seo.SITE}{t['url']}</guid><pubDate>{quando(t['data'])}</pubDate>"
                    f"<category>{TIPOS[t['tipo']]}</category><description>{e(t['resumo'])}</description></item>\n" for t in textos[:30])
    return (f'<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>{NOME} do Literadados</title><link>{seo.SITE}/blog/</link>'
            f"<description>Análise, opinião e resenha sobre literatura e leitura no Brasil</description><language>pt-BR</language>\n{itens}</channel></rss>\n")


def linha_portal(textos) -> str:
    """CA-49.7: o texto mais novo, numa linha do portal; sem texto publicado, nada."""
    return f'<p class="portal-blog"><a href="{textos[0]["url"]}"><b>No {NOME.lower()}:</b> {e(textos[0]["titulo"])}</a></p>' if textos else ""
