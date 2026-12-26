"""Ferramentas de coleta (PLANO_COLETA.md). Uso:
  python coleta.py normalizar   # dados/premio.csv + dados/coleta/<premio>/{edicoes,categorias_edicao,lista_*,jurados_*,homenageados}.csv → dados/*.csv (preserva enriquecimentos)
  python coleta.py wikidata     # pré-preenche gênero/nascimento de pessoas sem QID; candidatos em dados/coleta/wikidata_candidatos.csv
  python coleta.py aplicar_pessoas  # incorpora dados/coleta/pessoas_*.csv (pesquisa de nascimento e raça)
  python coleta.py verificar    # confere se cada raca_trecho aparece na página de raca_fonte
  python coleta.py midia        # foto (Commons, licença livre) e verbete da pt.wikipedia das pessoas com QID → dados/pessoa_midia.csv
  python coleta.py anos         # ano de publicação das obras sem ano: Google Books e Open Library, com fonte (RF-39, DB-16) → dados/obra_ano.csv
                                # com GOOGLE_BOOKS_KEY no ambiente usa a cota da sua chave; `anos paginas` junta dados/coleta/anos/paginas.csv
  python coleta.py imagens      # fotos e capas com direitos reservados (dados/coleta/imagens/*, D34) → dados/pessoa_foto.csv, dados/obra_capa.csv
  python coleta.py editoras_novas  # editoras que apareceram no SNEL e no Wikidata → dados/coleta/editoras/novas.csv (RF-37)
  python coleta.py ufsc [--forcar]  # autores do acervo da UFSC nascidos no Brasil → dados/autor_ufsc.csv (RF-42; uns 50 min, por causa do limite da Wikipédia)
  python coleta.py autores_wikidata [UF] [--forcar]  # autores literários do Wikidata que faltam aqui → dados/autor_wikidata.csv (RF-46; com a UF, só aquele estado)
  python coleta.py bau          # obras literárias brasileiras do BAU, pela API pública → dados/coleta/bau/bruto/ (fora do git; umas 4 h, por causa do limite de 500 pedidos por hora)
  python coleta.py bau_perfis   # ano, editora e livros do BAU para quem já está na base → web/bau/*.json
  python coleta.py bau_autores  # piloto: autores do BAU que não estão no site → web/bau-autores/ (fora do git; só o app local usa)
  python coleta.py malha        # limites das UFs (IBGE, malha mínima) → web/br-uf.json
"""
import collections
import concurrent.futures
import csv
import datetime
import functools
import difflib
import glob
import gzip
import hashlib
import html
import itertools
import json
import os
import re
import subprocess
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

RAIZ = Path(__file__).parent
DADOS = RAIZ / "dados"
BRUTO = DADOS / "coleta"
UA = "Literadados (https://literadados.guma.digital)"

CAMPOS = {
    "obra_mapeada": ["obra_id", "municipio", "isbn", "ambientada", "fonte", "verificado_em"],
    "editora_mapeada": ["editora_id", "municipio", "tipo", "site", "situacao", "ano_encerramento", "fonte", "verificado_em"],
    "pessoa_atuacao": ["pessoa_id", "municipio", "fonte", "verificado_em"],
    "mapeamento_autoria": ["obra_id", "pessoa_id", "papel"],
    "pessoa": ["id", "nome", "wikidata", "genero", "genero_fonte", "genero_evidencia", "raca", "raca_evidencia", "raca_fonte", "raca_trecho", "raca_busca",
               "ano_nascimento", "municipio_nascimento", "uf_nascimento", "pais_nascimento", "nascimento_fonte", "revisado_em"],
    "editora": ["id", "nome", "grupo", "municipio_sede", "uf_sede"],
    "editora_wikidata": ["wikidata", "editora_id", "nome", "municipio", "uf", "ano_fundacao", "ano_encerramento", "site"],
    "livraria_cidade": ["municipio", "candidatas", "descartadas", "sem_sinal", "conferido_em", "observacao"],
    "autor_ufsc": ["id", "nome", "genero", "ano_nascimento", "ano_morte", "municipio", "uf", "obras", "url", "pessoa_id", "consultado_em"],
    "autor_wikidata": ["id", "nome", "genero", "ano_nascimento", "ano_morte", "municipio", "uf", "generos_literarios", "url", "entrada", "consultado_em"],
    "obra": ["id", "titulo", "editora_id", "ano_publicacao"],
    "obra_ano": ["obra_id", "ano", "fonte", "pagina"],
    "autoria": ["premio_id", "obra_id", "pessoa_id", "papel"],
    "edicao": ["premio_id", "ano", "regime", "obras", "fonte"],
    "edicao_contexto": ["premio_id", "ano", "texto", "fontes", "revisar"],
    "categoria_edicao": ["premio_id", "ano", "nome_original", "categoria", "vagas_lista", "vagas_curta", "vagas_premio", "etapa_lista", "fonte"],
    "indicacao": ["premio_id", "ano", "nome_original", "obra_id", "lista_curta", "colocacao", "editora_id", "fonte"],
    "jurado": ["premio_id", "ano", "nome_original", "pessoa_id", "fonte"],
    "distincao": ["premio_id", "ano", "nome_original", "pessoa_id", "fonte"],
    "obra_capa": ["obra_id", "capa_url", "fonte", "pagina"],
    "pessoa_foto": ["pessoa_id", "foto_url", "pagina", "fonte"],
}


def slug(s: str) -> str:
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


def ler(nome: str) -> list[dict]:
    p = DADOS / f"{nome}.csv"
    return list(csv.DictReader(p.open(encoding="utf-8"))) if p.exists() else []


def gravar(nome: str, linhas: list[dict]):
    with (DADOS / f"{nome}.csv").open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=CAMPOS[nome], extrasaction="ignore")
        w.writeheader()
        w.writerows(linhas)


def nomes(campo: str) -> list[str]:
    return [n.strip() for n in (campo or "").split("|") if n.strip()]


CAMPOS_REVISAR = ["nome", "pessoa_id", "motivo", "wikidata_base", "premios_base"]


def normalizar():
    pessoas = {p["id"]: p for p in ler("pessoa")}
    editoras = {e["id"]: e for e in ler("editora")}
    obras, autoria, indicacoes, jurados, distincoes = {}, set(), {}, {}, {}

    # Coedição: vale a 1ª editora. "A / B" e "A | B" sempre ("S/A" é sufixo: só " / " com espaços); "A e B", "A - B" e
    # "A, B" só quando TODAS as partes já são editoras conhecidas, porque " e " também está em nomes ("Cultura e Barbárie").
    conhecidas = set(editoras)
    enr_arq0 = BRUTO / "editoras_enriquecidas.csv"
    if enr_arq0.exists():
        conhecidas |= {e["id"] for e in csv.DictReader(enr_arq0.open(encoding="utf-8"))}
    sufixos = ("", "-pt", "-ao", "-mz", "-cv", "-gw", "-st", "-tl", "-sem-pais")  # a mesma editora, de outro país ou sem país
    conhecida = lambda nome: any(slug(nome) + s in conhecidas or slug(nome) + s in editoras for s in sufixos)  # da base ou desta execução

    def editora_principal(celula: str) -> str:
        eds = [e.strip() for e in re.split(r"\|| +/ +", celula) if e.strip()]
        if not eds:
            return ""
        partes = [p.strip() for p in re.split(r" e | - | – |, ", eds[0]) if p.strip()]
        return partes[0] if len(partes) > 1 and all(conhecida(p) for p in partes) else eds[0]

    # Um prêmio por pasta (dados/coleta/<premio>/), na ordem de premio.csv (coluna `ordem`; 1 = o padrão do painel, DA-4):
    # o Jabuti vem primeiro, e os ids atuais (fotos, capas, links) não mudam quando entra outro prêmio (design D31).
    premios = sorted(ler("premio"), key=lambda p: (int(p.get("ordem") or 99), p["id"]))
    ordem = {pr["id"]: k for k, pr in enumerate(premios)}

    # Casamento de pessoa entre prêmios (CA-26.5). dados/coleta/<premio>/casamentos.csv (nome, wikidata, pessoa_id):
    # pessoa_id = decisão humana (um id da base, ou "nova" para homônimo); wikidata = QID conferido, que casa com quem
    # já tem esse QID. Sem isso, o nome casa sozinho, mas o casamento com pessoa de um prêmio anterior na ordem vai para
    # casamentos_revisar.csv do prêmio que chegou depois. Dentro do mesmo prêmio, o nome continua sendo a identidade.
    casam = {}
    for pr in premios:
        arq = BRUTO / pr["id"] / "casamentos.csv"
        casam[pr["id"]] = {c["nome"]: c for c in csv.DictReader(arq.open(encoding="utf-8"))} if arq.exists() else {}
    if any((c.get("pessoa_id") or "").strip() == "nova" for c in casam.get(premios[0]["id"], {}).values()):
        raise SystemExit(f"{premios[0]['id']}/casamentos.csv: 'nova' não vale no prêmio padrão (renomearia quem já está na base)")
    por_qid = {p["wikidata"]: i for i, p in pessoas.items() if p.get("wikidata")}
    revisar = {pr["id"]: {} for pr in premios}

    def arquivos(pr: dict, padrao: str) -> list[Path]:
        # Listas: 2010+ primeiro, para os ids de obra dessas edições não mudarem quando entra a série histórica (um título
        # antigo igual recebe o sufixo -ano, não o contrário). Jurados: em ordem de nome.
        fs = glob.glob(str(BRUTO / pr["id"] / padrao))
        ano = lambda f: int(m.group(1)) if (m := re.search(r"(\d{4})", Path(f).name)) else 9999
        return [Path(f) for f in sorted(fs, key=lambda f: (ano(f) < 2010, f))]

    # 1ª passada: em que prêmios cada nome aparece (listas e júri), para que a revisão independa da ordem de leitura.
    premios_do_nome = {}
    for pr in premios:
        for arq in arquivos(pr, "lista_*.csv"):
            for r in csv.DictReader(open(arq, encoding="utf-8")):
                for n in nomes(r["autores"]) + nomes(r["ilustradores"]) + nomes(r.get("organizadores")):
                    premios_do_nome.setdefault(slug(n), set()).add(pr["id"])
        for arq in arquivos(pr, "jurados_*.csv") + arquivos(pr, "homenageados.csv"):
            for r in csv.DictReader(open(arq, encoding="utf-8")):
                premios_do_nome.setdefault(slug(r["nome"]), set()).add(pr["id"])

    def pessoa(nome: str, premio_id: str) -> str:
        c = casam[premio_id].get(nome, {})
        decisao, qid = (c.get("pessoa_id") or "").strip(), (c.get("wikidata") or "").strip()
        base = slug(nome)
        if decisao == "nova":
            pid = f"{base}-{premio_id.replace('mapeamento/', 'm')}"
        elif decisao:
            if decisao not in pessoas:
                raise SystemExit(f"{premio_id}/casamentos.csv: {nome} → pessoa_id {decisao} não existe")
            pid = decisao
        elif qid and qid in por_qid:
            pid = por_qid[qid]
        else:
            pid = base
            ja = pessoas.get(pid, {}).get("wikidata")
            antes = {p for p in premios_do_nome.get(base, set()) if ordem[p] < ordem[premio_id]}
            if qid and ja and ja != qid:  # mesmo nome, outra pessoa no Wikidata: homônimo
                if ordem[premio_id] == 0:  # no prêmio padrão, isso tiraria as indicações de quem já está na base
                    raise SystemExit(f"{premio_id}/casamentos.csv: {nome} com QID diferente ({qid} × {ja}) no prêmio padrão: corrija a base")
                pid = f"{base}-{premio_id.replace('mapeamento/', 'm')}"
                revisar[premio_id][nome] = {"nome": nome, "pessoa_id": pid, "motivo": f"QID diferente ({qid} × {ja}): criada pessoa nova",
                                            "wikidata_base": ja, "premios_base": ",".join(sorted(antes))}
            elif qid and not ja and pid in pessoas:  # QID conferido para quem já está na base sem QID: grava e vale
                pessoas[pid]["wikidata"], por_qid[qid] = qid, pid
            elif antes:
                revisar[premio_id][nome] = {"nome": nome, "pessoa_id": pid, "motivo": "casou só pelo nome com pessoa de outro prêmio",
                                            "wikidata_base": ja or "", "premios_base": ",".join(sorted(antes))}
        if pid not in pessoas:
            pessoas[pid] = {"id": pid, "nome": nome, "genero": "nao_identificado", "raca": "sem_declaracao"}
            if qid and qid not in por_qid:
                pessoas[pid]["wikidata"], por_qid[qid] = qid, pid
        return pid

    # Casamento de obra (CA-26.5): mesmo título e a MESMA PESSOA na autoria (na antologia sem autor, o organizador).
    # Só o sobrenome em comum não junta (juntaria "Poesia reunida" de dois Silva): vira outra obra, com o ano no id, e as
    # pessoas vão para revisão. Se forem a mesma pessoa, a decisão em casamentos.csv junta pessoa e, com ela, a obra.
    por_titulo, por_chave = {}, {}
    PALAVRAS_VAZIAS = {"de", "do", "da", "dos", "das", "o", "a", "os", "as", "e", "um", "uma"}

    def chave_titulo(titulo: str) -> str:
        """Título sem subtítulo (depois de ':', ' – ', ' - ' ou entre parênteses), sem artigos/preposições e sem espaços:
        "Canalha! – Crônicas" = "Canalha!", "Tapete de silêncio" = "Tapete do silêncio", "AvóDezanove" = "Avó dezenove"."""
        t = re.split(r":| – | - | \(", titulo)[0]
        return "".join(p for p in slug(t).split("-") if p not in PALAVRAS_VAZIAS)

    def juntar(o: dict, nomes_, pids, ed_id, premio_id):
        o["_pids"] |= set(pids)
        o["_sob"] |= {sobrenome(x) for x in nomes_} - {""}  # coautor novo também conta para o aviso de sobrenome
        o["_premios"].add(premio_id)
        o["editora_id"] = o["editora_id"] or ed_id  # 1ª editora não vazia, só para o perfil e o JSON compacto
        return o["id"]

    # Decisão humana para livro (como casamentos.csv para pessoa): dados/coleta/<premio>/obras_casamentos.csv
    # (titulo, obra_id) junta um título da lista daquele prêmio a uma obra já existente, quando a grafia muda demais
    # ("Avó dezenove" × "AvóDezanove", "Meridiano celeste & bestiário" × "Meridiano Celeste").
    obra_decidida = {}
    for pr in premios:
        arq = BRUTO / pr["id"] / "obras_casamentos.csv"
        if arq.exists():
            obra_decidida.update({(pr["id"], c["titulo"]): c["obra_id"] for c in csv.DictReader(arq.open(encoding="utf-8"))})

    def obra(titulo: str, nomes_: list[str], pids: list[str], ano: str, ed_id: str, premio_id: str) -> str:
        if (premio_id, titulo) in obra_decidida:
            oid = obra_decidida[(premio_id, titulo)]
            if oid not in obras:
                raise SystemExit(f"{premio_id}/obras_casamentos.csv: '{titulo}' → obra {oid} não existe (ainda)")
            return juntar(obras[oid], nomes_, pids, ed_id, premio_id)
        base = slug(titulo)
        for oid in por_titulo.get(base, []):
            o = obras[oid]
            if o["_pids"] & set(pids) or not (o["_pids"] or pids):
                return juntar(o, nomes_, pids, ed_id, premio_id)
        # Entre prêmios, a grafia do título varia ("Tapete de/do silêncio"): com a MESMA pessoa na autoria, a chave
        # tolerante junta. Dentro do mesmo prêmio, não (lá a grafia já é uma só, e "Poesia completa: vol. 2" é outra obra).
        for oid in por_chave.get(chave_titulo(titulo), []):
            o = obras[oid]
            if o["_pids"] & set(pids) and premio_id not in o["_premios"]:
                return juntar(o, nomes_, pids, ed_id, premio_id)
        for oid in por_titulo.get(base, []):
            for n, p in zip(nomes_, pids):
                decidido = any((casam[premio_id].get(n, {}).get(k) or "").strip() for k in ("pessoa_id", "wikidata"))
                if sobrenome(n) and sobrenome(n) in obras[oid]["_sob"] and not decidido:
                    revisar[premio_id][n] = {"nome": n, "pessoa_id": p, "wikidata_base": "", "premios_base": "",
                                             "motivo": f"'{titulo}' já existe como {oid} ({', '.join(sorted(obras[oid]['_pids']))}), com o mesmo sobrenome: "
                                                       "se for a mesma pessoa, decida em casamentos.csv e a obra se junta"}
        oid, n = (base if base not in obras else f"{base}-{ano}"), 2
        while oid in obras:
            oid, n = f"{base}-{ano}-{n}", n + 1
        obras[oid] = {"id": oid, "titulo": titulo, "editora_id": ed_id, "_sob": {sobrenome(x) for x in nomes_} - {""}, "_pids": set(pids),
                      "_premios": {premio_id}}
        por_titulo.setdefault(base, []).append(oid)
        por_chave.setdefault(chave_titulo(titulo), []).append(oid)
        return oid
    edicoes, cats = [], []
    for pr in premios:
        pasta = BRUTO / pr["id"]
        edicoes += [{**e, "premio_id": pr["id"]} for e in csv.DictReader((pasta / "edicoes.csv").open(encoding="utf-8"))]
        cats += [{**c, "premio_id": pr["id"]} for c in csv.DictReader((pasta / "categorias_edicao.csv").open(encoding="utf-8"))]
    gravar("edicao", edicoes)
    gravar("categoria_edicao", cats)

    # Um prêmio de cada vez, listas e depois júri: a revisão de um nome vai sempre para o prêmio que chegou depois.
    # Conjunto da obra (RF-30, D36): homenageados.csv (ano, nome_original, nome, fonte_1, fonte_2) → distincao.
    for premio_id, arq, tipo in [(pr["id"], a, t) for pr in premios for t in ("lista", "homenageados", "jurados")
                                 for a in arquivos(pr, "homenageados.csv" if t == "homenageados" else f"{t}_*.csv")]:
        if tipo == "homenageados":
            for r in csv.DictReader(open(arq, encoding="utf-8")):
                pid = pessoa(r["nome"], premio_id)
                distincoes[(premio_id, r["ano"], r["nome_original"], pid)] = {
                    "premio_id": premio_id, "ano": r["ano"], "nome_original": r["nome_original"], "pessoa_id": pid,
                    "fonte": " ; ".join(f for f in (r.get("fonte_1"), r.get("fonte_2")) if f)}
            continue
        if tipo == "jurados":
            for r in csv.DictReader(open(arq, encoding="utf-8")):
                pid = pessoa(r["nome"], premio_id)
                jurados[(premio_id, r["ano"], r["nome_original"], pid)] = {
                    "premio_id": premio_id, "ano": r["ano"], "nome_original": r["nome_original"], "pessoa_id": pid, "fonte": r["fonte"]}
            continue
        for r in csv.DictReader(open(arq, encoding="utf-8")):
            autores = nomes(r["autores"])
            ed_nome = editora_principal(r["editora"] or "")
            # Editora de outro país (coluna opcional editora_pais, ISO): outra editora, mesmo com o mesmo nome de uma
            # brasileira (Companhia das Letras de Lisboa ≠ de São Paulo). Id e nome levam o país; sede no exterior.
            # Num prêmio que tem a coluna, país VAZIO = não se sabe (coedição entre países, selo com casa nos dois):
            # editora à parte, sem sede, em vez de herdar a sede da brasileira de mesmo nome.
            ed_pais = (r.get("editora_pais") or "").strip().upper()
            estrangeira = bool(ed_nome) and ed_pais not in ("", "BR")
            sem_pais = bool(ed_nome) and "editora_pais" in r and not ed_pais
            ed_id = (slug(f"{ed_nome} {ed_pais}") if estrangeira else slug(f"{ed_nome} sem pais") if sem_pais else slug(ed_nome)) if ed_nome else ""
            if ed_id:
                editoras.setdefault(ed_id, {"id": ed_id, "nome": f"{ed_nome} ({ed_pais})", "uf_sede": "EX"} if estrangeira
                                    else {"id": ed_id, "nome": f"{ed_nome} (país não informado)"} if sem_pais else {"id": ed_id, "nome": ed_nome})
            orgs = [n for n in nomes(r.get("organizadores")) if n not in autores]  # fora das contagens (design D14)
            pa, po = [pessoa(n, premio_id) for n in autores], [pessoa(n, premio_id) for n in orgs]
            oid = obra(r["titulo"], autores or orgs, pa or po, r["ano"], ed_id, premio_id)
            autoria.update((premio_id, oid, p, "autor") for p in pa)  # crédito do próprio prêmio (RF-26)
            autoria.update((premio_id, oid, p, "organizador") for p in po)
            for n in nomes(r["ilustradores"]):
                if n not in autores:
                    autoria.add((premio_id, oid, pessoa(n, premio_id), "ilustrador"))
            fonte = " ; ".join(f for f in (r["fonte_1"], r["fonte_2"]) if f)
            indicacoes[(premio_id, r["ano"], r["nome_original"], oid)] = {
                "premio_id": premio_id, "ano": r["ano"], "nome_original": r["nome_original"], "obra_id": oid,
                "lista_curta": r["lista_curta"], "colocacao": r["colocacao"], "fonte": fonte, "_ed": ed_id}

    # Mapeamento (RF-34, D40): dados/coleta/mapeamento/<código do município>/, como mais uma fonte, depois de todos os prêmios
    # (os ids atuais não mudam). Mesmo casamento de pessoa e obra (casamentos.csv, obras_casamentos.csv). remocoes.csv
    # (pessoa_id): quem pediu para sair do mapeamento não volta numa coleta futura (CA-34.11); a trajetória nos prêmios fica.
    terr = {l["codigo"]: l for l in csv.DictReader((DADOS / "territorio.csv").open(encoding="utf-8"))} if (DADOS / "territorio.csv").exists() else {}
    mapa = {"obra_mapeada": {}, "editora_mapeada": {}, "pessoa_atuacao": {}, "mapeamento_autoria": set()}
    for pasta in sorted(p for p in (BRUTO / "mapeamento").glob("*") if p.is_dir()) if (BRUTO / "mapeamento").exists() else []:
        mun, fonte_id = pasta.name, f"mapeamento/{pasta.name}"
        if mun not in terr:
            raise SystemExit(f"{fonte_id}: município {mun} não está em dados/territorio.csv")
        uf_mun = terr[terr[mun]["pai"]]["sigla"]
        ler_ = lambda nome: list(csv.DictReader((pasta / nome).open(encoding="utf-8"))) if (pasta / nome).exists() else []
        casam[fonte_id] = {c["nome"]: c for c in ler_("casamentos.csv")}
        ordem[fonte_id], revisar[fonte_id] = len(premios), {}
        obra_decidida.update({(fonte_id, c["titulo"]): c["obra_id"] for c in ler_("obras_casamentos.csv")})
        fora = {r["pessoa_id"] for r in ler_("remocoes.csv")}
        for r in ler_("editoras.csv"):
            eid = slug(r["nome"])
            editoras.setdefault(eid, {"id": eid, "nome": r["nome"], "municipio_sede": r.get("municipio_sede") or terr[mun]["nome"], "uf_sede": uf_mun})
            mapa["editora_mapeada"][(eid, mun)] = {"editora_id": eid, "municipio": mun, **{k: r.get(k, "") for k in
                                                   ("tipo", "site", "situacao", "ano_encerramento", "fonte", "verificado_em")}}
        for r in ler_("obras.csv"):
            pid_de = lambda n: pessoa(n, fonte_id)
            autores = [n for n in nomes(r["autores"]) if slug(n) not in fora]
            orgs = [n for n in nomes(r.get("organizadores")) if n not in autores and slug(n) not in fora]
            ilus = [n for n in nomes(r.get("ilustradores")) if n not in autores and slug(n) not in fora]
            if not (autores or orgs):
                continue
            pa, po = [pid_de(n) for n in autores], [pid_de(n) for n in orgs]
            if any(p in fora for p in pa + po):
                continue
            ed_id = slug(editora_principal(r.get("editora") or "")) if r.get("editora") else ""
            if ed_id:
                editoras.setdefault(ed_id, {"id": ed_id, "nome": editora_principal(r["editora"])})
            oid = obra(r["titulo"], autores or orgs, pa or po, r.get("ano") or "", ed_id, fonte_id)
            if r.get("ano") and not obras[oid].get("ano_publicacao"):
                obras[oid]["ano_publicacao"] = r["ano"]
            mapa["mapeamento_autoria"] |= {(oid, p, "autor") for p in pa} | {(oid, p, "organizador") for p in po}
            mapa["mapeamento_autoria"] |= {(oid, pid_de(n), "ilustrador") for n in ilus}
            mapa["obra_mapeada"][(oid, mun)] = {"obra_id": oid, "municipio": mun, "isbn": r.get("isbn", ""),
                                                "ambientada": "true" if (r.get("ambientada") or "").strip() in ("1", "true", "sim") else "false",
                                                "fonte": r["fonte"], "verificado_em": r["verificado_em"]}
        for r in ler_("pessoas.csv"):
            if slug(r["nome"]) in fora:
                continue
            pid = pessoa(r["nome"], fonte_id)
            if pid in fora:
                continue
            mapa["pessoa_atuacao"][(pid, mun)] = {"pessoa_id": pid, "municipio": mun, "fonte": r["fonte"], "verificado_em": r["verificado_em"]}
        print(f"mapeamento {mun}: {len(mapa['obra_mapeada'])} obras, {len(mapa['editora_mapeada'])} editoras, {len(mapa['pessoa_atuacao'])} pessoas com atuação")

    # Editoras: sede/grupo levantados à parte; `canonico` unifica duplicatas (ex.: "record" → "editora-record").
    enr_arq, alias = BRUTO / "editoras_enriquecidas.csv", {}
    if enr_arq.exists():
        enr = {e["id"]: e for e in csv.DictReader(enr_arq.open(encoding="utf-8"))}
        alias = {i: e["canonico"] for i, e in enr.items() if e.get("canonico") and e["canonico"] != i}
        for i in alias:  # grafia → grafia → canônica: vai até o fim da cadeia
            for _ in alias:
                alias[i] = alias.get(alias[i], alias[i])
        for o in obras.values():
            o["editora_id"] = alias.get(o["editora_id"], o["editora_id"])
        editoras = {i: {**e, **{k: enr[i][k] for k in ("nome", "grupo", "municipio_sede", "uf_sede")}} if i in enr else e
                    for i, e in editoras.items() if i not in alias}
        for i in set(alias.values()) - set(editoras):
            editoras[i] = {k: enr[i][k] for k in ("id", "nome", "grupo", "municipio_sede", "uf_sede")} if i in enr else {"id": i, "nome": i}
    # Editora por indicação (CA-26.6): a da própria linha ou, vazia, a de outra linha da MESMA edição (o Livro do Ano
    # repete a obra da categoria sem editora). Nunca a de outro ano ou prêmio: editora sem fonte da época fica vazia.
    da_edicao = {}
    for i in indicacoes.values():
        if i["_ed"]:
            da_edicao.setdefault((i["premio_id"], i["ano"], i["obra_id"]), alias.get(i["_ed"], i["_ed"]))
    for i in indicacoes.values():
        i["editora_id"] = alias.get(i["_ed"], i["_ed"]) or da_edicao.get((i["premio_id"], i["ano"], i["obra_id"]), "")

    gravar("pessoa", sorted(pessoas.values(), key=lambda p: p["id"]))
    # Só editoras usadas: grafias antigas e coedições que viraram canonico deixam de aparecer (a sede/grupo vive em
    # editoras_enriquecidas.csv, então nada se perde).
    for em in mapa["editora_mapeada"].values():
        em["editora_id"] = alias.get(em["editora_id"], em["editora_id"])
    usadas = {o["editora_id"] for o in obras.values()} | {i["editora_id"] for i in indicacoes.values()} | {e["editora_id"] for e in mapa["editora_mapeada"].values()}
    gravar("editora", sorted((e for e in editoras.values() if e["id"] in usadas), key=lambda e: e["id"]))
    gravar("obra", sorted(obras.values(), key=lambda o: o["id"]))
    gravar("autoria", [{"premio_id": pr, "obra_id": o, "pessoa_id": p, "papel": t} for pr, o, p, t in sorted(autoria)])
    gravar("indicacao", sorted(indicacoes.values(), key=lambda i: (i["premio_id"], i["ano"], i["nome_original"], i["obra_id"])))
    gravar("jurado", sorted(jurados.values(), key=lambda j: (j["premio_id"], j["ano"], j["nome_original"], j["pessoa_id"])))
    gravar("distincao", sorted(distincoes.values(), key=lambda d: (d["premio_id"], d["ano"], d["nome_original"], d["pessoa_id"])))
    for t in ("obra_mapeada", "editora_mapeada", "pessoa_atuacao"):
        gravar(t, [mapa[t][k] for k in sorted(mapa[t])])
    gravar("mapeamento_autoria", [{"obra_id": o, "pessoa_id": p, "papel": t} for o, p, t in sorted(mapa["mapeamento_autoria"])])
    for premio_id, linhas in revisar.items():  # refeito a cada execução; sem pendência, o arquivo some
        arq = BRUTO / premio_id / "casamentos_revisar.csv"
        if linhas:
            with arq.open("w", newline="", encoding="utf-8") as f:
                w = csv.DictWriter(f, fieldnames=CAMPOS_REVISAR)
                w.writeheader()
                w.writerows(sorted(linhas.values(), key=lambda l: l["nome"]))
        else:
            arq.unlink(missing_ok=True)
    pendentes = sum(map(len, revisar.values()))
    print(f"{len(pessoas)} pessoas, {len(editoras)} editoras, {len(obras)} obras, {len(indicacoes)} indicações, {len(jurados)} jurados, {len(distincoes)} distinções"
          + (f"; {pendentes} casamentos de pessoa para revisar (dados/coleta/<premio>/casamentos_revisar.csv)" if pendentes else ""))


GENERO = {"Q6581072": "mulher", "Q1052281": "mulher", "Q6581097": "homem", "Q2449503": "homem", "Q48270": "nao_binario"}


def api(**params) -> dict:
    """API de entidades do Wikidata (www.wikidata.org/w/api.php). Não depende do WDQS, que vive com limite de taxa."""
    url = "https://www.wikidata.org/w/api.php?" + urllib.parse.urlencode({**params, "format": "json"})
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    for tentativa in range(5):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code not in (429, 503) or tentativa == 4:
                raise
            time.sleep(int(e.headers.get("Retry-After") or 10))


def _claim(ent: dict, prop: str):
    for c in ent.get("claims", {}).get(prop, []):
        v = c.get("mainsnak", {}).get("datavalue", {}).get("value")
        if v is not None:
            return v
    return None


_ENT = {}


def entidades(ids: list[str]) -> dict:
    faltam = [i for i in dict.fromkeys(ids) if i and i not in _ENT]
    for k in range(0, len(faltam), 50):
        r = api(action="wbgetentities", ids="|".join(faltam[k:k + 50]), props="claims|labels|descriptions", languages="pt|pt-br|en")
        _ENT.update(r.get("entities", {}))
    return {i: _ENT.get(i, {}) for i in ids if i}


def _rotulo(ent: dict) -> str:
    for lang in ("pt", "pt-br", "en"):
        if lang in ent.get("labels", {}):
            return ent["labels"][lang]["value"]
    return ""


def uf_de(local: str, profundidade: int = 6) -> str:
    """Sobe por P131 (localizado em) até um item P31 = Q485258 (UF do Brasil) e devolve a sigla de P300."""
    atual = local
    for _ in range(profundidade):
        ent = entidades([atual]).get(atual, {})
        tipos = [c["mainsnak"].get("datavalue", {}).get("value", {}).get("id") for c in ent.get("claims", {}).get("P31", [])]
        if "Q485258" in tipos:
            return (_claim(ent, "P300") or "").replace("BR-", "")
        pai = _claim(ent, "P131")
        if not pai:
            return ""
        atual = pai["id"]
    return ""


def pais_de(local: str) -> str:
    """País do local de nascimento (P17), como ISO 3166-1 alfa-2 do item do país (P297), para quem nasceu fora do Brasil
    (DA-3). País histórico sem código ISO (ex.: Reino de Portugal) devolve vazio: confira à mão."""
    ent = entidades([local]).get(local, {})
    # Rank "preferred" primeiro e nada com data de fim (P582): Lviv ou Asmara têm países históricos listados antes.
    validas = [c for c in ent.get("claims", {}).get("P17", []) if c.get("rank") != "deprecated" and "P582" not in c.get("qualifiers", {})]
    validas.sort(key=lambda c: c.get("rank") != "preferred")
    pais = next((c["mainsnak"]["datavalue"]["value"]["id"] for c in validas if c.get("mainsnak", {}).get("datavalue")), "")
    if not pais:
        return ""
    return (_claim(entidades([pais]).get(pais, {}), "P297") or "").upper()


def nascimento_de(local: str) -> dict:
    """UF (Brasil) ou 'EX' + país (exterior) a partir do item do local de nascimento."""
    uf = uf_de(local)
    if uf:
        return {"uf_nascimento": uf, "pais_nascimento": ""}
    pais = pais_de(local)
    return {"uf_nascimento": "EX", "pais_nascimento": pais} if pais and pais != "BR" else {"uf_nascimento": "", "pais_nascimento": ""}


def wikidata():
    pessoas = ler("pessoa")
    alvo = [p for p in pessoas if not p.get("wikidata")]
    linhas = []
    for n, p in enumerate(alvo, 1):
        achados = api(action="wbsearchentities", search=p["nome"], language="pt", uselang="pt", type="item", limit=7).get("search", [])
        ents = entidades([a["id"] for a in achados])
        humanos = {q: e for q, e in ents.items() if any(c["mainsnak"].get("datavalue", {}).get("value", {}).get("id") == "Q5" for c in e.get("claims", {}).get("P31", []))}
        for q, e in humanos.items():
            gen = (_claim(e, "P21") or {}).get("id", "")
            nasc = (_claim(e, "P569") or {}).get("time", "")
            local = (_claim(e, "P19") or {}).get("id", "")
            linhas.append({"pessoa_id": p["id"], "nome": p["nome"], "qid": q, "rotulo": _rotulo(e), "n_candidatos": len(humanos),
                           "descricao": (e.get("descriptions", {}).get("pt") or e.get("descriptions", {}).get("en") or {}).get("value", ""),
                           "genero": GENERO.get(gen, ""), "ano_nascimento": nasc[1:5] if nasc.startswith("+") else "",
                           "municipio_nascimento": _rotulo(entidades([local]).get(local, {})) if local else "",
                           **(nascimento_de(local) if local else {"uf_nascimento": "", "pais_nascimento": ""})})
        if n % 20 == 0:
            print(f"  {n}/{len(alvo)}", flush=True)
    with (BRUTO / "wikidata_candidatos.csv").open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=["pessoa_id", "nome", "qid", "rotulo", "n_candidatos", "descricao", "genero", "ano_nascimento", "municipio_nascimento", "uf_nascimento", "pais_nascimento", "confirmado"])
        w.writeheader()
        w.writerows(linhas)
    com = {l["pessoa_id"] for l in linhas}
    unicos = sum(1 for p in alvo if sum(l["pessoa_id"] == p["id"] for l in linhas) == 1)
    print(f"{len(alvo)} pessoas sem QID; {len(com)} com algum candidato humano; {unicos} com candidato único")
    print("Confira, marque confirmado=1 e rode: python coleta.py aplicar_wikidata")


def aplicar_wikidata():
    pessoas = ler("pessoa")
    conf = {c["pessoa_id"]: c for c in csv.DictReader((BRUTO / "wikidata_candidatos.csv").open(encoding="utf-8")) if c.get("confirmado") == "1"}
    n = 0
    for p in pessoas:
        c = conf.get(p["id"])
        if not c:
            continue
        url = f"https://www.wikidata.org/wiki/{c['qid']}"
        p["wikidata"] = c["qid"]
        if p.get("genero", "nao_identificado") == "nao_identificado" and c["genero"]:
            p["genero"], p["genero_fonte"] = c["genero"], url
        if not p.get("uf_nascimento") and c["uf_nascimento"]:
            p["uf_nascimento"], p["municipio_nascimento"], p["nascimento_fonte"] = c["uf_nascimento"], c["municipio_nascimento"], url
            if c["uf_nascimento"] == "EX":  # fora do Brasil: país ISO (DA-3); vazio se o Wikidata não deu código
                p["pais_nascimento"] = c.get("pais_nascimento", "")
        if not p.get("ano_nascimento") and c["ano_nascimento"]:
            p["ano_nascimento"] = c["ano_nascimento"]
            p["nascimento_fonte"] = p.get("nascimento_fonte") or url
        n += 1
    gravar("pessoa", pessoas)
    print(f"{n} pessoas atualizadas a partir do Wikidata")


def aplicar_pessoas():
    """Incorpora dados/coleta/pessoas_*.csv (pesquisa manual/assistida) em dados/pessoa.csv. Célula vazia não apaga dado."""
    from datetime import date
    pessoas = {p["id"]: p for p in ler("pessoa")}
    antes = {i: dict(p) for i, p in pessoas.items()}
    for arq in sorted(glob.glob(str(BRUTO / "pessoas_*.csv"))):
        for r in csv.DictReader(open(arq, encoding="utf-8")):
            p = pessoas.get(r["id"])
            if not p:
                print(f"  ignorado (id desconhecido): {r['id']} em {Path(arq).name}")
                continue
            for k in CAMPOS["pessoa"][2:-1]:
                if r.get(k, "").strip():
                    p[k] = r[k].strip()
            if r.get("genero_fonte", "").strip() and p.get("genero_evidencia"):  # fonte substitui gênero atribuído pelo nome (D16)
                p["genero_evidencia"] = ""
    n = 0
    for i, p in pessoas.items():
        if p != antes[i]:  # revisado_em só muda quando o resultado final muda
            p["revisado_em"] = date.today().isoformat()
            n += 1
    gravar("pessoa", sorted(pessoas.values(), key=lambda p: p["id"]))
    print(f"{n} pessoas atualizadas")


def _norm(s: str) -> str:
    s = html.unescape(re.sub(r"<[^>]+>", " ", s))  # páginas trazem entidades (&eacute;) e acentos em tags
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>|[^a-z0-9 ]", " ", s)).strip()


def verificar():
    """Confere cada trecho de raça contra a página citada. Resultado em dados/coleta/verificacao_raca.csv."""
    saida = []
    for p in ler("pessoa"):
        if p["raca"] == "sem_declaracao":
            continue
        status = "sem_trecho"
        if p.get("raca_trecho") and p.get("raca_fonte"):
            # curl e não urllib: o Python do python.org no macOS vem sem certificados (CERTIFICATE_VERIFY_FAILED)
            r = subprocess.run(["curl", "-sL", "--max-time", "40", "-A", "Mozilla/5.0 " + UA, "-w", "\n%{http_code} %{content_type}", p["raca_fonte"]],
                               capture_output=True)
            corpo, _, meta = r.stdout.rpartition(b"\n")
            codigo, _, tipo = meta.decode(errors="ignore").partition(" ")
            if r.returncode or not codigo.startswith("2"):
                status = f"erro: http {codigo or r.returncode}"  # fora do ar, bloqueio: conferência humana
            elif "pdf" in tipo:
                status = "pdf: conferir à mão"
            else:
                status = "confere" if _norm(p["raca_trecho"]) in _norm(corpo.decode("utf-8", "ignore")) else "nao_encontrado"
        saida.append({"pessoa_id": p["id"], "raca": p["raca"], "status": status, "fonte": p.get("raca_fonte", "")})
        print(f"{status:>16}  {p['id']}")
    with (BRUTO / "verificacao_raca.csv").open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=["pessoa_id", "raca", "status", "fonte"])
        w.writeheader()
        w.writerows(saida)


# ---------- mídia e malha (interface narrativa, design D15) ----------

LICENCA_LIVRE = re.compile(r"^(cc[ -]by|cc0|public domain|pd\b|attribution$)", re.I)
NAO_RETRATO = re.compile(r"est[aá]tua|statue|busto|\bbust\b|assinatura|signature|t[uú]mulo|\bgrave\b|street art|\bmural\b"
                         r"|^Drummond e Quintana|^Vergílio Ferreira, Gouveia", re.I)  # P18 que não é retrato (os dois últimos são esculturas)


def _json(url: str) -> dict:
    """GET JSON via curl (certificados do sistema; urllib falha atrás de proxy com certificado próprio), com nova tentativa em 429/503."""
    for tentativa in range(5):
        r = subprocess.run(["curl", "-sL", "--max-time", "90", "-A", UA, "-w", "\n%{http_code}", url], capture_output=True)
        corpo, _, codigo = r.stdout.rpartition(b"\n")
        if r.returncode == 0 and codigo.startswith(b"2"):
            return json.loads(corpo)
        if codigo not in (b"429", b"502", b"503", b"504") or tentativa == 4:
            raise RuntimeError(f"GET {url[:80]}: curl {r.returncode}, http {codigo.decode() or '?'}")
        time.sleep(15)


def _texto(html_: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", html_ or ""))).strip()


def midia():
    """Para cada pessoa com QID: P18 (imagem) e verbete da pt.wikipedia; autoria e licença do arquivo no Commons."""
    pessoas = [p for p in ler("pessoa") if p.get("wikidata")]
    qids = sorted({p["wikidata"] for p in pessoas})
    ents = {}
    for k in range(0, len(qids), 50):
        r = api(action="wbgetentities", ids="|".join(qids[k:k + 50]), props="claims|sitelinks", sitefilter="ptwiki")
        ents.update(r.get("entities", {}))
    arquivos = {}
    for q, e in ents.items():
        img = _claim(e, "P18")
        if img:
            arquivos[q] = img
    meta = {}
    nomes_arq = sorted(set(arquivos.values()))
    for k in range(0, len(nomes_arq), 50):
        titulos = "|".join("File:" + a for a in nomes_arq[k:k + 50])
        r = _json("https://commons.wikimedia.org/w/api.php?" + urllib.parse.urlencode(
            {"action": "query", "titles": titulos, "prop": "imageinfo", "iiprop": "extmetadata", "format": "json"}))
        norm = {n["to"]: n["from"] for n in r.get("query", {}).get("normalized", [])}
        for pg in r.get("query", {}).get("pages", {}).values():
            em = (pg.get("imageinfo") or [{}])[0].get("extmetadata", {})
            nome = norm.get(pg["title"], pg["title"]).removeprefix("File:")
            meta[nome] = {"autor": _texto(em.get("Artist", {}).get("value", "")),
                          "licenca": _texto(em.get("LicenseShortName", {}).get("value", "")),
                          "licenca_url": em.get("LicenseUrl", {}).get("value", "")}
    linhas, recusadas = [], []
    for p in sorted(pessoas, key=lambda p: p["id"]):
        e = ents.get(p["wikidata"], {})
        wiki = e.get("sitelinks", {}).get("ptwiki", {}).get("title", "")
        img = arquivos.get(p["wikidata"], "")
        m = meta.get(img, {}) if img else {}
        if img and (not (m.get("autor") and LICENCA_LIVRE.match(m.get("licenca", ""))) or NAO_RETRATO.search(img)):
            recusadas.append(f"{p['id']}: {img} ({m.get('licenca') or 'sem licença'}; autor: {m.get('autor') or '?'})")
            img, m = "", {}
        if img or wiki:
            linhas.append({"pessoa_id": p["id"], "imagem": img, "imagem_autor": m.get("autor", ""), "imagem_licenca": m.get("licenca", ""),
                           "imagem_licenca_url": m.get("licenca_url", ""), "wikipedia_pt": wiki})
    with (DADOS / "pessoa_midia.csv").open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=["pessoa_id", "imagem", "imagem_autor", "imagem_licenca", "imagem_licenca_url", "wikipedia_pt"])
        w.writeheader()
        w.writerows(linhas)
    print(f"{len(pessoas)} pessoas com QID; {sum(1 for l in linhas if l['imagem'])} com foto livre; "
          f"{sum(1 for l in linhas if l['wikipedia_pt'])} com verbete na pt.wikipedia; {len(recusadas)} fotos recusadas")
    for r in recusadas:
        print("  recusada:", r)


IBGE_UF = {"11": "RO", "12": "AC", "13": "AM", "14": "RR", "15": "PA", "16": "AP", "17": "TO", "21": "MA", "22": "PI", "23": "CE",
           "24": "RN", "25": "PB", "26": "PE", "27": "AL", "28": "SE", "29": "BA", "31": "MG", "32": "ES", "33": "RJ", "35": "SP",
           "41": "PR", "42": "SC", "43": "RS", "50": "MS", "51": "MT", "52": "GO", "53": "DF"}


def malha():
    """Limites das UFs (IBGE, malha mínima) com a sigla em properties.uf e coordenadas com 3 casas."""
    g = _json("https://servicodados.ibge.gov.br/api/v3/malhas/paises/BR?" + urllib.parse.urlencode(
        {"formato": "application/vnd.geo+json", "qualidade": "minima", "intrarregiao": "UF"}))

    def arred(c):
        return [round(c[0], 3), round(c[1], 3)] if isinstance(c[0], (int, float)) else [arred(x) for x in c]

    feats = [{"type": "Feature", "properties": {"uf": IBGE_UF[f["properties"]["codarea"]]},
              "geometry": {"type": f["geometry"]["type"], "coordinates": arred(f["geometry"]["coordinates"])}}
             for f in g["features"]]
    saida = RAIZ / "web" / "br-uf.json"
    saida.write_text(json.dumps({"type": "FeatureCollection", "fonte": "IBGE, API de malhas v3 (qualidade mínima)",
                                 "features": sorted(feats, key=lambda f: f["properties"]["uf"])}, separators=(",", ":")), encoding="utf-8")
    print(f"{len(feats)} UFs em {saida.name} ({saida.stat().st_size // 1024} KB)")


FOTOS = RAIZ / "web" / "fotos"
LARGURAS_FOTO = (160, 480)  # anel e abertura (até 128 px na tela, 2x) · perfil (220 px na tela, 2x)


def _baixar(url: str) -> bytes:
    """GET binário via curl, com nova tentativa em 429/503 (mesma política de _json)."""
    for tentativa in range(5):
        r = subprocess.run(["curl", "-sL", "--max-time", "90", "-A", UA, "-w", "\n%{http_code}", url], capture_output=True)
        corpo, _, codigo = r.stdout.rpartition(b"\n")
        if r.returncode == 0 and codigo.startswith(b"2"):
            return corpo
        if codigo not in (b"429", b"502", b"503", b"504") or tentativa == 4:
            raise RuntimeError(f"GET {url[:80]}: curl {r.returncode}, http {codigo.decode() or '?'}")
        time.sleep(15)


def miniaturas():
    """Fotos livres do Commons → web/fotos/<pessoa_id>-<largura>.webp (RNF-08): o site serve as próprias miniaturas,
    sem cookies de terceiros. Só baixa o que falta; o build marca quem tem miniatura (midia.miniatura)."""
    import io
    from PIL import Image  # só esta coleta usa o Pillow
    FOTOS.mkdir(exist_ok=True)
    novas = falhas = 0
    for m in ler("pessoa_midia"):
        alvos = {w: FOTOS / f"{m['pessoa_id']}-{w}.webp" for w in LARGURAS_FOTO}
        if not m.get("imagem") or all(a.exists() for a in alvos.values()):
            continue
        try:
            im = Image.open(io.BytesIO(_baixar("https://commons.wikimedia.org/wiki/Special:FilePath/"
                                               + urllib.parse.quote(m["imagem"]) + f"?width={max(LARGURAS_FOTO)}")))
            im = im.convert("RGBA" if im.mode in ("RGBA", "LA", "P") else "RGB")
            for w, alvo in alvos.items():
                c = im.copy()
                c.thumbnail((w, w * 3), Image.LANCZOS)
                c.save(alvo, "WEBP", quality=72, method=6)
            novas += 1
        except Exception as e:  # uma foto ruim não para as outras; fica sem miniatura e o site usa o Commons
            falhas += 1
            print(f"  {m['pessoa_id']}: {e}")
        time.sleep(0.3)
    total = sum(f.stat().st_size for f in FOTOS.glob("*.webp"))
    print(f"{novas} pessoas com miniaturas novas, {falhas} falhas; web/fotos com {total // 1024} KB")


# ---------- capas das obras (RF-24) ----------
SEM_CAPA = DADOS / "coleta" / "capas_sem_resultado.txt"  # obras já procuradas sem capa que bata (não repete a busca)


def sobrenome(nome: str) -> str:
    """Último nome que identifica (pula Júnior, Filho, Neto…): "Itamar Vieira Junior" → "vieira"."""
    partes = [p for p in _norm(re.sub(r"\(.*?\)", "", nome)).split(" ") if p not in {"junior", "jr", "filho", "neto", "sobrinho", "segundo"}]
    return partes[-1] if partes else ""


def casa_capa(titulo: str, sobrenomes: list[str], cand_titulo: str, cand_autores: list[str]) -> bool:
    """Aceita a capa só se o título bate (igual, ou um é o outro mais subtítulo) e um sobrenome de autor aparece no candidato."""
    t, c = _norm(titulo), _norm(cand_titulo)
    if not t or not c or not (t == c or c.startswith(t + " ") or t.startswith(c + " ")):
        return False
    autores = " " + _norm(" ".join(cand_autores)) + " "
    return any(f" {s} " in autores for s in sobrenomes if s)


def _chave_google() -> str:
    """Sem chave, a cota diária é dividida com o mundo todo e costuma estar esgotada (429). A chave fica só no ambiente."""
    chave = os.environ.get("GOOGLE_BOOKS_KEY", "").strip()
    return "&key=" + urllib.parse.quote(chave) if chave else ""


def _capa_google(titulo: str, sobrenomes: list[str]):
    q = urllib.parse.quote(f'intitle:"{titulo}"' + (f" inauthor:{sobrenomes[0]}" if sobrenomes else ""))
    r = _json(f"https://www.googleapis.com/books/v1/volumes?q={q}&maxResults=10&printType=books&langRestrict=pt{_chave_google()}")
    for it in r.get("items", []):
        v = it.get("volumeInfo", {})
        img = (v.get("imageLinks") or {}).get("thumbnail")
        cand = " ".join(filter(None, [v.get("title"), v.get("subtitle")]))
        if img and casa_capa(titulo, sobrenomes, cand, v.get("authors", [])):
            img = img.replace("http://", "https://").replace("&edge=curl", "")
            return {"capa_url": img, "fonte": "google_books", "pagina": (v.get("canonicalVolumeLink") or v.get("infoLink") or "").replace("http://", "https://") or None}
    return None


def _capa_openlibrary(titulo: str, sobrenomes: list[str]):
    q = urllib.parse.urlencode({"title": titulo, "author": sobrenomes[0] if sobrenomes else "", "fields": "key,title,author_name,cover_i", "limit": 10})
    for d in _json(f"https://openlibrary.org/search.json?{q}").get("docs", []):
        if not casa_capa(titulo, sobrenomes, d.get("title", ""), d.get("author_name", [])):
            continue
        # A capa da obra (cover_i) pode ser de uma tradução: vale só a de uma edição em português.
        for ed in _json(f"https://openlibrary.org{d['key']}/editions.json?limit=100").get("entries", []):
            if ed.get("covers") and ed["covers"][0] > 0 and any(l.get("key") == "/languages/por" for l in ed.get("languages", [])):
                return {"capa_url": f"https://covers.openlibrary.org/b/id/{ed['covers'][0]}-M.jpg", "fonte": "open_library", "pagina": f"https://openlibrary.org{ed['key']}"}
    return None


def capas():
    """Capa de cada obra indicada: Google Books e, se não achar (ou a cota acabar), Open Library. Só grava o que bate
    título + sobrenome de autor. Retoma de onde parou: pula quem já tem capa e quem está em capas_sem_resultado.txt."""
    pessoa = {p["id"]: p["nome"] for p in ler("pessoa")}
    autores: dict[str, list[str]] = {}
    for a in ler("autoria"):
        if a["papel"] == "autor":
            autores.setdefault(a["obra_id"], []).append(sobrenome(pessoa.get(a["pessoa_id"], "")))
    obras = {o["id"]: o for o in ler("obra")}
    feitas = {c["obra_id"]: c for c in ler("obra_capa")}
    sem = set(SEM_CAPA.read_text(encoding="utf-8").split()) if SEM_CAPA.exists() else set()
    fila = sorted({i["obra_id"] for i in ler("indicacao")} - set(feitas) - sem)
    google = True
    print(f"{len(fila)} obras a procurar")
    for k, oid in enumerate(fila, 1):
        o, sob = obras[oid], autores.get(oid, [])
        achou = None
        if google:
            try:
                achou = _capa_google(o["titulo"], sob)
            except RuntimeError as e:
                print(f"  Google Books parou ({e}); seguindo só com a Open Library")
                google = False
        if not achou:
            try:
                achou = _capa_openlibrary(o["titulo"], sob)
            except RuntimeError as e:
                print(f"  {oid}: {e}")
                continue  # erro de rede: tenta de novo na próxima execução
        if achou:
            feitas[oid] = {"obra_id": oid, **achou}
        elif google:  # só marca "sem capa" se as duas fontes responderam; sem a cota do Google, tenta de novo outro dia
            sem.add(oid)
        if k % 25 == 0 or k == len(fila):  # grava aos poucos: dá para interromper e retomar
            gravar("obra_capa", sorted(feitas.values(), key=lambda c: c["obra_id"]))
            SEM_CAPA.write_text("\n".join(sorted(sem)) + "\n", encoding="utf-8")
            print(f"  {k}/{len(fila)}: {len(feitas)} com capa, {len(sem)} sem")
        time.sleep(0.5)


# ---------- ano de publicação (RF-39, DB-16) ----------
SEM_ANO = DADOS / "coleta" / "anos_sem_resultado.txt"  # obras já procuradas sem ano que bata (não repete a busca)


def casa_ano(titulo: str, nomes: list[str], cand_titulo: str, cand_autores: list[str]) -> bool:
    """Como casa_capa, mais estrito: ano de homônimo passa fácil (título curto, sobrenome comum), então um mesmo autor do
    candidato tem de trazer o primeiro nome e o sobrenome de uma pessoa da base ("Ó", Nuno Ramos ≠ "Ó", Graciliano Ramos)."""
    if not casa_capa(titulo, [sobrenome(n) for n in nomes], cand_titulo, cand_autores):
        return False
    pares = [(_norm(re.sub(r"\(.*?\)", "", n)).split(" ")[0], sobrenome(n)) for n in nomes if sobrenome(n)]
    return any(f" {p} " in f" {_norm(c)} " and f" {s} " in f" {_norm(c)} " for p, s in pares for c in cand_autores)


def escolher_ano(cands: list[dict], limite: int | None, hoje: int) -> dict | None:
    """Ano da edição mais antiga entre os candidatos que batem; ano depois de `limite` (1ª indicação de livro já publicado)
    é reedição ou outro livro e não vale; nem ano antes de 1500 ou no futuro. Os prêmios da base julgam livros recentes: ano
    mais de 5 anos antes da indicação foi quase sempre homônimo ou erro da fonte (1ª coleta, 18/12/2026), então também não vale
    e a obra fica com o ano da indicação, marcado."""
    ok = [c for c in cands if 1500 <= c["ano"] <= hoje and (limite is None or limite - 5 <= c["ano"] <= limite)]
    return min(ok, key=lambda c: c["ano"]) if ok else None


def ano_da_pagina(l: dict, titulo: str, nomes: list[str]) -> dict | None:
    """Linha de dados/coleta/anos/paginas.csv (página do livro na editora ou na livraria) → candidato a ano. Só a 1ª edição vale: o ano
    de uma reedição engana. "CIDADE, A" vira "A CIDADE" e o apóstrofo curvo vira reto antes de comparar título e autoria."""
    reta = lambda s: re.sub(r"^(.*), (AS?|OS?|UMA?)$", r"\2 \1", s.strip(), flags=re.I).replace("’", "'")
    if l["edicao"] != "1" or not l["pagina"].startswith("https://"):
        return None
    if not casa_ano(reta(titulo), [reta(n) for n in nomes], reta(l["titulo_fonte"]), [reta(l["autores_fonte"])]):
        return None
    return {"ano": int(l["ano"]), "fonte": l["fonte"], "pagina": l["pagina"]}


def _anos_google(titulo: str, nomes: list[str]) -> list[dict]:
    q = urllib.parse.quote(f'intitle:"{titulo}"' + (f" inauthor:{sobrenome(nomes[0])}" if nomes else ""))
    r = _json(f"https://www.googleapis.com/books/v1/volumes?q={q}&maxResults=20&printType=books&langRestrict=pt{_chave_google()}")
    out = []
    for it in r.get("items", []):
        v = it.get("volumeInfo", {})
        m = re.match(r"(\d{4})", v.get("publishedDate") or "")
        if m and casa_ano(titulo, nomes, " ".join(filter(None, [v.get("title"), v.get("subtitle")])), v.get("authors", [])):
            out.append({"ano": int(m[1]), "fonte": "google_books",
                        "pagina": (v.get("canonicalVolumeLink") or v.get("infoLink") or "").replace("http://", "https://")})
    return [c for c in out if c["pagina"].startswith("https://")]


def _anos_openlibrary(titulo: str, nomes: list[str]) -> list[dict]:
    q = urllib.parse.urlencode({"title": titulo, "author": sobrenome(nomes[0]) if nomes else "", "fields": "key,title,author_name,first_publish_year", "limit": 10})
    return [{"ano": d["first_publish_year"], "fonte": "open_library", "pagina": f"https://openlibrary.org{d['key']}"}
            for d in _json(f"https://openlibrary.org/search.json?{q}").get("docs", [])
            if d.get("first_publish_year") and casa_ano(titulo, nomes, d.get("title", ""), d.get("author_name", []))]


def anos():
    """Ano de publicação das obras sem ano (DB-16): Google Books e Open Library, só quando título e sobrenome batem (como as
    capas, e com o primeiro nome: casa_ano); fica a edição mais antiga, e ano depois da 1ª indicação de livro publicado é descartado.
    `coleta.py anos paginas` junta o que foi lido na página do livro na editora ou na livraria (dados/coleta/anos/LEIA.md).
    Retoma de onde parou. `coleta.py anos conferir` refaz a busca das obras que já têm ano e tira o que não passa mais na regra."""
    pessoa = {p["id"]: p["nome"] for p in ler("pessoa")}
    autores: dict[str, list[str]] = {}
    for a in ler("autoria") + ler("mapeamento_autoria"):
        if a["papel"] == "autor":
            autores.setdefault(a["obra_id"], []).append(pessoa.get(a["pessoa_id"], ""))
    ineditas = {p["id"] for p in ler("premio") if p["obras"] == "ineditas"}
    ed_obras = {(e["premio_id"], e["ano"]): e["obras"] for e in ler("edicao") if e.get("obras")}
    limite: dict[str, int] = {}
    for i in ler("indicacao"):
        if ed_obras.get((i["premio_id"], i["ano"]), "ineditas" if i["premio_id"] in ineditas else "publicadas") == "publicadas":
            limite[i["obra_id"]] = min(limite.get(i["obra_id"], 9999), int(i["ano"]))
    obras = {o["id"]: o for o in ler("obra")}
    feitas = {a["obra_id"]: a for a in ler("obra_ano")}
    sem = set(SEM_ANO.read_text(encoding="utf-8").split()) if SEM_ANO.exists() else set()
    if sys.argv[2:3] == ["paginas"]:
        antes = len(feitas)
        for l in csv.DictReader((DADOS / "coleta" / "anos" / "paginas.csv").open(encoding="utf-8")):
            oid = l["obra_id"]
            if oid in obras and not obras[oid].get("ano_publicacao") and oid not in feitas:
                achou = escolher_ano(list(filter(None, [ano_da_pagina(l, obras[oid]["titulo"], autores.get(oid, []))])), limite.get(oid), time.localtime().tm_year)
                if achou:
                    feitas[oid] = {"obra_id": oid, **achou}
        gravar("obra_ano", sorted(feitas.values(), key=lambda a: a["obra_id"]))
        return print(f"{len(feitas) - antes} anos novos das páginas dos livros ({len(feitas)} no total)")
    conferir = sys.argv[2:3] == ["conferir"]
    fila = sorted(oid for oid, a in feitas.items() if a["fonte"] in ("google_books", "open_library")) if conferir else sorted(oid for oid, o in obras.items() if not o.get("ano_publicacao") and oid not in feitas and oid not in sem)
    hoje, google = time.localtime().tm_year, True
    print(f"{len(fila)} obras a procurar")
    for k, oid in enumerate(fila, 1):
        o, sob, cands = obras[oid], [n for n in autores.get(oid, []) if sobrenome(n)], []
        if google:
            try:
                cands += _anos_google(o["titulo"], sob)
            except RuntimeError as e:
                print(f"  Google Books parou ({e}); seguindo só com a Open Library")
                google = False
        try:
            cands += _anos_openlibrary(o["titulo"], sob)
        except RuntimeError as e:
            print(f"  {oid}: {e}")
            continue  # erro de rede: tenta de novo na próxima execução
        achou = escolher_ano(cands, limite.get(oid), hoje)
        if achou:
            feitas[oid] = {"obra_id": oid, **achou}
        elif conferir:
            feitas.pop(oid, None)
        elif google:  # só marca "sem ano" se as duas fontes responderam
            sem.add(oid)
        if k % 25 == 0 or k == len(fila):  # grava aos poucos: dá para interromper e retomar
            gravar("obra_ano", sorted(feitas.values(), key=lambda a: a["obra_id"]))
            SEM_ANO.write_text("\n".join(sorted(sem)) + "\n", encoding="utf-8")
            print(f"  {k}/{len(fila)}: {len(feitas)} com ano, {len(sem)} sem")
        time.sleep(0.5)


def imagens():
    """Junta dados/coleta/imagens/fotos_*.csv e capas_*.csv (PROTOCOLO.md da pasta, D34): foto com direitos reservados só para
    quem não tem foto livre (→ pessoa_foto.csv) e capa só para obra sem capa (→ obra_capa.csv). O primeiro arquivo em ordem
    alfabética vence; refazer do zero as fotos a cada execução deixa a junção reproduzível."""
    pasta = DADOS / "coleta" / "imagens"
    livres = {m["pessoa_id"] for m in ler("pessoa_midia") if m.get("imagem")}
    pessoas, obras = {p["id"] for p in ler("pessoa")}, {o["id"] for o in ler("obra")}
    ok = lambda u: (u or "").startswith("https://")
    fotos = {}
    for arq in sorted(pasta.glob("fotos_*.csv")):
        for l in csv.DictReader(arq.open(encoding="utf-8")):
            pid = l["pessoa_id"]
            if pid in pessoas and pid not in livres and pid not in fotos and ok(l["imagem_url"]) and l["pagina"].startswith("http") and l["fonte"].strip():
                # Arquivo do Commons não é "direitos reservados": o crédito aponta para a página do arquivo, com autoria e licença (CA-11.3).
                commons = re.search(r"/wikipedia/commons/(?:thumb/)?\w/\w\w/([^/?]+)", l["imagem_url"])
                pagina, fonte = (f"https://commons.wikimedia.org/wiki/File:{commons[1]}", "Wikimedia Commons") if commons else (l["pagina"], l["fonte"].strip())
                fotos[pid] = {"pessoa_id": pid, "foto_url": l["imagem_url"], "pagina": pagina, "fonte": fonte}
    gravar("pessoa_foto", [fotos[k] for k in sorted(fotos)])
    capas = {c["obra_id"]: c for c in ler("obra_capa")}
    antes = len(capas)
    for arq in sorted(pasta.glob("capas_*.csv")):
        for l in csv.DictReader(arq.open(encoding="utf-8")):
            oid = l["obra_id"]
            if oid in obras and oid not in capas and ok(l["capa_url"]) and l["pagina"].startswith("http") and l["fonte"].strip():
                capas[oid] = {"obra_id": oid, "capa_url": l["capa_url"], "fonte": l["fonte"].strip(), "pagina": l["pagina"]}
    gravar("obra_capa", [capas[k] for k in sorted(capas)])
    print(f"{len(fotos)} fotos com direitos reservados; {len(capas) - antes} capas novas ({len(capas)} no total)")


def contexto():
    """Junta os lotes de texto de edição (dados/coleta/contexto/lote_*.csv, PROTOCOLO.md) em dados/edicao_contexto.csv (RF-28).
    Lote posterior (ordem numérica) vence na mesma edição; o build confere fonte e edição."""
    lotes = sorted((DADOS / "coleta" / "contexto").glob("lote_*.csv"), key=lambda a: int(re.search(r"(\d+)", a.stem).group(1)))
    textos = {}
    for arq in lotes:
        for l in csv.DictReader(arq.open(encoding="utf-8")):
            textos[(l["premio_id"], int(l["ano"]))] = {**l, "texto": l["texto"].strip(), "fontes": " ; ".join(u.strip() for u in l["fontes"].split(";") if u.strip())}
    gravar("edicao_contexto", [textos[k] for k in sorted(textos)])
    revisar = [f"{p} {a}: {t['revisar']}" for (p, a), t in sorted(textos.items()) if t.get("revisar")]
    print(f"{len(textos)} textos de {len(lotes)} lotes; {len(revisar)} pedem revisão humana")
    for r in revisar:
        print(f"  REVISAR {r}")


IBGE_LOCALIDADES = "https://servicodados.ibge.gov.br/api/v1/localidades/municipios"
IBGE_POP = "https://servicodados.ibge.gov.br/api/v3/agregados/4709/periodos/2022/variaveis/93?localidades={nivel}%5Ball%5D"
CAMPOS_TERRITORIO = ["codigo", "tipo", "nome", "sigla", "pai", "populacao_2022"]


def territorio():
    """Brasil, regiões, UFs e municípios com os códigos do IBGE e a população do Censo 2022 (RF-32, D38) → dados/territorio.csv.
    Códigos não colidem entre níveis: BR, região com 1 dígito, UF com 2, município com 7."""
    pop = {}
    for nivel in ("N1", "N2", "N3", "N6"):
        for s in _json(IBGE_POP.format(nivel=nivel))[0]["resultados"][0]["series"]:
            pop[(nivel, s["localidade"]["id"])] = s["serie"]["2022"]
    linhas = [{"codigo": "BR", "tipo": "pais", "nome": "Brasil", "sigla": "BR", "pai": "", "populacao_2022": pop[("N1", "1")]}]
    regioes, ufs = {}, {}
    for m in _json(IBGE_LOCALIDADES):
        uf = (m.get("microrregiao") or m["regiao-imediata"]["regiao-intermediaria"])
        uf = uf["mesorregiao"]["UF"] if "mesorregiao" in uf else uf["UF"]
        regioes[str(uf["regiao"]["id"])] = uf["regiao"]["nome"]
        ufs[str(uf["id"])] = (uf["sigla"], uf["nome"], str(uf["regiao"]["id"]))
        # Município instalado depois do Censo 2022 (Boa Esperança do Norte, MT) não tem população própria: fica vazia.
        linhas.append({"codigo": str(m["id"]), "tipo": "municipio", "nome": m["nome"], "sigla": "", "pai": str(uf["id"]),
                       "populacao_2022": pop.get(("N6", str(m["id"])), "")})
    linhas += [{"codigo": c, "tipo": "regiao", "nome": n, "sigla": "", "pai": "BR", "populacao_2022": pop[("N2", c)]} for c, n in regioes.items()]
    linhas += [{"codigo": c, "tipo": "uf", "nome": n, "sigla": s, "pai": r, "populacao_2022": pop[("N3", c)]} for c, (s, n, r) in ufs.items()]
    ordem = {"pais": 0, "regiao": 1, "uf": 2, "municipio": 3}
    linhas.sort(key=lambda l: (ordem[l["tipo"]], l["codigo"]))
    with (DADOS / "territorio.csv").open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=CAMPOS_TERRITORIO)
        w.writeheader()
        w.writerows(linhas)
    print(f"{len(regioes)} regiões, {len(ufs)} UFs, {sum(l['tipo'] == 'municipio' for l in linhas)} municípios "
          f"({sum(1 for l in linhas if l['tipo'] == 'municipio' and not l['populacao_2022'])} sem população do Censo 2022)")


def malha_municipios():
    """Malha municipal por UF (CA-32.5, D38): web/malha/<UF>.json, com o código do município em properties.codigo."""
    pasta = RAIZ / "web" / "malha"
    pasta.mkdir(exist_ok=True)

    def arred(c):
        return [round(c[0], 3), round(c[1], 3)] if isinstance(c[0], (int, float)) else [arred(x) for x in c]

    total = 0
    for cod, uf in sorted(IBGE_UF.items(), key=lambda x: x[1]):
        g = _json(f"https://servicodados.ibge.gov.br/api/v3/malhas/estados/{cod}?" + urllib.parse.urlencode(
            {"formato": "application/vnd.geo+json", "qualidade": "minima", "intrarregiao": "municipio"}))
        feats = [{"type": "Feature", "properties": {"codigo": f["properties"]["codarea"]},
                  "geometry": {"type": f["geometry"]["type"], "coordinates": arred(f["geometry"]["coordinates"])}} for f in g["features"]]
        (pasta / f"{uf}.json").write_text(json.dumps({"type": "FeatureCollection", "fonte": "IBGE, API de malhas v3 (qualidade mínima)",
                                                      "features": sorted(feats, key=lambda f: f["properties"]["codigo"])}, separators=(",", ":")), encoding="utf-8")
        total += (pasta / f"{uf}.json").stat().st_size
    print(f"27 UFs em web/malha/ ({total // 1024} KB no total)")


def terra_da_costa(vias: list, tol: float = 0.0002) -> dict:
    """Linhas de costa do OSM (natural=coastline, listas de [lon, lat]) → MultiPolygon da terra firme. Emenda as vias pelas pontas:
    anel fechado é ilha; linha aberta é o continente, fechado pelo oeste (no OSM a terra fica à esquerda da linha, e
    na costa leste do Brasil isso é o oeste). Simplifica por Douglas-Peucker com a tolerância pedida ao Nominatim."""
    # ponytail: só costa leste com o continente a oeste; costa norte (CE, MA) pede fechar pelo lado certo.
    vias = [[tuple(p) for p in v] for v in vias]
    por_inicio, fins, usadas, linhas = {v[0]: i for i, v in enumerate(vias)}, {v[-1] for v in vias}, set(), []
    for i in sorted(range(len(vias)), key=lambda i: vias[i][0] in fins):  # começa pelas pontas soltas
        if i in usadas:
            continue
        linha = []
        while i is not None and i not in usadas:
            usadas.add(i)
            linha += vias[i][1:] if linha else vias[i]
            i = por_inicio.get(linha[-1])
        linhas.append(linha)

    def simplificar(ps):
        fica, pilha = {0, len(ps) - 1}, [(0, len(ps) - 1)]
        while pilha:
            a, b = pilha.pop()
            (x0, y0), (x1, y1) = ps[a], ps[b]
            dx, dy = x1 - x0, y1 - y0
            c = dx * dx + dy * dy
            def dist(p):
                t = max(0, min(1, ((p[0] - x0) * dx + (p[1] - y0) * dy) / c)) if c else 0
                return (p[0] - x0 - t * dx) ** 2 + (p[1] - y0 - t * dy) ** 2
            k = max(range(a + 1, b), key=lambda i: dist(ps[i]), default=None)
            if k and dist(ps[k]) > tol * tol:
                fica.add(k)
                pilha += [(a, k), (k, b)]
        return [[round(v, 4) for v in ps[i]] for i in sorted(fica)]

    aneis = []
    for ps in linhas:
        s = simplificar(ps)
        if ps[0] != ps[-1]:
            oeste = min(x for x, _ in s) - 1
            s += [[oeste, s[-1][1]], [oeste, s[0][1]], s[0]]
        if len(s) > 3:
            aneis.append([s])
    return {"type": "MultiPolygon", "coordinates": aneis}


def malha_cidade():
    """coleta.py malha_cidade [código]: contorno detalhado da cidade do mapeamento (CA-34.x), com distritos e lagoas, e os
    municípios vizinhos, do OpenStreetMap (Overpass para achar as relações; Nominatim para a geometria já simplificada).
    A terra firme (linha de costa) recorta o preenchimento: o limite administrativo avança sobre o mar.
    A malha do IBGE para um município só existe em qualidade mínima e sem distritos. Grava web/malha/<código>.json."""
    mun = sys.argv[2] if len(sys.argv) > 2 else "4205407"
    ovp = lambda q: _json("https://overpass-api.de/api/interpreter?" + urllib.parse.urlencode({"data": f"[out:json][timeout:90];{q}"}))["elements"]
    cid = ovp(f'rel["boundary"="administrative"]["admin_level"="8"]["IBGE:GEOCODIGO"="{mun}"];out tags bb;')[0]
    b = cid["bounds"]
    m = 0.08
    bbox = f'{b["minlat"] - m},{b["minlon"] - m},{b["maxlat"] + m},{b["maxlon"] + m}'
    area = f"area({3600000000 + cid['id']})->.a;"
    distritos = ovp(area + 'rel(area.a)["boundary"="administrative"]["admin_level"="9"];out tags;')
    agua = ovp(area + 'nwr(area.a)["natural"="water"]["name"~"^Lagoa"];out tags;')
    vizinhos = [r for r in ovp(f'rel["boundary"="administrative"]["admin_level"="8"]({bbox});out tags;') if r["id"] != cid["id"]]
    costa = ovp(f'way["natural"="coastline"]({bbox});out geom;')

    def arred(c):
        return [round(c[0], 4), round(c[1], 4)] if isinstance(c[0], (int, float)) else [arred(x) for x in c]

    def geometrias(els):
        ids = [("R" if e["type"] == "relation" else "W" if e["type"] == "way" else "N") + str(e["id"]) for e in els]
        out = {}
        for i in range(0, len(ids), 50):
            g = _json("https://nominatim.openstreetmap.org/lookup?" + urllib.parse.urlencode(
                {"osm_ids": ",".join(ids[i:i + 50]), "format": "geojson", "polygon_geojson": 1, "polygon_threshold": 0.0002}))
            for f in g["features"]:
                p = f["properties"]
                if f["geometry"]["type"] in ("Polygon", "MultiPolygon"):
                    out[p["osm_type"][0].upper() + str(p["osm_id"])] = f["geometry"]
            time.sleep(1.1)  # política do Nominatim: 1 pedido por segundo
        return [(e, out.get(("R" if e["type"] == "relation" else "W") + str(e["id"]))) for e in els]

    def feat(e, g, nome=None, **extra):
        return {"type": "Feature", "properties": {"nome": nome or e["tags"].get("name"), **extra},
                "geometry": {"type": g["type"], "coordinates": arred(g["coordinates"])}}

    [(_, gcid)] = geometrias([{"type": "relation", "id": cid["id"], "tags": {}}])
    saida = {"fonte": "OpenStreetMap (© colaboradores do OpenStreetMap, ODbL), via Overpass e Nominatim", "codigo": mun,
             "municipio": feat(cid, gcid),
             "distritos": [feat(e, g, nome=cid["tags"]["name"] if e["tags"].get("name") == "Sede" else None)  # distrito-sede leva o nome da cidade
                           for e, g in geometrias(distritos) if g],
             "agua": [feat(e, g) for e, g in geometrias(agua) if g],
             "vizinhos": [feat(e, g, codigo=e["tags"].get("IBGE:GEOCODIGO")) for e, g in geometrias(vizinhos) if g]}
    if costa:  # cidade do interior não tem
        saida["terra"] = {"type": "Feature", "properties": {}, "geometry": terra_da_costa([[(p["lon"], p["lat"]) for p in w["geometry"]] for w in costa])}
    arq = RAIZ / "web" / "malha" / f"{mun}.json"  # fora de web/mapeamento/, que o build limpa
    arq.write_text(json.dumps(saida, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{len(saida['distritos'])} distritos, {len(saida['agua'])} lagoas, {len(saida['vizinhos'])} vizinhos → {arq.name} ({arq.stat().st_size // 1024} KB)")


# ---------- módulo Leitura (RF-33, D39) ----------
CACHE = Path.home() / ("Library/Caches" if sys.platform == "darwin" else ".cache") / "literadados"  # macOS / Linux (XDG)
CAMPOS_VALOR = ["indicador_id", "territorio", "ano", "dimensao", "categoria", "valor", "numerador", "denominador", "amostra", "margem", "suprimido", "fonte_url", "observacao"]
CAMPOS_INDICADOR = ["id", "nome", "definicao", "unidade", "tipo_fonte", "nivel", "fonte_nome", "fonte_url", "limitacoes", "tema", "ordem"]


def _territorios():
    """{código: linha} de dados/territorio.csv e a cadeia de pais de cada município (UF, região, BR)."""
    t = {l["codigo"]: l for l in csv.DictReader((DADOS / "territorio.csv").open(encoding="utf-8"))}
    return t


def _gravar_valores(indicador: str, linhas: list[dict]):
    pasta = DADOS / "indicador_valor"
    pasta.mkdir(exist_ok=True)
    linhas.sort(key=lambda l: (len(l["territorio"]) if l["territorio"] != "BR" else 0, l["territorio"], int(l["ano"]), l["dimensao"], l["categoria"]))
    with (pasta / f"{indicador}.csv").open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=CAMPOS_VALOR)
        w.writeheader()
        w.writerows({c: l.get(c, "") for c in CAMPOS_VALOR} | {"suprimido": "true" if l.get("suprimido") else "false"} for l in linhas)
    print(f"{indicador}: {len(linhas)} valores em dados/indicador_valor/{indicador}.csv")


def _somar_acima(t: dict, por_mun: dict) -> dict:
    """{(município, chave): [num, den]} → acrescenta UF, região e BR somando numerador e denominador (registro e censo)."""
    tot = dict(por_mun)
    for (m, k), (n, d) in por_mun.items():
        uf = t[m]["pai"]
        for c in (uf, t[uf]["pai"], "BR"):
            a = tot.setdefault((c, k), [0, 0])
            a[0] += n
            a[1] += d
    return tot


SIDRA_ALFA = "https://servicodados.ibge.gov.br/api/v3/agregados/9542/periodos/2022/variaveis/950?localidades={nivel}%5Ball%5D&classificacao=59%5B93024,1023%5D%7C{cls}"
RECORTES_ALFA = {  # dimensão → (classificação SIDRA, {categoria SIDRA: categoria do Literadados})
    "total": ("2%5B6794%5D", {"6794": "total"}),
    "sexo": ("2%5B4,5%5D", {"4": "homens", "5": "mulheres"}),
    "cor_raca": ("86%5B2776,2777,2778,2779,2780%5D", {"2776": "branca", "2777": "preta", "2778": "amarela", "2779": "parda", "2780": "indigena"}),
    "faixa_etaria": ("287%5B93086,93087,2999,9482,9483,9484,3000%5D",
                     {"93086": "15-19", "93087": "20-24", "2999": "25-34", "9482": "35-44", "9483": "45-54", "9484": "55-64", "3000": "65+"}),
}


def _leitura_alfabetizacao():
    """Censo 2022 (SIDRA 9542): pessoas de 15 anos ou mais, total e alfabetizadas, por município, UF, região e Brasil."""
    linhas = []
    for dim, (cls, cats) in RECORTES_ALFA.items():
        for nivel in ("N1", "N2", "N3", "N6"):
            url = SIDRA_ALFA.format(nivel=nivel, cls=cls)
            par = {}
            for res in _json(url)[0]["resultados"]:
                alfa = "1023" in res["classificacoes"][0]["categoria"]
                cat = next(c for cl in res["classificacoes"][1:] for c in cl["categoria"] if c in cats)
                for s in res["series"]:
                    loc = s["localidade"]["id"]
                    par.setdefault((loc, cats[cat]), {})["alfa" if alfa else "total"] = s["serie"]["2022"]
            for (loc, cat), v in par.items():
                total, alfa = v.get("total"), v.get("alfa")
                territorio = "BR" if nivel == "N1" else loc
                fonte = f"https://sidra.ibge.gov.br/tabela/9542#{dim}"
                if total in ("X", "..") or alfa in ("X", ".."):  # sigilo ou não disponível na fonte
                    linhas.append({"indicador_id": "alfabetizacao", "territorio": territorio, "ano": "2022", "dimensao": dim, "categoria": cat,
                                   "suprimido": True, "fonte_url": fonte})
                    continue
                total, alfa = int(total) if total not in ("-", None) else 0, int(alfa) if alfa not in ("-", None) else 0
                if not total:  # ninguém nesse grupo no município: não há taxa
                    continue
                linhas.append({"indicador_id": "alfabetizacao", "territorio": territorio, "ano": "2022", "dimensao": dim, "categoria": cat,
                               "valor": round(100 * alfa / total, 2), "numerador": alfa, "denominador": total, "fonte_url": fonte})
    _gravar_valores("alfabetizacao", linhas)


def _leitura_escolas_biblioteca():
    """Censo Escolar (microdados do INEP, em CACHE/censo_escolar/<ano>.zip): escolas em atividade com biblioteca ou sala de leitura."""
    import zipfile
    t = _territorios()
    linhas = []
    for arq in sorted((CACHE / "censo_escolar").glob("*.zip")):
        ano = arq.stem
        z = zipfile.ZipFile(arq)
        membro = next(n for n in z.namelist() if re.search(rf"microdados_ed_basica_{ano}\.csv$", n, re.I))
        with z.open(membro) as f:
            leitor = csv.reader((l.decode("latin-1") for l in f), delimiter=";")
            cab = next(leitor)
            i_mun, i_dep, i_sit, i_bib = (cab.index(c) for c in ("CO_MUNICIPIO", "TP_DEPENDENCIA", "TP_SITUACAO_FUNCIONAMENTO", "IN_BIBLIOTECA_SALA_LEITURA"))
            por = {}
            for r in leitor:
                if r[i_sit] != "1" or r[i_mun] not in t:  # só escolas em atividade
                    continue
                tem = r[i_bib] == "1"
                for rede in ("total", "privada" if r[i_dep] == "4" else "publica"):
                    a = por.setdefault((r[i_mun], rede), [0, 0])
                    a[0] += tem
                    a[1] += 1
        url = f"https://download.inep.gov.br/dados_abertos/microdados_censo_escolar_{ano}.zip"  # o arquivo do ano, na fonte
        for (c, rede), (n, d) in _somar_acima(t, por).items():
            linhas.append({"indicador_id": "escolas_biblioteca", "territorio": c, "ano": ano, "dimensao": "total" if rede == "total" else "rede",
                           "categoria": rede, "valor": round(100 * n / d, 2), "numerador": n, "denominador": d, "fonte_url": url})
        print(f"  {ano}: {sum(d for (c, r), (n, d) in por.items() if r == 'total')} escolas em atividade")
    _gravar_valores("escolas_biblioteca", linhas)


CNAE_LIVRARIA, CNAE_EDITORA = {"4761001"}, {"5811500", "5821200"}


def _norm_lugar(s: str) -> str:
    return re.sub(r"[^a-z0-9]", "", unicodedata.normalize("NFKD", (s or "").lower()).encode("ascii", "ignore").decode())


def _codigos_ibge(t: dict) -> dict:
    """{(nome normalizado, sigla da UF): código do IBGE}."""
    return {(_norm_lugar(l["nome"]), t[l["pai"]]["sigla"]): c for c, l in t.items() if l["tipo"] == "municipio"}


def _codigos_receita(t: dict):
    """O município da Receita usa o código do SIAFI/TOM: função (código, UF) → código do IBGE, pelo nome + UF, com exceções em
    dados/coleta/leitura/cnpj_municipios.csv. Sem correspondência, None."""
    ibge = _codigos_ibge(t)
    receita = {c: n for c, n in csv.reader((CACHE / "cnpj" / "municipios.csv").open(encoding="latin-1"), delimiter=";")}
    arq = DADOS / "coleta" / "leitura" / "cnpj_municipios.csv"
    excecoes = {l["codigo_receita"]: l["codigo_ibge"] for l in csv.DictReader(arq.open(encoding="utf-8"))} if arq.exists() else {}
    return receita, lambda cod, uf: excecoes.get(cod) or ibge.get((_norm_lugar(receita.get(cod, "")), uf))


def cnpj_por_ano(linhas, lote=1000) -> list[dict]:
    """Aberturas e baixas de livrarias por UF e ano (CA-40.3), de todas as situações cadastrais. Dia com mais de `lote` baixas é encerramento
    em massa pela Receita (limpeza de cadastro) e vai para baixas_lote."""
    abre, fecha = {}, {}
    for r in linhas:
        if len(r) < 21 or r[11] not in CNAE_LIVRARIA or r[19] == "EX":
            continue
        abre[(r[19], r[10][:4])] = abre.get((r[19], r[10][:4]), 0) + 1
        if r[5] == "08":
            fecha.setdefault(r[6], {})[r[19]] = fecha.get(r[6], {}).get(r[19], 0) + 1
    por = {}
    for (uf, ano), n in abre.items():
        por.setdefault((uf, ano), [0, 0, 0])[0] += n
    for dia, ufs in fecha.items():
        massa = sum(ufs.values()) > lote
        for uf, n in ufs.items():
            por.setdefault((uf, dia[:4]), [0, 0, 0])[2 if massa else 1] += n
    return [{"uf": uf, "ano": ano, "aberturas": a, "baixas": b, "baixas_lote": c} for (uf, ano), (a, b, c) in sorted(por.items()) if ano >= "2001"]


def _leitura_cnpj():
    """Estabelecimentos ativos do CNPJ (CACHE/cnpj/estab_*.csv, já filtrados pelos CNAEs; baixar.sh) por município do IBGE, e
    aberturas e baixas de livrarias por UF e ano (dados/livraria_cnpj_ano.csv)."""
    t = _territorios()
    receita, ibge_de = _codigos_receita(t)
    por, sem, mes = {}, set(), "2026-11"
    for arq in sorted((CACHE / "cnpj").glob("estab_*.csv")):
        for r in csv.reader(arq.open(encoding="latin-1"), delimiter=";"):
            if len(r) < 21 or r[5] != "02":  # só ativas
                continue
            ind = "livrarias_cnpj" if r[11] in CNAE_LIVRARIA else "editoras_cnpj" if r[11] in CNAE_EDITORA else None
            if not ind or r[19] == "EX":
                continue
            cod = ibge_de(r[20], r[19])
            if not cod:
                sem.add((r[20], receita.get(r[20]), r[19]))
                continue
            por.setdefault(ind, {}).setdefault((cod, "total"), [0, 0])[0] += 1
    if sem:
        raise SystemExit("municípios da Receita sem código do IBGE (acrescente em dados/coleta/leitura/cnpj_municipios.csv):\n  "
                         + "\n  ".join(f"{c} {n} ({u})" for c, n, u in sorted(sem, key=str)))
    url = f"https://www.gov.br/receitafederal/pt-br/assuntos/orientacao-tributaria/cadastros/consultas/dados-publicos-cnpj#{mes}"
    for ind, p in por.items():
        # Cadastro completo: município sem estabelecimento tem contagem zero (não "sem valor").
        for c, l in t.items():
            if l["tipo"] == "municipio":
                p.setdefault((c, "total"), [0, 0])
        tot = _somar_acima(t, p)
        _gravar_valores(ind, [{"indicador_id": ind, "territorio": c, "ano": mes[:4], "dimensao": "total", "categoria": "total",
                               "valor": n, "fonte_url": url} for (c, _), (n, _d) in tot.items()])
    anos_ = cnpj_por_ano(r for arq in sorted((CACHE / "cnpj").glob("estab_*.csv")) for r in csv.reader(arq.open(encoding="latin-1"), delimiter=";"))
    with (DADOS / "livraria_cnpj_ano.csv").open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=["uf", "ano", "aberturas", "baixas", "baixas_lote"])
        w.writeheader()
        w.writerows(anos_)
    print(f"livraria_cnpj_ano: {len(anos_)} linhas")


def _leitura_retratos():
    """Retratos da Leitura: dados/coleta/leitura/retratos.csv (transcrição com página) → indicador_valor de leitores e livros_por_ano."""
    for ind in ("leitores", "livros_por_ano"):
        linhas = [{**l, "indicador_id": ind} for l in csv.DictReader((DADOS / "coleta" / "leitura" / "retratos.csv").open(encoding="utf-8"))
                  if l["indicador"] == ind]
        _gravar_valores(ind, linhas)


CAMPOS_LIVRARIA = ["id", "nome", "municipio", "tipo", "foco", "rede", "endereco", "bairro", "lat", "lon", "site", "redes", "situacao",
                   "ano_abertura", "ano_encerramento", "fonte", "verificado_em"]
CAMPOS_CLUBE = ["id", "nome", "municipio", "formato", "periodicidade", "foco", "publico", "aberto", "gratuito", "como_entrar", "organizacao", "organizacao_tipo", "rede",
                "local_tipo", "livraria_id", "local_nome", "bairro", "lat", "lon", "link", "situacao", "ultimo_encontro", "encerrado_em", "ciclo", "fonte", "verificado_em"]


def clubes_do_pais(ids: set) -> list[dict]:
    """dados/coleta/clubes/clubes.csv (RF-45) → linhas de clube.csv. Id = nome + cidade. Sem cidade, só o on-line. Repetido é erro."""
    codigos, clubes, arq = _codigos_ibge(_territorios()), [], BRUTO / "clubes" / "clubes.csv"
    for r in csv.DictReader(arq.open(encoding="utf-8")) if arq.exists() else []:
        r = {k: (v or "").strip() for k, v in r.items()}
        mun = codigos.get((_norm_lugar(r["municipio"]), r["uf"])) if r["municipio"] else ""
        if mun is None:
            raise SystemExit(f"clubes.csv: município '{r['municipio']}' ({r['uf']}) não existe no IBGE")
        base, cidade = slug(r["nome"]), slug(r["municipio"])
        cid = base if not cidade or base.endswith("-" + cidade) else f"{base}-{cidade}"
        if cid in ids:
            raise SystemExit(f"clubes.csv: '{r['nome']}' em {r['municipio'] or 'on-line'} já está no cadastro ({cid})")
        ids.add(cid)
        clubes.append({**{c: r.get(c, "") for c in CAMPOS_CLUBE}, "id": cid, "municipio": mun})
    return clubes


def livrarias_do_pais(ids: set) -> list[dict]:
    """dados/coleta/livrarias/lojas_*.csv → linhas de livraria.csv. Id = nome + cidade: não depende da ordem dos arquivos. Repetida é erro."""
    codigos, livs = _codigos_ibge(_territorios()), []
    for arq in sorted((BRUTO / "livrarias").glob("lojas_*.csv")):
        for r in csv.DictReader(arq.open(encoding="utf-8")):
            r = {k: (v or "").strip() for k, v in r.items()}
            mun = codigos.get((_norm_lugar(r["municipio"]), r["uf"]))
            if not mun:
                raise SystemExit(f"{arq.name}: município '{r['municipio']}' ({r['uf']}) não existe no IBGE")
            base, cidade = slug(r["nome"]), slug(r["municipio"])
            lid = base if base.endswith("-" + cidade) else f"{base}-{cidade}"
            if lid in ids:
                raise SystemExit(f"{arq.name}: '{r['nome']}' em {r['municipio']} já está no cadastro ({lid})")
            ids.add(lid)
            livs.append({**{c: r.get(c, "") for c in CAMPOS_LIVRARIA}, "id": lid, "municipio": mun,
                         "rede": "true" if r["rede"].lower() in ("true", "1", "sim") else "false"})
    return livs


TERMO_LIVRO = re.compile(r"livr|sebo\b|book|liter|leitur|alfarrab|bibli|editor", re.I)
CAMPOS_CANDIDATA = ["pista", "nome", "endereco", "bairro", "cep", "abertura", "origem", "decisao", "motivo"]


def livrarias():
    """coleta.py livrarias candidatas <código> | fechar <código> (CA-40.2 e CA-40.4, D52). As candidatas ficam em CACHE/livrarias/<código>.csv, fora
    do repositório: o CNPJ de microempreendedor traz nome e endereço de pessoa. decisao: entrou · descartada · sem sinal · repetida."""
    acao, mun = sys.argv[2:4]
    t, arq = _territorios(), CACHE / "livrarias" / f"{sys.argv[3]}.csv"
    if t.get(mun, {}).get("tipo") != "municipio":
        raise SystemExit(f"{mun} não é código de município do IBGE")
    if acao == "candidatas":
        if arq.exists():
            raise SystemExit(f"{arq} já existe e guarda as decisões; apague-o para recomeçar")
        _, ibge_de = _codigos_receita(t)
        linhas = [{"pista": "0 cadastro", "nome": l["nome"], "endereco": l["endereco"], "bairro": l["bairro"], "origem": l["fonte"], "decisao": "entrou"}
                  for l in ler("livraria") if l["municipio"] == mun]
        for a in sorted((CACHE / "cnpj").glob("estab_*.csv")):
            for r in csv.reader(a.open(encoding="latin-1"), delimiter=";"):
                if len(r) < 21 or r[5] != "02" or r[11] not in CNAE_LIVRARIA or ibge_de(r[20], r[19]) != mun:
                    continue
                linhas.append({"pista": "1 nome de livro" if TERMO_LIVRO.search(r[4]) else "2 filial" if r[3] == "2" else "4 com nome" if r[4] else "5 sem nome",
                               "nome": r[4], "endereco": " ".join(f"{r[13]} {r[14]}, {r[15]} {r[16]}".split()), "bairro": r[17], "cep": r[18],
                               "abertura": r[10], "origem": "CNPJ"})
        q = f'[out:json][timeout:90];area["IBGE:GEOCODIGO"="{mun}"]->.a;nwr["shop"="books"](area.a);out tags;'
        for e in _json("https://overpass-api.de/api/interpreter?" + urllib.parse.urlencode({"data": q}))["elements"]:
            g = e.get("tags", {})
            linhas.append({"pista": "3 OpenStreetMap", "nome": g.get("name", ""), "endereco": f"{g.get('addr:street', '')}, {g.get('addr:housenumber', '')}".strip(", "),
                           "bairro": g.get("addr:suburb", ""), "origem": f"OSM {e['type'][0]}{e['id']}"})
        arq.parent.mkdir(parents=True, exist_ok=True)
        with arq.open("w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=CAMPOS_CANDIDATA, restval="")
            w.writeheader()
            w.writerows(sorted(linhas, key=lambda l: (l["pista"], l["nome"].lower())))
        print(f"{len(linhas)} candidatas em {arq}")
    elif acao == "fechar":
        novo = fechar_cidade(mun, list(csv.DictReader(arq.open(encoding="utf-8"))), sum(l["municipio"] == mun for l in ler("livraria")), time.strftime("%Y-%m-%d"))
        gravar("livraria_cidade", sorted([l for l in ler("livraria_cidade") if l["municipio"] != mun] + [novo], key=lambda l: l["municipio"]))
        print(novo)
    else:
        raise SystemExit("use: coleta.py livrarias candidatas|fechar <código do IBGE>")


def fechar_cidade(mun: str, candidatas: list[dict], confirmadas: int, hoje: str) -> dict:
    """Contagens da cidade percorrida; para com candidata sem decisão ou se as que entraram não forem as do cadastro."""
    d = [c["decisao"].strip().lower() for c in candidatas]
    n = {k: d.count(k) for k in ("entrou", "descartada", "sem sinal", "repetida")}
    if len(d) != sum(n.values()):
        raise SystemExit(f"{len(d) - sum(n.values())} candidatas sem decisão (entrou, descartada, sem sinal ou repetida)")
    if n["entrou"] != confirmadas:
        raise SystemExit(f"{n['entrou']} candidatas entraram, mas o cadastro tem {confirmadas} livrarias da cidade")
    return {"municipio": mun, "candidatas": len(d) - n["repetida"], "descartadas": n["descartada"], "sem_sinal": n["sem sinal"], "conferido_em": hoje, "observacao": ""}


def mapeamento():
    """dados/coleta/mapeamento/<código>/livrarias.csv e clubes.csv → dados/livraria.csv e dados/clube.csv (RF-34, D40), com id em slug.
    Clube numa livraria aponta para ela pelo nome. Privacidade: clube em casa ou on-line perde bairro, local e coordenadas.
    Livrarias das outras cidades (RF-40, D52): dados/coleta/livrarias/lojas_*.csv, com município e UF por extenso; o id leva a cidade.
    Clubes das outras cidades (RF-45, D61): dados/coleta/clubes/clubes.csv, do mesmo jeito."""
    livs, clubes = [], []
    for pasta in sorted(p for p in (BRUTO / "mapeamento").glob("*") if p.is_dir()):
        mun, ids, por_nome = pasta.name, set(), {}
        ler_ = lambda nome: list(csv.DictReader((pasta / nome).open(encoding="utf-8"))) if (pasta / nome).exists() else []

        def novo_id(nome):
            base, i = slug(nome), 2
            lid = base
            while lid in ids:
                lid, i = f"{base}-{i}", i + 1
            ids.add(lid)
            return lid
        for r in ler_("livrarias.csv"):
            lid = novo_id(r["nome"])
            por_nome[r["nome"].strip().lower()] = lid
            livs.append({**{c: (r.get(c) or "").strip() for c in CAMPOS_LIVRARIA}, "id": lid, "municipio": mun,
                         "rede": "true" if (r.get("rede") or "").strip().lower() in ("true", "1", "sim") else "false"})
        ids_c = set()
        for r in ler_("clubes.csv"):
            base, i = slug(r["nome"]), 2
            cid = base
            while cid in ids_c:
                cid, i = f"{base}-{i}", i + 1
            ids_c.add(cid)
            c = {**{k: (r.get(k) or "").strip() for k in CAMPOS_CLUBE}, "id": cid, "municipio": mun}
            c["livraria_id"] = por_nome.get((r.get("livraria") or "").strip().lower(), "")
            if c["local_tipo"] == "livraria" and not c["livraria_id"]:
                print(f"  clube {r['nome']}: livraria '{r.get('livraria')}' não está em livrarias.csv; local vira espaco_publico")
                c["local_tipo"] = "espaco_publico"
                c["local_nome"] = c["local_nome"] or r.get("livraria", "")
            if c["local_tipo"] in ("casa", "online", "nao_informado"):
                c.update(bairro="", lat="", lon="", local_nome="")
            c["aberto"] = {"true": "true", "1": "true", "sim": "true", "false": "false", "0": "false", "não": "false"}.get(c["aberto"].lower(), "")
            clubes.append(c)
    livs += livrarias_do_pais({l["id"] for l in livs})
    clubes += clubes_do_pais({c["id"] for c in clubes})
    for nome, campos, linhas in (("livraria", CAMPOS_LIVRARIA, livs), ("clube", CAMPOS_CLUBE, clubes)):
        with (DADOS / f"{nome}.csv").open("w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=campos)
            w.writeheader()
            w.writerows(linhas)
    print(f"{len(livs)} livrarias e {len(clubes)} clubes em dados/livraria.csv e dados/clube.csv")


CAMPOS_EVENTO = ["id", "nome", "tipo", "municipio", "organizador", "site", "redes", "ano_inicio", "fonte", "verificado_em"]
CAMPOS_EDICAO = ["evento_id", "numero", "ano", "data_inicio", "data_fim", "municipio", "local", "tema", "situacao", "formato", "publico",
                 "publico_fonte", "fonte", "verificado_em"]


def eventos():
    """dados/coleta/eventos/eventos_N.csv + edicoes_N.csv (RF-35, D41) → dados/evento.csv, evento_edicao.csv e evento_homenageado.csv.
    Município por nome + UF contra territorio (exceções em dados/coleta/eventos/municipios.csv: municipio, uf, codigo)."""
    pasta = BRUTO / "eventos"
    t = {l["codigo"]: l for l in csv.DictReader((DADOS / "territorio.csv").open(encoding="utf-8"))}
    norm, cod = _norm_lugar, _codigos_ibge(t)
    exc = {(norm(l["municipio"]), l["uf"]): l["codigo"] for l in csv.DictReader((pasta / "municipios.csv").open(encoding="utf-8"))} if (pasta / "municipios.csv").exists() else {}
    pessoas = {p["id"] for p in ler("pessoa")}
    sem = set()

    def municipio(nome, uf):
        c = exc.get((norm(nome), uf)) or cod.get((norm(nome), uf))
        if not c:
            sem.add(f"{nome} ({uf})")
        return c or ""
    evs, por_nome, eds, hom = {}, {}, {}, {}
    for arq in sorted(pasta.glob("eventos_*.csv")):
        for r in csv.DictReader(arq.open(encoding="utf-8")):
            eid = slug(r["nome"])
            if eid in evs:
                continue
            por_nome[r["nome"].strip()] = eid
            # Evento itinerante (sem sede na fonte): a sede vira a cidade da edição mais recente, logo abaixo.
            evs[eid] = {**{c: (r.get(c) or "").strip() for c in CAMPOS_EVENTO}, "id": eid,
                        "municipio": municipio(r["municipio"], r["uf"]) if (r.get("municipio") or "").strip() else ""}
    for arq in sorted(pasta.glob("edicoes_*.csv")):
        for r in csv.DictReader(arq.open(encoding="utf-8")):
            eid = por_nome.get(r["evento"].strip()) or (slug(r["evento"]) if slug(r["evento"]) in evs else None)
            if not eid:
                raise SystemExit(f"{arq.name}: evento '{r['evento']}' não está em nenhum eventos_*.csv")
            ini = (r.get("data_inicio") or "").strip()
            if not ini:
                continue
            mun, uf = (r.get("municipio") or "").strip(), (r.get("uf") or "").strip()
            sede = evs[eid]["municipio"]
            d = {**{c: (r.get(c) or "").strip() for c in CAMPOS_EDICAO}, "evento_id": eid, "ano": ini[:4],
                 # sem município na edição, vale a sede do evento; sem UF, a da sede
                 "municipio": municipio(mun, uf or (t[t[sede]["pai"]]["sigla"] if sede else "")) if mun else (sede or municipio("", uf))}
            eds[(eid, ini)] = d
            for n in [x.strip() for x in (r.get("homenageados") or "").split("|") if x.strip()]:
                hom[(eid, ini, n)] = {"evento_id": eid, "data_inicio": ini, "nome": n, "pessoa_id": slug(n) if slug(n) in pessoas else ""}
    for eid, ev in evs.items():
        if not ev["municipio"]:
            recentes = sorted((d for d in eds.values() if d["evento_id"] == eid and d["municipio"]), key=lambda d: d["data_inicio"])
            if not recentes:
                sem.add(f"{ev['nome']} (sem cidade-sede nem edição com cidade)")
                continue
            ev["municipio"] = recentes[-1]["municipio"]
    if sem:
        raise SystemExit("municípios sem código do IBGE (acrescente em dados/coleta/eventos/municipios.csv):\n  " + "\n  ".join(sorted(sem)))
    for nome, campos, linhas in (("evento", CAMPOS_EVENTO, [evs[k] for k in sorted(evs)]),
                                  ("evento_edicao", CAMPOS_EDICAO, [eds[k] for k in sorted(eds)]),
                                  ("evento_homenageado", ["evento_id", "data_inicio", "nome", "pessoa_id"], [hom[k] for k in sorted(hom)])):
        with (DADOS / f"{nome}.csv").open("w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=campos)
            w.writeheader()
            w.writerows(linhas)
    print(f"{len(evs)} eventos, {len(eds)} edições, {len(hom)} homenageados ({sum(1 for h in hom.values() if h['pessoa_id'])} na base)")


def _catalogo(novos: list[dict]):
    """Acrescenta ou atualiza indicadores em dados/indicador.csv (mesmo id mantém a ordem; novo vai para o fim)."""
    arq = DADOS / "indicador.csv"
    atual = {l["id"]: l for l in csv.DictReader(arq.open(encoding="utf-8"))}
    prox = max((int(l["ordem"]) for l in atual.values()), default=0) + 1
    for n in novos:
        ordem = atual[n["id"]]["ordem"] if n["id"] in atual else str(prox)
        prox += n["id"] not in atual
        atual[n["id"]] = {c: (n.get(c) or "").strip() for c in CAMPOS_INDICADOR} | {"ordem": ordem}
    with arq.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=CAMPOS_INDICADOR)
        w.writeheader()
        w.writerows(sorted(atual.values(), key=lambda l: int(l["ordem"])))


def _leitura_arquivo():
    """coleta.py leitura arquivo <fonte>: transcrição de agente (protocolo em dados/coleta/leitura/PROTOCOLO.md) →
    dados/indicador.csv (catálogo de <fonte>_indicadores.csv) e dados/indicador_valor/<indicador>.csv."""
    fonte = sys.argv[3]
    pasta = DADOS / "coleta" / "leitura"
    cat = list(csv.DictReader((pasta / f"{fonte}_indicadores.csv").open(encoding="utf-8")))
    _catalogo(cat)
    por = {}
    for l in csv.DictReader((pasta / f"{fonte}.csv").open(encoding="utf-8")):
        por.setdefault(l["indicador"], []).append({**l, "indicador_id": l["indicador"], "suprimido": l["valor"].strip() == ""})
    for ind in sorted(por):
        _gravar_valores(ind, por[ind])
    sem = {c["id"] for c in cat} - set(por)
    if sem:
        print("sem valores:", ", ".join(sorted(sem)))


SAEB_ARQUIVOS = {  # planilhas oficiais, ligadas em gov.br/inep/.../saeb/resultados/<ano>; onde há duas, UFs e municípios
    "2011": "educacao_basica/saeb/2011/resultado/resultados_saeb_2011_brasil_estados_municipios.xlsx",
    "2013": "educacao_basica/saeb/2013/resultado/resultados_saeb_2013_brasil_estados_municipios.xlsx",
    "2015": ("educacao_basica/saeb/aneb_anresc/resultados/resultados_estaduais_saeb_2015.xlsx", "educacao_basica/saeb/aneb_anresc/resultados/resultados_municipais_saeb_2015.xls"),
    "2017": "educacao_basica/saeb/2019/resultados/Resultados_Saeb_2017_Brasil_Estados_Municipios.zip",
    "2019": "educacao_basica/saeb/2019/resultados/Resultados_Saeb_2019_Brasil_Estados_Municipios.xlsx",
    "2021": "saeb/resultados/saeb_2021_brasil_estados_municipios.xlsx",
    "2023": "saeb/resultados/planilha_de_resultados_2023.rar",
    "2025": "saeb/resultados/saeb_2025_brasil_estados_municipios_censitario.xlsx",
}


def _leitura_saeb():
    """dados/coleta/leitura/saeb.csv (médias transcritas das planilhas do INEP, uma linha por ano, lugar e rede) → três indicadores.
    Nos municípios o INEP só publica a rede pública: entra como tal, sem total, e o app compara com a pública do estado e do Brasil."""
    pasta = DADOS / "coleta" / "leitura"
    _catalogo(list(csv.DictReader((pasta / "saeb_indicadores.csv").open(encoding="utf-8"))))
    por = {"5ef": [], "9ef": [], "em": []}
    for l in csv.DictReader((pasta / "saeb.csv").open(encoding="utf-8")):
        terr, ano, mun = l["territorio"], l["ano"], len(l["territorio"]) == 7
        arq = SAEB_ARQUIVOS[ano]
        url = "https://download.inep.gov.br/" + (arq if isinstance(arq, str) else arq[mun])
        obs = "Rede pública = estadual e municipal: a planilha de 2011 não soma a federal" if ano == "2011" and l["rede"] == "publica" else ""
        if (terr, ano) == ("BR", "2015"):  # a planilha de 2015 só traz UFs e municípios
            url = "https://storage.googleapis.com/basedosdados-public/one-click-download/br_inep_saeb/brasil/brasil.csv.gz"
            obs = "Base dos Dados, br_inep_saeb: a planilha oficial de 2015 não traz o Brasil"
        for etapa, linhas in por.items():
            if l[f"lp_{etapa}"]:
                linhas.append({"indicador_id": f"saeb_lp_{etapa}", "territorio": terr, "ano": ano, "dimensao": "total" if l["rede"] == "total" else "rede",
                               "categoria": l["rede"], "valor": l[f"lp_{etapa}"], "fonte_url": url, "observacao": obs})
    for etapa, linhas in por.items():
        _gravar_valores(f"saeb_lp_{etapa}", linhas)


def _leitura_pnad():
    """PNAD Contínua, módulo anual de educação (SIDRA 7113 por sexo e idade; 7125 por cor ou raça): taxa de analfabetismo de 15+,
    Brasil, regiões e UFs. O IBGE publica o coeficiente de variação; a margem de 95% é 1,96 × taxa × CV."""
    _catalogo([{"id": "analfabetismo_pnad", "nome": "Taxa de analfabetismo (15 anos ou mais, PNAD Contínua)",
                "definicao": "Percentual das pessoas de 15 anos ou mais que não sabem ler e escrever um bilhete simples, na PNAD Contínua (módulo anual de educação).",
                "unidade": "percentual", "tipo_fonte": "pesquisa_amostral", "nivel": "uf",
                "fonte_nome": "IBGE, PNAD Contínua (tabelas SIDRA 7113 e 7125)", "fonte_url": "https://sidra.ibge.gov.br/tabela/7113",
                "limitacoes": "Pergunta declarada (saber ler e escrever um bilhete simples), como no Censo, mas medida por amostra: não compare diretamente com a taxa de alfabetização do Censo 2022 (o complemento não é exato). "
                              "Sem 2020 e 2021: o IBGE não divulgou o módulo de educação desses anos (pandemia). Cor ou raça só em branca e preta ou parda (negra), como a tabela publica. "
                              "A margem de erro é calculada do coeficiente de variação publicado pelo IBGE (1,96 × taxa × CV); a tabela não publica o tamanho da amostra.",
                "tema": "alfabetizacao"}])
    url = "https://apisidra.ibge.gov.br/values/t/{t}/n1/all/n2/all/n3/all/v/10267,10268/p/all/{c}"
    pedidos = [(7113, "c2/all/c58/2795,3302"), (7125, "c86/all/c58/2795")]
    vals = {}
    for t, c in pedidos:
        rows = _json(url.format(t=t, c=c))[1:]
        for r in rows:
            terr = "BR" if r["NC"] == "1" else r["D1C"]
            cat, idade = r["D4N"], r["D5C"]
            if t == 7113:
                rec = (("total", "total") if cat == "Total" else ("sexo", {"Homens": "homens", "Mulheres": "mulheres"}[cat])) if idade == "2795" \
                    else (("faixa_etaria", "60+") if cat == "Total" else None)
            else:
                rec = {"Branca": ("cor_raca", "branca"), "Preta ou parda": ("cor_raca", "negra")}.get(cat)
            if rec is None:
                continue
            k = (terr, r["D3C"], *rec)
            v = vals.setdefault(k, {"indicador_id": "analfabetismo_pnad", "territorio": terr, "ano": r["D3C"], "dimensao": rec[0], "categoria": rec[1],
                                    "fonte_url": f"https://sidra.ibge.gov.br/tabela/{t}"})
            num = None if r["V"] in ("-", "...", "..", "X", "") else float(r["V"])
            v["valor" if r["D2C"] == "10267" else "cv"] = num
    linhas = []
    for v in vals.values():
        if v.get("valor") is None:
            v.update(valor="", suprimido=True, observacao="valor não divulgado pelo IBGE; a tabela não publica o tamanho da amostra")
        else:
            cv = v.get("cv")
            v["margem"] = round(1.96 * v["valor"] * cv / 100, 2) if cv is not None else ""
            v["observacao"] = (f"coeficiente de variação {cv:g}%; margem de 95% = 1,96 × taxa × CV" if cv is not None else "coeficiente de variação não publicado") \
                + "; a tabela não publica o tamanho da amostra"
        linhas.append(v)
    _gravar_valores("analfabetismo_pnad", linhas)


def leitura():
    """coleta.py leitura <fonte>: alfabetizacao · escolas_biblioteca · cnpj · retratos · pnad · saeb · arquivo <inaf|pisa|mercado|bibliotecas>."""
    {"alfabetizacao": _leitura_alfabetizacao, "escolas_biblioteca": _leitura_escolas_biblioteca,
     "cnpj": _leitura_cnpj, "retratos": _leitura_retratos, "pnad": _leitura_pnad, "saeb": _leitura_saeb, "arquivo": _leitura_arquivo}[sys.argv[2]]()


# ---------- novas editoras (RF-37, design D48) ----------

CAMPOS_NOVAS = ["encontrada_em", "fonte", "nome", "cidade", "uf", "subsetor", "site", "pagina", "editora_id"]


def _celulas(chars: list[dict]) -> list[str]:
    """Células de uma linha do PDF, pela ordem em que o texto é desenhado: nome comprido invade a coluna da UF, e pela posição as letras se misturam."""
    cels, ult = [], None
    for c in chars:
        if ult is None or c["x0"] < ult["x0"] - 1 or c["x0"] - ult["x1"] > 3:
            cels.append("")
        cels[-1] += c["text"]
        ult = c
    cels = [re.sub(r"\s+", " ", c).strip() for c in cels if c.strip()]
    if len(cels) == 3 and (m := re.fullmatch(r"(.+?)\s*([A-Z]{2})", cels[0])):  # o nome termina encostado na UF
        cels[:1] = m.groups()
    return cels


def _lista_snel(pdf: bytes) -> list[dict]:
    """Linhas da tabela Editora/Estado/Cidade/Subsetor; [] se o PDF for outro documento."""
    import io
    import pdfplumber  # só esta coleta usa
    linhas = []
    with pdfplumber.open(io.BytesIO(pdf)) as doc:
        for pg in doc.pages:
            tabelas = pg.find_tables()
            if not linhas and (not tabelas or "Subsetor" not in (pg.extract_text() or "")):
                return []
            for rw in (r for t in tabelas for r in t.rows):
                cels = _celulas([c for c in pg.chars if rw.bbox[1] <= (c["top"] + c["bottom"]) / 2 < rw.bbox[3]])
                if not cels or cels[0] == "Editora":
                    continue
                if len(cels) != 4 or not re.fullmatch(r"[A-Z]{2}", cels[1]):
                    raise RuntimeError(f"lista do SNEL: linha fora do formato: {cels}")
                linhas.append(dict(zip(("nome", "uf", "cidade", "subsetor"), cels)))
    return linhas


def _editoras_snel() -> list[dict]:
    posts = _json("https://snel.org.br/wp-json/wp/v2/posts?search=guia%20editoras&per_page=20&orderby=date&order=desc&_fields=link,content")
    for post in posts:
        for url in dict.fromkeys(re.findall(r"https://snel\.org\.br/[^\"'<> ]+\.pdf", post["content"]["rendered"])):
            if linhas := _lista_snel(_baixar(url)):
                return [{**l, "pagina": post["link"], "id": "snel:" + hashlib.sha256(slug(f"{l['nome']} {l['uf']}").encode()).hexdigest()[:12]}
                        for l in linhas]
    raise RuntimeError("lista de editoras do SNEL não encontrada nas notícias do site")


def _editoras_wikidata() -> list[dict]:
    q = """SELECT ?e ?eLabel (SAMPLE(?s) AS ?site) (SAMPLE(?cl) AS ?cidade) WHERE {
      VALUES ?t { wd:Q2085381 wd:Q1320047 wd:Q479716 } ?e wdt:P31 ?t; wdt:P17 wd:Q155.
      OPTIONAL { ?e wdt:P856 ?s } OPTIONAL { ?e wdt:P159 ?c. ?c rdfs:label ?cl. FILTER(lang(?cl) = "pt") }
      SERVICE wikibase:label { bd:serviceParam wikibase:language "pt-br,pt,mul,en". } } GROUP BY ?e ?eLabel"""
    v = lambda b, k: b.get(k, {}).get("value", "")
    linhas = _json("https://query.wikidata.org/sparql?" + urllib.parse.urlencode({"query": q, "format": "json"}))["results"]["bindings"]
    return [{"nome": v(b, "eLabel"), "cidade": v(b, "cidade"), "site": v(b, "site"), "pagina": v(b, "e").replace("http://", "https://"),
             "id": "wikidata:" + v(b, "e").rsplit("/", 1)[-1]} for b in linhas]


def editoras_novas():
    """Editoras que ainda não tinham aparecido no SNEL ou no Wikidata → dados/coleta/editoras/novas.csv, para revisão humana. Não mexe em editora.csv."""
    pasta = BRUTO / "editoras"
    arq_vistas, arq_novas = pasta / "vistas.txt", pasta / "novas.csv"
    vistas = set(arq_vistas.read_text(encoding="utf-8").split()) if arq_vistas.exists() else set()
    chave = lambda nome: slug(re.sub(r"\b(editora|editorial|edições|livros)\b", " ", nome, flags=re.I)) or slug(nome)
    do_site = {chave(e["nome"]): e["id"] for e in ler("editora")}
    novas, ids = [], set(vistas)
    for fonte, coletar in (("snel", _editoras_snel), ("wikidata", _editoras_wikidata)):
        achadas = {e["id"]: e for e in coletar()}
        antes = {i for i in vistas if i.startswith(fonte + ":")}
        if not achadas or len(antes & set(achadas)) < 0.8 * len(antes):
            raise RuntimeError(f"{fonte}: só {len(antes & set(achadas))} das {len(antes)} editoras já vistas; a fonte mudou de formato?")
        da_fonte = [e for i, e in achadas.items() if i not in antes] if antes else []  # 1ª vez: só registra
        novas += [{**e, "fonte": fonte, "encontrada_em": time.strftime("%Y-%m-%d"), "editora_id": do_site.get(chave(e["nome"]), "")} for e in da_fonte]
        ids |= set(achadas)
        print(f"{fonte}: {len(achadas)} editoras, {len(da_fonte)} novas" + ("" if antes else " (primeira execução: só registro)"))
    # Só grava depois que todas as fontes responderam: falha no meio não deixa metade marcada como vista.
    pasta.mkdir(parents=True, exist_ok=True)
    if novas:
        existe = arq_novas.exists()
        with arq_novas.open("a", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=CAMPOS_NOVAS, extrasaction="ignore")
            if not existe:
                w.writeheader()
            w.writerows(novas)
    if ids != vistas:
        arq_vistas.write_text("\n".join(sorted(ids)) + "\n", encoding="utf-8")


def editoras_wikidata():
    """Atributos das editoras conferidas (dados/coleta/editoras/wikidata.csv) → dados/editora_wikidata.csv (CA-38.1, D49). Item fora da lista não entra."""
    with (BRUTO / "editoras" / "wikidata.csv").open(encoding="utf-8", newline="") as f:
        conferidas = list(csv.DictReader(f))
    qids = sorted({c["wikidata"] for c in conferidas}, key=lambda q: int(q[1:]))
    # Sede: P159, senão P131; o lugar (bairro, prédio, distrito) sobe por P131 até o município (P1585) ou a UF (P300).
    q = f"""SELECT ?e ?eLabel (MIN(YEAR(?f)) AS ?ini) (MIN(YEAR(?d)) AS ?fim) (SAMPLE(?s) AS ?site)
        (GROUP_CONCAT(DISTINCT ?m1) AS ?sede) (GROUP_CONCAT(DISTINCT ?m2) AS ?lugar) (GROUP_CONCAT(DISTINCT ?u1) AS ?ufsede) (GROUP_CONCAT(DISTINCT ?u2) AS ?uflugar) WHERE {{
      VALUES ?e {{ {" ".join("wd:" + x for x in qids)} }}
      OPTIONAL {{ ?e wdt:P571 ?f }} OPTIONAL {{ ?e wdt:P576 ?d }} OPTIONAL {{ ?e wdt:P856 ?s }}
      OPTIONAL {{ ?e wdt:P159/wdt:P131*/wdt:P1585 ?m1 }} OPTIONAL {{ ?e wdt:P131/wdt:P131*/wdt:P1585 ?m2 }}
      OPTIONAL {{ ?e wdt:P159/wdt:P131*/wdt:P300 ?u1 }} OPTIONAL {{ ?e wdt:P131/wdt:P131*/wdt:P300 ?u2 }}
      SERVICE wikibase:label {{ bd:serviceParam wikibase:language "pt-br,pt,mul,en". }} }} GROUP BY ?e ?eLabel"""
    pedido = urllib.request.Request("https://query.wikidata.org/sparql", urllib.parse.urlencode({"query": q, "format": "json"}).encode(), {"User-Agent": UA})
    with urllib.request.urlopen(pedido, timeout=120) as r:
        achados = {b["e"]["value"].rsplit("/", 1)[-1]: {k: v["value"] for k, v in b.items()} for b in json.load(r)["results"]["bindings"]}
    if len(achados) < len(qids):
        raise RuntimeError(f"Wikidata: vieram {len(achados)} de {len(qids)} editoras")
    cods = {t["codigo"]: t for t in ler("territorio")}
    siglas = {t["sigla"] for t in cods.values() if t["tipo"] == "uf"}
    linhas = []
    for c in conferidas:
        a = achados[c["wikidata"]]
        # Só vale lugar único: com duas sedes, o item não diz qual; fica vazio.
        muns = next((m for m in ([x for x in a.get(k, "").split() if len(x) == 7 and x in cods] for k in ("sede", "lugar")) if m), [])
        mun = muns[0] if len(muns) == 1 else ""
        ufs = next((u for u in ([x[3:] for x in a.get(k, "").split() if x[3:] in siglas] for k in ("ufsede", "uflugar")) if u), [])
        linhas.append({"wikidata": c["wikidata"], "editora_id": c["editora_id"], "nome": re.sub(r"\s*\(editora\)$", "", a["eLabel"]), "municipio": mun,
                       "uf": cods[cods[mun]["pai"]]["sigla"] if mun else ufs[0] if len(ufs) == 1 else "",
                       "ano_fundacao": a.get("ini", ""), "ano_encerramento": a.get("fim", ""), "site": a.get("site", "")})
    gravar("editora_wikidata", linhas)
    print(f"{len(qids)} itens, {sum(bool(l['editora_id']) for l in linhas)} já na base, {sum(bool(l['uf']) for l in linhas)} com UF, {sum(bool(l['ano_fundacao']) for l in linhas)} com fundação")


# ---------- autores do acervo da UFSC (RF-42, D56) ----------
UFSC = "https://dados.literaturabrasileira.ufsc.br"
# Quem nasceu numa cidade ou num estado, uma linha por lugar: a UFSC liga a pessoa à cidade e ao estado ao mesmo tempo.
UFSC_CONSULTA = """PREFIX o: <http://dbpedia.org/ontology/> PREFIX p: <http://dbpedia.org/property/> PREFIX f: <http://xmlns.com/foaf/0.1/>
PREFIX rs: <http://www.w3.org/2000/01/rdf-schema#> PREFIX w: <http://www.w3.org/2002/07/owl#>
SELECT ?s ?cidade (SAMPLE(?l) AS ?nome) (SAMPLE(?g) AS ?genero) (GROUP_CONCAT(DISTINCT ?y;separator=" ") AS ?nasc) (GROUP_CONCAT(DISTINCT ?m;separator=" ") AS ?morte)
  (GROUP_CONCAT(DISTINCT ?t;separator=" ") AS ?paginas) (GROUP_CONCAT(DISTINCT ?d;separator=" ") AS ?iguais) (COUNT(DISTINCT ?ob) AS ?obras) WHERE {
  %s
  ?s a o:Writer ; p:birthPlace ?c ; rs:label ?l . ?ob o:author ?s .
  OPTIONAL { ?s p:birthYear ?y } OPTIONAL { ?s p:deathYear ?m } OPTIONAL { ?s f:gender ?g } OPTIONAL { ?s f:isPrimaryTopicOf ?t } OPTIONAL { ?s w:sameAs ?d }
} GROUP BY ?s ?cidade"""
UFSC_NO_ESTADO = """{ ?c a o:City ; rs:label ?cidade ; o:subdivision ?e } UNION { ?c a o:State . BIND(?c AS ?e) } ?e a o:State ; rs:label ?el . FILTER(STR(?el) = "%s")"""
UFSC_SO_BRASIL = f"""VALUES ?c {{ <{UFSC}/resource/Brasil> }} FILTER NOT EXISTS {{ ?s p:birthPlace ?x . ?x a o:State }}"""


def _chave_ufsc(i: str) -> str:
    """A UFSC regrava os ids ("Antonieta_de_Barros" virou "Antonieta de Barros", "d&#39;Eça" virou "d'Eça"): as decisões comparam sem pontuação."""
    return slug(html.unescape(i).replace("_", " "))


def _nome_literario(i: str, rotulo: str) -> str:
    """O id traz o nome conhecido ("Chacal_(poeta)"); o rótulo, muitas vezes o civil, que não é publicado (CA-42.1). Título de nobreza vai junto."""
    nome = " ".join(re.sub(r"\s*\([^)]*\)\s*$", "", html.unescape(i).replace("_", " ")).split()).rstrip(".")
    nobre = re.match(r"(?:\S+ )?(?:Barão|Baronesa|Visconde|Viscondessa|Marquês|Marquesa|Conde|Condessa|Duque|Duquesa) d", rotulo)
    return f"{nome}, {rotulo}" if nobre and not _palavras(slug(nome)) & _palavras(slug(rotulo)) else nome


def _ufsc_csv(nome: str) -> list[dict]:
    p = BRUTO / "ufsc" / f"{nome}.csv"
    return list(csv.DictReader(p.open(encoding="utf-8"))) if p.exists() else []


def juntar_ufsc(por_uf: dict, codigos: dict, decididos: dict) -> tuple[list[dict], list[dict]]:
    """{sigla: linhas da consulta} → (uma linha por pessoa com `id`, `municipio` e `uf`, relatório). `codigos`: _codigos_ibge; `decididos`:
    {(cidade como a UFSC escreve, UF): código, ou "" quando não há município certo} (CA-42.3)."""
    pessoas, sem_codigo = {}, {}
    for uf, linhas in por_uf.items():
        for a in linhas:
            i = urllib.parse.unquote(a["s"].rsplit("/resource/", 1)[1])
            p = pessoas.setdefault(i, {**a, "id": i, "ufs": set(), "muns": set()})
            p["ufs"].add(uf)
            if a.get("cidade"):
                nome = re.sub(r"\s*\(.*", "", a["cidade"])
                cod = decididos.get((nome, uf), codigos.get((_norm_lugar(nome), uf)))
                if cod is None:
                    sem_codigo.setdefault((nome, uf), []).append(i)
                elif cod:
                    p["muns"].add(cod)
    revisar = [{"id": "", "nome": f"{nome} ({uf})", "motivo": f"cidade sem código do IBGE: {len(ids)} pessoas", "pessoa_id": ""} for (nome, uf), ids in sorted(sem_codigo.items())]
    for p in pessoas.values():
        ufs, muns = p.pop("ufs"), p.pop("muns")
        p["uf"], p["municipio"] = next(iter(ufs)) if len(ufs) == 1 else "", next(iter(muns)) if len(muns) == 1 and len(ufs) == 1 else ""
        if len(ufs) > 1 or len(muns) > 1:
            revisar.append({"id": p["id"], "nome": p["nome"], "motivo": f"mais de um lugar de nascimento na UFSC: {', '.join(sorted(ufs | muns))}", "pessoa_id": ""})
    return list(pessoas.values()), revisar


def linhas_ufsc(achados, nomes_mun, pessoas, wiki, decisoes, excluidos, hoje) -> tuple[list[dict], list[dict]]:
    """Pessoas de juntar_ufsc → (linhas de autor_ufsc, relatório para conferência). `nomes_mun`: {código: nome}; `wiki`: {verbete da pt.wikipedia
    em slug: pessoa_id}; `decisoes`: {id: pessoa_id, ou "" quando não é ninguém da base} (CA-42.4, CA-42.5)."""
    por_nome, por_palavra = {}, {}
    for p in pessoas.values():
        por_nome.setdefault(slug(p["nome"]), []).append(p)
    for s in por_nome:
        for x in _palavras(s):
            por_palavra.setdefault(x, set()).add(s)
    linhas, revisar = [], []
    for a in achados:
        i, mun, uf = a["id"], a["municipio"], a["uf"]
        if _chave_ufsc(i) in excluidos:
            continue
        nomes_a = [n.strip() for n in html.unescape(a["nome"]).replace("\\'", "'").split(";") if n.strip()]  # a fonte junta as variantes com ";"
        nome = _nome_literario(i, nomes_a[0])
        if max(map(len, slug(nome).split("-"))) < 2 or "ilegivel" in slug(nome) or nome.startswith("["):  # "* * *", "F. L.", "[não identificado]": obra sem autoria identificada, não uma pessoa
            continue
        avisar = lambda motivo, pid="": revisar.append({"id": i, "nome": nome, "motivo": motivo, "pessoa_id": pid})
        anos = {}
        for campo in ("nasc", "morte"):
            vs = a.get(campo, "").split()
            anos[campo] = int(vs[0]) if len(vs) == 1 and vs[0].isdigit() and 1500 <= int(vs[0]) <= int(hoje[:4]) else None
            if vs and anos[campo] is None:
                avisar(f"ano impossível ou repetido ({campo}): {' '.join(vs)}")
        n, m = anos["nasc"], anos["morte"]
        if n and m and not 0 <= m - n <= 110:
            avisar(f"vida impossível: {n}–{m}")
            n = m = None
        paginas = a.get("paginas", "").split()
        verbetes = {slug(x) for x in _titulos_wiki(a)}
        lugar_bate = lambda p: bool(mun) and _norm_lugar(p["municipio_nascimento"]) == _norm_lugar(nomes_mun[mun]) and p["uf_nascimento"] == uf
        dista = lambda p: abs(n - int(p["ano_nascimento"])) if n and p["ano_nascimento"] else None
        chaves = {slug(html.unescape(x).replace("_", " ")) for x in [*nomes_a, i]} | verbetes  # o id e o verbete trazem outra grafia do nome
        pid = decisoes.get(_chave_ufsc(i))
        if pid is None:
            pid = next((wiki[v] for v in sorted(verbetes) if v in wiki), "")
            iguais = {p["id"]: p for c in chaves for p in por_nome.get(c, [])}
            if not pid and len(iguais) == 1:
                p = next(iter(iguais.values()))
                if (dista(p) or 0) <= 1 and (lugar_bate(p) or dista(p) is not None):
                    pid = p["id"]
            if not pid:
                perto = {s for c in chaves for x in _palavras(c) for s in por_palavra.get(x, ())}
                for s in sorted(perto):
                    if any(c == s or _nome_contido(c, s) or _parecidos(c, s) for c in chaves):
                        for p in por_nome[s]:  # nome só parecido precisa de ano próximo ou, sem ano, do mesmo estado; o igual sempre vai para conferência
                            if s in chaves or (dista(p) <= 3 if dista(p) is not None else p["uf_nascimento"] == uf != ""):
                                avisar(f"parecido com {p['nome']} ({p['ano_nascimento'] or 's/ano'}, {p['municipio_nascimento'] or 's/cidade'})", p["id"])
        if pid and pid not in pessoas:
            raise ValueError(f"casamentos.csv: {i} aponta para {pid}, que não existe")
        linhas.append({"id": i, "nome": nome, "genero": {"M": "homem", "F": "mulher"}.get(a.get("genero"), ""), "ano_nascimento": n or "", "ano_morte": m or "",
                       "municipio": mun, "uf": uf, "obras": a["obras"], "pessoa_id": pid, "consultado_em": hoje,
                       "url": next((u for u in paginas if u.startswith("https://literaturabrasileira.ufsc.br/")), f"{UFSC}/resource/{urllib.parse.quote(i)}")})
    vezes = {}
    for l in linhas:
        vezes.setdefault(l["pessoa_id"], []).append(l)
    for pid, ls in vezes.items():
        if pid and len(ls) > 1:  # dois registros da UFSC para a mesma pessoa: ninguém casa até alguém decidir
            for l in ls:
                revisar.append({"id": l["id"], "nome": l["nome"], "motivo": f"{len(ls)} registros da UFSC casam com a mesma pessoa", "pessoa_id": pid})
                l["pessoa_id"] = ""
    return linhas, revisar


def repetidos_ufsc(linhas) -> list[dict]:
    """Relatório dos registros que parecem a mesma pessoa duas vezes na UFSC: mesma cidade, mesmo ano de nascimento e nome parecido (CA-42.16)."""
    grupos, revisar = {}, []
    for l in linhas:
        if l["municipio"] and l["ano_nascimento"]:
            grupos.setdefault((l["municipio"], l["ano_nascimento"]), []).append(l)
    for ls in grupos.values():
        for a, b in itertools.combinations(ls, 2):
            x, y = slug(a["nome"]), slug(b["nome"])
            if x == y or _parecidos(x, y) or _nome_contido(x, y):
                revisar.append({"id": a["id"], "nome": a["nome"], "motivo": f"talvez repetido na UFSC: {b['id']}", "pessoa_id": a["pessoa_id"] or b["pessoa_id"]})
    return revisar


def _titulos_wiki(a: dict) -> list[str]:
    """Verbetes da Wikipédia em português que a própria UFSC liga à pessoa."""
    return [urllib.parse.unquote(u.rsplit("/", 1)[1]).replace("\\", "").replace("_", " ") for u in f"{a.get('paginas', '')} {a.get('iguais', '')}".split()
            if re.match(r"https?://pt\.(wikipedia|dbpedia)\.org/", u)]


def _verbete(texto: str) -> dict:
    """Introdução de um verbete → {lugar, nasc, morte}, do primeiro parêntese com ano antes do verbo: "Fulano (Cidade, 1 de maio de 1850 — Cidade, 1900) foi…".
    Os anos vêm em conjunto, porque o verbete às vezes dá mais de um ("1850 ou 1851")."""
    texto, antes = " ".join(texto.split())[:600], 0
    for m in re.finditer(r"\(([^()]*(?:\([^()]*\)[^()]*)*)\)", texto):
        if re.search(r"\b(?:foi|é|era|nasceu)\b", texto[antes:m.start()]):  # depois do verbo, o ano é de outra coisa
            break
        dentro, antes = m[1], m.end()
        lados = re.split(r"[—–]|\s-\s", dentro, maxsplit=1)
        anos = [{int(a) for a in re.findall(r"\b(?:1[5-9]|20)\d\d\b", x)} for x in lados]
        if any(anos):
            return {"lugar": re.split(r"\d", lados[0])[0].strip(" ,;").split(";")[-1].strip(), "nasc": anos[0], "morte": anos[1] if len(anos) > 1 else set()}
    return {}


UF_DE_ORIGEM = {"RJ": {"DF"}, "TO": {"GO"}, "MS": {"MT"}, "AP": {"PA"}, "RR": {"AM"}, "RO": {"AM", "MT"}, "AC": {"AM"}}  # a mesma cidade já foi de outra unidade


def _cidade_bate(lugar: str, mun: str, uf: str, nomes_mun: dict, nomes_uf: dict):
    """O texto diz a cidade `mun` (ou, sem ela, o estado `uf`)? True, False, ou None quando ele só cita o estado, o país ou nada. `nomes_mun`: {código: [nome, nomes antigos]}."""
    partes = [slug(x) for x in re.split(r"[,;/()]|\batual(?:mente)?\b|\bhoje\b|\bentão\b|\s-\s", lugar) if re.search(r"[A-ZÀ-Ý]", x)]
    partes = [re.sub(r"^(?:(?:cidade|vila|municipio|distrito|provincia|capitania|estado|freguesia|em|de|da|do)-)+|-(?:em|ca)$", "", x) for x in partes]
    partes = [re.sub(rf"(?<=.)-{uf.lower()}$", "", x) for x in partes]  # "Macau-RN"
    aqui, estados = {slug(x) for x in nomes_mun.get(mun, ())}, {slug(n): u for u, n in nomes_uf.items()} | {u.lower(): u for u in nomes_uf}
    partes = [x for x in partes if x not in ("brasil", "imperio-do-brasil", "brasil-colonial", "brasil-colonia")]
    uf_ou_antiga = {uf} | UF_DE_ORIGEM.get(uf, set())
    if not mun:  # a UFSC só sabe o estado
        citados = {estados[x] for x in partes if x in estados}
        return False if citados and not citados & uf_ou_antiga else None
    if any(x in aqui and (k == 0 or x not in estados) for k, x in enumerate(partes)):
        citados = {estados[x] for x in partes[1:] if x in estados}
        return not citados or bool(citados & uf_ou_antiga)  # mesma cidade, mas de outro estado
    return None if all(estados.get(x) == uf for x in partes) else False


def conferir_ufsc(linhas, textos, ligados, nomes_mun, nomes_uf, pessoas, conferidos, fonte="na UFSC") -> list[dict]:
    """Oculta em `linhas` o que diverge da Wikipédia ou do Literadados e devolve o relatório (CA-42.15). `textos`: {id: introdução do verbete};
    `ligados`: ids cujo verbete veio da própria UFSC. Os outros foram achados pelo nome e podem ser de um homônimo."""
    revisar = []
    for l in linhas:
        if _chave_ufsc(l["id"]) in conferidos:
            continue
        bate = lambda lugar: _cidade_bate(lugar, l["municipio"], l["uf"], nomes_mun, nomes_uf) if l["uf"] else None
        refs, v = [], _verbete(textos.get(l["id"], ""))
        if v and (l["id"] in ligados or bate(v["lugar"]) or l["ano_nascimento"] in v["nasc"]):
            refs.append(("na Wikipédia", v))
        if l["pessoa_id"]:
            p = pessoas[l["pessoa_id"]]
            refs.append(("no Literadados", {"lugar": ", ".join(x for x in (p["municipio_nascimento"], nomes_uf.get(p["uf_nascimento"])) if x),
                                            "nasc": {int(p["ano_nascimento"])} if p["ano_nascimento"] else set(), "morte": set()}))
        fora = set()
        for onde, r in refs:
            for campo, chave, rotulo in (("ano_nascimento", "nasc", "nascimento oculto"), ("ano_morte", "morte", "morte oculta")):
                if l[campo] and r[chave] and l[campo] not in r[chave]:
                    revisar.append({"id": l["id"], "nome": l["nome"], "motivo": f"{rotulo}: {l[campo]} {fonte}, {' ou '.join(map(str, sorted(r[chave])))} {onde}", "pessoa_id": l["pessoa_id"]})
                    fora.add(campo)
            if bate(r["lugar"]) is False:
                revisar.append({"id": l["id"], "nome": l["nome"], "motivo": f"fora do lugar: {nomes_mun[l['municipio']][0] + ', ' if l['municipio'] else ''}{l['uf']} {fonte}, {r['lugar']} {onde}", "pessoa_id": l["pessoa_id"]})
                fora |= {"municipio", "uf"}
        l.update(dict.fromkeys(fora, ""))
    return revisar


def _wiki(titulos: list[str], lote: int, **pedido) -> dict:
    """{título pedido: página da Wikipédia em português}, seguindo redirecionamentos; sem verbete ou desambiguação, fica de fora."""
    saida, titulos = {}, [t for t in titulos if not re.search(r"[|<>\[\]{}#]", t)]
    for k in range(0, len(titulos), lote):
        parte = titulos[k:k + lote]
        url = "https://pt.wikipedia.org/w/api.php?" + urllib.parse.urlencode({"action": "query", "ppprop": "disambiguation", "redirects": 1, "format": "json", "titles": "|".join(parte), **pedido})
        for tentativa in range(5):
            try:
                with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "conferencia-de-datas-bot/1.0"}), timeout=60) as r:
                    q = json.load(r)["query"]
                break
            except urllib.error.HTTPError as e:
                if e.code not in (429, 503) or tentativa == 4:
                    raise
                time.sleep(int(e.headers.get("Retry-After") or 10))
            except OSError:  # queda de rede no meio de uma coleta longa
                if tentativa == 4:
                    raise
                time.sleep(30)
        para = {x["from"]: x["to"] for x in q.get("normalized", []) + q.get("redirects", [])}
        paginas = {p["title"]: p for p in q.get("pages", {}).values() if "missing" not in p and "disambiguation" not in p.get("pageprops", {})}
        for t in parte:
            fim = t
            for _ in range(3):
                fim = para.get(fim, fim)
            if fim in paginas:
                saida[t] = paginas[fim]
        time.sleep(6.5)  # a Wikipédia aceita 10 pedidos por minuto de quem não informa contato (200 de quem informa)
    return saida


def introducoes(titulos: list[str]) -> dict:
    """{título pedido: introdução do verbete}. Primeiro vê quais existem (50 por vez, rápido); só um em cada cinco nomes tem verbete."""
    existe = {t: p["title"] for t, p in _wiki(titulos, 50, prop="pageprops").items()}
    textos = _wiki(sorted(set(existe.values())), 20, prop="extracts|pageprops", exintro=1, explaintext=1, exlimit="max")
    return {t: textos[v]["extract"] for t, v in existe.items() if textos.get(v, {}).get("extract")}


def _palavras(s: str) -> set:
    return {x for x in s.split("-") if x not in ("de", "da", "do", "das", "dos", "e", "d")}


@functools.lru_cache(None)
def _grafia(s: str) -> frozenset:
    """Palavras do nome sem as diferenças de grafia antiga: Lyrio e Lírio, Thereza e Teresa, Wanderley e Vanderlei."""
    for a, b in (("ph", "f"), ("th", "t"), ("ch", "x"), ("y", "i"), ("w", "v"), ("ck", "c"), ("k", "c"), ("z", "s"), ("h", ""), ("ei", "e"), ("ai", "e")):
        s = s.replace(a, b)
    return frozenset(x.rstrip("s") or x for x in _palavras(re.sub(r"(.)\1+", r"\1", s)))


def _nome_contido(a: str, b: str) -> bool:
    """Um nome dentro do outro, com pelo menos duas palavras em comum além das partículas."""
    a, b = _palavras(a), _palavras(b)
    return min(len(a), len(b)) >= 2 and (a <= b or b <= a)


def _parecidos(a: str, b: str) -> bool:
    s = difflib.SequenceMatcher(None, a, b)
    return s.real_quick_ratio() >= 0.88 and s.quick_ratio() >= 0.88 and s.ratio() >= 0.88


def _baixar_ufsc(estado: str) -> list[dict]:
    """Autores nascidos num estado; com "", os que só têm "Brasil" como lugar de nascimento."""
    pedido = urllib.request.Request(f"{UFSC}/sparql?" + urllib.parse.urlencode({"query": UFSC_CONSULTA % (UFSC_NO_ESTADO % estado if estado else UFSC_SO_BRASIL)}),
                                    headers={"Accept": "application/sparql-results+json", "User-Agent": "Mozilla/5.0 (consulta autorizada pelo NUPILL)"})
    with urllib.request.urlopen(pedido, timeout=120) as r:
        return [{k: v["value"] for k, v in b.items()} for b in json.load(r)["results"]["bindings"]]


def ufsc():
    """Autores do acervo da UFSC nascidos no Brasil (RF-42): coleta.py ufsc [--forcar]. Uma consulta por estado, 5 s entre elas, só à mão."""
    t, forcar = _territorios(), "--forcar" in sys.argv
    estados = {l["sigla"]: l["nome"] for l in t.values() if l["tipo"] == "uf"}
    por_uf = {}
    for uf, nome in [*estados.items(), ("", "")]:
        por_uf[uf] = _baixar_ufsc(nome)
        time.sleep(5)  # Crawl-delay do robots.txt
    achados, revisar = juntar_ufsc(por_uf, _codigos_ibge(t), {(l["cidade"], l["uf"]): l["municipio"] for l in _ufsc_csv("municipios")})
    excluidos = {_chave_ufsc(l["id"]) for l in _ufsc_csv("excluidos")}
    fora = excluidos | {_chave_ufsc(l["id"]) for l in _ufsc_csv("repetidos")}
    sumidos = excluidos - {_chave_ufsc(a["id"]) for a in achados}
    if sumidos and not forcar:  # quem pediu para sair pode ter voltado com outro id (CA-42.13)
        raise SystemExit(f"ids excluídos que não vieram: {', '.join(sorted(sumidos))}. Nada foi gravado. Veja se a pessoa mudou de id e atualize excluidos.csv; se saiu da fonte, repita com --forcar")
    pessoas = {p["id"]: p for p in ler("pessoa")}
    nomes_mun = {c: [l["nome"]] for c, l in t.items() if l["tipo"] == "municipio"}
    linhas, r = linhas_ufsc(achados, {c: n[0] for c, n in nomes_mun.items()}, pessoas, {slug(m["wikipedia_pt"]): m["pessoa_id"] for m in ler("pessoa_midia") if m["wikipedia_pt"]},
                            {_chave_ufsc(l["id"]): l["pessoa_id"] for l in _ufsc_csv("casamentos")}, fora, time.strftime("%Y-%m-%d"))
    revisar += r + repetidos_ufsc(linhas)
    antes = sum(_chave_ufsc(l["id"]) not in fora for l in ler("autor_ufsc"))
    if not linhas or (len(linhas) < antes and not forcar):
        raise SystemExit(f"vieram {len(linhas)} autores; antes eram {antes}. Nada foi gravado. Confira a fonte; se estiver certo, repita com --forcar")
    # Comparação com a Wikipédia (CA-42.15): o verbete que a UFSC liga, o indicado à mão ou, na falta dos dois, o que tiver o nome da pessoa.
    for l in _ufsc_csv("nomes_antigos"):
        nomes_mun[l["municipio"]].append(l["nome"])
    manuais = {_chave_ufsc(l["id"]): l["verbete"] for l in _ufsc_csv("verbetes")}
    ligados = {a["id"]: x[0] for a in achados if (x := [manuais[k]] if (k := _chave_ufsc(a["id"])) in manuais else _titulos_wiki(a))}
    titulo = {l["id"]: ligados.get(l["id"], l["nome"]) for l in linhas}
    textos = introducoes(sorted(set(titulo.values())))
    revisar += conferir_ufsc(linhas, {i: textos[x] for i, x in titulo.items() if x in textos}, ligados, nomes_mun, estados, pessoas, {_chave_ufsc(l["id"]) for l in _ufsc_csv("conferidos")})
    gravar("autor_ufsc", sorted(linhas, key=lambda l: (l["uf"], l["municipio"], l["id"])))
    with (BRUTO / "ufsc" / "revisar.csv").open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=["id", "nome", "motivo", "pessoa_id"])
        w.writeheader()
        w.writerows(sorted(revisar, key=lambda r: (r["motivo"].split(":")[0].split(" com ")[0], r["id"], r["motivo"])))
    print(f"{len(linhas)} autores; com município: {sum(bool(l['municipio']) for l in linhas)}, só com estado: {sum(not l['municipio'] and bool(l['uf']) for l in linhas)}, "
          f"sem lugar: {sum(not l['uf'] for l in linhas)}; já no Literadados: {sum(bool(l['pessoa_id']) for l in linhas)}; {len(revisar)} avisos em dados/coleta/ufsc/revisar.csv")


# ---------- autores brasileiros do Wikidata (RF-46, D62) ----------
WD_OFICIOS = "Q36180 Q482980 Q11774202 Q4263842"  # escritor, autor, ensaísta e crítico literário: largos demais para entrar sem o verbete
WD_GENEROS = {"Q49757": "poesia", "Q6625963": "romance", "Q15949613": "conto", "Q214917": "teatro", "Q4853732": "infantil", "Q18844224": "ficção científica", "Q12144794": "prosa"}
WD_FATOS = """SELECT DISTINCT ?p ?k ?v WHERE { VALUES ?p { %s }
  { ?p rdfs:label ?v FILTER(LANG(?v) = "pt") BIND("rotulo" AS ?k) } UNION { ?p rdfs:label|skos:altLabel ?v FILTER(LANG(?v) IN ("pt", "pt-br", "mul", "en")) BIND("nome" AS ?k) }
  UNION { ?p p:P569/psv:P569 [wikibase:timeValue ?t; wikibase:timePrecision ?c] FILTER(?c >= 9) BIND(YEAR(?t) AS ?v) BIND("nasc" AS ?k) }
  UNION { ?p p:P570/psv:P570 [wikibase:timeValue ?t; wikibase:timePrecision ?c] FILTER(?c >= 9) BIND(YEAR(?t) AS ?v) BIND("morte" AS ?k) }
  UNION { ?p wdt:P21 ?v BIND("sexo" AS ?k) } UNION { ?p wdt:P106 ?v BIND("oficio" AS ?k) }
  UNION { ?a schema:about ?p; schema:isPartOf <https://pt.wikipedia.org/>; schema:name ?v BIND("verbete" AS ?k) }
  UNION { ?p wdt:P800|^wdt:P50 ?v BIND("prova" AS ?k) } UNION { ?p wdt:P4619|wdt:P214|wdt:P648|wdt:P244 ?v BIND("prova" AS ?k) } }"""
WD_LUGAR = """SELECT DISTINCT ?p ?k ?v WHERE { VALUES ?p { %s } ?p wdt:P19 ?l
  { ?l wdt:P1585 ?v BIND("municipio" AS ?k) } UNION { ?l wdt:P131/wdt:P1585 ?v FILTER NOT EXISTS { ?l wdt:P1585 ?x } BIND("municipio" AS ?k) } UNION { ?l wdt:P300 ?v BIND("uf" AS ?k) } }"""
LITERARIO = re.compile(r"\b(poet[ai]|poetisa|romancista|contista|cronista|dramaturg|teatrólog|novelista|cordelista|repentista|ficcionista|trovador|haica|literatura (?:infant|juven|de cordel|fant)|"
                       r"livros? (?:infant|de (?:poe|cont|crôn))|romances?\b|contos\b|poesia|poemas|escritora? infant)", re.I)
BRASILEIRO = re.compile(r"brasileir|acrean|alagoan|amapaens|amazonens|baian|cearens|brasiliens|capixaba|goian|maranhens|mato-grossens|sul-mato|mineir|paraens|paraiban|paranaens|pernambucan|piauiens|fluminens|carioca|"
                        r"potiguar|gaúch|rondoniens|roraimens|catarinens|paulista|sergipan|tocantinens", re.I)


def _wikidata_csv(nome: str) -> list[dict]:
    p = BRUTO / "autores-wikidata" / f"{nome}.csv"
    return list(csv.DictReader(p.open(encoding="utf-8"))) if p.exists() else []


def _sparql(consulta: str) -> list[dict]:
    pedido = urllib.request.Request("https://query.wikidata.org/sparql", urllib.parse.urlencode({"query": consulta, "format": "json"}).encode(), {"User-Agent": "conferencia-de-datas-bot/1.0"})
    for tentativa in range(4):
        try:
            with urllib.request.urlopen(pedido, timeout=90) as r:
                return [{k: v["value"] for k, v in b.items()} for b in json.load(r)["results"]["bindings"]]
        except (OSError, ValueError) as e:  # HTTP 429/500, queda de rede ou resposta cortada no meio
            if tentativa == 3:
                raise
            time.sleep(min(int((getattr(e, "headers", None) or {}).get("Retry-After") or 10), 90))


def linhas_wikidata(achados, textos, pessoas, da_ufsc, wiki, decisoes, nomes_mun, hoje) -> tuple[list[dict], list[dict]]:
    """Pessoas do Wikidata → (linhas de autor_wikidata, relatório). `achados`: {código Q: {campo de WD_FATOS ou WD_LUGAR: {valores}}}; `textos`: {código: introdução};
    `wiki`: {verbete em slug: pessoa_id}; `decisoes`: {código: linha de decisoes.csv}; `nomes_mun`: {código do IBGE: nome} (CA-46.1 a 46.7)."""
    por_qid, base, por_palavra = {p["wikidata"]: p["id"] for p in pessoas if p["wikidata"]}, {}, {}
    for p in pessoas:
        base.setdefault(slug(p["nome"]), []).append((p["id"], p["ano_nascimento"], (_norm_lugar(p["municipio_nascimento"]), p["uf_nascimento"]), ""))
    for a in da_ufsc:
        for s in {slug(a["nome"]), _chave_ufsc(a["id"])}:
            base.setdefault(s, []).append((a["id"], a["ano_nascimento"], (_norm_lugar(nomes_mun.get(a["municipio"])), a["uf"]), a["ano_morte"]))
    for s in base:
        for x in _grafia(s):
            por_palavra.setdefault(x, set()).add(s)
    linhas, revisar, em_ordem = [], [], lambda s: [x for x in s.split("-") if x in _palavras(s)]
    for i, a in sorted(achados.items(), key=lambda x: int(x[0][1:])):
        if decisoes.get(i, {}).get("decisao", "entra") not in ("entra", "nao_entra", "ja_esta"):
            raise ValueError(f"decisoes.csv: {i} tem a decisão {decisoes[i]['decisao']!r}")
        um = lambda k: next(iter(a[k])) if len(a.get(k, ())) == 1 else ""
        verbete, d, texto = min(a.get("verbete", ()), default=""), decisoes.get(i, {}), " ".join(textos.get(i, "").split())
        nome = re.sub(r"\s*\([^)]*\)$", "", verbete) or min(a.get("rotulo") or a.get("nome") or {i})
        mun, nasc, morte = um("municipio"), um("nasc"), um("morte")
        chaves = {slug(x) for x in {nome, *a.get("rotulo", ()), *a.get("nome", ())}}
        aqui, dista = (_norm_lugar(nomes_mun.get(mun)), a["sigla"]), lambda ano: min((abs(int(ano) - int(n)) for n in a.get("nasc", ())), default=None) if ano else None
        iguais = [r for s in sorted(chaves) for r in base.get(s, ())]
        mesma = por_qid.get(i) or wiki.get(slug(verbete)) or next((r[0] for s in sorted(chaves) for r in base.get(s, ()) if dista(r[1]) == 0 or len(_palavras(s)) > 1 and (dista(r[1]) == 1 or dista(r[1]) is None and mun and r[2] == aqui)), "")
        def suspeito(c, s, r):  # `r`: linha de `base` com o nome `s`; na dúvida, uma pessoa lê
            contido, cidade = min(len(_grafia(c)), len(_grafia(s))) > 1 and (_grafia(c) <= _grafia(s) or _grafia(s) <= _grafia(c)), bool(mun) and r[2] == aqui
            return (em_ordem(c) == em_ordem(s) or dista(r[1]) in (0, 1) and (cidade or contido or _parecidos(c, s)) or contido and (dista(r[1]) is None and cidade or bool(morte) and r[3] == morte))
        perto = [] if mesma else sorted({r[0] for r in iguais} | {r[0] for c in chaves for s in {s for x in _grafia(c) for s in por_palavra.get(x, ())} for r in base[s] if suspeito(c, s, r)})
        generos = [x for x in d.get("generos", "").split("|") if x] or [g for q, g in WD_GENEROS.items() if q in a.get("oficio", ())]
        no_wikidata, no_verbete, escritor = bool(set(WD_GENEROS) & a.get("oficio", set())), LITERARIO.search(texto), re.search(r"\bescritora?\b", texto, re.I)
        avisar = lambda situacao, motivo: revisar.append({"id": i, "nome": nome, "uf": a["sigla"], "situacao": situacao, "motivo": motivo})
        if any(int(n) >= int(hoje[:4]) - 18 for n in a.get("nasc", ())):  # vale até contra uma decisão humana; nem o nome vai para o relatório, que é público (CA-46.3)
            continue
        if d.get("decisao") == "nao_entra":
            avisar("fora", f"decisão: {d['motivo']}")
        elif d.get("decisao") == "ja_esta" or mesma and not d:
            avisar("ja_esta", d.get("motivo") or mesma)
        elif not d and not (no_wikidata or no_verbete or escritor):
            avisar("fora", "sem gênero literário no Wikidata nem na introdução do verbete" if verbete else "sem gênero literário no Wikidata e sem verbete")
        elif not d and not (verbete or a.get("prova")):
            avisar("fora", "sem verbete, obra ou catálogo que a confirme")
        elif not d and perto:
            avisar("espera", f"nome igual ou parecido com {', '.join(perto)}")
        elif not d and not (no_wikidata and no_verbete and BRASILEIRO.search(texto)):
            avisar("espera", "sem verbete" if not verbete else "o verbete não diz que é uma pessoa brasileira" if no_wikidata and no_verbete else
                   "o verbete não cita gênero literário" if no_wikidata else "o verbete só diz que escreve" if not no_verbete else f"gênero literário só no verbete: {no_verbete[0].lower()}")
        else:
            for campo, rotulo in (("nasc", "nascimento"), ("morte", "morte"), ("municipio", "município")):
                if len(a.get(campo, ())) > 1:
                    avisar("oculto", f"{rotulo} com mais de um valor no Wikidata: {', '.join(sorted(a[campo]))}")
            linhas.append({"id": i, "nome": nome, "genero": GENERO.get(um("sexo").rsplit("/", 1)[-1], ""), "ano_nascimento": int(nasc) if nasc else "", "ano_morte": int(morte) if morte else "",
                           "municipio": mun, "uf": a["sigla"], "generos_literarios": "|".join(generos), "entrada": "conferida" if d else "direta", "consultado_em": hoje, "pessoa_id": "",
                           "url": f"https://pt.wikipedia.org/wiki/{urllib.parse.quote(verbete.replace(' ', '_'))}" if verbete else f"https://www.wikidata.org/wiki/{i}"})
    return linhas, revisar


# ---------- BAU (Banco de Acervos Unificado), API pública: https://kafka.com.br/docs/bau/api/ ----------
BAU = "https://meta.kafka.com.br"
BAU_GENEROS = ["novel", "short_stories", "poetry", "essay", "comics", "childrens"]
BAU_ANOS = [(1, 2019), *((a, a) for a in range(2020, 2027)), (2027, 9999)]


def _bau_get(caminho: str) -> dict:
    """GET na API, no ritmo de 500 pedidos por hora do acesso sem token. 503 = busca ainda em cálculo: espera o Retry-After e repete."""
    for _ in range(12):
        time.sleep(max(0, _bau_get.livre - time.monotonic()))
        _bau_get.livre = time.monotonic() + 7.3
        try:
            with urllib.request.urlopen(urllib.request.Request(BAU + caminho, headers={"User-Agent": "dados-literarios/1.0"}), timeout=90) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 422 and b"SearchWindowExceeded" in e.read():
                return {"results": [], "next": None}
            if e.code not in (429, 500, 502, 503, 504):
                raise
            time.sleep(int(e.headers.get("Retry-After") or 15))
        except (TimeoutError, urllib.error.URLError):
            time.sleep(30)
    raise SystemExit(f"BAU sem resposta: {caminho}")


_bau_get.livre = 0.0


def bau_enxuta(o: dict) -> dict:
    """Só os fatos bibliográficos de uma obra: sem sinopse, capa, foto nem preço."""
    return {"id": o["id"], "slug": o["slug"], "titulo": o["original_title"], "idioma": o["original_language"], "genero": o["genre"], "ano": o["first_published_year"],
            "base": o["brazilian_basis"], "fonte": o["source"]["class"], "creditos": [[c["person"], c["name"], c["role"]] for c in o["credits"]],
            "editoras": [[c["id"], c["name"]] for c in o["publishers"]], "selos": [[c["id"], c["name"]] for c in o["imprints"]]}


def bau_fatia(get, filtros: dict, obras: dict, sort="title", inicio=0) -> bool:
    """Lê uma busca até o fim ou até a janela de 10.000 e guarda em `obras`. Devolve se a janela cortou a lista."""
    url, lidas = "/v1/works?" + urllib.parse.urlencode({"scope": "brazilian", "size": 200, **filtros, "sort": sort, "cursor": inicio}), inicio
    ano = filtros.get("year_from") if filtros.get("year_from") == filtros.get("year_to") else None  # a fatia de um ano só diz o ano da edição
    while url:
        d = get(url)
        repetidas = 0
        for o in d["results"]:
            repetidas += o["id"] in obras
            guardada = obras.setdefault(o["id"], bau_enxuta(o))
            guardada["ano"] = guardada["ano"] or ano
        lidas += len(d["results"])
        if sort == "title_desc" and repetidas == len(d["results"]):
            return False  # encontrou a leitura feita na outra ordem
        url = d["next"]
    return lidas >= 10000


def bau_genero(get, genero: str, propria: str) -> dict:
    """Todas as obras de um gênero, com (`yes`) ou sem (`no`) autopublicação. A busca para em 10.000, então a leitura vai por ano de edição e,
    para quem não tem ano, por editora: na ordem do ano, os sem ano ficam no fim."""
    f, obras = {"genre": genero, "self_published": propria}, {}
    conta = lambda **k: get("/v1/works?" + urllib.parse.urlencode({"scope": "brazilian", "size": 1, **f, **k}))["count"]
    total = get("/v1/stats?" + urllib.parse.urlencode({"metric": "works", "by": "genre", "scope": "brazilian", **f}))["total"]["value"]
    if bau_fatia(get, f, obras):  # as duas pontas do alfabeto; também revelam editoras que só têm obra sem ano
        bau_fatia(get, f, obras, "title_desc")
    if total <= 20000:
        return obras
    for de, ate in BAU_ANOS:
        g = {**f, "year_from": de, "year_to": ate}
        if bau_fatia(get, g, obras):
            bau_fatia(get, g, obras, "title_desc")
    # ponytail: fica de fora obra sem ano do meio do alfabeto quando é autopublicada ou de editora que não apareceu até aqui; o total impresso mostra quantas
    casas = sorted({c[0] for o in obras.values() for c in o["editoras"]}) if propria == "no" else []
    lotes = [casas[i:i + 50] for i in range(0, len(casas), 50)]
    while lotes:
        lote = lotes.pop()
        k = {"publisher": ",".join(lote)}
        n = conta(**k)
        if n["kind"] != "exact" and len(lote) > 1:
            lotes += [lote[:len(lote) // 2], lote[len(lote) // 2:]]
            continue
        com_ano = conta(**k, year_from=1)["n"]
        if com_ano < n["n"]:
            bau_fatia(get, {**f, **k}, obras, "year", com_ano)
    print(f"  {genero} {propria}: {len(obras)} de {total}", flush=True)
    return obras


def bau_lista(get, rota: str) -> list[dict]:
    """Uma lista inteira (editoras, selos, prêmios, eventos), sem imagem, descrição, CNPJ nem rede social."""
    linhas, url = [], f"/v1/{rota}{'&' if '?' in rota else '?'}size=200"
    fora = {"image", "images", "description", "identifiers", "social"}
    limpa = lambda x: {k: limpa(v) for k, v in x.items() if k not in fora} if isinstance(x, dict) else [limpa(v) for v in x] if isinstance(x, list) else x
    while url:
        d = get(url)
        linhas += limpa(d["results"])
        url = d["next"]
    return linhas


def bau():
    pasta = BRUTO / "bau" / "bruto"
    pasta.mkdir(parents=True, exist_ok=True)

    def guardar(nome: str, ler_tudo):
        arq = pasta / f"{nome}.jsonl.gz"
        if arq.exists():
            return  # para refazer, apague o arquivo
        linhas = ler_tudo()
        tmp = arq.with_suffix(".tmp")
        with gzip.open(tmp, "wt", encoding="utf-8") as f:
            f.writelines(json.dumps(o, ensure_ascii=False) + "\n" for o in linhas)
        tmp.rename(arq)
        print(time.strftime("%H:%M"), nome, len(linhas), flush=True)

    for genero, propria in itertools.product(BAU_GENEROS, ("no", "yes")):
        guardar(f"{genero}-{propria}", lambda: list(bau_genero(_bau_get, genero, propria).values()))
    for nome, rota in (("premios", "prizes"), ("eventos", "events"), ("selos", "imprints"), ("editoras", "organizations?profile=pk_publisher&country=BR")):
        guardar(nome, lambda: bau_lista(_bau_get, rota))


def _bau_mesmo_titulo(a: str, b: str) -> bool:
    """Iguais, ou uma fonte traz o subtítulo e a outra, não. Dois subtítulos diferentes são dois livros."""
    curto = lambda t: slug(re.split(r": | - ", t)[0])
    return slug(a) in (slug(b), curto(b)) or slug(b) == curto(a)


def bau_casar(pessoas, obras, autoria, indicacoes, com_ano, works) -> dict:
    """O que o BAU acrescenta a quem já está na base (CA-48.5): {"obras": {id: [ano, editora, ficha]}, "pessoas": {id: [[título, ano, editora, ficha]]}}.
    Só entra a pessoa que tem o mesmo nome e pelo menos um livro em comum. Ano e editora só saem de edição que já existia
    até um ano depois da primeira indicação: mais nova que isso, é reedição. Com várias editoras, não dá para saber qual é a dela."""
    por_nome, titulo, dela, limite = collections.defaultdict(dict), {o["id"]: o for o in obras}, collections.defaultdict(set), {}
    for w in works:
        for _, nome, papel in w["creditos"]:
            if papel in ("A01", "A02"):
                por_nome[slug(nome)][w["id"]] = w
    for a in autoria:
        if a["papel"] == "autor":
            dela[a["pessoa_id"]].add(a["obra_id"])
    for i in indicacoes:
        limite[i["obra_id"]] = min(limite.get(i["obra_id"], 9999), int(i["ano"]) + 1)
    casas = lambda w: " / ".join(dict.fromkeys(n for _, n in w["editoras"]))
    nossas, livros = {}, {}
    for p in pessoas:
        achados, comuns = list(por_nome.get(slug(p["nome"]), {}).values()), set()
        for o in dela[p["id"]]:
            iguais = [w for w in achados if _bau_mesmo_titulo(titulo[o]["titulo"], w["titulo"])]
            comuns |= {w["id"] for w in iguais}
            da_epoca = sorted((w for w in iguais if w["ano"] and w["ano"] <= limite.get(o, 0)), key=lambda w: (w["ano"], w["id"]))
            if da_epoca:
                w, falta_ano, falta_ed = da_epoca[0], not titulo[o]["ano_publicacao"] and o not in com_ano, not titulo[o]["editora_id"]
                if falta_ano or falta_ed and len(w["editoras"]) == 1:
                    nossas[o] = [w["ano"] if falta_ano else None, casas(w) if falta_ed and len(w["editoras"]) == 1 else "", w["slug"]]
        if comuns:
            outros = {}  # um por título, com o ano mais antigo; só autopublicado fica fora: é onde os homônimos se misturam
            for w in sorted((w for w in achados if w["id"] not in comuns and casas(w) != "Autopublicação"), key=lambda w: (w["ano"] or 9999, w["id"])):
                outros.setdefault(slug(w["titulo"]), [w["titulo"], w["ano"], casas(w), w["slug"]])
            if outros:
                livros[p["id"]] = sorted(outros.values(), key=lambda l: (-(l[1] or 0), slug(l[0])))
    return {"obras": dict(sorted(nossas.items())), "pessoas": livros}


def _bau_works() -> tuple[dict, str]:
    """Obras da cópia de trabalho, uma vez cada, e a data da consulta."""
    arqs, works = sorted((BRUTO / "bau" / "bruto").glob("*-*.jsonl.gz")), {}
    for arq in arqs:
        with gzip.open(arq, "rt", encoding="utf-8") as f:
            for l in f:
                w = json.loads(l)
                works.setdefault(w["id"], w)
    if not works:
        raise SystemExit("sem a cópia de trabalho: rode antes coleta.py bau")
    return works, datetime.date.fromtimestamp(max(a.stat().st_mtime for a in arqs)).isoformat()


def bau_perfis():
    works, consulta = _bau_works()
    r = bau_casar(ler("pessoa"), ler("obra"), ler("autoria"), ler("indicacao"), {a["obra_id"] for a in ler("obra_ano")}, works.values())
    pasta, partes = RAIZ / "web" / "bau", {"obras": r["obras"]} | {p["id"][0]: {} for p in ler("pessoa")}
    for pid, livros in r["pessoas"].items():
        partes[pid[0]][pid] = livros  # um arquivo por letra: o perfil não baixa os livros de todo mundo
    pasta.mkdir(exist_ok=True)
    for velho in pasta.glob("*.json"):
        velho.unlink()
    for nome, itens in partes.items():
        (pasta / f"{nome}.json").write_text(json.dumps({"consultado_em": consulta, "itens": itens}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{sum(bool(o[0]) for o in r['obras'].values())} obras com ano, {sum(bool(o[1]) for o in r['obras'].values())} com editora; "
          f"{len(r['pessoas'])} pessoas com {sum(map(len, r['pessoas'].values()))} outros livros")


BAU_NAO_PESSOA = re.compile(r"\b(editora|editorial|instituto|associa\w*|universidade|secretaria|funda[cç]\w*|prefeitura|escola|col[eé]gio|coletivo|academia|ltda|congresso|minist[eé]rio"
                            r"|v[aá]ri[oa]s|divers[oa]s|autor[ae]s|equipe|grupo|igreja|studios?|est[uú]dio|livros?|books|company|conference|press|kids|world|ideas|projeto|cultural|ediciones"
                            r"|sesc|sesi|senac|alunos|turma|et al|editores|kindersley)\b|\d|^\w+ e \w+$| e .* e |[;/&]", re.I)
# Ofícios do Wikidata que fazem de um homônimo estrangeiro o provável autor do livro: escrita, quadrinhos, ilustração e pensamento.
BAU_OFICIOS = set("Q36180 Q49757 Q6625963 Q4853732 Q214917 Q11774202 Q482980 Q28389 Q15949613 Q1114448 Q191633 Q11892507 Q715301 Q644687 Q4964182 Q1930187 Q333634 Q18844224 Q1607826 Q36834 Q201788 Q1234713".split())


def bau_novos(works, nossos, de_fora, nossos_livros) -> tuple[dict, list]:
    """Autores do BAU que não estão no site (CA-48.8): {chave: [nome, [[título, ano, editora, ficha]]]} e quem precisa de conferência, com o motivo.
    Entra quem tem dois títulos por editora, em livro de até três autores, e a maioria das obras marcada como brasileira.
    `nossos_livros`: {título em slug: {autores em slug}}, para achar quem já está no site com outra forma do nome."""
    meus, grafias = {slug(n) for n in nossos}, {_grafia(slug(n)) for n in nossos}
    casas = {slug(n) for w in works for _, n in w["editoras"] + w["selos"]}
    gente = collections.defaultdict(lambda: ["", {}, set()])
    for w in works:
        autores = [(i, n) for i, n, papel in w["creditos"] if papel in ("A01", "A02")]
        por_editora = any(n != "Autopublicação" for _, n in w["editoras"])
        for _, nome in autores:
            g = gente[slug(nome)]
            g[0] = g[0] or nome
            if por_editora:
                g[1][w["id"]] = w
                if len(autores) <= 3:
                    g[2].add(slug(w["titulo"]))
    dentro, conferir = {}, []
    for chave, (nome, obras, titulos) in sorted(gente.items()):
        if len(titulos) < 2 or chave in meus:
            continue
        br = sum("bb_author" in w["base"] for w in obras.values()) / len(obras)
        motivo = ("não parece uma pessoa" if chave in casas or len(nome.split()) < 2 or BAU_NAO_PESSOA.search(nome)
                  else "grafia parecida com a de alguém do site" if _grafia(chave) in grafias
                  else "mesmo livro e nome parecido com o de alguém do site" if any(_nome_contido(chave, n) for t in titulos for n in nossos_livros.get(t, ()))
                  else "estrangeiro com o mesmo nome no Wikidata" if chave in de_fora
                  else "sem nacionalidade na maioria das obras" if br < .5 else "")
        if motivo:
            conferir.append({"nome": nome, "livros": len(titulos), "motivo": motivo})
            continue
        livros = {}
        for w in sorted(obras.values(), key=lambda w: (w["ano"] or 9999, w["id"])):
            livros.setdefault(slug(w["titulo"]), [w["titulo"], w["ano"], " / ".join(dict.fromkeys(n for _, n in w["editoras"])), w["slug"]])
        dentro[chave] = [nome, sorted(livros.values(), key=lambda l: (-(l[1] or 0), slug(l[0])))]
    # A mesma pessoa com duas formas do nome e um livro em comum: fica a que tem mais livros
    por_titulo = collections.defaultdict(list)
    for chave in sorted(dentro, key=lambda k: (-len(dentro[k][1]), k)):
        nome, livros = dentro[chave]
        igual = next((o for l in livros for o in por_titulo[slug(l[0])] if _nome_contido(chave, o)), None)
        if igual:
            conferir.append({"nome": nome, "livros": len(livros), "motivo": f"mesmo livro e nome parecido com {dentro[igual][0]}"})
            continue
        for l in livros:
            por_titulo[slug(l[0])].append(chave)
    fora = {c["nome"] for c in conferir}
    return {k: v for k, v in dentro.items() if v[0] not in fora}, conferir


def _bau_de_fora(nomes: list) -> set:
    """Nomes que, no Wikidata, são de quem escreve e não é do Brasil, sem homônimo brasileiro que escreva. A resposta fica na cópia de trabalho."""
    arq = BRUTO / "bau" / "bruto" / "wikidata.json"
    vistos = json.loads(arq.read_text(encoding="utf-8")) if arq.exists() else {}
    faltam = [n for n in nomes if n not in vistos]
    for i in range(0, len(faltam), 150):
        lote = faltam[i:i + 150]
        valores = " ".join(f"{json.dumps(n, ensure_ascii=False)}@{l}" for n in lote for l in ("pt", "en", "pt-br"))
        achados = _sparql(f"""SELECT ?n ?p (GROUP_CONCAT(DISTINCT STR(?k)) AS ?ks) (GROUP_CONCAT(DISTINCT STR(?o)) AS ?os) WHERE {{
            VALUES ?n {{ {valores} }} ?p rdfs:label|skos:altLabel ?n; wdt:P31 wd:Q5; wdt:P106 ?o; wdt:P27 ?k }} GROUP BY ?n ?p""")
        for n in lote:
            quem = [r for r in achados if r["n"] == n and BAU_OFICIOS & {o.rsplit("/", 1)[1] for o in r["os"].split()}]
            vistos[n] = bool(quem) and not any(k.endswith("/Q155") for r in quem for k in r["ks"].split())
        arq.write_text(json.dumps(vistos, ensure_ascii=False), encoding="utf-8")
        time.sleep(1)
    return {slug(n) for n in nomes if vistos[n]}


def bau_autores():
    works, consulta = _bau_works()
    nossos = [p["nome"] for t in ("pessoa", "autor_ufsc", "autor_wikidata") for p in ler(t)]
    nome_de, livros = {p["id"]: slug(p["nome"]) for p in ler("pessoa")}, collections.defaultdict(set)
    titulo_de = {o["id"]: slug(o["titulo"]) for o in ler("obra")}
    for a in ler("autoria"):
        livros[titulo_de[a["obra_id"]]].add(nome_de[a["pessoa_id"]])
    candidatos, _ = bau_novos(works.values(), nossos, set(), livros)
    dentro, conferir = bau_novos(works.values(), nossos, _bau_de_fora([n for n, _ in candidatos.values()]), livros)
    pasta, partes = RAIZ / "web" / "bau-autores", collections.defaultdict(dict)
    for chave, (nome, livros) in dentro.items():
        partes[chave[:2]][chave] = [nome, livros]
    pasta.mkdir(exist_ok=True)
    for velho in pasta.glob("*.json"):
        velho.unlink()
    partes["lista"] = [[n, len(l), k] for k, (n, l) in dentro.items()]
    for nome, itens in partes.items():
        (pasta / f"{nome}.json").write_text(json.dumps({"consultado_em": consulta, "itens": itens}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    with open(BRUTO / "bau" / "bruto" / "conferir.csv", "w", encoding="utf-8", newline="") as f:
        saida = csv.DictWriter(f, ["nome", "livros", "motivo"])
        saida.writeheader()
        saida.writerows(conferir)
    print(f"{len(dentro)} autores com {sum(len(l) for _, l in dentro.values())} livros; para conferir: {dict(collections.Counter(re.sub('(?<=com ).*', '…', c['motivo']) for c in conferir))}")


def autores_wikidata():
    """Autores literários brasileiros do Wikidata que não estão no site (RF-46): coleta.py autores_wikidata [UF] [--forcar]. Só à mão."""
    so_uf, forcar = next((x for x in sys.argv[2:] if re.fullmatch("[A-Z]{2}", x)), ""), "--forcar" in sys.argv
    t = _territorios()
    nomes_uf, nomes_mun = {l["sigla"]: l["nome"] for l in t.values() if l["tipo"] == "uf"}, {c: [l["nome"]] for c, l in t.items() if l["tipo"] == "municipio"}
    excluidos, so_id = {l["id"] for l in _wikidata_csv("excluidos")}, lambda x: x.rsplit("/", 1)[1]
    ids = sorted({so_id(r["p"]) for r in _sparql(f"SELECT DISTINCT ?p WHERE {{ VALUES ?o {{ {' '.join('wd:' + q for q in [*WD_OFICIOS.split(), *WD_GENEROS])} }} ?p wdt:P27 wd:Q155; wdt:P106 ?o }}")})
    if excluidos - set(ids) and not forcar:  # dois itens podem ter sido fundidos no Wikidata, e quem pediu para sair voltaria com outro código (CA-46.13)
        raise SystemExit(f"códigos excluídos que não vieram: {', '.join(sorted(excluidos - set(ids)))}. Nada foi gravado. Atualize excluidos.csv se o código mudou; senão, repita com --forcar")
    achados = {i: {} for i in ids if i not in excluidos}
    lotes = [" ".join("wd:" + i for i in parte) for parte in itertools.batched(achados, 450)]
    with concurrent.futures.ThreadPoolExecutor(3) as ex:  # o serviço aceita 5 pedidos ao mesmo tempo
        for r in itertools.chain.from_iterable(ex.map(_sparql, [q % l for q in (WD_FATOS, WD_LUGAR) for l in lotes])):
            achados[so_id(r["p"])].setdefault(r["k"], set()).add(so_id(r["v"]) if r["k"] in ("oficio", "sexo") else r["v"])
    for a in achados.values():
        a["municipio"] = {m for m in a.get("municipio", ()) if m in nomes_mun}
        siglas = {t[t[m]["pai"]]["sigla"] for m in a["municipio"]} or {u.removeprefix("BR-") for u in a.get("uf", ())} & set(nomes_uf)
        a["sigla"] = min(siglas) if len(siglas) == 1 else ""
    achados = {i: a for i, a in achados.items() if not so_uf or a["sigla"] == so_uf}
    pessoas, midia = ler("pessoa"), {slug(m["wikipedia_pt"]): m["pessoa_id"] for m in ler("pessoa_midia") if m["wikipedia_pt"]}
    decisoes = {l["id"]: l for l in _wikidata_csv("decisoes")}
    juntar = lambda textos: linhas_wikidata(achados, textos, pessoas, ler("autor_ufsc"), midia, decisoes, {c: n[0] for c, n in nomes_mun.items()}, time.strftime("%Y-%m-%d"))
    ja = {r["id"] for r in juntar({})[1] if r["situacao"] == "ja_esta"}  # de quem já está aqui não é preciso ler o verbete
    titulo = {i: min(a["verbete"]) for i, a in achados.items() if a.get("verbete") and i not in ja}
    intro = introducoes(sorted(set(titulo.values())))
    textos = {i: intro[x] for i, x in titulo.items() if x in intro}
    linhas, revisar = juntar(textos)
    antigas = ler("autor_wikidata")
    resto = [l for l in antigas if so_uf and l["uf"] != so_uf and l["id"] not in {*achados, *excluidos}]  # outros estados; quem ficou sem lugar por divergência é refeito aqui
    antes = [l for l in antigas if l["id"] not in excluidos and l not in resto]
    if not linhas or (len(linhas) < len(antes) and not forcar):
        raise SystemExit(f"vieram {len(linhas)} autores; antes eram {len(antes)}. Nada foi gravado. Confira a fonte; se estiver certo, repita com --forcar")
    for l in _ufsc_csv("nomes_antigos"):
        nomes_mun[l["municipio"]].append(l["nome"])
    revisar += [{**r, "uf": achados[r["id"]]["sigla"], "situacao": "oculto"} for r in conferir_ufsc(linhas, textos, set(textos), nomes_mun, nomes_uf, {}, set(), "no Wikidata")]
    gravar("autor_wikidata", sorted([*resto, *linhas], key=lambda l: (l["uf"], l["municipio"], int(l["id"][1:]))))
    with (BRUTO / "autores-wikidata" / "revisar.csv").open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=["id", "nome", "uf", "situacao", "motivo"], extrasaction="ignore")
        w.writeheader()
        w.writerows(sorted(revisar, key=lambda r: (r["situacao"], r["uf"], int(r["id"][1:]), r["motivo"])))
    conta = lambda chave, xs: ", ".join(f"{k}: {n}" for k, n in sorted(collections.Counter(x[chave] for x in xs).items()))
    print(f"{len(linhas)} autores ({conta('entrada', linhas)}) de {len(achados)} pessoas{f' de {so_uf}' if so_uf else ''}; {conta('situacao', revisar)} em dados/coleta/autores-wikidata/revisar.csv")


if __name__ == "__main__":
    {"bau": bau, "bau_perfis": bau_perfis, "bau_autores": bau_autores, "ufsc": ufsc, "autores_wikidata": autores_wikidata, "leitura": leitura, "mapeamento": mapeamento, "livrarias": livrarias, "eventos": eventos, "normalizar": normalizar, "wikidata": wikidata, "aplicar_wikidata": aplicar_wikidata,
     "aplicar_pessoas": aplicar_pessoas, "verificar": verificar, "midia": midia, "malha": malha, "miniaturas": miniaturas, "capas": capas, "imagens": imagens, "contexto": contexto,
     "territorio": territorio, "malha_municipios": malha_municipios, "malha_cidade": malha_cidade, "editoras_novas": editoras_novas, "editoras_wikidata": editoras_wikidata, "anos": anos}[sys.argv[1]]()
