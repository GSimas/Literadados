"""API pública estática (RF-36, D46): web/api/v1/, gerada pelo build.py com a mesma Base e o mesmo resumo das páginas
estáticas (seo.py), então os números são os do site. A pasta é apagada e escrita de novo a cada build."""
import json
import shutil
from collections import defaultdict
from pathlib import Path

import seo

VERSAO = "1"
LICENCA_PESSOA = f"{seo.LICENCA}, menos a foto e o trecho citado"  # CA-36.9: material de terceiros não sai como nosso
LICENCA_LEITURA = "termos da fonte de cada indicador (fonte_nome)"
CITAR = f"SIMAS, Gustavo. Literadados: dados sobre literatura e leitura. Disponível em: {seo.SITE}/."
AVISO_NEGRAS = "Pessoas negras são piso: só entra raça autodeclarada publicamente (ou de fonte curada), e 'sem_declaracao' não quer dizer branca."
AVISO_GENERO = "Gênero sem fonte é atribuído pelo primeiro nome (genero_atribuido = true) e entra nas contagens."
AVISO_UF = "Estado = UF de nascimento."
AVISO_N = "Todo percentual vem com o n; com n < 5, trate como indicação, não como tendência."
AVISOS_NUMEROS = [AVISO_N, AVISO_NEGRAS, AVISO_GENERO, AVISO_UF]
ETAPAS = {"lista": lambda l: True, "finalistas": lambda l: l["lista_curta"] == 1, "premiadas": lambda l: bool(l["premiada"]),
          "vencedoras": lambda l: bool(l["vencedora"])}
inteiro = lambda x: int(x) if isinstance(x, float) and x.is_integer() else x  # 3102.0 → 3102 (contagens vêm como DOUBLE)
COLUNAS_LEITURA = ["territorio", "ano", "dimensao", "categoria", "valor", "numerador", "denominador", "amostra", "margem", "suprimido"]


def envelope(dados, link=None, fontes=(), avisos=(), licenca=seo.LICENCA):
    return {"versao": VERSAO, "licenca": licenca, "citar_como": CITAR, "link": link and seo.SITE + link,
            "dados": dados, "fontes": sorted({f for x in fontes if x for f in str(x).split(" ; ") if f.startswith("http")}), "avisos": list(avisos)}


def resumo(linhas) -> dict:
    """seo.resumo com percentuais em uma casa (os mesmos números das páginas estáticas, CA-36.2)."""
    return {k: (round(v, 1) if k.startswith("pct") and v is not None else v) for k, v in seo.resumo(linhas).items()}


def por_etapa(linhas) -> dict:
    return {e: resumo(ls) for e, f in ETAPAS.items() if (ls := [l for l in linhas if f(l)])}


def indicacoes(b, linhas) -> list[dict]:
    """Uma entrada por indicação (prêmio, ano, categoria, obra), com as pessoas e o papel de cada uma."""
    grupos = defaultdict(list)
    for l in linhas:
        grupos[(l["premio"], l["ano"], l["nome_original"], l["obra_id"])].append(l)
    return [{"premio": l["premio"], "ano": l["ano"], "categoria": l["categoria"], "nome_original": l["nome_original"], "obra_id": l["obra_id"],
             "titulo": l["titulo"], "editora": l["editora"], "resultado": b.resultado(l), "colocacao": l["colocacao"],
             "finalista": l["lista_curta"] == 1, "premiada": bool(l["premiada"]), "vencedora": bool(l["vencedora"]),
             "pessoas": [{"id": x["pessoa_id"], "nome": x["nome"], "papel": x["papel"]} for x in ls]}
            for ls in grupos.values() for l in [ls[0]]]


def pessoa(b, pid, linhas, juri, dist) -> dict:
    p = b.pessoas[pid]
    m, f = b.midia.get(pid), b.fotos.get(pid)
    # Foto livre (Commons) com autor e licença; com direitos reservados só a página de origem (D34, CA-36.3).
    foto = ({"imagem": m["imagem"], "autor": m["imagem_autor"], "licenca": m["imagem_licenca"], "licenca_url": m["imagem_licenca_url"]}
            if m and m["imagem"] else {"pagina": f["pagina"], "fonte": f["fonte"], "direitos": "reservados: a imagem não é distribuída"} if f else None)
    autodecl = p["raca_evidencia"] is not None
    return {"id": pid, "nome": p["nome"], "wikidata": p["wikidata"],
            "genero": p["genero"], "genero_atribuido": p["genero_evidencia"] == "atribuicao", "genero_fonte": p["genero_fonte"],
            "raca": p["raca"] if autodecl else "sem_declaracao", "raca_evidencia": p["raca_evidencia"],
            "raca_fonte": p["raca_fonte"] if autodecl else None, "raca_trecho": p["raca_trecho"] if autodecl else None, "raca_busca": p["raca_busca"],
            "ano_nascimento": p["ano_nascimento"], "municipio_nascimento": p["municipio_nascimento"], "uf_nascimento": p["uf_nascimento"],
            "pais_nascimento": p["pais_nascimento"], "nascimento_fonte": p["nascimento_fonte"], "foto": foto,
            "indicacoes": indicacoes(b, linhas),
            "juri": [{"premio": j["premio_id"], "ano": j["ano"], "categoria": j["categoria"]} for j in juri],
            "distincoes": [{"premio": d["premio_id"], "ano": d["ano"], "distincao": d["nome_original"], "fonte": d["fonte"]} for d in dist]}


def gerar(con, web: Path) -> int:
    """Escreve web/api/v1/ inteiro. Devolve quantos arquivos."""
    b = seo.Base(con)
    raiz = web / "api" / "v1"
    shutil.rmtree(raiz, ignore_errors=True)
    n = 0

    def gravar(rel, obj):
        nonlocal n
        arq = raiz / rel
        arq.parent.mkdir(parents=True, exist_ok=True)
        arq.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":"), default=str), encoding="utf-8")
        n += 1

    pagina = lambda rel: rel if (web / rel.lstrip("/") / "index.html").exists() else None
    ausentes = defaultdict(list)
    for r in seo._linhas(con, "SELECT * FROM edicao_ausente ORDER BY premio_id, ano"):
        ausentes[r["premio_id"]].append(r)

    # ---------- prêmios e edições ----------
    premios = [{"id": p["id"], "nome": p["nome"], "organizador": p["organizador"], "ano_inicio": p["ano_inicio"], "abrangencia": p["abrangencia"],
                "obras": p["obras"], "anos": b.anos(p["id"]), "distincao_apenas": not b.anos(p["id"]),
                "api": f"/api/v1/premios/{p['id']}.json"} for p in b.premios]
    gravar("premios.json", envelope(premios, "/premios/", [p["fonte"] for p in b.premios]))
    for p in b.premios:
        pid = p["id"]
        dist = [d for d in b.distincoes if d["premio_id"] == pid]
        gravar(f"premios/{pid}.json", envelope({
            **{k: p[k] for k in ("id", "nome", "organizador", "ano_inicio", "abrangencia", "obras")},
            "edicoes": [{"ano": a, "regime": b.edicao[(pid, a)]["regime"], "api": f"/api/v1/premios/{pid}/{a}.json"} for a in b.anos(pid)],
            "sem_lista": [{"ano": r["ano"], "situacao": r["situacao"], "motivo": r["motivo"], "fontes": r["fontes"].split(" ; ") if r["fontes"] else []}
                          for r in ausentes[pid]],
            "distincoes": [{"ano": d["ano"], "distincao": d["nome_original"], "pessoa_id": d["pessoa_id"],
                            "nome": b.pessoas[d["pessoa_id"]]["nome"], "fonte": d["fonte"]} for d in dist],
        }, pagina(f"/premios/{pid}/"), [p["fonte"], *(r["fontes"] for r in ausentes[pid]), *(d["fonte"] for d in dist)]))
        linhas_p = b.de(pid)
        gravar(f"estatisticas/{pid}.json", envelope({
            "unidade": "pessoas distintas entre as autoras e autores indicados (organizadores fora)",
            "total": por_etapa(linhas_p),
            "por_ano": [{"ano": a, **por_etapa(b.de(pid, a))} for a in b.anos(pid)],
        }, pagina(f"/premios/{pid}/"), [p["fonte"]], AVISOS_NUMEROS))

    for premio, ano in b.com_dados:
        ed = b.edicao[(premio, ano)]
        ctx = b.contexto.get((premio, ano))
        todas = b.de(premio, ano, b.part)
        cats = sorted((c for k, c in b.cats.items() if k[:2] == (premio, ano)), key=lambda c: seo.ordem_cat(c["categoria"]))
        jur = [j for j in b.jurados if (j["premio_id"], j["ano"]) == (premio, ano)]
        gravar(f"premios/{premio}/{ano}.json", envelope({
            "premio": premio, "premio_nome": b.nome_premio[premio], "ano": ano, "regime": ed["regime"], "obras": ed["obras"],
            "contexto": ctx and ctx["texto"],
            "resumo": por_etapa(b.de(premio, ano)),
            "categorias": [{"categoria": c["categoria"], "nome_original": c["nome_original"], "etapa_lista": c["etapa_lista"],
                            "vagas_lista": c["vagas_lista"], "vagas_finalistas": c["vagas_curta"], "vagas_premio": c["vagas_premio"], "fonte": c["fonte"],
                            "indicacoes": indicacoes(b, [l for l in todas if l["nome_original"] == c["nome_original"]]),
                            "juri": [{"id": j["pessoa_id"], "nome": j["nome"]} for j in jur if j["nome_original"] == c["nome_original"]]}
                           for c in cats],
        }, pagina(f"/premios/{premio}/{ano}/"), [ed["fonte"], *(c["fonte"] for c in cats), ctx and ctx["fontes"]], AVISOS_NUMEROS))

    # ---------- pessoas, obras, editoras ----------
    part_p, juri_p, dist_p, part_o = defaultdict(list), defaultdict(list), defaultdict(list), defaultdict(list)
    for l in b.part:
        part_p[l["pessoa_id"]].append(l)
        part_o[l["obra_id"]].append(l)
    for j in b.jurados + b.juri_dist:
        juri_p[j["pessoa_id"]].append(j)
    for d in b.distincoes:
        dist_p[d["pessoa_id"]].append(d)
    indice = []
    for pid in b.ids:
        x = pessoa(b, pid, part_p[pid], juri_p[pid], dist_p[pid])
        indice.append({"id": pid, "nome": x["nome"], "indicacoes": len(x["indicacoes"]), "juri": len(x["juri"]), "api": f"/api/v1/pessoas/{pid}.json"})
        gravar(f"pessoas/{pid}.json", envelope(x, pagina(f"/pessoas/{pid}/"),
                                              [x["genero_fonte"], x["raca_fonte"], x["nascimento_fonte"], x["wikidata"] and f"https://www.wikidata.org/wiki/{x['wikidata']}"],
                                              [AVISO_NEGRAS, AVISO_GENERO] if x["raca"] == "sem_declaracao" or x["genero_atribuido"] else [],
                                              LICENCA_PESSOA if x["foto"] or x["raca_trecho"] else seo.LICENCA))
    gravar("pessoas.json", envelope(indice, "/pessoas/"))
    for oid, ls in part_o.items():
        gravar(f"obras/{oid}.json", envelope({"id": oid, "titulo": ls[0]["titulo"], "ano_publicacao": ls[0]["ano_publicacao"], "indicacoes": indicacoes(b, ls)},
                                             f"/premios.html#/obra/{oid}"))
    for eid, ed in b.editoras.items():
        ls = [l for l in b.part if l["editora"] == ed["nome"]]  # editora da indicação (CA-26.6)
        if ls:
            gravar(f"editoras/{eid}.json", envelope({"id": eid, "nome": ed["nome"], "grupo": ed["grupo"], "municipio_sede": ed["municipio_sede"],
                                                     "uf_sede": ed["uf_sede"], "indicacoes": indicacoes(b, ls)}, pagina(f"/editoras/{eid}/")))

    # ---------- Leitura: um arquivo por indicador e território de 1º nível (D46) ----------
    terr = {t["codigo"]: t for t in seo._linhas(con, "SELECT * FROM territorio")}
    inds = seo._linhas(con, "SELECT * FROM indicador ORDER BY ordem, id")
    valores = defaultdict(lambda: defaultdict(list))
    for v in seo._linhas(con, "SELECT * FROM indicador_valor ORDER BY indicador_id, territorio, ano, dimensao, categoria"):
        t = terr[v["territorio"]]
        chave = t["sigla"] if t["tipo"] == "uf" else terr[t["pai"]]["sigla"] if t["tipo"] == "municipio" else "BR"
        if t["tipo"] == "uf":
            valores[v["indicador_id"]]["BR"].append(v)  # BR traz país, regiões e UFs
        valores[v["indicador_id"]][chave].append(v)
    catalogo = []
    for i in inds:
        arqs = sorted(valores[i["id"]])
        catalogo.append({**{k: i[k] for k in ("id", "nome", "tema", "definicao", "unidade", "nivel", "tipo_fonte", "fonte_nome", "fonte_url", "limitacoes")},
                         "anos": sorted({v["ano"] for vs in valores[i["id"]].values() for v in vs}),
                         "territorios": {k: f"/api/v1/leitura/{i['id']}/{k}.json" for k in arqs}})
        for k in arqs:
            vs = valores[i["id"]][k]
            fontes_v = sorted({v["fonte_url"] for v in vs if v["fonte_url"]})
            pos = {f: n for n, f in enumerate(fontes_v)}
            # Em colunas (municípios de MG passam de 30 mil linhas): nome do território à parte, fonte como índice em `fontes_valores`.
            gravar(f"leitura/{i['id']}/{k}.json", envelope({
                "indicador": i["id"], "nome": i["nome"], "unidade": i["unidade"],
                "territorios": {c: {"nome": terr[c]["nome"], "tipo": terr[c]["tipo"]} for c in sorted({v["territorio"] for v in vs})},
                "fontes_valores": fontes_v, "colunas": [*COLUNAS_LEITURA, "fonte"],
                "linhas": [[*(inteiro(v[c]) for c in COLUNAS_LEITURA), pos.get(v["fonte_url"])] for v in vs],
            }, f"/leitura/{i['id']}/", [i["fonte_url"], *fontes_v], [i["limitacoes"]] if i["limitacoes"] else [],
               f"termos da fonte: {i['fonte_nome']}"))
    gravar("leitura/indicadores.json", envelope(catalogo, "/leitura/", [i["fonte_url"] for i in inds], licenca=LICENCA_LEITURA))

    gravar("index.json", envelope({
        "descricao": "API do Literadados: prêmios literários (quem chega a eles: gênero, raça autodeclarada, origem) e indicadores de leitura. "
                     "Só leitura, sem chave. Os números são os do site.",
                     "documentacao": f"{seo.SITE}/api/", "openapi": f"{seo.SITE}/api/openapi.json", "mcp": f"{seo.SITE}/mcp",
        "endpoints": {"premios": "/api/v1/premios.json", "premio": "/api/v1/premios/{premio}.json", "edicao": "/api/v1/premios/{premio}/{ano}.json",
                      "estatisticas": "/api/v1/estatisticas/{premio}.json", "pessoas": "/api/v1/pessoas.json", "pessoa": "/api/v1/pessoas/{id}.json",
                      "obra": "/api/v1/obras/{id}.json", "editora": "/api/v1/editoras/{id}.json", "indicadores_leitura": "/api/v1/leitura/indicadores.json",
                      "serie_leitura": "/api/v1/leitura/{indicador}/{BR|UF}.json"},
        "downloads": {"parquet": f"{seo.SITE}/banco/", "csv": "https://github.com/GSimas/Literadados/tree/main/dados", "dados_abertos": f"{seo.SITE}/dados-abertos/"},
    }, "/api/", avisos=AVISOS_NUMEROS))
    (web / "api" / "openapi.json").write_text(json.dumps(openapi(), ensure_ascii=False, indent=1), encoding="utf-8")
    (web / "api" / "index.html").write_text(pagina_api(b), encoding="utf-8")
    return n


# Caminhos da API (CA-36.4): (caminho, parâmetros, resumo). O openapi.json e a página /api/ saem daqui.
CAMINHOS = [
    ("/api/v1/index.json", [], "Catálogo: endpoints, licença, downloads"),
    ("/api/v1/premios.json", [], "Prêmios da base, com anos e formato"),
    ("/api/v1/premios/{premio}.json", ["premio"], "Um prêmio: edições, anos sem lista (com o motivo) e distinções"),
    ("/api/v1/premios/{premio}/{ano}.json", ["premio", "ano"], "Uma edição: categorias, indicações, júri, contexto e resumo"),
    ("/api/v1/estatisticas/{premio}.json", ["premio"], "Série por ano e total: pessoas, mulheres, negras (piso), UF, por etapa"),
    ("/api/v1/pessoas.json", [], "Índice de pessoas: id, nome, nº de indicações e de júris"),
    ("/api/v1/pessoas/{id}.json", ["id"], "Perfil: gênero, raça (só autodeclaração, com fonte e trecho), nascimento, indicações, júris"),
    ("/api/v1/obras/{id}.json", ["id"], "Livro: título e indicações"),
    ("/api/v1/editoras/{id}.json", ["id"], "Editora: grupo, sede e indicações"),
    ("/api/v1/leitura/indicadores.json", [], "Indicadores de leitura: definição, fonte, anos, limitações"),
    ("/api/v1/leitura/{indicador}/{territorio}.json", ["indicador", "territorio"], "Série do indicador: BR (país, regiões, UFs) ou sigla da UF (UF e municípios), em colunas"),
]
PARAMS = {"premio": ("string", "id do prêmio (ver premios.json)"), "ano": ("integer", "ano da edição"), "id": ("string", "id (ver pessoas.json ou o MCP buscar)"),
          "indicador": ("string", "id do indicador (ver leitura/indicadores.json)"), "territorio": ("string", "BR ou sigla da UF")}


def openapi() -> dict:
    envelope_schema = {"type": "object", "required": ["versao", "licenca", "citar_como", "dados", "fontes", "avisos"], "properties": {
        "versao": {"type": "string"}, "licenca": {"type": "string"}, "citar_como": {"type": "string"}, "link": {"type": ["string", "null"]},
        "dados": {}, "fontes": {"type": "array", "items": {"type": "string"}}, "avisos": {"type": "array", "items": {"type": "string"}}}}
    return {"openapi": "3.1.0",
            "info": {"title": "API do Literadados", "version": VERSAO, "description": "Só leitura, sem chave. JSON estático: " + " ".join(AVISOS_NUMEROS),
                     "license": {"name": f"{seo.LICENCA} (exceções no campo licenca de cada resposta)", "url": seo.LICENCA_URL}},
            "servers": [{"url": seo.SITE}],
            "components": {"schemas": {"Envelope": envelope_schema}},
            "paths": {c: {"get": {"summary": s, "parameters": [{"name": p, "in": "path", "required": True, "schema": {"type": PARAMS[p][0]}, "description": PARAMS[p][1]} for p in ps],
                                  "responses": {"200": {"description": "OK", "content": {"application/json": {"schema": {"$ref": "#/components/schemas/Envelope"}}}},
                                                "404": {"description": "Não existe"}}}} for c, ps, s in CAMINHOS},
            "x-mcp": {"url": f"{seo.SITE}/mcp", "transporte": "Streamable HTTP, sem estado"}}


def pagina_api(b) -> str:
    e = seo.e
    linhas = "".join(f"<tr><td><code>{e(c)}</code></td><td>{e(s)}</td></tr>" for c, _, s in CAMINHOS)
    ferramentas = [("buscar", "acha pessoas, livros, editoras, edições, lugares, indicadores, eventos, concursos e clubes do livro pelo nome"),
                   ("perfil_pessoa", "perfil com gênero, raça autodeclarada (com fonte), nascimento, indicações e júris"),
                   ("edicao", "uma edição de prêmio; ano sem lista devolve o motivo"), ("obra", "um livro e suas indicações"),
                   ("estatisticas", "perfil de quem chega a um prêmio num recorte de anos, categoria e etapa (números do painel)"),
                   ("comparar_premios", "os mesmos números, uma linha por prêmio, nunca somados"),
                   ("indicadores_leitura", "catálogo dos indicadores de leitura"), ("serie_leitura", "série de um indicador no Brasil, numa UF ou num município")]
    corpo = f"""<article class="secao"><header class="secao-cab"><p class="sobretitulo">API e MCP</p><h1>Os dados do Literadados para programas e assistentes de IA</h1>
<p class="lead">Os mesmos números e as mesmas regras do site, só leitura e sem chave: uma API em JSON e um servidor MCP para assistentes de IA.</p></header>
<h2>Regras de uso</h2>
<ul>{"".join(f"<li>{e(a)}</li>" for a in AVISOS_NUMEROS)}<li>Não some percentuais de prêmios diferentes: formatos e períodos diferem.</li></ul>
<p>Licença: <a href="{seo.LICENCA_URL}deed.pt-br" rel="license noopener">{seo.LICENCA}</a> para os dados e textos próprios, com crédito ao Literadados. Indicadores de leitura, fotos e trechos citados seguem a de cada fonte: confira o campo <code>licenca</code> da resposta e as <a href="/dados-abertos/#licenca">exceções</a>. Toda resposta traz <code>citar_como</code>, <code>link</code> (a página do site) e <code>fontes</code>.</p>
<h2>API</h2>
<p>Arquivos JSON estáticos, atualizados a cada publicação do site. Descrição em <a href="/api/openapi.json">OpenAPI</a>; catálogo em <a href="/api/v1/index.json">/api/v1/index.json</a>.</p>
<div class="rolagem"><table class="tabela"><thead><tr><th scope="col">Endereço</th><th scope="col">Conteúdo</th></tr></thead><tbody>{linhas}</tbody></table></div>
<p>Exemplo:</p>
<pre><code>curl {seo.SITE}/api/v1/premios.json</code></pre>
<p>A base inteira, para análise, está em <a href="/dados-abertos/">Dados abertos</a> (Parquet e CSV).</p>
<h2>Servidor MCP</h2>
<p>Endereço <code>{seo.SITE}/mcp</code> (Streamable HTTP, sem estado e sem login). No Claude, em Configurações → Conectores → Adicionar conector personalizado, cole esse endereço. Em outros clientes:</p>
<pre><code>{{"mcpServers": {{"literadados": {{"type": "http", "url": "{seo.SITE}/mcp"}}}}}}</code></pre>
<p>Ferramentas, todas só de leitura:</p>
<ul>{"".join(f"<li><code>{n}</code>: {e(d)}</li>" for n, d in ferramentas)}</ul>
<p>Recursos: <code>literadados://metodo</code> (as regras acima, para o modelo ler antes de interpretar um número) e <code>literadados://premios</code>.</p>
<h2>Limites</h2>
<ul><li>MCP: 60 chamadas por minuto por IP; respostas com até 200 itens.</li><li>API: sem limite de taxa (arquivos estáticos). Para a base inteira, baixe os Parquet em vez de percorrer a API.</li></ul>
</article>"""
    desc = "API em JSON e servidor MCP do Literadados: prêmios literários, pessoas, editoras e indicadores de leitura, só leitura e sem chave."
    return seo.pagina("/api/", "API e MCP | Literadados", desc, corpo, [], [("API e MCP", "/api/")], "/api/")
