"""Segurança e latência do navegador (spec RNF-10, design D45/D47). Conferem o web/ e o web/_headers como o build os deixou."""
import json
import re
from pathlib import Path

import pytest

from PIL import Image

import seo

RAIZ = Path(__file__).resolve().parent.parent
WEB = RAIZ / "web"


def _csp() -> str:
    return dict(seo.ler_headers(WEB / "_headers"))["/*"]["Content-Security-Policy"]


def test_headers_dentro_do_limite_do_cloudflare(tmp_path):
    """CA-RNF-10.7: o _headers gravado tem toda linha com até 2.000 caracteres, e o build recusa passar disso."""
    assert all(len(l) <= seo.LIMITE_HEADERS for l in (WEB / "_headers").read_text(encoding="utf-8").splitlines())
    (tmp_path / "a.html").write_text("".join(f'<img onerror="x{i}()">' for i in range(40)), encoding="utf-8")
    with pytest.raises(ValueError, match="2000"):
        seo.gravar_headers(tmp_path)


def test_scripts_de_terceiros_com_sri():
    """CA-RNF-10.1: todo <script src> externo e toda biblioteca carregada sob demanda têm versão fixa e integrity."""
    for p in WEB.glob("*.html"):
        for tag in re.findall(r'<script[^>]*\bsrc="https?://[^"]*"[^>]*>', p.read_text(encoding="utf-8")):
            assert re.search(r'@\d+\.\d+\.\d+/', tag), (p.name, tag)
            assert 'integrity="sha384-' in tag and 'crossorigin="anonymous"' in tag, (p.name, tag)
    bib = re.search(r"const BIBLIOTECAS = (\[.*?\]\]);", (WEB / "ui.js").read_text(encoding="utf-8"), re.S).group(1)
    pares = json.loads(bib)
    assert pares and all(re.search(r"@\d+\.\d+\.\d+/", u) and h.startswith("sha384-") for u, h in pares)


def test_csp_cobre_todo_script_inline():
    """CA-RNF-10.2: o CSP do web/_headers tem o hash de todo script e handler inline de web/, e nada de 'unsafe-inline' em scripts."""
    csp = _csp()
    script_src = next(d for d in csp.split("; ") if d.startswith("script-src "))
    scripts, handlers = seo.hashes_inline(WEB)
    assert scripts and handlers
    faltam = [h for h in scripts + handlers if h not in script_src]
    assert not faltam, f"rode python build.py: {len(faltam)} hashes fora do CSP"
    assert "'unsafe-inline'" not in script_src and "'unsafe-eval'" not in script_src
    assert re.findall(r"https?://\S+", script_src) == [seo.COMENTARIOS, "https://cdn.jsdelivr.net", "https://static.cloudflareinsights.com/beacon.min.js/"]
    for d in ("object-src 'none'", "frame-ancestors 'none'", "connect-src 'self' https://cdn.jsdelivr.net https://extensions.duckdb.org https://openrouter.ai"):
        assert d in csp


def test_preload_igual_ao_grafo_de_modulos():
    """CA-RNF-10.4/10.6: cada página de módulo pré-carrega exatamente o grafo estático do seu módulo de entrada e os dados da abertura;
    banco.js (DuckDB) fica de fora, porque só entra na primeira pergunta à Diadorim."""
    paginas = 0
    for arq in seo.PAGINAS_CABECALHO:
        s = (WEB / arq).read_text(encoding="utf-8")
        m = re.search(r'<script type="module" src="([\w.-]+\.js)"></script>', s)
        if not m:
            continue
        paginas += 1
        assert re.findall(r'<link rel="modulepreload" href="([^"]+)">', s) == seo.grafo_modulos(WEB, m.group(1)), arq
        for x in re.findall(r'<link rel="preload" href="([^"]+)" as="fetch" crossorigin>', s):
            assert (WEB / x).exists(), (arq, x)
    assert paginas >= 5
    premios = (WEB / "premios.html").read_text(encoding="utf-8")
    assert 'href="banco.js"' not in premios
    for parte in ["dados.json", *json.loads((WEB / "dados.json").read_text(encoding="utf-8"))["partes"]]:
        assert f'<link rel="preload" href="{parte}" as="fetch" crossorigin>' in premios


def test_mosaico_numa_imagem_so():
    """CA-RNF-10.5: dados.json traz a ordem do mosaico, e mosaico.webp tem um quadrado de 128 px por pessoa, em 10 colunas."""
    ids = json.loads((WEB / "dados.json").read_text(encoding="utf-8"))["mosaico"]
    assert 0 < len(ids) <= 60 and len(set(ids)) == len(ids)
    assert all((WEB / "fotos" / f"{i}-160.webp").exists() for i in ids)
    with Image.open(WEB / "mosaico.webp") as im:
        assert im.size == (1280, 128 * -(-len(ids) // 10))
