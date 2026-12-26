# Coleta de capas (spec RF-24): só aceita capa com título e sobrenome de autor batendo.
import coleta


def test_sobrenome_pula_sufixos_e_observacoes():
    assert coleta.sobrenome("Itamar Vieira Junior") == "vieira"
    assert coleta.sobrenome("Patrícia Melo (coautora de Mistério em Queluz)") == "melo"
    assert coleta.sobrenome("Conceição Evaristo") == "evaristo"


def test_casa_capa_exige_titulo_e_autor():
    assert coleta.casa_capa("Torto Arado", ["vieira"], "Torto arado", ["Itamar Vieira Junior"])
    assert coleta.casa_capa("O avesso da pele", ["tenorio"], "O avesso da pele romance", ["Jeferson Tenório"])
    assert not coleta.casa_capa("Torto Arado", ["vieira"], "Torto Arado", ["Outra Pessoa"])  # autor diferente
    assert not coleta.casa_capa("Arado", ["vieira"], "Torto Arado", ["Itamar Vieira"])  # título diferente
    assert not coleta.casa_capa("Contos", ["silva"], "", ["Ana Silva"])


# ---------- casamento entre prêmios (CA-26.5, design D31) ----------
import csv
import io
import json

import pytest

LISTA = ["ano", "nome_original", "titulo", "autores", "ilustradores", "organizadores", "editora", "lista_curta", "colocacao", "fonte_1", "fonte_2", "observacao"]


def _csv(p, campos, linhas):
    p.parent.mkdir(parents=True, exist_ok=True)
    with p.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=campos)
        w.writeheader()
        w.writerows(linhas)


def _ler(p):
    return list(csv.DictReader(p.open(encoding="utf-8"))) if p.exists() else []


def _livro(titulo, autores, organizadores=""):
    return {"ano": "2016", "nome_original": "Romance", "titulo": titulo, "autores": autores, "ilustradores": "", "organizadores": organizadores,
            "editora": "Ed", "lista_curta": "", "colocacao": "", "fonte_1": "http://x", "fonte_2": "", "observacao": ""}


@pytest.fixture
def bruto(tmp_path, monkeypatch):
    """Dois prêmios: o Jabuti (padrão) e o 'outro', que chega depois. Na base já há Beatriz Souza com QID."""
    dados, b = tmp_path / "dados", tmp_path / "dados" / "coleta"
    monkeypatch.setattr(coleta, "DADOS", dados)
    monkeypatch.setattr(coleta, "BRUTO", b)
    _csv(dados / "premio.csv", ["id", "nome", "organizador", "ano_inicio", "abrangencia", "fonte"],
         [{"id": "outro", "nome": "Outro", "organizador": "X", "ano_inicio": "2003", "abrangencia": "lusofono", "fonte": "http://x"},
          {"id": "jabuti", "nome": "Prêmio Jabuti", "organizador": "CBL", "ano_inicio": "1959", "abrangencia": "nacional", "fonte": "http://x"}])
    _csv(dados / "pessoa.csv", coleta.CAMPOS["pessoa"], [{"id": "beatriz-souza", "nome": "Beatriz Souza", "wikidata": "Q1", "genero": "mulher",
                                                          "genero_fonte": "http://x", "raca": "sem_declaracao"}])
    for p in ("jabuti", "outro"):
        _csv(b / p / "edicoes.csv", ["ano", "regime", "fonte"], [{"ano": "2016", "regime": "r", "fonte": "http://x"}])
        _csv(b / p / "categorias_edicao.csv", ["ano", "nome_original", "categoria", "vagas_lista", "vagas_curta", "vagas_premio", "fonte"],
             [{"ano": "2016", "nome_original": "Romance", "categoria": "Romance", "vagas_lista": "", "vagas_curta": "", "vagas_premio": "0", "fonte": "http://x"}])
    _csv(b / "jabuti" / "lista_2016.csv", LISTA, [_livro("Livro", "Ana Silva"), _livro("Beatriz", "Beatriz Souza"),
                                                  _livro("Antologia", "", "Rui Costa"), _livro("Mar", "José Lima")])
    return dados, b


def test_casamento_entre_premios(bruto):
    dados, b = bruto
    _csv(b / "outro" / "lista_2016.csv", LISTA, [
        _livro("Livro", "Ana Silva"),                 # mesmo nome e mesmo livro: casa, mas o nome vai para revisão
        _livro("Livro", "Caio Prado"),                # mesmo título, outro autor: outra obra
        _livro("Outro livro", "Bia Souza"),           # grafia diferente, casada pelo QID
        _livro("Antologia", "", "Rui Costa"),         # antologia: casa pela pessoa do organizador
        _livro("Mar", "José Lima"),                   # homônimo decidido por humano: outra pessoa e outra obra
        _livro("Beatriz", "Beatrix Souza"),           # grafia diferente sem QID: só o sobrenome bate, então outra obra + revisão
        _livro("Terra", "Nuno Reis"),                 # pessoa nova com QID conferido
    ])
    _csv(b / "outro" / "casamentos.csv", ["nome", "wikidata", "pessoa_id"],
         [{"nome": "Bia Souza", "wikidata": "Q1", "pessoa_id": ""}, {"nome": "José Lima", "wikidata": "", "pessoa_id": "nova"},
          {"nome": "Nuno Reis", "wikidata": "Q9", "pessoa_id": ""}])
    coleta.normalizar()
    ind = {(i["premio_id"], i["obra_id"]) for i in _ler(dados / "indicacao.csv")}
    assert ind == {("jabuti", "livro"), ("jabuti", "beatriz"), ("jabuti", "antologia"), ("jabuti", "mar"),
                   ("outro", "livro"), ("outro", "livro-2016"), ("outro", "outro-livro"), ("outro", "antologia"), ("outro", "mar-2016"), ("outro", "terra"), ("outro", "beatriz-2016")}
    autoria = {(a["obra_id"], a["pessoa_id"]) for a in _ler(dados / "autoria.csv")}
    assert ("outro-livro", "beatriz-souza") in autoria and ("mar-2016", "jose-lima-outro") in autoria and ("mar", "jose-lima") in autoria
    assert ("beatriz-2016", "beatrix-souza") in autoria and ("beatriz", "beatrix-souza") not in autoria  # nada contamina a obra antiga
    pessoas = {p["id"]: p for p in _ler(dados / "pessoa.csv")}
    assert "bia-souza" not in pessoas and pessoas["nuno-reis"]["wikidata"] == "Q9"
    rev = _ler(b / "outro" / "casamentos_revisar.csv")
    assert [(r["nome"], r["pessoa_id"]) for r in rev] == [("Ana Silva", "ana-silva"), ("Beatrix Souza", "beatrix-souza"), ("Rui Costa", "rui-costa")]
    assert "já existe como beatriz (beatriz-souza)" in rev[1]["motivo"]
    assert rev[0]["premios_base"] == "jabuti"


def test_casamento_qid_diferente_cria_pessoa_nova(bruto):
    dados, b = bruto
    _csv(b / "outro" / "lista_2016.csv", LISTA, [_livro("Sol", "Beatriz Souza")])
    _csv(b / "outro" / "casamentos.csv", ["nome", "wikidata", "pessoa_id"], [{"nome": "Beatriz Souza", "wikidata": "Q2", "pessoa_id": ""}])
    coleta.normalizar()
    assert ("sol", "beatriz-souza-outro") in {(a["obra_id"], a["pessoa_id"]) for a in _ler(dados / "autoria.csv")}
    assert "QID diferente" in _ler(b / "outro" / "casamentos_revisar.csv")[0]["motivo"]


def test_casamento_decisao_com_id_inexistente_falha(bruto):
    _, b = bruto
    _csv(b / "outro" / "lista_2016.csv", LISTA, [_livro("Sol", "Fulano")])
    _csv(b / "outro" / "casamentos.csv", ["nome", "wikidata", "pessoa_id"], [{"nome": "Fulano", "wikidata": "", "pessoa_id": "fantasma"}])
    with pytest.raises(SystemExit, match="fantasma não existe"):
        coleta.normalizar()


def test_editora_de_outro_pais_e_outra_editora(bruto):  # CA-26.6: Companhia das Letras de Lisboa ≠ de São Paulo
    dados, b = bruto
    _csv(b / "outro" / "lista_2016.csv", LISTA + ["editora_pais"], [
        {**_livro("Livro", "Ana Silva"), "editora": "Ed", "editora_pais": "PT"},   # mesmo livro, edição portuguesa
        {**_livro("Sol", "Gente Nova"), "editora": "Ed", "editora_pais": "BR"},    # brasileira explícita = a de sempre
    ])
    coleta.normalizar()
    eds = {e["id"]: e for e in _ler(dados / "editora.csv")}
    assert eds["ed-pt"]["nome"] == "Ed (PT)" and eds["ed-pt"]["uf_sede"] == "EX" and "nome" in eds["ed"]
    ind = {(i["premio_id"], i["obra_id"]): i["editora_id"] for i in _ler(dados / "indicacao.csv")}
    assert ind[("outro", "livro")] == "ed-pt" and ind[("jabuti", "livro")] == "ed" and ind[("outro", "sol")] == "ed"


def test_mesmo_titulo_e_sobrenome_nao_junta_obras(bruto):  # revisão do gauntlet: "Ainda Estou Aqui" de outra Paiva
    dados, b = bruto
    _csv(b / "outro" / "lista_2016.csv", LISTA, [_livro("Livro", "Joana Silva")])
    coleta.normalizar()
    autoria = {(a["obra_id"], a["pessoa_id"]) for a in _ler(dados / "autoria.csv")}
    assert ("livro", "joana-silva") not in autoria and ("livro-2016", "joana-silva") in autoria
    assert _ler(b / "outro" / "casamentos_revisar.csv")[0]["nome"] == "Joana Silva"


def test_editora_vazia_nao_herda_de_outro_premio(bruto):  # editora sem fonte da época continua vazia (CLAUDE.md)
    dados, b = bruto
    _csv(b / "jabuti" / "lista_2016.csv", LISTA, [{**_livro("Cabra", "Ana Silva"), "editora": ""}])
    _csv(b / "outro" / "lista_2016.csv", LISTA + ["editora_pais"], [{**_livro("Cabra", "Ana Silva"), "editora": "Caminho", "editora_pais": "PT"}])
    coleta.normalizar()
    ind = {(i["premio_id"], i["obra_id"]): i["editora_id"] for i in _ler(dados / "indicacao.csv")}
    assert ind == {("jabuti", "cabra"): "", ("outro", "cabra"): "caminho-pt"}


def test_livro_do_ano_herda_editora_da_mesma_edicao(bruto):  # a linha do Livro do Ano repete a obra sem editora
    dados, b = bruto
    _csv(b / "jabuti" / "lista_2016.csv", LISTA, [{**_livro("Cabra", "Ana Silva"), "nome_original": "Livro do Ano", "editora": ""},
                                                  _livro("Cabra", "Ana Silva")])
    coleta.normalizar()
    assert {i["nome_original"]: i["editora_id"] for i in _ler(dados / "indicacao.csv")} == {"Livro do Ano": "ed", "Romance": "ed"}


def test_jurado_vai_para_a_revisao_do_premio_que_chegou_depois(bruto):
    dados, b = bruto
    _csv(b / "jabuti" / "jurados_2016.csv", ["ano", "nome_original", "nome", "fonte"], [{"ano": "2016", "nome_original": "Romance", "nome": "Clara Tajes", "fonte": "http://x"}])
    _csv(b / "outro" / "lista_2016.csv", LISTA, [_livro("Sol", "Clara Tajes")])
    coleta.normalizar()
    assert not (b / "jabuti" / "casamentos_revisar.csv").exists()
    assert [r["nome"] for r in _ler(b / "outro" / "casamentos_revisar.csv")] == ["Clara Tajes"]


def test_nova_no_premio_padrao_e_recusada(bruto):
    _, b = bruto
    _csv(b / "jabuti" / "casamentos.csv", ["nome", "wikidata", "pessoa_id"], [{"nome": "Ana Silva", "wikidata": "", "pessoa_id": "nova"}])
    with pytest.raises(SystemExit, match="não vale no prêmio padrão"):
        coleta.normalizar()


def test_normalizar_estavel_em_duas_execucoes(bruto):  # ids não mudam entre execuções (homônimo com QID diferente)
    dados, b = bruto
    _csv(b / "jabuti" / "lista_2016.csv", LISTA, [_livro("Sol", "Beatriz Souza")])
    _csv(b / "outro" / "lista_2016.csv", LISTA, [_livro("Sol", "Beatriz Souza")])
    _csv(b / "outro" / "casamentos.csv", ["nome", "wikidata", "pessoa_id"], [{"nome": "Beatriz Souza", "wikidata": "Q2", "pessoa_id": ""}])
    coleta.normalizar()
    antes = [_ler(dados / f"{t}.csv") for t in ("obra", "autoria", "indicacao", "pessoa")]
    coleta.normalizar()
    assert [_ler(dados / f"{t}.csv") for t in ("obra", "autoria", "indicacao", "pessoa")] == antes
    assert {(a["obra_id"], a["pessoa_id"]) for a in _ler(dados / "autoria.csv")} == {("sol", "beatriz-souza"), ("sol-2016", "beatriz-souza-outro")}


def test_credito_fica_no_proprio_premio(bruto):  # gauntlet 2: coautor que só o outro prêmio credita não entra no Jabuti
    dados, b = bruto
    _csv(b / "outro" / "lista_2016.csv", LISTA, [_livro("Livro", "Ana Silva|Fulano Tradutor")])
    coleta.normalizar()
    autoria = {(a["premio_id"], a["obra_id"], a["pessoa_id"]) for a in _ler(dados / "autoria.csv")}
    assert ("outro", "livro", "fulano-tradutor") in autoria and ("jabuti", "livro", "fulano-tradutor") not in autoria
    assert ("jabuti", "livro", "ana-silva") in autoria and ("outro", "livro", "ana-silva") in autoria


def test_qid_no_casamento_grava_e_dispensa_revisao(bruto):  # QID conferido para pessoa da base sem QID
    dados, b = bruto
    _csv(b / "outro" / "lista_2016.csv", LISTA, [_livro("Sol", "Ana Silva")])
    _csv(b / "outro" / "casamentos.csv", ["nome", "wikidata", "pessoa_id"], [{"nome": "Ana Silva", "wikidata": "Q7", "pessoa_id": ""}])
    coleta.normalizar()
    assert {p["id"]: p["wikidata"] for p in _ler(dados / "pessoa.csv")}["ana-silva"] == "Q7"
    assert not (b / "outro" / "casamentos_revisar.csv").exists()


def test_qid_divergente_no_premio_padrao_e_recusado(bruto):
    _, b = bruto
    _csv(b / "jabuti" / "lista_2016.csv", LISTA, [_livro("Sol", "Beatriz Souza")])
    _csv(b / "jabuti" / "casamentos.csv", ["nome", "wikidata", "pessoa_id"], [{"nome": "Beatriz Souza", "wikidata": "Q2", "pessoa_id": ""}])
    with pytest.raises(SystemExit, match="QID diferente"):
        coleta.normalizar()


def test_pais_de_prefere_atual_e_preferido(monkeypatch):  # DA-3: país histórico (com data de fim) não vale
    snak = lambda q: {"datavalue": {"value": {"id": q}}}
    ents = {"Qcidade": {"claims": {"P17": [
        {"rank": "normal", "mainsnak": snak("Qantigo"), "qualifiers": {"P582": [{}]}},
        {"rank": "normal", "mainsnak": snak("Qoutro")},
        {"rank": "preferred", "mainsnak": snak("Qatual")}]}},
        "Qatual": {"claims": {"P297": [{"mainsnak": {"datavalue": {"value": "er"}}}]}}}
    monkeypatch.setattr(coleta, "entidades", lambda ids: {i: ents.get(i, {}) for i in ids})
    assert coleta.pais_de("Qcidade") == "ER"


def test_titulo_variante_junta_so_entre_premios(bruto):  # gauntlet 3: "Tapete de/do silêncio", "Canalha! – Crônicas"
    dados, b = bruto
    _csv(b / "jabuti" / "lista_2016.csv", LISTA, [_livro("Tapete do silêncio", "Ana Silva"), _livro("Poesia completa", "José Lima"),
                                                  _livro("Poesia completa: volume 2", "José Lima")])  # no mesmo prêmio, obras diferentes
    _csv(b / "outro" / "lista_2016.csv", LISTA, [_livro("Tapete de silêncio", "Ana Silva"), _livro("Tapete de silêncio", "Caio Prado")])
    coleta.normalizar()
    ind = {(i["premio_id"], i["obra_id"]) for i in _ler(dados / "indicacao.csv")}
    assert ("outro", "tapete-do-silencio") in ind  # mesma pessoa: a mesma obra
    assert ("outro", "tapete-de-silencio") in ind  # outra pessoa: outra obra
    assert {o["id"] for o in _ler(dados / "obra.csv")} >= {"poesia-completa", "poesia-completa-volume-2"}


def test_obras_casamentos_decide_grafia_diferente(bruto):
    dados, b = bruto
    _csv(b / "outro" / "lista_2016.csv", LISTA, [_livro("Mar alto e bravo", "José Lima")])
    _csv(b / "outro" / "obras_casamentos.csv", ["titulo", "obra_id", "observacao"], [{"titulo": "Mar alto e bravo", "obra_id": "mar", "observacao": "x"}])
    coleta.normalizar()
    assert ("outro", "mar") in {(i["premio_id"], i["obra_id"]) for i in _ler(dados / "indicacao.csv")}
    _csv(b / "outro" / "obras_casamentos.csv", ["titulo", "obra_id", "observacao"], [{"titulo": "Mar alto e bravo", "obra_id": "fantasma", "observacao": "x"}])
    with pytest.raises(SystemExit, match="fantasma não existe"):
        coleta.normalizar()


def test_editora_sem_pais_e_coedicao(bruto):  # gauntlet 3: país vazio não vira a brasileira; coedição só entre editoras conhecidas
    dados, b = bruto
    _csv(b / "outro" / "lista_2016.csv", LISTA + ["editora_pais"], [
        {**_livro("Sol", "Gente Nova"), "editora": "Ed", "editora_pais": ""},                # sem país: editora à parte, sem sede
        {**_livro("Lua", "Gente Nova"), "editora": "Ed e Ed", "editora_pais": "BR"},         # coedição de conhecidas: a 1ª
        {**_livro("Mar", "Gente Nova"), "editora": "Cultura e Barbárie", "editora_pais": "BR"},  # nome com " e ": não parte
    ])
    coleta.normalizar()
    ind = {i["obra_id"]: i["editora_id"] for i in _ler(dados / "indicacao.csv") if i["premio_id"] == "outro"}
    assert ind["sol"] == "ed-sem-pais" and ind["lua"] == "ed" and ind["mar-2016"] == "cultura-e-barbarie"
    eds = {e["id"]: e for e in _ler(dados / "editora.csv")}
    assert eds["ed-sem-pais"]["nome"] == "Ed (país não informado)" and not eds["ed-sem-pais"].get("uf_sede")


def test_sem_pendencia_arquivo_de_revisao_some(bruto):
    _, b = bruto
    _csv(b / "outro" / "casamentos_revisar.csv", ["nome"], [{"nome": "velho"}])
    _csv(b / "outro" / "lista_2016.csv", LISTA, [_livro("Sol", "Gente Nova")])
    coleta.normalizar()
    assert not (b / "outro" / "casamentos_revisar.csv").exists()


# ---------- mapeamento (RF-34, D40) ----------
OBRAS_M = ["titulo", "autores", "ilustradores", "organizadores", "editora", "ano", "isbn", "ambientada", "fonte", "verificado_em", "observacao"]


def _mapeamento(b, dados, obras, pessoas=(), editoras=(), remocoes=()):
    _csv(dados / "territorio.csv", coleta.CAMPOS_TERRITORIO, [
        {"codigo": "BR", "tipo": "pais", "nome": "Brasil", "sigla": "BR", "pai": "", "populacao_2022": "1"},
        {"codigo": "4", "tipo": "regiao", "nome": "Sul", "sigla": "", "pai": "BR", "populacao_2022": "1"},
        {"codigo": "42", "tipo": "uf", "nome": "Santa Catarina", "sigla": "SC", "pai": "4", "populacao_2022": "1"},
        {"codigo": "4205407", "tipo": "municipio", "nome": "Florianópolis", "sigla": "", "pai": "42", "populacao_2022": "1"}])
    p = b / "mapeamento" / "4205407"
    _csv(p / "obras.csv", OBRAS_M, [{"fonte": "http://f", "verificado_em": "2026-11-20", **o} for o in obras])
    _csv(p / "pessoas.csv", ["nome", "vinculo", "fonte", "verificado_em"], [{"vinculo": "atuacao", "fonte": "http://f", "verificado_em": "2026-11-20", **x} for x in pessoas])
    _csv(p / "editoras.csv", ["nome", "tipo", "municipio_sede", "site", "situacao", "fonte", "verificado_em"],
         [{"tipo": "independente", "municipio_sede": "Florianópolis", "situacao": "ativa", "fonte": "http://f", "verificado_em": "2026-11-20", **x} for x in editoras])
    _csv(p / "remocoes.csv", ["pessoa_id", "data"], [{"pessoa_id": r, "data": "2026-11-20"} for r in remocoes])


def test_mapeamento_entra_pelo_normalizar_e_nao_muda_premios(bruto):  # CA-34.1, D40
    dados, b = coleta.DADOS, coleta.BRUTO
    coleta.normalizar()
    antes = {t: _ler(dados / f"{t}.csv") for t in ("indicacao", "autoria", "jurado")}
    obras_antes = {o["id"]: o for o in _ler(dados / "obra.csv")}
    _mapeamento(b, dados, [{"titulo": "Ilha", "autores": "Carla Nova", "editora": "Editora Desterro", "ano": "2020", "ambientada": "1"},
                           {"titulo": "Livro", "autores": "Ana Silva", "editora": "Ed"}],  # mesma obra e pessoa dos prêmios
                pessoas=[{"nome": "Carla Nova"}], editoras=[{"nome": "Editora Desterro"}])
    coleta.normalizar()
    # Os prêmios não mudam (indicação, crédito por prêmio, júri e ids de obra).
    for t, ls in antes.items():
        assert _ler(dados / f"{t}.csv") == ls, t
    obras = {o["id"]: o for o in _ler(dados / "obra.csv")}
    assert set(obras_antes) <= set(obras) and obras["livro"] == obras_antes["livro"]
    assert "ilha" in obras and obras["ilha"]["ano_publicacao"] == "2020"
    assert {(r["obra_id"], r["pessoa_id"]) for r in _ler(dados / "mapeamento_autoria.csv")} == {("ilha", "carla-nova"), ("livro", "ana-silva")}
    assert {r["obra_id"]: r["ambientada"] for r in _ler(dados / "obra_mapeada.csv")} == {"ilha": "true", "livro": "false"}
    assert [r["pessoa_id"] for r in _ler(dados / "pessoa_atuacao.csv")] == ["carla-nova"]
    eds = {e["id"]: e for e in _ler(dados / "editora.csv")}
    assert eds["editora-desterro"]["uf_sede"] == "SC" and [e["editora_id"] for e in _ler(dados / "editora_mapeada.csv")] == ["editora-desterro"]


def test_remocao_respeitada(bruto):  # CA-34.11
    dados, b = coleta.DADOS, coleta.BRUTO
    _mapeamento(b, dados, [{"titulo": "Ilha", "autores": "Carla Nova"}, {"titulo": "Mar Aberto", "autores": "Dora Velha"}],
                pessoas=[{"nome": "Carla Nova"}, {"nome": "Dora Velha"}], remocoes=["dora-velha"])
    coleta.normalizar()
    assert [r["pessoa_id"] for r in _ler(dados / "pessoa_atuacao.csv")] == ["carla-nova"]
    assert all(r["pessoa_id"] != "dora-velha" for r in _ler(dados / "mapeamento_autoria.csv"))
    assert "mar-aberto" not in {o["id"] for o in _ler(dados / "obra.csv")}


def test_mapeamento_casas_e_livrarias(bruto):  # CA-34.4, CA-34.8 (privacidade)
    dados, b = coleta.DADOS, coleta.BRUTO
    _mapeamento(b, dados, [])
    p = b / "mapeamento" / "4205407"
    _csv(p / "livrarias.csv", ["nome", "tipo", "rede", "bairro", "situacao", "fonte", "verificado_em"],
         [{"nome": "Livraria A", "tipo": "geral", "rede": "não", "bairro": "Centro", "situacao": "ativa", "fonte": "http://f", "verificado_em": "2026-11-20"}])
    _csv(p / "clubes.csv", ["nome", "formato", "organizacao", "local_tipo", "livraria", "local_nome", "bairro", "lat", "lon", "link", "situacao", "fonte", "verificado_em"],
         [{"nome": "Clube na loja", "formato": "presencial", "organizacao": "Livraria A", "local_tipo": "livraria", "livraria": "Livraria A", "link": "http://c",
           "situacao": "ativa", "fonte": "http://f", "verificado_em": "2026-11-20"},
          {"nome": "Clube da sala", "formato": "presencial", "organizacao": "independente", "local_tipo": "casa", "local_nome": "Casa da Maria", "bairro": "Trindade",
           "lat": "-27.6", "lon": "-48.5", "link": "http://c", "situacao": "ativa", "fonte": "http://f", "verificado_em": "2026-11-20"}])
    coleta.mapeamento()
    cl = {c["id"]: c for c in _ler(dados / "clube.csv")}
    assert cl["clube-na-loja"]["livraria_id"] == "livraria-a"
    assert (cl["clube-da-sala"]["bairro"], cl["clube-da-sala"]["lat"], cl["clube-da-sala"]["local_nome"]) == ("", "", "")  # casa: sem endereço
    assert _ler(dados / "livraria.csv")[0]["rede"] == "false"


# ---------- novas editoras (RF-37, design D48) ----------
def _chars(*celulas):
    """Texto desenhado célula a célula: (x inicial, texto), 5 pontos por letra."""
    return [{"text": c, "x0": x + 5 * i, "x1": x + 5 * i + 5} for x, txt in celulas for i, c in enumerate(txt)]


def test_celulas_do_pdf_com_nome_que_invade_a_uf():
    assert coleta._celulas(_chars((0, "Aboio"), (100, "SP"), (120, "Cotia"), (200, "OG"))) == ["Aboio", "SP", "Cotia", "OG"]
    longo = "Editora da Universidade X"  # 125 pontos: passa por cima da coluna da UF
    assert coleta._celulas(_chars((0, longo), (100, "PR"), (120, "Londrina"), (200, "CTP"))) == [longo, "PR", "Londrina", "CTP"]
    assert coleta._celulas(_chars((0, "Editora Grande DouradosMS"), (130, "Dourados"), (200, "CTP"))) == ["Editora Grande Dourados", "MS", "Dourados", "CTP"]


def test_editoras_novas(tmp_path, monkeypatch):
    monkeypatch.setattr(coleta, "DADOS", tmp_path)
    monkeypatch.setattr(coleta, "BRUTO", tmp_path / "coleta")
    _csv(tmp_path / "editora.csv", ["id", "nome"], [{"id": "aboio", "nome": "Aboio"}])
    snel = [{"id": f"snel:{i}", "nome": f"Casa {i}", "uf": "SP"} for i in range(10)]
    wiki = [{"id": "wikidata:Q1", "nome": "Um"}]
    monkeypatch.setattr(coleta, "_editoras_snel", lambda: snel)
    monkeypatch.setattr(coleta, "_editoras_wikidata", lambda: wiki)
    vistas, novas = tmp_path / "coleta/editoras/vistas.txt", tmp_path / "coleta/editoras/novas.csv"

    coleta.editoras_novas()  # 1ª vez: só registra (CA-37.1)
    assert len(vistas.read_text().split()) == 11 and not novas.exists()
    assert "Casa" not in vistas.read_text()  # a lista do SNEL não é republicada (CA-37.4)

    snel.append({"id": "snel:x", "nome": "Editora Aboio", "uf": "SP"})
    coleta.editoras_novas()
    coleta.editoras_novas()  # sem mudança na fonte: nada duplica
    assert [(n["fonte"], n["nome"], n["editora_id"]) for n in _ler(novas)] == [("snel", "Editora Aboio", "aboio")]
    assert _ler(tmp_path / "editora.csv") == [{"id": "aboio", "nome": "Aboio"}]  # o site não muda (CA-37.2)

    antes = vistas.read_text()
    wiki.append({"id": "wikidata:Q2", "nome": "Dois"})
    del snel[2:]  # fonte encolheu: erro, sem gravar (CA-37.3)
    with pytest.raises(RuntimeError, match="snel"):
        coleta.editoras_novas()
    assert vistas.read_text() == antes and len(_ler(novas)) == 1


def test_escolher_ano_fica_a_edicao_mais_antiga_antes_da_indicacao():  # CA-39.4, DB-16
    c = lambda a: {"ano": a, "fonte": "open_library", "pagina": f"https://openlibrary.org/works/OL{a}W"}
    assert coleta.escolher_ano([c(2019), c(2023), c(1200)], 2020, 2026)["ano"] == 2019  # reedição e ano impossível ficam fora
    assert coleta.escolher_ano([c(2023)], 2020, 2026) is None                            # só reedição: sem ano
    assert coleta.escolher_ano([c(2030)], None, 2026) is None                            # futuro
    assert coleta.escolher_ano([c(2024), c(2022)], None, 2026)["ano"] == 2022             # prêmio de inéditos: sem limite pela indicação
    assert coleta.escolher_ano([c(2000), c(2018)], 2019, 2026)["ano"] == 2018             # mais de 5 anos antes: homônimo ou erro da fonte
    assert coleta.casa_ano("Ó", ["Nuno Ramos"], "Ó", ["Nuno Ramos"]) and not coleta.casa_ano("Ó", ["Nuno Ramos"], "Ó", ["Graciliano Ramos"])


def test_ano_da_pagina_so_da_primeira_edicao_com_titulo_e_autoria():  # CA-39.4, DB-16
    l = {"obra_id": "x", "ano": "2017", "edicao": "1", "titulo_fonte": "CIDADE, A", "autores_fonte": "FURTADO, MAILSON", "fonte": "Martins Fontes", "pagina": "https://loja/a-cidade/p"}
    assert coleta.ano_da_pagina(l, "À Cidade", ["Mailson Furtado"]) == {"ano": 2017, "fonte": "Martins Fontes", "pagina": "https://loja/a-cidade/p"}
    assert coleta.ano_da_pagina({**l, "edicao": "2"}, "À Cidade", ["Mailson Furtado"]) is None       # reedição
    assert coleta.ano_da_pagina(l, "À Cidade", ["Mário Furtado"]) is None                            # homônimo de sobrenome
    assert coleta.ano_da_pagina({**l, "titulo_fonte": "Amazona", "autores_fonte": "Sérgio Sant’Anna"}, "Amazona", ["Sérgio Sant'Anna"])  # apóstrofo curvo


# ---------- RF-40 Livrarias do Brasil (D52) ----------
def _estab(cnae="4761001", uf="SC", abertura="20050310", situacao="02", data="20050310"):
    r = [""] * 21
    r[5], r[6], r[10], r[11], r[19] = situacao, data, abertura, cnae, uf
    return r


def test_cnpj_por_ano_separa_baixa_em_massa():  # CA-40.3
    linhas = [_estab(), _estab(situacao="08", data="20100501"), _estab(uf="EX"), _estab(cnae="9999999"), _estab(abertura="19990101"),
              *[_estab(abertura="20060101", situacao="08", data="20150209") for _ in range(3)]]
    por = {(l["uf"], l["ano"]): (l["aberturas"], l["baixas"], l["baixas_lote"]) for l in coleta.cnpj_por_ano(linhas, lote=2)}
    assert por == {("SC", "2005"): (2, 0, 0), ("SC", "2006"): (3, 0, 0), ("SC", "2010"): (0, 1, 0), ("SC", "2015"): (0, 0, 3)}


def test_fechar_cidade_exige_todas_as_decisoes():  # CA-40.2, CA-40.4
    c = lambda *ds: [{"decisao": d} for d in ds]
    assert coleta.fechar_cidade("4205407", c("entrou", "Descartada", "sem sinal", "repetida"), 1, "2026-12-21") == {
        "municipio": "4205407", "candidatas": 3, "descartadas": 1, "sem_sinal": 1, "conferido_em": "2026-12-21", "observacao": ""}
    with pytest.raises(SystemExit, match="sem decisão"):
        coleta.fechar_cidade("4205407", c("entrou", ""), 1, "2026-12-21")
    with pytest.raises(SystemExit, match="cadastro"):
        coleta.fechar_cidade("4205407", c("entrou"), 2, "2026-12-21")


def test_livrarias_do_pais_id_com_cidade_e_repetida(bruto, monkeypatch):  # CA-40.1
    monkeypatch.setattr(coleta, "_territorios", lambda: {"42": {"tipo": "uf", "sigla": "SC", "nome": "Santa Catarina", "pai": "4"},
                                                         "4209102": {"tipo": "municipio", "nome": "Joinville", "pai": "42"}})
    campos = ["nome", "municipio", "uf", "tipo", "rede", "fonte", "verificado_em"]
    loja = {"nome": "Rede X – Centro", "municipio": "Joinville", "uf": "SC", "tipo": "geral", "rede": "sim", "fonte": "http://f", "verificado_em": "2026-12-21"}
    arq = coleta.BRUTO / "livrarias" / "lojas_x.csv"
    _csv(arq, campos, [loja, {**loja, "nome": "Rede X Joinville"}])
    ls = coleta.livrarias_do_pais(set())
    assert [(l["id"], l["municipio"], l["rede"]) for l in ls] == [("rede-x-centro-joinville", "4209102", "true"), ("rede-x-joinville", "4209102", "true")]
    _csv(arq, campos, [loja, loja])
    with pytest.raises(SystemExit, match="já está no cadastro"):
        coleta.livrarias_do_pais(set())
    _csv(arq, campos, [{**loja, "municipio": "Inexistente"}])
    with pytest.raises(SystemExit, match="não existe no IBGE"):
        coleta.livrarias_do_pais(set())


def test_nenhuma_funcao_de_modulo_definida_duas_vezes():  # uma segunda `_norm` já trocou em silêncio a do casamento de pessoas
    import ast
    import pathlib
    raiz = pathlib.Path(coleta.__file__).parent
    for arq in ("coleta.py", "build.py", "seo.py"):
        nomes = [n.name for n in ast.parse((raiz / arq).read_text(encoding="utf-8")).body if isinstance(n, (ast.FunctionDef, ast.ClassDef))]
        assert len(nomes) == len(set(nomes)), (arq, sorted({n for n in nomes if nomes.count(n) > 1}))


def test_linhas_ufsc():  # CA-42.2, CA-42.4, CA-42.5, CA-42.13
    R = coleta.UFSC + "/resource/"
    pessoas = {p["id"]: p for p in [
        {"id": "ana", "nome": "Ana Lima", "ano_nascimento": "1900", "municipio_nascimento": "", "uf_nascimento": ""},
        {"id": "luis", "nome": "Luís Delfino", "ano_nascimento": "1834", "municipio_nascimento": "Florianópolis", "uf_nascimento": "SC"},
        {"id": "osvaldo", "nome": "Osvaldo de Melo", "ano_nascimento": "1929", "municipio_nascimento": "Florianópolis", "uf_nascimento": "SC"},
        {"id": "rui", "nome": "Rui Sá", "ano_nascimento": "1950", "municipio_nascimento": "Recife", "uf_nascimento": "PE"},
        {"id": "eva", "nome": "Eva Reis", "ano_nascimento": "", "municipio_nascimento": "", "uf_nascimento": ""}]}
    a = lambda s, nome, **k: {"id": coleta.urllib.parse.unquote(s), "municipio": "4205407", "uf": "SC", "nome": nome, "obras": "2", "genero": "F", **k}
    nomes = {"4205407": "Florianópolis"}
    linhas, revisar = coleta.linhas_ufsc([
        a("Ana_Lima", "Ana Lima", nasc="1901"),                              # ano a um de distância: casa
        a("Luiz", "Luiz Delfino", nasc="1834", iguais="http://pt.dbpedia.org/resource/Lu%C3%ADs_Delfino"),  # casa pela Wikipédia
        a("Osvaldo_Filho", "Osvaldo de Melo Filho", nasc="1929"),            # parecido: só candidato
        a("Rui_S%C3%A1", "Rui Sá", nasc="1890"),                             # mesmo nome, ano diverge: não casa
        a("Eva_Reis", "Eva Reis", nasc="1880"),                              # mesmo nome sem ano nem cidade para conferir: não casa
        a("Futuro", "Zilda", nasc="2999", morte="1950"), a("Velha", "Zoé", nasc="1700", morte="1900"),  # anos impossíveis
        a("D%26%2339%3BE%C3%A7a", "Othon d\\'Eça; Padre Othon", paginas="https://literaturabrasileira.ufsc.br/autores/?id=7"),
        a("*_*_*", "* * *"), a("F._L.", "F. L."), a("[não_identificado]", "[não identificado]"),                             # sem nome de pessoa: fora
        a("Removida", "Removida")],
        nomes, pessoas, {"luis-delfino": "luis"}, {}, {"removida"}, "2026-12-22")
    L = {l["id"]: l for l in linhas}
    assert {i: l["pessoa_id"] for i, l in L.items() if l["pessoa_id"]} == {"Ana_Lima": "ana", "Luiz": "luis"}
    assert not {"Removida", "*_*_*", "F._L."} & set(L) and "Removida" not in str(revisar)
    assert {(r["id"], r["pessoa_id"]) for r in revisar if r["pessoa_id"]} == {("Osvaldo_Filho", "osvaldo"), ("Rui_Sá", "rui"), ("Eva_Reis", "eva")}
    assert L["Futuro"]["ano_nascimento"] == "" and L["Velha"]["ano_nascimento"] == L["Velha"]["ano_morte"] == ""
    assert {r["id"] for r in revisar if not r["pessoa_id"]} == {"Futuro", "Velha"}
    eca = L["D&#39;Eça"]
    assert eca["nome"] == "D'Eça" and eca["url"].endswith("?id=7") and L["Rui_Sá"]["url"] == R + "Rui_S%C3%A1"
    nome = coleta._nome_literario
    assert nome("Chacal_(poeta)", "Ricardo de Carvalho Duarte") == "Chacal" and nome("Irineu_de_Sousa", "Barão de Mauá") == "Irineu de Sousa, Barão de Mauá"
    # A decisão humana vale nos dois sentidos, e duas pessoas da UFSC nunca ficam com o mesmo perfil.
    d, _ = coleta.linhas_ufsc([a("Osvaldo_Filho", "Osvaldo de Melo Filho"), a("Ana_Lima", "Ana Lima", nasc="1900")],
                              nomes, pessoas, {}, {"osvaldo-filho": "osvaldo", "ana-lima": ""}, set(), "2026-12-22")
    assert [l["pessoa_id"] for l in d] == ["osvaldo", ""]
    dois, r = coleta.linhas_ufsc([a("Ana_Lima", "Ana Lima", nasc="1900"), a("Ana_Lima_2", "Ana Lima", nasc="1900")], nomes, pessoas, {}, {}, set(), "2026-12-22")
    assert [l["pessoa_id"] for l in dois] == ["", ""] and len(r) == 2


def test_repetidos_ufsc():  # CA-42.16
    l = lambda i, nome, ano=1895, mun="1": {"id": i, "nome": nome, "ano_nascimento": ano, "municipio": mun, "pessoa_id": ""}
    r = coleta.repetidos_ufsc([l("a", "Dionélio Machado"), l("b", "Dyonélio Machado"), l("c", "Rui Machado"), l("d", "Dionélio Machado", 1896), l("e", "Dionélio Machado", mun="2"), l("f", "Dionélio Machado", "")])
    assert [(x["id"], x["motivo"]) for x in r] == [("a", "talvez repetido na UFSC: b")]


def test_wiki_repete_depois_de_queda_de_rede(monkeypatch):  # CA-42.15
    respostas = [TimeoutError("caiu"), {"query": {"redirects": [{"from": "Fulana", "to": "Fulana de Tal"}], "pages": {
        "1": {"title": "Fulana de Tal", "extract": "F"}, "-1": {"title": "Ninguém", "missing": ""}, "2": {"title": "Silva", "pageprops": {"disambiguation": ""}}}}}]
    def urlopen(*a, **k):
        r = respostas.pop(0)
        if isinstance(r, Exception):
            raise r
        return io.BytesIO(json.dumps(r).encode())
    monkeypatch.setattr(coleta.urllib.request, "urlopen", urlopen)
    monkeypatch.setattr(coleta.time, "sleep", lambda s: None)
    assert {k: v["title"] for k, v in coleta._wiki(["Fulana", "Ninguém", "Silva", "a|b"], 50).items()} == {"Fulana": "Fulana de Tal"}


def test_verbete_le_cidade_e_anos():  # CA-42.15
    v = lambda x: tuple(coleta._verbete(x).get(k) for k in ("lugar", "nasc", "morte"))
    assert v("Trajano (Desterro, atual Florianópolis, 16 de janeiro de 1889, — Florianópolis, 14 de fevereiro de 1946) foi") == ("Desterro, atual Florianópolis", {1889}, {1946})
    assert v("Artur (30 de agosto de 1909 — 2 de março de 2000) foi") == ("", {1909}, {2000})
    assert v("Liberato (dito Neto) (Florianópolis, 29 de outubro de 1948) é") == ("Florianópolis", {1948}, set())
    assert v("João (Santa Catarina, 1844 - Rio de Janeiro, 1916) foi") == ("Santa Catarina", {1844}, {1916})
    assert v("Zé (Recife, 1850 ou 1851 — ?) foi")[1] == {1850, 1851}
    assert v("Chacal (pseudônimo de Ricardo Duarte; Rio de Janeiro, 1951) é")[0] == "Rio de Janeiro"
    assert coleta._verbete("Sem parêntese") == {} == coleta._verbete("Gláucia é escritora (Salvador, Bahia), premiada (2008).")


def test_cidade_bate():  # CA-42.15
    mun, ufs = {"4205407": ["Florianópolis", "Desterro"], "3304557": ["Rio de Janeiro"], "2607901": ["Bom Jardim"]}, {"SC": "Santa Catarina", "RJ": "Rio de Janeiro", "PE": "Pernambuco"}
    b = lambda lugar, m, uf: coleta._cidade_bate(lugar, m, uf, mun, ufs)
    assert b("cidade de Desterro, hoje Florianópolis", "4205407", "SC") and b("Rio de Janeiro, Brasil", "3304557", "RJ")
    assert b("Bom Jardim, Rio de Janeiro", "2607901", "PE") is False  # mesma cidade no nome, outro estado
    assert b("Rio de Janeiro, DF", "3304557", "RJ") and b("Desterro-SC", "4205407", "SC") and b("Ribeirão, distrito de Florianópolis", "4205407", "SC")
    assert b("Niterói, Rio de Janeiro", "3304557", "RJ") is False  # o estado não vale como cidade
    assert b("Santa Catarina, Brasil", "4205407", "SC") is None and b("", "4205407", "SC") is None
    assert b("Recife, Pernambuco", "", "SC") is False and b("Tijucas", "", "SC") is None and b("Tijucas, SC", "", "SC") is None  # só com estado


def test_juntar_ufsc():  # CA-42.2, CA-42.3
    a = lambda i, cidade=None, **k: {"s": f"{coleta.UFSC}/resource/{i}", "nome": i, "obras": "1", **({"cidade": cidade} if cidade else {}), **k}
    codigos = {(coleta._norm_lugar("Recife"), "PE"): "26", (coleta._norm_lugar("Olinda"), "PE"): "27", (coleta._norm_lugar("Natal"), "RN"): "24"}
    pessoas, revisar = coleta.juntar_ufsc({
        "PE": [a("Ana"), a("Ana", "Recife (Pernambuco)"), a("Bia"), a("Duas", "Recife"), a("Duas", "Olinda"), a("Longe", "Recife"), a("Velha", "Vila Velha"), a("Nova", "Sumida")],
        "RN": [a("Longe", "Natal")], "": [a("Brasil")]}, codigos, {("Vila Velha", "PE"): "26"})
    assert {p["id"]: (p["municipio"], p["uf"]) for p in pessoas} == {"Ana": ("26", "PE"), "Bia": ("", "PE"), "Duas": ("", "PE"), "Longe": ("", ""), "Velha": ("26", "PE"),
                                                                    "Nova": ("", "PE"), "Brasil": ("", "")}
    assert {(r["id"], r["motivo"].split(":")[0]) for r in revisar} == {("", "cidade sem código do IBGE"), ("Duas", "mais de um lugar de nascimento na UFSC"), ("Longe", "mais de um lugar de nascimento na UFSC")}


def test_conferir_ufsc_oculta_o_que_diverge():  # CA-42.15
    l = lambda i, nasc="", morte="", pid="": {"id": i, "nome": i, "ano_nascimento": nasc, "ano_morte": morte, "municipio": "4205407", "uf": "SC", "pessoa_id": pid}
    linhas = [l("igual", 1850, 1900), l("ano", 1854, 1932), l("cidade", 1898), l("so_estado", 1844), l("homonimo", 1950), l("achado_pelo_nome", 1950),
              l("na_base", 1865, pid="p"), l("sem_verbete", 1911), l("Já conferido", 1854), l("vazio")]
    textos = {"igual": "I (Desterro, 1850 — Rio de Janeiro, 1900) foi", "ano": "A (Desterro, 1856 — Florianópolis, 1932) foi", "cidade": "C (Rio de Janeiro, 1898) foi",
              "so_estado": "S (Santa Catarina, Brasil, 1844) foi", "homonimo": "H (Recife, 1820) foi", "achado_pelo_nome": "N (Tijucas, 1950) foi",
              "Já conferido": "J (Tijucas, 1856) foi", "vazio": "V (Florianópolis, 1901) foi"}
    r = coleta.conferir_ufsc(linhas, textos, {"igual", "ano", "cidade", "so_estado", "Já conferido", "vazio"}, {"4205407": ["Florianópolis", "Desterro"]}, {"SC": "Santa Catarina"},
                             {"p": {"ano_nascimento": "1863", "municipio_nascimento": "Florianópolis", "uf_nascimento": "SC"}}, {"ja-conferido"})
    L = {x["id"]: x for x in linhas}
    assert {i for i, x in L.items() if not x["municipio"]} == {i for i, x in L.items() if not x["uf"]} == {"cidade", "achado_pelo_nome"}
    assert {i for i, x in L.items() if not x["ano_nascimento"]} == {"ano", "na_base", "vazio"} and L["ano"]["ano_morte"] == 1932  # só o que diverge; vazio não é preenchido
    assert [(x["id"], x["motivo"]) for x in r] == [("ano", "nascimento oculto: 1854 na UFSC, 1856 na Wikipédia"), ("cidade", "fora do lugar: Florianópolis, SC na UFSC, Rio de Janeiro na Wikipédia"),
                                                  ("achado_pelo_nome", "fora do lugar: Florianópolis, SC na UFSC, Tijucas na Wikipédia"), ("na_base", "nascimento oculto: 1865 na UFSC, 1863 no Literadados")]


def test_ufsc_para_se_quem_pediu_para_sair_mudou_de_id(bruto, monkeypatch):  # CA-42.13
    assert coleta._chave_ufsc("d&#39;Eça_Neto") == coleta._chave_ufsc("d'Eça Neto")
    resposta = {"results": {"bindings": [{"s": {"value": coleta.UFSC + "/resource/Fulana_Nova"}, "nome": {"value": "Fulana"}, "obras": {"value": "1"}}]}}
    monkeypatch.setattr(coleta.urllib.request, "urlopen", lambda *a, **k: io.BytesIO(json.dumps(resposta).encode()))
    monkeypatch.setattr(coleta, "_territorios", lambda: {"4205407": {"tipo": "municipio", "nome": "Florianópolis", "pai": "42"}, "42": {"tipo": "uf", "nome": "Santa Catarina", "sigla": "SC", "pai": "1"}})
    monkeypatch.setattr(coleta, "_ufsc_csv", lambda n: [{"id": "Fulana_Velha"}] if n == "excluidos" else [])
    monkeypatch.setattr(coleta.time, "sleep", lambda s: None)
    monkeypatch.setattr(coleta, "gravar", lambda *a: pytest.fail("gravou"))
    monkeypatch.setattr(coleta.sys, "argv", ["coleta.py", "ufsc"])
    with pytest.raises(SystemExit, match="fulana-velha"):
        coleta.ufsc()


def test_linhas_wikidata():  # CA-46.1, CA-46.2, CA-46.3, CA-46.6, CA-46.7
    P = lambda i, nome, ano="", mun="", uf="", wd="": {"id": i, "nome": nome, "ano_nascimento": ano, "municipio_nascimento": mun, "uf_nascimento": uf, "wikidata": wd}
    U = lambda i, nome, ano="", mun="": {"id": i, "nome": nome, "ano_nascimento": ano, "municipio": mun, "uf": "PE", "ano_morte": ""}
    poeta, escritor = {"Q49757"}, {"Q36180"}
    a = lambda n, ano="1950", oficio=poeta, verbete=True, **k: {"rotulo": {n}, "nasc": {ano} if ano else set(), "oficio": oficio, "municipio": {"1"}, "sigla": "PE", "prova": {"x"}, **({"verbete": {n}} if verbete else {}), **k}
    achados = {"Q1": a("Rui Direto"), "Q2": a("Rui Escritor", oficio=escritor), "Q3": a("Rui Ator"), "Q4": a("Rui Estrangeiro"), "Q5": a("Rui Sociólogo", oficio=escritor), "Q6": a("Rui Novo", "2012"),
               "Q7": a("Rui Sem Verbete", verbete=False), "Q8": a("Rui Base"), "Q9": a("Ana Lima", "1901"), "Q10": a("Eva Reis", ""), "Q11": a("Ivo Sá", "1900"), "Q12": a("Osvaldo Santiago", "1902"),
               "Q13": a("Rui Dois Anos", nasc={"1950", "1951"}), "Q14": a("Rui Decidido", oficio=escritor, verbete=False), "Q15": a("Rui Recusado"), "Q16": a("Rui (poeta)", nome={"Rui Souza Poeta"}), "Q17": a("Rui Menor Decidido", "2015"), "Q18": a("Jomard Muniz de Britto", "1937"), "Q19": a("Maria Cavalcanti de Sousa", "1943"), "Q20": a("José Francisco Borges", "1935"), "Q21": a("Rui Só Escritor", oficio=escritor),
               "Q22": a("Pagu", "1910"), "Q23": a("Adelina Correia Lyrio", "1863"), "Q24": a("Sylvan Paezzo", "1937"), "Q25": a("Segundo Wanderley", "1860", morte={"1909"})}
    textos = {i: "Fulano (Recife, 1950) é poeta brasileiro." for i, x in achados.items() if "verbete" in x} | {"Q3": "Rui é um ator brasileiro.", "Q4": "Rui (Rio de Janeiro, 1950) foi um poeta estadunidense.", "Q5": "Rui é um sociólogo brasileiro.", "Q21": "Rui é um escritor brasileiro."}
    decisoes = {i: {"decisao": d, "generos": g, "motivo": "m"} for i, d, g in (("Q14", "entra", "romance"), ("Q15", "nao_entra", ""), ("Q17", "entra", ""))}
    linhas, revisar = coleta.linhas_wikidata(achados, textos, [P("rui", "Outro Nome", wd="Q8")], [U("Ana_Lima", "Ana Lima", "1900"), U("Eva_Reis", "Eva Reis", "1920", "1"), U("Ivo_Sá", "Ivo Sá", "1850", "1"), U("Osvaldo_Nery_Santiago", "Osvaldo Nery Santiago", "1902"),
                                              U("Jornard", "Jornard José Muniz de Brito", "1937", "1"), U("Maria", "Maria Cavalcânti Sousa", "1934", "2"), U("Francisco", "Francisco José Borges", "1819", "2"),
                                              U("Pagu", "Pagu", "1910"), U("Adelina", "Adelina Lírio", "1863"), U("Silvan", "Silvan Paezzo", "", "1"), U("Manuel", "Manuel Segundo Vanderlei", "1864") | {"ano_morte": "1909"}],
                                             {}, decisoes, {"1": "Recife"}, "2026-12-24")
    L, S = {l["id"]: l for l in linhas}, {r["id"]: r["situacao"] for r in revisar}
    assert {i: l["entrada"] for i, l in L.items()} == {"Q1": "direta", "Q13": "direta", "Q14": "conferida", "Q16": "direta", "Q20": "direta"}
    assert S == {"Q2": "espera", "Q3": "espera", "Q4": "espera", "Q5": "fora", "Q7": "espera", "Q8": "ja_esta", "Q9": "ja_esta", "Q10": "ja_esta", "Q11": "espera", "Q12": "espera", "Q13": "oculto", "Q15": "fora", "Q18": "espera", "Q19": "espera", "Q21": "espera", "Q22": "ja_esta", "Q23": "espera", "Q24": "espera", "Q25": "espera"}
    assert L["Q13"]["ano_nascimento"] == "" and L["Q14"]["generos_literarios"] == "romance" and L["Q14"]["url"].endswith("/Q14") and L["Q1"]["generos_literarios"] == "poesia"
    assert L["Q16"]["nome"] == "Rui" and L["Q16"]["url"] == "https://pt.wikipedia.org/wiki/Rui_%28poeta%29"
    with pytest.raises(ValueError, match="Q1 tem a decisão"):
        coleta.linhas_wikidata({"Q1": a("Rui Direto")}, {}, [], [], {}, {"Q1": {"decisao": "sim"}}, {}, "2026-12-24")


def _wikidata_falso(monkeypatch, tmp_path, argv, excluidos=(), antigas=()):
    base = [{"p": "http://www.wikidata.org/entity/" + q} for q in ("Q1", "Q2", "Q3")]
    fatos = [{"p": b["p"], "k": k, "v": v} for b in base for k, v in (("rotulo", "Pessoa " + b["p"][-2:]), ("verbete", "Pessoa " + b["p"][-2:]), ("oficio", "http://www.wikidata.org/entity/Q49757"), ("municipio", "26" if b["p"].endswith("3") else "11"))]
    monkeypatch.setattr(coleta, "_sparql", lambda q: base if "P27" in q else [f for f in fatos if "wd:" + f["p"][-2:] in q] if "rdfs:label" in q else [])
    monkeypatch.setattr(coleta, "_territorios", lambda: {"11": {"tipo": "municipio", "nome": "Recife", "pai": "1"}, "1": {"tipo": "uf", "nome": "Pernambuco", "sigla": "PE", "pai": "0"},
                                                         "26": {"tipo": "municipio", "nome": "Natal", "pai": "2"}, "2": {"tipo": "uf", "nome": "Rio Grande do Norte", "sigla": "RN", "pai": "0"}})
    monkeypatch.setattr(coleta, "_wikidata_csv", lambda n: [{"id": i} for i in excluidos] if n == "excluidos" else [])
    monkeypatch.setattr(coleta, "_ufsc_csv", lambda n: [])
    monkeypatch.setattr(coleta, "introducoes", lambda ts: {t: "É poeta brasileiro." for t in ts})
    monkeypatch.setattr(coleta, "ler", lambda n: list(antigas) if n == "autor_wikidata" else [])
    monkeypatch.setattr(coleta, "BRUTO", tmp_path)
    (tmp_path / "autores-wikidata").mkdir()
    gravado = []
    monkeypatch.setattr(coleta, "gravar", lambda nome, linhas: gravado.extend(linhas))
    monkeypatch.setattr(coleta.sys, "argv", ["coleta.py", "autores_wikidata", *argv])
    return gravado


def test_autores_wikidata_um_estado_por_vez(monkeypatch, tmp_path):  # CA-46.13, D62
    velha = lambda i, uf: {"id": i, "uf": uf, "municipio": ""}
    gravado = _wikidata_falso(monkeypatch, tmp_path, ["PE"], excluidos=["Q2"], antigas=[velha("Q1", ""), velha("Q2", "PE"), velha("Q9", "SP")])
    coleta.autores_wikidata()
    assert [(l["id"], l["uf"]) for l in gravado] == [("Q1", "PE"), ("Q9", "SP")]  # refaz quem ficou sem lugar, não traz quem pediu para sair, não mexe nos outros estados
    assert "Q2" not in (tmp_path / "autores-wikidata" / "revisar.csv").read_text(encoding="utf-8")


@pytest.mark.parametrize("excluidos,antigas,erro", [(["Q7"], [], "Q7"), ([], [{"id": f"Q{i}", "uf": "PE", "municipio": ""} for i in range(1, 5)], "antes eram 4")])
def test_autores_wikidata_para_sem_gravar(monkeypatch, tmp_path, excluidos, antigas, erro):  # CA-46.13, D62
    gravado = _wikidata_falso(monkeypatch, tmp_path, ["PE"], excluidos, antigas)
    with pytest.raises(SystemExit, match=erro):
        coleta.autores_wikidata()
    assert not gravado


def test_bau_le_tudo_apesar_da_janela():
    """A busca do BAU corta em 10.000. A leitura por ano e por editora tem de trazer todas as obras, com e sem ano."""
    import urllib.parse as u
    acervo = [{"id": f"{i:05}", "ano": None if i % 3 == 0 else 2018 + i % 10, "casa": f"c{i % 120:03}"} for i in range(26000)]

    def item(o):
        return {"id": o["id"], "slug": o["id"], "original_title": o["id"], "original_language": "por", "genre": "novel", "brazilian_basis": [], "source": {"class": "scl_import"},
                "first_published_year": None, "credits": [{"person": "p", "name": "P", "role": "A01"}], "publishers": [{"id": o["casa"], "name": o["casa"]}], "imprints": []}

    def get(url):
        q = dict(u.parse_qsl(u.urlsplit(url).query))
        r = [o for o in acervo if "year_from" not in q or (o["ano"] and int(q["year_from"]) <= o["ano"] <= int(q.get("year_to", 9999)))]
        if "publisher" in q:
            r = [o for o in r if o["casa"] in q["publisher"].split(",")]
        if q.get("sort") == "year":
            r.sort(key=lambda o: (o["ano"] is None, o["ano"] or 0))
        elif q.get("sort") == "title_desc":
            r.reverse()
        if "stats" in url:
            return {"total": {"value": len(r)}}
        i, n = int(q.get("cursor", 0)), int(q["size"])
        fim = min(i + n, len(r), 10000)
        url2 = url.replace(f"cursor={i}", f"cursor={fim}") if fim < min(len(r), 10000) else None
        return {"count": {"kind": "exact" if len(r) < 10000 else "at_least", "n": min(len(r), 10000)}, "next": url2, "results": [item(o) for o in r[i:fim]]}

    obras = coleta.bau_genero(get, "novel", "no")
    assert set(obras) == {o["id"] for o in acervo}
    assert obras["00002"]["ano"] == 2020 and obras["00000"]["ano"] is None and obras["00001"]["creditos"] == [["p", "P", "A01"]]


def test_bau_casar_so_completa_quem_tem_livro_em_comum():  # CA-48.5
    w = lambda i, t, ano, eds=("Casa",), nome="Ana Sá": {"id": i, "slug": i, "titulo": t, "ano": ano, "creditos": [["x", nome, "A01"]], "editoras": [["e", n] for n in eds]}
    pessoas = [{"id": "ana", "nome": "Ana Sá"}, {"id": "bia", "nome": "Bia Lu"}]
    obras = [{"id": o, "titulo": t, "ano_publicacao": "", "editora_id": ed} for o, t, ed in
             (("mar", "Mar", ""), ("rio", "Rio: contos", "ed"), ("lago", "Lago - volume 1", ""), ("foz", "Foz", ""), ("cais", "Cais", ""))]
    autoria = [{"obra_id": o, "pessoa_id": p, "papel": "autor"} for o, p in (("mar", "ana"), ("rio", "ana"), ("lago", "ana"), ("foz", "ana"), ("cais", "bia"))]
    indicacoes = [{"obra_id": o, "ano": "2010"} for o in ("mar", "rio", "lago", "foz", "cais")]
    works = [w("mar-novo", "Mar", 2024), w("mar-1", "Mar", 2009), w("rio-1", "Rio", 2011), w("lago-2", "Lago - volume 2", 2010), w("foz-1", "Foz", 2008),
             w("outro-b", "Outro", None), w("outro-a", "Outro", 2015), w("homonima", "Nada a ver", 2010, nome="Bia Lu"), w("auto", "Só meu", 2020, ("Autopublicação",))]
    r = coleta.bau_casar(pessoas, obras, autoria, indicacoes, {"foz"}, works)
    assert r["obras"] == {"foz": [None, "Casa", "foz-1"], "mar": [2009, "Casa", "mar-1"], "rio": [2011, "", "rio-1"]}  # reedição de 2024 e ano já conferido não entram
    assert r["pessoas"] == {"ana": [["Outro", 2015, "Casa", "outro-a"], ["Lago - volume 2", 2010, "Casa", "lago-2"]]}  # só o nome igual não basta


def test_bau_novos_separa_quem_precisa_de_conferencia():  # CA-48.8
    def w(i, titulo, *nomes, br=True, ed="Casa"):
        return {"id": i, "slug": i, "titulo": titulo, "ano": 2020, "base": ["bb_author"] if br else [], "creditos": [[n, n, "A01"] for n in nomes], "editoras": [["e", ed]], "selos": []}
    dois = lambda k, nome, **m: [w(f"{k}1", "Um", nome, **m), w(f"{k}2", "Dois", nome, **m)]
    works = [*dois("a", "Ana Nova"), w("a3", "Um", "Ana Nova"), w("a4", "Solo", "Ana Nova", ed="Autopublicação"), *dois("b", "Já Aqui"), *dois("c", "Lírio Sá"), *dois("d", "Editora Mar"),
             *dois("f", "William Fora"), *dois("g", "Sem País", br=False), *dois("h", "Só Auto", ed="Autopublicação"), w("i1", "Um", "Um Livro"), *dois("k", "Rita Lua"), *dois("l", "Rita Maria Lua"), w("k3", "Três", "Rita Lua"), *dois("m", "Joel Mar"), *(w(f"j{k}", f"T{k}", "Rui Antologia", "B C", "D E", "F G") for k in "12")]
    dentro, conferir = coleta.bau_novos(works, ["Já Aqui", "Lyrio Sá"], {"william-fora"}, {"um": {"joel-silva-mar"}})
    assert set(dentro) == {"ana-nova", "rita-lua"} and dentro["ana-nova"] == ["Ana Nova", [["Dois", 2020, "Casa", "a2"], ["Um", 2020, "Casa", "a1"]]]
    assert [(c["nome"], c["motivo"].split()[0]) for c in conferir] == [("Editora Mar", "não"), ("Joel Mar", "mesmo"), ("Lírio Sá", "grafia"), ("Sem País", "sem"), ("William Fora", "estrangeiro"), ("Rita Maria Lua", "mesmo")]


def test_bau_lista_segue_as_paginas_sem_dado_de_contato():
    paginas = {"/v1/x?size=200": {"results": [{"id": 1, "identifiers": [{"value": "cnpj"}], "imprints": [{"id": 9, "image": {}}]}], "next": "/p2"}, "/p2": {"results": [{"id": 2, "social": []}], "next": None}}
    assert coleta.bau_lista(paginas.get, "x") == [{"id": 1, "imprints": [{"id": 9}]}, {"id": 2}]
