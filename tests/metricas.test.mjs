// Testes das agregações do painel (spec CA-03.1, 05.1, 06.2, 09.2). Rodar: node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import * as M from "../web/metricas.js";

// Dados fictícios controlados: 2 edições, 2 categorias.
const L = (o) => ({
  papel: "autor", raca: "sem_declaracao", negra: false, regiao_nascimento: "Sudeste", uf_nascimento: "SP",
  lista_curta: null, premiada: false, vencedora: false, editora: "Ed A", grupo_editorial: null, uf_editora: "SP", ...o,
});
const linhas = [
  L({ ano: 2016, categoria: "Romance", nome_original: "Romance", obra_id: "o1", pessoa_id: "a", genero: "mulher", raca: "preta", negra: true, regiao_nascimento: "Nordeste", uf_nascimento: "BA" }),
  L({ ano: 2016, categoria: "Romance", nome_original: "Romance", obra_id: "o2", pessoa_id: "b", genero: "homem", premiada: true, vencedora: true, editora: "Ed B", grupo_editorial: "G1" }),
  L({ ano: 2016, categoria: "Poesia", nome_original: "Poesia", obra_id: "o3", pessoa_id: "c", genero: "mulher", premiada: true }),
  L({ ano: 2023, categoria: "Poesia", nome_original: "Poesia", obra_id: "o4", pessoa_id: "a", genero: "mulher", raca: "preta", negra: true, regiao_nascimento: "Nordeste", uf_nascimento: "BA", lista_curta: 1, premiada: true, vencedora: true }),
  L({ ano: 2023, categoria: "Poesia", nome_original: "Poesia", obra_id: "o5", pessoa_id: "d", genero: "homem", lista_curta: 0, uf_nascimento: "EX", regiao_nascimento: "Exterior" }),
  L({ ano: 2023, categoria: "Poesia", nome_original: "Poesia", obra_id: "o4", pessoa_id: "i", genero: "homem", papel: "ilustrador" }),
];

test("filtrar por papel, ano e categoria", () => {
  assert.equal(M.filtrar(linhas).length, 5);
  assert.equal(M.filtrar(linhas, { papel: "todos" }).length, 6);
  assert.equal(M.filtrar(linhas, { anoIni: 2023 }).length, 2);
  assert.equal(M.filtrar(linhas, { categorias: ["Romance"] }).length, 2);
});

test("filtrar nunca inclui organizadores (CA-01.5)", () => {
  const comOrg = [...linhas, L({ ano: 2016, categoria: "Romance", nome_original: "Romance", obra_id: "o1", pessoa_id: "org", genero: "mulher", papel: "organizador" })];
  assert.ok(!M.filtrar(comOrg).some((l) => l.papel === "organizador"));
  assert.ok(!M.filtrar(comOrg, { papel: "todos" }).some((l) => l.papel === "organizador"));
  assert.equal(M.filtrar(comOrg, { papel: "todos" }).length, 6); // autores e ilustradores
});

test("kpis contam pessoas distintas e tratam negros como piso", () => {
  const k = M.kpis(M.filtrar(linhas));
  assert.equal(k.pessoas, 4);
  assert.equal(k.indicacoes, 5);
  assert.equal(k.obras, 5);
  assert.equal(k.mulheres, 2);
  assert.equal(k.pctMulheres, 50);
  assert.equal(k.negras, 1);
  assert.equal(k.pctNegrasPiso, 25);
  assert.equal(k.pctCoberturaRaca, 25);
  assert.equal(k.buscaParcial, 4); // nenhuma linha de teste marca busca completa
  assert.equal(k.ufs, 2); // BA, SP (EX não conta)
  assert.equal(k.editoras, 2);
});

test("composição por edição soma 100%", () => {
  const c = M.composicao(M.filtrar(linhas), "genero");
  for (const ano of [2016, 2023]) {
    const soma = c.filter((x) => x.ano === ano).reduce((s, x) => s + x.pct, 0);
    assert.ok(Math.abs(soma - 100) < 1e-9);
  }
});

test("funil por etapa e maior queda", () => {
  const f = M.funil(M.filtrar(linhas), "genero");
  const v = (etapa, g) => f.find((x) => x.etapa === etapa && x.grupo === g);
  assert.equal(v("lista", "mulher").pct, 60); // 3 de 5 participações
  assert.equal(v("finalista", "mulher").n, 1); // só 2023 tem 2ª lista
  assert.equal(v("finalista", "mulher").total, 1);
  assert.equal(v("vencedora", "mulher").pct, 50); // a (2023) e b (2016)
  const q = M.maiorQueda(f);
  assert.equal(q.grupo, "mulher");
  assert.equal(q.queda, 10);
  const comFaltante = [...f, { etapa: "lista", grupo: "nao_identificado", n: 1, pct: 90 }, { etapa: "vencedora", grupo: "nao_identificado", n: 0, pct: 0 }];
  assert.equal(M.maiorQueda(comFaltante).grupo, "mulher"); // dado faltante não vira manchete
});

test("Duncan: 0 quando distribuições iguais, 1 quando segregação total", () => {
  const igual = [L({ categoria: "A", genero: "mulher" }), L({ categoria: "A", genero: "homem" }), L({ categoria: "B", genero: "mulher" }), L({ categoria: "B", genero: "homem" })];
  assert.equal(M.duncan(igual).D, 0);
  const total = [L({ categoria: "A", genero: "mulher" }), L({ categoria: "B", genero: "homem" })];
  assert.equal(M.duncan(total).D, 1);
  assert.equal(M.duncan([L({ categoria: "A", genero: "mulher" })]).D, null);
  assert.equal(M.duncan([...total, L({ categoria: "Livro do Ano", genero: "mulher" })]).D, 1); // Livro do Ano fora
});

test("grupos editoriais vs independentes por etapa", () => {
  const g = M.gruposEditoriais(M.filtrar(linhas));
  const v = (etapa, tipo) => g.find((x) => x.etapa === etapa && x.tipo === tipo);
  assert.equal(v("Lista", "Grupos editoriais").n, 1);
  assert.equal(v("Lista", "Independentes").n, 4);
  assert.equal(v("Premiadas", "Grupos editoriais").pct, 100 / 3);
});

test("editoras contam obras, não pessoas (ilustrador não duplica)", () => {
  const e = M.editoras(linhas);
  assert.deepEqual(e.map((x) => [x.editora, x.total, x.premiadas]), [["Ed A", 4, 2], ["Ed B", 1, 1]]);
});

test("porUF calcula por milhão", () => {
  const ufs = [{ uf: "BA", nome: "Bahia", regiao: "Nordeste", populacao_2022: 2_000_000 }, { uf: "SP", nome: "São Paulo", regiao: "Sudeste", populacao_2022: null }, { uf: "EX", nome: "Exterior", regiao: "Exterior" }];
  const u = M.porUF(M.filtrar(linhas), ufs);
  assert.equal(u.length, 2);
  assert.equal(u.find((x) => x.uf === "BA").porMilhao, 0.5);
  assert.equal(u.find((x) => x.uf === "SP").porMilhao, null);
});

test("júri compara perfis por edição", () => {
  const pessoas = [{ id: "a", genero: "mulher", raca: "preta", uf_nascimento: "BA" }, { id: "d", genero: "homem", raca: "sem_declaracao", uf_nascimento: "EX" },
    { id: "j1", genero: "mulher", raca: "sem_declaracao", uf_nascimento: "SP" }, { id: "j2", genero: "mulher", raca: "parda", uf_nascimento: "PE" }];
  const ufs = [{ uf: "BA", regiao: "Nordeste" }, { uf: "SP", regiao: "Sudeste" }, { uf: "PE", regiao: "Nordeste" }, { uf: "EX", regiao: "Exterior" }];
  const j = M.juri(M.filtrar(linhas), [{ ano: 2023, pessoa_id: "j1" }, { ano: 2023, pessoa_id: "j2" }], pessoas, ufs);
  const v = (quem, ind) => j.find((x) => x.quem === quem && x.indicador === ind);
  assert.equal(v("Júri", "% mulheres").pct, 100);
  assert.equal(v("Júri", "% negras (piso)").pct, 50);
  assert.equal(v("Lista", "% mulheres").pct, 50);
  assert.equal(v("Vencedoras", "% negras (piso)").pct, 100);
});

test("mediana e sankey", () => {
  assert.equal(M.mediana([3, 1, 2]), 2);
  assert.equal(M.mediana([4, 1, 2, 3]), 2.5);
  assert.equal(M.mediana([]), null);
  const s = M.sankey(M.filtrar(linhas), [{ uf: "SP", regiao: "Sudeste" }]);
  const soma = (alvo) => s.links.filter((l) => l.target === alvo).reduce((a, l) => a + l.value, 0);
  assert.equal(soma("Premiada") + soma("Não premiada"), 5);
});

test("expandir remonta as linhas de v_participacao a partir do JSON compacto (CA-RNF-06.2)", () => {
  const D = {
    premios: [{ id: "jabuti", nome: "Prêmio Jabuti" }],
    edicoes: [{ ano: 2016, regime: "2010–2017 pódio" }],
    categorias: [{ ano: 2016, nome_original: "Contos e Crônicas", categoria: "Contos" }],
    obras: [{ id: "o1", titulo: "O1", ano_publicacao: 2015, editora_id: "ed" }, { id: "o2", titulo: "O2", ano_publicacao: null, editora_id: null }],
    editoras: [{ id: "ed", nome: "Ed", grupo: "G", uf_sede: "SP" }],
    pessoas: [
      { id: "a", nome: "A", genero: "mulher", raca: "preta", negra: true, raca_busca: "completa", uf_nascimento: "BA", ano_nascimento: 1960 },
      { id: "b", nome: "B", genero: "homem", raca: "sem_declaracao", negra: false, raca_busca: "parcial", uf_nascimento: null, ano_nascimento: null },
    ],
    ufs: [{ uf: "BA", regiao: "Nordeste" }],
    participacao: [
      { ano: 2016, nome_original: "Contos e Crônicas", obra_id: "o1", pessoa_id: "a", papel: "autor", lista_curta: null, colocacao: 1, premiada: true, vencedora: true },
      { ano: 2016, nome_original: "Contos e Crônicas", obra_id: "o2", pessoa_id: "b", papel: "autor", lista_curta: null, colocacao: null, premiada: false, vencedora: false },
    ],
  };
  const [a, b] = M.expandir(D);
  assert.deepEqual(Object.keys(a), ["premio", "premio_nome", "ano", "regime", "categoria", "nome_original", "obra_id", "titulo", "ano_publicacao", "editora",
    "grupo_editorial", "uf_editora", "pessoa_id", "nome", "papel", "genero", "genero_atribuido", "raca", "raca_busca", "negra", "uf_nascimento",
    "pais_nascimento", "regiao_nascimento", "idade_no_premio", "lista_curta", "colocacao", "premiada", "vencedora"]);
  assert.deepEqual([a.pais_nascimento, b.pais_nascimento], ["BR", null]); // UF brasileira = BR; sem UF = sem país (DA-3)
  assert.equal(a.categoria, "Contos");
  assert.deepEqual([a.premio, a.premio_nome], ["jabuti", "Prêmio Jabuti"]); // premio ausente no JSON = 1º de D.premios (D31)
  assert.equal(a.editora, "Ed");
  assert.equal(a.regiao_nascimento, "Nordeste");
  assert.equal(a.idade_no_premio, 56);
  assert.equal(a.negra, true);
  assert.equal(b.editora, null); // obra sem editora
  assert.equal(b.regiao_nascimento, null); // sem UF
  assert.equal(b.idade_no_premio, null); // sem ano de nascimento
});

// ---------- interface narrativa (CA-11.3, 16.2, 17.1, 17.2) ----------

test("historia calcula os números da narrativa a partir dos dados", () => {
  const h = M.historia(M.filtrar(linhas));
  assert.equal(h.pessoas, 4);
  assert.equal(h.edicoes, 2);
  assert.equal(h.genero.mulheres, 2);
  assert.equal(h.genero.pctMulheres, 50);
  assert.equal(h.genero.atribuido, 0);
  assert.equal(h.vencedoras.pessoas, 2); // a (2023) e b (2016)
  assert.equal(h.vencedoras.mulheres, 1);
  assert.equal(h.premiadas.pessoas, 3); // a, b, c
  assert.equal(h.raca.negras, 1);
  assert.equal(h.raca.pctNegras, 25);
  assert.equal(h.raca.negrasVencedoras, 1);
  assert.equal(h.regiao.comUF, 3); // d nasceu no exterior
  assert.equal(h.regiao.sudeste, 2);
  assert.equal(h.regiao.exterior, 1);
  assert.deepEqual(h.topUF, { uf: "SP", pessoas: 2 });
});

test("pontosHistoria: um ponto por pessoa com o melhor resultado", () => {
  const p = new Map(M.pontosHistoria(M.filtrar(linhas)).map((x) => [x.id, x]));
  assert.equal(p.size, 4);
  assert.equal(p.get("a").etapa, "vencedora");
  assert.equal(p.get("a").participacoes, 2);
  assert.equal(p.get("c").etapa, "premiada");
  assert.equal(p.get("d").etapa, "lista");
  assert.equal(p.get("a").raca, "negra");
});

test("porEdicao: composição da lista com n e total", () => {
  const e = M.porEdicao(M.filtrar(linhas));
  assert.deepEqual(e.map((x) => x.ano), [2016, 2023]);
  assert.equal(e[0].total, 3);
  assert.equal(e[0].mulheres, 2);
  assert.equal(e[1].pctNegras, 50);
  assert.equal(e[1].comUF, 1); // exterior fica fora da base de % Sudeste
  assert.equal(e[1].pctSudeste, 0);
});

test("vencedorasPorAno lista obras de 1º lugar com autoria", () => {
  const v = M.vencedorasPorAno(M.filtrar(linhas), ["Romance", "Poesia"]);
  assert.deepEqual(v.map((o) => `${o.ano} ${o.categoria} ${o.obra_id}`), ["2016 Romance o2", "2023 Poesia o4"]);
  assert.deepEqual(v[1].pessoas.map((p) => p.id), ["a"]);
});

test("avatar neutro: cor depende só do id; iniciais ignoram partículas", () => {
  assert.equal(M.corAvatar("conceicao-evaristo"), M.corAvatar("conceicao-evaristo"));
  assert.ok(M.corAvatar("x") >= 0 && M.corAvatar("x") < 360);
  assert.equal(M.corAvatar.length, 1); // não recebe atributos da pessoa
  assert.notEqual(M.corAvatar("a"), M.corAvatar("b"));
  assert.equal(M.iniciais("Conceição Evaristo"), "CE");
  assert.equal(M.iniciais("Rosa Amanda Strausz"), "RS");
  assert.equal(M.iniciais("Ignácio de Loyola Brandão"), "IB");
  assert.equal(M.iniciais("Ziraldo"), "Z");
  assert.equal(M.iniciais("Patrícia Melo (coautora de Mistério em Queluz)"), "PM");
});

test("gênero atribuído pelo nome é contado por pessoa (CA-11.4)", () => {
  const ls = linhas.map((l) => ({ ...l, genero_atribuido: l.pessoa_id === "a" || l.pessoa_id === "c" }));
  const L = M.filtrar(ls);
  assert.equal(M.kpis(L).generoAtribuido, 2); // a aparece em duas edições e conta uma vez
  assert.equal(M.historia(L).genero.atribuido, 2);
});

test("anel: n retratos que cabem na largura, sem sobreposição e fora do miolo (CA-11.5)", () => {
  for (const [n, W] of [[100, 1100], [100, 720], [100, 343], [50, 720], [7, 343], [1, 900], [0, 900]]) {
    const a = M.anel(n, W);
    assert.equal(a.pos.length, n);
    assert.ok(a.raio * 2 <= Math.max(260, W) || a.d === 18, `${n}/${W}: não cabe`);
    for (const p of a.pos) assert.ok(Math.hypot(p.x, p.y) - a.d / 2 >= a.miolo - 1e-9, "invade o miolo");
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++)
      assert.ok(Math.hypot(a.pos[i].x - a.pos[j].x, a.pos[i].y - a.pos[j].y) >= a.d, `${n}/${W}: ${i} e ${j} se sobrepõem`);
  }
  assert.ok(M.anel(100, 1100).d > M.anel(100, 343).d); // tela estreita encolhe os retratos
  assert.ok(M.anel(100, 720).miolo >= 720 * 0.24); // miolo largo para o resumo (CA-11.5)
});

test("filtro na URL: ida e volta, padrão vazio, lixo ignorado (CA-02.2)", () => {
  const ANOS = [2010, 2025], CATS = ["Romance", "Contos", "Poesia", "Livro do Ano"];
  const padrao = M.filtroDeTexto(null, ANOS, CATS);
  assert.deepEqual(padrao, { anoIni: 2010, anoFim: 2025, categorias: CATS, papel: "autor" });
  assert.equal(M.filtroParaTexto(padrao, ANOS, CATS), "");
  const f = { anoIni: 2015, anoFim: 2019, categorias: ["Poesia", "Livro do Ano"], papel: "todos" };
  const t = M.filtroParaTexto(f, ANOS, CATS);
  assert.equal(t, "2015-2019~Poesia,Livro do Ano~todos");
  assert.deepEqual(M.filtroDeTexto(t, ANOS, CATS), f);
  assert.equal(M.filtroParaTexto({ ...padrao, anoIni: 2019 }, ANOS, CATS), "2019-2025");
  assert.deepEqual(M.filtroDeTexto("1990-3000~Ficção Científica", ANOS, CATS), padrao); // fora do recorte volta ao padrão
  assert.deepEqual(M.filtroDeTexto("2020-2012", ANOS, CATS).anoFim, 2020); // fim nunca antes do início
});

// ---------- busca e perfis de lugar (RF-21, RF-22) ----------
const Dmini = {
  participacao: [
    { ano: 2016, nome_original: "Romance", categoria: "Romance", obra_id: "o1", titulo: "Ponciá Vicêncio", pessoa_id: "ce", nome: "Conceição Evaristo", papel: "autor" },
    { ano: 2019, nome_original: "Poesia", categoria: "Poesia", obra_id: "o2", titulo: "Conceição", pessoa_id: "jc", nome: "João Conceito", papel: "autor" },
    { ano: 2019, nome_original: "Poesia", categoria: "Poesia", obra_id: "o2", titulo: "Conceição", pessoa_id: "org", nome: "Organizadora", papel: "organizador" },
  ],
  pessoas: [{ id: "ce", nome: "Conceição Evaristo", uf_nascimento: "MG", ano_nascimento: 1946 }, { id: "jc", nome: "João Conceito" }, { id: "org", nome: "Organizadora" }],
  obras: [{ id: "o1", titulo: "Ponciá Vicêncio", editora_id: "e1" }, { id: "o2", titulo: "Conceição", editora_id: "e1" }],
  editoras: [{ id: "e1", nome: "Pallas", municipio_sede: "Rio de Janeiro", uf_sede: "RJ", grupo: null }],
  ufs: [{ uf: "MG", nome: "Minas Gerais", regiao: "Sudeste" }, { uf: "EX", nome: "Exterior", regiao: "Exterior" }],
  categorias: [{ categoria: "Romance" }, { categoria: "Poesia" }], anos_coletados: [2016, 2019], jurados: [],
};

test("buscar: determinística, sem acento, nome exato antes de trecho (CA-21.1)", () => {
  const ix = M.indiceBusca(Dmini);
  assert.ok(!ix.some((e) => e.rotulo === "Organizadora")); // só organizou: fora da busca
  const r = M.buscar(ix, "CONCEIÇÃO");
  // exato (livro) → começo do nome (pessoa) → só pelo autor (livro dela); "Conceito" não contém "conceicao"
  assert.deepEqual(r.map((e) => `${e.tipo}:${e.rotulo}`), ["Livro:Conceição", "Pessoa:Conceição Evaristo", "Livro:Ponciá Vicêncio"]);
  assert.deepEqual(M.buscar(ix, "concei"), M.buscar(ix, "concei")); // mesma entrada, mesma saída
  assert.equal(M.buscar(ix, "ponciá vic")[0].href, "#/obra/o1"); // livro abre o perfil do livro (RF-24)
  assert.equal(M.buscar(ix, "minas")[0].href, "#/uf/MG");
  assert.equal(M.buscar(ix, "sudeste")[0].href, "#/regiao/Sudeste");
  assert.equal(M.buscar(ix, "2019")[0].tipo, "Edição");
  assert.equal(M.buscar(ix, "evaristo ponc")[0].rotulo, "Ponciá Vicêncio"); // livro achado pelo autor + título
  assert.deepEqual(M.buscar(ix, "   "), []);
  const comercial = M.entradasBusca({ tipos: ["Livraria", "Editora"], e: [[0, "Livros & Livros", "", "#a"], [1, "L&PM Editores", "", "#b"], [1, "Arte e Letra", "", "#c"]] });
  for (const [t, href] of [["livros e livros", "#a"], ["Livros & livros", "#a"], ["l&pm", "#b"], ["arte & letra", "#c"]])
    assert.equal(M.buscar(comercial, t)[0]?.href, href, t);  // "&" vale "e"
});

test("perfilLugar: parcela, premiadas e fatias por edição e categoria (CA-22.2)", () => {
  const ls = [
    L({ ano: 2016, categoria: "Romance", nome_original: "Romance", obra_id: "o1", pessoa_id: "a", genero: "mulher", uf_nascimento: "MG", regiao_nascimento: "Sudeste", premiada: true, vencedora: true }),
    L({ ano: 2016, categoria: "Romance", nome_original: "Romance", obra_id: "o2", pessoa_id: "b", genero: "homem", uf_nascimento: "BA", regiao_nascimento: "Nordeste" }),
    L({ ano: 2019, categoria: "Poesia", nome_original: "Poesia", obra_id: "o3", pessoa_id: "a", genero: "mulher", uf_nascimento: "MG", regiao_nascimento: "Sudeste" }),
    L({ ano: 2019, categoria: "Poesia", nome_original: "Poesia", obra_id: "o4", pessoa_id: "x", genero: "homem", uf_nascimento: "EX", regiao_nascimento: "Exterior" }),
  ];
  const p = M.perfilLugar(ls, (l) => l.uf_nascimento === "MG");
  assert.equal(p.pessoas, 1);
  assert.equal(p.pessoasBR, 2); // exterior fora da base
  assert.equal(p.parcela, 50);
  assert.equal(p.premiadas, 1);
  assert.equal(p.vencedoras, 1);
  assert.deepEqual(p.porAno, [{ ano: 2016, n: 1, total: 2, pct: 50 }, { ano: 2019, n: 1, total: 1, pct: 100 }]);
  assert.deepEqual(p.porCategoria.map((c) => c.categoria), ["Poesia", "Romance"]);
});

test("capacidadeAnel: maior página com retratos de pelo menos 44 px (CA-11.7)", () => {
  for (const w of [320, 360, 414, 700]) {
    const n = M.capacidadeAnel(w, 44, 100);
    assert.ok(M.anel(n, w).d >= 44, `w=${w}`);
    if (n < 100) assert.ok(M.anel(n + 1, w).d < 44, `w=${w} não é o máximo`);
  }
  assert.ok(M.capacidadeAnel(320) < M.capacidadeAnel(700));
});

test("ranking: medida, desempate e posição de competição (RF-23)", () => {
  const pessoas = [{ id: "a", nome: "Ana" }, { id: "b", nome: "Bia" }, { id: "c", nome: "Caio" }, { id: "d", nome: "Davi" }];
  const L = [
    { pessoa_id: "a", premiada: true, vencedora: true }, { pessoa_id: "a", premiada: false, vencedora: false },
    { pessoa_id: "b", premiada: true, vencedora: false }, { pessoa_id: "b", premiada: true, vencedora: false }, { pessoa_id: "b", premiada: false, vencedora: false },
    { pessoa_id: "c", premiada: true, vencedora: true },
    { pessoa_id: "d", premiada: false, vencedora: false },
  ];
  const r = M.ranking(L, pessoas, "premios");
  assert.deepEqual(r.map((p) => [p.id, p.posicao, p.premios]), [["b", 1, 2], ["a", 2, 1], ["c", 2, 1]]); // a e c empatam; a tem mais indicações
  assert.deepEqual(M.ranking(L, pessoas, "vitorias").map((p) => [p.id, p.posicao]), [["a", 1], ["c", 1]]);
  assert.deepEqual(M.ranking(L, pessoas, "participacoes", 1).map((p) => p.id), ["b"]);
  assert.ok(!("linhas" in r[0]));
});

test("filtro com série histórica: padrão é a série completa 1959–2025 (CA-25.2)", () => {
  const SERIE = [1959, 2025], CATS = ["Romance", "Poesia"];
  const p = M.filtroDeTexto(null, SERIE, CATS);
  assert.deepEqual([p.anoIni, p.anoFim], [1959, 2025]);
  assert.equal(M.filtroParaTexto(p, SERIE, CATS), ""); // padrão não vai para a URL
  const r = M.filtroDeTexto("2010-2025", SERIE, CATS);
  assert.deepEqual([r.anoIni, r.anoFim], [2010, 2025]); // o recorte recente vale na URL
  assert.equal(M.filtroParaTexto(r, SERIE, CATS), "2010-2025");
  const lixo = M.filtroDeTexto("1800-3000", SERIE, CATS);
  assert.deepEqual([lixo.anoIni, lixo.anoFim], [1959, 2025]); // fora da série volta ao padrão
});

test("filtrar sem período não corta anos (CA-25.2)", () => {
  const ls = [L({ ano: 1959, categoria: "Romance", nome_original: "Romance", obra_id: "v", pessoa_id: "v", genero: "homem", colocacao: 1 }),
    L({ ano: 2025, categoria: "Romance", nome_original: "Romance Literário", obra_id: "n", pessoa_id: "n", genero: "mulher" })];
  assert.equal(M.filtrar(ls).length, 2);
  assert.equal(M.filtrar(ls, { anoIni: 2010, anoFim: 2025 }).length, 1);
});

test("editoras: indicação sem editora fica fora e é contada à parte (CA-25.4)", () => {
  const ls = [...linhas, L({ ano: 1965, categoria: "Poesia", nome_original: "Poesia", obra_id: "antiga", pessoa_id: "x", genero: "mulher", editora: null, colocacao: 1 })];
  assert.ok(!M.editoras(ls).some((e) => /não informada/i.test(e.editora)));
  assert.deepEqual(M.editoras(ls), M.editoras(linhas));
  assert.equal(M.semEditora(ls), M.semEditora(linhas) + 1);
});

test("passoAnos: rótulos de 1, 2, 5 ou 10 anos conforme o espaço (CA-25.3)", () => {
  assert.equal(M.passoAnos(16, 900), 1);
  assert.equal(M.passoAnos(67, 900), 5);
  assert.equal(M.passoAnos(67, 300), 10);
  assert.equal(M.passoAnos(67, 100), 10); // nunca mais largo que 10
});

test("urlsCapa remonta as URLs da capa compacta (RF-24, RNF-06)", async () => {
  const { urlsCapa } = await import("../web/pessoas.js");
  assert.deepEqual(urlsCapa({ obra_id: "x", f: "ol", i: "12369845", p: "OL35664121M" }),
    { url: "https://covers.openlibrary.org/b/id/12369845-M.jpg", pagina: "https://openlibrary.org/books/OL35664121M", fonte: "open_library" });
  assert.equal(urlsCapa({ obra_id: "x", f: "gb", i: "abc-D_1" }).pagina, "https://books.google.com/books?id=abc-D_1");
  assert.equal(urlsCapa(undefined), null);
  assert.equal(urlsCapa({ obra_id: "x", url: "https://a/b.jpg", fonte: "open_library", pagina: null }).url, "https://a/b.jpg");
});

test("expandir remonta fonte 'wd' como a página do Wikidata da pessoa (RNF-06)", () => {
  const D = { edicoes: [{ ano: 2020, regime: "r" }], categorias: [{ ano: 2020, nome_original: "Poesia", categoria: "Poesia" }], obras: [{ id: "o", titulo: "T" }],
    editoras: [], ufs: [], pessoas: [{ id: "a", nome: "A", wikidata: "Q1", genero: "mulher", genero_fonte: "wd", nascimento_fonte: "https://x", raca: "sem_declaracao" }],
    participacao: [{ ano: 2020, nome_original: "Poesia", obra_id: "o", pessoa_id: "a", colocacao: 1 }] };
  const [l] = M.expandir(D);
  assert.equal(D.pessoas[0].genero_fonte, "https://www.wikidata.org/wiki/Q1");
  assert.equal(D.pessoas[0].nascimento_fonte, "https://x");
  assert.deepEqual([l.papel, l.premiada, l.vencedora, l.lista_curta], ["autor", true, true, null]);
});

// ---------- vários prêmios (RF-26) ----------
const LP = [
  L({ premio: "jabuti", ano: 2016, categoria: "Romance", nome_original: "Romance", obra_id: "j1", pessoa_id: "a", genero: "mulher", premiada: true, vencedora: true }),
  L({ premio: "jabuti", ano: 2016, categoria: "Romance", nome_original: "Romance", obra_id: "j2", pessoa_id: "b", genero: "homem" }),
  L({ premio: "jabuti", ano: 2020, categoria: "Poesia", nome_original: "Poesia", obra_id: "j3", pessoa_id: "c", genero: "homem", premiada: true }),
  L({ premio: "oceanos", ano: 2016, categoria: "Geral", nome_original: "Geral", obra_id: "j1", pessoa_id: "a", genero: "mulher" }),
  L({ premio: "oceanos", ano: 2018, categoria: "Geral", nome_original: "Geral", obra_id: "x1", pessoa_id: "c", genero: "homem", premiada: true, vencedora: true, uf_nascimento: "EX", regiao_nascimento: "Exterior", pais_nascimento: "PT" }),
  L({ premio: "oceanos", ano: 2018, categoria: "Geral", nome_original: "Geral", obra_id: "x2", pessoa_id: "e", genero: "mulher", uf_nascimento: "EX", regiao_nascimento: "Exterior", pais_nascimento: "AO" }),
];
const PS = ["jabuti", "oceanos"];

test("filtro com prêmio: padrão são todos os prêmios e não vai para a URL; ida e volta (CA-26.8, DA-4)", () => {
  const CATS = ["Romance", "Poesia", "Geral"], ANOS = [1959, 2025];
  const p = M.filtroDeTexto(null, ANOS, CATS, PS);
  assert.deepEqual(p.premios, ["jabuti", "oceanos"]);
  assert.equal(M.filtroParaTexto(p, ANOS, CATS, PS), "");
  assert.equal(M.filtroParaTexto({ ...p, premios: ["jabuti"] }, ANOS, CATS, PS), "1959-2025~p:jabuti"); // um prêmio só vai para a URL
  const f = { ...p, premios: ["oceanos"], categorias: ["Geral"] };
  const t = M.filtroParaTexto(f, ANOS, CATS, PS);
  assert.equal(t, "1959-2025~Geral~p:oceanos");
  assert.deepEqual(M.filtroDeTexto("1959-2025~p:oceanos,jabuti", ANOS, CATS, PS).premios, ["jabuti", "oceanos"]); // ordem da base
  assert.deepEqual(M.filtroDeTexto(t, ANOS, CATS, PS), f);
  assert.deepEqual(M.filtroDeTexto("1959-2025~p:fantasma", ANOS, CATS, PS).premios, ["jabuti", "oceanos"]); // desconhecido → padrão (todos)
  assert.deepEqual(M.filtroDeTexto("2000-2010~todos~p:oceanos", ANOS, CATS, PS), { anoIni: 2000, anoFim: 2010, categorias: CATS, papel: "todos", premios: ["oceanos"] });
  assert.ok(!("premios" in M.filtroDeTexto(null, ANOS, CATS))); // sem prêmios, o filtro é o de antes
  assert.equal(M.filtrar(LP, { premios: ["oceanos"] }).length, 3);
  assert.equal(M.filtrar(LP, { premios: PS }).length, 6);
});

test("facetar nunca soma prêmios: cada um com a própria base (CA-26.9)", () => {
  const c = M.facetar(LP, (ls) => M.composicao(ls, "genero"), PS, { jabuti: "Prêmio Jabuti", oceanos: "Prêmio Oceanos" });
  const m16 = c.filter((x) => x.ano === 2016 && x.grupo === "mulher");
  assert.deepEqual(m16.map((x) => [x.premio_nome, x.n, x.total]), [["Prêmio Jabuti", 1, 2], ["Prêmio Oceanos", 1, 1]]);
  assert.deepEqual([...M.porPremio(LP, ["oceanos", "jabuti"]).keys()], ["oceanos", "jabuti"]);
  assert.deepEqual([...M.porPremio(LP.slice(0, 3), PS).keys()], ["jabuti"]); // prêmio sem linhas sai
  const k = M.kpis(LP);
  assert.deepEqual([k.pessoas, k.premios, k.exterior, k.paises, k.indicacoes], [4, 2, 2, 2, 6]); // mesma obra em 2 prêmios = 2 indicações
});

test("Duncan ignora a categoria única Geral (CA-26.3)", () => {
  assert.equal(M.duncan(LP.filter((l) => l.premio === "oceanos")).D, null);
});

test("entrePremios: sobreposição com n e ordem de chegada (CA-26.11)", () => {
  const lista = M.entrePremios(LP, PS, "lista");
  assert.deepEqual(lista.pessoas.map((p) => p.pessoa_id), ["a", "c"]); // a chegou antes (2016)
  const a = lista.pessoas[0], c = lista.pessoas[1];
  assert.deepEqual([a.premios, a.anos], [["jabuti", "oceanos"], [2016, 2016]]); // mesmo ano: ordem da base
  assert.deepEqual([c.premios, c.anos], [["oceanos", "jabuti"], [2018, 2020]]); // chegou primeiro ao Oceanos
  assert.deepEqual(lista.total, { jabuti: 3, oceanos: 3 });
  const jo = lista.pares.find((x) => x.de === "jabuti" && x.para === "oceanos");
  assert.deepEqual([jo.n, jo.total], [2, 3]);
  const prem = M.entrePremios(LP, PS, "premiada");
  assert.deepEqual(prem.pessoas.map((p) => p.pessoa_id), ["c"]); // a só foi indicada no Oceanos
});

test("edições sem lista pública por prêmio; marcos só dos prêmios do recorte (CA-26.4, CA-26.10)", () => {
  const cats = [
    { ano: 1990, nome_original: "Romance", categoria: "Romance", etapa_lista: "premiados" },
    { ano: 1990, nome_original: "Livro do Ano", categoria: "Livro do Ano", etapa_lista: "premiados" },
    { ano: 2016, nome_original: "Romance", categoria: "Romance", vagas_lista: 10, etapa_lista: "finalistas" },
    { premio: "oceanos", ano: 2016, nome_original: "Geral", categoria: "Geral", etapa_lista: "premiados" },
    { ano: 2017, nome_original: "Romance", categoria: "Romance" }, // dado antigo sem etapa_lista: cai em vagas_lista
  ];
  assert.deepEqual([...M.edicoesSemLista(cats, "jabuti")].sort(), ["jabuti|1990", "jabuti|2017", "oceanos|2016"]);
  assert.ok(M.marcosDe(["oceanos"]).every((m) => m.premio === "oceanos"));
  assert.deepEqual([...new Set(M.marcosDe(null).map((m) => m.premio))].sort(), [...new Set(M.MARCOS.map((m) => m.premio))].sort()); // null = todos (DA-4); não fixa a lista: cresce a cada prêmio
});
test("porPais: nascidas fora por país, sem país e sem local separados (DA-3)", () => {
  const r = M.porPais([...LP, L({ premio: "oceanos", ano: 2018, categoria: "Geral", nome_original: "Geral", obra_id: "x3", pessoa_id: "f", genero: "homem", uf_nascimento: "EX", regiao_nascimento: "Exterior" }),
    L({ premio: "oceanos", ano: 2018, categoria: "Geral", nome_original: "Geral", obra_id: "x4", pessoa_id: "g", genero: "homem", uf_nascimento: null })]);
  assert.deepEqual(r.paises.map((x) => [x.pais, x.pessoas]), [["AO", 1], ["PT", 1], [null, 1]]);
  assert.deepEqual([r.fora, r.semLocal], [3, 1]);
  assert.equal(M.paisOuExterior("PT"), "Portugal");
  assert.equal(M.paisOuExterior(null), "exterior");
});

test("juntar: partes de outros prêmios se somam ao dados.json (CA-26.14)", () => {
  const D = { participacao: [{ a: 1 }], pessoas: [{ id: "a" }], obras: [], premios: [{ id: "jabuti" }] };
  M.juntar(D, [{ premio: "oceanos", participacao: [{ a: 2 }], pessoas: [{ id: "b" }], obras: [{ id: "o" }] }]);
  assert.deepEqual([D.participacao.length, D.pessoas.map((p) => p.id), D.obras.length, D.premios.length], [2, ["a", "b"], 1, 1]);
  assert.equal(M.juntar(D, []), D);
});

test("marcos: 1ª edição dos outros prêmios vem dos dados (CA-26.10)", () => {
  const base = [{ id: "jabuti", ano_inicio: 1959 }, { id: "oceanos", ano_inicio: 2003 }];
  const mo = M.marcosDe(["oceanos"], base);
  assert.ok(mo.every((m) => m.premio === "oceanos") && mo.some((m) => m.ano === 2003 && m.texto === "1ª edição") && mo.length > 1);
  assert.ok(!M.marcosDe(["jabuti"], base).some((m) => m.texto === "1ª edição")); // o prêmio mais antigo já começa no eixo
});

test("busca: edição abre o perfil da edição; país no lugar de EX (CA-26.12, CA-28.1)", () => {
  const D = { premios: [{ id: "jabuti", nome: "Prêmio Jabuti" }, { id: "oceanos", nome: "Prêmio Oceanos" }], edicoes: [{ premio: "oceanos", ano: 2018, regime: "categoria única" }],
    participacao: LP.map((l) => ({ ...l, nome: l.pessoa_id, titulo: l.obra_id })), pessoas: [{ id: "e", nome: "Eva Angolana", uf_nascimento: "EX", pais_nascimento: "AO" }],
    obras: [], editoras: [], ufs: [], categorias: [], jurados: [], anos_coletados: [] };
  const ix = M.indiceBusca(D);
  const oc = ix.find((e) => e.tipo === "Edição" && e.rotulo === "Oceanos 2018");
  assert.equal(oc.href, "#/edicao/oceanos/2018"); // perfil da edição (CA-28.1)
  assert.equal(oc.sub, "categoria única");
  assert.equal(ix.find((e) => e.rotulo === "Jabuti 2016").href, "#/edicao/jabuti/2016");
  assert.ok(ix.find((e) => e.rotulo === "Eva Angolana").sub.startsWith("Angola"));
  assert.ok(ix.some((e) => e.rotulo === "Entre prêmios"));
});
test("história com vários prêmios: edição é prêmio + ano; pessoa conta uma vez (CA-16.1, DA-4)", () => {
  const ls = [L({ premio: "jabuti", ano: 2018, obra_id: "a1", pessoa_id: "p" }), L({ premio: "oceanos", ano: 2018, obra_id: "a2", pessoa_id: "p" })];
  const h = M.historia(ls);
  assert.deepEqual([h.edicoes, h.premios, h.pessoas, h.indicacoes], [2, 2, 1, 2]);
  assert.ok(Object.keys(M.FORMATOS).every((p) => M.MARCOS.some((m) => m.premio === p))); // formato só de prêmio conhecido
});

test("perfilEdicao: números com n, edição vizinha, categorias em ordem de resultado (CA-28.2)", () => {
  const ls = linhas.map((l) => ({ ...l, premio: "jabuti", premio_nome: "Prêmio Jabuti", regime: "r", nome: l.pessoa_id, titulo: l.obra_id,
    colocacao: l.vencedora ? 1 : l.premiada ? 2 : null }));
  assert.equal(M.perfilEdicao(ls, "jabuti", 2019), null);
  const p = M.perfilEdicao(ls, "jabuti", 2016);
  assert.equal(p.pessoas, 3); assert.equal(p.mulheres, 2); assert.equal(p.negras, 1); // piso: só autodeclaração
  assert.equal(p.comUF, 3); assert.equal(p.sudeste, 2);
  assert.equal(p.anterior, null); assert.equal(p.seguinte, 2023);
  assert.deepEqual(p.categorias.map((c) => c.categoria), ["Romance", "Poesia"]); // ordem padrão das categorias
  assert.deepEqual(p.categorias[0].obras.map((o) => o.obra_id), ["o2", "o1"]); // 1º lugar antes da lista
  const q = M.perfilEdicao(ls, "jabuti", 2023);
  assert.equal(q.pessoas, 2); // ilustrador fora dos números…
  assert.deepEqual(q.categorias[0].obras.find((o) => o.obra_id === "o4").ilustradores.map((x) => x.id), ["i"]); // …mas na ficha da obra
  assert.equal(q.comUF, 1); // nascido fora do Brasil não entra na base do Sudeste
  assert.equal(q.antes.pessoas, 3);
  const premiadas = q.composicao.filter((c) => c.etapa === "premiada" && c.dim === "genero");
  assert.deepEqual(premiadas.map((c) => [c.grupo, c.n, c.total]), [["mulher", 1, 1]]);
});

test("perfilEditora: indicações como no gráfico de editoras, posição e pessoas (CA-29.1)", () => {
  const ls = linhas.map((l) => ({ ...l, premio: "jabuti", premio_nome: "Prêmio Jabuti", nome: l.pessoa_id, titulo: l.obra_id }));
  assert.equal(M.perfilEditora(ls, "Ed Z"), null);
  const a = M.perfilEditora(ls, "Ed A");
  assert.equal(a.indicacoes, 4); // o1, o3, o4 e o5 (o4 tem ilustrador, conta uma vez)
  assert.equal(a.premiadas, 2); assert.equal(a.vencedoras, 1);
  assert.equal(a.posicao, 1); assert.equal(a.editorasNaBase, 2);
  assert.equal(a.pessoas, 3); assert.equal(a.negras, 1); // c, a, d; ilustrador fora
  assert.deepEqual(a.obras.map((o) => o.obra_id), ["o3", "o1", "o4", "o5"]); // ano, depois categoria
  assert.deepEqual(a.porAno.map((d) => [d.ano, d.premiadas, d.outras]), [[2016, 1, 1], [2023, 1, 1]]);
  assert.equal(a.autores[0].id, "a");
  const muitos = M.perfilEditora(Array.from({ length: 30 }, (_, i) => ({ ...ls[0], editora: "Ed A", papel: "autor", pessoa_id: `p${i}`, obra_id: `x${i}` })), "Ed A");
  assert.deepEqual([muitos.autores.length, muitos.pessoas], [30, 30]); // todas as pessoas, sem corte
  const b = M.perfilEditora(ls, "Ed B");
  assert.equal(b.posicao, 2); assert.equal(b.indicacoes, 1);
});

test("conjunto da obra: pessoas distintas por prêmio, negras como piso e nada de livro (CA-30.3)", () => {
  const D = {
    premios: [{ id: "jabuti" }, { id: "abl" }], premios_distincao: [{ id: "camoes" }],
    ufs: [{ uf: "BA", regiao: "Nordeste" }, { uf: "EX", regiao: "Exterior" }],
    pessoas: [{ id: "a", nome: "A", genero: "mulher", raca: "negra", negra: true, uf_nascimento: "BA" },
              { id: "b", nome: "B", genero: "homem", raca: "sem_declaracao", negra: false, uf_nascimento: "EX", genero_evidencia: "atribuicao" },
              { id: "c", nome: "C", genero: "homem", raca: "sem_declaracao", negra: false }],
    distincoes: [{ premio: "camoes", ano: 2001, nome_original: "Prêmio Camões", pessoa_id: "b" },
                 { premio: "camoes", ano: 1999, nome_original: "Prêmio Camões", pessoa_id: "a" },
                 { premio: "abl", ano: 2010, nome_original: "Prêmio Machado de Assis", pessoa_id: "a" },
                 { premio: "abl", ano: 2012, nome_original: "Prêmio Machado de Assis", pessoa_id: "a" },
                 { premio: "abl", ano: 2013, nome_original: "Prêmio Machado de Assis", pessoa_id: "c" }],
  };
  const r = M.distincoes(D);
  assert.deepEqual(r.map((x) => x.premio), ["abl", "camoes"]); // ordem dos prêmios, não do arquivo
  const abl = r[0], camoes = r[1];
  assert.equal(abl.distincoes, 3);
  assert.equal(abl.pessoas, 2); // quem foi distinguida duas vezes conta uma
  assert.deepEqual(abl.composicao.genero.find((g) => g.grupo === "mulher"), { grupo: "mulher", n: 1, total: 2, pct: 50 });
  assert.equal(abl.composicao.regiao.find((g) => g.grupo === "sem dado").n, 1);
  assert.equal(camoes.composicao.raca.find((g) => g.grupo === "negra").n, 1);
  assert.equal(camoes.composicao.regiao.find((g) => g.grupo === "Exterior").n, 1);
  assert.equal(camoes.generoAtribuido, 1);
  assert.deepEqual([camoes.de, camoes.ate, camoes.lista[0].nome], [1999, 2001, "A"]);
  assert.deepEqual(M.distincoes({ premios: [], pessoas: [] }), []);
});

test("nome curto de prêmio para eixos e listas", () => {
  assert.equal(M.nomeCurto("Prêmio Jabuti"), "Jabuti");
  assert.equal(M.nomeCurto("Prémio LeYa"), "LeYa");
  assert.equal(M.nomeCurto("Prémio Literário José Saramago"), "José Saramago");
  assert.equal(M.nomeCurto("Prêmios da Academia Brasileira de Letras"), "Academia Brasileira de Letras");
  assert.equal(M.nomeCurto("Prêmio São Paulo de Literatura"), "São Paulo de Literatura");
});

test("entradasBusca: busca.json vira entradas do índice; o que a página já tem não se repete (CA-31.5, CA-21.4)", () => {
  const J = { tipos: ["Pessoa", "Município"], e: [[0, "Conceição Evaristo", "MG · 1946", "/premios.html#/pessoa/ce"], [1, "Florianópolis", "SC", 4205407, "desterro"]] };
  const todas = M.entradasBusca(J);
  assert.equal(todas.length, 2);
  assert.equal(todas[1].href, "/leitura.html#/municipio/4205407");  // do município, o arquivo traz só o código
  assert.equal(M.buscar(todas, "desterro")[0].rotulo, "Florianópolis");  // termo extra acha o município
  assert.deepEqual(M.entradasBusca(J, [{ href: "#/pessoa/ce" }]).map((x) => x.tipo), ["Município"]);
  assert.equal(M.buscar(todas, "flor")[0].tipo, "Município");
  const livros = M.entradasBusca({ tipos: ["Livro"], e: [[0, "Farrapos de Ideias", "Antonieta de Barros", "/mapeamento.html#/obra/farrapos-de-ideias"]] }, [{ href: "#/obra/farrapos-de-ideias" }]);
  assert.equal(M.buscar(livros, "farrapos de idéias")[0].href, "/mapeamento.html#/obra/farrapos-de-ideias"); // sem acento, e o painel não pula
  assert.equal(M.buscar(livros, "antonieta farrapos").length, 1); // autoria também acha o livro
});

// ---------- módulo Leitura (CA-33.5, CA-33.7) ----------
const JL = {
  indicadores: [{ id: "alfa", nome: "Alfabetização", unidade: "percentual", tipo_fonte: "censo" }, { id: "liv", nome: "Livrarias", unidade: "contagem", tipo_fonte: "registro_administrativo" }],
  recortes: [{ dimensao: "total", categoria: "total", rotulo: "Total" }, { dimensao: "sexo", categoria: "homens", rotulo: "Homens" }, { dimensao: "sexo", categoria: "mulheres", rotulo: "Mulheres" }],
  fontes: ["https://x/1", "https://x/2"],
  territorios: [{ codigo: "BR", tipo: "pais", nome: "Brasil", sigla: "BR", populacao_2022: 200 }, { codigo: "42", tipo: "uf", nome: "Santa Catarina", sigla: "SC", pai: "4", populacao_2022: 100 }],
  valores: [[0, "BR", 2022, 0, 0, 93, 186, 200], [0, "42", 2022, 2, 0, 96.5, 48, 50], [0, "42", 2022, 1, 0, null], [1, "42", 2026, 0, 1, 3]],
  cobertura: [{ indicador: "alfa", anos: [2022] }, { indicador: "liv", anos: [2025, 2026] }],
};
test("expandirLeitura remonta as linhas de v_indicador, com suprimido e por 100 mil", () => {
  const L = M.expandirLeitura(JL, [{ uf: "SC", municipios: [["4205407", "Florianópolis", 500000]], valores: [[1, "4205407", 2026, 0, 1, 50]] }]);
  assert.equal(L.length, 5);
  const fl = L.find((l) => l.territorio === "4205407");
  assert.deepEqual([fl.territorio_tipo, fl.uf, fl.por_100mil, fl.fonte_url], ["municipio", "SC", 10, "https://x/2"]);
  assert.equal(L.find((l) => l.categoria === "homens").suprimido, true);
  assert.equal(L.find((l) => l.territorio === "42" && l.indicador === "liv").por_100mil, 3000);
  assert.equal(L.find((l) => l.territorio === "42" && l.indicador === "alfa" && l.categoria === "mulheres").uf, "SC");
});
test("leituraParaTexto/leituraDeTexto: ida e volta, padrão fora da URL", () => {
  const p = M.leituraDeTexto("", JL);
  assert.deepEqual(p, { i: "alfa", a: 2022, r: "total", t: "BR" });
  assert.equal(M.leituraParaTexto(p, JL), "");
  const e = { i: "liv", a: 2025, r: "sexo", t: "42" };
  assert.deepEqual(M.leituraDeTexto(M.leituraParaTexto(e, JL), JL), e);
  assert.equal(M.leituraParaTexto({ i: "liv", a: 2026, r: "total", t: "BR" }, JL), "i=liv");  // último ano do indicador é o padrão
  assert.deepEqual(M.leituraDeTexto("i=xx&a=1900&r=yy", JL), p);  // valor inválido volta ao padrão
});
test("valoresLeitura, serieLeitura e recortesLeitura", () => {
  const L = M.expandirLeitura(JL);
  assert.equal(M.valoresLeitura(L, { indicador: "alfa", ano: 2022, dimensao: "sexo", categoria: "mulheres", tipo: "uf" })[0].valor, 96.5);
  assert.deepEqual(M.serieLeitura(L, { indicador: "liv", territorio: "42" }).map((l) => l.ano), [2026]);
  assert.deepEqual(M.recortesLeitura(L, JL, { indicador: "alfa", territorio: "42", ano: 2022, dimensao: "sexo" }).map((l) => l.categoria), ["homens", "mulheres"]);
});

test("quadroLeitura: o lugar, os que o contêm e o Brasil, no ano mais recente do lugar (CA-32.6)", () => {
  assert.deepEqual(["4205407", "42", "4"].map(M.escalaDoLugar), [["4205407", "42", "BR"], ["42", "4", "BR"], ["4", "BR"]]);
  const L = M.expandirLeitura(JL, [{ uf: "SC", municipios: [["4205407", "Florianópolis", 500000]], valores: [[1, "4205407", 2026, 0, 1, 50], [1, "4205407", 2025, 0, 1, 40]] }]);
  const [q, ...resto] = M.quadroLeitura(L, JL, "4205407");
  assert.equal(resto.length, 0);  // indicador sem valor no lugar não aparece
  assert.deepEqual([q.ind.id, q.ult.ano, q.totais.map((l) => [l.territorio, l.ano])], ["liv", 2026, [["4205407", 2025], ["42", 2026], ["4205407", 2026]]]);
  assert.deepEqual([M.medidaLeitura(q.ult), M.medidaLeitura(L.find((l) => l.indicador === "alfa"))], [10, 93]);  // contagem vira taxa
});

test("município só com rede pública compara com a rede pública do estado e do Brasil (Saeb, CA-33.9)", () => {
  const l = (territorio, territorio_tipo, dimensao, categoria, valor, ano = 2025) => ({ indicador: "s", territorio, territorio_tipo, uf: "SC", ano, dimensao, categoria, valor });
  const L = [l("4205407", "municipio", "rede", "publica", 218), l("4205407", "municipio", "rede", "publica", 210, 2023), l("42", "uf", "total", "total", 227), l("42", "uf", "rede", "publica", 222), l("BR", "pais", "rede", "publica", 215)];
  const J = { indicadores: [{ id: "s", nome: "Saeb" }], recortes: [] }, [q] = M.quadroLeitura(L, J, "4205407");
  assert.deepEqual([q.ind.nome, q.ult.valor, q.recortes.length], ["Saeb (rede pública)", 218, 0]);
  assert.deepEqual(q.totais.filter((x) => x.ano === 2025).map((x) => x.valor), [218, 222, 215]);
  assert.deepEqual(M.valoresLeitura(L, { indicador: "s", ano: 2025, tipo: "municipio", uf: "SC" }).map((x) => x.valor), [218]);
  assert.deepEqual(M.valoresLeitura(L, { indicador: "s", ano: 2025, tipo: "uf" }).map((x) => x.valor), [227]);
  assert.equal(M.quadroLeitura(L, J, "42")[0].ind.nome, "Saeb");  // no estado, o total continua
});

test("resumoMapeamento: critério de vínculo, n, piso e a conferir (CA-34.10)", () => {
  const Mp = { gerado_em: "2026-11-20T00:00:00+00:00", verificado_ate: "2026-11-20",
    pessoas: [{ id: "a", genero: "mulher", nasceu: true, atua: true, negra: true }, { id: "b", genero: "homem", nasceu: false, atua: true },
      { id: "c", genero: "mulher", genero_evidencia: "atribuicao", nasceu: true, atua: false }],
    livrarias: [{ tipo: "sebo", situacao: "ativa", verificado_em: "2026-11-20" }, { tipo: "geral", situacao: "encerrada", verificado_em: "2025-01-10" },
      { tipo: "sebo", situacao: "ativa", verificado_em: "2026-01-01" }],
    clubes: [{ situacao: "ativa", verificado_em: "2026-11-20" }], editoras: [{ situacao: "incerta", verificado_em: "2025-11-21" }], obras: [{ id: "o" }] };
  const r = M.resumoMapeamento(Mp);
  assert.deepEqual([r.pessoas, r.nasceram, r.atuam, r.ambos, r.mulheres, r.negras, r.generoAtribuido], [3, 2, 2, 1, 2, 1, 1]);
  assert.equal(Math.round(r.pctMulheres), 67);
  assert.deepEqual([r.livrariasAtivas, r.encerradas, r.livrariasPorTipo.sebo, r.clubesAtivos, r.editorasAtivas], [2, 1, 2, 1, 0]);
  assert.equal(r.aConferir, 1);  // só a de 2025-01-10 passou de 12 meses (2025-11-21 ainda não)
  assert.equal(M.aConferir({ verificado_em: "2025-11-19" }, Mp.gerado_em), true);
});

// ---------- módulo Eventos (CA-35.4 a CA-35.6) ----------
const JE = {
  verificado_ate: "2026-11-21",
  eventos: [{ id: "flip", nome: "FLIP", tipo: "festa_literaria", municipio: "3303807" }, { id: "ponte", nome: "Ponte de Palavras", tipo: "encontro", municipio: "4205407" }],
  municipios: { "3303807": ["Paraty", "RJ"], "4205407": ["Florianópolis", "SC"] },
  edicoes: [
    { evento: "flip", inicio: "2025-07-30", fim: "2025-08-03", municipio: "3303807", situacao: "realizada" },
    { evento: "flip", inicio: "2026-07-29", fim: "2026-08-02", municipio: "3303807", situacao: "realizada" },
    { evento: "flip", inicio: "2027-07-28", fim: "2027-08-01", municipio: "3303807", situacao: "prevista" },
    { evento: "ponte", inicio: "2026-11-13", fim: "2026-11-15", municipio: "4205407", situacao: "prevista" },
    { evento: "ponte", inicio: "2026-12-01", fim: "2026-12-02", municipio: "4205407", situacao: "cancelada" },
  ],
};
test("eventos: próximos, calendário, filtro, resumo e URL (CA-35.4 a CA-35.6)", () => {
  assert.deepEqual(M.proximosEventos(JE.edicoes, "2026-11-21").map((e) => e.inicio), ["2027-07-28"]);  // cancelada fica fora
  assert.equal(M.situacaoEvento(JE.edicoes[3], "2026-11-21"), "a_conferir");  // prevista com data passada
  assert.deepEqual(M.filtrarEventos(JE, { uf: "SC" }).map((e) => e.evento), ["ponte", "ponte"]);
  assert.deepEqual(M.filtrarEventos(JE, { tipo: "festa_literaria", ano: 2026 }).length, 1);
  const r = M.resumoEventos(JE, "2026-11-21");
  assert.deepEqual([r.eventos, r.edicoes, r.ufs, r.proximos, r.aConferir], [2, 5, 2, 1, 1]);
  const f = { tipo: "feira", uf: "SP", ano: 2025, sit: "realizada" };
  assert.deepEqual(M.eventosDeTexto(M.eventosParaTexto(f, 2026), 2026), f);
  assert.equal(M.eventosParaTexto({ tipo: "", uf: "", ano: 2026, sit: "" }, 2026), "");
  assert.deepEqual(M.eventosDeTexto("tipo=xx&uf=sc", 2026), { tipo: "", uf: "", ano: 2026, sit: "" });
});

// ---------- módulo Concursos (RF-43) ----------
const CL = (x) => ({ concurso: "c", inicio: "2026-12-01", fim: "2027-01-31", situacao: "anunciada", generos: ["conto"], fonte: "https://a.org", ...x });
test("concursos: situação pela data de Brasília, e o prazo vence sozinho (CA-43.5, CA-43.12)", () => {
  assert.equal(M.hojeBrasilia(new Date("2027-02-01T02:59:00Z")), "2027-01-31");  // 23h59 do último dia em Brasília
  assert.deepEqual(["2026-11-30", "2026-12-01", "2027-01-31", "2027-02-01"].map((h) => M.situacaoConcurso(CL(), h)), ["abre", "aberta", "aberta", "encerrada"]);
  assert.equal(M.situacaoConcurso(CL({ inicio: undefined }), "2026-12-23"), "aberta");
  assert.equal(M.situacaoConcurso(CL({ situacao: "suspensa" }), "2026-12-23"), "suspensa");
  assert.deepEqual([M.diasAte("2027-01-31", "2027-01-31"), M.diasAte("2027-01-01", "2026-12-23")], [0, 9]);
});
test("concursos: filtros e números; não informado nunca vira gratuito (CA-43.3, CA-43.6)", () => {
  const J = { edicoes: [CL({ concurso: "gratis", taxa: 0, dinheiro: true, premio_maior: 1000 }), CL({ concurso: "calado", ufs: ["PE"] }), CL({ concurso: "pago", taxa: 50, idade_min: 18, dinheiro: true, premio_maior: 3000, generos: ["trova"] })] };
  const ids = (f) => M.filtrarConcursos(J, f, "2026-12-23").map((e) => e.concurso);
  assert.deepEqual(ids({ gratis: true }), ["gratis"]);
  assert.deepEqual(ids({ uf: "SC" }), ["gratis", "pago"]);   // aberto ao Brasil todo entra em qualquer UF
  assert.deepEqual(ids({ uf: "PE", idade: 16 }), ["gratis", "calado"]);
  assert.deepEqual(ids({ genero: "trova" }), ["pago"]);
  assert.deepEqual(ids({ sit: "encerrada" }), []);
  const r = M.resumoConcursos(J.edicoes, "2026-12-23");
  assert.deepEqual([r.concursos, r.abertas, r.gratuitas, r.comTaxa, r.dinheiro, r.comDinheiro, r.mediana, r.comValor], [3, 3, 1, 2, 2, 2, 2000, 2]);
  const f = { genero: "poesia", uf: "SC", idade: 16, gratis: true, dinheiro: true, sit: "aberta" };
  assert.deepEqual(M.concursosDeTexto(M.concursosParaTexto(f)), f);
  assert.equal(M.concursosParaTexto(M.concursosDeTexto("genero=x&uf=sc&idade=999&sit=y")), "");
});
test("concursos: lembrete em .ics no último dia, com linhas dentro de 75 bytes (CA-43.9)", () => {
  const ics = M.icsConcurso("Prêmio de Ficção, Poesia; e Crônica da Região Serrana Fluminense", CL({ edital: "https://a.org/e.pdf" }), "https://x.org/#/concurso/c", new Date("2026-12-23T12:00:00Z"));
  assert.ok(ics.includes("DTSTART;VALUE=DATE:20270131\r\n") && ics.includes("DTEND;VALUE=DATE:20270201\r\n") && ics.includes("DTSTAMP:20261223T120000Z\r\n") && ics.includes("TRIGGER:-P3D"));
  assert.ok(ics.split("\r\n").every((l) => Buffer.byteLength(l) <= 75) && ics.endsWith("END:VCALENDAR\r\n"));
  assert.ok(ics.replaceAll("\r\n ", "").includes("Prêmio de Ficção\\, Poesia\\; e Crônica"));
});

test("situacaoAno: ano sem lista diz o que houve, com fonte, e nunca inventa (CA-28.5)", () => {
  const f = ["https://a.org"];
  const na = M.situacaoAno({ situacao: "nao_atribuido", motivo: "Falta de qualidade.", fontes: f, conferido_em: "2026-12-11" });
  assert.deepEqual([na.tipo, na.titulo, na.motivo, na.fontes], ["nao_atribuido", "Não houve premiação", "Falta de qualidade.", f]);
  assert.equal(M.situacaoAno({ situacao: "sem_edicao", motivo: "", fontes: f }).motivo, "As fontes consultadas não dizem por quê.");
  const ag = M.situacaoAno({ situacao: "aguardando_resultado", motivo: "Cerimônia em 11/12.", fontes: f, conferido_em: "2026-12-11" });
  assert.equal(ag.titulo, "Resultado ainda não anunciado");
  assert.match(ag.resumo, /11\/12\/2026/);
  // Sem registro de ausência: nunca "não houve premiação".
  assert.equal(M.situacaoAno(null, 1).tipo, "so_conjunto");
  assert.equal(M.situacaoAno(undefined).tipo, "fora_da_base");
  assert.doesNotMatch(M.situacaoAno(null).titulo + M.situacaoAno(null, 2).titulo, /Não houve/);
});

// ---------- módulo Editoras (CA-38.3 a CA-38.5) ----------
const JED = {
  municipios: { "3550308": ["São Paulo", "SP"], "4205407": ["Florianópolis", "SC"] },
  editoras: [
    { id: "patua", nome: "Patuá", uf: "SP", mun: "3550308", ind: 10, pre: 2, ini: 2011, wd: "Q1" },
    { id: "patua-2", nome: "Editora Patuá", uf: "SP", ind: 1, ini: 2011, wd: "Q1" },
    { id: "selo", nome: "Selo", grupo: "G", uf: "RJ", ind: 3, pre: 1 },
    { id: "ilha", nome: "Ilha", uf: "SC", mun: "4205407", mapa: true },
    { nome: "Velha", ini: 1985, wd: "Q2" },
  ],
};
test("editoras: filtro, resumo, décadas, grupos e URL (CA-38.3 a CA-38.5)", () => {
  const nomes = (f) => M.filtrarEditoras(JED, f).map((e) => e.nome);
  assert.deepEqual(nomes({ q: "patua" }), ["Patuá", "Editora Patuá"]);  // sem acento
  assert.deepEqual([nomes({ uf: "sem" }), nomes({ origem: "wikidata" }), nomes({ origem: "mapa" }), nomes({ cidade: "3550308" })], [["Velha"], ["Velha"], ["Ilha"], ["Patuá"]]);
  const r = M.resumoCadastro(JED.editoras);
  assert.deepEqual([r.n, r.premio, r.comUf, r.ufs, r.cidades, r.eixo, r.comAno, r.anoMediano], [5, 3, 4, 3, 2, 3, 2, 1998]);  // Q1 conta uma fundação só
  assert.deepEqual(M.decadasEditoras(JED.editoras).map((d) => [d.decada, d.n]), [[1980, 1], [1990, 0], [2000, 0], [2010, 1]]);
  assert.deepEqual(M.decadasEditoras([]), []);
  assert.deepEqual(M.gruposEditoras(JED.editoras), [{ grupo: "G", selos: 1, ind: 3, pre: 1 }]);
  const f = { q: "pa", uf: "SP", cidade: "3550308", grupo: "G", origem: "premio" };
  assert.deepEqual(M.editorasDeTexto(M.editorasParaTexto(f), JED), f);
  assert.equal(M.editorasParaTexto({ q: "", uf: "" }), "");
  assert.deepEqual(M.editorasDeTexto("uf=XX&origem=zz&grupo=n&cidade=1", JED), { q: "", uf: "", cidade: "", grupo: "", origem: "" });
});

// ---------- Livros (RF-39, D50) ----------
const JLIV = {
  premios: [["jabuti", "Prêmio Jabuti"], ["oceanos", "Prêmio Oceanos"]], categorias: ["Poesia", "Romance"], regioes: { SP: "Sudeste", BA: "Nordeste", EX: "Exterior" },
  pessoas: { ana: ["Ana Souza", "mulher", 0, "BA"], bia: ["Bia Lima", "mulher", 1, null], caio: ["Caio Reis", "homem", 0, "SP"] },
  editoras: { cia: ["Companhia", "Grupo X", "SP"], indie: ["Indie", null, null] },
  obras: [["o1", "Torto", 2019, "ol:OL1W", "cia", ["ana", "caio"], [[0, 2020, 1, 1]], 0],
    ["o2", "Versos", null, null, "indie", ["bia"], [[1, 2021, 0, 0], [0, 2022, 0, 2]], 0],
    ["o3", "Ilha", 2015, null, null, ["ana"], [], 1]],
};
test("livros: obra sem ano de publicação usa o da 1ª indicação, marcado (CA-39.4)", () => {
  const [o1, o2, o3] = M.expandirObras(JLIV);
  assert.deepEqual([o1.ano, o1.anoIndicacao, o2.ano, o2.anoIndicacao, o3.ano, o3.anoIndicacao], [2019, false, 2021, true, 2015, false]);
  assert.equal(o2.pr[1].premio_nome, "Prêmio Jabuti");
  assert.deepEqual(M.fonteAno(o1.af), ["Open Library", "https://openlibrary.org/works/OL1W"]);
  assert.equal(M.fonteAno(null), null);
});
test("livros: filtros por busca de autoria, prêmio e categoria na mesma indicação, UF da sede", () => {
  const os = M.expandirObras(JLIV), ids = (f) => M.filtrarObras(JLIV, os, f).map((o) => o.id);
  assert.deepEqual(ids({ q: "souza" }), ["o1", "o3"]);
  assert.deepEqual(ids({ pr: "jabuti", cat: "Poesia" }), ["o2"]);
  assert.deepEqual(ids({ pr: "oceanos", cat: "Romance" }), []);
  assert.deepEqual(ids({ uf: M.SEM_SEDE }), ["o2", "o3"]);
  assert.deepEqual(ids({ ano: "2021" }), ["o2"]);
});
test("livros: resumo conta pessoa uma vez e dá o n de cada recorte (CA-39.5)", () => {
  const r = M.resumoObras(JLIV, M.expandirObras(JLIV));
  assert.deepEqual([r.n, r.pessoas, r.editoras, r.comEditora, r.deGrupo, r.comAnoPub, r.anoIndicacao, r.comUf, r.comNascimento], [3, 3, 2, 2, 1, 2, 1, 1, 2]);
  assert.deepEqual(r.genero, [{ k: "mulher", n: 2, atribuido: 1 }, { k: "homem", n: 1, atribuido: 0 }]);
  assert.deepEqual(r.regioes, [{ k: "Nordeste", n: 1 }, { k: "Sudeste", n: 1 }]);
  assert.deepEqual(r.anos.map((a) => a.k), [2015, 2019, 2021]);
});
test("livros: filtro vai e volta pela URL e descarta valor desconhecido", () => {
  const f = { q: "torto", ano: "2019", ed: "cia", uf: "SP", pr: "jabuti", cat: "Romance" };
  assert.deepEqual(M.obrasDeTexto(M.obrasParaTexto(f), JLIV), f);
  assert.deepEqual(M.obrasDeTexto("ano=19&ed=x&uf=ZZ&pr=y&cat=z", JLIV), M.VAZIO_OBRAS);
});

// ---------- módulo Livrarias (RF-40, D52) ----------
const JLV = {
  municipios: { 1: { nome: "A", uf: "SC", conf: "2026-12-01" }, 2: { nome: "B", uf: "SP" }, 3: { nome: "C", uf: "SP" } },
  livrarias: [{ id: "a", nome: "Sebo Açaí", mun: "1", tipo: "sebo", bairro: "Centro" }, { id: "b", nome: "Rede B", mun: "2", tipo: "geral", rede: true },
    { id: "c", nome: "Loja C", mun: "2", tipo: "geral", sit: "encerrada" }, { id: "d", nome: "Rede D", mun: "3", tipo: "geral", rede: true, sit: "incerta" }],
  cnpj: { ufs: { BR: [9, 1], SC: [4, 1], SP: [5, 1], AC: [0, 0] } }, cnpj_ano: { SC: [[2015, 1, 2, 30], [2014, 1, 0, 0]], SP: [[2015, 3, 4, 50]] },
};
test("menus: a busca acha por parte do nome, sem acento e em qualquer ordem (CA-19.2)", () => {
  const todas = ["Todas", "São Paulo", "Rio de Janeiro", "Livraria & sebo"], acha = (q) => todas.filter((r) => M.opcaoCombina(r, q));
  assert.deepEqual([acha("sao"), acha("janeiro RIO"), acha("e sebo"), acha("  "), acha("xyz")], [["São Paulo"], ["Rio de Janeiro"], ["Livraria & sebo"], todas, []]);
});
test("livrarias: filtros por nome ou bairro sem acento, UF, cidade, tipo, rede e situação (CA-40.8)", () => {
  const ids = (f) => M.filtrarLivrarias(JLV, f).map((l) => l.id).join("");
  assert.deepEqual([ids({}), ids({ q: "acai" }), ids({ q: "centro" }), ids({ uf: "SP" }), ids({ cidade: "2" }), ids({ tipo: "sebo" }), ids({ rede: "sim" }), ids({ rede: "nao" }), ids({ sit: "ativa" }), ids({ sit: "incerta" })],
    ["abcd", "a", "a", "bcd", "bc", "a", "bd", "ac", "ab", "d"]);
});
test("livrarias: resumo conta rede e independentes só entre as ativas (CA-40.5)", () => {
  assert.deepEqual(M.resumoLivrarias(JLV, JLV.livrarias), { n: 4, ativas: 2, rede: 1, independentes: 1, sebos: 1, cidades: 3, ufs: 2, conferidas: 1 });
  assert.equal(M.resumoLivrarias(JLV, []).cidades, 0);
  const resto = "No resto do país, as livrarias ainda não foram conferidas.";
  assert.equal(M.avisoCadastro(JLV), `Uma cidade foi percorrida por inteiro: A. Em outras 2 cidades, a cobertura é parcial: 2 de rede e 1 independente. ${resto}`);
  assert.equal(M.avisoCadastro({ ...JLV, capitais: true, livrarias: JLV.livrarias.filter((l) => l.id !== "c") }), `As 27 capitais foram percorridas por inteiro. Em outras 2 cidades, o cadastro só tem lojas de rede por enquanto: são 2. ${resto}`);
});
test("livrarias: cidade sem registro é 'ainda não conferida', nunca zero (CA-40.2)", () => {
  assert.deepEqual(["1", "2", "9"].map((m) => M.coberturaCidade(JLV, m)), ["conferida", "parcial", "nao"]);
});
test("livrarias: série do CNPJ soma as UFs, em ordem, com a baixa em massa à parte (CA-40.3)", () => {
  assert.deepEqual(M.serieCnpjLivrarias(JLV), [{ ano: 2014, aberturas: 1, baixas: 0, lote: 0 }, { ano: 2015, aberturas: 4, baixas: 6, lote: 80 }]);
  assert.deepEqual(M.serieCnpjLivrarias(JLV, "SP"), [{ ano: 2015, aberturas: 3, baixas: 4, lote: 50 }]);
});
test("livrarias: filtro vai e volta pela URL, a cidade impõe a UF e valor desconhecido cai (CA-40.8)", () => {
  const f = { q: "sebo", uf: "SC", cidade: "1", tipo: "sebo", rede: "nao", sit: "ativa" };
  assert.deepEqual(M.livrariasDeTexto(M.livrariasParaTexto(f), JLV), f);
  assert.equal(M.livrariasDeTexto("cidade=2&uf=SC", JLV).uf, "SP");
  assert.equal(M.livrariasDeTexto("uf=AC", JLV).uf, "AC");
  assert.deepEqual(M.livrariasDeTexto("uf=BR&cidade=constructor&tipo=x&rede=1&sit=toString", JLV), { q: "", uf: "", cidade: "", tipo: "", rede: "", sit: "" });
});

// ---------- módulo Clubes do livro (RF-45) ----------
const CB = (x) => ({ nome: "Clube", municipio: "2611606", formato: "presencial", organizacao: "Biblioteca", organizacao_tipo: "biblioteca", situacao: "ativa", ...x });
const JC = { lugares: { 2611606: ["Recife", "PE"], 4205407: ["Florianópolis", "SC"] }, ufs: { PE: "Pernambuco", SC: "Santa Catarina" },
  clubes: [CB({ id: "a", gratuito: true }), CB({ id: "b", municipio: "4205407", rede: "leia-mulheres", foco: "autoras" }), CB({ id: "on", municipio: undefined, formato: "online", organizacao_tipo: "independente" }),
    CB({ id: "fechado", municipio: undefined, formato: "online", aberto: false }), CB({ id: "pe-on", formato: "online", gratuito: false })] };
test("clubes: filtros, on-line em grupo separado e custo não informado (CA-45.3, CA-45.6)", () => {
  const f = (x) => { const r = M.filtrarClubes(JC, x); return [r.aqui.map((c) => c.id), r.online.map((c) => c.id)]; };
  assert.deepEqual(f({}), [["a", "b", "on", "fechado", "pe-on"], []]);       // sem lugar escolhido, uma lista só
  assert.deepEqual(f({ uf: "PE" }), [["a", "pe-on"], ["on"]]);              // o on-line de lá não repete; o que não aceita gente nova não é oferecido
  assert.deepEqual(f({ q: "florianopolis" }), [["b"], ["on", "pe-on"]]);    // cidade digitada vale como lugar
  assert.deepEqual(f({ q: "autoras" }), [["b"], []]);
  assert.deepEqual(f({ gratis: true }), [["a"], []]);                       // vazio não é gratuito
  assert.deepEqual(f({ org: "rede" }), [["b"], []]);
  assert.deepEqual(JC.clubes.slice(0, 2).concat(JC.clubes[4]).map(M.custoClube), ["Gratuito", "Custo não informado", "Pago"]);
  const r = M.resumoClubes(JC.clubes);
  assert.deepEqual([r.clubes, r.cidades, r.presenciais, r.online, r.gratuitos, r.comCusto, r.rede], [5, 2, 2, 3, 1, 2, 1]);
});
test("clubes: filtros na URL, com o município levando o estado, e valor inválido ignorado (CA-45.6)", () => {
  const f = { q: "poesia", uf: "PE", mun: "2611606", formato: "online", org: "sesc", gratis: true };
  assert.deepEqual(M.clubesDeTexto(M.clubesParaTexto(f), JC), f);
  assert.equal(M.clubesParaTexto(M.clubesDeTexto("uf=xx&mun=1&formato=z&org=y&gratis=2", JC)), "");
});
test("clubes: conferido há mais de um ano, pela data de hoje (CA-45.12)", () => {
  assert.deepEqual(["2027-12-20", "2028-01-20"].map((hoje) => M.aConferir({ verificado_em: "2026-12-23" }, hoje)), [false, true]);
});

// ---------- perfil de município em qualquer página (RF-41) ----------
test("codigoMunicipio: só endereço de perfil de município, novo ou antigo (CA-41.4)", () => {
  assert.equal(M.codigoMunicipio("/leitura.html#/municipio/4205407"), "4205407");
  assert.equal(M.codigoMunicipio("#/cidade/2611606"), "2611606");
  for (const h of ["#/municipio/42", "#/uf/SC", "#/pessoa/municipio", "/livrarias/pe/recife/", "", null, undefined]) assert.equal(M.codigoMunicipio(h), null);
  assert.deepEqual(["4205407", "5300108", "9900000"].map(M.ufDoMunicipio), ["SC", "DF", null]);
});
test("registrosDoMunicipio: livrarias, editoras e eventos do lugar; edição itinerante conta (CA-41.1)", () => {
  const L = { livrarias: [{ id: "b", nome: "Beta", mun: "1" }, { id: "a", nome: "Alfa", mun: "1" }, { id: "c", nome: "Gama", mun: "2" }] };
  const E = { editoras: [{ id: "x", nome: "Xis", mun: "1" }, { id: "z", nome: "Zê", mun: "1", ind: 3 }] };
  const V = { eventos: [{ id: "f", nome: "Feira", municipio: "2" }, { id: "g", nome: "Gira", municipio: "3" }], edicoes: [{ evento: "g", municipio: "1" }] };
  const K = { concursos: [{ id: "k", nome: "Trovas", municipio: "1" }, { id: "w", nome: "Contos", municipio: "2" }] };
  const B = { clubes: [{ id: "q", nome: "Clube", municipio: "1", situacao: "ativa" }, { id: "s", nome: "Sumido", municipio: "1", situacao: "incerta" }] };
  const r = M.registrosDoMunicipio("1", { L, E, V, K, B });
  assert.deepEqual(r.clubes.map((x) => x.id), ["q"]); // sem prova recente fica fora
  assert.deepEqual(r.concursos.map((x) => x.id), ["k"]);
  assert.deepEqual([r.livrarias, r.editoras, r.eventos].map((xs) => xs.map((x) => x.id)), [["a", "b"], ["z", "x"], ["g"]]);
  assert.deepEqual(M.registrosDoMunicipio("9", { L: null, E: null, V: null }), { livrarias: [], editoras: [], eventos: [], concursos: [], clubes: [] }); // arquivo que não carregou
});

test("acervo da UFSC na busca: link, detalhe e índice à parte (CA-42.10)", () => {
  const ix = M.entradasUfsc({ l: ["Florianópolis (SC)"], e: [["Fulana", 7, 1850, 1900, 0], ["Só D'Eça", 0, 1850, 0, -1], ["Beltrano", "Beltrano_(poeta)", 0, 0, -1]] });
  assert.deepEqual(ix.map((e) => e.sub), ["1850–1900 · Florianópolis (SC) · abre no site da UFSC ↗", "nasc. 1850 · abre no site da UFSC ↗", "abre no site da UFSC ↗"]);
  assert.deepEqual(ix.map((e) => e.href), ["https://literaturabrasileira.ufsc.br/autores/?id=7", "https://dados.literaturabrasileira.ufsc.br/resource/S%C3%B3_D'E%C3%A7a",
    "https://dados.literaturabrasileira.ufsc.br/resource/Beltrano_(poeta)"]);
  assert.equal(M.buscar(ix, "d'eca")[0].rotulo, "Só D'Eça");
  const az = M.entradasUfsc({ l: [], e: [["Aluísio de Azevedo", 1, 0, 0, -1], ["Ana Azevedo", 2, 0, 0, -1]] });
  assert.equal(M.buscar(az, "azevedo", 1)[0].rotulo, "Aluísio de Azevedo"); // mais obras antes do nome mais curto
});

test("autores do Wikidata na busca: fonte, detalhe e link (CA-46.9, CA-46.10)", () => {
  const ix = M.entradasUfsc({ l: ["Recife (PE)"], e: [["Ana Poeta", "https://pt.wikipedia.org/wiki/Ana_Poeta", 1950, 0, 0], ["Ana Só", "https://www.wikidata.org/wiki/Q2", 0, 0, -1], ["Ana da UFSC", 7, 0, 0, -1]] });
  assert.deepEqual(ix.map((e) => [e.tipo, e.sub]), [["Wikipédia", "nasc. 1950 · Recife (PE) · abre na Wikipédia ↗"], ["Wikidata", "abre no Wikidata ↗"], ["Acervo da UFSC", "abre no site da UFSC ↗"]]);
  assert.equal(ix[0].href, "https://pt.wikipedia.org/wiki/Ana_Poeta");
});

test("rotaDePerfil: módulos e páginas estáticas, com endereço único por perfil (CA-44.4)", () => {
  const de = (h) => { const r = M.rotaDePerfil(new URL(h, "https://x.org/a/b/")); return r && M.enderecoDePerfil(r); };
  for (const [a, b] of [["/eventos#/evento/flip", "/eventos.html#/evento/flip"], ["/eventos/flip/", "/eventos.html#/evento/flip"], ["/concursos/c/", "/concursos.html#/concurso/c"], ["/clubes/c/", "/clubes.html#/clube/c"],
    ["/livrarias/sc/blumenau/l/", "/livrarias.html#/livraria/l"], ["/leitura.html#/uf/SC", "/leitura.html#/uf/SC"], ["/estados/SC/", "/premios.html#/uf/SC"], ["/premios/jabuti/2024/", "/premios.html#/edicao/jabuti/2024"],
    ["/pessoas/a/", "/premios.html#/pessoa/a"], ["/editoras/e/", "/premios.html#/editora/e"], ["/mapeamento/florianopolis/clubes/c/", "/mapeamento.html#/clube/c"], ["/mapeamento?m=2611606#/obra/a", "/mapeamento.html?m=2611606#/obra/a"],
    ["/editoras.html#/editora/Q2", "/editoras.html#/editora/Q2"]]) assert.equal(de(a), b, a);
  assert.deepEqual([{ id: "a", ind: 1, mapa: true }, { id: "a", mapa: true }, { id: "a" }, { wd: "Q2" }].map(M.enderecoDeEditora),
    ["/premios.html#/editora/a", "/mapeamento.html#/editora/a", "/editoras.html#/editora/a", "/editoras.html#/editora/Q2"]);
  assert.ok(M.mesmoPerfil(M.rotaDePerfil(new URL("https://x.org/pessoas/a/")), M.rotaDePerfil(new URL("https://x.org/premios#/pessoa/a"))) && !M.mesmoPerfil(null, null));
});

test("rotaDePerfil: perfis dos prêmios e do mapeamento, com e sem .html (RF-44)", () => {
  const r = (h) => M.rotaDePerfil(new URL(h, "https://x.org/sobre"));
  assert.deepEqual(r("/premios.html#/pessoa/fabio-garcia"), { pagina: "premios", mapa: "4205407", tipo: "pessoa", chave: "fabio-garcia" });
  assert.deepEqual(r("/mapeamento?m=2611606#/obra/a"), { pagina: "mapeamento", mapa: "2611606", tipo: "obra", chave: "a" });
  assert.equal(r("/premios#/regiao/Centro-Oeste").chave, "Centro-Oeste");
  assert.equal(r("/premios.html#/edicao/jabuti/2019").chave, "jabuti/2019");
  for (const fora of ["#/pessoa/a", "/premios.html#/grafico/funil", "/eventos.html#/clube/a", "/pessoas/", "/premios/jabuti/", "/livrarias/sc/florianopolis/", "/mapeamento/florianopolis/", "/constructor.html#/uf/SC"])
    assert.equal(r(fora), null, fora);
});
