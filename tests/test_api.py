"""API estática (spec CA-36.1 a 36.4, design D46). Confere o web/api/ como o build o deixou."""
import json
import re
from pathlib import Path

import duckdb

import api
import seo

RAIZ = Path(__file__).resolve().parent.parent
WEB = RAIZ / "web"
V1 = WEB / "api" / "v1"
CHAVES = {"versao", "licenca", "citar_como", "link", "dados", "fontes", "avisos"}


def _j(rel):
    return json.loads((V1 / rel).read_text(encoding="utf-8"))


def test_toda_resposta_com_envelope_e_numeros_do_site():
    """CA-36.1/36.2: todo arquivo tem o envelope; estatísticas e resumo de edição são os de seo.resumo."""
    arqs = list(V1.rglob("*.json"))
    assert len(arqs) > 1000
    for arq in arqs[::25] + [V1 / "index.json"]:
        x = json.loads(arq.read_text(encoding="utf-8"))
        assert set(x) == CHAVES, arq
        assert all(f.startswith("http") for f in x["fontes"]), arq
    con = duckdb.connect(str(RAIZ / "literadados.duckdb"), read_only=True)
    b = seo.Base(con)
    total = _j("estatisticas/jabuti.json")["dados"]["total"]["lista"]
    esperado = seo.resumo(b.de("jabuti"))
    assert (total["pessoas"], total["mulheres"], total["negras"]) == (esperado["pessoas"], esperado["mulheres"], esperado["negras"])
    ed = _j("premios/jabuti/2020.json")["dados"]
    assert ed["resumo"]["lista"]["pessoas"] == seo.resumo(b.de("jabuti", 2020))["pessoas"]
    assert {p["id"] for p in _j("premios.json")["dados"]} == {p["id"] for p in b.premios}
    assert {p["id"] for p in _j("pessoas.json")["dados"]} == set(b.ids)


def test_raca_so_com_evidencia_e_sem_imagem_protegida():
    """CA-36.3: raça diferente de sem_declaracao só com evidência, fonte e trecho; nenhuma URL de foto com direitos reservados
    nem de capa aparece na API (só a página de origem)."""
    con = duckdb.connect(str(RAIZ / "literadados.duckdb"), read_only=True)
    protegidas = {r[0] for r in con.execute("SELECT foto_url FROM pessoa_foto UNION SELECT capa_url FROM obra_capa").fetchall() if r[0]}
    for arq in (V1 / "pessoas").glob("*.json"):
        p = json.loads(arq.read_text(encoding="utf-8"))["dados"]
        if p["raca"] != "sem_declaracao":
            assert p["raca_evidencia"] and p["raca_fonte"] and p["raca_trecho"], arq.name
    texto = "".join(a.read_text(encoding="utf-8") for d in ("pessoas", "obras") for a in (V1 / d).glob("*.json"))
    vazadas = [u for u in protegidas if u in texto]
    assert not vazadas, vazadas[:3]


def test_licenca_em_toda_resposta_e_tabela():
    """CA-36.9: próprio = CC BY 4.0; Leitura sempre com os termos da fonte; foto e trecho citado ficam de fora; toda tabela com licença na página."""
    for arq in V1.rglob("*.json"):
        with arq.open(encoding="utf-8") as f:
            lic = re.search(r'"licenca": ?"([^"]*)"', f.read(400)).group(1)  # o envelope vem antes dos dados
        if arq.parent == V1 / "leitura" or arq.parent.parent == V1 / "leitura":
            assert lic.startswith("termos da fonte") and "CC BY" not in lic, arq
        else:
            assert lic.startswith("CC BY 4.0"), arq
    for arq in (V1 / "pessoas").glob("*.json"):
        x = json.loads(arq.read_text(encoding="utf-8"))
        assert ("menos a foto" in x["licenca"]) == bool(x["dados"]["foto"] or x["dados"]["raca_trecho"]), arq
    pagina = (WEB / "dados-abertos" / "index.html").read_text(encoding="utf-8")
    assert set(seo.LICENCA_TABELA) <= set(seo.TABELAS_DOC)
    for t in seo.TABELAS_DOC:
        assert re.search(rf"<code>{t}</code></td><td>.*?</td><td class=\"num\">[^<]*</td><td>{re.escape(seo.e(seo.LICENCA_TABELA.get(t, seo.LICENCA)))}</td>", pagina), t
    assert "NUPILL/UFSC, com crédito" in pagina and "https://literaturabrasileira.ufsc.br/" in pagina  # CA-42.12
    sobre = (WEB / "sobre.html").read_text(encoding="utf-8")
    assert 'id="acervo-ufsc"' in sobre and "literaturabrasileira.ufsc.br" in sobre
    assert 'id="bau"' in sobre and "`web/bau/`" in (seo.Path(seo.__file__).parent / "LICENSE-DADOS.md").read_text(encoding="utf-8")  # CA-48.6
    assert 'id="autores-wikidata"' in sobre and seo.LICENCA_TABELA["autor_wikidata"] == "CC0 (Wikidata)" and "<code>autor_wikidata</code>" in pagina  # CA-46.12
    assert 'id="licenca"' in pagina and "dado sensível" in pagina and "a definir" not in (WEB / "api" / "index.html").read_text(encoding="utf-8")
    assert (RAIZ / "LICENSE").read_text(encoding="utf-8").startswith("MIT License")
    dados = (RAIZ / "LICENSE-DADOS.md").read_text(encoding="utf-8")
    assert seo.LICENCA_URL in dados and "ODbL" in dados and all(f"`{t}`" in dados for t in seo.LICENCA_TABELA)


def test_openapi_pagina_e_llms():
    """CA-36.4: openapi.json cobre os caminhos, a página /api/ explica API e MCP, llms.txt aponta os dois."""
    doc = json.loads((WEB / "api" / "openapi.json").read_text(encoding="utf-8"))
    assert set(doc["paths"]) == {c for c, _, _ in api.CAMINHOS}
    for c in doc["paths"]:
        if "{" not in c:
            assert (WEB / c.lstrip("/")).exists(), c
    exemplo = {"{premio}": "jabuti", "{ano}": "2020", "{id}": "conceicao-evaristo", "{indicador}": "alfabetizacao", "{territorio}": "SP"}
    for c in doc["paths"]:
        real = re.sub(r"\{\w+\}", lambda m: exemplo[m.group(0)], c)
        if "obras" not in c and "editoras" not in c:
            assert (WEB / real.lstrip("/")).exists(), real
    pagina = (WEB / "api" / "index.html").read_text(encoding="utf-8")
    assert "/mcp" in pagina and "openapi.json" in pagina
    llms = (WEB / "llms.txt").read_text(encoding="utf-8")
    assert "/api/v1/index.json" in llms and "/mcp" in llms


def test_wrangler_publica_web_e_so_mcp_e_formulario_no_script():
    """CA-RNF-07.1: static assets em web/, 404 do site, script só em /mcp, /formulario, /contribuir, /feedback e no áudio do blog (CA-49.21), limite de taxa ligado."""
    cfg = json.loads(re.sub(r"^\s*//.*$", "", (RAIZ / "wrangler.jsonc").read_text(encoding="utf-8"), flags=re.M))
    assert cfg["main"] == "worker/index.js"
    assert cfg["assets"]["directory"] == "web" and cfg["assets"]["not_found_handling"] == "404-page"
    assert cfg["assets"]["run_worker_first"] == ["/mcp", "/formulario", "/contribuir", "/feedback", "/blog/*/audio.mp3"]
    assert cfg["ratelimits"][0]["name"] == "LIMITE" and cfg["ratelimits"][0]["simple"] == {"limit": 60, "period": 60}
    assert cfg["ratelimits"][1]["name"] == "LIMITE_FORM"
    form = (WEB / "sobre.html").read_text(encoding="utf-8")  # CA-34.11: envia ao Worker, que guarda no D1; só assunto e mensagem são de preencher
    assert 'name="mapeamento" method="POST" action="/formulario">' in form and "netlify" not in form
    assert {n for n, resto in re.findall(r'<(?:input|textarea) name="([^"]+)"([^>]*)>', form) if "required" in resto} == {"registro", "descricao"}
    assert cfg["d1_databases"][0]["binding"] == "PEDIDOS" and cfg["r2_buckets"] == [{"binding": "TEXTOS"}] and cfg["send_email"][0]["name"] == "AVISO"
    assert (WEB / "404.html").exists()
