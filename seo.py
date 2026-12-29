"""Páginas estáticas para buscadores e IAs (spec RF-27, RF-28; design D32). Chamado por build.build com a conexão do build.

Gera, sem JavaScript, as páginas de prêmio, edição, pessoa, UF, as listas, as perguntas frequentes e os dados abertos,
mais sitemap.xml, llms.txt e llms-full.txt. Números com as regras de metricas.historia (paridade testada no Node).
"""
import base64
import hashlib
import html
import json
import re
from collections import Counter, defaultdict
from datetime import date
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path
from urllib.parse import quote

SITE = "https://literadados.guma.digital"
COMENTARIOS = "https://comentarios.guma.digital"  # Garrul, em Worker próprio (CA-49.20, comentarios/README.md); mudou, rode o build (CSP)
AUTOR = {"@type": "Person", "name": "Gustavo Simas", "url": "https://gustavosimas.com"}
REPO = "https://github.com/GSimas/Literadados"
LICENCA, LICENCA_URL = "CC BY 4.0", "https://creativecommons.org/licenses/by/4.0/"  # dados e textos próprios (CA-36.9, D55)
PASTAS = ["premios", "pessoas", "estados", "editoras", "perguntas", "dados-abertos", "leitura", "mapeamento", "eventos", "livrarias", "concursos", "clubes", "blog"]  # inteiras geradas: o que não sai de novo é apagado
SOLTOS = ["sitemap.xml", "llms.txt", "llms-full.txt"]

ROT_GEN = {"mulher": "Mulher", "homem": "Homem", "nao_binario": "Não binária", "nao_identificado": "Não identificado"}
ROT_RACA = {"branca": "Branca", "preta": "Preta", "parda": "Parda", "negra": "Negra (sem especificar)", "amarela": "Amarela", "indigena": "Indígena"}
ROT_ETAPA = {"indicados": "indicada", "semifinalistas": "semifinalista", "finalistas": "finalista", "premiados": "premiada"}
LISTA = {"indicados": "indicados", "semifinalistas": "semifinalistas", "finalistas": "finalistas", "premiados": "só os premiados (sem lista pública)"}
GENERO_LD = {"mulher": "https://schema.org/Female", "homem": "https://schema.org/Male", "nao_binario": "não binário"}
PAISES = {"PT": "Portugal", "AO": "Angola", "MZ": "Moçambique", "CV": "Cabo Verde", "ST": "São Tomé e Príncipe", "GW": "Guiné-Bissau",
          "TL": "Timor-Leste", "GQ": "Guiné Equatorial", "AR": "Argentina", "IT": "Itália", "UA": "Ucrânia", "CL": "Chile", "IL": "Israel",
          "FR": "França", "ES": "Espanha", "IR": "Irã", "LB": "Líbano", "GB": "Reino Unido", "ZA": "África do Sul", "CH": "Suíça",
          "RO": "Romênia", "US": "Estados Unidos", "ER": "Eritreia", "DE": "Alemanha", "UY": "Uruguai", "JP": "Japão", "PL": "Polônia"}
NA = {"BA", "PB"}  # "na Bahia"; "no Ceará"; "em São Paulo"
NO = {"AC", "AP", "AM", "CE", "DF", "ES", "MA", "PA", "PR", "PI", "RJ", "RN", "RS", "TO"}
CATEGORIAS = ["Romance", "Contos", "Crônica", "Prosa", "Poesia", "Infantil", "Juvenil", "Infantil e Juvenil", "Geral", "Livro do Ano"]

e = html.escape


# ---------- números (mesmas regras de metricas.historia / metricas.resumoEdicao) ----------
def fmt(n) -> str:
    return "–" if n is None else f"{n:,}".replace(",", ".")


def pct(a, b):
    return 100 * a / b if b else None


def fmt_pct(v) -> str:
    """Como ui.fmtPct: uma casa abaixo de 10% (se não for inteiro), arredondando meio para cima."""
    if v is None:
        return "–"
    casas = 1 if v < 10 and v % 1 else 0
    q = Decimal(str(v)).quantize(Decimal("0.1") if casas else Decimal("1"), ROUND_HALF_UP)
    return f"{q}".replace(".", ",") + "%"


def resumo(linhas) -> dict:
    """Pessoas distintas entre linhas de autoria; % sobre todas as pessoas; negras = piso; Sudeste sobre quem tem UF no Brasil."""
    ps = {}
    for l in linhas:
        ps.setdefault(l["pessoa_id"], l)
    v = list(ps.values())
    n = len(v)
    mulheres = sum(p["genero"] == "mulher" for p in v)
    negras = sum(bool(p["negra"]) for p in v)
    com_uf = [p for p in v if p["regiao_nascimento"] and p["regiao_nascimento"] != "Exterior"]
    sudeste = sum(p["regiao_nascimento"] == "Sudeste" for p in com_uf)
    return {"pessoas": n, "mulheres": mulheres, "pctMulheres": pct(mulheres, n), "negras": negras, "pctNegras": pct(negras, n),
            "comUF": len(com_uf), "sudeste": sudeste, "pctSudeste": pct(sudeste, len(com_uf)),
            "generoAtribuido": sum(bool(p["genero_atribuido"]) for p in v), "semDeclaracao": sum(p["raca"] == "sem_declaracao" for p in v),
            "indicacoes": len({(l["premio"], l["ano"], l["nome_original"], l["obra_id"]) for l in linhas})}


# ---------- dados ----------
def _linhas(con, sql, params=None):
    cur = con.execute(sql, params or [])
    cols = [d[0] for d in cur.description]
    return [dict(zip(cols, r)) for r in cur.fetchall()]


class Base:
    def __init__(self, con):
        self.part = _linhas(con, """SELECT premio, premio_nome, ano, regime, categoria, nome_original, obra_id, titulo, ano_publicacao, editora,
                                           pessoa_id, nome, papel, genero, genero_atribuido, raca, raca_busca, negra, uf_nascimento,
                                           pais_nascimento, regiao_nascimento, lista_curta, colocacao, premiada, vencedora
                                    FROM v_participacao ORDER BY premio, ano, categoria, nome_original, colocacao NULLS LAST, titulo, pessoa_id""")
        self.autores = [l for l in self.part if l["papel"] == "autor"]
        self.premios = _linhas(con, "SELECT * FROM premio ORDER BY ordem")
        self.nome_premio = {p["id"]: p["nome"] for p in self.premios}
        self.edicoes = _linhas(con, "SELECT * FROM edicao ORDER BY premio_id, ano")
        self.edicao = {(x["premio_id"], x["ano"]): x for x in self.edicoes}
        self.cats = {(c["premio_id"], c["ano"], c["nome_original"]): c for c in _linhas(con, "SELECT * FROM categoria_edicao")}
        jur = _linhas(con, """SELECT j.premio_id, j.ano, j.nome_original, c.categoria, j.pessoa_id, p.nome FROM jurado j
                              JOIN categoria_edicao c USING (premio_id, ano, nome_original) JOIN pessoa p ON p.id = j.pessoa_id
                              ORDER BY j.premio_id, j.ano, c.categoria, p.nome""")
        # Conjunto da obra (RF-30, CA-30.5): distinções e o júri delas ficam à parte das páginas de edição por livro.
        self.jurados = [j for j in jur if j["categoria"] != "Conjunto da obra"]
        self.juri_dist = [j for j in jur if j["categoria"] == "Conjunto da obra"]
        self.distincoes = _linhas(con, "SELECT premio_id, ano, nome_original, pessoa_id, fonte FROM distincao ORDER BY premio_id, ano, pessoa_id")
        self.pessoas = {p["id"]: p for p in _linhas(con, "SELECT * FROM pessoa ORDER BY nome")}
        self.midia = {m["pessoa_id"]: m for m in _linhas(con, "SELECT * FROM pessoa_midia")}
        self.fotos = {f["pessoa_id"]: f for f in _linhas(con, "SELECT * FROM pessoa_foto")}  # direitos reservados (D34)
        self.ufs = {u["uf"]: u for u in _linhas(con, "SELECT * FROM uf ORDER BY uf") if u["uf"] != "EX"}
        self.editoras = {x["id"]: x for x in _linhas(con, "SELECT * FROM editora ORDER BY nome")}
        self.mun_pessoa = dict(con.execute("SELECT pessoa_id, codigo FROM v_pessoa_municipio").fetchall())  # RF-41
        self.ufsc = _ufsc(con)
        self.bau = set()  # quem tem outros livros no BAU (web/bau/, preenchido em gerar)
        self.mun_editora = dict(con.execute("SELECT editora_id, codigo FROM v_editora_municipio").fetchall())
        self.logos = {x["editora_id"]: x for x in _linhas(con, "SELECT * FROM editora_logo")}
        com_autoria = {l["editora"] for l in self.autores}
        self.ed_id = {x["nome"]: i for i, x in self.editoras.items() if x["nome"] in com_autoria}  # nomes únicos (D33); só quem tem página (CA-29.3)
        self.contexto = {(c["premio_id"], c["ano"]): c for c in _linhas(con, "SELECT * FROM edicao_contexto")}
        self.com_dados = sorted({(l["premio"], l["ano"]) for l in self.part}, key=lambda k: ([p["id"] for p in self.premios].index(k[0]), k[1]))
        presentes = ({l["pessoa_id"] for l in self.part} | {j["pessoa_id"] for j in self.jurados}
                     | {d["pessoa_id"] for d in self.distincoes} | {j["pessoa_id"] for j in self.juri_dist})
        self.ids = [i for i in self.pessoas if i in presentes]

    def de(self, premio=None, ano=None, linhas=None):
        return [l for l in (self.autores if linhas is None else linhas) if (premio is None or l["premio"] == premio) and (ano is None or l["ano"] == ano)]

    def anos(self, premio):
        return sorted({a for p, a in self.com_dados if p == premio})

    def resultado(self, l):
        if l["colocacao"]:
            return f"{l['colocacao']}º lugar"
        if l["lista_curta"] == 1:
            return "finalista"
        return ROT_ETAPA.get(self.cats[(l["premio"], l["ano"], l["nome_original"])]["etapa_lista"], "lista")


# ---------- página ----------
COD_UF_IBGE = {"RO": "11", "AC": "12", "AM": "13", "RR": "14", "PA": "15", "AP": "16", "TO": "17", "MA": "21", "PI": "22", "CE": "23", "RN": "24",
               "PB": "25", "PE": "26", "AL": "27", "SE": "28", "BA": "29", "MG": "31", "ES": "32", "RJ": "33", "SP": "35", "PR": "41", "SC": "42",
               "RS": "43", "MS": "50", "MT": "51", "GO": "52", "DF": "53"}
# Módulos (D37): os mesmos links, na mesma ordem, no cabeçalho de toda página (test_cabecalho_igual_em_todas_as_paginas).
# Agrupados em três menus (CA-31.4): módulo novo entra num grupo, não vira botão. "Sobre" é link direto, fora dos menus.
MENUS = [("Quem", [("/pessoas/", "Autores"), ("/editoras.html", "Editoras"), ("/premios.html", "Prêmios literários")]),
         ("Quando", [("/concursos.html", "Concursos literários"), ("/eventos.html", "Eventos")]),
         ("Onde", [("/livrarias.html", "Livrarias e sebos"), ("/clubes.html", "Clubes do livro"), ("/leitura.html", "Leitura"), ("/mapeamento.html", "Cenário de Florianópolis")])]
NAV = [("/premios/", "Edições"), ("/concursos/", "Concursos literários"), ("/pessoas/", "Pessoas"), ("/editoras/", "Editoras"), ("/estados/", "Estados"), ("/perguntas/", "Perguntas"),
       ("/eventos/", "Eventos"), ("/leitura/", "Leitura"), ("/livrarias/", "Livrarias e sebos"), ("/clubes/", "Clubes do livro"), ("/mapeamento/", "Cenário de Florianópolis")]  # páginas de consulta: no rodapé das páginas estáticas
# Hexágono do cabeçalho (CA-19.5): o mesmo desenho do ícone da aba; cores e movimento vêm de style.css.
LOGO = ('<svg class="logo" viewBox="0 0 64 64" aria-hidden="true">'
        + re.sub(r">\s+<", "><", re.search(r"<g .*</g>", (Path(__file__).parent / "web" / "logo.svg").read_text(encoding="utf-8"), re.S).group(0)) + "</svg>")
# Página escrita à mão → item marcado no cabeçalho (CA-31.4). "/" marca o logotipo (portal).
PAGINAS_CABECALHO = {"index.html": "/", "premios.html": "/premios.html", "leitura.html": "/leitura.html", "mapeamento.html": "/mapeamento.html",
                     "mapeamento-obrigado.html": "/sobre.html", "eventos.html": "/eventos.html", "concursos.html": "/concursos.html", "editoras.html": "/editoras.html", "livrarias.html": "/livrarias.html", "clubes.html": "/clubes.html", "sobre.html": "/sobre.html", "404.html": None}


# Ícone de cada módulo no cabeçalho e no portal (CA-31.2, CA-31.4): taça, calendário, prédio, livro aberto e alfinete de mapa, em traço.
ICONES_MODULO = {
    "pessoas/": "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20a6.5 6.5 0 0 1 13 0M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.2a6.5 6.5 0 0 1 3.5 5.8",
    "premios.html": "M8 4h8v6a4 4 0 0 1-8 0V4ZM8 6H4.5v1.5A3.5 3.5 0 0 0 8 11M16 6h3.5v1.5A3.5 3.5 0 0 1 16 11M12 14v4M8.5 20.5h7M10 18h4",
    "concursos.html": "M4 20l1-4L16.5 4.5l3 3L8 19ZM14 7l3 3",
    "eventos.html": "M4 6.5h16v14H4zM4 11h16M8 3.5v5M16 3.5v5M8 15.5h3",
    "editoras.html": "M5 20.5v-17h9v17M14 9.5h5v11M3 20.5h18M8 7.5h3M8 11.5h3M8 15.5h3",
    "clubes.html": "M4 5h16v11H10l-4 4v-4H4ZM8 9h8M8 12h5",
    "livrarias.html": "M4 10v10.5h16V10M3 10l2-6h14l2 6ZM9.5 20.5v-6h5v6",
    "leitura.html": "M12 6.5C10 4.8 7 4.2 3.5 4.5v13.5c3.5-.3 6.5.3 8.5 2 2-1.7 5-2.3 8.5-2V4.5C17 4.2 14 4.8 12 6.5ZM12 6.5V20",
    "mapeamento.html": "M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21ZM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
    "sobre.html": "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17ZM12 11v5.5M12 7.8v.1",
    "blog/": "M6 3.5h8.5l4 4v13H6zM14.5 3.5v4h4M9 12h6.5M9 16h6.5",
}
ICONES_MODULO |= {"Quem": ICONES_MODULO["pessoas/"], "Quando": ICONES_MODULO["eventos.html"], "Onde": ICONES_MODULO["mapeamento.html"]}  # os três menus


def icone_modulo(pag: str) -> str:
    return f'<svg class="ic-modulo" viewBox="0 0 24 24" aria-hidden="true"><path d="{ICONES_MODULO[pag]}"/></svg>'


def cabecalho(atual=None) -> str:
    """Cabeçalho único de todas as páginas (CA-31.4, D37): logotipo, módulos, Método, busca e tema; muda só o destaque."""
    cur = lambda c: ' aria-current="page"' if c == atual else ""
    itens = "".join(f'<div class="nav-grupo"><button type="button" aria-expanded="false" aria-controls="nav-{i}">{icone_modulo(g)}{g}</button><ul id="nav-{i}" aria-label="{g}">'
                    + "".join(f'<li><a href="{c}"{cur(c)}>{icone_modulo(c[1:])}{r}</a></li>' for c, r in links) + "</ul></div>" for i, (g, links) in enumerate(MENUS))
    itens += f'<a href="/blog/"{cur("/blog/")}>{icone_modulo("blog/")}{blog.NOME}</a>'  # CA-49.7: não é módulo de dados
    itens += f'<a href="/sobre.html"{cur("/sobre.html")}>{icone_modulo("sobre.html")}Sobre</a>'
    return f"""<header class="barra" id="barra">
  <a class="marca" href="/" aria-label="Literadados, início"{cur("/")}>{LOGO}<span class="marca-texto">Litera<em>dados</em></span></a>
  <button class="nav-abrir" type="button" aria-expanded="false" aria-controls="nav">Menu</button>
  <nav class="nav" id="nav" aria-label="Módulos">{itens}</nav>
  <div class="busca-global" role="search">
    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>
    <label for="busca-global" class="sr">Buscar no Literadados</label>
    <input id="busca-global" type="search" role="combobox" aria-expanded="false" aria-controls="busca-resultados" aria-autocomplete="list"
      autocomplete="off" spellcheck="false" placeholder="Buscar autor, livro, cidade, evento…">
    <kbd aria-hidden="true">/</kbd>
    <ul id="busca-resultados" class="menu busca-resultados" role="listbox" aria-label="Resultados da busca" hidden></ul>
  </div>
  <div class="barra-acoes">
    <button id="tema" class="botao-icone so-icone" type="button" aria-label="Tema de cores"></button>
  </div>
  <div class="progresso" id="progresso" aria-hidden="true"></div>
</header>"""


RODAPE = """<footer class="rodape">
  <p><b>Literadados</b> · Plataforma desenvolvida pela <a href="https://guma.digital" rel="noopener">Guma</a> | <a href="https://gustavosimas.com" rel="noopener">Gustavo Simas</a></p>
</footer>"""


def gravar_rodapes(web: Path):
    """Rodapé único (CA-31.11): troca o <footer class="rodape"> inteiro das páginas escritas à mão."""
    for arq in PAGINAS_CABECALHO:
        p = web / arq
        if not p.exists():
            continue
        s = p.read_text(encoding="utf-8")
        novo = re.sub(r'<footer class="rodape[^"]*">.*?</footer>', lambda _: RODAPE, s, count=1, flags=re.S)
        if novo != s:
            p.write_text(novo, encoding="utf-8")


def gravar_cabecalhos(web: Path):
    """Grava o cabeçalho único nas páginas escritas à mão (troca o <header class="barra"> inteiro)."""
    for arq, atual in PAGINAS_CABECALHO.items():
        p = web / arq
        if not p.exists():
            continue
        s = p.read_text(encoding="utf-8")
        novo = re.sub(r'<header class="barra"[^>]*>.*?</header>', lambda _: cabecalho(atual), s, count=1, flags=re.S)
        if novo != s:
            p.write_text(novo, encoding="utf-8")


# Dados lidos logo na abertura de cada página de módulo (CA-RNF-10.4). As partes por prêmio do painel vêm do dados.json.
DADOS_ABERTURA = {"premios.html": ["dados.json", "br-uf.json"], "leitura.html": ["leitura.json"], "eventos.html": ["eventos.json"], "concursos.html": ["concursos.json", "br-uf.json"], "editoras.html": ["editoras.json", "br-uf.json"], "livrarias.html": ["livrarias.json", "br-uf.json"], "clubes.html": ["clubes.json", "br-uf.json"]}
_IMPORT = re.compile(r'^\s*(?:import\b(?!\s*\()|export\b)[^;]*?["\']\./([\w.-]+\.js)["\']', re.M)


def grafo_modulos(web: Path, entrada: str) -> list[str]:
    """Módulos que a entrada carrega por import estático (o import() dinâmico fica de fora: é sob demanda)."""
    vistos, fila = [], [entrada]
    while fila:
        m = fila.pop(0)
        if m not in vistos and (web / m).exists():
            vistos.append(m)
            fila += _IMPORT.findall((web / m).read_text(encoding="utf-8"))
    return vistos


def gravar_preloads(web: Path):
    """modulepreload de todo o grafo + preload dos dados da abertura, logo depois do <script type="module" src> (D45):
    sem isso o navegador só descobre cada nível de import depois de baixar o anterior."""
    for arq in PAGINAS_CABECALHO:
        p = web / arq
        if not p.exists():
            continue
        s = p.read_text(encoding="utf-8")
        m = re.search(r'<script type="module" src="([\w.-]+\.js)"></script>', s)
        if not m:
            continue
        dados = list(DADOS_ABERTURA.get(arq, []))
        if arq == "premios.html" and (web / "dados.json").exists():
            dados += json.loads((web / "dados.json").read_text(encoding="utf-8")).get("partes", [])
        links = [f'<link rel="modulepreload" href="{x}">' for x in grafo_modulos(web, m.group(1))]
        links += [f'<link rel="preload" href="{x}" as="fetch" crossorigin>' for x in dados if (web / x).exists()]
        bloco = "<!-- build:preload -->\n" + "\n".join(links) + "\n<!-- /build:preload -->"
        s2 = re.sub(r"\n?<!-- build:preload -->.*?<!-- /build:preload -->", "", s, flags=re.S)
        s2 = s2.replace(m.group(0), m.group(0) + "\n" + bloco, 1)
        if s2 != s:
            p.write_text(s2, encoding="utf-8")


def _sha256(texto: str) -> str:
    return "'sha256-" + base64.b64encode(hashlib.sha256(texto.encode("utf-8")).digest()).decode() + "'"


def hashes_inline(web: Path) -> tuple[list[str], list[str]]:
    """Hashes CSP dos <script> inline executáveis (blocos JSON não executam) e dos handlers on*="..." de HTML e JS."""
    scripts, handlers = set(), set()
    for p in web.rglob("*.html"):
        s = p.read_text(encoding="utf-8")
        for attrs, corpo in re.findall(r"<script(?![^>]*\bsrc=)([^>]*)>(.*?)</script>", s, re.S):
            if "application/ld+json" not in attrs and "application/json" not in attrs:
                scripts.add(_sha256(corpo))
    for p in [*web.rglob("*.html"), *web.glob("*.js")]:
        handlers |= {_sha256(html.unescape(v)) for v in re.findall(r'\son[a-z]+="([^"]*)"', p.read_text(encoding="utf-8"))}
    return sorted(scripts), sorted(handlers)


def politica_csp(web: Path) -> str:
    """CSP do site (CA-RNF-10.2, D45). style-src e img-src abertos: estilos inline por toda parte e fotos e capas vindas da fonte (D34).
    DuckDB-WASM: 'wasm-unsafe-eval', worker em blob: que faz importScripts do jsDelivr e extensões baixadas de extensions.duckdb.org
    (sem elas a consulta falha com "function signature mismatch", e a violação, no worker, não aparece na página)."""
    # Web Analytics: o Cloudflare insere a tag no domínio próprio e o script envia para /cdn-cgi/rum do próprio site ('self').
    scripts, handlers = hashes_inline(web)
    return "; ".join([
        "default-src 'self'",
        f"script-src 'self' {COMENTARIOS} https://cdn.jsdelivr.net https://static.cloudflareinsights.com/beacon.min.js/ 'wasm-unsafe-eval' 'unsafe-hashes' " + " ".join(scripts + handlers),
        "worker-src 'self' blob:",
        f"connect-src 'self' https://cdn.jsdelivr.net https://extensions.duckdb.org https://openrouter.ai {COMENTARIOS}",
        "img-src * data: blob:",
        "style-src 'self' 'unsafe-inline'",
        "font-src 'self'",
        "object-src 'none'",
        f"frame-src {COMENTARIOS}",  # a verificação antispam dos comentários (Turnstile) abre num quadro de lá
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'",
    ])


LIMITE_HEADERS = 2000  # caracteres por linha do _headers no Cloudflare (CA-RNF-10.7)


def cabecalhos_http(web: Path) -> list[tuple[str, dict]]:
    """Regras de cabeçalho do site (D45, D47). Nada tem hash no nome, então nada é "immutable": o padrão (revalidar por ETag)
    vale para tudo, e Cache-Control fica fora do "/*", porque regras que casam juntas somam os valores do mesmo cabeçalho
    (Netlify e Cloudflare). Fontes e miniaturas mudam raramente (CA-RNF-10.6): 7 dias."""
    texto = {"Content-Type": "text/plain; charset=utf-8"}
    return [
        ("/*", {"X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "strict-origin-when-cross-origin",
                "Content-Security-Policy": politica_csp(web)}),
        ("/fontes/*", {"Cache-Control": "public, max-age=604800"}),
        ("/fotos/*", {"Cache-Control": "public, max-age=604800"}),
        ("/api/*", {"Access-Control-Allow-Origin": "*"}),  # API aberta a qualquer site (RF-36)
        ("/llms.txt", texto), ("/llms-full.txt", texto), ("/robots.txt", texto),
    ]


def gravar_headers(web: Path):
    """Grava web/_headers inteiro (D47), lido pelo Netlify e pelo Cloudflare. Falha se uma linha passar do limite do Cloudflare."""
    linhas = ["# Gerado pelo build.py (seo.gravar_headers). Não edite à mão."]
    for padrao, valores in cabecalhos_http(web):
        linhas += [padrao, *(f"  {k}: {v}" for k, v in valores.items())]
    longas = [l.split(":")[0].strip() for l in linhas if len(l) > LIMITE_HEADERS]
    if longas:
        raise ValueError(f"_headers: linha acima de {LIMITE_HEADERS} caracteres ({', '.join(longas)}); tire scripts ou handlers inline (D47)")
    arq, txt = web / "_headers", "\n".join(linhas) + "\n"
    if not arq.exists() or arq.read_text(encoding="utf-8") != txt:
        arq.write_text(txt, encoding="utf-8")


def ler_headers(arq: Path) -> list[tuple[str, dict]]:
    """Lê um _headers (formato do Netlify e do Cloudflare): linha sem recuo = padrão de URL; recuada = 'Nome: valor'."""
    regras = []
    for linha in arq.read_text(encoding="utf-8").splitlines():
        if not linha.strip() or linha.lstrip().startswith("#"):
            continue
        if not linha[0].isspace():
            regras.append((linha.strip(), {}))
        else:
            k, v = linha.strip().split(":", 1)
            regras[-1][1][k.strip()] = v.strip()
    return regras

def modulo_do_caminho(caminho: str):
    for pref, mod in (("/leitura/", "/leitura.html"), ("/mapeamento/", "/mapeamento.html"), ("/eventos/", "/eventos.html"), ("/concursos/", "/concursos.html"), ("/editoras/", "/editoras.html"), ("/livrarias/", "/livrarias.html"), ("/clubes/", "/clubes.html"), ("/blog/", "/blog/"), ("/pessoas/", "/pessoas/")):
        if caminho.startswith(pref):
            return mod
    return "/premios.html"  # prêmios, edições, estados, perguntas, dados abertos


def _ld(obj) -> str:
    return '<script type="application/ld+json">' + json.dumps(obj, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/").replace("<!--", "\\u003c!--") + "</script>"


# A foto inclina com o mouse, como na janela de perfil (CA-24.3); só carrega onde há foto.
FOTO_3D = '\n<script type="module">import { montarCapas3D } from "/capas-3d.js"; montarCapas3D(document.body);</script>'


# Os outros livros do BAU na página própria (CA-48.6): o mesmo bloco da janela, no lugar reservado; só carrega em quem tem dados.
BAU_PAGINA = '\n<script type="module">import { ligar } from "/bau.js"; const p = document.querySelector("[data-bau]"); ligar(p, "pessoa", p.dataset.bau);</script>'


def pagina(caminho, titulo, descricao, corpo, ld=(), migalhas=(), atual=None, og_tipo="website", imagem=None, cabeca="", robots=True, modulo="", fim="") -> str:
    url = SITE + caminho
    trilha = [("Início", "/"), *migalhas]
    ld = [*ld, {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": i + 1, "name": n, "item": SITE + c} for i, (n, c) in enumerate(trilha)]}] if migalhas else list(ld)
    og_img = imagem or f"{SITE}/og.png"
    migas = ("<nav class=\"migalhas\" aria-label=\"Você está em\"><ol>" + "".join(
        f'<li><a href="{c}">{e(n)}</a></li>' if i < len(trilha) - 1 else f'<li aria-current="page">{e(n)}</li>' for i, (n, c) in enumerate(trilha))
        + "</ol></nav>") if migalhas else ""
    return f"""<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(titulo)}</title>
<meta name="description" content="{e(descricao)}">
<link rel="canonical" href="{url}">
<meta name="robots" content="{"index, follow, max-image-preview:large" if robots else "noindex"}">
<meta name="author" content="Gustavo Simas">
<meta property="og:type" content="{og_tipo}">
<meta property="og:site_name" content="Literadados">
<meta property="og:locale" content="pt_BR">
<meta property="og:title" content="{e(titulo)}">
<meta property="og:description" content="{e(descricao)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{e(og_img)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#23083f" media="(prefers-color-scheme: dark)">
<script>try{{var t=localStorage.getItem("tema");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}}catch(e){{}}</script>
<link rel="icon" href="/logo.svg" type="image/svg+xml">
<link rel="preload" href="/fontes/outfit-400.ttf" as="font" type="font/ttf" crossorigin>
<link rel="preload" href="/fontes/outfit-700.ttf" as="font" type="font/ttf" crossorigin>
<link rel="stylesheet" href="/style.css">{cabeca}
{"".join(_ld(x) for x in ld)}
</head>
<body class="estatica"{f' data-modulo="{modulo}"' if modulo else ""}>
<a class="pular" href="#conteudo">Pular para o conteúdo</a>
{cabecalho(modulo_do_caminho(caminho))}
<main id="conteudo" class="pagina-estatica">
{migas}
{corpo}
</main>
{RODAPE}
<script type="module">import {{ montarTema }} from "/tema.js"; import {{ montarBusca }} from "/busca.js"; montarTema(); montarBusca(null, "/premios.html");</script>{FOTO_3D if 'class="foto-palco"' in corpo else ""}{BAU_PAGINA if "<div data-bau=" in corpo else ""}{fim}
</body>
</html>
"""


def kpis(itens) -> str:
    return '<div class="kpis">' + "".join(f'<div class="kpi"><div class="rot">{r}</div><div class="val">{v}</div><div class="det">{d}</div></div>'
                                          for r, v, d in itens) + "</div>"


def kpis_resumo(r) -> str:
    ast = "*" if r["generoAtribuido"] else ""
    return kpis([
        ("Pessoas-autoras", fmt(r["pessoas"]), f"em {fmt(r['indicacoes'])} indicações"),
        ("Mulheres", fmt_pct(r["pctMulheres"]) + ast, f"{fmt(r['mulheres'])} de {fmt(r['pessoas'])}" + (f"; {fmt(r['generoAtribuido'])} com gênero atribuído pelo nome*" if ast else "")),
        ("Pessoas negras", "≥ " + fmt_pct(r["pctNegras"]) if r["pessoas"] else "–", f"pelo menos {fmt(r['negras'])} de {fmt(r['pessoas'])}, por autodeclaração ({fmt(r['semDeclaracao'])} sem declaração)"),
        ("Nascidas no Sudeste", fmt_pct(r["pctSudeste"]), f"{fmt(r['sudeste'])} de {fmt(r['comUF'])} com UF de nascimento no Brasil"),
    ])


NOTA = ('<p class="muted pequeno">Regras: pessoas distintas, só autoria (ilustração e organização fora das contagens). Raça só por autodeclaração '
        'pública, com fonte: o número de pessoas negras é um piso, e "sem declaração" não quer dizer branca. Estado = UF de nascimento. '
        '* Gênero atribuído pelo primeiro nome, sem fonte; pode estar errado. <a href="/sobre.html">Método</a>.</p>')


def lnk_pessoa(b, pid):
    return f'<a href="/pessoas/{quote(pid)}/">{e(b.pessoas[pid]["nome"])}</a>'


def lnk_mun(codigo, nome, href=None) -> str:
    """Nome de município que abre o perfil dele na própria página (RF-41): municipio.js pega o clique. Com `href`, o link continua
    levando à página estática da cidade para quem não tem JavaScript e para os buscadores (D53)."""
    if not codigo:
        return e(nome)
    return (f'<a class="mun" href="{href}" data-municipio="{codigo}" aria-haspopup="dialog">{e(nome)}</a>' if href
            else f'<a class="mun" href="/leitura.html#/municipio/{codigo}" aria-haspopup="dialog">{e(nome)}</a>')


def lnk_editora(b, nome):
    return f'<a href="/editoras/{quote(b.ed_id[nome])}/">{e(nome)}</a>' if nome in b.ed_id else e(nome or "–")


def nomes(b, ids):
    return ", ".join(lnk_pessoa(b, i) for i in ids)


def lugar(p) -> str:
    pais = PAISES.get(p["pais_nascimento"], p["pais_nascimento"]) if p["uf_nascimento"] == "EX" else None
    partes = [p["municipio_nascimento"], p["uf_nascimento"] if p["uf_nascimento"] not in (None, "EX") else pais]
    return ", ".join(x for x in partes if x)


def obras_de(b, linhas):
    """Obras de uma lista de linhas (todas as autorias), com autores/ilustradores/organizadores, em ordem de resultado."""
    por = {}
    for l in linhas:
        o = por.setdefault((l["premio"], l["ano"], l["nome_original"], l["obra_id"]), {**l, "autor": [], "ilustrador": [], "organizador": []})
        if l["pessoa_id"] not in o[l["papel"]]:
            o[l["papel"]].append(l["pessoa_id"])
    return sorted(por.values(), key=lambda o: (o["colocacao"] or 99, -(o["lista_curta"] or 0), o["titulo"].lower()))


def credito_obra(b, o) -> str:
    s = f'<i>{e(o["titulo"])}</i>'
    if o["autor"]:
        s += f", de {nomes(b, o['autor'])}"
    if o["ilustrador"]:
        s += f"; ilustração de {nomes(b, o['ilustrador'])}"
    if o["organizador"]:
        s += f"; organização de {nomes(b, o['organizador'])}"
    if o["editora"]:
        s += f' <span class="muted">({lnk_editora(b, o["editora"])})</span>'
    return s


def texto_obra(b, o) -> str:
    """O mesmo crédito, em texto puro (llms-full.txt, FAQ)."""
    s = f"{o['titulo']}"
    if o["autor"]:
        s += ", de " + ", ".join(b.pessoas[i]["nome"] for i in o["autor"])
    if o["editora"]:
        s += f" ({o['editora']})"
    return s


def ordem_cat(c):
    return (CATEGORIAS.index(c) if c in CATEGORIAS else 99, c)


# ---------- páginas de edição (RF-28) ----------
def pagina_edicao(b, premio, ano):
    nome = b.nome_premio[premio]
    ed = b.edicao[(premio, ano)]
    todas = b.de(premio, ano, b.part)
    r = resumo(b.de(premio, ano))
    anos = b.anos(premio)
    i = anos.index(ano)
    ant, seg = (anos[i - 1] if i else None), (anos[i + 1] if i + 1 < len(anos) else None)
    ra = resumo(b.de(premio, ant)) if ant else None
    por_cat = defaultdict(list)
    for l in todas:
        por_cat[(l["categoria"], l["nome_original"])].append(l)
    cats = sorted(por_cat, key=lambda k: (ordem_cat(k[0]), "estrei" in k[1].lower(), k[1]))  # estreia depois da lista principal
    obras = {k: obras_de(b, por_cat[k]) for k in cats}
    vencedoras = [(k, o) for k in cats for o in obras[k] if o["colocacao"] == 1]
    lead = ('<p class="lead"><b>Venceram (1º lugar):</b></p><ul class="vencedoras-lead">' + "".join(f"<li><b>{e(k[1])}:</b> {credito_obra(b, o)}</li>" for k, o in vencedoras) + "</ul>") if vencedoras else ""
    ctx = b.contexto.get((premio, ano))
    texto = ""
    if ctx:
        fontes = [u.strip() for u in ctx["fontes"].split(" ; ")]
        texto = ('<section class="edicao-texto" aria-label="Contexto da edição">' + "".join(f"<p>{e(t.strip())}</p>" for t in re.split(r"\n\s*\n", ctx["texto"]) if t.strip())
                 + '<p class="muted pequeno">Fontes do texto: ' + " · ".join(f'<a href="{e(u)}" rel="noopener">{e(re.sub(r"^www.", "", u.split("/")[2]))}</a>' for u in fontes) + "</p></section>")
    comp = ""
    if ra:
        comp = (f'<p class="muted pequeno">Na edição anterior ({ant}): {fmt(ra["pessoas"])} pessoas-autoras, {fmt_pct(ra["pctMulheres"])} mulheres '
                f'({fmt(ra["mulheres"])} de {fmt(ra["pessoas"])}), pelo menos {fmt(ra["negras"])} pessoas negras.</p>')
    secoes = []
    for k in cats:
        c = b.cats[(premio, ano, k[1])]
        jur = [j["pessoa_id"] for j in b.jurados if j["premio_id"] == premio and j["ano"] == ano and j["nome_original"] == k[1]]
        itens = "".join(f'<li{" class=\"venceu\"" if o["colocacao"] == 1 else ""}><span class="resultado">{b.resultado(o)}</span><span>{credito_obra(b, o)}</span></li>' for o in obras[k])
        secoes.append(f'<section class="edicao-categoria"><h2>{e(k[1])}{f" <span class=\"muted pequeno\">({e(k[0])})</span>" if k[0] != k[1] else ""}</h2>'
                      f'<p class="muted pequeno">Lista: {LISTA.get(c["etapa_lista"], e(c["etapa_lista"]))} · <a href="{e(c["fonte"])}" rel="noopener">fonte</a></p>'
                      f'<ol class="obras-edicao">{itens}</ol>' + (f'<p class="pequeno"><b>Júri:</b> {nomes(b, jur)}</p>' if jur else "") + "</section>")
    navs = " ".join(x for x in [ant and f'<a class="chip-link" href="/premios/{premio}/{ant}/">‹ {ant}</a>', seg and f'<a class="chip-link" href="/premios/{premio}/{seg}/">{seg} ›</a>'] if x)
    corpo = f"""<article class="secao">
<header class="secao-cab"><p class="sobretitulo">Edição · {e(ed["regime"])}</p><h1>{e(nome)} {ano}</h1>{lead}
<p class="links-externos">{navs} <a class="chip-link" href="/premios.html#/edicao/{premio}/{ano}">Abrir no painel, com gráficos</a> <a class="chip-link" href="{e(ed["fonte"])}" rel="noopener">Fonte oficial</a></p></header>
{texto}
<h2>A edição em números</h2>
{kpis_resumo(r)}
{comp}
{NOTA}
{"".join(secoes)}
<p class="muted pequeno">O Literadados cobre as categorias literárias do recorte (romance, conto, crônica, poesia, infantil, juvenil e o Livro do Ano); as demais categorias do prêmio ficam fora.</p>
</article>"""
    livros = [{"@type": "Book", "name": o["titulo"], "url": f"{SITE}/premios/{premio}/{ano}/",
               "author": [{"@type": "Person", "name": b.pessoas[i]["nome"], "url": f"{SITE}/pessoas/{quote(i)}/"} for i in o["autor"]],
               **({"publisher": {"@type": "Organization", "name": o["editora"]}} if o["editora"] else {}),
               "award": f"{nome} {ano} — {k[1]}, {o['colocacao']}º lugar"}
              for k in cats for o in obras[k] if o["colocacao"]]
    venc_txt = "; ".join(f"{k[1]}: {texto_obra(b, o)}" for k, o in vencedoras)
    desc = (f"{nome} {ano}: " + (f"venceram {venc_txt}. " if venc_txt else "") + f"{fmt(r['pessoas'])} pessoas-autoras na lista, com gênero, raça declarada e UF de nascimento.")[:300]
    ld = [{"@context": "https://schema.org", "@type": "CollectionPage", "name": f"{nome} {ano}", "url": f"{SITE}/premios/{premio}/{ano}/",
           "inLanguage": "pt-BR", "isPartOf": {"@type": "WebSite", "name": "Literadados", "url": SITE + "/"},
           **({"description": " ".join(ctx["texto"].split())[:500]} if ctx else {}),
           "mainEntity": {"@type": "ItemList", "name": f"Obras premiadas — {nome} {ano}", "numberOfItems": len(livros),
                          "itemListElement": [{"@type": "ListItem", "position": i + 1, "item": x} for i, x in enumerate(livros)]}}]
    return pagina(f"/premios/{premio}/{ano}/", f"{nome} {ano}: vencedores, indicados e contexto | Literadados", desc, corpo, ld,
                  [("Prêmios", "/premios/"), (nome, f"/premios/{premio}/"), (str(ano), f"/premios/{premio}/{ano}/")], "/premios/")


# ---------- prêmios ----------
def ranking(linhas, n=15):
    por = defaultdict(lambda: {"vitorias": set(), "premios": set(), "indicacoes": set()})
    for l in linhas:
        k = (l["premio"], l["ano"], l["nome_original"], l["obra_id"])
        por[l["pessoa_id"]]["indicacoes"].add(k)
        if l["premiada"]:
            por[l["pessoa_id"]]["premios"].add(k)
        if l["vencedora"]:
            por[l["pessoa_id"]]["vitorias"].add(k)
    lista = [(pid, len(v["vitorias"]), len(v["premios"]), len(v["indicacoes"])) for pid, v in por.items()]
    return sorted(lista, key=lambda x: (-x[1], -x[2], -x[3], x[0]))[:n]


def top_ufs(linhas, n=5):
    ps = {}
    for l in linhas:
        ps.setdefault(l["pessoa_id"], l)
    c = Counter(p["uf_nascimento"] for p in ps.values() if p["uf_nascimento"] and p["uf_nascimento"] != "EX")
    return sorted(c.items(), key=lambda x: (-x[1], x[0]))[:n], sum(c.values())


def primeira_mulher(b, premio):
    vs = [l for l in b.de(premio) if l["vencedora"] and l["genero"] == "mulher"]
    if not vs:
        return None
    ano = min(l["ano"] for l in vs)
    return ano, [l for l in vs if l["ano"] == ano]


def pagina_premio(b, p):
    pid, nome = p["id"], p["nome"]
    anos = b.anos(pid)
    r, rp, rv = resumo(b.de(pid)), resumo([l for l in b.de(pid) if l["premiada"]]), resumo([l for l in b.de(pid) if l["vencedora"]])
    cats = sorted({l["categoria"] for l in b.de(pid, linhas=b.part)}, key=ordem_cat)
    regimes = defaultdict(list)
    for x in b.edicoes:
        if x["premio_id"] == pid:
            regimes[x["regime"]].append(x["ano"])
    linhas_ed = []
    for a in reversed(anos):
        ra = resumo(b.de(pid, a))
        venc = sorted({l["pessoa_id"] for l in b.de(pid, a) if l["vencedora"]}, key=lambda i: b.pessoas[i]["nome"])
        linhas_ed.append(f'<tr><td><a href="/premios/{pid}/{a}/">{a}</a></td><td class="num">{fmt(ra["pessoas"])}</td>'
                         f'<td class="num">{fmt_pct(ra["pctMulheres"])} ({fmt(ra["mulheres"])})</td><td class="num">{fmt(ra["negras"])}</td><td>{nomes(b, venc)}</td></tr>')
    rk = ranking(b.de(pid))
    ufs, com_uf = top_ufs([l for l in b.de(pid) if l["premiada"]])
    pm = primeira_mulher(b, pid)
    corpo = f"""<article class="secao">
<header class="secao-cab"><p class="sobretitulo">Prêmio · {e(p["organizador"])}</p><h1>{e(nome)}</h1>
<p class="lead">{e(nome)}, organizado por {e(p["organizador"])} desde {p["ano_inicio"]}, {"aberto a autores de toda a língua portuguesa" if p["abrangencia"] == "lusofono" else "prêmio nacional"}{" que premia originais inéditos, e não livros já publicados — compare com os outros prêmios com cuidado" if p.get("obras") == "ineditas" else f" que premia originais inéditos desde {ineditas[0]} (antes, livros publicados)" if (ineditas := sorted(x["ano"] for x in b.edicoes if x["premio_id"] == p["id"] and x.get("obras") == "ineditas")) else ""}.
O Literadados reúne {fmt(len(anos))} edições ({anos[0]}–{anos[-1]}) nas categorias {", ".join(cats)}: {fmt(r["pessoas"])} pessoas-autoras em {fmt(r["indicacoes"])} indicações.</p>
<p class="links-externos"><a class="chip-link" href="/?panorama=~p:{pid}#panorama">Abrir no painel</a>{"".join(f' <a class="chip-link" href="/concursos/{c}/">Inscrições: prazo e edital</a>' for (c,) in b.con.execute("SELECT id FROM concurso WHERE premio_id = ? ORDER BY 1", [pid]).fetchall())} <a class="chip-link" href="{e(p["fonte"])}" rel="noopener">Site oficial</a></p></header>
<h2>Quem chega, quem é premiado, quem vence</h2>
{kpis_resumo(r)}
<div class="rolagem"><table class="tabela"><caption>Mulheres e pessoas negras (piso) em cada etapa, pessoas distintas</caption>
<thead><tr><th scope="col">Etapa</th><th class="num" scope="col">Pessoas</th><th class="num" scope="col">Mulheres</th><th class="num" scope="col">Negras (pelo menos)</th></tr></thead><tbody>
{"".join(f'<tr><td>{rot}</td><td class="num">{fmt(x["pessoas"])}</td><td class="num">{fmt_pct(x["pctMulheres"])} ({fmt(x["mulheres"])})</td><td class="num">{fmt_pct(x["pctNegras"])} ({fmt(x["negras"])})</td></tr>' for rot, x in [("Lista", r), ("Premiadas", rp), ("1º lugar", rv)])}
</tbody></table></div>
{f'<p>A primeira mulher a vencer (1º lugar) numa categoria do recorte foi em {pm[0]}: ' + "; ".join(f"{lnk_pessoa(b, l['pessoa_id'])}, em {e(l['nome_original'])}, com <i>{e(l['titulo'])}</i>" for l in pm[1]) + ".</p>" if pm else ""}
{f'<p>Estados de nascimento com mais pessoas premiadas: ' + ", ".join(f'<a href="/estados/{u}/">{e(b.ufs[u]["nome"])}</a> ({fmt(n)})' for u, n in ufs) + f" — de {fmt(com_uf)} pessoas premiadas com UF no Brasil.</p>" if ufs else ""}
{NOTA}
<h2>Formatos</h2>
<ul>{"".join(f"<li>{e(reg)}: {min(a)}–{max(a)}</li>" for reg, a in regimes.items())}</ul>
<h2>Mais premiados</h2>
<div class="rolagem"><table class="tabela"><thead><tr><th scope="col">Pessoa</th><th class="num" scope="col">1º lugar</th><th class="num" scope="col">Prêmios</th><th class="num" scope="col">Indicações</th></tr></thead><tbody>
{"".join(f'<tr><td>{lnk_pessoa(b, i)}</td><td class="num">{v}</td><td class="num">{pr}</td><td class="num">{ind}</td></tr>' for i, v, pr, ind in rk)}
</tbody></table></div>
<h2>Edições</h2>
<div class="rolagem"><table class="tabela"><thead><tr><th scope="col">Ano</th><th class="num" scope="col">Pessoas-autoras</th><th class="num" scope="col">Mulheres</th><th class="num" scope="col">Negras (pelo menos)</th><th scope="col">1º lugar</th></tr></thead><tbody>
{"".join(linhas_ed)}
</tbody></table></div>
</article>"""
    desc = (f"{nome} ({anos[0]}–{anos[-1]}): vencedores e indicados de {fmt(len(anos))} edições, com o perfil de quem chega ao prêmio — "
            f"{fmt_pct(r['pctMulheres'])} mulheres, pelo menos {fmt(r['negras'])} pessoas negras, UF de nascimento. Dados com fonte.")
    ld = [{"@context": "https://schema.org", "@type": "CollectionPage", "name": nome, "url": f"{SITE}/premios/{pid}/", "inLanguage": "pt-BR",
           "about": {"@type": "Thing", "name": nome, "sameAs": p["fonte"]},
           "mainEntity": {"@type": "ItemList", "name": f"Edições do {nome}", "numberOfItems": len(anos),
                          "itemListElement": [{"@type": "ListItem", "position": i + 1, "url": f"{SITE}/premios/{pid}/{a}/", "name": f"{nome} {a}"} for i, a in enumerate(anos)]}}]
    return pagina(f"/premios/{pid}/", f"{nome}: vencedores, indicados e perfil dos autores ({anos[0]}–{anos[-1]}) | Literadados", desc, corpo, ld,
                  [("Prêmios", "/premios/"), (nome, f"/premios/{pid}/")], "/premios/")


def pagina_premios(b):
    itens = []
    for p in b.premios:
        anos = b.anos(p["id"])
        if not anos:
            continue
        r = resumo(b.de(p["id"]))
        eds = " ".join(f'<a href="/premios/{p["id"]}/{a}/">{a}</a>' for a in anos)
        itens.append(f'<section><h2><a href="/premios/{p["id"]}/">{e(p["nome"])}</a></h2><p>{e(p["organizador"])} · {fmt(len(anos))} edições ({anos[0]}–{anos[-1]}) · '
                     f'{fmt(r["pessoas"])} pessoas-autoras · {fmt_pct(r["pctMulheres"])} mulheres ({fmt(r["mulheres"])}) · pelo menos {fmt(r["negras"])} pessoas negras</p>'
                     f'<p class="anos-lista">{eds}</p></section>')
    corpo = f"""<article class="secao"><header class="secao-cab"><p class="sobretitulo">Prêmios</p><h1>Prêmios literários no Literadados</h1>
<p class="lead">Cada prêmio, cada edição: quem venceu, quem chegou à lista e o perfil (gênero, raça autodeclarada, UF de nascimento) de quem escreveu.</p></header>
{"".join(itens)}</article>"""
    ld = [{"@context": "https://schema.org", "@type": "CollectionPage", "name": "Prêmios literários no Literadados", "url": f"{SITE}/premios/",
           "mainEntity": {"@type": "ItemList", "itemListElement": [{"@type": "ListItem", "position": i + 1, "url": f"{SITE}/premios/{p['id']}/", "name": p["nome"]}
                                                                    for i, p in enumerate(x for x in b.premios if b.anos(x["id"]))]}}]
    nomes_p = " e ".join(p["nome"] for p in b.premios if b.anos(p["id"]))
    return pagina("/premios/", "Prêmios literários: edições, vencedores e indicados | Literadados",
                  f"{nomes_p}: todas as edições coletadas, com vencedores, indicados e o perfil de quem chega a cada prêmio.", corpo, ld, [("Prêmios", "/premios/")], "/premios/")


# ---------- pessoas ----------
def link_fonte(u) -> str:
    us = [x.strip() for x in (u or "").split(" ; ") if x.strip().startswith("http")]
    return " ".join(f'<a href="{e(x)}" rel="noopener">fonte</a>' for x in us) if us else '<span class="muted">(sem fonte)</span>'


def pagina_pessoa(b, pid):
    p, m = b.pessoas[pid], b.midia.get(pid, {})
    ls = [l for l in b.part if l["pessoa_id"] == pid]
    jur = [j for j in b.jurados if j["pessoa_id"] == pid]
    dist = [d for d in b.distincoes if d["pessoa_id"] == pid]
    jur_dist = [j for j in b.juri_dist if j["pessoa_id"] == pid]
    obras = sorted(obras_de(b, ls), key=lambda o: (o["ano"], o["premio"], ordem_cat(o["categoria"])))
    pap = {(o["premio"], o["ano"], o["nome_original"], o["obra_id"]): [x for x in ("autor", "ilustrador", "organizador") if pid in o[x]] for o in obras}
    contam = [o for o in obras if "organizador" not in pap[(o["premio"], o["ano"], o["nome_original"], o["obra_id"])] or len(pap[(o["premio"], o["ano"], o["nome_original"], o["obra_id"])]) > 1]
    premiadas = [o for o in contam if o["colocacao"]]
    vitorias = [o for o in contam if o["colocacao"] == 1]
    premios_ids = list(dict.fromkeys([o["premio"] for o in obras] + [j["premio_id"] for j in jur + jur_dist] + [d["premio_id"] for d in dist]))
    nomes_premios = " e no ".join(b.nome_premio[x] for x in premios_ids)
    anos = sorted({o["ano"] for o in obras} | {j["ano"] for j in jur + jur_dist} | {d["ano"] for d in dist})
    nasc = lugar(p)
    ident = ", ".join(x for x in [nasc, str(p["ano_nascimento"]) if p["ano_nascimento"] else ""] if x)
    mun = p["municipio_nascimento"] if pid in b.mun_pessoa else None
    ident_html = lnk_mun(b.mun_pessoa[pid], mun) + e(ident[len(mun):]) if mun else e(ident)  # lugar() começa pelo município
    partes = []
    if contam:
        partes.append(f"teve {fmt(len(contam))} indicaç{'ão' if len(contam) == 1 else 'ões'}")
        if premiadas:
            partes.append(f"recebeu {fmt(len(premiadas))} prêmio{'' if len(premiadas) == 1 else 's'}"
                          + (f", {fmt(len(vitorias))} deles em 1º lugar" if vitorias and len(premiadas) > 1 else " em 1º lugar" if vitorias else ""))
    if dist:
        partes.append("recebeu " + " e ".join(f"o {d['nome_original']} ({d['ano']})" for d in dist) + ", pelo conjunto da obra")
    if jur or jur_dist:
        n = len({(j["premio_id"], j["ano"]) for j in jur + jur_dist})  # por edição, não por categoria
        partes.append(f"integrou o júri {fmt(n)} vez{'' if n == 1 else 'es'}")
    lead = (f"<b>{e(p['nome'])}</b>{f' ({ident_html})' if ident else ''} " + ", ".join(partes[:-1]) + (" e " if len(partes) > 1 else "") + partes[-1]
            + f" no {e(nomes_premios)}" + (f", entre {anos[0]} e {anos[-1]}" if len(anos) > 1 else f", em {anos[0]}") + ".") if partes else ""
    # Gênero (CA-27.3): atribuído = marcado; sem fonte nem atribuição = não identificado.
    if p["genero_evidencia"] == "atribuicao":
        gen = f"{ROT_GEN[p['genero']]}* <span class=\"muted pequeno\">— atribuído pelo primeiro nome, sem fonte; pode estar errado</span>"
    else:
        gen = ROT_GEN[p["genero"]] + (" " + link_fonte(p["genero_fonte"]) if p["genero"] != "nao_identificado" else "")
    if p["raca"] != "sem_declaracao":
        tipo = "autodeclaração pública" if p["raca_evidencia"] == "autodeclaracao" else "fonte curada por identidade"
        raca = (f"{ROT_RACA[p['raca']]} <span class=\"muted pequeno\">({tipo})</span> {link_fonte(p['raca_fonte'])}"
                + (f"<blockquote>{e(p['raca_trecho'])}</blockquote>" if p["raca_trecho"] else ""))
    else:
        raca = ("Sem autodeclaração pública encontrada <span class=\"muted pequeno\">— "
                + ("busca feita pelo protocolo" if p["raca_busca"] == "completa" else "busca interrompida: pode haver declaração não encontrada")
                + ". Sem declaração não quer dizer pessoa branca.</span>")
    uf_link = f' <a href="/estados/{p["uf_nascimento"]}/">({e(b.ufs[p["uf_nascimento"]]["nome"])})</a>' if p["uf_nascimento"] in b.ufs else ""
    nasc_dd = (ident_html + uf_link + " " + link_fonte(p["nascimento_fonte"])) if ident else '<span class="muted">sem dado</span>'
    externos = [f'<a href="https://www.wikidata.org/wiki/{e(p["wikidata"])}" rel="noopener">Wikidata {e(p["wikidata"])}</a>' if p["wikidata"] else "",
                f'<a href="https://pt.wikipedia.org/wiki/{quote(m["wikipedia_pt"].replace(" ", "_"))}" rel="noopener">Wikipédia</a>' if m.get("wikipedia_pt") else "", b.ufsc.get(pid, "")]
    foto, img_url = "", None
    if m.get("imagem") and (Path(__file__).parent / "web" / "fotos" / f"{pid}-480.webp").exists():
        img_url = f"{SITE}/fotos/{quote(pid)}-480.webp"
        arquivo = "https://commons.wikimedia.org/wiki/File:" + quote(m["imagem"].replace(" ", "_"))
        foto = (f'<figure class="foto-estatica"><div class="foto-palco"><div class="foto-tilt"><img src="/fotos/{quote(pid)}-480.webp" alt="{e(p["nome"])}" width="240" height="276" loading="lazy" decoding="async"></div></div>'
                f'<figcaption class="credito">Foto: {e(m["imagem_autor"])}, {e(m["imagem_licenca"])} · <a href="{e(arquivo)}" rel="noopener">Wikimedia Commons</a></figcaption></figure>')
    elif not m.get("imagem") and (f := b.fotos.get(pid)):  # exibida da fonte, sem cópia no site (CA-11.3)
        foto = (f'<figure class="foto-estatica"><div class="foto-palco"><div class="foto-tilt"><img src="{e(f["foto_url"])}" alt="{e(p["nome"])}" width="240" height="276" loading="lazy" decoding="async" referrerpolicy="no-referrer"></div></div>'
                f'<figcaption class="credito">Foto: <a href="{e(f["pagina"])}" rel="noopener">{e(f["fonte"])}</a> · {"autoria e licença na página do arquivo" if f["fonte"] == "Wikimedia Commons" else "direitos reservados"}</figcaption></figure>')
    papel_rot = {"autor": "", "ilustrador": " (ilustração)", "organizador": " (organização)"}
    linhas_t = "".join(
        f'<tr><td><a href="/premios/{o["premio"]}/{o["ano"]}/">{o["ano"]}</a></td><td>{e(b.nome_premio[o["premio"]])}</td><td>{e(o["nome_original"])}</td>'
        f'<td><i>{e(o["titulo"])}</i>{"".join(papel_rot[x] for x in pap[(o["premio"], o["ano"], o["nome_original"], o["obra_id"])])}</td>'
        f'<td>{lnk_editora(b, o["editora"])}</td><td>{b.resultado(o)}</td></tr>' for o in sorted(obras, key=lambda o: -o["ano"]))  # a mais recente primeiro, como na janela
    corpo = f"""<article class="secao pessoa-estatica">
<header class="secao-cab"><p class="sobretitulo">Pessoa</p><h1>{e(p["nome"])}</h1>{f'<p class="lead">{lead}</p>' if lead else ""}
<p class="links-externos"><a class="chip-link" href="/premios.html#/pessoa/{quote(pid)}">Abrir no painel</a> {" ".join(x for x in externos if x)}</p></header>
{foto}
<dl class="fatos">
<dt>Gênero</dt><dd>{gen}</dd>
<dt>Raça declarada</dt><dd>{raca}</dd>
<dt>Nascimento</dt><dd>{nasc_dd}</dd>
</dl>
{f'''<h2>Nos prêmios</h2><div class="rolagem"><table class="tabela"><thead><tr><th scope="col">Ano</th><th scope="col">Prêmio</th><th scope="col">Categoria</th><th scope="col">Obra</th><th scope="col">Editora</th><th scope="col">Resultado</th></tr></thead>
<tbody>{linhas_t}</tbody></table></div>''' if obras else ""}
{("<h2>Conjunto da obra</h2><p class=\"muted pequeno\">Prêmio pela trajetória, sem livro concorrendo; fica fora das contas por livro.</p><ul>" + "".join(f'<li>{e(d["nome_original"])} {d["ano"]} <span class="muted pequeno">({e(b.nome_premio[d["premio_id"]])})</span> {link_fonte(d["fonte"].split(" ; ")[0])}</li>' for d in sorted(dist, key=lambda d: -d["ano"])) + "</ul>") if dist else ""}
{("<h2>Júri</h2><ul>" + "".join(f'<li><a href="/premios/{j["premio_id"]}/{j["ano"]}/">{e(b.nome_premio[j["premio_id"]])} {j["ano"]}</a> — {e(j["nome_original"])}</li>' for j in jur)
  + "".join(f'<li>{e(j["nome_original"])} {j["ano"]} <span class="muted pequeno">(conjunto da obra)</span></li>' for j in jur_dist) + "</ul>") if jur or jur_dist else ""}
{bloco_mapeamento_pessoa(b, pid)}{f'<div data-bau="{e(pid)}"></div>' if pid in b.bau else ""}
<p class="muted pequeno">Raça só entra por autodeclaração pública, com link e trecho; gênero sem fonte é atribuído pelo nome e marcado. Encontrou um erro? Use o <a href="/sobre.html#sugerir">formulário da página Sobre</a>, com a fonte. <a href="/sobre.html">Método</a>.</p>
</article>"""
    pessoa = {"@type": "Person", "name": p["nome"], "url": f"{SITE}/pessoas/{quote(pid)}/"}
    same = [f"https://www.wikidata.org/wiki/{p['wikidata']}"] if p["wikidata"] else []
    if m.get("wikipedia_pt"):
        same.append(f"https://pt.wikipedia.org/wiki/{quote(m['wikipedia_pt'].replace(' ', '_'))}")
    if same:
        pessoa["sameAs"] = same
    if p["genero"] in GENERO_LD and p["genero_evidencia"] != "atribuicao":  # gênero só com fonte; raça nunca (CA-27.3)
        pessoa["gender"] = GENERO_LD[p["genero"]]
    if p["ano_nascimento"]:
        pessoa["birthDate"] = str(p["ano_nascimento"])
    if nasc:
        pessoa["birthPlace"] = {"@type": "Place", "name": nasc + ("" if p["uf_nascimento"] == "EX" else ", Brasil")}
    if img_url:
        pessoa["image"] = img_url
    if premiadas or dist:
        pessoa["award"] = ([f"{b.nome_premio[o['premio']]} {o['ano']} — {o['nome_original']}, {o['colocacao']}º lugar" for o in premiadas]
                           + [f"{d['nome_original']} {d['ano']} (conjunto da obra)" for d in dist])
    ld = [{"@context": "https://schema.org", "@type": "ProfilePage", "url": f"{SITE}/pessoas/{quote(pid)}/", "inLanguage": "pt-BR", "mainEntity": pessoa}]
    desc = (f"{p['nome']}: " + (f"{fmt(len(contam))} indicações e {fmt(len(premiadas))} prêmios" if contam
                                 else ", ".join(f"{d['nome_original']} {d['ano']}" for d in dist) if dist else "júri")
            + f" no {nomes_premios} ({anos[0]}{'–' + str(anos[-1]) if len(anos) > 1 else ''}). Obras, editoras, nascimento, gênero e raça declarada, com fontes.")
    return pagina(f"/pessoas/{quote(pid)}/", f"{p['nome']} nos prêmios literários | Literadados", desc, corpo, ld,
                  [("Pessoas", "/pessoas/"), (p["nome"], f"/pessoas/{quote(pid)}/")], "/pessoas/", "profile", img_url)


def _sem_acento(nome):
    import unicodedata
    return "".join(c for c in unicodedata.normalize("NFD", nome.strip().lower()) if not unicodedata.combining(c))


def _inicial(nome):
    c = _sem_acento(nome)[:1].upper()
    return c if c.isalpha() else "#"


def lista_autores(b) -> list[dict]:
    """Todo mundo com dado coletado, uma vez cada (CA-47.1): a base (página própria ou, sem ela, a da UFSC), depois quem só está na UFSC ou no Wikidata, com link para a fonte."""
    contagem = defaultdict(lambda: [0, 0])
    for o in obras_de(b, b.autores):
        for i in o["autor"]:
            contagem[i][0] += 1
            contagem[i][1] += bool(o["colocacao"])
    distinguidas, com_pagina = {d["pessoa_id"] for d in b.distincoes}, set(b.ids)
    mapeadas = {i: (f"/mapeamento/{slug_cidade(n)}/pessoas/{quote(i)}/", n) for i, n in
                b.con.execute("SELECT m.pessoa_id, t.nome FROM v_pessoa_mapeada m JOIN territorio t ON t.codigo = m.municipio ORDER BY 2 DESC").fetchall()}
    na_ufsc = dict(b.con.execute("SELECT pessoa_id, url FROM autor_ufsc WHERE pessoa_id IS NOT NULL").fetchall())
    lista = []
    for i, p in b.pessoas.items():
        ind, premios = contagem[i]
        if i in com_pagina:
            href = f"/pessoas/{quote(i)}/"
            nota = (f"{fmt(ind)} ind." if ind else "conjunto da obra" if i in distinguidas else "júri") + (f" · {fmt(premios)} prêmio{'s' if premios > 1 else ''}" if premios else "")
        else:
            href, cidade = mapeadas.get(i, (None, None))
            nota = e(cidade) if href else "UFSC\u00a0↗" if i in na_ufsc else ""
        lista.append({"nome": p["nome"], "href": href or na_ufsc.get(i), "nota": nota, "origem": "perfil" if href else "sem_perfil"})
    for nome, nasc, morte, uf, url, origem in b.con.execute("""SELECT nome, ano_nascimento, ano_morte, uf, url, 'ufsc' FROM autor_ufsc WHERE pessoa_id IS NULL
                                                               UNION ALL SELECT nome, ano_nascimento, ano_morte, uf, url, 'wikidata' FROM autor_wikidata""").fetchall():
        vida = f"{nasc}–{morte}" if nasc and morte else f"nasc. {nasc}" if nasc else f"m. {morte}" if morte else ""
        fonte = "UFSC" if origem == "ufsc" else "Wikipédia" if "wikipedia.org" in url else "Wikidata"
        lista.append({"nome": nome, "href": url, "nota": "\u00a0· ".join(x for x in (vida, uf, f"{fonte}\u00a0↗") if x), "origem": origem})
    return sorted(lista, key=lambda x: (_sem_acento(x["nome"]), x["nota"]))


def pagina_pessoas(b):
    lista = lista_autores(b)
    n = Counter(x["origem"] for x in lista)
    grupos = defaultdict(list)
    for x in lista:
        grupos[_inicial(x["nome"])].append(x)
    letras = sorted(grupos, key=lambda l: (l == "#", l))
    item = lambda x: (f'<a href="{e(x["href"])}">{e(x["nome"])}</a>' if x["href"] else e(x["nome"])) + (f' <small>{x["nota"]}</small>' if x["nota"] else "")
    # id na lista, dentro do <details>: o link da letra e a busca do navegador abrem a letra sozinhos (CA-47.5)
    secoes = "".join(f'<details class="letra"><summary><h2>{l}</h2> {fmt(len(grupos[l]))} nome{"s" if len(grupos[l]) > 1 else ""}</summary><ul class="colunas-lista" id="letra-{l}">'
                     + "".join(f"<li>{item(x)}</li>" for x in grupos[l]) + "</ul></details>" for l in letras)
    fontes = [t for t in (n["ufsc"] and f'{fmt(n["ufsc"])} vêm do <a href="/sobre.html#acervo-ufsc">acervo da UFSC</a>',
                          n["wikidata"] and f'{fmt(n["wikidata"])} do <a href="/sobre.html#autores-wikidata">Wikidata</a>') if t]
    fora = f" {' e '.join(fontes)}, e o nome abre a página da fonte (↗)." if fontes else ""
    corpo = f"""<article class="secao"><header class="secao-cab"><p class="sobretitulo">Pessoas</p><h1>Pessoas de A a Z</h1>
<p class="lead">{fmt(len(lista))} nomes com dados coletados. {fmt(n["perfil"])} têm perfil no Literadados: autoria, ilustração, organização e júri dos prêmios, e o Cenário de Florianópolis.{fora}</p>
<p class="muted pequeno">A lista não é um censo. Quem vem da UFSC ou do Wikidata não necessariamente concorreu a um prêmio e não entra nos números dos prêmios.</p>
<nav class="letras" aria-label="Letras">{" ".join(f'<a href="#letra-{l}">{l}</a>' for l in letras)}</nav></header>
{secoes}</article>"""
    return pagina("/pessoas/", "Autores e pessoas do livro de A a Z | Literadados",
                  f"{fmt(len(lista))} nomes da literatura, de A a Z: {fmt(n['perfil'])} com perfil, obras e fontes no Literadados, e os outros com link para a UFSC, a Wikipédia ou o Wikidata.",
                  corpo, [{"@context": "https://schema.org", "@type": "CollectionPage", "name": "Pessoas de A a Z", "url": f"{SITE}/pessoas/", "inLanguage": "pt-BR"}],
                  [("Pessoas", "/pessoas/")], "/pessoas/")


# ---------- estados ----------
def em_uf(uf, nome):
    return f"{'na' if uf in NA else 'no' if uf in NO else 'em'} {nome}"


def pagina_estado(b, uf):
    u = b.ufs[uf]
    em = em_uf(uf, u["nome"])
    ls = [l for l in b.autores if l["uf_nascimento"] == uf]
    r = resumo(ls)
    total_br = len({l["pessoa_id"] for l in b.autores if l["uf_nascimento"] in b.ufs})
    rk = ranking(ls, n=10_000)
    por_premio = "; ".join(f"{b.nome_premio[p['id']]}: {fmt(len({l['pessoa_id'] for l in ls if l['premio'] == p['id']}))}" for p in b.premios if any(l["premio"] == p["id"] for l in ls))
    prem = len({l["pessoa_id"] for l in ls if l["premiada"]})
    venc = len({l["pessoa_id"] for l in ls if l["vencedora"]})
    corpo = f"""<article class="secao"><header class="secao-cab"><p class="sobretitulo">Estado · {e(u["regiao"])}</p><h1>Nascidos {e(em)} nos prêmios literários</h1>
<p class="lead">{fmt(r["pessoas"])} pessoas-autoras nasceram {e(em)} ({uf}): {fmt_pct(pct(r["pessoas"], total_br))} das {fmt(total_br)} com UF de nascimento conhecida no Brasil.
{fmt(prem)} foram premiadas e {fmt(venc)} venceram (1º lugar). Por prêmio: {por_premio}.</p>
<p class="links-externos"><a class="chip-link" href="/premios.html#/uf/{uf}">Abrir no painel, com gráficos</a></p></header>
{kpis_resumo(r)}
{NOTA}
<h2>Quem nasceu {e(em)}</h2>
<div class="rolagem"><table class="tabela"><thead><tr><th scope="col">Pessoa</th><th class="num" scope="col">1º lugar</th><th class="num" scope="col">Prêmios</th><th class="num" scope="col">Indicações</th></tr></thead><tbody>
{"".join(f'<tr><td>{lnk_pessoa(b, i)}</td><td class="num">{v}</td><td class="num">{pr}</td><td class="num">{ind}</td></tr>' for i, v, pr, ind in rk)}
</tbody></table></div>
{bloco_leitura_uf(b.con, uf)}</article>"""
    ld = [{"@context": "https://schema.org", "@type": "CollectionPage", "name": f"Nascidos {em} nos prêmios literários", "url": f"{SITE}/estados/{uf}/",
           "about": {"@type": "AdministrativeArea", "name": u["nome"], "containedInPlace": {"@type": "Country", "name": "Brasil"}},
           "mainEntity": {"@type": "ItemList", "numberOfItems": len(rk), "itemListElement": [
               {"@type": "ListItem", "position": i + 1, "item": {"@type": "Person", "name": b.pessoas[x[0]]["nome"], "url": f"{SITE}/pessoas/{quote(x[0])}/"}} for i, x in enumerate(rk)]}}]
    return pagina(f"/estados/{uf}/", f"Escritores nascidos {em} nos prêmios literários | Literadados",
                  f"{fmt(r['pessoas'])} pessoas-autoras nascidas {em} chegaram aos prêmios literários da base; {fmt(prem)} premiadas. Lista, números e fontes.",
                  corpo, ld, [("Estados", "/estados/"), (u["nome"], f"/estados/{uf}/")], "/estados/")


def pagina_estados(b, ufs):
    total = len({l["pessoa_id"] for l in b.autores if l["uf_nascimento"] in b.ufs})
    linhas = []
    for uf in sorted(ufs, key=lambda x: -len({l["pessoa_id"] for l in b.autores if l["uf_nascimento"] == x})):
        ls = [l for l in b.autores if l["uf_nascimento"] == uf]
        n = len({l["pessoa_id"] for l in ls})
        linhas.append(f'<tr><td><a href="/estados/{uf}/">{e(b.ufs[uf]["nome"])}</a></td><td>{e(b.ufs[uf]["regiao"])}</td><td class="num">{fmt(n)}</td>'
                      f'<td class="num">{fmt_pct(pct(n, total))}</td><td class="num">{fmt(len({l["pessoa_id"] for l in ls if l["premiada"]}))}</td></tr>')
    ex = len({l["pessoa_id"] for l in b.autores if l["uf_nascimento"] == "EX"})
    sem = len({l["pessoa_id"] for l in b.autores if not l["uf_nascimento"]})
    corpo = f"""<article class="secao"><header class="secao-cab"><p class="sobretitulo">Estados</p><h1>Onde nasceram as pessoas-autoras</h1>
<p class="lead">UF de nascimento das {fmt(total)} pessoas-autoras nascidas no Brasil com dado conhecido. Outras {fmt(ex)} nasceram fora do Brasil e {fmt(sem)} não têm o dado.</p></header>
<div class="rolagem"><table class="tabela"><thead><tr><th scope="col">Estado</th><th scope="col">Região</th><th class="num" scope="col">Pessoas-autoras</th><th class="num" scope="col">% do Brasil</th><th class="num" scope="col">Premiadas</th></tr></thead>
<tbody>{"".join(linhas)}</tbody></table></div>{NOTA}</article>"""
    return pagina("/estados/", "Estado de nascimento dos autores dos prêmios literários | Literadados",
                  "Em que estado nasceram as pessoas-autoras que chegam aos prêmios literários: número, parcela do Brasil e premiadas, por UF.",
                  corpo, [{"@context": "https://schema.org", "@type": "CollectionPage", "name": "Estados", "url": f"{SITE}/estados/", "inLanguage": "pt-BR"}],
                  [("Estados", "/estados/")], "/estados/")


# ---------- editoras (RF-29) ----------
def linhas_editora(b, nome):
    return [l for l in b.autores if l["editora"] == nome]


def contagem_editora(ls) -> dict:
    """Como metricas.perfilEditora: obra distinta por prêmio, ano e categoria, só autoria."""
    ind = {}
    for l in ls:
        ind.setdefault((l["premio"], l["ano"], l["nome_original"], l["obra_id"]), l)
    return {"indicacoes": len(ind), "premiadas": sum(bool(l["premiada"]) for l in ind.values()), "vencedoras": sum(bool(l["vencedora"]) for l in ind.values())}


def marca_editora(ed, logo=None):
    palavras = [p for p in ed["nome"].split() if p.lower() not in {"editora", "edições", "editorial", "de", "da", "das", "do", "dos", "e", "a", "o"}]
    iniciais = ("".join(p[0] for p in palavras[:2]) if len(palavras) > 1 else (palavras or [ed["nome"]])[0][:2]).upper()
    imagem = (f'<img src="{e(logo["imagem_url"])}" alt="" width="180" height="150" decoding="async" referrerpolicy="no-referrer" '
              'onload="this.closest(\'figure\').classList.add(\'logo-carregado\')" onerror="this.closest(\'figure\').classList.remove(\'tem-logo\'); this.remove()">') if logo else ""
    fonte = (f'<span class="marca-fonte">Logotipo: <a href="{e(logo["pagina"])}" target="_blank" rel="noopener noreferrer">{e(logo["fonte"])}</a></span>') if logo else ""
    return (f'<figure class="editora-marca{" tem-logo" if logo else ""}"><div class="editora-logo{" logo-escuro" if logo and logo["fundo"] == "escuro" else ""}" role="img" aria-label="Identidade visual de {e(ed["nome"])}">'
            '<svg viewBox="0 0 180 150" aria-hidden="true"><path d="M38 27h104M38 123h104M52 21v12m76-12v12M52 117v12m76-12v12"/>'
            f'<text x="90" y="91" text-anchor="middle">{e(iniciais)}</text></svg>{imagem}</div>'
            f'<figcaption class="credito"><span class="marca-alternativa">Marca tipográfica</span>{fonte}</figcaption></figure>')


def sede_html(b, eid) -> str:
    ed = b.editoras[eid]
    return "/".join(x for x in [ed["municipio_sede"] and lnk_mun(b.mun_editora.get(eid), ed["municipio_sede"]), e(ed["uf_sede"] or "")] if x)


def pagina_editora(b, eid, posicao, total_ed):
    ed = b.editoras[eid]
    ls = linhas_editora(b, ed["nome"])
    r, c = resumo(ls), contagem_editora(ls)
    anos = sorted({l["ano"] for l in ls})
    sede = "/".join(x for x in [ed["municipio_sede"], ed["uf_sede"]] if x)
    por_premio = []
    for p in b.premios:
        lp = [l for l in ls if l["premio"] == p["id"]]
        if lp:
            cp, ap = contagem_editora(lp), sorted({l["ano"] for l in lp})
            por_premio.append((p["nome"], cp, ap))
    obras = sorted(obras_de(b, [l for l in b.part if l["editora"] == ed["nome"]]), key=lambda o: (-o["ano"], o["premio"], ordem_cat(o["categoria"]), o["titulo"]))
    obras = [o for o in obras if o["autor"]]  # como as contagens: obra com autoria
    autores = Counter(l["pessoa_id"] for l in ls)
    linhas_t = "".join(f'<tr><td><a href="/premios/{o["premio"]}/{o["ano"]}/">{o["ano"]}</a></td><td>{e(b.nome_premio[o["premio"]])}</td><td>{e(o["nome_original"])}</td>'
                       f'<td><i>{e(o["titulo"])}</i>, de {nomes(b, o["autor"])}</td><td>{b.resultado(o)}</td></tr>' for o in obras)
    lead = (f"{e(ed['nome'])}{' (grupo ' + e(ed['grupo']) + ')' if ed['grupo'] else ', editora independente'}{', sede: ' + sede_html(b, eid) if sede else ''}, "
            f"teve {fmt(c['indicacoes'])} indicaç{'ão' if c['indicacoes'] == 1 else 'ões'} nos prêmios da base entre {anos[0]} e {anos[-1]}: "
            f"{fmt(c['premiadas'])} premiada{'' if c['premiadas'] == 1 else 's'}, {fmt(c['vencedoras'])} em 1º lugar. É a {posicao}ª de {fmt(total_ed)} editoras em indicações.")
    corpo = f"""<article class="secao"><header class="secao-cab editora-cab-estatica">{marca_editora(ed, b.logos.get(eid))}<div><p class="sobretitulo">Editora</p><h1>{e(ed["nome"])}</h1>
<p class="lead">{lead}</p>
<p class="links-externos"><a class="chip-link" href="/premios.html#/editora/{quote(eid)}">Abrir no painel, com gráfico</a></p></div></header>
{kpis([(e(n), fmt(cp["indicacoes"]), f"indicações ({ap[0]}–{ap[-1]}); {fmt(cp['premiadas'])} premiadas, {fmt(cp['vencedoras'])} em 1º lugar") for n, cp, ap in por_premio])}
<h2>Quem a editora levou aos prêmios</h2>
{kpis_resumo(r)}
{NOTA}
<p>Autoras e autores publicados ({fmt(len(autores))}), com as indicações por esta editora: {", ".join(f"{lnk_pessoa(b, i)} ({n})" for i, n in sorted(autores.items(), key=lambda x: (-x[1], b.pessoas[x[0]]["nome"])))}.</p>
<h2>Obras</h2>
<div class="rolagem"><table class="tabela"><thead><tr><th scope="col">Ano</th><th scope="col">Prêmio</th><th scope="col">Categoria</th><th scope="col">Obra</th><th scope="col">Resultado</th></tr></thead>
<tbody>{linhas_t}</tbody></table></div>
<p class="muted pequeno">Editora = a edição que concorreu (a mesma obra pode ter concorrido por editoras diferentes). Obras sem editora conhecida da época ficam fora.</p></article>"""
    org = {"@type": "Organization", "name": ed["nome"], "url": f"{SITE}/editoras/{quote(eid)}/"}
    if eid in b.logos:
        org["logo"] = b.logos[eid]["imagem_url"]
    if ed["grupo"]:
        org["parentOrganization"] = {"@type": "Organization", "name": ed["grupo"]}
    if sede:
        org["address"] = {"@type": "PostalAddress", **({"addressLocality": ed["municipio_sede"]} if ed["municipio_sede"] else {}),
                          **({"addressRegion": ed["uf_sede"], "addressCountry": "BR"} if ed["uf_sede"] and ed["uf_sede"] != "EX" else {})}
    ld = [{"@context": "https://schema.org", "@type": "AboutPage", "url": f"{SITE}/editoras/{quote(eid)}/", "inLanguage": "pt-BR", "mainEntity": org}]
    desc = (f"{ed['nome']} nos prêmios literários: {fmt(c['indicacoes'])} indicações, {fmt(c['premiadas'])} premiadas e {fmt(c['vencedoras'])} em 1º lugar "
            f"({anos[0]}–{anos[-1]}); obras, autores publicados e perfil de quem a editora levou à lista.")
    return pagina(f"/editoras/{quote(eid)}/", f"{ed['nome']} nos prêmios literários | Literadados", desc, corpo, ld,
                  [("Editoras", "/editoras/"), (ed["nome"], f"/editoras/{quote(eid)}/")], "/editoras/")


def ranking_editoras(b):
    cont = {eid: contagem_editora(linhas_editora(b, ed["nome"])) for eid, ed in b.editoras.items()}
    ids = sorted((i for i in cont if cont[i]["indicacoes"]), key=lambda i: (-cont[i]["indicacoes"], b.editoras[i]["nome"]))
    pos = {i: 1 + sum(cont[j]["indicacoes"] > cont[i]["indicacoes"] for j in ids) for i in ids}  # empate = mesma posição
    return ids, cont, pos


def pagina_editoras(b, ids, cont, pos):
    linhas = "".join(f'<tr><td class="num">{pos[i]}</td><td><a href="/editoras/{quote(i)}/">{e(b.editoras[i]["nome"])}</a></td><td>{e(b.editoras[i]["grupo"] or "independente")}</td>'
                     f'<td>{sede_html(b, i) or "–"}</td>'
                     f'<td class="num">{fmt(cont[i]["indicacoes"])}</td><td class="num">{fmt(cont[i]["premiadas"])}</td><td class="num">{fmt(cont[i]["vencedoras"])}</td></tr>' for i in ids)
    sem = len({(l["premio"], l["ano"], l["nome_original"], l["obra_id"]) for l in b.autores if not l["editora"]})
    corpo = f"""<article class="secao"><header class="secao-cab"><p class="sobretitulo">Editoras</p><h1>Editoras nos prêmios literários</h1>
<p class="lead">As {fmt(len(ids))} editoras com obras indicadas, em ordem de indicações. {fmt(sem)} indicações não têm editora conhecida da época (comuns antes de 2000) e ficam fora.</p>
<p class="links-externos"><a class="chip-link" href="/editoras.html">Abrir o cadastro de editoras, com mapa e gráficos</a></p></header>
<div class="rolagem"><table class="tabela"><thead><tr><th class="num" scope="col">#</th><th scope="col">Editora</th><th scope="col">Grupo</th><th scope="col">Sede</th><th class="num" scope="col">Indicações</th><th class="num" scope="col">Premiadas</th><th class="num" scope="col">1º lugar</th></tr></thead>
<tbody>{linhas}</tbody></table></div></article>"""
    ld = [{"@context": "https://schema.org", "@type": "CollectionPage", "name": "Editoras nos prêmios literários", "url": f"{SITE}/editoras/", "inLanguage": "pt-BR",
           "mainEntity": {"@type": "ItemList", "numberOfItems": len(ids), "itemListElement": [
               {"@type": "ListItem", "position": k + 1, "url": f"{SITE}/editoras/{quote(i)}/", "name": b.editoras[i]["nome"]} for k, i in enumerate(ids[:100])]}}]
    return pagina("/editoras/", "Editoras nos prêmios literários: indicações e premiadas | Literadados",
                  f"As {fmt(len(ids))} editoras com obras indicadas aos prêmios literários da base: indicações, premiadas, 1º lugares, grupo e sede.",
                  corpo, ld, [("Editoras", "/editoras/")], "/editoras/")


# ---------- perguntas frequentes (AEO) ----------
def perguntas(b):
    """(pergunta, resposta em HTML). Números calculados; texto puro do JSON-LD sai do HTML sem tags."""
    qs = []
    r = resumo(b.autores)
    ativos = [p for p in b.premios if b.anos(p["id"])]
    periodo = "; ".join(f"{p['nome']}, {b.anos(p['id'])[0]}–{b.anos(p['id'])[-1]} ({fmt(len(b.anos(p['id'])))} edições)" for p in ativos)
    por_pessoa = defaultdict(set)
    for l in b.autores:
        por_pessoa[l["pessoa_id"]].add(l["premio"])
    varios = sum(len(v) > 1 for v in por_pessoa.values())
    qs.append(("Quantas pessoas chegaram aos prêmios literários reunidos no Literadados?",
               f"{fmt(r['pessoas'])} pessoas-autoras, em {fmt(r['indicacoes'])} indicações: {e(periodo)}. {fmt(varios)} delas passaram por mais de um prêmio."))
    qs.append(("Qual a participação de mulheres nos prêmios literários?",
               f"Na base inteira, {fmt_pct(r['pctMulheres'])} das pessoas-autoras são mulheres ({fmt(r['mulheres'])} de {fmt(r['pessoas'])}). "
               + " ".join(f"No {e(p['nome'])}: {fmt_pct(x['pctMulheres'])} na lista ({fmt(x['mulheres'])} de {fmt(x['pessoas'])}) e {fmt_pct(v['pctMulheres'])} no 1º lugar ({fmt(v['mulheres'])} de {fmt(v['pessoas'])})."
                          for p in ativos for x, v in [(resumo(b.de(p["id"])), resumo([l for l in b.de(p["id"]) if l["vencedora"]]))])
               + (f" Para {fmt(r['generoAtribuido'])} pessoas, o gênero foi atribuído pelo primeiro nome, sem fonte." if r["generoAtribuido"] else "")))
    qs.append(("Quantos autores negros chegaram aos prêmios literários?",
               f"Pelo menos {fmt(r['negras'])} das {fmt(r['pessoas'])} pessoas-autoras ({fmt_pct(r['pctNegras'])}) se declararam publicamente negras, pretas ou pardas. "
               f"É um piso: {fmt(r['semDeclaracao'])} pessoas não têm autodeclaração pública encontrada, e isso não quer dizer que sejam brancas. "
               + " ".join(f"No {e(p['nome'])}: pelo menos {fmt(x['negras'])} de {fmt(x['pessoas'])}." for p in ativos for x in [resumo(b.de(p["id"]))])))
    for p in ativos:
        pid, nome = p["id"], p["nome"]
        rk = ranking(b.de(pid), 5)
        if rk and rk[0][1]:
            qs.append((f"Quem mais venceu o {nome}?",
                       f"Nas categorias do recorte, quem mais venceu (1º lugar) o {e(nome)} foi " + "; ".join(
                           f"{lnk_pessoa(b, i)} ({fmt(v)} vez{'es' if v > 1 else ''} em 1º lugar, {fmt(pr)} prêmio{'s' if pr > 1 else ''})" for i, v, pr, _ in rk if v) + "."))
        v = resumo([l for l in b.de(pid) if l["vencedora"]])
        pm = primeira_mulher(b, pid)
        qs.append((f"Quantas mulheres venceram o {nome}?",
                   f"{fmt(v['mulheres'])} das {fmt(v['pessoas'])} pessoas que venceram (1º lugar) o {e(nome)} nas categorias do recorte são mulheres ({fmt_pct(v['pctMulheres'])})."
                   + (f" A primeira vitória de uma mulher foi em {pm[0]}: " + "; ".join(f"{lnk_pessoa(b, l['pessoa_id'])}, em {e(l['nome_original'])}, com <i>{e(l['titulo'])}</i>" for l in pm[1]) + "." if pm else "")))
        ufs, com_uf = top_ufs([l for l in b.de(pid) if l["premiada"]])
        if ufs:
            qs.append((f"De que estados vêm os autores premiados no {nome}?",
                       f"Entre as {fmt(com_uf)} pessoas premiadas no {e(nome)} com UF de nascimento no Brasil, as que mais aparecem nasceram em "
                       + ", ".join(f'<a href="/estados/{u}/">{e(b.ufs[u]["nome"])}</a> ({fmt(n)}, {fmt_pct(pct(n, com_uf))})' for u, n in ufs) + "."))
        ultimo = b.anos(pid)[-1]
        vs = [o for o in obras_de(b, b.de(pid, ultimo, b.part)) if o["colocacao"] == 1]
        if vs:
            qs.append((f"Quem venceu o {nome} {ultimo}?",
                       f"No {e(nome)} {ultimo}, venceram (1º lugar): " + "; ".join(f"{e(o['nome_original'])}: {credito_obra(b, o)}" for o in sorted(vs, key=lambda o: ordem_cat(o["categoria"])))
                       + f'. <a href="/premios/{pid}/{ultimo}/">Veja a edição completa</a>.'))
        eds = Counter()
        for o in obras_de(b, b.de(pid, linhas=b.part)):
            if o["colocacao"] and o["editora"]:
                eds[o["editora"]] += 1
        if eds:
            qs.append((f"Quais editoras mais ganham o {nome}?",
                       f"Contando as obras premiadas no {e(nome)} com editora conhecida: " + ", ".join(f"{e(n)} ({fmt(k)})" for n, k in sorted(eds.items(), key=lambda x: (-x[1], x[0]))[:5])
                       + ". Obras premiadas sem editora conhecida da época (comuns antes de 2000) ficam fora da conta."))
    qs.append(("Como o Literadados sabe a raça de cada pessoa?",
               "Só por autodeclaração pública — entrevista, perfil, depoimento ou registro de candidatura no TSE — com link e trecho literal, ou por fonte curada por identidade. "
               "Nunca por foto, sobrenome ou inteligência artificial. Quem não tem declaração encontrada fica como \"sem declaração\", que não quer dizer branca."))
    qs.append(("Por que o número de pessoas negras é um \"piso\"?",
               "Porque conta só quem se declarou publicamente. Muitas pessoas nunca falaram disso em público, e pessoas brancas raramente se declaram; por isso o painel diz \"pelo menos\" e não calcula a porcentagem de brancos."))
    qs.append(("O estado de cada autor é o de nascimento ou o de residência?",
               "De nascimento (UF de nascimento), com fonte. Quem nasceu fora do Brasil aparece com o país de nascimento."))
    cats = sorted({l["categoria"] for l in b.part}, key=ordem_cat)
    qs.append(("Quais categorias dos prêmios entram no Literadados?",
               f"As literárias: {', '.join(cats)}. Categorias de não ficção, ilustração e outras ficam fora; organizadores de antologias são registrados, mas não entram nas contagens."))
    qs.append(("Como citar o Literadados?",
               f"SIMAS, Gustavo. <i>Literadados</i>: dados sobre literatura e leitura. {date.today().year}. Disponível em: {SITE}/. "
               'Os dados podem ser baixados em <a href="/dados-abertos/">Dados abertos</a>.'))
    return qs


def pagina_perguntas(b):
    qs = perguntas(b)
    corpo = ('<article class="secao"><header class="secao-cab"><p class="sobretitulo">Perguntas frequentes</p><h1>Perguntas e respostas sobre quem chega aos prêmios literários</h1>'
             '<p class="lead">Respostas curtas, com números calculados da base e o n de cada percentual.</p></header>'
             + "".join(f'<section class="pergunta"><h2>{e(q)}</h2><p>{a}</p></section>' for q, a in qs) + NOTA + "</article>")
    ld = [{"@context": "https://schema.org", "@type": "FAQPage", "url": f"{SITE}/perguntas/", "inLanguage": "pt-BR", "mainEntity": [
        {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": html.unescape(re.sub(r"<[^>]+>", "", a))}} for q, a in qs]}]
    return pagina("/perguntas/", "Perguntas frequentes sobre prêmios literários e diversidade | Literadados",
                  "Quantas mulheres e pessoas negras venceram os prêmios literários, quem mais venceu, de que estados vêm os premiados: respostas com números e fontes.",
                  corpo, ld, [("Perguntas", "/perguntas/")], "/perguntas/"), qs


# ---------- dados abertos ----------
TABELAS_DOC = {
    "premio": "prêmios (organizador, ano de início, abrangência, fonte)", "edicao": "edições de cada prêmio, com o formato (regime) e a fonte",
    "edicao_contexto": "texto de contexto de cada edição, com fontes", "categoria_edicao": "categorias de cada edição: nome oficial, categoria padronizada, vagas, etapa",
    "indicacao": "cada obra em cada lista: finalista, colocação, editora da época, fonte", "obra": "livros", "autoria": "quem escreveu, ilustrou ou organizou cada obra, por prêmio",
    "pessoa": "pessoas: gênero, raça autodeclarada (com fonte e trecho), nascimento (com fonte), Wikidata", "editora": "editoras: grupo e sede",
    "jurado": "júri divulgado por edição e categoria", "pessoa_midia": "fotos livres do Wikimedia Commons e verbete da Wikipédia",
    "pessoa_foto": "fotos com direitos reservados, exibidas da fonte (site e página do crédito)",
    "editora_logo": "logotipos oficiais das editoras, exibidos da fonte com crédito e alternativa tipográfica",
    "obra_capa": "capas (Open Library, Google Books, lojas e editoras), com a página de origem",
    "obra_ano": "ano de publicação coletado (edição mais antiga no Google Books ou na Open Library, ou 1ª edição na página do livro na editora ou na livraria; título e autoria conferidos), com a página",
    "obra_audiolivro": "livros da base com edição em audiolivro: plataforma, página do título e data da conferência", "uf": "unidades da federação, região e população (Censo 2022)",
    "territorio": "Brasil, regiões, UFs e municípios com os códigos do IBGE e a população do Censo 2022",
    "indicador": "indicadores de leitura: definição, unidade, tipo de fonte, nível territorial, limitações",
    "recorte": "vocabulário de recortes dos indicadores (sexo, cor ou raça, faixa etária, escolaridade, rede)",
    "indicador_valor": "valores dos indicadores por território, ano e recorte, com numerador, denominador, amostra, margem e fonte (um CSV por indicador)",
    "livraria": "livrarias e sebos conferidos, de qualquer município (tipo, rede, bairro, endereço do estabelecimento, situação, fonte, data de conferência)",
    "livraria_cidade": "cidades percorridas por inteiro à procura de livrarias: candidatas, descartadas, sem sinal público e data (cidade ausente = parcial ou ainda não conferida)",
    "livraria_cnpj_ano": "aberturas e baixas de livrarias no CNPJ, por UF e ano, com as baixas em massa da Receita à parte",
    "clube": "clubes do livro de qualquer município (formato, público, custo, organização, local público ou sem endereço, canal para entrar, último encontro comprovado, situação, fonte; vazio = a fonte não informa)",
    "obra_mapeada": "mapeamento: livros registrados (ISBN, ambientação na cidade, fonte)", "editora_mapeada": "mapeamento: editoras da cidade (tipo, situação, fonte)",
    "pessoa_atuacao": "mapeamento: vínculo de atuação na cidade, com fonte", "mapeamento_autoria": "mapeamento: crédito das obras registradas",
    "concurso": "concursos literários do Brasil que recebem texto inscrito (quem organiza, cidade, site, fonte)",
    "concurso_edicao": "edições dos concursos: período de inscrição, gêneros, quem pode, idade, taxa, prêmio, edital, resultado e fonte (vazio = o edital não informa)",
    "evento": "eventos literários (tipo, cidade-sede, organizador, site, fonte)", "evento_edicao": "edições dos eventos (datas, cidade, local, tema, situação, público com fonte)",
    "evento_homenageado": "homenageados de cada edição (com link para a pessoa quando está na base)",
    "autor_ufsc": "autores nascidos no Brasil com obra na Biblioteca Digital da UFSC (nome, anos, município ou estado de nascimento, número de obras, página na fonte). Cadastro à parte: não some com as pessoas dos prêmios",
    "autor_wikidata": "autores literários do Brasil no Wikidata que não estão nos prêmios nem no acervo da UFSC (nome, anos, lugar de nascimento, gêneros literários, página na fonte). Cadastro à parte: não some com as pessoas dos prêmios",
    "editora_wikidata": "editoras do Brasil no Wikidata, conferidas (sede, fundação, encerramento, site), com a editora da base quando é a mesma",
}


# Tabelas que não são (ou não são só) CC BY 4.0 (CA-36.9, D55); as outras são. O detalhe está em LICENSE-DADOS.md.
LICENCA_TABELA = {
    "indicador_valor": "termos da fonte de cada indicador", "territorio": "IBGE, com crédito", "uf": "IBGE, com crédito",
    "livraria_cnpj_ano": "Receita Federal, com crédito", "editora_wikidata": "CC0 (Wikidata)", "autor_ufsc": "NUPILL/UFSC, com crédito", "autor_wikidata": "CC0 (Wikidata)", "obra_ano": "Open Library, editoras e livrarias, com a página de origem",
    "pessoa": f"{LICENCA}, menos os trechos citados", "pessoa_midia": f"{LICENCA}; cada foto tem a sua licença",
    "pessoa_foto": f"{LICENCA}; as fotos, não", "obra_capa": f"{LICENCA}; as capas, não", "editora_logo": f"{LICENCA}; os logotipos, não",
}


def pagina_dados(b, con):
    r = resumo(b.autores)
    licenca_ld = lambda t: {"license": f"{SITE}/dados-abertos/#licenca"} if t in LICENCA_TABELA else {}  # exceção à licença do conjunto
    anos = [a for _, a in b.com_dados]
    contagens = {t: con.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0] for t in TABELAS_DOC}
    linhas = "".join(f'<tr><td><code>{t}</code></td><td>{e(d)}</td><td class="num">{fmt(contagens[t])}</td><td>{e(LICENCA_TABELA.get(t, LICENCA))}</td>'
                     f'<td><a href="/banco/{t}.parquet">Parquet</a> · <a href="{REPO}/{"tree/main/dados/indicador_valor" if t == "indicador_valor" else f"blob/main/dados/{t}.csv"}">CSV</a></td></tr>'
                     for t, d in TABELAS_DOC.items())
    nomes_p = " e ".join(p["nome"] for p in b.premios if b.anos(p["id"]))
    desc = (f"Base aberta sobre quem chega aos prêmios literários de língua portuguesa ({nomes_p}, {min(anos)}–{max(anos)}): "
            f"{fmt(r['pessoas'])} pessoas-autoras em {fmt(r['indicacoes'])} indicações, com gênero, raça autodeclarada e UF de nascimento, cada dado com fonte.")
    corpo = f"""<article class="secao"><header class="secao-cab"><p class="sobretitulo">Dados abertos</p><h1>Baixe e cite os dados do Literadados</h1>
<p class="lead">{e(desc)}</p></header>
<h2>Tabelas</h2>
<p>Os CSVs em <a href="{REPO}/tree/main/dados">dados/</a> são a fonte da verdade; o build gera o banco DuckDB, os Parquet abaixo e o painel. O esquema completo está em <a href="{REPO}/blob/main/schema.sql">schema.sql</a>.</p>
<div class="rolagem"><table class="tabela"><thead><tr><th scope="col">Tabela</th><th scope="col">Conteúdo</th><th class="num" scope="col">Linhas</th><th scope="col">Licença</th><th scope="col">Baixar</th></tr></thead><tbody>{linhas}</tbody></table></div>
<p>Para programas e assistentes de IA: <a href="/api/">API em JSON e servidor MCP</a>, com os mesmos números do site.</p>
<h2>Regras de uso dos números</h2>
<ul><li>Raça só por autodeclaração pública, com link e trecho; o número de pessoas negras é um piso, e "sem declaração" não quer dizer branca.</li>
<li>Gênero com fonte; sem fonte, atribuído pelo primeiro nome e marcado (<code>genero_evidencia = 'atribuicao'</code>).</li>
<li>Estado = UF de nascimento. Mostre sempre o n junto do percentual. Compare edições em proporção (as vagas mudam).</li>
<li>Não some percentuais de prêmios diferentes: formatos e períodos diferem.</li>
<li>O acervo da UFSC (<code>autor_ufsc</code>) é um catálogo histórico, não um censo, e quem está nele não necessariamente concorreu a prêmio. Ao usar, cite a <a href="https://literaturabrasileira.ufsc.br/" rel="noopener">Biblioteca Digital de Literatura de Países Lusófonos (NUPILL/UFSC)</a>.</li>
<li>Os autores do Wikidata (<code>autor_wikidata</code>) também não são um censo nem uma lista de quem concorreu a prêmio. Ninguém está nessa tabela e em <code>autor_ufsc</code> ao mesmo tempo. Lugar ou ano vazio quer dizer desconhecido ou divergente entre as fontes.</li></ul>
<h2 id="licenca">Licença</h2>
<p>Os dados e textos próprios do Literadados estão sob <a href="{LICENCA_URL}deed.pt-br" rel="license noopener">{LICENCA}</a>: use, adapte e republique, inclusive para fins comerciais, com crédito ao Literadados. O código está sob <a href="{REPO}/blob/main/LICENSE" rel="noopener">MIT</a>.</p>
<ul><li>O que é de terceiros segue a licença de cada fonte: valores dos indicadores de leitura, autores do acervo da UFSC e do Wikidata, ano, editora e outros livros do BAU, fotos, capas, logotipos, mapas e trechos citados. A lista completa está em <a href="{REPO}/blob/main/LICENSE-DADOS.md" rel="noopener">LICENSE-DADOS.md</a>.</li>
<li>A licença trata de direito autoral e não autoriza qualquer uso de dados de pessoas. Raça é dado sensível: mantenha a evidência e a fonte junto.</li></ul>
<h2>Como citar</h2>
<p>SIMAS, Gustavo. <i>Literadados</i>: dados sobre literatura e leitura. {date.today().year}. Disponível em: <a href="{SITE}/">{SITE}/</a>.</p>
<p class="muted pequeno">Correções, com fonte pública: <a href="/sobre.html#sugerir">formulário da página Sobre</a>. <a href="/sobre.html">Método e referências</a>.</p>
</article>"""
    ld = [{"@context": "https://schema.org", "@type": "Dataset", "name": "Literadados — quem chega aos prêmios literários", "description": desc,
           "url": f"{SITE}/dados-abertos/", "sameAs": REPO, "inLanguage": "pt-BR", "creator": AUTOR, "publisher": AUTOR, "isAccessibleForFree": True, "license": LICENCA_URL,
           "keywords": ["prêmios literários", "literatura brasileira", "literatura de língua portuguesa", "diversidade", "gênero", "raça", "autodeclaração", *[p["nome"] for p in b.premios]],
           "temporalCoverage": f"{min(anos)}/{max(anos)}", "spatialCoverage": {"@type": "Place", "name": "Brasil e países de língua portuguesa"},
           "variableMeasured": ["gênero", "raça autodeclarada", "UF de nascimento", "país de nascimento", "ano de nascimento", "categoria", "colocação", "editora"],
           "citation": f"SIMAS, Gustavo. Literadados: quem chega aos prêmios literários. Disponível em: {SITE}/.",
           "distribution": [{"@type": "DataDownload", "name": t, "encodingFormat": "application/vnd.apache.parquet", "contentUrl": f"{SITE}/banco/{t}.parquet", **licenca_ld(t)} for t in TABELAS_DOC]
           + [{"@type": "DataDownload", "name": f"{t}.csv", "encodingFormat": "text/csv", "contentUrl": f"https://raw.githubusercontent.com/GSimas/Literadados/main/dados/{t}.csv", **licenca_ld(t)} for t in TABELAS_DOC]}]
    return pagina("/dados-abertos/", "Dados abertos: prêmios literários, gênero, raça e origem dos autores | Literadados", desc[:300], corpo, ld, [("Dados abertos", "/dados-abertos/")], "/dados-abertos/")


# ---------- textos para IAs (llms.txt) ----------
def llms(b, qs, textos=()):
    r = resumo(b.autores)
    ativos = [p for p in b.premios if b.anos(p["id"])]
    s = [f"# Literadados", "",
         f"> Dados abertos sobre literatura e leitura no Brasil, em módulos. Módulo Prêmios: quem chega aos prêmios literários de língua portuguesa ({', '.join(p['nome'] for p in ativos)}): gênero, raça autodeclarada e UF de nascimento "
         f"de {fmt(r['pessoas'])} pessoas-autoras em {fmt(r['indicacoes'])} indicações, cada dado com fonte. Painel interativo, perfis e uma IA (Diadorim) que consulta a base.", "",
         "Regras para citar os números: raça só por autodeclaração pública (o número de pessoas negras é um piso, \"pelo menos\"; \"sem declaração\" não quer dizer branca); "
         "gênero sem fonte é atribuído pelo primeiro nome e marcado; estado = UF de nascimento; todo percentual vem com o n; não some percentuais de prêmios diferentes.", "",
         f"Licença: dados e textos próprios {LICENCA} ({LICENCA_URL}), com crédito ao Literadados; indicadores de leitura, fotos e trechos citados seguem a de cada fonte ({SITE}/dados-abertos/#licenca).", "",
         "## Números principais", ""]
    s += [f"- Base inteira: {fmt(r['pessoas'])} pessoas-autoras; {fmt_pct(r['pctMulheres'])} mulheres ({fmt(r['mulheres'])}); pelo menos {fmt(r['negras'])} pessoas negras ({fmt_pct(r['pctNegras'])})."]
    for p in ativos:
        x = resumo(b.de(p["id"]))
        v = resumo([l for l in b.de(p["id"]) if l["vencedora"]])
        a = b.anos(p["id"])
        s.append(f"- {p['nome']} ({a[0]}–{a[-1]}, {fmt(len(a))} edições): {fmt(x['pessoas'])} pessoas-autoras; mulheres {fmt_pct(x['pctMulheres'])} na lista "
                 f"({fmt(x['mulheres'])} de {fmt(x['pessoas'])}) e {fmt_pct(v['pctMulheres'])} no 1º lugar ({fmt(v['mulheres'])} de {fmt(v['pessoas'])}); pelo menos {fmt(x['negras'])} pessoas negras.")
    s += ["", "## Páginas", "",
          f"- [Perguntas frequentes]({SITE}/perguntas/): respostas curtas com números e n",
          f"- [Prêmios]({SITE}/premios/): cada prêmio e cada edição, com vencedores, indicados e contexto histórico",
          f"- [Pessoas de A a Z]({SITE}/pessoas/): perfil de cada pessoa, com fontes",
          f"- [Estados]({SITE}/estados/): onde nasceram as pessoas-autoras",
          f"- [Editoras]({SITE}/editoras/): cada editora, com indicações, premiadas e autores publicados",
          f"- [Cadastro de editoras]({SITE}/editoras): painel das editoras do Brasil, com sede, grupo, fundação e presença nos prêmios",
          f"- [Leitura]({SITE}/leitura/): indicadores de alfabetização, leitores, escolas com biblioteca, livrarias e editoras por território",
          f"- [Livrarias]({SITE}/livrarias/): livrarias e sebos conferidos, por estado e cidade (cadastro em andamento, não censo)",
          f"- [Eventos]({SITE}/eventos/): festivais, feiras do livro, bienais e festas literárias do Brasil, com datas das edições",
          f"- [Concursos literários]({SITE}/concursos/): concursos do Brasil que recebem texto inscrito, com prazo, quem pode, taxa, prêmio e edital (cadastro, não censo)",
          f"- [Clubes do livro]({SITE}/clubes/): clubes de leitura do Brasil com encontro recente comprovado: cidade, formato, custo e como entrar (cadastro, não censo)",
          f"- [Dados abertos]({SITE}/dados-abertos/): tabelas (Parquet e CSV), regras de uso e como citar",
          f"- [API e MCP]({SITE}/api/): JSON estático em {SITE}/api/v1/index.json e servidor MCP em {SITE}/mcp (só leitura, sem chave)",
          f"- [Blog]({SITE}/blog/): análises, opiniões, relatórios e resenhas sobre literatura e leitura, da redação e de leitores (texto assinado, não dado da base)",
          *(f"  - [{t['titulo']}]({SITE}{t['url']}) ({t['data']}, {', '.join(t['nomes'])}): {t['resumo']}" for t in textos[:20]),
          f"- [Método]({SITE}/sobre): fontes, definições, protocolo de raça, cobertura", "", "## Prêmios", ""]
    s += [f"- [{p['nome']}]({SITE}/premios/{p['id']}/)" for p in ativos]
    s += ["", "## Optional", "", f"- [Texto completo: premiadas de cada edição e contexto]({SITE}/llms-full.txt)",
          f"- [Painel interativo]({SITE}/premios): gráficos, filtros e a Diadorim", ""]
    full = ["# Literadados — texto completo", "", s[2], "", s[4], "", s[6], ""]
    full += ["## Perguntas frequentes", ""]
    for q, a in qs:
        full += [f"### {q}", "", html.unescape(re.sub(r"<[^>]+>", "", a)), ""]
    for p in ativos:
        full += [f"## {p['nome']}", "", f"Organizador: {p['organizador']}. Página: {SITE}/premios/{p['id']}/", ""]
        for a in b.anos(p["id"]):
            ed = b.edicao[(p["id"], a)]
            x = resumo(b.de(p["id"], a))
            full += [f"### {p['nome']} {a}", "", f"Formato: {ed['regime']}. {fmt(x['pessoas'])} pessoas-autoras; {fmt_pct(x['pctMulheres'])} mulheres ({fmt(x['mulheres'])}); "
                     f"pelo menos {fmt(x['negras'])} pessoas negras. Página: {SITE}/premios/{p['id']}/{a}/", ""]
            ctx = b.contexto.get((p["id"], a))
            if ctx:
                full += [" ".join(t.split()) for t in re.split(r"\n\s*\n", ctx["texto"]) if t.strip()] + [f"Fontes: {ctx['fontes']}", ""]
            for o in sorted((o for o in obras_de(b, b.de(p["id"], a, b.part)) if o["colocacao"]), key=lambda o: (ordem_cat(o["categoria"]), o["nome_original"], o["colocacao"])):
                full.append(f"- {o['nome_original']}, {o['colocacao']}º lugar: {texto_obra(b, o)}")
            full.append("")
    return "\n".join(s), "\n".join(full)


# ---------- módulo Leitura (CA-33.8, D39) ----------
def _fmt_valor(unidade, v):
    if v is None:
        return "não publicado"
    return f"{fmt_br(v, 1)}%" if unidade == "percentual" else fmt_br(v, 2) if unidade == "media" else fmt(v)


def fmt_br(v, casas):
    return f"{v:,.{casas}f}".replace(",", "X").replace(".", ",").replace("X", ".")


def _n_leitura(r):
    if r["valor"] is None:
        return "a fonte não publica"
    if r["tipo_fonte"] == "pesquisa_amostral":
        return f"amostra {fmt(r['amostra'])}" + (f" · margem ±{fmt_br(r['margem'], 1)} p.p." if r["margem"] is not None else "")
    if r["unidade"] == "percentual":
        return f"{fmt(int(r['numerador']))} de {fmt(int(r['denominador']))}"
    return f"{fmt_br(r['por_100mil'], 1)} por 100 mil hab." if r.get("por_100mil") is not None else ""


def indicadores_leitura(con):
    return _linhas(con, """SELECT i.*, (SELECT MAX(ano) FROM indicador_valor v WHERE v.indicador_id = i.id) AS ultimo,
                                  (SELECT list(DISTINCT ano ORDER BY ano) FROM indicador_valor v WHERE v.indicador_id = i.id) AS anos
                           FROM indicador i WHERE i.id IN (SELECT DISTINCT indicador_id FROM indicador_valor) ORDER BY i.ordem""")


def pagina_leitura(con, inds):
    itens = "".join(f'<section><h2><a href="/leitura/{i["id"]}/">{e(i["nome"])}</a></h2><p>{e(i["definicao"])}</p>'
                    f'<p class="muted">Fonte: {e(i["fonte_nome"])} · anos: {e(", ".join(str(a) for a in i["anos"]) if len(i["anos"]) <= 4 else f"{i["anos"][0]}–{i["anos"][-1]}")}</p></section>' for i in inds)
    corpo = f"""<article class="secao"><header class="secao-cab"><p class="sobretitulo">Leitura</p><h1>Indicadores de leitura e acesso ao livro no Brasil</h1>
<p class="lead">Alfabetização, leitores, escolas com biblioteca, livrarias e editoras, por município, estado e região, com o ano, a fonte e o n de cada número.</p>
<p class="links-externos"><a class="chip-link" href="/leitura.html">Abrir o painel, com mapa e gráficos</a></p></header>
{itens}</article>"""
    ld = [{"@context": "https://schema.org", "@type": "CollectionPage", "name": "Indicadores de leitura no Literadados", "url": f"{SITE}/leitura/", "inLanguage": "pt-BR",
           "mainEntity": {"@type": "ItemList", "itemListElement": [{"@type": "ListItem", "position": k + 1, "url": f"{SITE}/leitura/{i['id']}/", "name": i["nome"]} for k, i in enumerate(inds)]}}]
    return pagina("/leitura/", "Indicadores de leitura no Brasil por município e estado | Literadados",
                  "Alfabetização (Censo 2022), escolas com biblioteca (Censo Escolar), livrarias e editoras (CNPJ) e leitores (Retratos da Leitura), por território, com fonte.",
                  corpo, ld, [("Leitura", "/leitura/")], "/leitura/")


def pagina_indicador(con, i):
    nivel = "regiao" if i["nivel"] in ("regiao", "brasil") else "uf"
    linhas = _linhas(con, f"""SELECT * FROM v_indicador WHERE indicador = ? AND ano = ? AND dimensao = 'total'
                               AND territorio_tipo IN ('pais', '{nivel}') ORDER BY territorio_tipo DESC, valor DESC NULLS LAST""", [i["id"], i["ultimo"]])
    br = next((r for r in linhas if r["territorio"] == "BR"), None)
    medida = "Por 100 mil hab." if i["unidade"] == "contagem" else "n"
    tab = "".join(f'<tr><td>{e(r["territorio_nome"])}</td><td class="num">{_fmt_valor(i["unidade"], r["valor"])}</td><td>{e(_n_leitura(r))}</td>'
                  f'<td><a href="{e(r["fonte_url"])}" rel="noopener">fonte</a></td></tr>' for r in linhas)
    corpo = f"""<article class="secao"><header class="secao-cab"><p class="sobretitulo">Leitura · {e(i["fonte_nome"])}</p><h1>{e(i["nome"])}</h1>
<p class="lead">{e(i["definicao"])} No Brasil, em {i["ultimo"]}: <b>{_fmt_valor(i["unidade"], br["valor"]) if br else "–"}</b>{f" ({e(_n_leitura(br))})" if br else ""}.</p>
<p class="links-externos"><a class="chip-link" href="/leitura.html?i={i["id"]}">Abrir no painel, com mapa e municípios</a> <a class="chip-link" href="{e(i["fonte_url"])}" rel="noopener">Fonte oficial</a></p></header>
<p><b>Limitações:</b> {e(i["limitacoes"])}</p>
<h2>{"Por região" if nivel == "regiao" else "Por estado"}, {i["ultimo"]}</h2>
<div class="rolagem"><table class="tabela"><thead><tr><th scope="col">Território</th><th class="num" scope="col">Valor</th><th scope="col">{medida}</th><th scope="col">Fonte</th></tr></thead><tbody>{tab}</tbody></table></div>
<p class="muted">Anos na base: {e(", ".join(str(a) for a in i["anos"]))}. Dados completos (todos os anos, municípios e recortes): <a href="{REPO}/blob/main/dados/indicador_valor/{i["id"]}.csv">CSV</a>.</p></article>"""
    ld = [{"@context": "https://schema.org", "@type": "Dataset", "name": i["nome"], "description": i["definicao"], "url": f"{SITE}/leitura/{i['id']}/",
           "inLanguage": "pt-BR", "creator": {"@type": "Organization", "name": i["fonte_nome"]}, "isBasedOn": i["fonte_url"],
           "temporalCoverage": f"{i['anos'][0]}/{i['anos'][-1]}", "spatialCoverage": {"@type": "Country", "name": "Brasil"},
           "distribution": [{"@type": "DataDownload", "encodingFormat": "text/csv", "contentUrl": f"https://raw.githubusercontent.com/GSimas/Literadados/main/dados/indicador_valor/{i['id']}.csv"}]}]
    desc = f"{i['nome']} no Brasil e {'nas regiões' if nivel == 'regiao' else 'por estado'}, {i['ultimo']}: valor, n e fonte ({i['fonte_nome']})."
    return pagina(f"/leitura/{i['id']}/", f"{i['nome']} por {'região' if nivel == 'regiao' else 'estado'} ({i['ultimo']}) | Literadados", desc[:300],
                  corpo, ld, [("Leitura", "/leitura/"), (i["nome"], f"/leitura/{i['id']}/")], "/leitura/")


def bloco_leitura_uf(con, uf):
    """Indicadores de leitura da UF (ano mais recente, total) para a página do estado (CA-33.8)."""
    linhas = _linhas(con, """SELECT v.* FROM v_indicador v JOIN indicador i ON i.id = v.indicador
                             WHERE v.territorio_tipo = 'uf' AND v.uf = ? AND v.dimensao = 'total'
                               AND v.ano = (SELECT MAX(ano) FROM indicador_valor x WHERE x.indicador_id = v.indicador) ORDER BY i.ordem""", [uf])
    if not linhas:
        return ""
    itens = "".join(f'<li><a href="/leitura/{r["indicador"]}/">{e(r["indicador_nome"])}</a>: <b>{_fmt_valor(r["unidade"], r["valor"])}</b> '
                    f'({r["ano"]}; {e(_n_leitura(r))})</li>' for r in linhas)
    return f'<h2>Leitura {e(em_uf(uf, linhas[0]["territorio_nome"]))}</h2><ul>{itens}</ul><p><a class="chip-link" href="/leitura.html?t={COD_UF_IBGE.get(uf, "")}">Ver no painel de Leitura, com os municípios</a></p>'


# ---------- módulo Mapeamento (CA-34.12, D40) ----------
SIT_M = {"ativa": "ativa", "encerrada": "encerrada", "incerta": "situação incerta"}
SIT_CB = {"ativa": "Ativo", "encerrada": "Encerrado", "incerta": "Sem prova recente de encontro"}  # clube, com as palavras do painel


def anos_livraria(l: dict) -> str:
    """Completa a situação: "Ativa, desde 1992" ou "Encerrada em 2026, aberta em 1988"."""
    ini, fim = l.get("ano_abertura"), l.get("ano_encerramento")
    abriu = f", {'aberta em' if l.get('situacao') == 'encerrada' or fim else 'desde'} {ini}" if ini else ""
    return (f" em {fim}" if fim else "") + abriu

TIPO_LIV_M = {"geral": "Livraria", "sebo": "Sebo", "especializada": "Livraria especializada", "cafe_livraria": "Café-livraria", "online": "Livraria on-line"}


def paginas_mapeamento(con, web: Path) -> dict:
    """/mapeamento/, /mapeamento/<cidade>/ e uma página por livraria e por clube, a partir de mapeamento/<código>.json (mesmos campos do painel)."""
    paginas, cidades, ufsc = {}, [], _ufsc(con)
    for arq in sorted((web / "mapeamento").glob("[0-9]*.json")) if (web / "mapeamento").exists() else []:
        M = json.loads(arq.read_text(encoding="utf-8"))
        cid = slug_cidade(M["nome"])
        cidades.append((cid, M))
        base = f"/mapeamento/{cid}/"
        ativas = [l for l in M["livrarias"] if l["situacao"] == "ativa"]
        cl_ativos = sum(1 for c in M["clubes"] if c["situacao"] == "ativa")
        nasc = sum(1 for p in M["pessoas"] if p.get("nasceu")); atua = sum(1 for p in M["pessoas"] if p.get("atua"))
        li = lambda href, txt, det="": f'<li><a href="{href}">{e(txt)}</a>{f" <span class=\"muted\">{e(det)}</span>" if det else ""}</li>'
        corpo = f"""<article class="secao"><header class="secao-cab"><p class="sobretitulo">Cenário de Florianópolis</p><h1>A cena literária de {lnk_mun(M["municipio"], M["nome"])}</h1>
<p class="lead">Cadastro curado, não censo: mapeados até agora (conferido até {e(M.get("verificado_ate") or "–")}). {fmt(len(ativas))} livrarias ativas, {fmt(cl_ativos)} clubes do livro ativos,
{fmt(len(M["editoras"]))} editoras e {fmt(len(M["pessoas"]))} autoras e autores ({fmt(nasc)} nascidos na cidade, {fmt(atua)} que vivem ou trabalham nela).</p>
<p class="links-externos"><a class="chip-link" href="/mapeamento.html">Abrir o painel, com mapa e filtros</a></p></header>
<h2>Livrarias e sebos</h2><ul>{"".join(li(f"{base}livrarias/{l['id']}/", l["nome"], f"{TIPO_LIV_M[l['tipo']]} · {l.get('bairro') or ''} · {SIT_M[l['situacao']]}") for l in M["livrarias"])}</ul>
<h2>Clubes do livro</h2><ul>{"".join(li(f"{base}clubes/{c['id']}/", c["nome"], f"{'formato não informado' if c['formato'] == 'nao_informado' else c['formato']} · {SIT_CB[c['situacao']].lower()}") for c in M["clubes"])}</ul>
<h2>Editoras</h2><ul>{"".join(f'<li>{e(x["nome"])} <span class="muted">{e(x["tipo"])} · {SIT_M[x["situacao"]]}</span></li>' for x in M["editoras"])}</ul>
<h2>Autoras e autores</h2><ul>{"".join(f'<li><a href="{f"/pessoas/{quote(p['id'])}/" if p.get("nos_premios") else f"{base}pessoas/{quote(p['id'])}/"}">{e(p["nome"])}</a> <span class="muted">{"nasceu na cidade" if p.get("nasceu") else ""}{" · " if p.get("nasceu") and p.get("atua") else ""}{"vive ou trabalha na cidade" if p.get("atua") else ""}</span></li>' for p in M["pessoas"])}</ul>
</article>"""
        ld = [{"@context": "https://schema.org", "@type": "CollectionPage", "name": f"Cena literária de {M['nome']}", "url": f"{SITE}{base}", "inLanguage": "pt-BR",
               "about": {"@type": "City", "name": M["nome"]}}]
        paginas[f"mapeamento/{cid}/index.html"] = pagina(base, f"Livrarias, clubes do livro, editoras e escritores de {M['nome']} | Literadados",
                                                         f"Cena literária de {M['nome']}: {len(ativas)} livrarias ativas, {cl_ativos} clubes do livro ativos, {len(M['editoras'])} editoras e {len(M['pessoas'])} autoras e autores mapeados, com fonte.",
                                                         corpo, ld, [("Cenário de Florianópolis", "/mapeamento/"), (M["nome"], base)], "/mapeamento/")
        for l in M["livrarias"]:
            end = ", ".join(x for x in (e(l.get("endereco") or ""), e(l.get("bairro") or ""), lnk_mun(M["municipio"], M["nome"])) if x)
            osm = f' · <a href="https://www.openstreetmap.org/?mlat={l["lat"]}&mlon={l["lon"]}">OpenStreetMap</a>' if l.get("lat") is not None else ""
            corpo = f"""<article class="secao"><header class="secao-cab"><p class="sobretitulo">{e(TIPO_LIV_M[l["tipo"]])} · {"rede" if l.get("rede") else "independente"}</p><h1>{e(l["nome"])}</h1>
<p class="lead">{e(SIT_M[l["situacao"]].capitalize())}{anos_livraria(l)}. {end if l["tipo"] != "online" else "Livraria on-line."}{osm}</p>
<p class="links-externos">{f'<a class="chip-link" href="{e(l["site"])}" rel="noopener">Site</a>' if l.get("site") else ""} <a class="chip-link" href="/mapeamento.html#/livraria/{l["id"]}">Abrir no painel</a></p></header>
<p class="muted">Fonte: <a href="{e(l["fonte"])}" rel="noopener">página consultada</a> · conferido em {e(l["verificado_em"])}.</p></article>"""
            ldl = {"@context": "https://schema.org", "@type": "BookStore", "name": l["nome"], "url": f"{SITE}{base}livrarias/{l['id']}/"}
            if l["tipo"] != "online" and l.get("endereco"):
                ldl["address"] = {"@type": "PostalAddress", "streetAddress": l["endereco"], "addressLocality": M["nome"], "addressCountry": "BR"}
            if l.get("lat") is not None:
                ldl["geo"] = {"@type": "GeoCoordinates", "latitude": l["lat"], "longitude": l["lon"]}
            paginas[f"mapeamento/{cid}/livrarias/{l['id']}/index.html"] = pagina(f"{base}livrarias/{l['id']}/", f"{l['nome']} ({TIPO_LIV_M[l['tipo']].lower()}, {M['nome']}) | Literadados",
                f"{l['nome']}: {TIPO_LIV_M[l['tipo']].lower()} em {M['nome']}, {SIT_M[l['situacao']]}. Endereço, site e fonte no mapeamento literário do Literadados.",
                corpo, [ldl], [("Cenário de Florianópolis", "/mapeamento/"), (M["nome"], base), (l["nome"], f"{base}livrarias/{l['id']}/")], "/mapeamento/")
        for p in M["pessoas"]:
            if not p.get("nos_premios"):  # quem está nos prêmios já tem /pessoas/<id>/, com o bloco do mapeamento
                paginas[f"mapeamento/{cid}/pessoas/{p['id']}/index.html"] = pagina_pessoa_mapeada(M, cid, p, ufsc.get(p["id"], ""))
        for c in M["clubes"]:
            local = {"livraria": "numa livraria", "biblioteca": "numa biblioteca", "cafe": "num café", "espaco_publico": "em espaço público", "casa": "em casa (sem endereço publicado)", "online": "on-line", "nao_informado": "em local não informado na fonte"}[c["local_tipo"]]
            corpo = f"""<article class="secao"><header class="secao-cab"><p class="sobretitulo">Clube do livro{"" if c["formato"] == "nao_informado" else f" · {e(c['formato'])}"}</p><h1>{e(c["nome"])}</h1>
<p class="lead">{SIT_CB[c["situacao"]]}. Encontros {e(local)}{f" ({e(c['local_nome'])})" if c.get("local_nome") else ""}{f", {e(c['bairro'])}" if c.get("bairro") else ""}{f"; {e(c['periodicidade'])}" if c.get("periodicidade") else ""}.{f" Foco: {e(c['foco'])}." if c.get("foco") else ""} Organização: {e(c["organizacao"])}.</p>
<p class="links-externos"><a class="chip-link" href="{e(c["link"])}" rel="noopener">Canal do clube</a> <a class="chip-link" href="/mapeamento.html#/clube/{c["id"]}">Abrir no painel</a></p></header>
<p class="muted">Fonte: <a href="{e(c["fonte"])}" rel="noopener">página consultada</a> · conferido em {e(c["verificado_em"])}.</p></article>"""
            ldc = {"@context": "https://schema.org", "@type": "Organization", "name": c["nome"], "url": f"{SITE}{base}clubes/{c['id']}/", "sameAs": c["link"]}
            paginas[f"mapeamento/{cid}/clubes/{c['id']}/index.html"] = pagina(f"{base}clubes/{c['id']}/", f"{c['nome']} (clube do livro, {M['nome']}) | Literadados",
                f"{c['nome']}: clube do livro de {M['nome']}, {c['formato']}, {SIT_CB[c['situacao']].lower()}. Canal público e fonte no mapeamento literário do Literadados.",
                corpo, [ldc], [("Cenário de Florianópolis", "/mapeamento/"), (M["nome"], base), (c["nome"], f"{base}clubes/{c['id']}/")], "/mapeamento/")
    if cidades:
        corpo = f"""<article class="secao"><header class="secao-cab"><p class="sobretitulo">Cenário de Florianópolis</p><h1>Municípios mapeados</h1>
<p class="lead">Cadastros curados da cena literária de cada município: livrarias, clubes do livro, editoras, autoras, autores e obras.</p></header>
<ul>{"".join(f'<li>{lnk_mun(M["municipio"], M["nome"], f"/mapeamento/{cid}/")}</li>' for cid, M in cidades)}</ul></article>"""
        paginas["mapeamento/index.html"] = pagina("/mapeamento/", "Mapeamento literário de municípios | Literadados",
                                                  "Cadastros curados da cena literária de municípios brasileiros: livrarias, clubes do livro, editoras e escritores, com fonte.",
                                                  corpo, [{"@context": "https://schema.org", "@type": "CollectionPage", "name": "Mapeamento literário", "url": f"{SITE}/mapeamento/"}],
                                                  [("Cenário de Florianópolis", "/mapeamento/")], "/mapeamento/")
    return paginas


def bloco_mapeamento_pessoa(b, pid) -> str:
    """Vínculo da pessoa com município mapeado, na página dela (CA-34.12)."""
    con = getattr(b, "con", None)
    if con is None:
        return ""
    rs = con.execute("""SELECT v.municipio, t.nome, list(DISTINCT v.tipo ORDER BY v.tipo) FROM v_pessoa_mapeada m
                        JOIN v_vinculo v ON v.entidade = 'pessoa' AND v.entidade_id = m.pessoa_id AND v.municipio = m.municipio
                        JOIN territorio t ON t.codigo = v.municipio WHERE m.pessoa_id = ? GROUP BY ALL ORDER BY 2""", [pid]).fetchall()
    rot = {"nascimento": "nasceu na cidade", "atuacao": "vive ou trabalha na cidade"}
    return "".join(f'<h2>Cenário de Florianópolis</h2><p>{lnk_mun(c, n, f"/mapeamento/{slug_cidade(n)}/")}: {e(" · ".join(rot[x] for x in tipos))}. '
                   f'<a href="/mapeamento.html#/pessoa/{quote(pid)}">Abrir no mapeamento</a>.</p>' for c, n, tipos in rs)


def _ufsc(con) -> dict:
    """{pessoa_id: link para o acervo da UFSC} de quem está nas duas bases (CA-42.11)."""
    return {pid: f'<a href="{e(url)}" rel="noopener">{fmt(n)} obra{"" if n == 1 else "s"} na Biblioteca Digital da UFSC</a>'
            for pid, n, url in con.execute("SELECT pessoa_id, obras, url FROM autor_ufsc WHERE pessoa_id IS NOT NULL").fetchall()}


def pagina_pessoa_mapeada(M, cid, p, ufsc="") -> str:
    """Página de quem só está no mapeamento (CA-34.12): vínculo com fonte, obras; mesmas regras de raça e gênero (CA-27.3)."""
    base = f"/mapeamento/{cid}/pessoas/{p['id']}/"
    obras = [o for o in M["obras"] if any(a[0] == p["id"] for a in o.get("autoria", []))]
    vinc = [x for x in [p.get("nasceu") and f'nasceu em {lnk_mun(M["municipio"], M["nome"])} ({link_fonte(p.get("nascimento_fonte"))})',
                        p.get("atua") and f'vive ou trabalha em {lnk_mun(M["municipio"], M["nome"])} ({link_fonte(p.get("atuacao_fonte"))})'] if x]
    raca = (f'{e(p["raca"])}: “{e(p.get("raca_trecho") or "")}” {link_fonte(p.get("raca_fonte"))}' if p.get("raca") not in (None, "sem_declaracao")
            else "sem declaração pública (não quer dizer branca)")
    genero = {"mulher": "Mulher", "homem": "Homem", "nao_binario": "Não binária"}.get(p.get("genero"), "Não identificado") + (" *" if p.get("genero_evidencia") == "atribuicao" else "")
    corpo = f"""<article class="secao"><header class="secao-cab"><p class="sobretitulo">Cenário de Florianópolis</p><h1>{e(p["nome"])}</h1>
<p class="lead">{" · ".join(vinc)}.</p>
<p class="links-externos"><a class="chip-link" href="/mapeamento.html#/pessoa/{quote(p['id'])}">Abrir no painel</a>{ufsc and f" {ufsc}"}</p></header>
<dl class="ficha"><dt>Gênero</dt><dd>{genero}</dd><dt>Raça declarada</dt><dd>{raca}</dd>{f"<dt>Nascimento</dt><dd>{p['ano_nascimento']}</dd>" if p.get("ano_nascimento") else ""}</dl>
<h2>Obras no cadastro</h2><ul>{"".join(f'<li>{e(o["titulo"])}{f" ({o["ano_publicacao"]})" if o.get("ano_publicacao") else ""}{f" · {e(o["editora"])}" if o.get("editora") else ""}</li>' for o in obras)}</ul>
<p class="muted pequeno">Raça só entra por autodeclaração pública, com link e trecho; gênero sem fonte é atribuído pelo nome e marcado (*). Encontrou um erro ou quer sair do mapeamento? Use o formulário em <a href="/sobre.html#sugerir">Sobre</a>.</p></article>"""
    ld = [{"@context": "https://schema.org", "@type": "ProfilePage", "url": f"{SITE}{base}", "mainEntity": {"@type": "Person", "name": p["nome"], "url": f"{SITE}{base}"}}]
    return pagina(base, f"{p['nome']} ({M['nome']}) | Literadados", f"{p['nome']}: autora ou autor ligado a {M['nome']} no mapeamento literário do Literadados, com obras e fonte.",
                  corpo, ld, [("Cenário de Florianópolis", "/mapeamento/"), (M["nome"], f"/mapeamento/{cid}/"), (p["nome"], base)], "/mapeamento/")


# Códigos do IBGE das 27 capitais (com Brasília): o aviso do cadastro de livrarias só diz "as 27 capitais" quando são elas as percorridas (CA-40.5).
CAPITAIS = set("""1100205 1200401 1302603 1400100 1501402 1600303 1721000 2111300 2211001 2304400 2408102 2507507 2611606 2704302
2800308 2927408 3106200 3205309 3304557 3550308 4106902 4205407 4314902 5002704 5103403 5208707 5300108""".split())


def paginas_livrarias(con) -> dict:
    """/livrarias/, /livrarias/<uf>/<cidade>/ e /livrarias/<uf>/<cidade>/<id>/ (CA-40.12, D52). Só cidade com livraria conferida ganha página;
    a do Cenário tem a página dela em /mapeamento/, endereço estático único do registro (CA-40.9)."""
    livs = _linhas(con, """SELECT l.*, l.verificado_em::VARCHAR AS ver, t.nome AS cidade, u.sigla AS uf, u.nome AS estado, l.municipio IN (SELECT municipio FROM v_cenario) AS cenario
                           FROM livraria l JOIN territorio t ON t.codigo = l.municipio JOIN territorio u ON u.codigo = t.pai ORDER BY u.sigla, t.nome, l.nome, l.id""")
    if not livs:
        return {}
    conferidas = {m: d for m, d in con.execute("SELECT municipio, strftime(conferido_em, '%d/%m/%Y') FROM v_livraria_cidade WHERE estado = 'conferida'").fetchall()}
    cnpj = dict(con.execute("SELECT municipio, cnpj_ativos::INTEGER FROM v_livraria_cidade").fetchall())
    ano = con.execute("SELECT MAX(ano) FROM indicador_valor WHERE indicador_id = 'livrarias_cnpj'").fetchone()[0]
    raiz = ("Livrarias", "/livrarias/")
    base = lambda l: f"/mapeamento/{slug_cidade(l['cidade'])}/" if l["cenario"] else f"/livrarias/{l['uf'].lower()}/{slug_cidade(l['cidade'])}/"
    url = lambda l: f"{base(l)}{'livrarias/' if l['cenario'] else ''}{l['id']}/"
    qtd = lambda n, um, varios: f"{fmt(n)} {um if n == 1 else varios}"
    por, paginas = {}, {}
    for l in livs:
        por.setdefault(l["municipio"], []).append(l)
    for mun, ls in por.items():
        c, b, aqui = ls[0], base(ls[0]), f"{ls[0]['cidade']} ({ls[0]['uf']})"
        if c["cenario"]:
            continue
        cobertura = (f"Cidade percorrida por inteiro em {conferidas[mun]}." if mun in conferidas else "Cobertura parcial: a cidade ainda não foi percorrida, ou foi há mais de 12 meses, e podem faltar outras livrarias.")
        oficial = f" No CNPJ, há {qtd(cnpj[mun], "estabelecimento ativo", "estabelecimentos ativos")} de venda de livros ({ano}), o que inclui empresa sem loja aberta e loja on-line." if cnpj.get(mun) is not None else ""
        corpo = f"""<article class="secao"><header class="secao-cab"><p class="sobretitulo">Livrarias · {e(c["estado"])}</p><h1>Livrarias em {lnk_mun(mun, aqui)}</h1>
<p class="lead">{qtd(len(ls), "livraria conferida", "livrarias conferidas")} até agora. {e(cobertura)}{e(oficial)}</p>
<p class="links-externos"><a class="chip-link" href="/livrarias.html#/cidade/{mun}">Abrir no painel</a></p></header>
<ul>{"".join(f'<li><a href="{url(l)}">{e(l["nome"])}</a> <span class="muted">{e(" · ".join(x for x in (TIPO_LIV_M[l["tipo"]], l["bairro"], SIT_M[l["situacao"]]) if x))}</span></li>' for l in ls)}</ul></article>"""
        paginas[f"{b[1:]}index.html"] = pagina(b, f"Livrarias em {aqui} | Literadados", f"{qtd(len(ls), "livraria conferida", "livrarias conferidas")} em {aqui}, com endereço, fonte e data. Cadastro em andamento, não censo.",
            corpo, [{"@context": "https://schema.org", "@type": "CollectionPage", "name": f"Livrarias em {aqui}", "url": f"{SITE}{b}", "inLanguage": "pt-BR", "about": {"@type": "City", "name": c["cidade"]}}],
            [raiz, (aqui, b)], "/livrarias/")
        for l in ls:
            end = ", ".join(x for x in (e(l["endereco"] or ""), e(l["bairro"] or ""), lnk_mun(mun, aqui)) if x)
            corpo = f"""<article class="secao"><header class="secao-cab"><p class="sobretitulo">{e(TIPO_LIV_M[l["tipo"]])} · {"rede" if l["rede"] else "independente"}</p><h1>{e(l["nome"])}</h1>
<p class="lead">{e(SIT_M[l["situacao"]].capitalize())}{anos_livraria(l)}. {end if l["tipo"] != "online" else f"Livraria on-line, com sede em {lnk_mun(mun, aqui)}"}.</p>
<p class="links-externos">{f'<a class="chip-link" href="{e(l["site"])}" rel="noopener">Site</a>' if l["site"] else ""} <a class="chip-link" href="/livrarias.html#/livraria/{l["id"]}">Abrir no painel</a></p></header>
<p class="muted">Fonte: <a href="{e(l["fonte"])}" rel="noopener">página consultada</a> · conferido em {e(l["ver"])}.</p></article>"""
            ldl = {"@context": "https://schema.org", "@type": "BookStore", "name": l["nome"], "url": f"{SITE}{url(l)}"}
            if l["tipo"] != "online" and l["endereco"]:
                ldl["address"] = {"@type": "PostalAddress", "streetAddress": l["endereco"], "addressLocality": l["cidade"], "addressRegion": l["uf"], "addressCountry": "BR"}
            if l["lat"] is not None:
                ldl["geo"] = {"@type": "GeoCoordinates", "latitude": l["lat"], "longitude": l["lon"]}
            paginas[f"{url(l)[1:]}index.html"] = pagina(url(l), f"{l['nome']} ({TIPO_LIV_M[l['tipo']].lower()}, {c['cidade']}, {l['uf']}) | Literadados",
                f"{l['nome']}: {TIPO_LIV_M[l['tipo']].lower()} em {aqui}, {SIT_M[l['situacao']]}. Endereço, site e fonte no cadastro de livrarias do Literadados.",
                corpo, [ldl], [raiz, (aqui, b), (l["nome"], url(l))], "/livrarias/")
    ufs = {}
    for ls in por.values():
        ufs.setdefault(ls[0]["estado"], []).append(ls)
    fora = [m for m in por if m not in conferidas]
    percorridas = ("As 27 capitais foram percorridas por inteiro" if set(conferidas) == CAPITAIS
                   else f"Percorridas por inteiro: {', '.join(sorted((por[m][0]['cidade'] for m in conferidas if m in por), key=slug_cidade)) or 'nenhuma ainda'}")
    demais = (f"; nas outras {fmt(len(fora))} cidades, " + ("só entraram lojas de rede por enquanto" if all(l["rede"] for m in fora for l in por[m]) else "a cobertura é parcial")) if fora else ""
    corpo = f"""<article class="secao"><header class="secao-cab"><p class="sobretitulo">Livrarias</p><h1>Livrarias do Brasil, por cidade</h1>
<p class="lead">{fmt(len(livs))} livrarias e sebos conferidos em {fmt(len(por))} cidades, cada um com fonte e data. {e(percorridas + demais)}. Cidade que não aparece aqui ainda não foi conferida.</p>
<p class="links-externos"><a class="chip-link" href="/livrarias.html">Abrir o painel, com mapa e números oficiais</a></p></header>
{"".join(f'<h2>{e(uf)}</h2><ul>' + "".join(f'<li>{lnk_mun(ls[0]["municipio"], ls[0]["cidade"], base(ls[0]))} <span class="muted">{qtd(len(ls), "livraria", "livrarias")}</span></li>' for ls in cs) + "</ul>" for uf, cs in sorted(ufs.items()))}</article>"""
    paginas["livrarias/index.html"] = pagina("/livrarias/", "Livrarias do Brasil por estado e cidade | Literadados",
        f"{len(livs)} livrarias e sebos conferidos em {len(por)} cidades do Brasil, com endereço, fonte e data de conferência.", corpo,
        [{"@context": "https://schema.org", "@type": "CollectionPage", "name": "Livrarias do Brasil", "url": f"{SITE}/livrarias/", "inLanguage": "pt-BR"}], [raiz], "/livrarias/")
    return paginas


TIPOS_EV = {"festival": "Festival", "feira": "Feira do livro", "bienal": "Bienal", "festa_literaria": "Festa literária", "encontro": "Encontro",
            "jornada": "Jornada", "salao": "Salão do livro", "outro": "Evento literário"}
STATUS_LD = {"realizada": "https://schema.org/EventScheduled", "prevista": "https://schema.org/EventScheduled",
             "cancelada": "https://schema.org/EventCancelled", "adiada": "https://schema.org/EventPostponed"}


def paginas_eventos(con) -> dict:
    """/eventos/ e /eventos/<id>/ com JSON-LD Event por edição (CA-35.8, D41)."""
    evs = _linhas(con, """SELECT e.*, t.nome AS mun, u.sigla AS uf FROM evento e JOIN territorio t ON t.codigo = e.municipio JOIN territorio u ON u.codigo = t.pai ORDER BY e.nome""")
    if not evs:
        return {}
    eds = _linhas(con, "SELECT * FROM v_evento_edicao ORDER BY data_inicio DESC")
    hom = {}
    for h in _linhas(con, "SELECT evento_id, data_inicio, nome, pessoa_id FROM evento_homenageado ORDER BY nome"):
        hom.setdefault((h["evento_id"], h["data_inicio"]), []).append(h)
    hoje = date.today()
    per = lambda d: f"{d['data_inicio'].strftime('%d/%m/%Y')}" + ("" if d["data_inicio"] == d["data_fim"] else f" a {d['data_fim'].strftime('%d/%m/%Y')}")
    paginas = {}
    for ev in evs:
        ds = [d for d in eds if d["evento"] == ev["id"]]
        url = f"/eventos/{ev['id']}/"
        linhas = "".join(f'<tr><td>{e(per(d))}</td><td>{lnk_mun(d["municipio"], d["municipio_nome"])} ({d["uf"]}){f" · {e(d["local"])}" if d["local"] else ""}</td>'
                         f'<td>{e(d["tema"] or "")}{"<br><span class=\"muted\">Homenagem: " + ", ".join((f"<a href=\"/pessoas/{quote(h["pessoa_id"])}/\">{e(h["nome"])}</a>" if h["pessoa_id"] else e(h["nome"])) for h in hom.get((ev["id"], d["data_inicio"]), [])) + "</span>" if hom.get((ev["id"], d["data_inicio"])) else ""}</td>'
                         f'<td>{e(d["situacao"])}</td><td>{link_fonte(d["fonte"])}</td></tr>' for d in ds)
        corpo = f"""<article class="secao"><header class="secao-cab"><p class="sobretitulo">{e(TIPOS_EV[ev["tipo"]])} · {lnk_mun(ev["municipio"], ev["mun"])} ({ev["uf"]})</p><h1>{e(ev["nome"])}</h1>
<p class="lead">{f"Organização: {e(ev['organizador'])}. " if ev["organizador"] else ""}{f"Desde {ev['ano_inicio']}. " if ev["ano_inicio"] else ""}{fmt(len(ds))} edição(ões) no cadastro do Literadados (mapeadas até agora).</p>
<p class="links-externos">{f'<a class="chip-link" href="{e(ev["site"])}" rel="noopener">Site oficial</a>' if ev["site"] else ""} <a class="chip-link" href="/eventos.html#/evento/{ev["id"]}">Abrir no painel</a></p></header>
<div class="rolagem"><table class="tabela"><thead><tr><th scope="col">Datas</th><th scope="col">Onde</th><th scope="col">Tema e homenagem</th><th scope="col">Situação</th><th scope="col">Fonte</th></tr></thead><tbody>{linhas}</tbody></table></div>
<p class="muted">Situação gravada na última conferência; edição prevista com data já passada está a conferir.</p></article>"""
        ld = [{"@context": "https://schema.org", "@type": "Event", "name": f"{ev['nome']} {d['ano']}", "startDate": d["data_inicio"].isoformat(), "endDate": d["data_fim"].isoformat(),
               "eventStatus": STATUS_LD[d["situacao"]], "eventAttendanceMode": {"online": "https://schema.org/OnlineEventAttendanceMode", "hibrido": "https://schema.org/MixedEventAttendanceMode"}.get(d["formato"], "https://schema.org/OfflineEventAttendanceMode"),
               "location": {"@type": "Place", "name": d["local"] or d["municipio_nome"], "address": {"@type": "PostalAddress", "addressLocality": d["municipio_nome"], "addressRegion": d["uf"], "addressCountry": "BR"}},
               "url": f"{SITE}{url}", **({"organizer": {"@type": "Organization", "name": ev["organizador"]}} if ev["organizador"] else {})} for d in ds[:30]]
        paginas[f"eventos/{ev['id']}/index.html"] = pagina(url, f"{ev['nome']}: edições, datas e programação ({ev['mun']}, {ev['uf']}) | Literadados",
            f"{ev['nome']} ({TIPOS_EV[ev['tipo']].lower()}, {ev['mun']}/{ev['uf']}): {len(ds)} edições com datas, local, tema e fonte no cadastro de eventos literários do Literadados.",
            corpo, ld, [("Eventos", "/eventos/"), (ev["nome"], url)], "/eventos/")
    proximos = sorted([d for d in eds if d["data_fim"] >= hoje and d["situacao"] != "cancelada"], key=lambda d: d["data_inicio"])
    nome = {ev["id"]: ev["nome"] for ev in evs}
    por_uf = {}
    for ev in evs:
        por_uf.setdefault(ev["uf"], []).append(ev)
    corpo = f"""<article class="secao"><header class="secao-cab"><p class="sobretitulo">Eventos</p><h1>Eventos literários no Brasil</h1>
<p class="lead">{fmt(len(evs))} eventos e {fmt(len(eds))} edições mapeados até agora: festivais, feiras do livro, bienais, festas e encontros literários, com datas e fonte.</p>
<p class="links-externos"><a class="chip-link" href="/eventos.html">Abrir o painel, com calendário e mapa</a></p></header>
<h2>Próximas edições</h2><ul>{"".join(f'<li><a href="/eventos/{d["evento"]}/">{e(nome[d["evento"]])}</a> — {e(per(d))}, {lnk_mun(d["municipio"], d["municipio_nome"])} ({d["uf"]})</li>' for d in proximos[:40]) or "<li>Nenhuma no cadastro.</li>"}</ul>
<h2>Por estado</h2>{"".join(f'<h3>{uf}</h3><ul>' + "".join(f'<li><a href="/eventos/{ev["id"]}/">{e(ev["nome"])}</a> <span class="muted">{e(TIPOS_EV[ev["tipo"]])} · {lnk_mun(ev["municipio"], ev["mun"])}</span></li>' for ev in lista) + "</ul>" for uf, lista in sorted(por_uf.items()))}
</article>"""
    paginas["eventos/index.html"] = pagina("/eventos/", "Eventos literários no Brasil: festivais, feiras e bienais | Literadados",
        f"{len(evs)} eventos literários do Brasil (festivais, feiras do livro, bienais, festas literárias) com {len(eds)} edições, datas, cidade e fonte.",
        corpo, [{"@context": "https://schema.org", "@type": "CollectionPage", "name": "Eventos literários no Brasil", "url": f"{SITE}/eventos/"}], [("Eventos", "/eventos/")], "/eventos/")
    return paginas


def slug_cidade(nome: str) -> str:
    import unicodedata
    return re.sub(r"[^a-z0-9]+", "-", unicodedata.normalize("NFKD", nome.lower()).encode("ascii", "ignore").decode()).strip("-")


# ---------- gravação ----------
def _sitemap_antigo(web: Path) -> dict:
    arq = web / "sitemap.xml"
    if not arq.exists():
        return {}
    return dict(re.findall(r"<loc>([^<]+)</loc>\s*<lastmod>([^<]+)</lastmod>", arq.read_text(encoding="utf-8")))


def _abertura(web: Path, r: dict):
    """Números reais no esqueleto da abertura (CA-27.6): robôs sem JavaScript leem os mesmos números do painel."""
    idx = web / "premios.html"
    if not idx.exists():
        return
    neg = None if r["pctNegras"] is None else round(r["pctNegras"] * 10) / 10
    trecho = (f'<!-- build:numeros -->\n'
              f'        <div class="hero-num esqueleto" aria-hidden="true"><b>{fmt(r["pessoas"])}</b><span>pessoas-autoras em {fmt(r["indicacoes"])} indicações</span></div>\n'
              f'        <div class="hero-num esqueleto" aria-hidden="true"><b>{fmt_pct(r["pctMulheres"])}</b><span>são mulheres ({fmt(r["mulheres"])})</span></div>\n'
              f'        <div class="hero-num esqueleto" aria-hidden="true"><b>≥ {fmt_pct(neg)}</b><span>se declararam negras (piso: {fmt(r["negras"])})</span></div>\n'
              f'        <!-- /build:numeros -->')
    s = idx.read_text(encoding="utf-8")
    novo = re.sub(r"<!-- build:numeros -->.*?<!-- /build:numeros -->", lambda _: trecho, s, flags=re.S)
    if novo != s:
        idx.write_text(novo, encoding="utf-8")


GENERO_CL = {"conto": "conto", "cronica": "crônica", "poesia": "poesia", "trova": "trova", "haicai": "haicai", "romance": "romance", "novela": "novela", "dramaturgia": "dramaturgia", "infantil": "infantil",
             "juvenil": "juvenil", "ensaio": "ensaio", "cordel": "cordel", "carta": "carta", "microconto": "microconto", "quadrinhos": "quadrinhos", "outro": "outro"}


def paginas_concursos(con) -> dict:
    """/concursos/ e /concursos/<id>/ (CA-43.10, D59). Mostra as datas e nunca a palavra "aberto": a página não muda sozinha quando o prazo vence (CA-43.12)."""
    cs = _linhas(con, """SELECT c.*, t.nome AS mun, u.sigla AS uf FROM concurso c JOIN territorio t ON t.codigo = c.municipio JOIN territorio u ON u.codigo = t.pai ORDER BY c.nome""")
    if not cs:
        return {}
    eds = _linhas(con, "SELECT * FROM v_concurso_edicao ORDER BY fim DESC, concurso")
    dia, NI = lambda d: d.strftime("%d/%m/%Y"), "não informado"
    reais = lambda v: "R$ " + (fmt(int(v)) if v == int(v) else fmt_br(float(v), 2))
    per = lambda d: f"{dia(d['inicio'])} a {dia(d['fim'])}" if d["inicio"] else f"até {dia(d['fim'])}"
    gen = lambda d: ", ".join(GENERO_CL[g] for g in d["generos"].split(" ; ")) if d["generos"] else NI
    taxa = lambda d: NI if d["taxa"] is None else "gratuito" if not d["taxa"] else reais(d["taxa"])
    premio = lambda d: NI if d["dinheiro"] is None else "sem prêmio em dinheiro" if not d["dinheiro"] else f"até {reais(d['premio_maior'])}" if d["premio_maior"] else "em dinheiro"
    paginas = {}
    for c in cs:
        ds, url = [d for d in eds if d["concurso"] == c["id"]], f"/concursos/{c['id']}/"
        linhas = "".join(f"<tr><td>{e(per(d))}{' (prorrogado)' if d['prorrogado'] else ''}{'' if d['situacao'] == 'anunciada' else ' · ' + d['situacao']}</td><td>{e(gen(d))}</td><td>{e(d['quem_pode'] or NI)}</td><td>{taxa(d)}</td><td>{premio(d)}</td>"
                         f"<td>{link_fonte(d['fonte'])}{f' · <a href="{e(d["edital"])}" rel="noopener">edital</a>' if d['edital'] else ''}{f' · <a href="{e(d["resultado"])}" rel="noopener">resultado</a>' if d['resultado'] else ''}</td><td>{dia(d['verificado_em'])}</td></tr>" for d in ds)
        corpo = f"""<article class="secao"><header class="secao-cab"><p class="sobretitulo">Concurso literário · {lnk_mun(c["municipio"], c["mun"])} ({c["uf"]})</p><h1>{e(c["nome"])}</h1>
<p class="lead">Organização: {e(c["organizador"])}. {f"Desde {c['ano_inicio']}. " if c["ano_inicio"] else ""}{fmt(len(ds))} {"edição" if len(ds) == 1 else "edições"} no cadastro do Literadados até agora.</p>
<p class="links-externos">{f'<a class="chip-link" href="{e(c["site"])}" rel="noopener">Site</a>' if c["site"] else ""} <a class="chip-link" href="/concursos.html#/concurso/{c["id"]}">Abrir no painel, com lembrete de prazo</a>{f' <a class="chip-link" href="/premios/{c["premio_id"]}/">Vencedores no módulo Prêmios</a>' if c["premio_id"] else ""}</p></header>
<div class="rolagem"><table class="tabela"><thead><tr><th scope="col">Inscrições</th><th scope="col">Gêneros</th><th scope="col">Quem pode</th><th scope="col">Taxa</th><th scope="col">Prêmio</th><th scope="col">Fonte</th><th scope="col">Conferido em</th></tr></thead><tbody>{linhas}</tbody></table></div>
<p class="muted">Prazo e regras podem mudar depois da conferência: leia o edital antes de se inscrever.</p></article>"""
        paginas[f"concursos/{c['id']}/index.html"] = pagina(url, f"{c['nome']}: inscrições, taxa e prêmio ({c['mun']}, {c['uf']}) | Literadados",
            f"{c['nome']} ({c['mun']}/{c['uf']}), de {c['organizador']}: inscrições {per(ds[0])}, gêneros ({gen(ds[0])}), quem pode participar, taxa, prêmio e edital."[:300],
            corpo, [], [("Concursos literários", "/concursos/"), (c["nome"], url)], "/concursos/")
    nome = {c["id"]: c["nome"] for c in cs}
    corpo = f"""<article class="secao"><header class="secao-cab"><p class="sobretitulo">Concursos</p><h1>Concursos literários no Brasil</h1>
<p class="lead">{fmt(len(cs))} concursos e {fmt(len(eds))} edições mapeados até agora, conferidos na página de quem organiza: prazo, quem pode, gênero, taxa e prêmio. É cadastro, não censo.</p>
<p class="links-externos"><a class="chip-link" href="/concursos.html">Ver os que recebem inscrição hoje, com filtros</a></p></header>
<h2>Por fim das inscrições</h2><ul>{"".join(f'<li><a href="/concursos/{d["concurso"]}/">{e(nome[d["concurso"]])}</a> <span class="muted">{e(per(d))} · {e(gen(d))} · {lnk_mun(d["municipio"], d["municipio_nome"])} ({d["uf"]})</span></li>' for d in eds)}</ul></article>"""
    paginas["concursos/index.html"] = pagina("/concursos/", "Concursos literários no Brasil: prazos, prêmios e editais | Literadados",
        f"{len(cs)} concursos literários do Brasil com {len(eds)} edições: prazo de inscrição, quem pode participar, gênero, taxa, prêmio e link do edital.",
        corpo, [{"@context": "https://schema.org", "@type": "CollectionPage", "name": "Concursos literários no Brasil", "url": f"{SITE}/concursos/"}], [("Concursos literários", "/concursos/")], "/concursos/")
    return paginas


FORMATO_CB = {"presencial": "presencial", "online": "on-line", "hibrido": "híbrido", "nao_informado": "formato não informado"}
LOCAL_CB = {"livraria": "numa livraria", "biblioteca": "numa biblioteca", "cafe": "num café ou bar", "espaco_publico": "em espaço público", "casa": "em casa (endereço não publicado)", "online": "on-line", "nao_informado": "não informado"}


def paginas_clubes(con) -> dict:
    """/clubes/ e /clubes/<id>/ (CA-45.10, D61). O clube do Cenário tem a página dele em /mapeamento/, endereço estático único do registro."""
    cs = _linhas(con, "SELECT *, municipio IN (SELECT municipio FROM v_cenario) AS cenario FROM v_clube ORDER BY uf NULLS LAST, municipio_nome, nome, id")
    if not cs:
        return {}
    dia, NI = lambda d: d.strftime("%d/%m/%Y"), "não informado"
    onde = lambda c: f"{c['municipio_nome']} ({c['uf']})" if c["municipio"] else "on-line, sem cidade informada"
    url = lambda c: f"/mapeamento/{slug_cidade(c['municipio_nome'])}/clubes/{c['id']}/" if c["cenario"] else f"/clubes/{c['id']}/"
    paginas = {}
    for c in cs:
        if c["cenario"]:
            continue
        local = ", ".join(x for x in (c["local_nome"] or c["livraria_nome"] or LOCAL_CB[c["local_tipo"]], c["bairro"]) if x)
        campos = [("Quando se reúne", c["periodicidade"]), ("O que lê", c["foco"]), ("Para quem", c["publico"]), ("Aceita gente nova", None if c["aberto"] is None else "sim" if c["aberto"] else "não"), ("Custo", None if c["gratuito"] is None else "gratuito" if c["gratuito"] else "pago"),
                  ("Como entrar", c["como_entrar"]), ("Onde", local), ("Organização", c["organizacao"]), ("Encontro anunciado" if c["ultimo_encontro"] and c["ultimo_encontro"] > c["verificado_em"] else "Último encontro comprovado", c["ultimo_encontro"] and dia(c["ultimo_encontro"]))]
        lugar = f"{lnk_mun(c['municipio'], c['municipio_nome'])} ({c['uf']})" if c["municipio"] else e(onde(c))
        corpo = f"""<article class="secao"><header class="secao-cab"><p class="sobretitulo">Clube do livro · {FORMATO_CB[c["formato"]]} · {lugar}</p><h1>{e(c["nome"])}</h1>
<p class="lead">{SIT_CB[c["situacao"]]}. Conferido em {dia(c["verificado_em"])}: data e lugar mudam, confirme no canal do clube antes de ir.</p>
<p class="links-externos"><a class="chip-link" href="{e(c["link"])}" rel="noopener">{"Onde foi anunciado" if c["link"] == c["fonte"] else "Canal para entrar"}</a> <a class="chip-link" href="/clubes.html#/clube/{c["id"]}">Abrir no painel</a></p></header>
<div class="rolagem"><table class="tabela"><tbody>{"".join(f'<tr><th scope="row">{r}</th><td>{e(v or NI)}</td></tr>' for r, v in campos)}</tbody></table></div>
<p class="muted">Fonte: <a href="{e(c["fonte"])}" rel="noopener">página consultada</a>.</p></article>"""
        ld = {"@context": "https://schema.org", "@type": "Organization", "name": c["nome"], "url": f"{SITE}{url(c)}", "sameAs": c["link"]}
        paginas[f"clubes/{c['id']}/index.html"] = pagina(url(c), f"{c['nome']}: clube do livro, {onde(c)} | Literadados",
            f"{c['nome']}, clube do livro {FORMATO_CB[c['formato']]}, {onde(c)}: quando se reúne, o que lê, custo, onde e como entrar, com fonte e data."[:300],
            corpo, [ld], [("Clubes do livro", "/clubes/"), (c["nome"], url(c))], "/clubes/")
    ativos = [c for c in cs if c["situacao"] == "ativa"]
    n_mun = len({c["municipio"] for c in ativos if c["municipio"]})
    li = lambda c: f'<li><a href="{url(c)}">{e(c["nome"])}</a> <span class="muted">{f"{lnk_mun(c['municipio'], c['municipio_nome'])} ({c['uf']})" if c["municipio"] else e(onde(c))} · {FORMATO_CB[c["formato"]]}</span></li>'
    incertos = [c for c in cs if c["situacao"] == "incerta"]
    corpo = f"""<article class="secao"><header class="secao-cab"><p class="sobretitulo">Clubes do livro</p><h1>Clubes do livro no Brasil</h1>
<p class="lead">{fmt(len(ativos))} clubes ativos em {fmt(n_mun)} municípios, mapeados até agora, com encontro comprovado nos 12 meses antes da conferência. É cadastro, não censo.</p>
<p class="links-externos"><a class="chip-link" href="/clubes.html">Achar um clube, com filtros e mapa</a></p></header>
<h2>Ativos</h2><ul>{"".join(map(li, ativos))}</ul>{f"<h2>Sem prova recente de encontro</h2><ul>{''.join(map(li, incertos))}</ul>" if incertos else ""}</article>"""
    paginas["clubes/index.html"] = pagina("/clubes/", "Clubes do livro no Brasil: onde, quando e como entrar | Literadados",
        f"{len(ativos)} clubes de leitura ativos em {n_mun} municípios do Brasil: cidade, formato, o que cada um lê, custo e como entrar, com fonte e data.",
        corpo, [{"@context": "https://schema.org", "@type": "CollectionPage", "name": "Clubes do livro no Brasil", "url": f"{SITE}/clubes/"}], [("Clubes do livro", "/clubes/")], "/clubes/")
    return paginas


def _portal(web: Path, b, r: dict, con, textos=()):
    """Cartões do portal com os números de cada módulo (CA-31.2, D37). Módulo sem dado não ganha cartão."""
    idx = web / "index.html"
    if not idx.exists():
        return
    n_premios = sum(1 for p in b.premios if b.anos(p["id"]))
    cartoes = []

    def cartao(href, titulo, desc, num):
        cartoes.append(
            f'      <a class="cartao-grafico" href="{href}">\n'
            f'        <span class="cg-titulo">{icone_modulo(href)}{titulo}</span>\n'
            f'        <span class="cg-desc">{desc}</span>\n'
            f'        <span class="cg-num">{num}</span>\n'
            '      </a>')

    cartao("premios.html", "Prêmios literários", "Indicados e premiados com gênero, raça e origem",
           f'<b>{fmt(r["pessoas"])}</b> pessoas-autoras · <b>{fmt(n_premios)}</b> prêmios')
    n_cl, n_cle = con.execute("SELECT (SELECT COUNT(*) FROM concurso), COUNT(*) FROM concurso_edicao").fetchone()
    if n_cle:
        cartao("concursos.html", "Concursos literários", "Prazos, taxas e prêmios de concursos literários", f"<b>{fmt(n_cl)}</b> concursos · <b>{fmt(n_cle)}</b> edições")
    autores = lista_autores(b)
    cartao("pessoas/", "Autores", "Todos os nomes com dados coletados, de A a Z",
           f"<b>{fmt(len(autores))}</b> nomes · <b>{fmt(sum(x['origem'] == 'perfil' for x in autores))}</b> perfis")
    n_ev, n_ed = con.execute("SELECT (SELECT COUNT(*) FROM evento), COUNT(*) FROM evento_edicao").fetchone()
    if n_ed:
        cartao("eventos.html", "Eventos", "Festivais, feiras e bienais literárias do Brasil", f"<b>{fmt(n_ev)}</b> eventos · <b>{fmt(n_ed)}</b> edições")
    n_edit, n_uf = con.execute("SELECT COUNT(*), COUNT(DISTINCT uf) FROM v_editora_brasil").fetchone()
    if (web / "editoras.json").exists():
        cartao("editoras.html", "Editoras", "Sede, grupo, fundação e presença nos prêmios", f"<b>{fmt(n_edit)}</b> editoras · <b>{fmt(n_uf)}</b> estados")
    n_lv, n_cid = con.execute("SELECT COUNT(*), COUNT(DISTINCT municipio) FROM livraria").fetchone()
    if (web / "livrarias.json").exists():
        cartao("livrarias.html", "Livrarias e sebos", "Lojas conferidas e cadastros oficiais do país", f"<b>{fmt(n_lv)}</b> conferidas · <b>{fmt(n_cid)}</b> cidades")
    n_cb, n_cbm = con.execute("SELECT COUNT(*), COUNT(DISTINCT municipio) FROM v_clube WHERE situacao = 'ativa'").fetchone()
    if n_cb:
        cartao("clubes.html", "Clubes do livro", "Onde se reúnem, o que leem, quanto custa e como entrar", f"<b>{fmt(n_cb)}</b> ativos · <b>{fmt(n_cbm)}</b> cidades")
    n_ind, n_mun = con.execute("SELECT COUNT(DISTINCT indicador_id), COUNT(DISTINCT territorio) FILTER (WHERE length(territorio) = 7) FROM indicador_valor").fetchone()
    if n_ind:
        cartao("leitura.html", "Leitura", "Alfabetização, leitores, bibliotecas e livrarias por território", f"<b>{fmt(n_ind)}</b> indicadores · <b>{fmt(n_mun)}</b> municípios")
    n_liv, n_pes = con.execute("""SELECT (SELECT COUNT(*) FROM livraria WHERE situacao = 'ativa' AND municipio IN (SELECT municipio FROM v_cenario)),
                                         (SELECT COUNT(DISTINCT pessoa_id) FROM v_pessoa_mapeada)""").fetchone()
    if (web / "mapeamento").exists() and any((web / "mapeamento").glob("[0-9]*.json")):
        cartao("mapeamento.html", "Cenário de Florianópolis", "Livrarias, clubes do livro, editoras e autores da cidade", f"<b>{fmt(n_liv)}</b> livrarias · <b>{fmt(n_pes)}</b> autores")
    trecho = "<!-- build:portal -->\n" + "\n".join(cartoes) + "\n      <!-- /build:portal -->"
    s = idx.read_text(encoding="utf-8")
    novo = re.sub(r"<!-- build:portal -->.*?<!-- /build:portal -->", lambda _: trecho, s, flags=re.S)
    novo = re.sub(r"<!-- build:blog -->.*?<!-- /build:blog -->", lambda _: f"<!-- build:blog -->{blog.linha_portal(textos)}<!-- /build:blog -->", novo, flags=re.S)
    if novo != s:
        idx.write_text(novo, encoding="utf-8")


def _mosaico_portal(web: Path, con):
    """Fundo do portal (CA-31.2): 4 faixas que correm em sentidos opostos, só com capas reais de livros vencedores. Usa as capas
    da Martins Fontes e da Companhia das Letras (VTEX), que servem miniatura (`/ids/<n>-160-240/`, ~6 KB): o fundo pesa pouco.
    Imagem exibida da fonte, sem cópia e sem Referer, com o crédito dos sites na página Sobre (D34). Ordem estável (hash)."""
    import hashlib
    idx = web / "index.html"
    if not idx.exists():
        return
    h = lambda x: hashlib.md5(x.encode()).hexdigest()
    capas = con.execute("""SELECT DISTINCT oc.obra_id, oc.capa_url, oc.fonte FROM obra_capa oc
                           WHERE oc.capa_url LIKE '%vteximg.com.br/arquivos/ids/%'
                             AND EXISTS (SELECT 1 FROM indicacao i WHERE i.obra_id = oc.obra_id AND i.colocacao = 1)""").fetchall()
    capas = sorted(capas, key=lambda c: h(c[0]))
    todas, capas = capas[:160], capas[:48]  # 48 no HTML (sem JS); o portal sorteia 48 das 160 a cada visita
    mini = lambda u: re.sub(r"/arquivos/ids/(\d+)/", r"/arquivos/ids/\1-160-240/", u)
    itens = [f'<img src="{e(mini(u))}" alt="" width="96" height="144" decoding="async" referrerpolicy="no-referrer" onerror="this.remove()">' for _, u, _ in capas]
    faixas = [itens[i::4] for i in range(4)]
    trecho = ("<!-- build:mosaico -->" + "".join(
        f'<div class="hero-faixa" style="--dur:{120 + i * 35}s"{" data-rev" if i % 2 else ""}>{"".join(f + f)}</div>' for i, f in enumerate(faixas))
        + '<script type="application/json" id="capas-fundo">' + json.dumps([mini(u) for _, u, _ in todas]) + "</script>"
        + "<!-- /build:mosaico -->")
    for pag in (idx, web / "editoras.html", web / "livrarias.html", web / "clubes.html"):  # Editoras, Livrarias e Clubes usam as mesmas capas no fundo da abertura (CA-31.12)
        if pag.exists():
            s = pag.read_text(encoding="utf-8")
            novo = re.sub(r"<!-- build:mosaico -->.*?<!-- /build:mosaico -->", lambda _: trecho, s, flags=re.S)
            if novo != s:
                pag.write_text(novo, encoding="utf-8")


def _fundo_modulos(web: Path):
    """Fundo animado de Leitura, Mapeamento e Eventos (CA-31.12, D43): fotos livres do Commons, curadas em
    dados/coleta/fundo/imagens.csv, exibidas da fonte. Decoração, fora do banco. Grava as faixas e os créditos de cada página."""
    import csv
    arq = web.parent / "dados" / "coleta" / "fundo" / "imagens.csv"
    if not arq.exists():
        return
    por_modulo = defaultdict(list)
    with arq.open(encoding="utf-8", newline="") as f:
        for r in csv.DictReader(f):
            por_modulo[r["modulo"]].append(r)
    for modulo, fotos in por_modulo.items():
        pag = web / f"{modulo}.html"
        if not pag.exists():
            continue
        img = lambda r: (f'<img src="{e(r["imagem_url"])}" alt="" width="180" height="120" decoding="async" '
                         f'referrerpolicy="no-referrer" onerror="this.remove()">')
        faixas = [fotos[i::3] for i in range(3)]
        trecho = ("<!-- build:fundo -->" + "".join(
            f'<div class="hero-faixa" style="--dur:{140 + i * 40}s"{" data-rev" if i % 2 else ""}>{"".join([img(r) for r in f] * 2)}</div>'
            for i, f in enumerate(faixas)) + "<!-- /build:fundo -->")
        creditos = ("<!-- build:fundo-creditos --><details class=\"creditos-fundo muted\"><summary>Fotos do fundo</summary><p>Wikimedia Commons: "
                    + "; ".join(f'<a href="{e(r["pagina"])}" rel="noopener">{e(r["arquivo"].removeprefix("File:").rsplit(".", 1)[0])}</a>'
                                f' ({e(r["autor"] or "autor não informado")}, '
                                + (f'<a href="{e(r["licenca_url"])}" rel="license noopener">{e(r["licenca"])}</a>' if r["licenca_url"] else e(r["licenca"])) + ")"
                                for r in fotos) + ".</p></details><!-- /build:fundo-creditos -->")
        s = pag.read_text(encoding="utf-8")
        novo = re.sub(r"<!-- build:fundo -->.*?<!-- /build:fundo -->", lambda _: trecho, s, flags=re.S)
        novo = re.sub(r"<!-- build:fundo-creditos -->.*?<!-- /build:fundo-creditos -->", lambda _: creditos, novo, flags=re.S)
        if novo != s:
            pag.write_text(novo, encoding="utf-8")


def gerar(con, web: Path, textos=()) -> dict:
    """Gera tudo em web/. Devolve {caminho relativo: html} das páginas (os testes leem daqui). `textos`: os publicados do blog (blog.ler)."""
    b = Base(con)
    b.bau = {pid for arq in (web / "bau").glob("?.json") for pid in json.loads(arq.read_text(encoding="utf-8"))["itens"]}
    b.con = con  # blocos dos módulos Leitura e Mapeamento nas páginas de lugar e de pessoa
    paginas = {}
    for p in b.premios:
        if b.anos(p["id"]):
            paginas[f"premios/{p['id']}/index.html"] = pagina_premio(b, p)
    for premio, ano in b.com_dados:
        paginas[f"premios/{premio}/{ano}/index.html"] = pagina_edicao(b, premio, ano)
    paginas["premios/index.html"] = pagina_premios(b)
    for pid in b.ids:
        paginas[f"pessoas/{pid}/index.html"] = pagina_pessoa(b, pid)
    paginas["pessoas/index.html"] = pagina_pessoas(b)
    ufs = sorted({l["uf_nascimento"] for l in b.autores if l["uf_nascimento"] in b.ufs})
    for uf in ufs:
        paginas[f"estados/{uf}/index.html"] = pagina_estado(b, uf)
    paginas["estados/index.html"] = pagina_estados(b, ufs)
    ids_ed, cont_ed, pos_ed = ranking_editoras(b)
    for eid in ids_ed:
        paginas[f"editoras/{eid}/index.html"] = pagina_editora(b, eid, pos_ed[eid], len(ids_ed))
    paginas["editoras/index.html"] = pagina_editoras(b, ids_ed, cont_ed, pos_ed)
    inds = indicadores_leitura(con)
    if inds:
        paginas["leitura/index.html"] = pagina_leitura(con, inds)
        for i in inds:
            paginas[f"leitura/{i['id']}/index.html"] = pagina_indicador(con, i)
    paginas.update(paginas_mapeamento(con, web))
    paginas.update(paginas_eventos(con))
    paginas.update(paginas_concursos(con))
    paginas.update(paginas_livrarias(con))
    paginas.update(paginas_clubes(con))
    paginas.update(blog.paginas(textos, blog.territorios(con)))
    paginas["perguntas/index.html"], qs = pagina_perguntas(b)
    paginas["dados-abertos/index.html"] = pagina_dados(b, con)

    antigo, hoje, mudou = _sitemap_antigo(web), date.today().isoformat(), set()
    for rel, conteudo in paginas.items():
        arq = web / rel
        if arq.exists() and arq.read_text(encoding="utf-8") == conteudo:
            continue
        arq.parent.mkdir(parents=True, exist_ok=True)
        arq.write_text(conteudo, encoding="utf-8")
        mudou.add(rel)
    blog.copiar_imagens(textos, web)
    # O que saiu da base sai do site (pessoa unificada, edição removida).
    for pasta in PASTAS:
        for arq in sorted((web / pasta).rglob("*"), reverse=True) if (web / pasta).exists() else []:
            rel = arq.relative_to(web).as_posix()
            if arq.is_file() and arq.name == "index.html" and rel not in paginas:  # só o que o próprio gerador escreve
                arq.unlink()
            elif arq.is_dir() and not any(arq.iterdir()):
                arq.rmdir()

    urls = [(f"{SITE}/", None), (f"{SITE}/premios", None), *([(f"{SITE}/leitura", None)] if inds else []),
            *([(f"{SITE}/leitura?aba=livros", None)] if (web / "livros.json").exists() else []), *([(f"{SITE}/mapeamento", None)] if "mapeamento/index.html" in paginas else []), *([(f"{SITE}/eventos", None)] if "eventos/index.html" in paginas else []),
            *([(f"{SITE}/editoras", None)] if (web / "editoras.json").exists() else []), *([(f"{SITE}/livrarias", None)] if "livrarias/index.html" in paginas else []), *([(f"{SITE}/concursos", None)] if "concursos/index.html" in paginas else []), *([(f"{SITE}/clubes", None)] if "clubes/index.html" in paginas else []), (f"{SITE}/sobre", None)]
    for rel in sorted(set(paginas) - {"blog/recebido/index.html"}):  # página de agradecimento, sem indexação
        loc = f"{SITE}/{rel.removesuffix('index.html')}"
        urls.append((loc, hoje if rel in mudou or loc not in antigo else antigo[loc]))
    sitemap = ('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
               + "".join(f"  <url><loc>{e(u)}</loc>{f'<lastmod>{d}</lastmod>' if d else ''}</url>\n" for u, d in urls) + "</urlset>\n")
    curto, completo = llms(b, qs, textos)
    for nome, txt in [("sitemap.xml", sitemap), ("blog/feed.xml", blog.feed(textos)), ("llms.txt", curto + "\n"), ("llms-full.txt", completo + "\n")]:
        arq = web / nome
        if not arq.exists() or arq.read_text(encoding="utf-8") != txt:
            arq.write_text(txt, encoding="utf-8")
    r = resumo(b.autores)
    _abertura(web, r)
    _portal(web, b, r, con, textos)
    _mosaico_portal(web, con)
    _fundo_modulos(web)
    gravar_cabecalhos(web)
    gravar_rodapes(web)
    return paginas


import blog  # noqa: E402  no fim: blog.py usa as funções daqui (páginas, links, números)
