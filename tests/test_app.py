"""Testes de aceitação do backend (spec RF-01, RF-12). Rodar: .venv/bin/python -m pytest -q"""
import csv
import json
import re
import shutil
import subprocess
import threading
import urllib.error
import urllib.request
from datetime import date
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path

import duckdb
import pytest

import build
import server

RAIZ = Path(__file__).parent.parent


def _csv(p: Path, linhas: list[dict]):
    with p.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(dict.fromkeys(k for l in linhas for k in l)))  # colunas de todas as linhas
        w.writeheader()
        w.writerows(linhas)


@pytest.fixture
def mini(tmp_path):
    """Base mínima válida: 1 edição, 1 categoria com 2 vagas, 1 premiada."""
    d = tmp_path / "dados"
    d.mkdir()
    _csv(d / "premio.csv", [{"id": "jabuti", "nome": "Prêmio Jabuti", "organizador": "CBL", "ano_inicio": "1959", "abrangencia": "nacional", "ordem": "1", "fonte": "http://x"}])
    _csv(d / "edicao.csv", [{"premio_id": "jabuti", "ano": "2016", "regime": "2010–2017 pódio", "fonte": "http://x"},
                            {"premio_id": "jabuti", "ano": "2017", "regime": "2010–2017 pódio", "fonte": "http://x"}])
    _csv(d / "editora.csv", [{"id": "ed", "nome": "Ed", "grupo": "", "municipio_sede": "São Paulo", "uf_sede": "SP"}])
    _csv(d / "pessoa.csv", [
        {"id": "a", "nome": "A", "genero": "mulher", "raca": "preta", "raca_evidencia": "autodeclaracao", "raca_fonte": "http://x", "raca_trecho": "sou preta", "ano_nascimento": "1960", "uf_nascimento": "SP"},
        {"id": "b", "nome": "B", "genero": "homem", "raca": "sem_declaracao", "raca_evidencia": "", "raca_fonte": "", "raca_trecho": "", "ano_nascimento": "", "uf_nascimento": "SC"},
    ])
    _csv(d / "obra.csv", [{"id": "o1", "titulo": "O1", "editora_id": "ed", "ano_publicacao": "2015"},
                          {"id": "o2", "titulo": "O2", "editora_id": "ed", "ano_publicacao": "2015"}])
    _csv(d / "autoria.csv", [{"premio_id": "jabuti", "obra_id": "o1", "pessoa_id": "a", "papel": "autor"}, {"premio_id": "jabuti", "obra_id": "o2", "pessoa_id": "b", "papel": "autor"}])
    _csv(d / "categoria_edicao.csv", [
        {"premio_id": "jabuti", "ano": "2016", "nome_original": "Contos e Crônicas", "categoria": "Contos", "vagas_lista": "2", "vagas_curta": "", "vagas_premio": "1", "etapa_lista": "finalistas", "fonte": "http://x"},
        {"premio_id": "jabuti", "ano": "2017", "nome_original": "Contos e Crônicas", "categoria": "Contos", "vagas_lista": "10", "vagas_curta": "", "vagas_premio": "3", "etapa_lista": "finalistas", "fonte": "http://x"},
    ])
    _csv(d / "indicacao.csv", [
        {"premio_id": "jabuti", "ano": "2016", "nome_original": "Contos e Crônicas", "obra_id": "o1", "lista_curta": "", "colocacao": "1", "editora_id": "ed", "fonte": "http://x"},
        {"premio_id": "jabuti", "ano": "2016", "nome_original": "Contos e Crônicas", "obra_id": "o2", "lista_curta": "", "colocacao": "", "editora_id": "ed", "fonte": "http://x"},
    ])
    return d


def _build(d: Path):
    return build.build(d, d.parent / "t.duckdb", d.parent / "t.json")


# ---------- RF-01 ----------

def test_build_gera_banco_e_json(mini):  # CA-01.1, CA-01.4
    p = _build(mini)
    assert (mini.parent / "t.duckdb").exists()
    j = json.loads((mini.parent / "t.json").read_text(encoding="utf-8"))
    assert set(j) >= {"participacao", "pessoas", "jurados", "categorias", "ufs", "cobertura", "anos_coletados"}
    assert j["anos_coletados"] == [2016]  # 2017 sem indicações = não coletada, não falha
    assert p["cobertura"][0]["pct_raca"] == 50.0
    linha_a = next(x for x in j["participacao"] if x["pessoa_id"] == "a")
    assert linha_a["colocacao"] == 1  # premiada/vencedora são derivadas da colocação no navegador (metricas.expandir)
    assert next(x for x in j["pessoas"] if x["id"] == "a")["negra"] is True


# ---------- RNF-06 ----------

COMPACTA = {"premio", "editora_id", "ano", "nome_original", "obra_id", "pessoa_id", "papel", "lista_curta", "colocacao", "premiada", "vencedora"}


def _expandir_no_node(json_path: Path, alvo: str = "linhas") -> list[dict]:
    """Roda metricas.expandir (o mesmo código do navegador) sobre o JSON gerado pelo build."""
    node = shutil.which("node")
    if not node:
        pytest.skip("node não instalado")
    js = (f"import * as M from {json.dumps((RAIZ / 'web' / 'metricas.js').as_uri())};"
          f"import {{ readFileSync }} from 'node:fs';"
          f"const ler = (a) => JSON.parse(readFileSync(a, 'utf8'));"
          f"const D = ler({json.dumps(str(json_path))});"
          f"const partes = (D.partes ?? []).map((n) => ler({json.dumps(str(json_path.parent))} + '/' + n));"  # CA-26.14
          f"const linhas = M.expandir(M.juntar(D, partes)), pessoas = D.pessoas;"
          f"process.stdout.write(JSON.stringify({alvo}));")
    r = subprocess.run([node, "--input-type=module", "-e", js], capture_output=True, text=True, encoding="utf-8", check=True)
    return json.loads(r.stdout)


@pytest.mark.parametrize("base", ["mini", "reais"])
def test_json_compacto_reconstroi_v_participacao(base, mini, tmp_path):  # CA-RNF-06.2
    dados = mini if base == "mini" else RAIZ / "dados"
    db, saida = tmp_path / "c.duckdb", tmp_path / "c.json"
    build.build(dados, db, saida)
    j = json.loads(saida.read_text(encoding="utf-8"))
    assert all(set(l) <= COMPACTA for l in j["participacao"]), "participação deve ser compacta"  # campos nulos saem do JSON (RNF-06)
    con = duckdb.connect(str(db), read_only=True)
    esperado = json.loads(json.dumps(build._linhas(con, "SELECT * FROM v_participacao ORDER BY premio, ano, categoria, obra_id, papel, pessoa_id"), default=str))
    # Cada pessoa volta igual ao banco, campo a campo: padrões e fontes repetidas saem do JSON (_compactar_pessoas).
    ps = {p["id"]: p for p in _expandir_no_node(saida, "pessoas")}
    banco = {p["id"]: p for p in build._linhas(con, """SELECT id, nome, wikidata, genero, genero_fonte, genero_evidencia, raca, raca IN ('preta','parda','negra') AS negra,
        raca_evidencia, raca_fonte, raca_trecho, raca_busca, ano_nascimento, municipio_nascimento, uf_nascimento, pais_nascimento, nascimento_fonte FROM pessoa""")}
    assert ps and all({k: ps[i].get(k) for k in banco[i]} == banco[i] for i in ps)
    con.close()
    chave = lambda l: (l["premio"], l["ano"], l["categoria"], l["obra_id"], l["papel"], l["pessoa_id"])
    obtido = sorted(_expandir_no_node(saida), key=chave)  # o JSON segue a ordem dos prêmios (premio.ordem); a view, a alfabética
    esperado = sorted(esperado, key=chave)
    assert len(obtido) == len(esperado)
    for o, e in zip(obtido, esperado):
        assert list(o) == list(e)  # mesmas colunas, mesma ordem da view
        assert o == e


def test_json_real_menor_que_1mb(tmp_path):  # CA-RNF-06.1
    build.build(RAIZ / "dados", tmp_path / "r.duckdb", tmp_path / "r.json")
    assert (tmp_path / "r.json").stat().st_size < 1_000_000


def test_build_falha_raca_sem_fonte(mini):  # CA-01.2
    linhas = list(csv.DictReader((mini / "pessoa.csv").open(encoding="utf-8")))
    linhas[1]["raca"] = "parda"
    _csv(mini / "pessoa.csv", linhas)
    with pytest.raises(build.BuildError, match="pessoa.csv"):
        _build(mini)


def test_build_falha_raca_declarada_com_busca_parcial(mini):  # CA-13.3: quem tem raça declarada teve busca completa
    linhas = list(csv.DictReader((mini / "pessoa.csv").open(encoding="utf-8")))
    for l in linhas:
        l["raca_busca"] = "parcial"
    _csv(mini / "pessoa.csv", linhas)
    with pytest.raises(build.BuildError, match="pessoa.csv"):
        _build(mini)


def test_cobertura_mostra_busca_completa(mini):  # CA-13.3
    linhas = list(csv.DictReader((mini / "pessoa.csv").open(encoding="utf-8")))
    linhas[0]["raca_busca"], linhas[1]["raca_busca"] = "completa", "parcial"
    _csv(mini / "pessoa.csv", linhas)
    assert _build(mini)["cobertura"][0]["pct_busca_raca"] == 50.0


@pytest.mark.parametrize("genero,fonte,ok", [
    ("homem", "", True),                    # atribuído pelo nome, sem fonte
    ("nao_identificado", "", False),        # atribuição sem gênero
    ("homem", "http://x", False),           # atribuição com fonte: a fonte substitui a atribuição (D16)
])
def test_genero_atribuido(mini, genero, fonte, ok):  # CA-11.4
    linhas = list(csv.DictReader((mini / "pessoa.csv").open(encoding="utf-8")))
    linhas[1].update(genero=genero, genero_fonte=fonte, genero_evidencia="atribuicao")
    linhas[0].update(genero_fonte="http://x", genero_evidencia="")
    _csv(mini / "pessoa.csv", linhas)
    if not ok:
        with pytest.raises(build.BuildError, match="pessoa.csv"):
            _build(mini)
        return
    j = _build(mini)
    assert [p.get("genero_evidencia") for p in sorted(j["pessoas"], key=lambda p: p["id"])] == [None, "atribuicao"]
    con = duckdb.connect(str(mini.parent / "t.duckdb"), read_only=True)
    assert con.execute("SELECT pessoa_id FROM v_participacao WHERE genero_atribuido").fetchall() == [("b",)]


def test_build_falha_categoria_fora(mini):  # CA-01.2
    linhas = list(csv.DictReader((mini / "categoria_edicao.csv").open(encoding="utf-8")))
    linhas[0]["categoria"] = "Romance de Entretenimento"
    _csv(mini / "categoria_edicao.csv", linhas)
    with pytest.raises(build.BuildError, match="categoria_edicao.csv"):
        _build(mini)


def test_build_falha_fk_inexistente(mini):  # CA-01.2
    linhas = list(csv.DictReader((mini / "autoria.csv").open(encoding="utf-8")))
    linhas[0]["pessoa_id"] = "fantasma"
    _csv(mini / "autoria.csv", linhas)
    with pytest.raises(build.BuildError, match="autoria.csv"):
        _build(mini)


def test_build_falha_editora_com_nome_repetido(mini):  # D33: o nome da editora é a chave do perfil no painel
    _csv(mini / "editora.csv", [{"id": "ed", "nome": "Ed", "grupo": "", "municipio_sede": "São Paulo", "uf_sede": "SP"},
                                {"id": "editora-ed", "nome": "Ed", "grupo": "", "municipio_sede": "", "uf_sede": ""}])
    with pytest.raises(build.BuildError, match="editora com nome repetido: Ed"):
        _build(mini)


def test_premio_de_ineditos_e_dito_nos_textos(mini):  # CA-26.18: o prompt e a página do prêmio dizem que ele julga inéditos
    _csv(mini / "premio.csv", [{"id": "jabuti", "nome": "Prêmio Jabuti", "organizador": "CBL", "ano_inicio": "1959", "abrangencia": "nacional",
                                "obras": "ineditas", "ordem": "1", "fonte": "http://x"}])
    _build(mini)
    con = duckdb.connect(str(mini.parent / "t.duckdb"), read_only=True)
    assert "ORIGINAIS INÉDITOS" in build.prompt_sistema(con)
    assert "originais inéditos" in (mini.parent / "premios" / "jabuti" / "index.html").read_text(encoding="utf-8")


def test_build_falha_lista_incompleta(mini):  # CA-01.3
    linhas = list(csv.DictReader((mini / "categoria_edicao.csv").open(encoding="utf-8")))
    linhas[0]["vagas_lista"] = "10"
    _csv(mini / "categoria_edicao.csv", linhas)
    with pytest.raises(build.BuildError, match="lista tem 2 obras, esperado 10"):
        _build(mini)


def test_build_falha_premiadas_a_mais(mini):  # CA-01.3
    linhas = list(csv.DictReader((mini / "indicacao.csv").open(encoding="utf-8")))
    linhas[1]["colocacao"] = "2"
    _csv(mini / "indicacao.csv", linhas)
    with pytest.raises(build.BuildError, match="2 premiadas, esperado 1"):
        _build(mini)


def test_obra_so_com_organizador_e_valida(mini):  # CA-01.5: antologia creditada só ao organizador
    _csv(mini / "autoria.csv", [{"premio_id": "jabuti", "obra_id": "o1", "pessoa_id": "a", "papel": "autor"}, {"premio_id": "jabuti", "obra_id": "o2", "pessoa_id": "b", "papel": "organizador"}])
    p = _build(mini)
    con = duckdb.connect(str(mini.parent / "t.duckdb"), read_only=True)
    assert con.execute("SELECT papel FROM v_participacao WHERE pessoa_id = 'b'").fetchall() == [("organizador",)]
    con.close()
    assert p["cobertura"][0]["pessoas"] == 1  # organizador fora da cobertura das pessoas-autoras


def test_build_falha_obra_sem_autor_nem_organizador(mini):  # CA-01.5
    _csv(mini / "autoria.csv", [{"premio_id": "jabuti", "obra_id": "o1", "pessoa_id": "a", "papel": "autor"}, {"premio_id": "jabuti", "obra_id": "o2", "pessoa_id": "b", "papel": "ilustrador"}])
    with pytest.raises(build.BuildError, match="obra sem autor nem organizador: o2"):
        _build(mini)


def test_dados_reais_passam_no_build(tmp_path):
    p = build.build(RAIZ / "dados", tmp_path / "r.duckdb", tmp_path / "r.json")
    assert p["anos_coletados"], "nenhuma edição coletada"
    assert len(p["pessoas"]) > 0


# ---------- RF-26 ----------

def _regime_antigo(ano: int) -> str:
    """A regra que era um CASE em v_participacao antes da etapa 0 (D31)."""
    return ("1959–1992 vencedor por categoria" if ano <= 1992 else "1993–2009 pódio" if ano <= 2009
            else "2010–2017 pódio" if ano <= 2017 else "2018 transição" if ano == 2018 else "2019–2026 vencedor único")


def test_etapa0_so_jabuti(tmp_path):  # CA-26.1, CA-26.2: a migração para premio_id não muda o Jabuti
    p = build.build(RAIZ / "dados", tmp_path / "e.duckdb", tmp_path / "e.json")
    con = duckdb.connect(str(tmp_path / "e.duckdb"), read_only=True)
    # O Jabuti continua sendo o padrão e o mesmo de antes, com ou sem outros prêmios na base.
    assert ("jabuti", "Prêmio Jabuti") in con.execute("SELECT DISTINCT premio, premio_nome FROM v_participacao").fetchall()
    anos = dict(con.execute("SELECT ano, regime FROM edicao WHERE premio_id = 'jabuti'").fetchall())
    fim = max(int(r["ano"]) for r in csv.DictReader((RAIZ / "dados" / "coleta" / "jabuti" / "edicoes.csv").open(encoding="utf-8")))  # cresce a cada edição nova
    assert set(anos) == set(range(1959, fim + 1)) and all(r == _regime_antigo(a) for a, r in anos.items())
    assert p["premios"][0]["id"] == "jabuti"
    n_jabuti = con.execute("SELECT COUNT(*) FROM v_participacao WHERE premio = 'jabuti'").fetchone()[0]
    assert sum("premio" not in l for l in p["participacao"]) == n_jabuti  # padrão fica fora do JSON
    assert all(x.get("premio") != "jabuti" for x in p["edicoes"] + p["categorias"] + p["jurados"])


def test_build_falha_edicao_antes_do_premio(mini):  # CA-26.1
    linhas = list(csv.DictReader((mini / "edicao.csv").open(encoding="utf-8")))
    _csv(mini / "edicao.csv", linhas + [{**linhas[0], "ano": "1950"}])
    with pytest.raises(build.BuildError, match="jabuti 1950: edição fora do período do prêmio"):
        _build(mini)


def test_build_falha_premio_inexistente(mini):  # CA-26.1
    linhas = list(csv.DictReader((mini / "indicacao.csv").open(encoding="utf-8")))
    linhas[0]["premio_id"] = "fantasma"
    _csv(mini / "indicacao.csv", linhas)
    with pytest.raises(build.BuildError, match="indicacao.csv"):
        _build(mini)


def _dois_premios(mini):
    """mini + um 2º prêmio ("outro") com a obra o1 (mesma pessoa) e uma obra nova de pessoa nova (nascida em Portugal)."""
    def mais(nome, linhas):
        _csv(mini / f"{nome}.csv", list(csv.DictReader((mini / f"{nome}.csv").open(encoding="utf-8"))) + linhas)
    mais("premio", [{"id": "outro", "nome": "Outro", "organizador": "X", "ano_inicio": "2000", "abrangencia": "lusofono", "ordem": "2", "fonte": "https://outro.example/"}])
    mais("edicao", [{"premio_id": "outro", "ano": "2016", "regime": "único", "fonte": "https://outro.example/2016"}])
    mais("categoria_edicao", [{"premio_id": "outro", "ano": "2016", "nome_original": "Prêmio", "categoria": "Geral", "vagas_lista": "2", "vagas_curta": "",
                               "vagas_premio": "1", "etapa_lista": "semifinalistas", "fonte": "https://outro.example/2016"}])
    mais("pessoa", [{"id": "c", "nome": "C", "genero": "mulher", "raca": "sem_declaracao", "uf_nascimento": "EX", "pais_nascimento": "PT"}])
    mais("editora", [{"id": "pt", "nome": "Ed (PT)", "grupo": "", "municipio_sede": "", "uf_sede": "EX"}])
    mais("obra", [{"id": "o3", "titulo": "O3", "editora_id": "pt", "ano_publicacao": "2015"}])
    mais("autoria", [{"premio_id": "outro", "obra_id": "o3", "pessoa_id": "c", "papel": "autor"}, {"premio_id": "outro", "obra_id": "o1", "pessoa_id": "a", "papel": "autor"},
                     {"premio_id": "outro", "obra_id": "o1", "pessoa_id": "c", "papel": "autor"}])  # o "outro" credita C também em o1
    mais("indicacao", [{"premio_id": "outro", "ano": "2016", "nome_original": "Prêmio", "obra_id": "o1", "lista_curta": "", "colocacao": "1", "editora_id": "pt", "fonte": "https://outro.example/2016"},
                       {"premio_id": "outro", "ano": "2016", "nome_original": "Prêmio", "obra_id": "o3", "lista_curta": "", "colocacao": "", "editora_id": "pt", "fonte": "https://outro.example/2016"}])


def test_json_dividido_por_premio(mini, tmp_path):  # CA-26.14: um arquivo por prêmio, e o navegador remonta tudo
    so_jabuti = tmp_path / "so_jabuti"
    shutil.copytree(mini, so_jabuti)
    _dois_premios(mini)
    db, saida = tmp_path / "d.duckdb", tmp_path / "d.json"
    p = build.build(mini, db, saida)
    base = json.loads(saida.read_text(encoding="utf-8"))
    parte = json.loads((tmp_path / "d-outro.json").read_text(encoding="utf-8"))
    assert base["partes"] == ["d-outro.json"] and parte["premio"] == "outro"
    assert all("premio" not in l for l in base["participacao"]) and all(l["premio"] == "outro" for l in parte["participacao"])
    assert [x["id"] for x in parte["pessoas"]] == ["c"]  # "a" já está na base: não se repete
    assert {e["id"] for e in parte["editoras"]} == {"pt"} and len(base["participacao"]) + len(parte["participacao"]) == len(p["participacao"])
    con = duckdb.connect(str(db), read_only=True)
    esperado = json.loads(json.dumps(build._linhas(con, "SELECT * FROM v_participacao ORDER BY premio, ano, categoria, obra_id, papel, pessoa_id"), default=str))
    obtido = sorted(_expandir_no_node(saida), key=lambda l: (l["premio"], l["ano"], l["categoria"], l["obra_id"], l["papel"], l["pessoa_id"]))
    assert obtido == esperado
    # Com um prêmio só, nenhuma parte (e uma parte velha é apagada).
    build.build(so_jabuti, tmp_path / "s.duckdb", saida)
    assert not (tmp_path / "d-outro.json").exists() and "partes" not in json.loads(saida.read_text(encoding="utf-8"))


def test_outro_premio_nao_muda_o_jabuti(mini, tmp_path):  # gauntlet 2: o crédito de um prêmio não vaza para o outro
    antes = build.build(mini, tmp_path / "a.duckdb", tmp_path / "a.json")
    q = "SELECT * EXCLUDE (premio_nome) FROM v_participacao WHERE premio = 'jabuti' ORDER BY ALL"
    linhas_antes = duckdb.connect(str(tmp_path / "a.duckdb"), read_only=True).execute(q).fetchall()
    _dois_premios(mini)  # o "outro" credita a pessoa C como coautora de o1
    depois = build.build(mini, tmp_path / "b.duckdb", tmp_path / "b.json")
    assert duckdb.connect(str(tmp_path / "b.duckdb"), read_only=True).execute(q).fetchall() == linhas_antes
    k = lambda p: {kk: v for kk, v in M_kpis(p).items() if kk != "premios"}
    assert k(antes) == k(depois)  # KPIs do Jabuti filtrado iguais


def M_kpis(payload):
    """KPIs do Jabuti (padrão) pela mesma metricas.kpis do navegador, sobre o JSON gerado."""
    node = shutil.which("node")
    if not node:
        pytest.skip("node não instalado")
    js = (f"import * as M from {json.dumps((RAIZ / 'web' / 'metricas.js').as_uri())};"
          f"const D = {json.dumps(json.loads(json.dumps(payload, default=str)))};"
          f"const L = M.filtrar(M.expandir(D), {{ premios: [D.premios[0].id] }});"
          f"process.stdout.write(JSON.stringify(M.kpis(L)));")
    r = subprocess.run([node, "--input-type=module", "-e", js], capture_output=True, text=True, encoding="utf-8", check=True)
    return json.loads(r.stdout)


def test_build_avisa_qid_repetido(mini, tmp_path):  # gauntlet 3: mesma pessoa com duas grafias (Lygia Bojunga / Lygia Bojunga Nunes)
    linhas = list(csv.DictReader((mini / "pessoa.csv").open(encoding="utf-8")))
    for l in linhas:
        l["wikidata"] = "Q1"
    _csv(mini / "pessoa.csv", linhas)
    p = build.build(mini, tmp_path / "q.duckdb", tmp_path / "q.json")
    assert p["qids_repetidos"] == {"Q1": ["a", "b"]}
    assert "qids_repetidos" not in json.loads((tmp_path / "q.json").read_text(encoding="utf-8"))


def test_cobertura_e_prompt_por_premio(mini, tmp_path):  # CA-26.7, CA-26.13
    _dois_premios(mini)
    p = build.build(mini, tmp_path / "c.duckdb", tmp_path / "c.json")
    cob = {(c.get("premio", "jabuti"), c["ano"]): c["pessoas"] for c in p["cobertura"]}
    assert cob == {("jabuti", 2016): 2, ("outro", 2016): 2}  # a mesma pessoa conta em cada prêmio, separado
    con = duckdb.connect(str(tmp_path / "c.duckdb"), read_only=True)
    prompt = build.prompt_sistema(con)
    assert "Prêmio Jabuti e Outro" in prompt and "premio = 'outro'" in prompt and "nunca some" in prompt
    assert "Formatos: único (2016)." in prompt  # o formato (regime) de cada prêmio vai no prompt
    assert {f["grupo"] for f in p["fontes"] if f["dominio"] == "outro.example"} == {"Outro"}  # RF-18: grupo do próprio prêmio


@pytest.mark.parametrize("uf,pais,ok", [
    ("EX", "PT", True),   # nascida fora do Brasil: país ISO
    ("EX", "", True),     # fora do Brasil, país ainda sem fonte
    ("SP", "PT", False),  # país só com uf 'EX'
    ("EX", "BR", False),  # 'BR' é derivado da UF, nunca gravado
    ("EX", "pt", False),  # ISO alfa-2 em maiúsculas
])
def test_pais_de_nascimento(mini, uf, pais, ok):  # DA-3
    linhas = list(csv.DictReader((mini / "pessoa.csv").open(encoding="utf-8")))
    linhas[1].update(uf_nascimento=uf, pais_nascimento=pais)
    _csv(mini / "pessoa.csv", linhas)
    if not ok:
        with pytest.raises(build.BuildError, match="pessoa.csv"):
            _build(mini)
        return
    _build(mini)
    con = duckdb.connect(str(mini.parent / "t.duckdb"), read_only=True)
    assert con.execute("SELECT pessoa_id, pais_nascimento, regiao_nascimento FROM v_participacao ORDER BY 1").fetchall() == [
        ("a", "BR", "Sudeste"), ("b", pais or None, "Exterior")]


def test_editora_da_indicacao(mini, tmp_path):  # CA-26.6: a edição que concorreu vale no lugar da editora da obra
    _csv(mini / "editora.csv", list(csv.DictReader((mini / "editora.csv").open(encoding="utf-8")))
         + [{"id": "pt", "nome": "Editora PT", "grupo": "", "municipio_sede": "", "uf_sede": "EX"}])
    linhas = list(csv.DictReader((mini / "indicacao.csv").open(encoding="utf-8")))
    linhas[1]["editora_id"] = "pt"
    _csv(mini / "indicacao.csv", linhas)
    p = _build(mini)
    con = duckdb.connect(str(mini.parent / "t.duckdb"), read_only=True)
    assert con.execute("SELECT obra_id, editora FROM v_participacao ORDER BY 1").fetchall() == [("o1", "Ed"), ("o2", "Editora PT")]
    assert [l.get("editora_id") for l in p["participacao"]] == [None, "pt"]
    assert [l["editora"] for l in _expandir_no_node(mini.parent / "t.json")] == ["Ed", "Editora PT"]


def test_indicacao_sem_editora_nao_herda_da_obra(mini):  # CA-26.6: sem fonte da época, fica sem editora
    linhas = list(csv.DictReader((mini / "indicacao.csv").open(encoding="utf-8")))
    linhas[1]["editora_id"] = ""
    _csv(mini / "indicacao.csv", linhas)
    p = _build(mini)
    con = duckdb.connect(str(mini.parent / "t.duckdb"), read_only=True)
    assert con.execute("SELECT obra_id, editora FROM v_participacao ORDER BY 1").fetchall() == [("o1", "Ed"), ("o2", None)]
    assert [l.get("editora_id") for l in p["participacao"]] == [None, ""]  # "" = sem editora, embora a obra tenha
    assert [l["editora"] for l in _expandir_no_node(mini.parent / "t.json")] == ["Ed", None]


def test_premio_padrao_e_a_ordem_1(mini):  # DA-4: um prêmio mais antigo não vira o padrão
    _csv(mini / "premio.csv", list(csv.DictReader((mini / "premio.csv").open(encoding="utf-8")))
         + [{"id": "antigo", "nome": "Antigo", "organizador": "X", "ano_inicio": "1900", "abrangencia": "nacional", "ordem": "2", "fonte": "http://x"}])
    assert [x["id"] for x in _build(mini)["premios"]] == ["jabuti", "antigo"]
    _csv(mini / "premio.csv", [{**l, "ordem": "1"} for l in csv.DictReader((mini / "premio.csv").open(encoding="utf-8"))])
    with pytest.raises(build.BuildError, match="premio.csv"):  # ordem repetida
        _build(mini)


@pytest.mark.parametrize("campo,valor,ok", [("categoria", "Geral", True), ("etapa_lista", "semifinalistas", True),
                                            ("etapa_lista", "", False), ("etapa_lista", "longlist", False)])
def test_taxonomia_e_etapa_lista(mini, campo, valor, ok):  # CA-26.3, CA-26.4
    linhas = list(csv.DictReader((mini / "categoria_edicao.csv").open(encoding="utf-8")))
    linhas[0][campo] = valor
    _csv(mini / "categoria_edicao.csv", linhas)
    if ok:
        _build(mini)
    else:
        with pytest.raises(build.BuildError, match="categoria_edicao.csv"):
            _build(mini)


def test_vagas_conferidas_por_premio(mini):  # CA-26.1: mesma edição e categoria em outro prêmio não se misturam
    _csv(mini / "premio.csv", list(csv.DictReader((mini / "premio.csv").open(encoding="utf-8")))
         + [{"id": "outro", "nome": "Outro", "organizador": "X", "ano_inicio": "2000", "abrangencia": "lusofono", "ordem": "2", "fonte": "http://x"}])
    _csv(mini / "edicao.csv", list(csv.DictReader((mini / "edicao.csv").open(encoding="utf-8")))
         + [{"premio_id": "outro", "ano": "2016", "regime": "único", "fonte": "http://x"}])
    _csv(mini / "categoria_edicao.csv", list(csv.DictReader((mini / "categoria_edicao.csv").open(encoding="utf-8")))
         + [{"premio_id": "outro", "ano": "2016", "nome_original": "Contos e Crônicas", "categoria": "Contos", "vagas_lista": "1", "vagas_curta": "", "vagas_premio": "1", "etapa_lista": "finalistas", "fonte": "http://x"}])
    _csv(mini / "indicacao.csv", list(csv.DictReader((mini / "indicacao.csv").open(encoding="utf-8")))
         + [{"premio_id": "outro", "ano": "2016", "nome_original": "Contos e Crônicas", "obra_id": "o1", "lista_curta": "", "colocacao": "1", "editora_id": "", "fonte": "http://x"}])
    _csv(mini / "autoria.csv", list(csv.DictReader((mini / "autoria.csv").open(encoding="utf-8")))
         + [{"premio_id": "outro", "obra_id": "o1", "pessoa_id": "a", "papel": "autor"}])  # o crédito é de cada prêmio
    p = _build(mini)
    assert [l.get("premio") for l in p["participacao"]].count("outro") == 1  # só o prêmio não padrão aparece no JSON
    con = duckdb.connect(str(mini.parent / "t.duckdb"), read_only=True)
    assert con.execute("SELECT premio, COUNT(*) FROM v_participacao GROUP BY ALL ORDER BY 1").fetchall() == [("jabuti", 2), ("outro", 1)]
    assert p["pessoas_em_varios_premios"] == 1  # a pessoa de o1 está nos dois (CA-26.5)


# ---------- RF-12 ----------

# ---------- banco no navegador (CA-12.4, RNF-07, D26) ----------
# O DuckDB-WASM recria o banco a partir dos Parquet + views.sql; aqui o DuckDB do Python faz o mesmo caminho.

def _banco_do_navegador(web: Path, modulo: str = "premios"):
    """Como banco.js: só as tabelas e as views do módulo (D37)."""
    con = duckdb.connect()
    ctx = json.loads((web / f"contexto-{modulo}.json").read_text(encoding="utf-8"))
    for t in ctx["tabelas"]:
        con.execute(f"CREATE TABLE {t} AS SELECT * FROM read_parquet('{web / 'banco' / f'{t}.parquet'}')")
    for v in [x.strip() for x in (web / "banco" / "views.sql").read_text(encoding="utf-8").split(";\n") if x.strip()]:
        if re.search(r"CREATE VIEW (\w+)", v).group(1) in ctx["views"]:
            con.execute(v)
    return con


@pytest.mark.parametrize("base", ["mini", "reais"])
def test_banco_do_navegador_igual_ao_build(base, mini, tmp_path):  # CA-12.4: mesmas linhas e mesmas views
    d = mini if base == "mini" else RAIZ / "dados"
    build.build(d, tmp_path / "r.duckdb", tmp_path / "web" / "dados.json")
    nav, orig = _banco_do_navegador(tmp_path / "web"), duckdb.connect(str(tmp_path / "r.duckdb"), read_only=True)
    for q in ["SELECT COUNT(*), COUNT(DISTINCT pessoa_id), SUM(premiada::INT) FROM v_participacao", "SELECT * FROM v_cobertura ORDER BY premio, ano",
              "SELECT COUNT(*) FROM pessoa WHERE genero_evidencia = 'atribuicao'"]:
        assert nav.execute(q).fetchall() == orig.execute(q).fetchall(), q
    ctx = json.loads((tmp_path / "web" / "contexto-premios.json").read_text(encoding="utf-8"))["sistema"]
    assert "v_participacao" in ctx and "piso" in ctx and "genero_atribuido" in ctx


def test_servidor_local_so_estatico(tmp_path):  # RNF-07: sem /api; cache revalidado
    web = tmp_path / "web"
    web.mkdir()
    (web / "index.html").write_text("ok", encoding="utf-8")
    (web / "audio.mp3").write_bytes(b"0123456789")
    srv = ThreadingHTTPServer(("127.0.0.1", 0), partial(server.Handler, directory=str(web)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{srv.server_address[1]}"
    try:
        r = urllib.request.urlopen(url + "/index.html")
        assert r.read() == b"ok" and r.headers["Cache-Control"] == "no-cache"
        for faixa, corpo, cr in [("bytes=0-", b"0123456789", "bytes 0-9/10"), ("bytes=7-", b"789", "bytes 7-9/10"), ("bytes=2-3", b"23", "bytes 2-3/10")]:  # CA-49.21
            r = urllib.request.urlopen(urllib.request.Request(url + "/audio.mp3", headers={"Range": faixa}))
            assert (r.status, r.read(), r.headers["Content-Range"]) == (206, corpo, cr)
        with pytest.raises(urllib.error.HTTPError, match="416"):
            urllib.request.urlopen(urllib.request.Request(url + "/audio.mp3", headers={"Range": "bytes=10-"}))
        with pytest.raises(urllib.error.HTTPError):
            urllib.request.urlopen(urllib.request.Request(url + "/api/sql", data=b"{}", method="POST"))
    finally:
        srv.shutdown()


def test_perguntas_originais(tmp_path):
    """As três perguntas que motivaram o projeto rodam na base real (no banco do navegador) e devolvem número."""
    build.build(RAIZ / "dados", tmp_path / "r.duckdb", tmp_path / "web" / "r.json")
    con = _banco_do_navegador(tmp_path / "web")
    q1 = con.execute("""SELECT COUNT(DISTINCT pessoa_id) FROM v_participacao
        WHERE raca = 'preta' AND uf_nascimento = 'SP' AND categoria = 'Contos' AND papel = 'autor'""").fetchone()[0]
    q2 = con.execute("""SELECT COUNT(DISTINCT pessoa_id) FROM v_participacao
        WHERE genero = 'mulher' AND regiao_nascimento = 'Nordeste' AND premiada AND papel = 'autor'""").fetchone()[0]
    q3 = con.execute("""SELECT nome, SUM(premiada::INT) AS premios FROM v_participacao
        WHERE uf_nascimento = 'SC' AND papel = 'autor' GROUP BY nome ORDER BY premios DESC""")
    assert isinstance(q1, int) and isinstance(q2, int)
    assert [d[0] for d in q3.description] == ["nome", "premios"]


def test_build_exporta_midia(mini):  # CA-11.3
    _csv(mini / "pessoa_midia.csv", [
        {"pessoa_id": "a", "imagem": "A.jpg", "imagem_autor": "Fulano", "imagem_licenca": "CC BY-SA 4.0", "imagem_licenca_url": "", "wikipedia_pt": "A"},
        {"pessoa_id": "b", "imagem": "", "imagem_autor": "", "imagem_licenca": "", "imagem_licenca_url": "", "wikipedia_pt": "B (escritor)"},
    ])
    p = _build(mini)
    assert p["midia"] == [
        {"pessoa_id": "a", "imagem": "A.jpg", "imagem_autor": "Fulano", "imagem_licenca": "CC BY-SA 4.0", "wikipedia_pt": "A"},
        {"pessoa_id": "b", "wikipedia_pt": "B (escritor)"},  # campos vazios ficam de fora do JSON
    ]


@pytest.mark.parametrize("linha", [
    {"imagem": "A.jpg", "imagem_autor": "Fulano", "imagem_licenca": "Todos os direitos reservados"},  # licença não livre
    {"imagem": "A.jpg", "imagem_autor": "", "imagem_licenca": "CC BY 4.0"},  # sem autoria
])
def test_midia_exige_licenca_livre(mini, linha):  # CA-11.3
    _csv(mini / "pessoa_midia.csv", [{"pessoa_id": "a", "imagem_licenca_url": "", "wikipedia_pt": "", **linha}])
    with pytest.raises(build.BuildError, match="pessoa_midia"):
        _build(mini)


def test_foto_com_direitos_reservados_so_sem_foto_livre(mini):  # CA-11.3, D34
    _csv(mini / "pessoa_midia.csv", [{"pessoa_id": "a", "imagem": "A.jpg", "imagem_autor": "Fulano", "imagem_licenca": "CC BY 4.0", "imagem_licenca_url": "", "wikipedia_pt": ""}])
    _csv(mini / "pessoa_foto.csv", [
        {"pessoa_id": "a", "foto_url": "https://ed.example/a.jpg", "pagina": "https://ed.example/autora-a", "fonte": "Editora"},  # a foto livre vence
        {"pessoa_id": "b", "foto_url": "https://ed.example/b.jpg", "pagina": "https://ed.example/autor-b", "fonte": "Editora"},
    ])
    m = {x["pessoa_id"]: x for x in _build(mini)["midia"]}
    assert "foto_url" not in m["a"] and m["a"]["imagem"] == "A.jpg"
    assert m["b"] == {"pessoa_id": "b", "foto_url": "https://ed.example/b.jpg", "foto_pagina": "https://ed.example/autor-b", "foto_fonte": "Editora"}


@pytest.mark.parametrize("tabela,linha", [
    ("pessoa_foto", {"pessoa_id": "b", "foto_url": "https://ed.example/b.jpg", "pagina": "", "fonte": "Editora"}),  # sem página do crédito
    ("obra_capa", {"obra_id": "o1", "capa_url": "https://loja.example/o1.jpg", "fonte": "Loja", "pagina": ""}),  # idem
])
def test_imagem_com_direitos_reservados_exige_credito(mini, tabela, linha):  # CA-11.3, CA-24.2
    _csv(mini / f"{tabela}.csv", [linha])
    with pytest.raises(build.BuildError, match=tabela):
        _build(mini)


def test_build_exporta_fontes_por_dominio(mini):  # CA-18.1
    linhas = list(csv.DictReader((mini / "categoria_edicao.csv").open(encoding="utf-8")))
    for l in linhas:
        l["fonte"] = "https://www.premiojabuti.com.br/premiados/"
    _csv(mini / "categoria_edicao.csv", linhas)
    linhas = list(csv.DictReader((mini / "indicacao.csv").open(encoding="utf-8")))
    linhas[0]["fonte"] = "https://web.archive.org/web/2016/https://premiojabuti.com.br/ ; https://www.publishnews.com.br/materias/x"
    _csv(mini / "indicacao.csv", linhas)
    f = {r["dominio"]: r for r in _build(mini)["fontes"]}
    assert f["premiojabuti.com.br"]["registros"] == 2 and f["premiojabuti.com.br"]["grupo"] == "Prêmio Jabuti e CBL"
    assert f["web.archive.org"]["grupo"] == "Arquivos da web (Wayback Machine e Arquivo.pt)"  # as duas URLs da célula contam
    assert f["publishnews.com.br"]["grupo"] == "Imprensa"
    assert "www.premiojabuti.com.br" not in f


def test_malha_uf_tem_27_ufs():  # CA-07.3
    g = json.loads((RAIZ / "web" / "br-uf.json").read_text(encoding="utf-8"))
    ufs = {f["properties"]["uf"] for f in g["features"]}
    con = duckdb.connect()
    con.execute((RAIZ / "schema.sql").read_text(encoding="utf-8"))
    esperadas = {r[0] for r in con.execute("SELECT uf FROM uf WHERE uf <> 'EX'").fetchall()}
    assert len(g["features"]) == 27 and ufs == esperadas
    assert all(f["geometry"]["type"] in ("Polygon", "MultiPolygon") for f in g["features"])


def test_serie_historica_completa(tmp_path):  # CA-25.1, CA-25.2
    build.build(RAIZ / "dados", tmp_path / "h.duckdb", tmp_path / "h.json")
    j = json.loads((tmp_path / "h.json").read_text(encoding="utf-8"))
    fim = max(int(r["ano"]) for r in csv.DictReader((RAIZ / "dados" / "edicao.csv").open(encoding="utf-8")))  # cresce a cada edição nova
    assert j["anos_coletados"] == list(range(1959, fim + 1))
    assert j["anos"] == [1959, fim] and "recorte" not in j  # série completa por padrão (CA-25.2)
    con = duckdb.connect(str(tmp_path / "h.duckdb"), read_only=True)
    # toda edição antiga tem premiado em ao menos 3 categorias do recorte, e o Livro do Ano só tem vencedores
    por_ano = dict(con.execute("SELECT ano, COUNT(DISTINCT categoria) FROM v_participacao WHERE ano < 2010 AND premiada GROUP BY ano").fetchall())
    assert set(por_ano) == set(range(1959, 2010)) and min(por_ano.values()) >= 3
    assert con.execute("SELECT COUNT(*) FROM indicacao i JOIN categoria_edicao c USING (premio_id, ano, nome_original) WHERE i.premio_id = 'jabuti' AND c.categoria = 'Livro do Ano' AND i.colocacao IS DISTINCT FROM 1").fetchone()[0] == 0  # no Oceanos, o Grande Prêmio lista os 3 vencedores de categoria
    # editora antiga só com fonte da época: o site oficial atual dá a editora de hoje (Companhia das Letras, fundada em 1986, em 1959)
    assert con.execute("""SELECT COUNT(*) FROM indicacao i JOIN obra o ON o.id = i.obra_id JOIN editora e ON e.id = o.editora_id
                          WHERE i.ano < 1986 AND e.nome ILIKE '%companhia das letras%'""").fetchone()[0] == 0
    # Série histórica do Jabuti: a indicação fica sem editora da época, mesmo quando o livro ganhou editora por outro prêmio (CA-26.6).
    assert con.execute("SELECT COUNT(*) FROM indicacao WHERE premio_id = 'jabuti' AND ano < 2000 AND editora_id IS NOT NULL").fetchone()[0] == 0


# Frases que fazem do site o site de um prêmio só (CA-26.15, DA-5) ou que usam o 1º prêmio como padrão (DA-4).
FIXAM_UM_PREMIO = [
    r"Quem chega ao Prêmio", r"sobre o (Prêmio )?Jabuti", r"edições do Jabuti", r"principal prêmio do livro", r"abre no Jabuti",
    r"Edições do Prêmio Jabuti", r"desde 1959", r'\?\? "Prêmio Jabuti"', r"jabuti visto de cima", r"casco de jabuti",
    r"PREMIOS\.slice\(0, ?1\)", r"premios\[0\]\.id\]", r"lt-membro",
    # Plataforma, não um módulo (CA-31.6): o Literadados não se reduz a prêmios.
    r"plataforma de dados sobre o perfil de quem chega", r"[Pp]lataforma de prêmios", r"dados abertos sobre quem chega aos prêmios",
]


def test_portal_fala_da_plataforma():  # CA-31.6, DB-1
    """Título e h1 do portal falam da plataforma; a pergunta dos prêmios fica no módulo Prêmios."""
    portal = (RAIZ / "web" / "index.html").read_text(encoding="utf-8")
    for tag in ("title", "h1"):
        txt = re.search(rf"<{tag}[^>]*>(.*?)</{tag}>", portal, re.S).group(1)
        assert "prêmio" not in txt.lower() and "literatura e leitura" in txt, tag
    assert "<h1 id=\"h-hero\">Quem chega aos prêmios literários?</h1>" in (RAIZ / "web" / "premios.html").read_text(encoding="utf-8")


def test_textos_de_plataforma():  # CA-26.15
    """Texto genérico não cita um prêmio; nome de prêmio no HTML só junto de uma regra dele ("no Jabuti, …", "… do Oceanos:")."""
    web = RAIZ / "web"
    for arq in [web / "index.html", web / "premios.html", web / "sobre.html", web / "logo.svg", *web.glob("*.js"), RAIZ / "README.md"]:
        txt = arq.read_text(encoding="utf-8")
        for padrao in FIXAM_UM_PREMIO:
            assert not re.search(padrao, txt), f"{arq.name}: {padrao}"
    for arq in ["index.html", "premios.html", "sobre.html"]:
        txt = re.sub(r"<span data-premios-texto>[^<]*</span>", "", (web / arq).read_text(encoding="utf-8"))  # lista vinda dos dados
        txt = re.sub(r"<(script|style)\b[^>]*>.*?</\1>", "", txt, flags=re.S)
        for m in re.finditer(r"(?:Prêmio )?(?:Jabuti|Oceanos)", txt):
            antes, depois = txt[max(0, m.start() - 3):m.start()], txt[m.end():m.end() + 1]
            assert antes in ("no ", "No ", "<i>") or depois == ":", f"{arq}: …{txt[max(0, m.start() - 50):m.end() + 20]}…"


def test_textos_sem_periodo_antigo_fixo(tmp_path):  # CA-25.5, T22.6
    """O painel abre na série completa: nenhum texto fixa 2010–2025 como o período do painel."""
    web = RAIZ / "web"
    for arq in ["index.html", "premios.html", "sobre.html", *[p.name for p in web.glob("*.js")]]:
        txt = (web / arq).read_text(encoding="utf-8")
        for proibido in ("Prêmio Jabuti 2010–2025", "2010–2025 · 16 edições", "Entre 2010 e 2025", "Recorte completo: 2010–2025", "Dezesseis edições", "D.recorte"):
            assert proibido not in txt, f"{arq}: {proibido}"
    build.build(RAIZ / "dados", tmp_path / "p.duckdb", tmp_path / "p.json")
    prompt = build.prompt_sistema(duckdb.connect(str(tmp_path / "p.duckdb"), read_only=True))
    assert "Período padrão: a série completa de cada prêmio" in prompt and "usam 2010–2025" not in prompt
    assert "o padrão do painel" not in prompt  # sem prêmio padrão (DA-4 revista): sem prêmio na pergunta, todos


# ---------- RF-30 Conjunto da obra ----------

def _com_distincao(d: Path, n_vagas="1", distincoes=(("a",),), indicacao_na_categoria=False):
    """Prêmio só de conjunto da obra ('cam'), com as distinções dadas."""
    _csv(d / "premio.csv", list(csv.DictReader((d / "premio.csv").open(encoding="utf-8")))
         + [{"id": "cam", "nome": "Prêmio Cam", "organizador": "X", "ano_inicio": "1989", "abrangencia": "lusofono", "ordem": "2", "fonte": "http://x"}])
    _csv(d / "edicao.csv", list(csv.DictReader((d / "edicao.csv").open(encoding="utf-8")))
         + [{"premio_id": "cam", "ano": "2001", "regime": "conjunto da obra", "fonte": "http://x"}])
    _csv(d / "categoria_edicao.csv", list(csv.DictReader((d / "categoria_edicao.csv").open(encoding="utf-8")))
         + [{"premio_id": "cam", "ano": "2001", "nome_original": "Prêmio Cam", "categoria": "Conjunto da obra", "vagas_lista": "", "vagas_curta": "",
             "vagas_premio": n_vagas, "etapa_lista": "premiados", "fonte": "http://x"}])
    _csv(d / "distincao.csv", [{"premio_id": "cam", "ano": "2001", "nome_original": "Prêmio Cam", "pessoa_id": p, "fonte": "http://x"} for (p,) in distincoes])
    _csv(d / "jurado.csv", [{"premio_id": "cam", "ano": "2001", "nome_original": "Prêmio Cam", "pessoa_id": "b", "fonte": "http://x"}])
    if indicacao_na_categoria:
        _csv(d / "autoria.csv", list(csv.DictReader((d / "autoria.csv").open(encoding="utf-8")))
             + [{"premio_id": "cam", "obra_id": "o1", "pessoa_id": "a", "papel": "autor"}])
        _csv(d / "indicacao.csv", list(csv.DictReader((d / "indicacao.csv").open(encoding="utf-8")))
             + [{"premio_id": "cam", "ano": "2001", "nome_original": "Prêmio Cam", "obra_id": "o1", "lista_curta": "", "colocacao": "1", "editora_id": "ed", "fonte": "http://x"}])


def test_conjunto_da_obra_a_parte(mini):  # CA-30.1, CA-30.2
    antes = _build(mini)["participacao"]
    _com_distincao(mini)
    p = _build(mini)
    assert p["participacao"] == antes  # distinção nunca vira linha de livro
    assert [x["id"] for x in p["premios"]] == ["jabuti"] and [x["id"] for x in p["premios_distincao"]] == ["cam"]
    assert p["distincoes"] == [{"premio": "cam", "ano": 2001, "nome_original": "Prêmio Cam", "pessoa_id": "a", "fonte": "http://x", "juri": ["b"]}]
    assert all(c["categoria"] != "Conjunto da obra" for c in p["categorias"]) and not any(j.get("premio") == "cam" for j in p["jurados"])
    assert not any(e.get("premio") == "cam" for e in p["edicoes"])
    con = duckdb.connect(str(mini.parent / "t.duckdb"), read_only=True)
    assert con.execute("SELECT premio, pessoa_id, genero, negra FROM v_distincao").fetchall() == [("cam", "a", "mulher", True)]
    j = json.loads((mini.parent / "t.json").read_text(encoding="utf-8"))
    parte = json.loads((mini.parent / "t-cam.json").read_text(encoding="utf-8"))  # prêmio só de distinção ganha parte própria
    assert "t-cam.json" in j["partes"] and len(parte["distincoes"]) == 1 and {x["id"] for x in parte["pessoas"]} <= {"a", "b"}


@pytest.mark.parametrize("kw,erro", [({"n_vagas": "2"}, "distinções, esperado 2"),
                                     ({"indicacao_na_categoria": True}, "conjunto da obra com 1 indicação")])
def test_conjunto_da_obra_checagens(mini, kw, erro):  # CA-30.1
    _com_distincao(mini, **kw)
    with pytest.raises(build.BuildError, match=erro):
        _build(mini)


def test_rotas_antigas_redirecionam():  # CA-31.3, D37
    """O script do portal manda links antigos do painel (hash de rota, âncora de seção, filtro na URL) para premios.html."""
    html = (RAIZ / "web" / "index.html").read_text(encoding="utf-8")
    script = re.search(r'<script id="rotas-antigas">(.*?)</script>', html, re.S).group(1)
    casos = [("", "", None), ("", "#conteudo", None), ("", "#modulos", None),
             ("", "#/pessoa/conceicao-evaristo", "premios.html#/pessoa/conceicao-evaristo"),
             ("", "#/grafico/funil", "premios.html#/grafico/funil"), ("", "#panorama", "premios.html#panorama"),
             ("?panorama=2015-2025~Poesia", "", "premios.html?panorama=2015-2025~Poesia"),
             ("?funil=2019-2025", "#/edicao/jabuti/2019", "premios.html?funil=2019-2025#/edicao/jabuti/2019")]
    js = "const casos = " + json.dumps(casos) + ";\nconst saida = casos.map(([search, hash]) => { let destino = null;\n" \
         "  const location = { search, hash, replace: (u) => { destino = u; } };\n" + script + "\n  return destino; });\n" \
         "console.log(JSON.stringify(saida));"
    out = subprocess.run(["node", "-e", js], capture_output=True, text=True, check=True).stdout
    assert json.loads(out) == [c[2] for c in casos]


def test_cabecalho_igual_em_todas_as_paginas():  # CA-31.4, D37
    """O cabeçalho é o mesmo bloco em toda página (escrita à mão ou gerada); muda só o item marcado como atual."""
    import seo
    web = RAIZ / "web"
    tirar = lambda h: re.sub(r' aria-current="page"', "", h)
    blocos = {}
    for arq in [*seo.PAGINAS_CABECALHO, "premios/index.html", "pessoas/index.html", "leitura/index.html", "eventos/index.html"]:
        txt = (web / arq).read_text(encoding="utf-8")
        h = re.search(r'<header class="barra".*?</header>', txt, re.S).group(0)
        assert "#historia" not in h and "Edições" not in h, arq  # nada de atalho de seção no cabeçalho
        blocos[arq] = tirar(h)
        assert "montarTema()" in txt or "montarTema(" in "".join((web / m).read_text(encoding="utf-8") for m in re.findall(r'<script type="module" src="/?([\w.-]+)"', txt)), arq  # sem isso, os menus não abrem
    assert re.findall(r'aria-controls="nav-\d"><svg class="ic-modulo".*?</svg>([^<]+)<', blocos["index.html"]) == ["Quem", "Quando", "Onde"]
    assert re.search(r'</div><a href="/blog/"[^>]*><svg.*?</svg>Blog</a><a href="/sobre.html"[^>]*><svg.*?</svg>Sobre</a></nav>', blocos["index.html"])  # links próprios, fora dos menus (CA-49.7)
    assert all((web / c.strip("/")).exists() for c in re.findall(r'<li><a href="([^"]+)"', blocos["index.html"]))
    assert re.search(r'<a class="marca"[^>]*><svg class="logo".*?</svg><span class="marca-texto">', blocos["index.html"])  # CA-19.5: hexágono à esquerda do nome
    assert blocos["index.html"].count('class="lt-celula"') == 7
    assert len(set(blocos.values())) == 1, [k for k, v in blocos.items() if v != blocos["index.html"]]
    for arq, atual in seo.PAGINAS_CABECALHO.items():
        h = re.search(r'<header class="barra".*?</header>', (web / arq).read_text(encoding="utf-8"), re.S).group(0)
        assert h.count('aria-current="page"') == (1 if atual else 0), arq


def test_busca_json():  # CA-31.5, D37
    """busca.json: entradas compactas com tipos conhecidos, hrefs para páginas e ids que existem, menos de 1 MB."""
    web = RAIZ / "web"
    J = json.loads((web / "busca.json").read_text(encoding="utf-8"))
    assert (web / "busca.json").stat().st_size < 1_000_000
    con = duckdb.connect(str(RAIZ / "literadados.duckdb"), read_only=True)
    pessoas = {r[0] for r in con.execute("SELECT id FROM pessoa").fetchall()}
    editoras = {r[0] for r in con.execute("SELECT id FROM editora").fetchall()}
    for t, rotulo, sub, href, *_ in J["e"]:
        assert rotulo and 0 <= t < len(J["tipos"]), rotulo
        assert isinstance(href, int) == (J["tipos"][t] == "Município"), rotulo  # do município vai só o código
        if isinstance(href, int):
            continue
        pagina, _, rota = href.partition("#")
        assert href.startswith("/") and (web / pagina.partition("?")[0].lstrip("/")).exists(), href
        if rota.startswith("/pessoa/"):
            assert rota.removeprefix("/pessoa/") in pessoas, href
        if rota.startswith("/editora/") and pagina != "/editoras.html":
            assert rota.removeprefix("/editora/") in editoras, href
    assert {J["tipos"][x[0]] for x in J["e"]} >= {"Pessoa", "Editora", "Estado", "Livro"}
    # Todo resultado abre um perfil que existe na página de destino, e toda obra da base é achada.
    base = json.loads((web / "dados.json").read_text(encoding="utf-8"))
    arqs = [base, *(json.loads((web / p).read_text(encoding="utf-8")) for p in base["partes"])]
    M = json.loads((web / "mapeamento" / "4205407.json").read_text(encoding="utf-8"))
    tem = {f"/premios.html#/{t}/{x['id']}" for t in ("pessoa", "obra", "editora") for a in arqs for x in a.get(t + "s", [])}
    tem |= {f"/mapeamento.html#/{t}/{x['id']}" for t in ("pessoa", "obra", "editora") for x in M[t + "s"]}
    tem |= {f"/mapeamento.html#/pessoa/{a[0]}" for o in M["obras"] for a in o.get("autoria", [])}
    tem |= {f"/mapeamento.html#/editora/{o['editora_id']}" for o in M["obras"] if "editora_id" in o}
    tem |= {f"/editoras.html#/editora/{x.get('id', x.get('wd'))}" for x in json.loads((web / "editoras.json").read_text(encoding="utf-8"))["editoras"]}  # CA-44.5
    alvos = {x[3] for x in J["e"] if re.search(r"#/(pessoa|obra|editora)/", str(x[3]))}
    assert not alvos - tem, sorted(alvos - tem)[:10]
    assert {h.rpartition("/")[2] for h in alvos if "#/obra/" in h} == {r[0] for r in con.execute("SELECT id FROM obra").fetchall()}
    assert [x for x in J["e"] if x[1] == "Farrapos de Ideias"] == [[J["tipos"].index("Livro"), "Farrapos de Ideias", "Antonieta de Barros", "/mapeamento.html#/obra/farrapos-de-ideias"]]


def test_contexto_e_banco_por_modulo():  # CA-31.7, D37
    """Cada módulo tem contexto-<módulo>.json com as suas tabelas (todas em Parquet), as suas views e o prompt."""
    web = RAIZ / "web"
    todas_views = set(re.findall(r"CREATE VIEW (\w+)", (web / "banco" / "views.sql").read_text(encoding="utf-8")))
    mods = sorted(web.glob("contexto-*.json"))
    con = duckdb.connect(str(RAIZ / "literadados.duckdb"), read_only=True)
    assert [m.stem.removeprefix("contexto-") for m in mods] == sorted(build.modulos_banco(con))  # módulo sem dado não tem contexto
    for arq in mods:
        ctx = json.loads(arq.read_text(encoding="utf-8"))
        assert ctx["sistema"] and all((web / "banco" / f"{t}.parquet").exists() for t in ctx["tabelas"]), arq.name
        assert set(ctx["views"]) <= todas_views, arq.name
        ufsc = arq.stem in ("contexto-premios", "contexto-leitura", "contexto-acervo")  # CA-42.14: só onde o acervo aparece, com as regras dele
        assert ("autor_ufsc" in ctx["tabelas"]) == ufsc == ("CREATE TABLE autor_ufsc" in ctx["sistema"]) == (build.REGRAS_UFSC in ctx["sistema"]), arq.name
        assert ("autor_wikidata" in ctx["tabelas"]) == ufsc == ("CREATE TABLE autor_wikidata" in ctx["sistema"]) == (build.REGRAS_WIKIDATA in ctx["sistema"]), arq.name  # CA-46.12
        for o in (*ctx["tabelas"], *ctx["views"]):  # CA-12.15: tudo o que a skill carrega vai descrito para o modelo
            assert re.search(rf"CREATE (TABLE|VIEW) {o}\b", ctx["sistema"]), (arq.name, o)
    # CA-12.15: nenhuma tabela ou view do banco fica sem skill, e a ficha de cada skill existe na Diadorim.
    ctxs = [json.loads(a.read_text(encoding="utf-8")) for a in mods]
    objetos = set(re.findall(r"CREATE (?:TABLE|VIEW) (\w+)", (RAIZ / "schema.sql").read_text(encoding="utf-8")))
    assert objetos == {o for c in ctxs for o in (*c["tabelas"], *c["views"])}
    assert set(json.loads((web / "banco" / "tabelas.json").read_text(encoding="utf-8"))) == {t for c in ctxs for t in c["tabelas"]}
    fichas = (web / "diadorim.js").read_text(encoding="utf-8").split("export const SKILLS = {")[1].split("\n};")[0]
    assert set(re.findall(r"^  (\w+): \{ nome:", fichas, flags=re.M)) == {m.stem.removeprefix("contexto-") for m in mods}
    for pag in ["premios.html"]:
        m = re.search(r'<body data-modulo="(\w+)"', (web / pag).read_text(encoding="utf-8")).group(1)
        assert (web / f"contexto-{m}.json").exists(), pag


# ---------- RF-32 território (D38) ----------

def test_territorio_completo():  # CA-32.1
    con = duckdb.connect(str(RAIZ / "literadados.duckdb"), read_only=True)
    n = dict(con.execute("SELECT tipo, COUNT(*) FROM territorio GROUP BY tipo").fetchall())
    assert n["pais"] == 1 and n["regiao"] == 5 and n["uf"] == 27 and n["municipio"] >= 5570
    assert con.execute("SELECT nome, pai FROM territorio WHERE codigo = '4205407'").fetchone() == ("Florianópolis", "42")
    assert con.execute("SELECT COUNT(*) FROM territorio WHERE tipo = 'municipio' AND populacao_2022 IS NULL").fetchone()[0] <= 1
    soma = con.execute("SELECT SUM(populacao_2022) FROM territorio WHERE tipo = 'uf'").fetchone()[0]
    assert soma == con.execute("SELECT populacao_2022 FROM territorio WHERE codigo = 'BR'").fetchone()[0]


COD_UF = {sigla: cod for cod, sigla in __import__("coleta").IBGE_UF.items()}


def _territorio_mini(d: Path):
    _csv(d / "territorio.csv", [
        {"codigo": "BR", "tipo": "pais", "nome": "Brasil", "sigla": "BR", "pai": "", "populacao_2022": "1"},
        *[{"codigo": str(i), "tipo": "regiao", "nome": n, "sigla": "", "pai": "BR", "populacao_2022": "1"}
          for i, n in enumerate(["Norte", "Nordeste", "Sudeste", "Sul", "Centro-Oeste"], 1)],
        *[{"codigo": COD_UF[s], "tipo": "uf", "nome": n, "sigla": s, "pai": r, "populacao_2022": ""}
          for s, n, r in (l.split(",") for l in UFS_MINI)],
        {"codigo": "4205407", "tipo": "municipio", "nome": "Florianópolis", "sigla": "", "pai": "42", "populacao_2022": "1"},
        {"codigo": "3550308", "tipo": "municipio", "nome": "São Paulo", "sigla": "", "pai": "35", "populacao_2022": "1"},
    ])


UFS_MINI = [f"{s},{n},{ {'Norte': '1', 'Nordeste': '2', 'Sudeste': '3', 'Sul': '4', 'Centro-Oeste': '5'}[r]}" for s, n, r in [
    ("AC", "Acre", "Norte"), ("AP", "Amapá", "Norte"), ("AM", "Amazonas", "Norte"), ("PA", "Pará", "Norte"), ("RO", "Rondônia", "Norte"),
    ("RR", "Roraima", "Norte"), ("TO", "Tocantins", "Norte"), ("AL", "Alagoas", "Nordeste"), ("BA", "Bahia", "Nordeste"), ("CE", "Ceará", "Nordeste"),
    ("MA", "Maranhão", "Nordeste"), ("PB", "Paraíba", "Nordeste"), ("PE", "Pernambuco", "Nordeste"), ("PI", "Piauí", "Nordeste"),
    ("RN", "Rio Grande do Norte", "Nordeste"), ("SE", "Sergipe", "Nordeste"), ("DF", "Distrito Federal", "Centro-Oeste"), ("GO", "Goiás", "Centro-Oeste"),
    ("MT", "Mato Grosso", "Centro-Oeste"), ("MS", "Mato Grosso do Sul", "Centro-Oeste"), ("ES", "Espírito Santo", "Sudeste"), ("MG", "Minas Gerais", "Sudeste"),
    ("RJ", "Rio de Janeiro", "Sudeste"), ("SP", "São Paulo", "Sudeste"), ("PR", "Paraná", "Sul"), ("RS", "Rio Grande do Sul", "Sul"), ("SC", "Santa Catarina", "Sul")]]


def test_codigo_municipio_pessoas_e_editoras(mini):  # CA-32.3
    """Código do município calculado por nome sem acento e caixa dentro da UF; exceção em municipio_casamento; nada muda em v_participacao."""
    _territorio_mini(mini)
    linhas = list(csv.DictReader((mini / "pessoa.csv").open(encoding="utf-8")))
    linhas[0]["municipio_nascimento"], linhas[1]["municipio_nascimento"] = "Mooca", "FLORIANOPOLIS"
    _csv(mini / "pessoa.csv", linhas)
    _csv(mini / "municipio_casamento.csv", [{"municipio": "Mooca", "uf": "SP", "codigo": "3550308", "observacao": "bairro de São Paulo"}])
    _build(mini)
    con = duckdb.connect(str(mini.parent / "t.duckdb"), read_only=True)
    assert dict(con.execute("SELECT * FROM v_pessoa_municipio").fetchall()) == {"a": "3550308", "b": "4205407"}
    assert dict(con.execute("SELECT * FROM v_editora_municipio").fetchall()) == {"ed": "3550308"}
    assert build.municipios_sem_codigo(con) == []


def test_build_falha_territorio(mini):  # CA-32.1, CA-32.2
    _territorio_mini(mini)
    _csv(mini / "municipio_casamento.csv", [{"municipio": "X", "uf": "SP", "codigo": "9999999", "observacao": "teste"}])
    with pytest.raises(build.BuildError, match="municipio_casamento"):
        _build(mini)
    (mini / "municipio_casamento.csv").unlink()
    linhas = [l for l in csv.DictReader((mini / "territorio.csv").open(encoding="utf-8")) if l["codigo"] != "42"]  # SC some
    _csv(mini / "territorio.csv", linhas)
    with pytest.raises(build.BuildError, match="27 UFs|nível acima|uf SC"):
        _build(mini)


def test_malha_municipal():  # CA-32.5
    con = duckdb.connect(str(RAIZ / "literadados.duckdb"), read_only=True)
    por_uf = {}
    for c, uf in con.execute("SELECT m.codigo, u.sigla FROM territorio m JOIN territorio u ON u.codigo = m.pai WHERE m.tipo = 'municipio'").fetchall():
        por_uf.setdefault(uf, set()).add(c)
    for uf, cods in por_uf.items():
        g = json.loads((RAIZ / "web" / "malha" / f"{uf}.json").read_text(encoding="utf-8"))
        malha = {f["properties"]["codigo"] for f in g["features"]}
        assert len(cods - malha) <= 1, uf  # município instalado depois da malha (Boa Esperança do Norte, MT)


# ---------- RF-33 Leitura (D39) ----------

def test_json_leitura_reconstroi_v_indicador():  # CA-33.5, CA-31.8
    """expandirLeitura (Node) sobre leitura.json + os arquivos de SC devolve as linhas de v_indicador (Brasil, regiões, UFs e SC)."""
    web = RAIZ / "web"
    J = json.loads((web / "leitura.json").read_text(encoding="utf-8"))
    extras = [{"uf": "SC", "municipios": json.loads((web / "leitura" / "municipios" / "SC.json").read_text(encoding="utf-8"))["municipios"],
               "valores": json.loads((web / "leitura" / p).read_text(encoding="utf-8"))["valores"]} for p in [f"{x}.json" for x in J["por_uf"] if x.endswith("/SC")]]
    import tempfile
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        (tmp / "x.json").write_text(json.dumps(extras), encoding="utf-8")
        (tmp / "t.mjs").write_text(
            f"import * as M from {json.dumps((web / 'metricas.js').as_uri())};\nimport {{ readFileSync }} from 'node:fs';\n"
            f"const J = JSON.parse(readFileSync({json.dumps(str(web / 'leitura.json'))}, 'utf8')), X = JSON.parse(readFileSync({json.dumps(str(tmp / 'x.json'))}, 'utf8'));\n"
            "console.log(JSON.stringify(M.expandirLeitura(J, X)));", encoding="utf-8")
        out = subprocess.run(["node", str(tmp / "t.mjs")], capture_output=True, text=True, check=True).stdout
    obtido = json.loads(out)
    con = duckdb.connect(str(RAIZ / "literadados.duckdb"), read_only=True)
    # observacao fica só no banco (Diadorim e dados abertos): no JSON pesaria sem o painel mostrar.
    esperado = build._linhas(con, "SELECT * EXCLUDE (observacao) FROM v_indicador WHERE territorio_tipo <> 'municipio' OR uf = 'SC'")
    chave = lambda l: (l["indicador"], l["territorio"], l["ano"], l["dimensao"], l["categoria"])
    obtido, esperado = sorted(obtido, key=chave), sorted(esperado, key=chave)
    assert len(obtido) == len(esperado) > 1000
    for o, e in zip(obtido, esperado):
        assert list(o) == list(e)
        for k in e:
            if k == "por_100mil" and e[k] is not None:
                assert abs(o[k] - e[k]) <= 0.011, (chave(e), k)
            elif isinstance(e[k], float):
                assert o[k] == pytest.approx(e[k]), (chave(e), k)
            else:
                assert o[k] == e[k], (chave(e), k)


def test_leitura_arquivos_menores_que_1mb():  # CA-31.8, RNF-06
    web = RAIZ / "web"
    for arq in [web / "leitura.json", *(web / "leitura").rglob("*.json")]:
        assert arq.stat().st_size < 1_000_000, arq.name


def _base_leitura(mini):
    _territorio_mini(mini)
    shutil.copy(RAIZ / "dados" / "indicador.csv", mini / "indicador.csv")
    shutil.copy(RAIZ / "dados" / "recorte.csv", mini / "recorte.csv")
    (mini / "indicador_valor").mkdir()
    base = {"indicador_id": "alfabetizacao", "territorio": "4205407", "ano": "2022", "dimensao": "total", "categoria": "total", "valor": "98.6",
            "numerador": "448", "denominador": "454", "amostra": "", "margem": "", "suprimido": "false", "fonte_url": "https://sidra.ibge.gov.br/tabela/9542"}
    return base


@pytest.mark.parametrize("muda, erro", [
    ({"fonte_url": ""}, "indicador_valor"),                                   # sem fonte
    ({"territorio": "9999999"}, "indicador_valor"),                           # território inexistente
    ({"valor": "130"}, "percentual fora"),                                    # percentual > 100
    ({"categoria": "outros"}, "indicador_valor"),                             # recorte fora do vocabulário
    ({"numerador": "", "denominador": ""}, "sem numerador"),                  # censo em % sem numerador e denominador
    ({"indicador_id": "leitores", "territorio": "BR", "numerador": "", "denominador": ""}, "sem amostra"),  # amostral sem amostra
    ({"indicador_id": "leitores", "amostra": "100"}, "mais fino"),             # Retratos não desce a município
])
def test_build_falha_indicador(mini, muda, erro):  # CA-33.1, CA-33.3
    linha = {**_base_leitura(mini), **muda}
    _csv(mini / "indicador_valor" / "x.csv", [linha])
    with pytest.raises(build.BuildError, match=erro):
        _build(mini)


def test_build_falha_indicador_chave_repetida_e_suprimido(mini):  # CA-33.1, CA-33.3
    base = _base_leitura(mini)
    _csv(mini / "indicador_valor" / "x.csv", [base, base])
    with pytest.raises(build.BuildError, match="indicador_valor"):
        _build(mini)
    _csv(mini / "indicador_valor" / "x.csv", [{**base, "valor": "", "numerador": "", "denominador": "", "suprimido": "true"}])
    _build(mini)  # suprimido sem valor é válido
    _csv(mini / "indicador_valor" / "x.csv", [{**base, "suprimido": "true"}])
    with pytest.raises(build.BuildError, match="indicador_valor"):
        _build(mini)  # suprimido com valor, não



def test_amostral_sem_amostra_so_com_motivo(mini):  # CA-33.1, CA-33.3, CA-33.9
    """Pesquisa amostral sem amostra passa só se `observacao` disser por que a fonte não publica (mercado do livro, PNAD)."""
    linha = {**_base_leitura(mini), "indicador_id": "leitores", "territorio": "BR", "numerador": "", "denominador": "", "observacao": "nota qualquer"}
    _csv(mini / "indicador_valor" / "x.csv", [linha])
    with pytest.raises(build.BuildError, match="sem amostra"):
        _build(mini)
    _csv(mini / "indicador_valor" / "x.csv", [{**linha, "observacao": "a fonte não publica o tamanho da amostra"}])
    _build(mini)


def test_indicadores_tem_tema_e_unidade_valida():  # CA-33.9, CA-33.10
    import csv as _c
    inds = list(_c.DictReader((RAIZ / "dados" / "indicador.csv").open(encoding="utf-8")))
    assert {i["tema"] for i in inds} == {"habitos", "alfabetizacao", "escola", "mercado", "bibliotecas"}
    assert {i["unidade"] for i in inds} <= {"percentual", "contagem", "media", "moeda", "pontuacao"}
    ids = {i["id"] for i in inds}
    assert {"analfabetismo_pnad", "inaf_proficiente", "saeb_lp_9ef", "pisa_leitura", "livros_exemplares_vendidos", "bibliotecas_publicas_snbp"} <= ids



def test_saeb_oficial():  # CA-33.9: planilhas do INEP, 2011 a 2025; município só na rede pública
    import csv as _c
    for etapa, br_2017, br_2025 in (("5ef", "214.54", "219.34"), ("9ef", "258.35", "262.17"), ("em", "267.61", "279.01")):
        ls = list(_c.DictReader((RAIZ / "dados" / "indicador_valor" / f"saeb_lp_{etapa}.csv").open(encoding="utf-8")))
        br = {l["ano"]: l["valor"] for l in ls if l["territorio"] == "BR" and l["dimensao"] == "total"}
        assert list(br) == ["2011", "2013", "2015", "2017", "2019", "2021", "2023", "2025"] and (br["2017"], br["2025"]) == (br_2017, br_2025)
        mun = [l for l in ls if len(l["territorio"]) == 7]
        assert {l["categoria"] for l in mun} == {"publica"} and len({l["territorio"] for l in mun}) > 5000
        assert all(100 < float(l["valor"]) < 400 for l in ls)

# ---------- RF-34 Mapeamento (D40) ----------
LIV = {"id": "livraria-a", "nome": "Livraria A", "municipio": "4205407", "tipo": "geral", "foco": "", "rede": "false", "endereco": "Rua X, 1", "bairro": "Centro",
       "lat": "-27.59", "lon": "-48.55", "site": "", "redes": "", "situacao": "ativa", "ano_abertura": "", "ano_encerramento": "", "fonte": "http://f", "verificado_em": "2026-11-20"}
CLU = {"id": "clube-a", "nome": "Clube A", "municipio": "4205407", "formato": "presencial", "periodicidade": "mensal", "foco": "", "aberto": "true", "organizacao": "Livraria A", "organizacao_tipo": "livraria", "ultimo_encontro": "2026-11-10",
       "local_tipo": "livraria", "livraria_id": "livraria-a", "local_nome": "", "bairro": "", "lat": "", "lon": "", "link": "http://c", "situacao": "ativa",
       "fonte": "http://f", "verificado_em": "2026-11-20"}


def _base_mapa(mini):
    _territorio_mini(mini)
    linhas = list(csv.DictReader((mini / "pessoa.csv").open(encoding="utf-8")))
    linhas[1]["municipio_nascimento"], linhas[1]["nascimento_fonte"] = "Florianópolis", "http://n"  # B nasceu em Florianópolis
    _csv(mini / "pessoa.csv", linhas)
    _csv(mini / "livraria.csv", [LIV])
    _csv(mini / "clube.csv", [CLU])
    _csv(mini / "pessoa_atuacao.csv", [{"pessoa_id": "a", "municipio": "4205407", "fonte": "http://f", "verificado_em": "2026-11-20"}])
    _csv(mini / "obra_mapeada.csv", [{"obra_id": "o1", "municipio": "4205407", "isbn": "", "ambientada": "true", "fonte": "http://f", "verificado_em": "2026-11-20"}])


def test_editora_traz_quem_so_publicou_no_cenario(mini):  # CA-29.1
    _base_mapa(mini)
    _csv(mini / "mapeamento_autoria.csv", [{"obra_id": "o3", "pessoa_id": "c", "papel": "autor"}, {"obra_id": "o1", "pessoa_id": "a", "papel": "autor"}])
    for arq, linha in (("pessoa.csv", {"id": "c", "nome": "C", "genero": "mulher", "raca": "sem_declaracao"}), ("obra.csv", {"id": "o3", "titulo": "O3", "editora_id": "ed"}),
                       ("obra_mapeada.csv", {"obra_id": "o3", "municipio": "4205407", "ambientada": "true", "fonte": "http://f", "verificado_em": "2026-11-20"})):
        linhas = list(csv.DictReader((mini / arq).open(encoding="utf-8")))
        _csv(mini / arq, [*linhas, {**dict.fromkeys(linhas[0], ""), **linha}])
    _build(mini)
    ed = next(e for e in json.loads((mini.parent / "t.json").read_text(encoding="utf-8"))["editoras"] if e["id"] == "ed")
    assert ed["cen"] == [["c", "C"]]  # "a" já aparece pelas indicações


def test_vinculos_derivados_e_json_do_mapeamento(mini):  # CA-34.3, CA-34.10, CA-34.12
    _base_mapa(mini)
    _build(mini)
    con = duckdb.connect(str(mini.parent / "t.duckdb"), read_only=True)
    v = set(con.execute("SELECT entidade, entidade_id, tipo FROM v_vinculo WHERE municipio = '4205407'").fetchall())
    assert {("pessoa", "b", "nascimento"), ("pessoa", "a", "atuacao"), ("obra", "o1", "autoria"), ("obra", "o2", "autoria"), ("obra", "o1", "ambientacao")} <= v
    pm = {r[0]: (r[1], r[2]) for r in con.execute("SELECT pessoa_id, nasceu, atua FROM v_pessoa_mapeada").fetchall()}
    assert pm == {"a": (False, True), "b": (True, False)}
    J = json.loads((mini.parent / "mapeamento" / "4205407.json").read_text(encoding="utf-8"))
    assert {p["id"] for p in J["pessoas"]} == {"a", "b"} and J["clubes"][0]["lat"] == -27.59  # clube na livraria herda o ponto dela
    # Só os campos que o painel mostra (CA-34.12): nada de campos internos ou de endereço de pessoa.
    assert set(J["pessoas"][0]) <= {"id", "nome", "genero", "genero_evidencia", "raca", "raca_fonte", "raca_trecho", "negra", "ano_nascimento", "nasceu", "atua",
                                    "atuacao_fonte", "nascimento_fonte", "nos_premios"}
    indice = json.loads((mini.parent / "mapeamento" / "indice.json").read_text(encoding="utf-8"))
    assert indice["pessoa"]["a"] == ["4205407"] and indice["municipios"] == {"4205407": "Florianópolis"}


@pytest.mark.parametrize("tabela, muda, erro", [
    ("clube", {"local_tipo": "casa", "livraria_id": "", "bairro": "Trindade"}, "clube"),      # casa com bairro (privacidade)
    ("clube", {"livraria_id": "inexistente"}, "clube"),                                       # livraria que não existe
    ("clube", {"link": ""}, "clube"),                                                         # sem canal público
    ("clube", {"local_tipo": "nao_informado", "formato": "nao_informado", "livraria_id": "", "bairro": "Centro"}, "clube"),  # local não informado com bairro
    ("livraria", {"tipo": "online"}, "livraria"),                                             # on-line com endereço
    ("livraria", {"fonte": ""}, "livraria"),                                                  # sem fonte
    ("livraria", {"verificado_em": ""}, "livraria"),                                          # sem data
    ("livraria", {"verificado_em": "2099-01-01"}, "futuro"),                                  # data no futuro
    ("livraria", {"tipo": "especializada"}, "livraria"),                                      # especializada sem foco
])
def test_build_falha_mapeamento(mini, tabela, muda, erro):  # CA-34.2, CA-34.4, CA-34.8
    _base_mapa(mini)
    _csv(mini / f"{tabela}.csv", [{**(LIV if tabela == "livraria" else CLU), **muda}])
    if tabela == "livraria" and "inexistente" not in str(muda):
        _csv(mini / "clube.csv", [{**CLU, "local_tipo": "biblioteca", "livraria_id": ""}])
    with pytest.raises(build.BuildError, match=erro):
        _build(mini)


# ---------- RF-35 Eventos (D41) ----------
EV = {"id": "ponte", "nome": "Ponte de Palavras", "tipo": "encontro", "municipio": "4205407", "organizador": "", "site": "", "redes": "", "ano_inicio": "2026",
      "fonte": "http://f", "verificado_em": "2026-11-20"}
ED = {"evento_id": "ponte", "numero": "1", "ano": "2026", "data_inicio": "2026-11-13", "data_fim": "2026-11-15", "municipio": "4205407", "local": "", "tema": "",
      "situacao": "realizada", "formato": "presencial", "publico": "", "publico_fonte": "", "fonte": "http://f", "verificado_em": "2026-11-20"}


def _base_eventos(mini, edicao=None):
    _territorio_mini(mini)
    _csv(mini / "evento.csv", [EV])
    _csv(mini / "evento_edicao.csv", [edicao or ED])
    _csv(mini / "evento_homenageado.csv", [{"evento_id": "ponte", "data_inicio": "2026-11-13", "nome": "A", "pessoa_id": "a"}])


def test_eventos_json_e_view(mini):  # CA-35.1, CA-35.2, CA-35.6
    _base_eventos(mini)
    _build(mini)
    con = duckdb.connect(str(mini.parent / "t.duckdb"), read_only=True)
    assert con.execute("SELECT evento_nome, municipio_nome, uf FROM v_evento_edicao").fetchone() == ("Ponte de Palavras", "Florianópolis", "SC")
    J = json.loads((mini.parent / "eventos.json").read_text(encoding="utf-8"))
    assert J["edicoes"][0]["inicio"] == "2026-11-13" and J["municipios"]["4205407"] == ["Florianópolis", "SC"] and J["homenageados"][0]["pessoa_id"] == "a"


@pytest.mark.parametrize("muda, erro", [
    ({"data_fim": "2026-11-10"}, "evento_edicao"),                        # fim antes do início
    ({"ano": "2025"}, "evento_edicao"),                                    # ano diferente do da data de início
    ({"fonte": ""}, "evento_edicao"),                                      # sem fonte
    ({"publico": "5000"}, "evento_edicao"),                                # público sem fonte
    ({"municipio": "9999999"}, "evento_edicao"),                           # município inexistente
    ({"situacao": "prevista", "data_fim": "2026-11-15", "verificado_em": "2026-11-20"}, "incoerente"),   # prevista com data passada
    ({"situacao": "realizada", "data_inicio": "2026-12-01", "data_fim": "2026-12-02", "ano": "2026"}, "incoerente"),  # realizada no futuro
])
def test_build_falha_evento(mini, muda, erro):  # CA-35.1, DB-10
    _base_eventos(mini, {**ED, **muda})
    if "data_inicio" in muda:
        (mini / "evento_homenageado.csv").unlink()
    with pytest.raises(build.BuildError, match=erro):
        _build(mini)


# ---------- RF-43 Concursos literários (D59) ----------
CO = {"id": "trovas", "nome": "Concurso de Trovas", "organizador": "Prefeitura", "tipo_organizador": "prefeitura", "municipio": "4205407", "site": "", "ano_inicio": "",
      "situacao": "ativo", "premio_id": "", "fonte": "http://f", "verificado_em": "2026-12-20"}
CE = {"concurso_id": "trovas", "ano": "2027", "numero": "2", "inicio": "2026-12-01", "fim": "2027-01-31", "prorrogado": "false", "generos": "trova ; conto", "obras": "inedita", "abrangencia": "municipio",
      "territorio": "4205407", "quem_pode": "", "idade_min": "", "idade_max": "", "publico": "", "taxa": "", "dinheiro": "", "premio_maior": "", "publicacao": "", "forma": "online", "edital": "", "resultado": "",
      "situacao": "anunciada", "fonte": "http://f", "verificado_em": "2026-12-20"}


def _base_concursos(mini, *edicoes, concurso=CO):
    _territorio_mini(mini)
    _csv(mini / "concurso.csv", [concurso])
    _csv(mini / "concurso_edicao.csv", list(edicoes) or [CE])


def test_concursos_json(mini):  # CA-43.1 a CA-43.3
    """Taxa que o edital não diz sai nula, e a que ele diz ser zero sai zero; o território vira UF para o filtro."""
    _base_concursos(mini, CE, {**CE, "ano": "2026", "numero": "1", "inicio": "", "fim": "2026-01-31", "taxa": "0", "abrangencia": "brasil", "territorio": ""})
    _build(mini)
    J = json.loads((mini.parent / "concursos.json").read_text(encoding="utf-8"))
    nova, velha = sorted(J["edicoes"], key=lambda e: e["fim"], reverse=True)
    assert nova.get("taxa") is None and velha["taxa"] == 0
    assert nova["generos"] == ["trova", "conto"] and nova["ufs"] == ["SC"] and not velha.get("ufs")
    assert J["lugares"]["4205407"] == ["Florianópolis", "SC"]


@pytest.mark.parametrize("muda, erro", [
    ({"fim": ""}, "concurso_edicao"),
    ({"fonte": ""}, "concurso_edicao"),
    ({"inicio": "2027-02-01"}, "concurso_edicao"),                        # fim antes da abertura
    ({"ano": "2026"}, "concurso_edicao"),                                  # ano diferente do do fim
    ({"generos": "haikai"}, "concurso_edicao"),                            # gênero fora do vocabulário
    ({"premio_maior": "500"}, "concurso_edicao"),                          # valor sem dizer que é em dinheiro
    ({"territorio": ""}, "concurso_edicao"),                               # só do município, sem dizer qual
    ({"territorio": "9999999"}, "território"),
    ({"fonte": "https://www.concursos-literarios.blogspot.com/x"}, "agregador"),  # CA-43.4
    ({"verificado_em": "2999-01-01"}, "futuro"),
])
def test_build_falha_concurso(mini, muda, erro):  # CA-43.2, CA-43.4
    _base_concursos(mini, {**CE, **muda})
    with pytest.raises(build.BuildError, match=erro):
        _build(mini)


def test_build_falha_edicao_de_concurso_repetida(mini):  # CA-43.2
    _base_concursos(mini, CE, {**CE, "fim": "2027-02-10"})
    with pytest.raises(build.BuildError, match="edição"):
        _build(mini)


def test_concursos_no_site():
    """CA-43.8, CA-43.10 e CA-43.12: vocabulário igual no banco e na tela, página de cada concurso sem dizer que está aberto, e prêmio e concurso ligados."""
    web = RAIZ / "web"
    js = re.search(r"GENEROS_CONCURSO = \{(.*?)\};", (web / "metricas.js").read_text(encoding="utf-8"), re.S).group(1)
    banco = re.search(r"generos\s+TEXT CHECK \(list_has_all\(\[(.*?)\]", (RAIZ / "schema.sql").read_text(encoding="utf-8")).group(1)
    import seo
    assert re.findall(r"(\w+):", js) == re.findall(r"'(\w+)'", banco) == list(seo.GENERO_CL)
    J = json.loads((web / "concursos.json").read_text(encoding="utf-8"))
    for c in J["concursos"]:
        txt = (web / "concursos" / c["id"] / "index.html").read_text(encoding="utf-8")
        corpo = re.search(r"<article.*?</article>", txt, re.S).group(0)
        assert not re.search(r"inscriç\w+ abert|\baberto", corpo.replace(c["nome"], ""), re.I), c["id"]
        assert f"/concursos.html#/concurso/{c['id']}" in corpo
        if c.get("premio_id"):
            assert f"/premios/{c['premio_id']}/" in corpo
            assert f"/concursos/{c['id']}/" in (web / "premios" / c["premio_id"] / "index.html").read_text(encoding="utf-8")


# ---------- RF-45 Clubes do livro (D61) ----------
def test_clubes_json(mini):  # CA-45.1 a CA-45.3, CA-45.8
    """Uma tabela só: o ciclo com data para acabar fica no Cenário e fora do módulo; o que a fonte não diz sai ausente; o on-line pode não ter cidade."""
    _base_mapa(mini)
    _csv(mini / "clube.csv", [CLU, {**CLU, "id": "ciclo", "nome": "Ciclo", "ciclo": "true", "ultimo_encontro": ""}, {**CLU, "id": "pago", "nome": "Pago", "gratuito": "false"},
                              {**CLU, "id": "rede-on", "nome": "Rede on", "municipio": "", "formato": "online", "local_tipo": "online", "livraria_id": ""},
                              {**CLU, "id": "velho", "nome": "Velho", "situacao": "incerta", "ultimo_encontro": "2024-01-01"}])
    _build(mini)
    web = mini.parent
    J = json.loads((web / "clubes.json").read_text(encoding="utf-8"))
    por = {c["id"]: c for c in J["clubes"]}
    assert set(por) == {"clube-a", "pago", "rede-on", "velho"} and por["velho"]["situacao"] == "incerta"
    assert "gratuito" not in por["clube-a"] and por["pago"]["gratuito"] is False and "municipio" not in por["rede-on"]
    assert por["clube-a"]["local_nome"] == "Livraria A" and "lat" not in por["clube-a"]
    assert J["lugares"] == {"4205407": ["Florianópolis", "SC"]} and J["cenario"] == ["4205407"]
    assert "ciclo" in {c["id"] for c in json.loads((web / "mapeamento" / "4205407.json").read_text(encoding="utf-8"))["clubes"]}
    assert ["clube-a", "Clube A"] in json.loads((web / "livrarias.json").read_text(encoding="utf-8"))["clubes"]["livraria-a"]
    busca = (web / "busca.json").read_text(encoding="utf-8")
    assert "/mapeamento.html#/clube/clube-a" in busca and "/clubes.html#/clube/rede-on" in busca
    assert "v_clube" in (web / "contexto-clubes.json").read_text(encoding="utf-8")


@pytest.mark.parametrize("muda, erro", [
    ({"fonte": ""}, "clube"),
    ({"verificado_em": "2999-01-01"}, "futuro"),
    ({"municipio": "9999999", "local_tipo": "biblioteca", "livraria_id": ""}, "clube"),
    ({"municipio": "", "local_tipo": "biblioteca", "livraria_id": ""}, "clube"),              # sem cidade, só on-line
    ({"ultimo_encontro": ""}, "sem encontro comprovado"),
    ({"ultimo_encontro": "2025-11-19"}, "sem encontro comprovado"),                            # mais de 12 meses antes da conferência
    ({"encerrado_em": "2026-01-01"}, "clube"),                                                 # ativo e encerrado
    ({"como_entrar": "ligue (48) 99999-1234"}, "telefone"),                                    # CA-45.4
    ({"como_entrar": "escreva para fulana@x.com"}, "e-mail"),
    ({"foco": "geral, mediação de Fulana"}, "media"),
    ({"link": "https://chat.whatsapp.com/abc"}, "grupo"),
    ({"organizacao_tipo": "bar"}, "clube"),
])
def test_build_falha_clube(mini, muda, erro):  # CA-45.2, CA-45.4
    _base_mapa(mini)
    _csv(mini / "clube.csv", [{**CLU, **muda}])
    with pytest.raises(build.BuildError, match=erro):
        _build(mini)


def test_build_falha_clube_repetido_na_cidade(mini):  # CA-45.2
    _base_mapa(mini)
    _csv(mini / "clube.csv", [CLU, {**CLU, "id": "outro", "nome": "CLUBE Á"}])
    with pytest.raises(build.BuildError, match="repetido"):
        _build(mini)


def test_clubes_no_site():
    """CA-45.8, CA-45.10: vocabulário igual no banco e na tela; cada clube tem um endereço estático só."""
    web, sql, js = RAIZ / "web", (RAIZ / "schema.sql").read_text(encoding="utf-8"), (RAIZ / "web" / "metricas.js").read_text(encoding="utf-8")
    for nome, col in (("FORMATOS_CLUBE", "formato  "), ("ORGS_CLUBE", "organizacao_tipo"), ("LOCAIS_CLUBE", "local_tipo  ")):
        tela = re.findall(r"(\w+): \"", re.search(nome + r" = \{(.*?)\};", js, re.S).group(1))
        banco = re.findall(r"'(\w+)'", re.search(r"CREATE TABLE clube.*?" + col + r"[^\n]*?IN \((.*?)\)\)", sql, re.S).group(1))
        assert set(tela) == set(banco), nome
    J = json.loads((web / "clubes.json").read_text(encoding="utf-8"))
    for c in J["clubes"]:
        pag, fora = web / "clubes" / c["id"] / "index.html", web / "mapeamento" / "florianopolis" / "clubes" / c["id"] / "index.html"
        assert (fora if c.get("municipio") in J["cenario"] else pag).exists() and not (pag.exists() and fora.exists()), c["id"]
        if pag.exists():
            corpo = re.search(r"<article.*?</article>", pag.read_text(encoding="utf-8"), re.S).group(0)
            assert f"/clubes.html#/clube/{c['id']}" in corpo and ("gratuit" in corpo or not c.get("gratuito"))


def test_rodape_igual_em_todas_as_paginas():  # CA-31.11
    """O rodapé é o mesmo em toda página: Literadados e o crédito de quem desenvolveu."""
    import seo
    web = RAIZ / "web"
    for arq in [*seo.PAGINAS_CABECALHO, "premios/index.html", "pessoas/index.html", "eventos/index.html"]:
        txt = (web / arq).read_text(encoding="utf-8")
        assert re.search(r'<footer class="rodape">.*?</footer>', txt, re.S).group(0) == seo.RODAPE, arq
    assert "gustavosimas.com" in seo.RODAPE and "Método" not in seo.RODAPE


# ---------- módulo Editoras (RF-38, D49) ----------
WD = {"wikidata": "Q1", "editora_id": "", "nome": "Só Wikidata", "municipio": "4205407", "uf": "SC", "ano_fundacao": "1990", "ano_encerramento": "", "site": "http://x"}


def _base_editoras(mini, linhas):
    _territorio_mini(mini)
    _csv(mini / "editora.csv", [{"id": "ed", "nome": "Ed", "grupo": "", "municipio_sede": "São Paulo", "uf_sede": "SP"},
                                {"id": "fora", "nome": "Fora", "grupo": "", "municipio_sede": "Lisboa", "uf_sede": "EX"},
                                {"id": "quem", "nome": "Quem (país não informado)", "grupo": "", "municipio_sede": "", "uf_sede": ""}])
    _csv(mini / "editora_wikidata.csv", linhas)


def test_editoras_json(mini):  # CA-38.1, CA-38.2, CA-38.7
    _base_editoras(mini, [WD, {**WD, "wikidata": "Q2", "editora_id": "ed", "nome": "Ed no Wikidata", "ano_fundacao": "1950"}])
    _build(mini)
    web = mini.parent
    J = json.loads((web / "editoras.json").read_text(encoding="utf-8"))
    por = {e["nome"]: e for e in J["editoras"]}
    assert set(por) == {"Ed", "Só Wikidata"} and J["fora"] == 2  # estrangeira e sem país ficam fora; a que está nas duas fontes não repete
    assert (por["Ed"]["uf"], por["Ed"]["ini"], por["Ed"]["wd"], por["Ed"]["ind"], por["Ed"]["pre"], por["Ed"]["ven"]) == ("SP", 1950, "Q2", 2, 1, 1)  # a sede da base vence
    assert por["Só Wikidata"]["mun"] == "4205407" and "id" not in por["Só Wikidata"] and "ind" not in por["Só Wikidata"]
    assert f"/editoras.html#/editora/{WD['wikidata']}" in (web / "busca.json").read_text(encoding="utf-8")
    ctx = json.loads((web / "contexto-editoras.json").read_text(encoding="utf-8"))
    assert "v_editora_brasil" in json.dumps(ctx, ensure_ascii=False)


@pytest.mark.parametrize("muda, erro", [
    ({"ano_encerramento": "1980"}, "editora_wikidata"),   # fecha antes de abrir
    ({"ano_fundacao": "2099"}, "ano no futuro"),
    ({"site": "x.com"}, "editora_wikidata"),
    ({"municipio": "9999999"}, "editora_wikidata"),
    ({"uf": "SP"}, "UF diferente"),                        # município de SC
    ({"editora_id": "nao-existe"}, "editora_wikidata"),
])
def test_build_falha_editora_wikidata(mini, muda, erro):  # CA-38.1
    _base_editoras(mini, [{**WD, **muda}])
    with pytest.raises(build.BuildError, match=erro):
        _build(mini)


def test_editoras_iguais_ao_ranking_e_sem_lista_do_snel(tmp_path):  # CA-38.2, CA-38.8
    import seo
    build.build(RAIZ / "dados", tmp_path / "e.duckdb", tmp_path / "dados.json")
    con = duckdb.connect(str(tmp_path / "e.duckdb"), read_only=True)
    _, cont, _ = seo.ranking_editoras(seo.Base(con))
    eds = {i: (n, p, v) for i, n, p, v in con.execute("SELECT editora_id, indicacoes, premiadas, vencedoras FROM v_editora_brasil WHERE indicacoes > 0").fetchall()}
    for i, v in eds.items():
        assert v == (cont[i]["indicacoes"], cont[i]["premiadas"], cont[i]["vencedoras"]), i
    enr = {r["id"]: r for r in csv.DictReader((RAIZ / "dados/coleta/editoras_enriquecidas.csv").open(encoding="utf-8"))}
    snel = [r for r in enr.values() if "Guia de Editoras do SNEL" in (r["observacao"] or "")]
    ids = {r[0] for r in con.execute("SELECT id FROM editora").fetchall()}
    assert len(snel) == 47 and all("snel.org.br" in r["fonte"] and (r["canonico"] or r["id"]) in ids for r in snel)


def test_icones_dos_blocos():  # CA-19.13
    """Todo bloco de número e todo cartão de Sobre tem ícone conhecido; os ícones de módulo são os mesmos do cabeçalho."""
    import seo
    web = RAIZ / "web"
    ui = (web / "ui.js").read_text(encoding="utf-8")
    parte = lambda nome: re.search(rf"export const {nome} = \{{(.*?)\n\}};", ui, re.S).group(1)
    icones = dict(re.findall(r'(\w+): "(M[^"]+)"', parte("ICONES")))
    rotulos = dict(re.findall(r'"([^"]+)": "(\w+)"', parte("ICONE_DO_ROTULO")))
    assert set(rotulos.values()) <= set(icones)
    for pag, nome in {"premios.html": "trofeu", "concursos.html": "lapis", "eventos.html": "calendario", "editoras.html": "predio", "livrarias.html": "loja", "clubes.html": "fala", "leitura.html": "livro", "mapeamento.html": "local"}.items():
        assert icones[nome] == seo.ICONES_MODULO[pag], pag
    usados = {r for p in web.glob("*.js") for r in re.findall(r'cartaoKpi\("([^"]+)"', p.read_text(encoding="utf-8"))}
    usados |= set(re.findall(r'data-titulo="([^"]+)"', (web / "sobre.html").read_text(encoding="utf-8")))
    assert len(usados) > 20 and usados <= set(rotulos), usados - set(rotulos)


# ---------- RF-39: aba Livros da Leitura ----------

def test_livros_json(mini):  # CA-39.3, CA-39.4, CA-39.8, CA-39.9
    _csv(mini / "obra.csv", [{"id": "o1", "titulo": "O1", "editora_id": "ed", "ano_publicacao": "2015"},
                             {"id": "o2", "titulo": "O2", "editora_id": "ed", "ano_publicacao": ""}])
    _csv(mini / "obra_ano.csv", [{"obra_id": "o2", "ano": "2014", "fonte": "open_library", "pagina": "https://openlibrary.org/works/OL9W"}])
    _csv(mini / "obra_audiolivro.csv", [{"obra_id": "o1", "plataforma": "Audible", "url": "https://www.audible.com.br/pd/x", "conferido_em": "2026-12-18"}])
    _build(mini)
    web = mini.parent
    J = json.loads((web / "livros.json").read_text(encoding="utf-8"))
    o = {x[0]: x for x in J["obras"]}
    assert J["premios"] == [["jabuti", "Prêmio Jabuti"]] and J["categorias"] == ["Contos"]
    assert o["o1"][2:5] == [2015, None, "ed"] and o["o1"][5] == ["a"] and o["o1"][6] == [[0, 2016, 0, 1]]  # ano da lista, sem fonte coletada
    assert o["o2"][2:4] == [2014, "ol:OL9W"] and o["o2"][6] == [[0, 2016, 0, 0]]                          # ano coletado, com a página
    assert J["pessoas"]["a"] == ["A", "mulher", 0, "SP"] and J["editoras"]["ed"] == ["Ed", None, "SP"]
    assert J["audio"] == {"o1": [["Audible", "https://www.audible.com.br/pd/x"]]} and J["regioes"]["SC"] == "Sul"
    assert "/leitura.html?aba=livros" in (web / "busca.json").read_text(encoding="utf-8")


@pytest.mark.parametrize("tabela, linha, erro", [
    ("obra_ano", {"obra_id": "o1", "ano": "2999", "fonte": "open_library", "pagina": "https://openlibrary.org/works/OL9W"}, "no futuro"),
    ("obra_ano", {"obra_id": "o1", "ano": "1400", "fonte": "open_library", "pagina": "https://openlibrary.org/works/OL9W"}, "obra_ano"),
    ("obra_ano", {"obra_id": "o1", "ano": "2010", "fonte": "open_library", "pagina": ""}, "obra_ano"),          # ano sem fonte
    ("obra_audiolivro", {"obra_id": "o1", "plataforma": "X", "url": "http://x", "conferido_em": "2026-12-18"}, "obra_audiolivro"),
    ("obra_audiolivro", {"obra_id": "nao-existe", "plataforma": "X", "url": "https://x", "conferido_em": "2026-12-18"}, "obra_audiolivro"),
])
def test_build_falha_ano_e_audiolivro(mini, tabela, linha, erro):  # CA-39.4, CA-39.8, DB-16
    _csv(mini / f"{tabela}.csv", [linha])
    with pytest.raises(build.BuildError, match=erro):
        _build(mini)


def test_terra_da_costa():  # CA-34.9
    """Vias de costa viram terra firme: ilha fechada e continente fechado pelo oeste; no mapa, pontos do cadastro em terra e a baía no mar."""
    import coleta

    def dentro(x, y, g):
        n = 0
        for (anel,) in g["coordinates"]:
            for (x0, y0), (x1, y1) in zip(anel, anel[1:]):
                n += (y0 > y) != (y1 > y) and x < (x1 - x0) * (y - y0) / (y1 - y0) + x0
        return n % 2 == 1

    g = coleta.terra_da_costa([[(0, 1), (0, 2)], [(0, 0), (0, 1)], [(2, 0), (3, 0), (3, 1)], [(3, 1), (2, 1), (2, 0)]])
    assert len(g["coordinates"]) == 2 and dentro(-0.5, 1, g) and dentro(2.5, 0.5, g) and not dentro(1, 1, g)
    web = RAIZ / "web"
    terra = json.loads((web / "malha" / "4205407.json").read_text(encoding="utf-8"))["terra"]["geometry"]
    assert not dentro(-48.58, -27.50, terra) and not dentro(-48.57, -27.68, terra)  # baías norte e sul
    M = json.loads((web / "mapeamento" / "4205407.json").read_text(encoding="utf-8"))
    pontos = [p for p in M["livrarias"] + M["clubes"] if p.get("lat") is not None]
    assert pontos and all(dentro(p["lon"], p["lat"], terra) for p in pontos)


# ---------- RF-40 Livrarias do Brasil (D52) ----------
def test_livraria_de_outra_cidade_nao_mexe_no_cenario(mini):  # CA-40.1, CA-40.2, CA-40.9, CA-40.13
    _base_mapa(mini)
    _build(mini)
    pasta = mini.parent / "mapeamento"
    ler = lambda: {p.name: {k: v for k, v in json.loads(p.read_text(encoding="utf-8")).items() if k != "gerado_em"} for p in pasta.glob("*.json")}
    antes = ler()
    fora = next(r["codigo"] for r in csv.DictReader((mini / "territorio.csv").open(encoding="utf-8")) if r["tipo"] == "municipio" and r["codigo"] != "4205407")
    _csv(mini / "livraria.csv", [LIV, {**LIV, "id": "livraria-b", "nome": "Livraria B", "municipio": fora, "rede": "true", "situacao": "incerta"}])
    _build(mini)
    assert ler() == antes and not (pasta / f"{fora}.json").exists()
    J = json.loads((mini.parent / "livrarias.json").read_text(encoding="utf-8"))
    assert {l["id"]: l["mun"] for l in J["livrarias"]} == {"livraria-a": "4205407", "livraria-b": fora}
    assert set(J["municipios"]) == {"4205407", fora} and not any(m.get("conf") for m in J["municipios"].values())  # com livraria e sem percorrer: parcial
    busca = (mini.parent / "busca.json").read_text(encoding="utf-8")
    assert "mapeamento.html#/livraria/livraria-a" in busca and "livrarias.html#/livraria/livraria-b" in busca and "mapeamento.html#/livraria/livraria-b" not in busca


@pytest.mark.parametrize("muda", [{"conferido_em": ""}, {"candidatas": ""}, {"conferido_em": "2099-01-01"}, {"descartadas": "9"}])
def test_cidade_conferida_exige_data_e_candidatas_decididas(mini, muda):  # CA-40.2
    _base_mapa(mini)
    _csv(mini / "livraria.csv", [{**LIV, "verificado_em": date.today().isoformat()}])  # DB-20: data fixa venceria
    boa = {"municipio": "4205407", "candidatas": "3", "descartadas": "1", "sem_sinal": "1", "conferido_em": "2026-12-01", "observacao": ""}  # 3 = 1 livraria + 1 + 1
    _csv(mini / "livraria_cidade.csv", [boa])
    _build(mini)
    assert json.loads((mini.parent / "livrarias.json").read_text(encoding="utf-8"))["municipios"]["4205407"]["conf"]
    _csv(mini / "livraria_cidade.csv", [{**boa, **muda}])
    with pytest.raises((build.BuildError, duckdb.Error)):
        _build(mini)


def test_cidade_percorrida_volta_a_parcial_quando_a_conferencia_vence(mini):  # DB-20
    _base_mapa(mini)
    hoje, velha = date.today().isoformat(), "2020-01-01"
    _csv(mini / "livraria_cidade.csv", [{"municipio": "4205407", "candidatas": "2", "descartadas": "0", "sem_sinal": "0", "conferido_em": hoje, "observacao": ""}])
    for segunda, estado in ((hoje, "conferida"), (velha, "parcial")):  # metade vencida ainda vale; mais da metade, não
        _csv(mini / "livraria.csv", [{**LIV, "verificado_em": velha}, {**LIV, "id": "outra", "nome": "Outra", "verificado_em": segunda}])
        _build(mini)
        m = json.loads((mini.parent / "livrarias.json").read_text(encoding="utf-8"))["municipios"]["4205407"]
        assert ("conf" in m) == ("cand" in m) == (estado == "conferida")
        con = duckdb.connect(str(mini.parent / "t.duckdb"), read_only=True)
        assert con.execute("SELECT estado FROM v_livraria_cidade").fetchall() == [(estado,)]
        con.close()


def test_livrarias_json_publicado():  # CA-40.4, RNF-01
    arq = RAIZ / "web" / "livrarias.json"
    J = json.loads(arq.read_text(encoding="utf-8"))
    assert arq.stat().st_size < 1_000_000 and len(J["livrarias"]) == len({l["id"] for l in J["livrarias"]}) > 250
    assert all(l["fonte"].startswith("http") and l["ver"] for l in J["livrarias"])
    assert {l["mun"] for l in J["livrarias"]} == set(J["municipios"])
    # As candidatas do CNPJ, que trazem nome de pessoa, nunca entram no repositório.
    assert not [p.name for p in (RAIZ / "dados").rglob("*.csv") if p.read_text(encoding="utf-8").startswith("pista,")]


def test_cobertura_por_modulo_e_contato():  # CA-13.1, CA-13.2, CA-18.1
    """Sobre: os seis módulos com números, fontes de todos eles, e o formulário antes do e-mail."""
    web = RAIZ / "web"
    F = json.loads((web / "fontes.json").read_text(encoding="utf-8"))
    assert [m["modulo"] for m in F["modulos"]] == ["Prêmios", "Concursos literários", "Eventos", "Editoras", "Livrarias", "Clubes do livro", "Leitura", "Cenário de Florianópolis"]
    assert all(all(n > 0 for n in m["registros"].values()) for m in F["modulos"])
    assert set(F["ausentes"].values()) <= {"nao_atribuido", "sem_edicao", "aguardando_resultado"}
    assert {"flip.org.br", "premiojabuti.com.br"} <= {f["dominio"] for f in F["fontes"]}
    h = (web / "sobre.html").read_text(encoding="utf-8")
    bloco = h[h.index('id="contribuir"'):]
    assert bloco.index("#sugerir") < bloco.index("mailto:contato@guma.digital")
    for arq in [*web.glob("*.html"), *web.glob("*.js"), RAIZ / "seo.py", RAIZ / "worker" / "index.js"]:
        assert "contato@gustavosimas.com" not in arq.read_text(encoding="utf-8"), arq.name


# ---------- perfil de município em qualquer página (RF-41) ----------
def test_todo_municipio_tem_perfil():
    """CA-41.1: os arquivos por UF que a janela lê cobrem a tabela territorio inteira, no arquivo da UF do código."""
    web = RAIZ / "web"
    vistos = {}
    for arq in (web / "leitura" / "municipios").glob("*.json"):
        J = json.loads(arq.read_text(encoding="utf-8"))
        vistos |= {c: arq.stem for c, *_ in J["municipios"]}
    with open(RAIZ / "dados" / "territorio.csv", encoding="utf-8") as f:
        terr = list(csv.DictReader(f))
    sigla = {t["codigo"]: t["sigla"] for t in terr if t["tipo"] == "uf"}
    assert vistos == {t["codigo"]: sigla[t["codigo"][:2]] for t in terr if t["tipo"] == "municipio"} and len(vistos) > 5500
    sedes = json.loads((web / "editora-municipio.json").read_text(encoding="utf-8"))
    assert sedes and set(sedes.values()) <= set(vistos)


def test_nome_de_municipio_abre_o_perfil_nas_paginas_estaticas():
    """CA-41.3 e CA-41.4: nas páginas geradas, o município vem num link com o código, e o link com página própria continua levando a ela."""
    web, ler = RAIZ / "web", lambda *p: (RAIZ / "web").joinpath(*p, "index.html").read_text(encoding="utf-8")
    link = 'href="/leitura.html#/municipio/{}"'
    assert link.format("2611606") in ler("livrarias", "pe", "recife")
    assert '<a class="mun" href="/livrarias/pe/recife/" data-municipio="2611606"' in ler("livrarias")
    assert link.format("4205407") in ler("mapeamento", "florianopolis")
    for ev in json.loads((web / "eventos.json").read_text(encoding="utf-8"))["eventos"]:
        assert link.format(ev["municipio"]) in ler("eventos", ev["id"]), ev["id"]
    cods = json.loads((web / "pessoa-municipio.json").read_text(encoding="utf-8"))
    com_pagina = [p for p in cods if (web / "pessoas" / p / "index.html").exists()]
    assert len(com_pagina) > 500 and all(link.format(cods[p]) in ler("pessoas", p) for p in com_pagina)
    # Toda página carrega a busca, e a busca carrega a janela: nenhum script novo por página (D53).
    assert 'from "./municipio.js"' in (web / "busca.js").read_text(encoding="utf-8")
    assert all("busca.js" in p.read_text(encoding="utf-8") or "app.js" in p.read_text(encoding="utf-8") or any(
        f'src="{m}.js"' in p.read_text(encoding="utf-8") for m in ("leitura", "eventos", "editoras-painel", "livrarias", "mapeamento", "concursos", "clubes", "sobre")) for p in web.glob("*.html") if p.name != "metodo.html")


def test_diadorim_conhece_a_tabela_de_municipios():
    """CA-41.3: a regra do link de município pede o código à tabela territorio; todo módulo tem de carregá-la e mostrar as colunas."""
    arqs = sorted((RAIZ / "web").glob("contexto-*.json"))
    assert len(arqs) == 10
    for arq in arqs:
        J = json.loads(arq.read_text(encoding="utf-8"))
        assert "territorio" in J["tabelas"] and "CREATE TABLE territorio (" in J["sistema"], arq.name


# ---------- RF-42: autores do acervo da UFSC ----------

UFSC = {"id": "Fulana", "nome": "Fulana", "genero": "mulher", "ano_nascimento": "1850", "ano_morte": "1900", "municipio": "4205407", "uf": "SC", "obras": "3",
        "url": "https://literaturabrasileira.ufsc.br/autores/?id=1", "pessoa_id": "", "consultado_em": "2026-12-22"}


def test_autor_ufsc_sai_a_parte_e_nao_muda_o_resto(mini):  # CA-42.1, CA-42.6, CA-42.7, CA-42.8, CA-42.11
    _base_mapa(mini)
    web = mini.parent
    fora = {"gerado_em"}
    tirar = lambda j: {k: v for k, v in j.items() if k not in fora} if isinstance(j, dict) else j
    ler_tudo = lambda: {str(a.relative_to(web)): tirar(json.loads(a.read_text(encoding="utf-8"))) for a in web.rglob("*.json") if "autores-ufsc" not in a.parts and "api" not in a.parts}
    _build(mini)
    antes = ler_tudo()
    assert len(list((web / "autores-ufsc").glob("??.json"))) == 27  # sem dado, os arquivos existem do mesmo jeito
    _csv(mini / "autor_ufsc.csv", [UFSC, {**UFSC, "id": "B", "nome": "B", "pessoa_id": "b", "obras": "1"}, {**UFSC, "id": "SoUF", "nome": "Só Estado", "municipio": "", "ano_morte": "",
                                                                                                                       "url": "https://dados.literaturabrasileira.ufsc.br/resource/S%C3%B3_Estado"},
                                      {**UFSC, "id": "Sem", "nome": "Sem Lugar", "municipio": "", "uf": "", "url": "https://dados.literaturabrasileira.ufsc.br/resource/Outro_(poeta)"}])
    _build(mini)
    assert ler_tudo() == antes
    sc = json.loads((web / "autores-ufsc" / "SC.json").read_text(encoding="utf-8"))
    assert sc["consultado_em"] == "2026-12-22" and [x[0] for x in sc["municipios"]["4205407"]] == ["B", "Fulana"]
    assert sc["so_estado"] == 1  # CA-42.9
    assert json.loads((web / "autores-ufsc" / "busca.json").read_text(encoding="utf-8")) == {"l": ["Florianópolis (SC)", "Santa Catarina"], "e": [  # CA-42.10: sem quem já tem perfil
        ["Fulana", 1, 1850, 1900, 0], ["Sem Lugar", "Outro_(poeta)", 1850, 1900, -1], ["Só Estado", 0, 1850, 0, 1]]}
    assert json.loads((web / "autores-ufsc" / "pessoas.json").read_text(encoding="utf-8")) == {"b": [1, UFSC["url"]]}
    assert "1 obra na Biblioteca Digital da UFSC" in (web / "pessoas" / "b" / "index.html").read_text(encoding="utf-8")


@pytest.mark.parametrize("muda", [{"url": ""}, {"url": "https://outro.com/x"}, {"consultado_em": ""}, {"consultado_em": "2099-01-01"}, {"municipio": "9999999"},
                                  {"uf": "SP"}, {"municipio": "42"}, {"pessoa_id": "nao-existe"}, {"obras": "0"}, {"ano_morte": "1840"}, {"ano_nascimento": "1700"}])
def test_build_falha_autor_ufsc(mini, muda):  # CA-42.1, CA-42.2, CA-42.4
    _territorio_mini(mini)
    _csv(mini / "autor_ufsc.csv", [{**UFSC, **muda}])
    with pytest.raises(build.BuildError, match="autor_ufsc"):
        _build(mini)


AUTOR_WD = {"id": "Q1", "nome": "Ana Poeta", "genero": "mulher", "ano_nascimento": "1950", "ano_morte": "", "municipio": "4205407", "uf": "SC", "generos_literarios": "poesia|conto",
      "url": "https://pt.wikipedia.org/wiki/Ana_Poeta", "entrada": "direta", "consultado_em": "2026-12-24"}


def test_autor_wikidata_entra_na_lista_e_na_busca_sem_mudar_o_resto(mini):  # CA-46.5, CA-46.8, CA-46.9, CA-46.11
    _base_mapa(mini)
    web = mini.parent
    tirar = lambda j: {k: v for k, v in j.items() if k != "gerado_em"} if isinstance(j, dict) else j
    ler_tudo = lambda: {str(a.relative_to(web)): tirar(json.loads(a.read_text(encoding="utf-8"))) for a in web.rglob("*.json") if "autores-ufsc" not in a.parts}
    _csv(mini / "autor_ufsc.csv", [UFSC])
    _build(mini)
    antes = ler_tudo()
    _csv(mini / "autor_wikidata.csv", [AUTOR_WD, {**AUTOR_WD, "id": "Q2", "nome": "Zé", "municipio": "", "uf": "", "generos_literarios": "", "url": "https://www.wikidata.org/wiki/Q2"}])
    _build(mini)
    assert ler_tudo() == antes
    sc = json.loads((web / "autores-ufsc" / "SC.json").read_text(encoding="utf-8"))
    assert sc["municipios"]["4205407"] == [["Ana Poeta", 1950, None, None, AUTOR_WD["url"], None, "poesia|conto"], ["Fulana", 1850, 1900, 3, UFSC["url"], None]] and sc["so_estado"] == 0
    assert json.loads((web / "autores-ufsc" / "busca.json").read_text(encoding="utf-8"))["e"] == [
        ["Fulana", 1, 1850, 1900, 0], ["Ana Poeta", AUTOR_WD["url"], 1950, 0, 0], ["Zé", "https://www.wikidata.org/wiki/Q2", 1950, 0, -1]]
    lista = (web / "pessoas" / "index.html").read_text(encoding="utf-8")  # CA-47.2
    for url, nome, nota in [(AUTOR_WD["url"], "Ana Poeta", "nasc. 1950 · SC · Wikipédia ↗"), (UFSC["url"], "Fulana", "1850–1900 · SC · UFSC ↗"), ("https://www.wikidata.org/wiki/Q2", "Zé", "nasc. 1950 · Wikidata ↗")]:
        assert f'<li><a href="{url}">{nome}</a> <small>{nota}</small></li>' in lista.replace("\u00a0", " ")


@pytest.mark.parametrize("muda", [{"id": "1"}, {"url": "https://outro.com/x"}, {"entrada": "x"}, {"consultado_em": "2099-01-01"}, {"municipio": "9999999"}, {"uf": "SP"}, {"ano_nascimento": "2012"}, {"ano_morte": "1940"}])
def test_build_falha_autor_wikidata(mini, muda):  # CA-46.3, CA-46.5
    _territorio_mini(mini)
    _csv(mini / "autor_wikidata.csv", [{**AUTOR_WD, **muda}])
    with pytest.raises(build.BuildError, match="autor_wikidata"):
        _build(mini)


def test_build_falha_autor_ufsc_pessoa_repetida(mini):  # CA-42.1
    _territorio_mini(mini)
    _csv(mini / "autor_ufsc.csv", [{**UFSC, "pessoa_id": "a"}, {**UFSC, "id": "Outra", "pessoa_id": "a"}])
    with pytest.raises(build.BuildError, match="autor_ufsc"):
        _build(mini)
