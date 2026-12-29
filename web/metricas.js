// Agregações do painel: funções puras, sem d3, testadas em tests/metricas.test.mjs (spec CA-03.1, 05.1, 06.2, 09.2).
// Unidade padrão = participação (uma pessoa em uma indicação). Panorama conta pessoas distintas.

export const ORDEM = {
  genero: ["mulher", "homem", "nao_binario", "nao_identificado"],
  raca: ["negra", "indigena", "amarela", "branca", "sem_declaracao"],
  regiao: ["Norte", "Nordeste", "Centro-Oeste", "Sudeste", "Sul", "Exterior", "sem dado"],
};

export const ROTULO = {
  mulher: "Mulheres", homem: "Homens", nao_binario: "Não binárias", nao_identificado: "Gênero não identificado",
  negra: "Negras (pretas, pardas ou negras)", indigena: "Indígenas", amarela: "Amarelas", branca: "Brancas (declaradas)",
  sem_declaracao: "Sem declaração racial", "sem dado": "Sem dado de nascimento",
  Norte: "Norte", Nordeste: "Nordeste", "Centro-Oeste": "Centro-Oeste", Sudeste: "Sudeste", Sul: "Sul", Exterior: "Exterior",
};

export const ETAPAS = [
  { id: "lista", rotulo: "Lista", teste: () => true },
  { id: "finalista", rotulo: "Finalistas", teste: (l) => l.lista_curta === 1, nota: "só edições com 2ª lista (2019+)" },
  { id: "premiada", rotulo: "Premiadas", teste: (l) => !!l.premiada },
  { id: "vencedora", rotulo: "Vencedoras", teste: (l) => !!l.vencedora },
];

// Marcos de cada prêmio (CA-04.3, CA-26.10): só aparecem os dos prêmios do recorte (marcosDe).
export const MARCOS = [
  { premio: "jabuti", ano: 1993, texto: "Pódio de 1º a 3º" },
  { premio: "jabuti", ano: 2000, texto: "Listas públicas" },
  { premio: "jabuti", ano: 2018, texto: "Reforma: só o 1º lugar" },
  { premio: "jabuti", ano: 2020, texto: "Romance Literário" },
  { premio: "jabuti", ano: 2021, texto: "CBL coleta raça" },
  // Oceanos (fontes em dados/coleta/oceanos/LEIA.md); a 1ª edição (2003) vem de premios.ano_inicio.
  { premio: "oceanos", ano: 2007, texto: "Língua portuguesa" },
  { premio: "oceanos", ano: 2012, texto: "Três categorias" },
  { premio: "oceanos", ano: 2015, texto: "Vira Oceanos" },
  { premio: "oceanos", ano: 2017, texto: "Livros de qualquer país" },
  { premio: "oceanos", ano: 2023, texto: "Prosa e Poesia" },
  // São Paulo de Literatura (fontes em dados/coleta/sao-paulo/LEIA.md)
  { premio: "sao-paulo", ano: 2013, texto: "Estreia por idade" },
  { premio: "sao-paulo", ano: 2019, texto: "Estreia unificada" },
  // Biblioteca Nacional (dados/coleta/biblioteca-nacional/LEIA.md)
  { premio: "biblioteca-nacional", ano: 2004, texto: "Prêmio único" },
  { premio: "biblioteca-nacional", ano: 2007, texto: "Glória Pondé (infantojuvenil)" },
  { premio: "biblioteca-nacional", ano: 2009, texto: "Pódio de 1º a 3º" },
  { premio: "biblioteca-nacional", ano: 2012, texto: "Sylvia Orthof; só o vencedor" },
  { premio: "biblioteca-nacional", ano: 2017, texto: "3 finalistas" },
  { premio: "biblioteca-nacional", ano: 2018, texto: "Pódio de novo" },
  // Sesc (dados/coleta/sesc/LEIA.md): originais inéditos de estreantes
  { premio: "sesc", ano: 2006, texto: "Categoria Conto" },
  { premio: "sesc", ano: 2024, texto: "Categoria Poesia" },
  // LeYa (dados/coleta/leya/LEIA.md): romance inédito; sem vencedor em 2010, 2016 e 2019; suspenso em 2020
  { premio: "leya", ano: 2021, texto: "Volta depois da pausa" },
  // Saramago (dados/coleta/saramago/LEIA.md): livro publicado até 2019, inédito desde 2022
  { premio: "saramago", ano: 2022, texto: "Originais inéditos" },
  // ABL (dados/coleta/abl/LEIA.md): prêmios por gênero de 1999 a 2015 e de novo em 2026
  { premio: "abl", ano: 1999, texto: "Prêmios por gênero" },
  { premio: "abl", ano: 2026, texto: "Guimarães Rosa e Manuel Bandeira" },
];
// Formato do pódio de cada prêmio, para textos que juntam ou comparam prêmios (sempre ditos com o nome do prêmio, DA-5).
export const FORMATOS = {
  jabuti: "até 1992 havia um vencedor por categoria; de 1993 a 2017, pódio de 1º a 3º; desde 2018, só o 1º",
  sesc: "premia originais inéditos de autores estreantes (não livros publicados), com um vencedor por categoria: romance desde 2004, conto desde 2006 e poesia desde 2024",
  "biblioteca-nacional": "um vencedor por categoria até 2008 (em 2004, um prêmio único; em 2003, nenhum), pódio de 1º a 3º em 2009–2011, só o vencedor em 2012–2016, três finalistas em 2017 e pódio de novo desde 2018; só autores brasileiros, inscritos pelo próprio autor",
  "sao-paulo": "um vencedor por categoria, só romance: Melhor Romance do Ano e Melhor Romance de Estreia (de 2013 a 2018, a estreia dividida em até 40 e mais de 40 anos)",
  abl: "só os premiados, escolhidos por comissão de acadêmicos, sem lista pública: ficção, poesia e literatura infantojuvenil de 1999 a 2015 (com empates), e os prêmios Guimarães Rosa e Manuel Bandeira em 2026; o Prêmio Machado de Assis, pelo conjunto da obra, fica à parte",
  leya: "premia um romance inédito por ano, inscrito com pseudônimo; a lista é parcial (só os finalistas cuja autoria foi revelada depois) e não houve vencedor em 2010, 2016 e 2019",
  saramago: "só o vencedor é anunciado, um romance de autor jovem por edição (bienal); livro publicado até 2019 e original inédito desde 2022",
  oceanos: "o pódio teve 3 ou 4 premiados até 2022 (de 2012 a 2014, um vencedor por categoria e o Grande Prêmio); desde 2023, um vencedor em prosa e outro em poesia",
};
// Marcos dos prêmios escolhidos (premios = null: todos). Com a lista da base (D.premios), cada prêmio criado depois do
// início da série ganha também o marco da 1ª edição (ano_inicio), vindo dos dados; o mais antigo já começa no eixo.
export const marcosDe = (premios, base = []) => {
  const sel = premios ?? [...new Set([...MARCOS.map((m) => m.premio), ...base.map((p) => p.id)])];
  const inicio0 = Math.min(...base.map((p) => p.ano_inicio ?? Infinity));
  const inicios = base.filter((p) => p.ano_inicio > inicio0 && sel.includes(p.id)).map((p) => ({ premio: p.id, ano: p.ano_inicio, texto: "1ª edição" }));
  return [...MARCOS.filter((m) => sel.includes(m.premio)), ...inicios.filter((i) => !MARCOS.some((m) => m.premio === i.premio && m.ano === i.ano))];
};

// Nome curto do prêmio para eixos, facetas e listas: "Prêmio Jabuti" → "Jabuti", "Prémio Literário José Saramago" →
// "José Saramago", "Prêmios da Academia Brasileira de Letras" → "Academia Brasileira de Letras".
export const nomeCurto = (nome) => String(nome ?? "").replace(/^Pr[êé]mios?\s+(Literário\s+)?((da|de|do)\s+)?/u, "");
const pct = (n, d) => (d ? (100 * n) / d : null);
const contar = (arr, chave) => {
  const m = new Map();
  for (const x of arr) m.set(chave(x), (m.get(chave(x)) ?? 0) + 1);
  return m;
};
const distintos = (arr, chave) => new Set(arr.map(chave)).size;

// Junta ao dados.json as partes de outros prêmios (dados-<prêmio>.json, CA-26.14, build.dividir): cada parte traz a
// participação do prêmio e as pessoas, obras, editoras e mídias que ainda não vieram. Devolve D (alterado).
export const CHAVES_PARTES = ["participacao", "pessoas", "obras", "editoras", "midia", "jurados", "categorias", "edicoes", "cobertura", "distincoes"];
export function juntar(D, partes = []) {
  for (const p of partes) for (const k of CHAVES_PARTES) if (p[k]?.length) D[k] = [...(D[k] ?? []), ...p[k]];
  return D;
}

// Remonta as linhas de v_participacao a partir do dados.json compacto (design D13).
// Só junções: as regras (regime, negra, premiada, vencedora) já vêm do SQL. A ordem das chaves é a da view.
export function expandir(D) {
  // Repõe o que build._compactar_pessoas tirou (RNF-06): padrões ausentes, "wd" = página do Wikidata, "=" = fonte do gênero.
  for (const p of D.pessoas) {
    if (p.raca === undefined) p.raca = "sem_declaracao";
    if (p.raca_busca === undefined) p.raca_busca = "completa";
    p.negra ??= false;
    for (const k of ["genero_fonte", "nascimento_fonte", "raca_fonte"]) if (p[k] === "wd") p[k] = `https://www.wikidata.org/wiki/${p.wikidata}`;
    if (p.nascimento_fonte === "=") p.nascimento_fonte = p.genero_fonte;
  }
  const por = (arr, chave) => new Map(arr.map((x) => [chave(x), x]));
  // `premio` fica fora do JSON quando é o 1º de D.premios, só por economia (design D31; o painel abre com todos, DA-4).
  const padrao = D.premios?.[0]?.id ?? null, pr = (x) => x.premio ?? padrao;
  const premio = por(D.premios ?? [], (p) => p.id);
  const edicao = por(D.edicoes, (e) => `${pr(e)}|${e.ano}`);
  const categoria = por(D.categorias, (c) => `${pr(c)}|${c.ano}|${c.nome_original}`);
  const obra = por(D.obras, (o) => o.id);
  const editora = por(D.editoras, (e) => e.id);
  const pessoa = por(D.pessoas, (p) => p.id);
  const uf = por(D.ufs, (u) => u.uf);
  return D.participacao.map((l) => {
    const o = obra.get(l.obra_id);
    // Editora da indicação (CA-26.6): ausente = a da obra; "" = nenhuma conhecida nesta indicação (build.exportar).
    const e = l.editora_id === "" ? null : editora.get(l.editora_id ?? o.editora_id);
    const p = pessoa.get(l.pessoa_id);
    const p_ = pr(l);
    return {
      premio: p_,
      premio_nome: premio.get(p_)?.nome ?? null,
      ano: l.ano,
      regime: edicao.get(`${p_}|${l.ano}`).regime,
      categoria: categoria.get(`${p_}|${l.ano}|${l.nome_original}`).categoria,
      nome_original: l.nome_original,
      obra_id: l.obra_id,
      titulo: o.titulo,
      ano_publicacao: o.ano_publicacao ?? null,
      editora: e?.nome ?? null,
      grupo_editorial: e?.grupo ?? null,
      uf_editora: e?.uf_sede ?? null,
      pessoa_id: l.pessoa_id,
      nome: p.nome,
      papel: l.papel ?? "autor", // JSON omite "autor" e deriva premiada/vencedora da colocação (RNF-06)
      genero: p.genero,
      genero_atribuido: p.genero_evidencia === "atribuicao",
      raca: p.raca,
      raca_busca: p.raca_busca ?? null,
      negra: p.negra,
      uf_nascimento: p.uf_nascimento ?? null,
      pais_nascimento: p.uf_nascimento == null ? null : p.uf_nascimento === "EX" ? p.pais_nascimento ?? null : "BR", // DA-3
      regiao_nascimento: uf.get(p.uf_nascimento)?.regiao ?? null,
      idade_no_premio: p.ano_nascimento == null ? null : l.ano - p.ano_nascimento,
      lista_curta: l.lista_curta ?? null,
      colocacao: l.colocacao ?? null,
      premiada: l.colocacao != null,
      vencedora: l.colocacao === 1,
    };
  });
}

export function grupo(l, dim) {
  if (dim === "genero") return l.genero;
  if (dim === "raca") return l.negra ? "negra" : l.raca;
  return l.regiao_nascimento ?? "sem dado";
}

// Sem período, não corta anos: o padrão do painel é a série completa (CA-25.2, D30).
export function filtrar(linhas, { anoIni = -Infinity, anoFim = Infinity, categorias = null, papel = "autor", premios = null } = {}) {
  return linhas.filter(
    (l) =>
      l.ano >= anoIni && l.ano <= anoFim &&
      (!premios || premios.includes(l.premio)) && // CA-26.8
      (!categorias || categorias.includes(l.categoria)) &&
      (papel === "todos" ? l.papel === "autor" || l.papel === "ilustrador" : l.papel === papel) // organizadores nunca (D14)
  );
}

// Uma linha por pessoa, com o primeiro registro (atributos da pessoa são iguais em todas as linhas dela).
const porPessoa = (linhas) => [...new Map(linhas.map((l) => [l.pessoa_id, l])).values()];

export function kpis(linhas) {
  const pessoas = porPessoa(linhas);
  const n = pessoas.length;
  const mulheres = pessoas.filter((p) => p.genero === "mulher").length;
  const negras = pessoas.filter((p) => p.negra).length;
  const comRaca = pessoas.filter((p) => p.raca !== "sem_declaracao").length;
  const buscaParcial = pessoas.filter((p) => p.raca_busca !== "completa").length;
  const generoAtribuido = pessoas.filter((p) => p.genero_atribuido).length;
  return {
    indicacoes: distintos(linhas, (l) => `${l.premio}|${l.ano}|${l.nome_original}|${l.obra_id}`),
    pessoas: n,
    obras: distintos(linhas, (l) => l.obra_id),
    mulheres, pctMulheres: pct(mulheres, n), generoAtribuido,
    negras, pctNegrasPiso: pct(negras, n),
    comRaca, pctCoberturaRaca: pct(comRaca, n),
    buscaParcial, pctBuscaCompleta: pct(n - buscaParcial, n),
    ufs: new Set(pessoas.map((p) => p.uf_nascimento).filter((u) => u && u !== "EX")).size,
    // fora do Brasil (DA-3): pessoas e países distintos (país sem fonte não conta como país)
    exterior: pessoas.filter((p) => p.uf_nascimento === "EX").length,
    paises: new Set(pessoas.map((p) => p.pais_nascimento).filter((x) => x && x !== "BR")).size,
    editoras: new Set(linhas.map((l) => l.editora).filter(Boolean)).size,
    premios: distintos(linhas, (l) => l.premio), // CA-26.9: quantos prêmios entram no recorte
  };
}

// Rótulos do eixo de anos (CA-25.3): com dezenas de edições, só de 2 em 2, 5 em 5 ou 10 em 10 anos.
export const passoAnos = (n, largura = 900) => [1, 2, 5, 10].find((p) => (n / p) * 38 <= largura) ?? 10;

// Composição por edição (100%), etapa 'lista' ou 'premiada'. Edições sem linhas não aparecem (o gráfico marca lacuna).
export function composicao(linhas, dim, etapa = "lista") {
  const teste = ETAPAS.find((e) => e.id === etapa).teste;
  const sel = linhas.filter(teste);
  const out = [];
  for (const [ano, doAno] of groupBy(sel, (l) => l.ano)) {
    const total = doAno.length;
    for (const [g, n] of contar(doAno, (l) => grupo(l, dim))) out.push({ ano, grupo: g, n, total, pct: pct(n, total) });
  }
  return ordenar(out, dim);
}

export function funil(linhas, dim) {
  const out = [];
  for (const e of ETAPAS) {
    const sel = linhas.filter(e.teste);
    if (!sel.length) continue;
    const cont = contar(sel, (l) => grupo(l, dim));
    for (const g of ORDEM[dim]) {
      const n = cont.get(g) ?? 0;
      out.push({ etapa: e.id, rotulo: e.rotulo, grupo: g, n, total: sel.length, pct: pct(n, sel.length) });
    }
  }
  return out;
}

export const FALTANTES = new Set(["nao_identificado", "sem_declaracao", "sem dado"]);

// Maior queda (em pontos percentuais) entre lista e vencedoras, para o texto-resumo do funil.
// Categorias de dado faltante não são grupos: ficam fora do destaque.
export function maiorQueda(f) {
  const por = (etapa) => new Map(f.filter((x) => x.etapa === etapa).map((x) => [x.grupo, x]));
  const lista = por("lista"), venc = por("vencedora");
  let pior = null;
  for (const [g, a] of lista) {
    const b = venc.get(g);
    if (!b || a.n === 0 || FALTANTES.has(g)) continue;
    const queda = a.pct - b.pct;
    if (!pior || queda > pior.queda) pior = { grupo: g, de: a.pct, para: b.pct, queda, nLista: a.n, nVenc: b.n };
  }
  return pior;
}

// Índice de dissimilaridade de Duncan entre mulheres e homens ao longo das categorias (Livro do Ano fora; a categoria
// única "Geral" também, porque não reparte ninguém entre gêneros literários).
export function duncan(linhas) {
  const sel = linhas.filter((l) => l.categoria !== "Livro do Ano" && l.categoria !== "Geral" && (l.genero === "mulher" || l.genero === "homem"));
  const M = sel.filter((l) => l.genero === "mulher").length;
  const H = sel.length - M;
  if (!M || !H) return { D: null, mulheres: M, homens: H };
  let soma = 0;
  for (const [, doCat] of groupBy(sel, (l) => l.categoria)) {
    const m = doCat.filter((l) => l.genero === "mulher").length;
    soma += Math.abs(m / M - (doCat.length - m) / H);
  }
  return { D: soma / 2, mulheres: M, homens: H };
}

export const INDICADORES = [
  { id: "mulheres", rotulo: "% mulheres", teste: (l) => l.genero === "mulher" },
  { id: "negras", rotulo: "% negras (piso)", teste: (l) => !!l.negra },
  { id: "nordeste", rotulo: "% Nordeste", teste: (l) => l.regiao_nascimento === "Nordeste" },
  { id: "sudeste", rotulo: "% Sudeste", teste: (l) => l.regiao_nascimento === "Sudeste" },
];

export function segregacao(linhas) {
  const out = [];
  for (const [categoria, doCat] of groupBy(linhas, (l) => l.categoria)) {
    for (const ind of INDICADORES) {
      const n = doCat.filter(ind.teste).length;
      out.push({ categoria, indicador: ind.rotulo, n, total: doCat.length, pct: pct(n, doCat.length) });
    }
  }
  return out;
}

// Indicações (obras) por editora. Obra sem editora conhecida (série histórica sem fonte da época) não é uma editora:
// fica fora da lista e é contada à parte por semEditora (CA-25.4).
const indicacoesDeAutor = (linhas) => [...new Map(linhas.filter((l) => l.papel === "autor").map((l) => [`${l.premio}|${l.ano}|${l.nome_original}|${l.obra_id}`, l])).values()];
export const semEditora = (linhas) => indicacoesDeAutor(linhas).filter((l) => !l.editora).length;
export function editoras(linhas, top = 15) {
  const m = new Map();
  for (const l of indicacoesDeAutor(linhas).filter((x) => x.editora)) {
    const nome = l.editora;
    const r = m.get(nome) ?? { editora: nome, grupo: l.grupo_editorial ?? null, premiadas: 0, outras: 0 };
    l.premiada ? r.premiadas++ : r.outras++;
    m.set(nome, r);
  }
  return [...m.values()].map((r) => ({ ...r, total: r.premiadas + r.outras }))
    .sort((a, b) => b.total - a.total || a.editora.localeCompare(b.editora)).slice(0, top);
}

// Indicações (obras) de editoras de grupos editoriais vs independentes, na lista e entre premiadas.
export function gruposEditoriais(linhas) {
  const porObra = [...new Map(linhas.filter((l) => l.papel === "autor" && l.editora).map((l) => [`${l.premio}|${l.ano}|${l.nome_original}|${l.obra_id}`, l])).values()];
  const tipo = (l) => (l.grupo_editorial ? "Grupos editoriais" : "Independentes");
  const out = [];
  for (const [etapa, sel] of [["Lista", porObra], ["Premiadas", porObra.filter((l) => l.premiada)]]) {
    const cont = contar(sel, tipo);
    for (const t of ["Grupos editoriais", "Independentes"]) out.push({ etapa, tipo: t, n: cont.get(t) ?? 0, total: sel.length, pct: pct(cont.get(t) ?? 0, sel.length) });
  }
  return out;
}

export function porUF(linhas, ufs) {
  const pessoasPorUF = contar(porPessoa(linhas).filter((p) => p.uf_nascimento), (p) => p.uf_nascimento);
  const partPorUF = contar(linhas.filter((l) => l.uf_nascimento), (l) => l.uf_nascimento);
  return ufs.filter((u) => u.uf !== "EX").map((u) => ({
    uf: u.uf, nome: u.nome, regiao: u.regiao,
    pessoas: pessoasPorUF.get(u.uf) ?? 0,
    participacoes: partPorUF.get(u.uf) ?? 0,
    porMilhao: u.populacao_2022 ? ((pessoasPorUF.get(u.uf) ?? 0) * 1e6) / u.populacao_2022 : null,
  }));
}

export function sankey(linhas, ufs) {
  const regiaoDe = new Map(ufs.map((u) => [u.uf, u.regiao]));
  const cont = new Map();
  for (const l of linhas) {
    const a = `Nasc.: ${l.regiao_nascimento ?? "sem dado"}`;
    const b = `Editora: ${regiaoDe.get(l.uf_editora) ?? "sem dado"}`;
    const c = l.premiada ? "Premiada" : "Não premiada";
    for (const k of [`${a}\u0000${b}`, `${b}\u0000${c}`]) cont.set(k, (cont.get(k) ?? 0) + 1);
  }
  const links = [...cont].map(([k, value]) => { const [source, target] = k.split("\u0000"); return { source, target, value }; });
  const nodes = [...new Set(links.flatMap((l) => [l.source, l.target]))].map((id) => ({ id }));
  return { nodes, links };
}

export function idades(linhas) {
  return linhas.filter((l) => l.idade_no_premio != null).map((l) => ({
    idade: l.idade_no_premio, genero: l.genero, nome: l.nome, titulo: l.titulo, ano: l.ano, categoria: l.categoria, premiada: !!l.premiada,
  }));
}

export function mediana(valores) {
  const v = [...valores].sort((a, b) => a - b);
  if (!v.length) return null;
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

// Júri × lista × vencedoras por edição com júri coletado (CA-10.1).
export function juri(linhas, jurados, pessoas, ufs) {
  const regiaoDe = new Map(ufs.map((u) => [u.uf, u.regiao]));
  const pessoa = new Map(pessoas.map((p) => [p.id, p]));
  const perfil = (lista) => {
    const n = lista.length;
    const comUF = lista.filter((p) => p.uf_nascimento);
    return [
      { indicador: "% mulheres", n: lista.filter((p) => p.genero === "mulher").length, total: n },
      { indicador: "% negras (piso)", n: lista.filter((p) => ["preta", "parda", "negra"].includes(p.raca)).length, total: n },
      { indicador: "% fora do Sudeste", n: comUF.filter((p) => regiaoDe.get(p.uf_nascimento) !== "Sudeste").length, total: comUF.length },
    ].map((x) => ({ ...x, pct: pct(x.n, x.total) }));
  };
  const out = [];
  for (const ano of [...new Set(jurados.map((j) => j.ano))].sort()) {
    const doAno = linhas.filter((l) => l.ano === ano && l.papel === "autor");
    const grupos = [
      ["Júri", [...new Set(jurados.filter((j) => j.ano === ano).map((j) => j.pessoa_id))].map((id) => pessoa.get(id)).filter(Boolean)],
      ["Lista", porPessoa(doAno).map((l) => pessoa.get(l.pessoa_id)).filter(Boolean)],
      ["Vencedoras", porPessoa(doAno.filter((l) => l.vencedora)).map((l) => pessoa.get(l.pessoa_id)).filter(Boolean)],
    ];
    for (const [quem, lista] of grupos) for (const x of perfil(lista)) out.push({ ano, quem, ...x });
  }
  return out;
}

export function resumoPessoas(linhas, pessoas) {
  const part = groupBy(linhas, (l) => l.pessoa_id);
  return pessoas.filter((p) => part.has(p.id)).map((p) => {
    const ls = part.get(p.id);
    return { ...p, participacoes: ls.length, premios: ls.filter((l) => l.premiada).length, vitorias: ls.filter((l) => l.vencedora).length, linhas: ls };
  });
}

// Ranking de pessoas (RF-23): por prêmios (pódio), 1º lugares ou indicações. Empate na medida desempata pelas outras e pelo
// nome; a posição é de competição (1, 2, 2, 4) e só olha a medida escolhida.
export const MEDIDAS_RANKING = { premios: ["premios", "vitorias", "participacoes"], vitorias: ["vitorias", "premios", "participacoes"],
  participacoes: ["participacoes", "premios", "vitorias"] };
export function ranking(linhas, pessoas, medida = "premios", n = 20) {
  const ordem = MEDIDAS_RANKING[medida];
  const lista = resumoPessoas(linhas, pessoas).filter((p) => p[medida] > 0)
    .sort((a, b) => ordem.reduce((r, k) => r || b[k] - a[k], 0) || a.nome.localeCompare(b.nome, "pt-BR"));
  let pos = 0;
  return lista.map(({ linhas: _, ...p }, i) => ({ ...p, posicao: i && lista[i - 1][medida] === p[medida] ? pos : (pos = i + 1) }))
    .filter((p) => p.posicao <= n);
}

function groupBy(arr, chave) {
  const m = new Map();
  for (const x of arr) { const k = chave(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); }
  return m;
}

function ordenar(arr, dim) {
  const ordem = ORDEM[dim];
  return arr.sort((a, b) => a.ano - b.ano || ordem.indexOf(a.grupo) - ordem.indexOf(b.grupo));
}

// ---------- interface narrativa (spec RF-11, RF-16, RF-17; design D15) ----------

const porPessoaAgreg = (linhas) => {
  const m = new Map();
  for (const l of linhas) {
    const p = m.get(l.pessoa_id) ?? { ...l, premiada: false, vencedora: false, n: 0 };
    p.premiada ||= !!l.premiada;
    p.vencedora ||= !!l.vencedora;
    p.n++;
    m.set(l.pessoa_id, p);
  }
  return [...m.values()];
};

// Um ponto por pessoa para a história guiada, com os grupos de cada dimensão e o melhor resultado.
export function pontosHistoria(linhas) {
  return porPessoaAgreg(linhas).map((p) => ({
    id: p.pessoa_id, nome: p.nome, genero: p.genero, raca: grupo(p, "raca"), regiao: grupo(p, "regiao"),
    etapa: p.vencedora ? "vencedora" : p.premiada ? "premiada" : "lista", participacoes: p.n,
  }));
}

// Números da narrativa (CA-16.2): sempre calculados, com n e total.
export function historia(linhas) {
  const ps = pontosHistoria(linhas);
  const n = ps.length;
  const conta = (f, base = ps) => base.filter(f).length;
  const venc = ps.filter((p) => p.etapa === "vencedora");
  const prem = ps.filter((p) => p.etapa !== "lista");
  const comUF = ps.filter((p) => !FALTANTES.has(p.regiao) && p.regiao !== "Exterior");
  const ufs = contar(porPessoa(linhas).filter((l) => l.uf_nascimento && l.uf_nascimento !== "EX"), (l) => l.uf_nascimento);
  const [topUF, topN] = [...ufs].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0] ?? [null, 0];
  const g = (base) => ({
    mulheres: conta((p) => p.genero === "mulher", base), homens: conta((p) => p.genero === "homem", base),
    naoBinarias: conta((p) => p.genero === "nao_binario", base), semGenero: conta((p) => p.genero === "nao_identificado", base),
  });
  const gt = g(ps), gv = g(venc), gp = g(prem);
  const negras = conta((p) => p.raca === "negra");
  const sudeste = conta((p) => p.regiao === "Sudeste", comUF);
  return {
    pessoas: n,
    indicacoes: distintos(linhas, (l) => `${l.premio}|${l.ano}|${l.nome_original}|${l.obra_id}`),
    edicoes: distintos(linhas, (l) => `${l.premio}|${l.ano}`), // edição = prêmio + ano (CA-26.9)
    premios: distintos(linhas, (l) => l.premio),
    genero: { ...gt, pctMulheres: pct(gt.mulheres, n), atribuido: porPessoa(linhas).filter((l) => l.genero_atribuido).length },
    premiadas: { pessoas: prem.length, mulheres: gp.mulheres, pctMulheres: pct(gp.mulheres, prem.length) },
    vencedoras: { pessoas: venc.length, ...gv, pctMulheres: pct(gv.mulheres, venc.length) },
    raca: {
      negras, pctNegras: pct(negras, n), indigenas: conta((p) => p.raca === "indigena"),
      declaradas: conta((p) => p.raca !== "sem_declaracao"), semDeclaracao: conta((p) => p.raca === "sem_declaracao"),
      negrasVencedoras: conta((p) => p.raca === "negra", venc),
    },
    regiao: {
      comUF: comUF.length, sudeste, pctSudeste: pct(sudeste, comUF.length),
      exterior: conta((p) => p.regiao === "Exterior"), semDado: conta((p) => p.regiao === "sem dado"),
      por: Object.fromEntries(ORDEM.regiao.map((r) => [r, conta((p) => p.regiao === r)])),
    },
    topUF: { uf: topUF, pessoas: topN },
  };
}

// Composição da lista por edição (CA-17.2): participações, com n e total.
export function porEdicao(linhas) {
  return [...groupBy(linhas, (l) => l.ano)].sort((a, b) => a[0] - b[0]).map(([ano, ls]) => {
    const comUF = ls.filter((l) => l.regiao_nascimento && l.regiao_nascimento !== "Exterior");
    const m = ls.filter((l) => l.genero === "mulher").length;
    const ng = ls.filter((l) => l.negra).length;
    const sud = comUF.filter((l) => l.regiao_nascimento === "Sudeste").length;
    return {
      ano, total: ls.length, mulheres: m, pctMulheres: pct(m, ls.length), negras: ng, pctNegras: pct(ng, ls.length),
      comUF: comUF.length, sudeste: sud, pctSudeste: pct(sud, comUF.length),
    };
  });
}

// Obras vencedoras (1º lugar) por edição e categoria, com autoria (CA-17.1).
export function vencedorasPorAno(linhas, ordemCategorias = []) {
  const obras = new Map();
  for (const l of linhas.filter((x) => x.vencedora)) {
    const k = `${l.premio}|${l.ano}|${l.categoria}|${l.obra_id}`;
    const o = obras.get(k) ?? { premio: l.premio, ano: l.ano, categoria: l.categoria, obra_id: l.obra_id, titulo: l.titulo, editora: l.editora, pessoas: [] };
    if (!o.pessoas.some((p) => p.id === l.pessoa_id)) o.pessoas.push({ id: l.pessoa_id, nome: l.nome });
    obras.set(k, o);
  }
  const ordem = (c) => ordemCategorias.indexOf(c) + 1 || 99;
  return [...obras.values()].sort((a, b) => a.ano - b.ano || ordem(a.categoria) - ordem(b.categoria) || String(a.titulo).localeCompare(b.titulo));
}

// Avatar neutro (CA-11.3): o matiz vem só do id, nunca de gênero, raça ou região.
export function corAvatar(id) {
  let h = 2166136261;
  for (const c of String(id)) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0;
  return h % 360;
}

export function iniciais(nome) {
  const partes = String(nome).replace(/\(.*?\)/g, "").split(/\s+/).filter((p) => p && !/^(d[aeo]s?|e|van|von|del?)$/i.test(p));
  if (!partes.length) return "?";
  return (partes[0][0] + (partes.length > 1 ? partes.at(-1)[0] : "")).toLocaleUpperCase("pt-BR");
}

// Anel de retratos (CA-11.5, D21): n círculos em anéis concêntricos ao redor de um miolo vazio, do anel de dentro para fora.
// Devolve o diâmetro d, o raio do miolo, o raio externo e as posições (x, y) relativas ao centro.
export function anel(n, largura) {
  const W = Math.max(260, largura);
  const montar = (d) => {
    const folga = Math.max(3, d * 0.14), passo = d + folga, miolo = Math.max(84, W * 0.24); // miolo largo: o resumo cabe com folga
    const pos = [];
    let r = miolo + d / 2, aneis = 0;
    while (pos.length < n) {
      const k = Math.min(Math.floor((2 * Math.PI * r) / passo), n - pos.length);
      for (let i = 0; i < k; i++) {
        const a = -Math.PI / 2 + (2 * Math.PI * i) / k + (aneis % 2 ? Math.PI / k : 0); // anéis alternados defasados
        pos.push({ x: r * Math.cos(a), y: r * Math.sin(a), anel: aneis });
      }
      r += passo;
      aneis++;
    }
    return { d, miolo, raio: (n ? r - passo : miolo) + d / 2, pos };
  };
  for (let d = Math.min(68, W / 5); d > 18; d -= 1) { // poucos retratos numa tela estreita: até W/5 (alvo de toque, CA-11.7)
    const a = montar(d);
    if (a.raio * 2 <= W) return a;
  }
  return montar(18);
}

// Quantas pessoas cabem no anel com retratos de pelo menos dMin px (alvo de toque, CA-11.7). anel(n).d só cai quando n cresce.
export function capacidadeAnel(largura, dMin = 44, max = 100) {
  let lo = 1, hi = max;
  while (lo < hi) { const m = Math.ceil((lo + hi) / 2); if (anel(m, largura).d >= dMin) lo = m; else hi = m - 1; }
  return lo;
}

// Filtro de uma parte na URL (CA-02.2, D22): "ini-fim" + "~cat1,cat2" (se não forem todas) + "~todos" (autores e ilustradores)
// + "~p:jabuti,oceanos" (prêmios, CA-26.8). Texto vazio = padrão: a série completa [a0, a1] (CA-25.2) e todos os prêmios de
// `premios` (DA-4); valores fora da série ou prêmios desconhecidos voltam ao padrão. Sem `premios`, o filtro não tem prêmio.
// padraoP: prêmios do padrão desta parte (todos, se não for dito outro).
export function filtroDeTexto(texto, [a0, a1], cats, premios = null, padraoP = premios) {
  const [anos = "", ...resto] = String(texto ?? "").split("~");
  const [i, f] = anos.split("-").map(Number);
  const anoIni = i >= a0 && i <= a1 ? i : a0;
  const anoFim = Math.max(anoIni, f >= a0 && f <= a1 ? f : a1);
  const lista = resto.find((r) => r && r !== "todos" && !r.startsWith("p:"))?.split(",").filter((c) => cats.includes(c));
  const f_ = { anoIni, anoFim, categorias: lista?.length ? lista : [...cats], papel: resto.includes("todos") ? "todos" : "autor" };
  if (!premios?.length) return f_;
  const ps = resto.find((r) => r.startsWith("p:"))?.slice(2).split(",").filter((p) => premios.includes(p));
  return { ...f_, premios: ps?.length ? premios.filter((p) => ps.includes(p)) : [...padraoP] };
}
// [a0, a1]: anos do padrão (a série completa); o que não muda o padrão não vai para a URL.
export function filtroParaTexto(f, [a0, a1], cats, premios = null, padraoP = premios) {
  const padraoAnos = f.anoIni === a0 && f.anoFim === a1, todasCats = f.categorias.length === cats.length;
  const padraoPremios = !premios?.length || !f.premios || (f.premios.length === padraoP.length && f.premios.every((p, i) => p === padraoP[i]));
  if (padraoAnos && todasCats && f.papel !== "todos" && padraoPremios) return "";
  return [`${f.anoIni}-${f.anoFim}`, todasCats ? null : f.categorias.join(","), f.papel === "todos" ? "todos" : null,
    padraoPremios ? null : `p:${f.premios.join(",")}`].filter(Boolean).join("~");
}

// Nascidas fora do Brasil, por país (DA-3): pessoas distintas, do maior para o menor; sem país conhecido = pais null.
// Também conta quem ainda não tem local de nascimento (semLocal).
export function porPais(linhas) {
  const pessoas = porPessoa(linhas), fora = pessoas.filter((p) => p.uf_nascimento === "EX");
  const paises = [...contar(fora, (p) => p.pais_nascimento ?? null)].map(([pais, pessoas]) => ({ pais, pessoas }))
    .sort((a, b) => (a.pais == null) - (b.pais == null) || b.pessoas - a.pessoas || String(a.pais).localeCompare(String(b.pais)));
  return { paises, fora: fora.length, semLocal: pessoas.filter((p) => !p.uf_nascimento).length };
}

// País de nascimento por extenso ("PT" → "Portugal"); sem país, "exterior" (DA-3).
const PAISES_PT = typeof Intl !== "undefined" && Intl.DisplayNames ? new Intl.DisplayNames(["pt-BR"], { type: "region" }) : null;
export function paisOuExterior(iso) { try { return (iso && PAISES_PT?.of(iso)) || iso || "exterior"; } catch { return iso; } }

// ---------- vários prêmios (RF-26) ----------
// Edições sem lista pública ("<prêmio>|<ano>"): todas as categorias, fora o Livro do Ano, só com premiados (CA-25.3, CA-26.4).
// D.categorias omite `premio` quando é o padrão.
export function edicoesSemLista(categorias, padrao = null) {
  const por = new Map();
  for (const c of categorias) {
    if (c.categoria === "Livro do Ano") continue;
    const k = `${c.premio ?? padrao}|${c.ano}`, sem = (c.etapa_lista ?? (c.vagas_lista == null ? "premiados" : "")) === "premiados";
    por.set(k, (por.get(k) ?? true) && sem);
  }
  return new Set([...por].filter(([, sem]) => sem).map(([k]) => k));
}
// Linhas separadas por prêmio, na ordem de `ordem` (a de D.premios); prêmio fora da ordem vai para o fim.
export function porPremio(linhas, ordem = []) {
  const m = new Map(ordem.map((p) => [p, []]));
  for (const l of linhas) { if (!m.has(l.premio)) m.set(l.premio, []); m.get(l.premio).push(l); }
  return new Map([...m].filter(([, ls]) => ls.length));
}
// Entre prêmios (CA-26.11): quem passou por mais de um prêmio do recorte, a sobreposição de cada par (com n) e a ordem
// em que cada pessoa chegou a cada prêmio. etapa: "lista" (qualquer indicação) ou "premiada" (pódio).
export function entrePremios(linhas, ordem = [], etapa = "premiada") {
  const sel = etapa === "premiada" ? linhas.filter((l) => l.premiada) : linhas;
  const ps = [...porPremio(sel, ordem).keys()];
  const porP = new Map(); // pessoa → prêmio → 1º ano naquela etapa
  for (const l of sel) {
    const m = porP.get(l.pessoa_id) ?? new Map();
    m.set(l.premio, Math.min(m.get(l.premio) ?? Infinity, l.ano));
    porP.set(l.pessoa_id, m);
  }
  const nome = new Map(sel.map((l) => [l.pessoa_id, l]));
  const pessoas = [...porP].filter(([, m]) => m.size > 1).map(([id, m]) => {
    const l = nome.get(id), ordemChegada = [...m].sort((a, b) => a[1] - b[1] || ps.indexOf(a[0]) - ps.indexOf(b[0]));
    return { pessoa_id: id, nome: l.nome, genero: l.genero, uf_nascimento: l.uf_nascimento, pais_nascimento: l.pais_nascimento,
      premios: ordemChegada.map(([p]) => p), anos: ordemChegada.map(([, a]) => a) };
  }).sort((a, b) => b.premios.length - a.premios.length || a.anos[0] - b.anos[0] || a.nome.localeCompare(b.nome, "pt-BR"));
  // Pares: quantas pessoas de A também estão em B (n) sobre o total de A (base), nos dois sentidos.
  const total = new Map(ps.map((p) => [p, [...porP.values()].filter((m) => m.has(p)).length]));
  const pares = ps.flatMap((a) => ps.filter((b) => b !== a).map((b) => {
    const n = [...porP.values()].filter((m) => m.has(a) && m.has(b)).length;
    return { de: a, para: b, n, total: total.get(a), pct: pct(n, total.get(a)) };
  }));
  return { premios: ps, total: Object.fromEntries(total), pessoas, pares };
}

// Aplica uma agregação a cada prêmio e marca as linhas do resultado com o prêmio (facetas, CA-26.9): taxas de prêmios
// diferentes nunca se somam. `fn` devolve uma lista de objetos.
export function facetar(linhas, fn, ordem = [], nomes = {}) {
  return [...porPremio(linhas, ordem)].flatMap(([p, ls]) => fn(ls).map((x) => ({ ...x, premio: p, premio_nome: nomes[p] ?? p })));
}

// ---------- busca determinística (RF-21, D23) ----------
const TIPOS_BUSCA = ["Pessoa", "Livro", "Município", "Estado", "Região", "Editora", "Evento", "Concurso literário", "Livraria", "Clube", "Texto do blog", "Indicador", "Categoria", "Edição", "Gráfico", "Seção", "Acervo da UFSC", "Wikipédia", "Wikidata"];
// "&" vale "e" (CA-21.1): "livros e livros" acha "Livros & Livros", e vice-versa.
// Busca dentro de um menu (CA-19.2): todas as palavras digitadas, em qualquer ordem, sem acento nem caixa.
export const opcaoCombina = (rotulo, q) => normalizar(q).split(" ").every((p) => normalizar(rotulo).includes(p));
export const normalizar = (s) => String(s ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/&/g, " e ").replace(/\s+/g, " ").trim();

// Entradas de busca.json (CA-31.5, D37): {tipos, e: [[índice do tipo, rótulo, detalhe, href, termos extras?]]}, gravado pelo
// build para todas as páginas. No livro, o detalhe é a autoria e também é pesquisável. `indice`: o que a página já tem (metricas.indiceBusca);
// o mesmo endereço não entra duas vezes (CA-21.4). href numérico = código do município: o endereço repetido 5.571 vezes custava 140 KB.
export function entradasBusca(J, indice = []) {
  const tem = new Set(indice.map((e) => (e.href.startsWith("#") ? `/premios.html${e.href}` : e.href)));
  return J.e.map(([t, rotulo, sub, h, extra]) => [t, rotulo, sub, typeof h === "number" ? `/leitura.html#/municipio/${h}` : h, extra]).filter((x) => !tem.has(x[3])).map(([t, rotulo, sub, href, extra = ""]) =>
    ({ tipo: J.tipos[t], rotulo, sub, href, nome: normalizar(rotulo), chave: normalizar(`${rotulo} ${J.tipos[t] === "Livro" ? sub : extra}`) }));
}
// Entradas de autores-ufsc/busca.json (CA-42.10): quem está no acervo da UFSC e não tem perfil aqui. Ficam num índice à parte e abrem a página da UFSC.
// u: número = página da biblioteca digital; 0 = recurso com o próprio nome; texto = recurso com outro nome; endereço inteiro = Wikipédia ou Wikidata (CA-46.9).
export const fonteDoAutor = (url) => (url.startsWith("https://pt.wikipedia.org/") ? "Wikipédia" : url.startsWith("https://www.wikidata.org/") ? "Wikidata" : "UFSC");
export function entradasUfsc(J) {
  const recurso = (x) => `https://dados.literaturabrasileira.ufsc.br/resource/${encodeURIComponent(x)}`;
  return J.e.map(([rotulo, u, n, m, l], ordem) => {
    const vida = n && m ? `${n}–${m}` : n ? `nasc. ${n}` : m ? `m. ${m}` : "", nome = normalizar(rotulo);
    if (/^https:/.test(u)) return { tipo: fonteDoAutor(u), rotulo, sub: [vida, J.l[l], `abre ${fonteDoAutor(u) === "Wikidata" ? "no Wikidata" : "na Wikipédia"} ↗`].filter(Boolean).join(" · "), nome, chave: nome, ordem, href: u };
    return { tipo: "Acervo da UFSC", rotulo, sub: [vida, J.l[l], "abre no site da UFSC ↗"].filter(Boolean).join(" · "), nome, chave: nome, ordem, // o arquivo vem do maior para o menor número de obras
      href: typeof u === "string" ? recurso(u) : u ? `https://literaturabrasileira.ufsc.br/autores/?id=${u}` : recurso(rotulo.replaceAll(" ", "_")) };
  });
}
const DESTINOS = [
  ["Gráfico", "Linha do tempo", "composição de cada edição e vencedoras", "#/grafico/linha-do-tempo"],
  ["Gráfico", "Mapa", "UF de nascimento e fluxo região → editora → resultado", "#/grafico/geografia", "geografia estados sankey"],
  ["Gráfico", "Evolução", "composição por edição", "#/grafico/evolucao"],
  ["Gráfico", "Funil", "lista → finalistas → premiadas → vencedoras", "#/grafico/funil", "teto de vidro"],
  ["Gráfico", "Categorias", "índice de Duncan", "#/grafico/segregacao", "segregação"],
  ["Gráfico", "Idade", "idade no ano do prêmio", "#/grafico/idade"],
  ["Gráfico", "Editoras", "mais indicadas; grupos e independentes", "#/grafico/editoras"],
  ["Gráfico", "Júri", "quem julga e quem vence", "#/grafico/juri", "jurados"],
  ["Seção", "História guiada", "a narrativa em passos", "#historia"],
  ["Seção", "Panorama", "o recorte em números", "#panorama"],
  ["Seção", "Autores", "anel de retratos", "#autores", "pessoas galeria"],
  ["Seção", "Método", "como os dados foram feitos", "sobre.html", "metodologia cobertura"],
  ["Seção", "Referências", "fontes por domínio", "sobre.html#referencias", "fontes"],
];

export function indiceBusca(D) {
  const ls = D.participacao.filter((l) => l.papel !== "organizador");
  const porPessoaId = groupBy(ls, (l) => l.pessoa_id), porObra = groupBy(ls, (l) => l.obra_id);
  const jurados = new Set(D.jurados.map((j) => j.pessoa_id));
  // Conjunto da obra (RF-30, CA-30.4): quem só tem distinção (ou só foi júri dela) também é achado.
  const distinguidas = groupBy(D.distincoes ?? [], (d) => d.pessoa_id);
  for (const d of D.distincoes ?? []) for (const j of d.juri ?? []) jurados.add(j);
  // Vários prêmios (CA-26.12): edições e livros dizem de que prêmio são; "Prêmio Oceanos" → "Oceanos".
  // padrao: só para descompactar (o JSON omite o 1º prêmio da ordem); não é prêmio principal (DA-4).
  const premios = D.premios ?? [], padrao = premios[0]?.id, multi = premios.length > 1;
  const curto = (id) => nomeCurto(premios.find((p) => p.id === id)?.nome ?? id ?? "");
  const e = [];
  const add = (tipo, rotulo, sub, href, extra = "") => e.push({ tipo, rotulo, sub, href, nome: normalizar(rotulo), chave: normalizar(`${rotulo} ${extra}`) });
  for (const p of D.pessoas) {
    const pl = porPessoaId.get(p.id);
    const dl = distinguidas.get(p.id);
    if (!pl && !dl && !jurados.has(p.id)) continue;
    const n = new Set((pl ?? []).map((l) => `${l.premio}|${l.ano}|${l.nome_original}|${l.obra_id}`)).size;
    const papel = n ? `${n} indicaç${n > 1 ? "ões" : "ão"}` : dl ? dl.map((d) => `${d.nome_original} ${d.ano}`).join(", ") : "jurado(a)";
    add("Pessoa", p.nome, [p.uf_nascimento === "EX" ? paisOuExterior(p.pais_nascimento) : p.uf_nascimento, p.ano_nascimento, papel].filter(Boolean).join(" · "), `#/pessoa/${p.id}`);
  }
  for (const o of D.obras) {
    const ol = porObra.get(o.id);
    if (!ol) continue;
    const autores = [...new Set(ol.filter((l) => l.papel === "autor").map((l) => l.nome))];
    const edicoes = [...new Set(ol.map((l) => `${multi ? `${curto(l.premio)} · ` : ""}${l.categoria} ${l.ano}`))];
    add("Livro", o.titulo, [autores.join(", "), edicoes.join(", ")].filter(Boolean).join(" · "), `#/obra/${o.id}`, autores.join(" "));
  }
  const ufs = D.ufs.filter((u) => u.uf !== "EX");
  for (const u of ufs) add("Estado", u.nome, `${u.uf} · ${u.regiao}`, `#/uf/${u.uf}`, u.uf);
  for (const r of [...new Set(ufs.map((u) => u.regiao))]) add("Região", r, `${ufs.filter((u) => u.regiao === r).length} UFs`, `#/regiao/${encodeURIComponent(r)}`);
  // Obras por editora da INDICAÇÃO (CA-26.6), como o gráfico de editoras: a edição portuguesa conta para a editora dela.
  const obrasPorEditora = new Map();
  for (const l of ls) if (l.editora) obrasPorEditora.set(l.editora, (obrasPorEditora.get(l.editora) ?? new Set()).add(l.obra_id));
  for (const ed of D.editoras) {
    const n = obrasPorEditora.get(ed.nome)?.size;
    if (n) add("Editora", ed.nome, [`${n} obra${n > 1 ? "s" : ""}`, ed.municipio_sede && `sede: ${ed.municipio_sede}${ed.uf_sede ? `/${ed.uf_sede}` : ""}`, ed.grupo].filter(Boolean).join(" · "), `#/editora/${ed.id}`, ed.grupo ?? ""); // perfil da editora (CA-29.2)
  }
  for (const c of [...new Set(D.categorias.map((c) => c.categoria))]) add("Categoria", c, "gráfico de categorias", "#/grafico/segregacao");
  // Edições com dados de cada prêmio; o Jabuti mantém a descrição curta do formato, os outros mostram o regime da edição.
  const rotJabuti = (a) => (a <= 1992 ? "um vencedor por categoria" : a <= 2017 ? "pódio de 1º a 3º" : a === 2018 ? "transição: só 1º lugar" : "finalistas e vencedor único");
  const regime = new Map((D.edicoes ?? []).map((x) => [`${x.premio ?? padrao}|${x.ano}`, x.regime]));
  const comDados = [...new Set(ls.map((l) => `${l.premio ?? padrao}|${l.ano}`))].map((k) => k.split("|")).sort((a, b) => a[1] - b[1]);
  for (const [p, a] of comDados.length ? comDados : D.anos_coletados.map((a) => [padrao, String(a)])) {
    // A edição abre o perfil da edição (CA-28.1), que diz de que prêmio é (CA-26.12).
    add("Edição", `${curto(p)} ${a}`, p === "jabuti" ? rotJabuti(+a) : regime.get(`${p}|${a}`) ?? "", `#/edicao/${p}/${a}`, a);
  }
  for (const [tipo, rotulo, sub, href, extra] of DESTINOS) add(tipo, rotulo, sub, href, extra);
  if (multi) add("Gráfico", "Entre prêmios", "quem passa por mais de um prêmio", "#/grafico/entre-premios", "sobreposicao premios");
  return e;
}

// Pontuação: 0 nome exato · 1 começo do nome · 2 começo de palavra · 3 toda palavra digitada começa uma palavra do nome ·
// 4 trecho do nome · 5 só nos termos extras (ex.: livro achado pelo nome do autor). Desempate: tipo, número de obras (só no acervo da UFSC), tamanho, ordem alfabética.
export function buscar(indice, termo, n = 12) {
  const t = normalizar(termo);
  if (!t) return [];
  const toks = t.split(" ");
  const res = [];
  for (const e of indice) {
    if (!toks.every((k) => e.chave.includes(k))) continue;
    const palavras = e.nome.split(/[^a-z0-9]+/).filter(Boolean);
    const s = e.nome === t ? 0 : e.nome.startsWith(t) ? 1 : ` ${e.nome}`.includes(` ${t}`) ? 2
      : toks.every((k) => palavras.some((w) => w.startsWith(k))) ? 3 : toks.every((k) => e.nome.includes(k)) ? 4 : 5;
    res.push([s, e]);
  }
  return res.sort(([sa, a], [sb, b]) => sa - sb || TIPOS_BUSCA.indexOf(a.tipo) - TIPOS_BUSCA.indexOf(b.tipo)
    || (a.ordem ?? 0) - (b.ordem ?? 0) || a.rotulo.length - b.rotulo.length || a.rotulo.localeCompare(b.rotulo, "pt-BR")).slice(0, n).map(([, e]) => e);
}

// ---------- perfil de UF ou região (RF-22, D23) ----------
// Sobre as linhas do recorte completo de autores; base da parcela = participações com UF conhecida no Brasil.
export function perfilLugar(linhas, pred) {
  const brasil = linhas.filter((l) => l.uf_nascimento && l.uf_nascimento !== "EX");
  const dentro = brasil.filter(pred);
  const k = kpis(dentro);
  const pessoasBR = distintos(brasil, (l) => l.pessoa_id);
  const fatia = (chave) => [...groupBy(brasil, chave)].map(([g, ls]) => {
    const n = ls.filter(pred).length;
    return { grupo: g, n, total: ls.length, pct: pct(n, ls.length) };
  });
  return {
    ...k, pessoasBR, parcela: pct(k.pessoas, pessoasBR),
    premiadas: distintos(dentro.filter((l) => l.premiada), (l) => l.pessoa_id),
    vencedoras: distintos(dentro.filter((l) => l.vencedora), (l) => l.pessoa_id),
    porAno: fatia((l) => l.ano).map(({ grupo, ...r }) => ({ ano: grupo, ...r })).sort((a, b) => a.ano - b.ano),
    porCategoria: fatia((l) => l.categoria).map(({ grupo, ...r }) => ({ categoria: grupo, ...r })).sort((a, b) => b.pct - a.pct || a.categoria.localeCompare(b.categoria)),
  };
}

// ---------- perfil de edição (RF-28, CA-28.2) ----------
// Números de uma edição (prêmio + ano) com as regras da história: só autores, pessoas distintas, % sobre todas as pessoas,
// negras = piso, Sudeste sobre quem tem UF no Brasil. As mesmas contas estão em seo.py (paridade testada).
export function resumoEdicao(autores) {
  const ps = [...new Map(autores.map((l) => [l.pessoa_id, l])).values()];
  const n = ps.length, mulheres = ps.filter((p) => p.genero === "mulher").length, negras = ps.filter((p) => p.negra).length;
  const comUF = ps.filter((p) => p.regiao_nascimento && p.regiao_nascimento !== "Exterior");
  const sudeste = comUF.filter((p) => p.regiao_nascimento === "Sudeste").length;
  return {
    pessoas: n, mulheres, pctMulheres: pct(mulheres, n), negras, pctNegras: pct(negras, n),
    comUF: comUF.length, sudeste, pctSudeste: pct(sudeste, comUF.length),
    generoAtribuido: ps.filter((p) => p.genero_atribuido).length, semDeclaracao: ps.filter((p) => p.raca === "sem_declaracao").length,
  };
}

// Ordem padrão das categorias (a mesma de ui.ORDEM_CATEGORIAS e de seo.py); categoria desconhecida vai para o fim, em ordem alfabética.
const ORDEM_CAT = ["Romance", "Contos", "Crônica", "Prosa", "Poesia", "Infantil", "Juvenil", "Infantil e Juvenil", "Geral", "Livro do Ano"];
const posCat = (c) => (ORDEM_CAT.includes(c) ? ORDEM_CAT.indexOf(c) : ORDEM_CAT.length);
const ordemCategoria = (a, b) => posCat(a) - posCat(b) || a.localeCompare(b, "pt-BR");
// Dentro da mesma categoria, a lista de estreantes vem depois da principal (São Paulo: Melhor Romance do Ano, depois Estreia).
const estreia = (n) => (/estrei/i.test(n) ? 1 : 0);

// Ano sem lista na faixa de edições (CA-28.5, D44): o que dizer, sem nunca afirmar "não houve premiação" sem fonte.
// ausente = edicoes.json["<prêmio>|<ano>"].ausente (ou nada); distincoes = quantas distinções (conjunto da obra) o ano tem.
export function situacaoAno(ausente, distincoes = 0) {
  const data = (iso) => String(iso ?? "").split("-").reverse().join("/");
  const semMotivo = "As fontes consultadas não dizem por quê.";
  if (ausente?.situacao === "nao_atribuido") return { tipo: "nao_atribuido", titulo: "Não houve premiação", resumo: "O júri decidiu não atribuir o prêmio.", motivo: ausente.motivo || semMotivo, fontes: ausente.fontes ?? [] };
  if (ausente?.situacao === "sem_edicao") return { tipo: "sem_edicao", titulo: "Não houve premiação", resumo: "Não houve edição neste ano.", motivo: ausente.motivo || semMotivo, fontes: ausente.fontes ?? [] };
  if (ausente?.situacao === "aguardando_resultado") return { tipo: "aguardando_resultado", titulo: "Resultado ainda não anunciado", resumo: `Até ${data(ausente.conferido_em)}, o resultado não tinha sido divulgado.`, motivo: ausente.motivo || "", fontes: ausente.fontes ?? [] };
  if (distincoes > 0) return { tipo: "so_conjunto", titulo: "Sem prêmio por livro na base", resumo: "Neste ano, a base registra só o prêmio pelo conjunto da obra.", motivo: "", fontes: [] };
  return { tipo: "fora_da_base", titulo: "Ano ainda não está na base", resumo: "Não há lista deste prêmio para este ano, nem registro de que a premiação deixou de acontecer.", motivo: "", fontes: [] };
}

export function perfilEdicao(linhas, premio, ano) {
  const doPremio = linhas.filter((l) => l.premio === premio);
  const daEd = doPremio.filter((l) => l.ano === ano);
  if (!daEd.length) return null;
  const autores = (ls) => ls.filter((l) => l.papel === "autor");
  const anos = [...new Set(doPremio.map((l) => l.ano))].sort((a, b) => a - b);
  const i = anos.indexOf(ano), anterior = anos[i - 1] ?? null, seguinte = anos[i + 1] ?? null;
  // Composição em pessoas distintas, por etapa (lista inteira e só premiadas) e dimensão.
  const composicao = [];
  for (const etapa of ["lista", "premiada"]) {
    const sel = autores(daEd).filter(ETAPAS.find((e) => e.id === etapa).teste);
    const ps = [...new Map(sel.map((l) => [l.pessoa_id, l])).values()];
    for (const dim of ["genero", "raca", "regiao"]) {
      const c = contar(ps, (p) => grupo(p, dim));
      for (const g of ORDEM[dim]) if (c.get(g)) composicao.push({ etapa, dim, grupo: g, n: c.get(g), total: ps.length, pct: pct(c.get(g), ps.length) });
    }
  }
  const pessoaDe = (ls, papel) => [...new Map(ls.filter((l) => l.papel === papel).map((l) => [l.pessoa_id, { id: l.pessoa_id, nome: l.nome }])).values()];
  const categorias = [...groupBy(daEd, (l) => `${l.categoria}|${l.nome_original}`)].map(([, ls]) => ({
    categoria: ls[0].categoria, nome_original: ls[0].nome_original,
    obras: [...groupBy(ls, (l) => l.obra_id)].map(([obra_id, o]) => ({
      obra_id, titulo: o[0].titulo, editora: o[0].editora ?? null, colocacao: o[0].colocacao ?? null, lista_curta: o[0].lista_curta ?? 0,
      autores: pessoaDe(o, "autor"), ilustradores: pessoaDe(o, "ilustrador"), organizadores: pessoaDe(o, "organizador"),
    })).sort((a, b) => (a.colocacao ?? 99) - (b.colocacao ?? 99) || b.lista_curta - a.lista_curta || a.titulo.localeCompare(b.titulo, "pt-BR")),
  })).sort((a, b) => ordemCategoria(a.categoria, b.categoria) || estreia(a.nome_original) - estreia(b.nome_original) || a.nome_original.localeCompare(b.nome_original, "pt-BR"));
  return {
    premio, premio_nome: daEd[0].premio_nome, ano, regime: daEd[0].regime, anterior, seguinte,
    obras: distintos(daEd, (l) => l.obra_id),
    indicacoes: distintos(daEd, (l) => `${l.nome_original}|${l.obra_id}`),
    ...resumoEdicao(autores(daEd)),
    antes: anterior == null ? null : resumoEdicao(autores(doPremio.filter((l) => l.ano === anterior))),
    composicao, categorias,
  };
}

// ---------- perfil de editora (RF-29, D33) ----------
// Indicações contadas como em editoras(): só autoria, obra distinta por prêmio, ano e categoria. Pessoas com resumoEdicao.
export function perfilEditora(linhas, nome) {
  const daEd = linhas.filter((l) => l.editora === nome);
  if (!daEd.length) return null;
  const ind = indicacoesDeAutor(daEd).sort((a, b) => a.ano - b.ano || a.premio.localeCompare(b.premio) || a.categoria.localeCompare(b.categoria) || a.titulo.localeCompare(b.titulo, "pt-BR"));
  const todas = editoras(linhas, Infinity), total = ind.length;
  const pessoasDe = (k) => [...new Map(daEd.filter((l) => `${l.premio}|${l.ano}|${l.nome_original}|${l.obra_id}` === k && l.papel === "autor")
    .map((l) => [l.pessoa_id, { id: l.pessoa_id, nome: l.nome }])).values()];
  const porPremio = [...groupBy(ind, (l) => l.premio)].map(([premio, ls]) => ({
    premio, premio_nome: ls[0].premio_nome, indicacoes: ls.length, premiadas: ls.filter((l) => l.premiada).length, vencedoras: ls.filter((l) => l.vencedora).length,
    de: Math.min(...ls.map((l) => l.ano)), ate: Math.max(...ls.map((l) => l.ano)),
  }));
  const porAno = [...groupBy(ind, (l) => `${l.premio}|${l.ano}`)].map(([, ls]) => ({
    premio: ls[0].premio, premio_nome: ls[0].premio_nome, ano: ls[0].ano, premiadas: ls.filter((l) => l.premiada).length, outras: ls.filter((l) => !l.premiada).length,
  }));
  const autoresPorPessoa = contar(daEd.filter((l) => l.papel === "autor"), (l) => l.pessoa_id);
  const nomes = new Map(daEd.map((l) => [l.pessoa_id, l.nome]));
  return {
    editora: nome, grupo: daEd[0].grupo_editorial ?? null, uf: daEd[0].uf_editora ?? null,
    indicacoes: total, premiadas: ind.filter((l) => l.premiada).length, vencedoras: ind.filter((l) => l.vencedora).length,
    posicao: 1 + todas.filter((e) => e.total > total).length, editorasNaBase: todas.length,
    de: ind[0]?.ano ?? null, ate: ind.at(-1)?.ano ?? null,
    ...resumoEdicao(daEd.filter((l) => l.papel === "autor")),
    porPremio, porAno,
    obras: ind.map((l) => ({ premio: l.premio, premio_nome: l.premio_nome, ano: l.ano, categoria: l.categoria, nome_original: l.nome_original, obra_id: l.obra_id,
      titulo: l.titulo, colocacao: l.colocacao ?? null, lista_curta: l.lista_curta ?? 0, premiada: !!l.premiada, autores: pessoasDe(`${l.premio}|${l.ano}|${l.nome_original}|${l.obra_id}`) })),
    autores: [...autoresPorPessoa].map(([id, n]) => ({ id, nome: nomes.get(id), indicacoes: n }))
      .sort((a, b) => b.indicacoes - a.indicacoes || a.nome.localeCompare(b.nome, "pt-BR")),
  };
}

// Conjunto da obra (RF-30, CA-30.3): por prêmio, quem foi distinguido e a composição das pessoas distintas por gênero,
// raça (negras como piso) e região de nascimento, com n. À parte das indicações de livro: nunca entra nas outras contas.
export function distincoes(D) {
  const ordem = [...(D.premios ?? []), ...(D.premios_distincao ?? [])].map((p) => p.id), padrao = D.premios?.[0]?.id ?? null;
  const pessoa = new Map((D.pessoas ?? []).map((p) => [p.id, p])), regiao = new Map((D.ufs ?? []).map((u) => [u.uf, u.regiao]));
  const out = [];
  for (const [premio, ds] of groupBy(D.distincoes ?? [], (d) => d.premio ?? padrao)) {
    const ps = [...new Set(ds.map((d) => d.pessoa_id))].map((id) => {
      const p = pessoa.get(id) ?? {};
      return { genero: p.genero ?? "nao_identificado", raca: p.raca ?? "sem_declaracao", negra: !!p.negra,
               regiao_nascimento: regiao.get(p.uf_nascimento) ?? null, genero_atribuido: p.genero_evidencia === "atribuicao" };
    });
    const composicao = Object.fromEntries(Object.keys(ORDEM).map((dim) => {
      const c = contar(ps, (p) => grupo(p, dim));
      return [dim, ORDEM[dim].map((g) => ({ grupo: g, n: c.get(g) ?? 0, total: ps.length, pct: pct(c.get(g) ?? 0, ps.length) }))];
    }));
    const lista = ds.map((d) => ({ ano: d.ano, nome_original: d.nome_original, pessoa_id: d.pessoa_id, nome: pessoa.get(d.pessoa_id)?.nome ?? d.pessoa_id, fonte: d.fonte ?? null }))
      .sort((a, b) => a.ano - b.ano || a.nome.localeCompare(b.nome, "pt-BR"));
    out.push({ premio, nomes: [...new Set(ds.map((d) => d.nome_original))], distincoes: ds.length, pessoas: ps.length,
               generoAtribuido: ps.filter((p) => p.genero_atribuido).length, de: lista[0].ano, ate: lista.at(-1).ano, composicao, lista });
  }
  return out.sort((a, b) => ordem.indexOf(a.premio) - ordem.indexOf(b.premio));
}

// ---------- módulo Leitura (RF-33, D39) ----------
// Valores compactos de leitura.json e leitura/<indicador>/<UF>.json:
// [indicador, território, ano, recorte, fonte, valor, numerador, denominador, amostra, margem]; valor nulo = suprimido.
// extras: [{ uf, municipios: [[código, nome, população]], valores }]. Devolve as linhas com as colunas de v_indicador.
export function expandirLeitura(J, extras = []) {
  const terr = new Map(J.territorios.map((t) => [t.codigo, t]));
  for (const x of extras) for (const [codigo, nome, populacao_2022] of x.municipios ?? []) terr.set(codigo, { codigo, tipo: "municipio", nome, uf: x.uf, populacao_2022 });
  const linhas = [];
  for (const v of [J.valores, ...extras.map((x) => x.valores ?? [])].flat()) {
    const [ii, codigo, ano, ir, fi, valor = null, numerador = null, denominador = null, amostra = null, margem = null] = v;
    const ind = J.indicadores[ii], rec = J.recortes[ir], t = terr.get(codigo) ?? { codigo, tipo: "municipio", nome: codigo };
    const por100 = ind.unidade === "contagem" && valor != null && t.populacao_2022 > 0 ? Math.round((valor / t.populacao_2022) * 1e7) / 100 : null;
    linhas.push({ indicador: ind.id, indicador_nome: ind.nome, unidade: ind.unidade, tipo_fonte: ind.tipo_fonte, territorio: codigo,
      territorio_nome: t.nome, territorio_tipo: t.tipo, uf: t.tipo === "municipio" ? t.uf ?? null : t.tipo === "uf" ? t.sigla : null,
      ano, dimensao: rec.dimensao, categoria: rec.categoria, categoria_rotulo: rec.rotulo, valor, numerador, denominador, amostra, margem,
      suprimido: valor == null, por_100mil: por100, fonte_url: J.fontes[fi] });
  }
  return linhas;
}

// Estado do painel na URL (CA-33.7): ?i=<indicador>&a=<ano>&r=<dimensão>&t=<território>; o padrão (1º indicador, último ano,
// total, Brasil) não vai para a URL.
export function anosLeitura(J, indicador) { return J.cobertura.find((c) => c.indicador === indicador)?.anos ?? []; }
export function leituraDeTexto(texto, J) {
  const q = new URLSearchParams(texto ?? "");
  const ids = J.indicadores.map((x) => x.id);
  const i = ids.includes(q.get("i")) ? q.get("i") : ids[0];
  const anos = anosLeitura(J, i), a = +q.get("a");
  const dims = new Set(J.recortes.map((r) => r.dimensao));
  return { i, a: anos.includes(a) ? a : anos.at(-1), r: dims.has(q.get("r")) ? q.get("r") : "total", t: q.get("t") || "BR" };
}
export function leituraParaTexto(e, J) {
  const p = leituraDeTexto("", J), padrao = leituraDeTexto(`i=${e.i}`, J), q = new URLSearchParams();
  if (e.i !== p.i) q.set("i", e.i);
  if (e.a !== padrao.a) q.set("a", e.a);
  if (e.r !== "total") q.set("r", e.r);
  if (e.t !== "BR") q.set("t", e.t);
  return q.toString();
}
// Valores de um indicador num ano e recorte, para os territórios de um nível (UFs do Brasil ou municípios de uma UF).
export function valoresLeitura(linhas, { indicador, ano, dimensao = "total", categoria = "total", tipo = "uf", uf = null }) {
  const ls = linhas.filter((l) => l.indicador === indicador && l.ano === ano && l.territorio_tipo === tipo && (!uf || l.uf === uf));
  const vs = ls.filter((l) => l.dimensao === dimensao && l.categoria === categoria);
  return !vs.length && dimensao === "total" && tipo === "municipio" ? ls.filter(redePublica) : vs;
}
// Saeb: nos municípios a fonte só publica a rede pública, sem total (CA-33.9).
const redePublica = (l) => l.dimensao === "rede" && l.categoria === "publica";
export function serieLeitura(linhas, { indicador, territorio, dimensao = "total", categoria = "total" }) {
  return linhas.filter((l) => l.indicador === indicador && l.territorio === territorio && l.dimensao === dimensao && l.categoria === categoria)
    .sort((a, b) => a.ano - b.ano);
}
// Perfil de lugar (CA-32.6): o lugar e os que o contêm. Código do IBGE: 7 dígitos município, 2 UF, 1 região.
export const escalaDoLugar = (cod) => (cod.length > 2 ? [cod, cod.slice(0, 2), "BR"] : cod.length === 2 ? [cod, cod[0], "BR"] : [cod, "BR"]);
// Por indicador com valor no lugar: o mais recente, as linhas sem recorte de toda a escala e os recortes do mesmo ano.
export function quadroLeitura(linhas, J, cod) {
  const escala = escalaDoLugar(cod), daqui = linhas.filter((l) => escala.includes(l.territorio));
  const ordem = new Map(J.recortes.map((r, k) => [`${r.dimensao}|${r.categoria}`, k]));
  return J.indicadores.flatMap((ind) => {
    const ls = daqui.filter((l) => l.indicador === ind.id), ult = serieLeitura(ls, { indicador: ind.id, territorio: cod }).at(-1);
    if (!ult) {
      // Município sem total e com rede pública: compara com a rede pública do estado e do Brasil, e o nome diz isso.
      const pub = ls.filter(redePublica).map((l) => ({ ...l, dimensao: "total", categoria: "total" })).sort((a, b) => a.ano - b.ano);
      const ultPub = cod.length === 7 ? pub.filter((l) => l.territorio === cod).at(-1) : null;
      return ultPub ? [{ ind: { ...ind, nome: `${ind.nome} (rede pública)` }, ult: ultPub, totais: pub, recortes: [] }] : [];
    }
    const recortes = ls.filter((l) => l.dimensao !== "total" && l.ano === ult.ano)
      .sort((a, b) => ordem.get(`${a.dimensao}|${a.categoria}`) - ordem.get(`${b.dimensao}|${b.categoria}`));
    return [{ ind, ult, totais: ls.filter((l) => l.dimensao === "total").sort((a, b) => a.ano - b.ano), recortes }];
  });
}
// O que se compara entre lugares de tamanhos diferentes: contagem vira taxa por 100 mil habitantes.
export const medidaLeitura = (l) => (l.unidade === "contagem" ? l.por_100mil : l.valor);
// Categorias de um recorte num território e ano, na ordem do vocabulário.
export function recortesLeitura(linhas, J, { indicador, territorio, ano, dimensao }) {
  const ordem = new Map(J.recortes.map((r, k) => [`${r.dimensao}|${r.categoria}`, k]));
  return linhas.filter((l) => l.indicador === indicador && l.territorio === territorio && l.ano === ano && l.dimensao === dimensao)
    .sort((a, b) => ordem.get(`${a.dimensao}|${a.categoria}`) - ordem.get(`${b.dimensao}|${b.categoria}`));
}

// ---------- módulo Mapeamento (RF-34, CA-34.10, D40) ----------
// Números do cadastro de um município, sempre com o critério de vínculo; "a conferir" = verificação com mais de 12 meses
// contados da data de geração (o número não muda sozinho no navegador).
export function resumoMapeamento(Mp) {
  const ps = Mp.pessoas ?? [];
  const n = ps.length, mulheres = ps.filter((p) => p.genero === "mulher").length, negras = ps.filter((p) => p.negra).length;
  const limite = new Date(Mp.gerado_em ?? Date.now());
  limite.setFullYear(limite.getFullYear() - 1);
  const corte = limite.toISOString().slice(0, 10);
  const registros = [...(Mp.livrarias ?? []), ...(Mp.clubes ?? []), ...(Mp.editoras ?? []), ...(Mp.obras ?? []).filter((o) => o.verificado_em)];
  const ativas = (xs) => xs.filter((x) => x.situacao === "ativa");
  const porTipo = {};
  for (const l of ativas(Mp.livrarias ?? [])) porTipo[l.tipo] = (porTipo[l.tipo] ?? 0) + 1;
  return {
    pessoas: n, nasceram: ps.filter((p) => p.nasceu).length, atuam: ps.filter((p) => p.atua).length, ambos: ps.filter((p) => p.nasceu && p.atua).length,
    mulheres, pctMulheres: n ? (100 * mulheres) / n : null, generoAtribuido: ps.filter((p) => p.genero_evidencia === "atribuicao").length,
    negras, pctNegrasPiso: n ? (100 * negras) / n : null,
    livrarias: (Mp.livrarias ?? []).length, livrariasAtivas: ativas(Mp.livrarias ?? []).length, livrariasPorTipo: porTipo,
    encerradas: (Mp.livrarias ?? []).filter((l) => l.situacao === "encerrada").length,
    clubes: (Mp.clubes ?? []).length, clubesAtivos: ativas(Mp.clubes ?? []).length,
    editoras: (Mp.editoras ?? []).length, editorasAtivas: ativas(Mp.editoras ?? []).length,
    obras: (Mp.obras ?? []).length, aConferir: registros.filter((x) => x.verificado_em && x.verificado_em < corte).length,
    verificadoAte: Mp.verificado_ate ?? null,
  };
}
export const aConferir = (x, geradoEm) => { const d = new Date(geradoEm); d.setFullYear(d.getFullYear() - 1); return !!x.verificado_em && x.verificado_em < d.toISOString().slice(0, 10); };

// ---------- módulo Eventos (RF-35, D41) ----------
// "hoje" é parâmetro (AAAA-MM-DD): o navegador passa a data local; os testes, uma data fixa (DB-10).
export const TIPOS_EVENTO = { festival: "Festival", feira: "Feira do livro", bienal: "Bienal", festa_literaria: "Festa literária", encontro: "Encontro", jornada: "Jornada", salao: "Salão do livro", outro: "Outro" };
export const SITUACOES_EVENTO = { realizada: "Realizada", prevista: "Prevista", cancelada: "Cancelada", adiada: "Adiada" };
// Situação vista hoje: prevista cuja data já passou fica "a conferir".
export const situacaoEvento = (e, hoje) => (e.situacao === "prevista" && e.fim < hoje ? "a_conferir" : e.situacao);
export function proximosEventos(edicoes, hoje, n = 12) {
  return edicoes.filter((e) => e.fim >= hoje && e.situacao !== "cancelada").sort((a, b) => a.inicio.localeCompare(b.inicio) || a.evento.localeCompare(b.evento)).slice(0, n);
}
export function filtrarEventos(J, f = {}) {
  const tipo = new Map(J.eventos.map((e) => [e.id, e.tipo]));
  return J.edicoes.filter((e) => (!f.tipo || tipo.get(e.evento) === f.tipo) && (!f.uf || J.municipios[e.municipio]?.[1] === f.uf)
    && (!f.ano || +e.inicio.slice(0, 4) === +f.ano) && (!f.sit || e.situacao === f.sit));
}
export function resumoEventos(J, hoje) {
  const ufs = new Set(J.edicoes.map((e) => J.municipios[e.municipio]?.[1]).filter(Boolean));
  return { eventos: J.eventos.length, edicoes: J.edicoes.length, ufs: ufs.size, proximos: J.edicoes.filter((e) => e.fim >= hoje && e.situacao !== "cancelada").length,
    aConferir: J.edicoes.filter((e) => situacaoEvento(e, hoje) === "a_conferir").length, verificadoAte: J.verificado_ate ?? null,
    anos: [...new Set(J.edicoes.map((e) => +e.inicio.slice(0, 4)))].sort((a, b) => a - b) };
}
export function eventosDeTexto(texto, anoPadrao) {
  const q = new URLSearchParams(texto ?? "");
  return { tipo: TIPOS_EVENTO[q.get("tipo")] ? q.get("tipo") : "", uf: /^[A-Z]{2}$/.test(q.get("uf") ?? "") ? q.get("uf") : "",
    ano: +q.get("ano") || anoPadrao, sit: SITUACOES_EVENTO[q.get("sit")] ? q.get("sit") : "" };
}
export function eventosParaTexto(f, anoPadrao) {
  const q = new URLSearchParams();
  for (const k of ["tipo", "uf", "sit"]) if (f[k]) q.set(k, f[k]);
  if (f.ano && f.ano !== anoPadrao) q.set("ano", f.ano);
  return q.toString();
}

// ---------- módulo Concursos literários (RF-43, D59) ----------
// "hoje" é parâmetro (AAAA-MM-DD). O prazo vale até o fim do dia em Brasília, onde quer que a pessoa esteja (CA-43.5).
export const GENEROS_CONCURSO = { conto: "Conto", cronica: "Crônica", poesia: "Poesia", trova: "Trova", haicai: "Haicai", romance: "Romance", novela: "Novela", dramaturgia: "Dramaturgia",
  infantil: "Infantil", juvenil: "Juvenil", ensaio: "Ensaio", cordel: "Cordel", carta: "Carta", microconto: "Microconto", quadrinhos: "Quadrinhos", outro: "Outro" };
export const TIPOS_ORGANIZADOR = { prefeitura: "Prefeitura ou órgão municipal", estado: "Órgão estadual", uniao: "Órgão federal", academia: "Academia de letras", universidade: "Universidade ou instituto",
  empresa: "Editora ou empresa", associacao: "Associação ou coletivo", outro: "Outro" };
export const SITUACOES_CONCURSO = { aberta: "Inscrições abertas", abre: "Vai abrir", encerrada: "Encerradas", suspensa: "Suspenso", cancelada: "Cancelado" };
export const FORMAS_CONCURSO = { online: "pela internet", email: "por e-mail", correio: "pelos Correios", presencial: "em mãos" };
export const hojeBrasilia = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
export const situacaoConcurso = (e, hoje) => (e.situacao !== "anunciada" ? e.situacao : e.fim < hoje ? "encerrada" : e.inicio > hoje ? "abre" : "aberta");
export const diasAte = (fim, hoje) => Math.round((Date.parse(fim) - Date.parse(hoje)) / 864e5);
// Campo não informado não elimina a edição por UF nem idade (a pessoa confere no edital); "gratuito" e "em dinheiro" exigem que o edital diga (CA-43.3).
export function filtrarConcursos(J, f = {}, hoje) {
  return J.edicoes.filter((e) => (!f.genero || e.generos?.includes(f.genero)) && (!f.uf || !e.ufs || e.ufs.includes(f.uf))
    && (!f.idade || ((e.idade_min ?? 0) <= f.idade && (e.idade_max ?? 999) >= f.idade)) && (!f.gratis || e.taxa === 0) && (!f.dinheiro || e.dinheiro === true)
    && (!f.sit || situacaoConcurso(e, hoje) === f.sit) && (!f.ano || (e.inicio ?? e.fim).slice(0, 4) <= f.ano && e.fim.slice(0, 4) >= f.ano));
}
export function resumoConcursos(edicoes, hoje) {
  const premios = edicoes.map((e) => e.premio_maior).filter(Boolean).sort((a, b) => a - b), m = premios.length >> 1;
  const conta = (fn) => edicoes.filter(fn).length;
  return { concursos: new Set(edicoes.map((e) => e.concurso)).size, edicoes: edicoes.length, abertas: conta((e) => situacaoConcurso(e, hoje) === "aberta"),
    gratuitas: conta((e) => e.taxa === 0), comTaxa: conta((e) => e.taxa != null), dinheiro: conta((e) => e.dinheiro === true), comDinheiro: conta((e) => e.dinheiro != null),
    mediana: premios.length ? (premios.length % 2 ? premios[m] : (premios[m - 1] + premios[m]) / 2) : null, comValor: premios.length };
}
export function concursosDeTexto(texto) {
  const q = new URLSearchParams(texto ?? ""), idade = Math.trunc(+q.get("idade"));
  return { genero: GENEROS_CONCURSO[q.get("genero")] ? q.get("genero") : "", uf: /^[A-Z]{2}$/.test(q.get("uf") ?? "") ? q.get("uf") : "", idade: idade > 0 && idade < 121 ? idade : "",
    gratis: q.get("gratis") === "1", dinheiro: q.get("dinheiro") === "1", sit: SITUACOES_CONCURSO[q.get("sit")] ? q.get("sit") : "" };
}
export function concursosParaTexto(f) {
  const q = new URLSearchParams();
  for (const k of ["genero", "uf", "idade", "sit"]) if (f[k]) q.set(k, f[k]);
  for (const k of ["gratis", "dinheiro"]) if (f[k]) q.set(k, "1");
  return q.toString();
}
// Lembrete de prazo (CA-43.9): evento de dia inteiro no último dia, com alarme 3 dias antes. Linha dobrada em 60 caracteres: com acentos, cabe nos 75 bytes do formato.
export function icsConcurso(nome, e, url, agora = new Date()) {
  const txt = (t) => String(t).replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n"), dia = (d) => d.replaceAll("-", "");
  const seguinte = new Date(Date.parse(e.fim) + 864e5).toISOString().slice(0, 10);
  const linhas = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Literadados//Concursos//PT-BR", "BEGIN:VEVENT", `UID:${e.concurso}-${e.fim}@literadados`,
    `DTSTAMP:${agora.toISOString().replace(/[-:]|\.\d+/g, "")}`, `DTSTART;VALUE=DATE:${dia(e.fim)}`, `DTEND;VALUE=DATE:${dia(seguinte)}`,
    `SUMMARY:${txt(`Último dia: ${nome}`)}`, `DESCRIPTION:${txt(`Confira o edital antes de se inscrever: ${e.edital ?? e.fonte}`)}`, `URL:${url}`,
    "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${txt(`Faltam 3 dias: ${nome}`)}`, "TRIGGER:-P3D", "END:VALARM", "END:VEVENT", "END:VCALENDAR"];
  return `${linhas.map((l) => l.match(/.{1,60}/gu).join("\r\n ")).join("\r\n")}\r\n`;
}

// ---------- módulo Clubes do livro (RF-45, D61) ----------
export const FORMATOS_CLUBE = { presencial: "Presencial", online: "On-line", hibrido: "Híbrido", nao_informado: "Formato não informado" };
export const ORGS_CLUBE = { biblioteca: "Biblioteca", livraria: "Livraria", sesc: "Sesc", universidade: "Universidade", rede: "Rede de clubes", editora: "Editora", centro_cultural: "Centro cultural", poder_publico: "Órgão público",
  outro: "Outra instituição", independente: "Independente" };
export const LOCAIS_CLUBE = { livraria: "Em livraria", biblioteca: "Em biblioteca", cafe: "Em café ou bar", espaco_publico: "Em espaço público", casa: "Em casa (endereço não publicado)", online: "On-line", nao_informado: "Local não informado" };
// Vazio nunca vira gratuito (CA-45.3).
export const custoClube = (c) => (c.gratuito == null ? "Custo não informado" : c.gratuito ? "Gratuito" : "Pago");
// {aqui, online}: com um lugar escolhido (UF, município ou cidade na busca), os on-line de fora que aceitam gente nova vão num grupo separado (CA-45.6).
export function filtrarClubes(J, f = {}) {
  const lug = (c) => J.lugares[c.municipio] ?? [], q = normalizar(f.q);
  const base = J.clubes.filter((c) => (!f.formato || c.formato === f.formato) && (!f.org || (f.org === "rede" ? c.organizacao_tipo === "rede" || !!c.rede : c.organizacao_tipo === f.org)) && (!f.gratis || c.gratuito === true));
  const aqui = base.filter((c) => (!f.uf || lug(c)[1] === f.uf) && (!f.mun || c.municipio === f.mun) && (!q || normalizar([c.nome, c.foco, c.organizacao, c.publico, c.bairro, ...lug(c)].join(" ")).includes(q)));
  const lugar = f.uf || f.mun || (q && Object.values(J.lugares).some(([n]) => normalizar(n).includes(q)));
  return { aqui, online: lugar ? base.filter((c) => c.formato === "online" && c.situacao === "ativa" && c.aberto !== false && !aqui.includes(c)) : [] };
}
export function resumoClubes(cs) {
  const conta = (fn) => cs.filter(fn).length;
  return { clubes: cs.length, cidades: new Set(cs.map((c) => c.municipio).filter(Boolean)).size, presenciais: conta((c) => c.formato === "presencial"), online: conta((c) => c.formato === "online"), hibridos: conta((c) => c.formato === "hibrido"),
    gratuitos: conta((c) => c.gratuito === true), comCusto: conta((c) => c.gratuito != null), independentes: conta((c) => c.organizacao_tipo === "independente"), rede: conta((c) => c.rede === "leia-mulheres") };
}
export function clubesDeTexto(texto, J) {
  const q = new URLSearchParams(texto ?? ""), mun = J.lugares[q.get("mun")] ? q.get("mun") : "", uf = mun ? J.lugares[mun][1] : J.ufs[q.get("uf")] ? q.get("uf") : "";
  return { q: (q.get("q") ?? "").trim().slice(0, 80), uf, mun, formato: FORMATOS_CLUBE[q.get("formato")] ? q.get("formato") : "", org: ORGS_CLUBE[q.get("org")] ? q.get("org") : "", gratis: q.get("gratis") === "1" };
}
export function clubesParaTexto(f) {
  const q = new URLSearchParams();
  for (const k of ["q", "uf", "mun", "formato", "org"]) if (f[k] && !(k === "uf" && f.mun)) q.set(k, f[k]);
  if (f.gratis) q.set("gratis", "1");
  return q.toString();
}

// ---------- módulo Editoras (RF-38, D49) ----------
export const ORIGENS_EDITORA = { premio: "Com obra indicada a prêmio", mapa: "Mapeadas em Florianópolis", wikidata: "Só no Wikidata" };
export const SEM_SEDE = "sem";  // valor do filtro de UF para editora sem estado informado
export function filtrarEditoras(J, f = {}) {
  const q = normalizar(f.q);
  return J.editoras.filter((e) => (!q || normalizar(e.nome).includes(q)) && (!f.uf || (f.uf === SEM_SEDE ? !e.uf : e.uf === f.uf))
    && (!f.cidade || e.mun === f.cidade) && (!f.grupo || e.grupo === f.grupo)
    && (!f.origem || (f.origem === "premio" ? e.ind > 0 : f.origem === "mapa" ? !!e.mapa : !e.id)));
}
// Fundação vem do item do Wikidata: a editora que a base tem com duas grafias conta uma vez só.
const fundacoes = (eds) => [...new Map(eds.filter((e) => e.ini != null).map((e) => [e.wd, e.ini])).values()];
export function resumoCadastro(eds) {
  const comUf = eds.filter((e) => e.uf), anos = fundacoes(eds);
  return { n: eds.length, premio: eds.filter((e) => e.ind > 0).length, comUf: comUf.length, ufs: new Set(comUf.map((e) => e.uf)).size,
    cidades: new Set(eds.map((e) => e.mun).filter(Boolean)).size, eixo: comUf.filter((e) => e.uf === "SP" || e.uf === "RJ").length,
    comAno: anos.length, anoMediano: anos.length ? Math.round(mediana(anos)) : null };
}
// Décadas sem fundação entram com zero: o buraco na história é parte do dado.
export function decadasEditoras(eds) {
  const por = contar(fundacoes(eds), (a) => Math.floor(a / 10) * 10), ds = [...por.keys()];
  if (!ds.length) return [];
  const out = [];
  for (let d = Math.min(...ds); d <= Math.max(...ds); d += 10) out.push({ decada: d, n: por.get(d) ?? 0 });
  return out;
}
export function gruposEditoras(eds) {
  return [...groupBy(eds.filter((e) => e.grupo), (e) => e.grupo)]
    .map(([grupo, xs]) => ({ grupo, selos: xs.length, ind: xs.reduce((s, e) => s + (e.ind ?? 0), 0), pre: xs.reduce((s, e) => s + (e.pre ?? 0), 0) }))
    .sort((a, b) => b.selos - a.selos || b.ind - a.ind || a.grupo.localeCompare(b.grupo, "pt-BR"));
}
export function editorasDeTexto(texto, J) {
  const q = new URLSearchParams(texto ?? ""), uf = q.get("uf") ?? "", cidade = q.get("cidade") ?? "", grupo = q.get("grupo") ?? "", origem = q.get("origem") ?? "";
  return { q: (q.get("q") ?? "").slice(0, 80), uf: uf === SEM_SEDE || J.editoras.some((e) => e.uf === uf) ? uf : "", cidade: J.municipios[cidade] ? cidade : "",
    grupo: J.editoras.some((e) => e.grupo && e.grupo === grupo) ? grupo : "", origem: ORIGENS_EDITORA[origem] ? origem : "" };
}
export function editorasParaTexto(f) {
  const q = new URLSearchParams();
  for (const k of ["q", "uf", "cidade", "grupo", "origem"]) if (f[k]) q.set(k, f[k]);
  return q.toString();
}

// ---------- módulo Livrarias (RF-40, D52) ----------
export const TIPOS_LIVRARIA = { geral: "Livraria", sebo: "Sebo", especializada: "Livraria especializada", cafe_livraria: "Café-livraria", online: "Livraria on-line" };
export const SITUACOES_LIVRARIA = { ativa: "Ativa", encerrada: "Encerrada", incerta: "Situação incerta" };
export const REDES_LIVRARIA = { sim: "De rede", nao: "Independente" };
export const COBERTURA_CIDADE = { conferida: "Conferida", parcial: "Parcial", nao: "Ainda não conferida" };
const situacaoLiv = (l) => l.sit ?? "ativa";  // livrarias.json omite a situação ativa
export function filtrarLivrarias(J, f = {}) {
  const q = normalizar(f.q);
  return J.livrarias.filter((l) => (!q || normalizar(`${l.nome} ${l.bairro ?? ""}`).includes(q)) && (!f.uf || J.municipios[l.mun]?.uf === f.uf) && (!f.cidade || l.mun === f.cidade)
    && (!f.tipo || l.tipo === f.tipo) && (!f.rede || !!l.rede === (f.rede === "sim")) && (!f.sit || situacaoLiv(l) === f.sit));
}
// Estado de cobertura de um município (CA-40.2): sem registro é "ainda não conferida", nunca zero.
export const coberturaCidade = (J, mun) => (J.municipios[mun]?.conf ? "conferida" : J.municipios[mun] ? "parcial" : "nao");
// Aviso do cadastro (CA-40.5): as cidades percorridas por inteiro e o que há nas demais, sem número escrito à mão. `capitais` vem do build: percorridas = as 27 capitais.
export function avisoCadastro(J) {
  const nomes = [...new Set(J.livrarias.map((l) => l.mun))].filter((m) => coberturaCidade(J, m) === "conferida").map((m) => J.municipios[m].nome).sort((a, b) => a.localeCompare(b, "pt"));
  const fora = J.livrarias.filter((l) => coberturaCidade(J, l.mun) !== "conferida"), rede = fora.filter((l) => l.rede).length;
  const n = new Set(fora.map((l) => l.mun)).size, ind = fora.length - rede, outra = nomes.length ? "outra" : "";
  const onde = J.capitais ? "As 27 capitais foram percorridas por inteiro. "
    : nomes.length ? `${nomes.length === 1 ? "Uma cidade foi percorrida" : `${nomes.length} cidades foram percorridas`} por inteiro: ${new Intl.ListFormat("pt-BR").format(nomes)}. ` : "";
  const demais = !n ? "" : `Em ${n === 1 ? `${outra || "uma"} cidade` : `${outra && "outras "}${n} cidades`}, `
    + (ind ? `a cobertura é parcial: ${rede || "nenhuma"} de rede e ${ind} independente${ind > 1 ? "s" : ""}. ` : `o cadastro só tem lojas de rede por enquanto: ${rede === 1 ? "é uma" : `são ${rede}`}. `);
  return `${onde}${demais}No resto do país, as livrarias ainda não foram conferidas.`;
}
export function resumoLivrarias(J, ls) {
  const ativas = ls.filter((l) => situacaoLiv(l) === "ativa"), muns = new Set(ls.map((l) => l.mun));
  return { n: ls.length, ativas: ativas.length, rede: ativas.filter((l) => l.rede).length, independentes: ativas.filter((l) => !l.rede).length, sebos: ativas.filter((l) => l.tipo === "sebo").length,
    cidades: muns.size, ufs: new Set([...muns].map((m) => J.municipios[m].uf)).size, conferidas: [...muns].filter((m) => coberturaCidade(J, m) === "conferida").length };
}
// Aberturas e baixas por ano, de uma UF ou do Brasil (soma das UFs); as baixas em massa da Receita ficam à parte (CA-40.3).
export function serieCnpjLivrarias(J, uf = "") {
  const por = new Map();
  for (const [u, linhas] of Object.entries(J.cnpj_ano ?? {})) if (!uf || u === uf) for (const [ano, ab, ba, lote] of linhas) {
    const l = por.get(ano) ?? { ano, aberturas: 0, baixas: 0, lote: 0 };
    l.aberturas += ab; l.baixas += ba; l.lote += lote; por.set(ano, l);
  }
  return [...por.values()].sort((a, b) => a.ano - b.ano);
}
export function livrariasDeTexto(texto, J) {
  const q = new URLSearchParams(texto ?? ""), v = (k) => q.get(k) ?? "", uf = v("uf"), cidade = v("cidade"), ufOk = Object.values(J.municipios).some((m) => m.uf === uf) || !!J.cnpj?.ufs[uf];
  const mun = Object.hasOwn(J.municipios, cidade) ? J.municipios[cidade] : null, naLista = (o, k) => (Object.hasOwn(o, k) ? k : "");
  return { q: v("q").slice(0, 80), uf: mun ? mun.uf : ufOk && uf !== "BR" ? uf : "", cidade: mun ? cidade : "",
    tipo: naLista(TIPOS_LIVRARIA, v("tipo")), rede: naLista(REDES_LIVRARIA, v("rede")), sit: naLista(SITUACOES_LIVRARIA, v("sit")) };
}
export function livrariasParaTexto(f) {
  const q = new URLSearchParams();
  for (const k of ["q", "uf", "cidade", "tipo", "rede", "sit"]) if (f[k]) q.set(k, f[k]);
  return q.toString();
}

// ---------- Livros: catálogo das obras da base (RF-39, D50) ----------
// livros.json guarda as obras em listas (build.exportar_livros); aqui viram objetos. Sem ano de publicação, vale o da 1ª indicação,
// marcado (anoIndicacao), CA-39.4. Ano sem fonte e não marcado = ano da lista do prêmio.
export function expandirObras(J) {
  return J.obras.map(([id, t, ano, af, ed, aut, pr, fl]) => {
    const p = pr.map(([i, a, c, col]) => ({ premio: J.premios[i][0], premio_nome: J.premios[i][1], ano: a, categoria: J.categorias[c], colocacao: col }));
    const anoInd = p.length ? Math.min(...p.map((x) => x.ano)) : null;
    return { id, t, ano: ano ?? anoInd, anoIndicacao: ano == null && anoInd != null, af, ed, aut, pr: p, fl: !!fl };
  });
}
// Fonte do ano coletado (DB-16): [nome, página].
export const fonteAno = (af) => (!af ? null : af.startsWith("ol:") ? ["Open Library", `https://openlibrary.org/works/${af.slice(3)}`]
  : af.startsWith("gb:") ? ["Google Books", `https://books.google.com/books?id=${af.slice(3)}`] : af.startsWith("bau:") ? ["BAU", `https://bau.kafka.com.br/livros/${af.slice(4)}`] : ["fonte", af]);
export const VAZIO_OBRAS = { q: "", ano: "", ed: "", uf: "", pr: "", cat: "" };
export function filtrarObras(J, obras, f = {}) {
  const q = normalizar(f.q), ano = f.ano ? +f.ano : null, uf = (o) => J.editoras[o.ed]?.[2];
  return obras.filter((o) => (!q || normalizar(o.t).includes(q) || o.aut.some((p) => normalizar(J.pessoas[p]?.[0]).includes(q)))
    && (ano == null || o.ano === ano) && (!f.ed || o.ed === f.ed) && (!f.uf || (f.uf === SEM_SEDE ? !uf(o) : uf(o) === f.uf))
    && (!f.pr && !f.cat || o.pr.some((p) => (!f.pr || p.premio === f.pr) && (!f.cat || p.categoria === f.cat))));
}
// Indicadores e séries do catálogo (CA-39.5), cada um com o seu n. Pessoas contam uma vez, mesmo com várias obras.
export function resumoObras(J, obras) {
  const lista = (m) => [...m].map(([k, n]) => ({ k, n })).sort((a, b) => b.n - a.n || String(a.k).localeCompare(String(b.k), "pt-BR"));
  const pes = [...new Set(obras.flatMap((o) => o.aut))].map((p) => J.pessoas[p]).filter(Boolean);
  const comEd = obras.filter((o) => J.editoras[o.ed]), comUf = comEd.filter((o) => J.editoras[o.ed][2]);
  const comNasc = pes.filter((p) => p[3]);
  return {
    n: obras.length, pessoas: pes.length, editoras: distintos(comEd, (o) => o.ed), comEditora: comEd.length,
    deGrupo: comEd.filter((o) => J.editoras[o.ed][1]).length,
    comAnoPub: obras.filter((o) => o.ano != null && !o.anoIndicacao).length, anoIndicacao: obras.filter((o) => o.anoIndicacao).length,
    anos: lista(contar(obras.filter((o) => o.ano != null), (o) => o.ano)).sort((a, b) => a.k - b.k),
    ufs: lista(contar(comUf, (o) => J.editoras[o.ed][2])), comUf: comUf.length,
    grupos: lista(contar(comEd.filter((o) => J.editoras[o.ed][1]), (o) => J.editoras[o.ed][1])),
    genero: ORDEM.genero.map((g) => ({ k: g, n: pes.filter((p) => p[1] === g).length, atribuido: pes.filter((p) => p[1] === g && p[2]).length })).filter((x) => x.n),
    regioes: ORDEM.regiao.slice(0, -1).map((r) => ({ k: r, n: comNasc.filter((p) => J.regioes[p[3]] === r).length })).filter((x) => x.n),
    comNascimento: comNasc.length,
  };
}
export function obrasDeTexto(texto, J) {
  const q = new URLSearchParams(texto ?? ""), v = (k) => q.get(k) ?? "";
  const ufs = new Set(Object.values(J.editoras).map((e) => e[2]).filter(Boolean));
  return { q: v("q").slice(0, 80), ano: /^\d{4}$/.test(v("ano")) ? v("ano") : "", ed: J.editoras[v("ed")] ? v("ed") : "",
    uf: v("uf") === SEM_SEDE || ufs.has(v("uf")) ? v("uf") : "", pr: J.premios.some((p) => p[0] === v("pr")) ? v("pr") : "",
    cat: J.categorias.includes(v("cat")) ? v("cat") : "" };
}
export function obrasParaTexto(f) {
  const q = new URLSearchParams();
  for (const k of Object.keys(VAZIO_OBRAS)) if (f[k]) q.set(k, f[k]);
  return q.toString();
}

// ---------- perfil de município em qualquer página (RF-41, D53) ----------
// Código IBGE de um endereço de perfil (#/municipio/<código> ou o antigo #/cidade/<código>); null se não for um.
// Endereço de um perfil → { pagina, mapa, tipo, chave }, ou null (RF-44). O site no ar tira o ".html"; a página estática de um
// registro (/pessoas/<id>/) vale como o perfil dele no painel.
const MAPA_PADRAO = "4205407";
const TIPOS_PERFIL = { premios: "pessoa|obra|editora|uf|regiao|edicao", mapeamento: "pessoa|obra|editora|livraria|clube", leitura: "uf", eventos: "evento", concursos: "concurso",
  clubes: "clube", livrarias: "livraria", editoras: "editora" };
const ESTATICAS = [[/^\/pessoas\/([^/]+)\/$/, "premios", "pessoa"], [/^\/editoras\/([^/]+)\/$/, "premios", "editora"], [/^\/estados\/([A-Z]{2})\/$/, "premios", "uf"],
  [/^\/premios\/([^/]+\/\d{4})\/$/, "premios", "edicao"], [/^\/eventos\/([^/]+)\/$/, "eventos", "evento"], [/^\/concursos\/([^/]+)\/$/, "concursos", "concurso"],
  [/^\/clubes\/([^/]+)\/$/, "clubes", "clube"], [/^\/livrarias\/[^/]+\/[^/]+\/([^/]+)\/$/, "livrarias", "livraria"],
  ...["pessoa", "livraria", "clube"].map((t) => [new RegExp(`^/mapeamento/[^/]+/${t}s/([^/]+)/$`), "mapeamento", t])];
export function rotaDePerfil(url) {
  const mapa = url.searchParams.get("m") || MAPA_PADRAO, p = /^\/(\w+)(?:\.html)?$/.exec(url.pathname)?.[1];
  const h = Object.hasOwn(TIPOS_PERFIL, p ?? "") && new RegExp(`^#/(${TIPOS_PERFIL[p]})/(.+)$`).exec(url.hash);
  if (h) return { pagina: p, mapa, tipo: h[1], chave: decodeURIComponent(h[2]) };
  for (const [rx, pagina, tipo] of ESTATICAS) { const m = rx.exec(url.pathname); if (m) return { pagina, mapa, tipo, chave: decodeURIComponent(m[1]) }; }
  const bau = url.pathname === "/pessoas/" && /^#\/bau\/(.+)$/.exec(url.hash); // piloto dos autores do BAU (CA-48.8)
  if (bau) return { pagina: "pessoas", mapa, tipo: "bau", chave: decodeURIComponent(bau[1]) };
  return null;
}
export const mesmoPerfil = (a, b) => !!a && !!b && a.pagina === b.pagina && a.tipo === b.tipo && a.chave === b.chave;
export const enderecoDePerfil = ({ pagina, mapa = MAPA_PADRAO, tipo, chave }) =>
  `/${pagina}${pagina === "pessoas" ? "/" : ".html"}${mapa === MAPA_PADRAO ? "" : `?m=${mapa}`}#/${tipo}/${encodeURIComponent(chave).replaceAll("%2F", "/")}`;
// Onde está o perfil de uma linha de editoras.json: nos prêmios, no mapeamento ou só no cadastro (sem `id`, vale o item do Wikidata).
export const enderecoDeEditora = (e) => enderecoDePerfil({ pagina: e.ind ? "premios" : e.mapa ? "mapeamento" : "editoras", tipo: "editora", chave: e.id ?? e.wd });
export const codigoMunicipio = (href) => /#\/(?:municipio|cidade)\/(\d{7})$/.exec(href ?? "")?.[1] ?? null;
// Os dois primeiros dígitos do código do IBGE são a UF.
const UF_IBGE = { 11: "RO", 12: "AC", 13: "AM", 14: "RR", 15: "PA", 16: "AP", 17: "TO", 21: "MA", 22: "PI", 23: "CE", 24: "RN", 25: "PB", 26: "PE", 27: "AL", 28: "SE", 29: "BA",
  31: "MG", 32: "ES", 33: "RJ", 35: "SP", 41: "PR", 42: "SC", 43: "RS", 50: "MS", 51: "MT", 52: "GO", 53: "DF" };
export const ufDoMunicipio = (cod) => UF_IBGE[String(cod).slice(0, 2)] ?? null;
// Registros dos módulos num município. Evento conta pela sede ou por ter tido edição ali; editora, da mais indicada para a menos.
export function registrosDoMunicipio(cod, { L, E, V, K, B }) {
  const nome = (a, b) => a.nome.localeCompare(b.nome, "pt-BR");
  const comEdicao = new Set((V?.edicoes ?? []).filter((e) => e.municipio === cod).map((e) => e.evento));
  return { livrarias: (L?.livrarias ?? []).filter((l) => l.mun === cod).sort(nome),
    editoras: (E?.editoras ?? []).filter((e) => e.mun === cod).sort((a, b) => (b.ind ?? 0) - (a.ind ?? 0) || nome(a, b)),
    eventos: (V?.eventos ?? []).filter((e) => e.municipio === cod || comEdicao.has(e.id)).sort(nome),
    concursos: (K?.concursos ?? []).filter((c) => c.municipio === cod).sort(nome),
    clubes: (B?.clubes ?? []).filter((c) => c.municipio === cod && c.situacao === "ativa").sort(nome) };
}
