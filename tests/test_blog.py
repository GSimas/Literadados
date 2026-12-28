"""Blog (spec RF-49, design D65): leitura, validação, páginas, e o que o build publica."""
import csv
import re
from pathlib import Path
from xml.etree import ElementTree

import duckdb
import pytest

import blog
import seo

RAIZ = Path(__file__).resolve().parent.parent
CAB = {"titulo": "Um título & tal", "data": "2026-12-28", "autor": "Fulana", "tipo": "resenha", "lugares": "4205407", "resumo": "Resumo.", "rascunho": "nao"}


@pytest.fixture(scope="module")
def con():
    return duckdb.connect(str(RAIZ / "literadados.duckdb"), read_only=True)


def escrever(pasta, nome="um-texto", corpo="Olá.", **campos):
    pasta.mkdir(exist_ok=True)
    cab = {k: v for k, v in {**CAB, **campos}.items() if v is not None}
    (pasta / f"{nome}.md").write_text("---\n" + "\n".join(f"{k}: {v}" for k, v in cab.items()) + f"\n---\n{corpo}\n", encoding="utf-8")
    return pasta


@pytest.mark.parametrize("campos,erro", [({"titulo": None}, "falta no cabeçalho: titulo"), ({"tipo": "conto"}, "tipo 'conto' não existe"), ({"lugares": "4205407, 99"}, "lugar fora da base: 99"),
                                         ({"data": "28/12/2026"}, "data inválida"), ({"origem": "robo"}, "origem 'robo'"), ({"cor": "azul"}, "campo desconhecido"), ({"rascunho": "talvez"}, "rascunho"),
                                         ({"resposta_a": "nada"}, "resposta_a 'nada'"), ({"autor_link": "javascript:x"}, "autor_link"), ({"corpo": ""}, "vazio")])
def test_validacao_diz_o_arquivo_e_o_motivo(con, tmp_path, campos, erro):  # CA-49.1
    with pytest.raises(ValueError, match=f"blog/um-texto.md: .*{re.escape(erro)}"):
        blog.ler(con, escrever(tmp_path / "blog", **campos))
    with pytest.raises(ValueError):  # rascunho com erro também para o build
        blog.ler(con, escrever(tmp_path / "blog", **{**campos, **({} if "rascunho" in campos else {"rascunho": "sim"})}))


def test_endereco_do_arquivo(con, tmp_path):  # CA-49.1: "enviar" é página do site
    for nome in ("enviar", "Um_Texto", "ação"):
        with pytest.raises(ValueError, match="vira endereço"):
            blog.ler(con, escrever(tmp_path / nome, nome))


def test_rascunho_e_o_padrao_e_nao_sai(con, tmp_path):  # CA-49.2
    p = escrever(tmp_path / "blog", rascunho=None)
    assert blog.ler(con, p) == []
    [t] = blog.ler(con, p, rascunhos=True)
    pag = blog.paginas([t], blog.territorios(con))["blog/um-texto/index.html"]
    assert t["rascunho"] and 'content="noindex"' in pag and "index, follow" not in pag and "Ainda não foi publicado" in pag


def test_pasta_de_rascunhos_so_na_previa_e_fora_do_git(con, tmp_path):  # CA-49.2: o repositório é público
    p = escrever(tmp_path / "blog", "publicado")
    escrever(p / "rascunhos", "de-leitor", rascunho="nao", origem="leitor")  # mesmo com "nao", a pasta manda
    escrever(p / "rascunhos", "quebrado", tipo="conto")
    assert [t["slug"] for t in blog.ler(con, p)] == ["publicado"]
    with pytest.raises(ValueError, match="blog/rascunhos/quebrado.md"):
        blog.ler(con, p, rascunhos=True)
    (p / "rascunhos" / "quebrado.md").unlink()
    assert {t["slug"]: t["rascunho"] for t in blog.ler(con, p, rascunhos=True)} == {"publicado": False, "de-leitor": True}
    assert "blog/rascunhos/" in (RAIZ / ".gitignore").read_text(encoding="utf-8")


def test_nenhum_rascunho_em_web(con):  # CA-49.2: web/ na main vai ao ar
    saidas = {a: (RAIZ / "web" / a).read_text(encoding="utf-8") for a in ("blog/index.html", "blog/feed.xml", "sitemap.xml", "llms.txt", "busca.json", "index.html")}
    for t in blog.ler(con, RAIZ / "blog", rascunhos=True):
        no_site = [a for a, s in saidas.items() if t["slug"] in s or t["titulo"] in s] + [p for p in ["blog/" + t["slug"]] if (RAIZ / "web" / p).exists()]
        assert bool(no_site) != t["rascunho"], (t["slug"], no_site)


def test_markdown_escapa_e_so_aceita_link_seguro():  # CA-49.3
    h = blog.markdown('<script>alert(1)</script> <img src=x onerror=y> **negrito** e *itálico* 2 * 3 * 4\n\n[mal](javascript:alert) [bom](https://a.b/c?d=1&e="f) [aqui](/premios/) [fora](//x.y) https://z.w/k.', ugc=True)
    assert "<script" not in h and "<img" not in h and "<b>negrito</b>" in h and "<i>itálico</i>" in h and "2 * 3 * 4" in h
    assert re.findall(r'href="([^"]*)"', h) == ["https://a.b/c?d=1&amp;e=&quot;f", "/premios/", "https://z.w/k"]
    assert h.count('rel="nofollow ugc noopener"') == 2
    assert blog.markdown("[a](https://a.b)").count("ugc") == 0


def test_markdown_blocos():
    h = blog.markdown("# Um\n### Dois\n- a\n- b\n\n1. c\n\n> d\n> e\n\n---\n\n| X | N |\n|---|---:|\n| *y* | 2 |\n\n[*Tí*](https://a.b)")
    for x in ("<h2>Um</h2>", "<h3>Dois</h3>", "<ul><li>a</li><li>b</li></ul>", "<ol><li>c</li></ol>", "<blockquote><p>d<br>e</p></blockquote>", "<hr>", '<td><i>y</i></td><td class="num">2</td>', "><i>Tí</i></a>"):
        assert x in h, x


def test_barras_e_tabela_com_o_numero_escrito():  # CA-49.4
    h = blog.markdown("```barras\nT | Livro | Vezes\n* A | 1500 | por quê\nB | 750\nC | 7.5\n```")
    assert h.startswith("<table") and "1.500" in h and "7,5" in h and "por quê" in h
    assert re.findall(r"--v:([\d.]+)%", h) == ["100.0", "50.0", "0.5"] and h.count('aria-hidden="true"') == 3
    for ruim in ("T | a\nA | 1", "T | a | b", "T | a | b\nA | muitos"):
        with pytest.raises(ValueError, match="bloco barras"):
            blog.markdown(f"```barras\n{ruim}\n```")


def test_lista_ordem_e_filtro_por_lugar(con, tmp_path):  # CA-49.5
    p = escrever(tmp_path / "blog", "velho", data="2026-01-02", lugares="BR", tipo="opiniao")
    escrever(p, "novo")
    ts = blog.ler(con, p)
    pag = blog.paginas(ts, blog.territorios(con))["blog/index.html"]
    assert [t["slug"] for t in ts] == ["novo", "velho"]
    assert re.findall(r'data-tipo="(\w+)" data-lugares="([^"]*)"', pag) == [("resenha", "4 42 4205407"), ("opiniao", "BR")]  # município → UF → região; país só no nacional
    assert all(f'<option value="{c}">' in pag for c in ("BR", "4", "42", "4205407", "resenha", "opiniao")) and '<option value="analise">' not in pag
    assert "em revisão" in blog.paginas([], blog.territorios(con))["blog/index.html"]


def test_pagina_do_texto(con, tmp_path):  # CA-49.6
    p = escrever(tmp_path / "blog", "original")
    escrever(p, "resposta", origem="leitor", autor="Lia <b>", bio="leitora", resposta_a="original")
    pag = blog.paginas(blog.ler(con, p), blog.territorios(con))["blog/resposta/index.html"]
    visivel = re.sub(r"<script.*?</script>", "", pag, flags=re.S)
    assert pag.count("<h1>") == 1 and "Um título &amp; tal" in visivel and "Lia &lt;b&gt;" in visivel and "Lia <b>" not in visivel
    for x in ("Texto de leitor", "A opinião é de quem assina", 'href="/blog/original/"', "/blog/enviar/?resposta=resposta", "sobre.html#sugerir", "CC BY 4.0", "Para citar", 'class="mun"', '"@type":"BlogPosting"'):
        assert x in pag, x


def test_formulario_combina_com_o_worker():  # CA-49.9, CA-49.10
    js = (RAIZ / "worker" / "index.js").read_text(encoding="utf-8")
    campos = dict(re.findall(r'"?([\w-]+)"?: (\d+)', re.search(r"const CAMPOS_TEXTO = \{(.*?)\};", js).group(1)))
    form = re.search(r"<form.*?</form>", blog.pagina_enviar(), re.S).group(0)
    assert 'method="POST" action="/contribuir"' in form and set(re.findall(r'name="([\w-]+)"', form)) == set(campos)
    for nome, m in re.findall(r'name="([\w-]+)"[^>]*maxlength="(\d+)"', form):
        assert campos[nome] == m, nome
    assert re.findall(r'"(\w+)"', re.search(r"const TIPOS_TEXTO = \[(.*?)\]", js).group(1)) == list(blog.TIPOS)
    assert "não é publicado" in form and "publicada" in form


def test_publicado_sai_em_tudo(con, tmp_path):  # CA-49.7, CA-49.8
    ts = blog.ler(con, escrever(tmp_path / "blog"))
    raiz = ElementTree.fromstring(blog.feed(ts))
    assert [i.findtext("link") for i in raiz.iter("item")] == [f"{seo.SITE}/blog/um-texto/"] and raiz.find("channel/item/title").text == CAB["titulo"]
    assert 'href="/blog/um-texto/"' in blog.linha_portal(ts) and blog.linha_portal([]) == ""
    import build
    web = tmp_path / "web"
    web.mkdir()
    build.exportar_busca(con, web, build.exportar(con), ts)
    assert '"/blog/um-texto/"' in (web / "busca.json").read_text(encoding="utf-8")


def test_paginas_fixas_no_site():  # CA-49.8: sitemap sem a página de agradecimento
    mapa = (RAIZ / "web" / "sitemap.xml").read_text(encoding="utf-8")
    assert "/blog/</loc>" in mapa and "/blog/enviar/</loc>" in mapa and "/blog/recebido/" not in mapa
    assert "/blog/)" in (RAIZ / "web" / "llms.txt").read_text(encoding="utf-8")


def test_previa_nao_toca_em_web():  # CA-49.2
    import server
    pasta = Path(server.gerar_rascunhos())
    todos = [a.stem for a in (RAIZ / "blog").rglob("*.md")]
    assert pasta != RAIZ / "web" and all((pasta / "blog" / s / "index.html").exists() for s in todos)


def test_numeros_do_artigo_de_emprestimos():
    """O gráfico do artigo é o da planilha com as listas copiadas das fontes."""
    arq = next((RAIZ / "blog").rglob("o-que-se-premia-e-o-que-se-leva-para-casa.md"), None)
    if not arq:
        pytest.skip("artigo ainda fora do repositório")
    linhas = [(r["titulo"], r["emprestimos"]) for r in csv.DictReader((RAIZ / "dados/coleta/blog/emprestimos_bibliotecas.csv").open(encoding="utf-8")) if r["periodo"].startswith("2026")]
    bloco = re.search(r"```barras\n.*?\n(.*?)```", arq.read_text(encoding="utf-8"), re.S).group(1)
    assert [tuple(c.strip(" *") for c in l.split("|")[:2]) for l in bloco.strip().split("\n")] == linhas
