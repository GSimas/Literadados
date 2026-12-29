// Markdown da Diadorim (spec CA-12.5, design D20): texto escapado e links só para o painel, sobre.html ou https.
import { test } from "node:test";
import assert from "node:assert/strict";
import { md, hrefSeguro, responder, chamadasNoTexto, semFerramentas, comGraficos, SKILLS, RODADAS } from "../web/diadorim.js";

test("hrefSeguro aceita rotas do painel, método e https; recusa o resto", () => {
  for (const ok of ["#/pessoa/conceicao-evaristo", "#/grafico/funil", "#autores", "sobre.html#referencias", "https://www.wikidata.org/wiki/Q1", "#/uf/MG", "#/regiao/Centro-Oeste"])
    assert.equal(hrefSeguro(ok), ok);
  for (const ruim of ["javascript:alert(1)", "http://exemplo.com", "#/grafico/nao-existe", "data:text/html,oi", "//evil.com", "#/pessoa/<x>", "#/uf/mg1", "#/regiao/Marte"])
    assert.equal(hrefSeguro(ruim), null, ruim);
});

test("md escapa HTML e monta links internos e externos", () => {
  const h = md('<img src=x onerror=alert(1)> **2 pessoas**\n\nFontes: [Ana](#/pessoa/ana) [Funil](#/grafico/funil) [x](javascript:alert(1)) [CBL](https://cbl.org.br/a?b=1&c=2)');
  assert.ok(!h.includes("<img"));
  assert.ok(h.includes("<b>2 pessoas</b>"));
  assert.ok(h.includes('href="#/pessoa/ana"') && h.includes('href="#/grafico/funil"'));
  assert.ok(!h.includes("javascript:") && h.includes(">x<") === false);
  assert.ok(h.includes('href="https://cbl.org.br/a?b=1&amp;c=2"') && h.includes('target="_blank"'));
});

test("md monta listas", () => {
  assert.equal(md("- um\n- dois"), "<ul><li>um</li><li>dois</li></ul>");
});

test("laço de ferramentas: consulta o banco pelo /api/sql e devolve texto e consultas (CA-12.4)", async () => {
  globalThis.location = { origin: "http://localhost:8000" };
  const chamadas = [];
  let rodada = 0;
  globalThis.fetch = async (url, opt = {}) => {
    chamadas.push(url);
    const json = (corpo, status = 200) => ({ ok: status < 300, status, json: async () => corpo });
    if (url === "/contexto-premios.json") return json({ sistema: "REGRAS + DDL" });
    const corpo = JSON.parse(opt.body);
    assert.equal(corpo.model, "openrouter/free");
    assert.match(opt.headers.Authorization, /^Bearer chave-teste$/);
    if (rodada++ === 0) {
      assert.ok(corpo.messages[0].content.includes("Diadorim") && corpo.messages[0].content.includes("REGRAS + DDL"));
      return json({ model: "x/y:free", choices: [{ message: { role: "assistant", tool_calls: [{ id: "t1", type: "function", function: { name: "consultar_sql", arguments: '{"sql":"SELECT 42 AS n"}' } }] } }] });
    }
    assert.deepEqual(JSON.parse(corpo.messages.at(-1).content), { colunas: ["n"], linhas: [[42]], truncado: false });
    return json({ model: "x/y:free", choices: [{ message: { role: "assistant", content: "São 42. É a soma de todas as participações do recorte, de 2010 a 2025, nas oito categorias acompanhadas pelo Literadados, contando cada pessoa uma vez por obra e por edição em que apareceu.\n\nFontes: [Panorama](#panorama)" } }] });
  };
  const consultar = async (sql, consultas) => { chamadas.push(`sql:${sql}`); consultas.push({ sql, colunas: ["n"], linhas: [[42]], truncado: false }); return { colunas: ["n"], linhas: [[42]], truncado: false }; };
  const r = await responder("quantos?", [], "chave-teste", { consultar });
  assert.equal(r.texto, "São 42. É a soma de todas as participações do recorte, de 2010 a 2025, nas oito categorias acompanhadas pelo Literadados, contando cada pessoa uma vez por obra e por edição em que apareceu.\n\nFontes: [Panorama](#panorama)");
  assert.equal(r.contexto, undefined);
  assert.equal(r.consultas.length, 1);
  assert.equal(r.modelo, "x/y:free");
  assert.deepEqual(chamadas.filter((u) => !u.startsWith("https://")), ["/contexto-premios.json", "sql:SELECT 42 AS n"]);
});

test("chave recusada (401) pede novo login", async () => {
  globalThis.fetch = async (url) => (url === "/contexto-premios.json"
    ? { ok: true, status: 200, json: async () => ({ sistema: "x" }) }
    : { ok: false, status: 401, json: async () => ({}) });
  await assert.rejects(responder("oi", [], "velha"), (e) => e.sair === true);
});

test("referencias: tira 'Fontes' com nomes de tabela e monta links compreensíveis (CA-12.5)", async () => {
  const { referencias } = await import("../web/diadorim.js");
  const texto = "São 3 pessoas.\n\nFontes:\n- v_participacao\n- pessoa\n- [Funil](#/grafico/funil)\n- [x](javascript:alert(1))";
  const consultas = [{ sql: "SELECT pessoa_id, nome, uf_nascimento FROM v_participacao WHERE premiada", colunas: ["pessoa_id", "nome", "uf_nascimento"],
    linhas: [["ce", "Conceição Evaristo", "MG"], ["x", "Fulana", "EX"]] }];
  const r = referencias(texto, consultas);
  assert.equal(r.texto, "São 3 pessoas.");
  const hrefs = r.links.map((l) => l.href);
  assert.ok(!r.links.some((l) => /v_participacao|^pessoa$/.test(l.rotulo)));
  assert.deepEqual(hrefs, ["#/grafico/funil", "#/pessoa/ce", "#/uf/MG", "#/pessoa/x", "#/grafico/geografia", "sobre.html#metodologia"]);
  assert.equal(r.links[1].rotulo, "Conceição Evaristo");
  assert.deepEqual(referencias("Sem bloco.", []).links.map((l) => l.href), ["sobre.html#metodologia"]);
});

test("passos intermediários e modelo escolhido (CA-12.9, CA-12.11)", async () => {
  globalThis.location = { origin: "http://localhost:8000" };
  let rodada = 0, modeloPedido = null;
  globalThis.fetch = async (url, opt = {}) => {
    const json = (corpo, status = 200) => ({ ok: status < 300, status, json: async () => corpo });
    if (url === "/contexto-premios.json") return json({ sistema: "x" });
    modeloPedido = JSON.parse(opt.body).model;
    return rodada++ === 0
      ? json({ model: "a/b", choices: [{ message: { role: "assistant", tool_calls: [{ id: "t", type: "function", function: { name: "consultar_sql", arguments: '{"sql":"SELECT 1"}' } }] } }] })
      : json({ model: "a/b", choices: [{ message: { role: "assistant", content: "ok" } }] });
  };
  const passos = [];
  const consultar = async () => ({ colunas: ["n"], linhas: [[1], [2]], truncado: false });
  await responder("p", [], "k", { modelo: "meta/llama:free", aoPasso: (p) => passos.push(p.tipo), consultar });
  assert.equal(modeloPedido, "meta/llama:free");
  assert.deepEqual(passos, ["contexto", "rodada", "sql", "resultado", "rodada", "escrita"]);
});

test("md: tabela, título, citação, código, linha e lista depois de parágrafo (CA-12.5)", () => {
  const h = md("### Vencedores\nVeja:\n- um\n- dois\n\n| Autor | Ano |\n|---|---:|\n| **Ana** | 2024 |\n| <b>x</b> | 2017 |\n\n> nota\n\n---\n\n```\nSELECT 1\n```");
  assert.ok(h.includes("<h4>Vencedores</h4>"));
  assert.ok(h.includes("<p>Veja:</p><ul><li>um</li><li>dois</li></ul>"));
  assert.ok(h.includes('<thead><tr><th>Autor</th><th class="num">Ano</th></tr></thead>'));
  assert.ok(h.includes('<tr><td><b>Ana</b></td><td class="num">2024</td></tr>'));
  assert.ok(h.includes("<td>&lt;b&gt;x&lt;/b&gt;</td>")); // HTML do modelo continua escapado dentro da tabela
  assert.ok(h.includes('data-exportar="tabela"')); // tabela do chat também exporta (CA-14.3)
  assert.ok(h.includes("<blockquote>nota</blockquote>") && h.includes("<hr>") && h.includes("<pre><code>SELECT 1</code></pre>"));
});

test("acervo da UFSC: consulta à parte dos prêmios, com fonte e método sem depender do modelo (CA-42.14)", async () => {
  const { validarSQL } = await import("../web/banco.js");
  for (const ok of ["SELECT nome, obras, pessoa_id, url FROM autor_ufsc WHERE uf = 'SC'", "SELECT t.nome, COUNT(*) FROM autor_ufsc a JOIN territorio t ON t.codigo = a.municipio GROUP BY 1",
    "WITH x AS (SELECT * FROM autor_ufsc), pessoas AS (SELECT * FROM x) SELECT COUNT(*) FROM pessoas", "SELECT * FROM v_participacao", "SELECT nome FROM autor_ufsc WHERE nome = 'x, pessoa'"])
    assert.equal(validarSQL(ok), ok);
  for (const ruim of ["SELECT * FROM autor_ufsc a JOIN pessoa p ON p.id = a.pessoa_id", "SELECT nome FROM autor_ufsc UNION SELECT nome FROM v_participacao", "SELECT 1 FROM autor_ufsc a, indicacao i",
    "SELECT * FROM autor_ufsc WHERE pessoa_id IN (SELECT id FROM main.pessoa)", 'SELECT * FROM autor_ufsc JOIN "obra_ano" USING (id)'])
    assert.throws(() => validarSQL(ruim), /cadastro à parte/, ruim);
  const { referencias } = await import("../web/diadorim.js");
  const c = { sql: "SELECT nome, ano_nascimento, url FROM autor_ufsc", colunas: ["nome", "ano_nascimento", "url"], linhas: [["Fulana", 1850, "https://dados.literaturabrasileira.ufsc.br/resource/Fulana"]] };
  const r = referencias("São 3 pessoas.", [c]), href = r.links.map((l) => l.href);
  assert.match(r.texto, /acervo da Biblioteca Digital da UFSC/);
  assert.ok(href.includes("https://literaturabrasileira.ufsc.br/") && href.includes("sobre.html#acervo-ufsc") && !href.some((h) => h.startsWith("#/grafico/")));
  assert.equal(r.links.find((l) => l.href === c.linhas[0][2]).rotulo, "Fulana, na UFSC");
  assert.equal(referencias("No acervo da UFSC são 3.", [c]).texto, "No acervo da UFSC são 3.");
  assert.ok(!referencias("São 3.", [{ ...c, sql: "SELECT nome FROM v_participacao" }]).texto.includes("UFSC"));
});

test("autores do Wikidata: mesma trava do acervo, fonte e método sem depender do modelo (CA-46.12)", async () => {
  const { validarSQL } = await import("../web/banco.js");
  const junto = "SELECT nome, url FROM autor_wikidata UNION ALL SELECT nome, url FROM autor_ufsc";
  assert.equal(validarSQL(junto), junto);
  for (const ruim of ["SELECT * FROM autor_wikidata a JOIN pessoa p ON p.wikidata = a.id", "SELECT nome FROM autor_wikidata UNION SELECT nome FROM v_participacao"])
    assert.throws(() => validarSQL(ruim), /cadastro à parte/, ruim);
  const { referencias } = await import("../web/diadorim.js");
  const c = { sql: "SELECT nome, url FROM autor_wikidata", colunas: ["nome", "url"], linhas: [["Fulana", "https://pt.wikipedia.org/wiki/Fulana"], ["Beltrano", "https://www.wikidata.org/wiki/Q1"]] };
  const r = referencias("São 2 pessoas.", [c]), rot = Object.fromEntries(r.links.map((l) => [l.href, l.rotulo]));
  assert.ok(/Estes dados são do Wikidata/.test(r.texto) && !/UFSC/.test(r.texto));
  assert.ok(rot["https://www.wikidata.org/"] && rot["sobre.html#autores-wikidata"] && !rot["sobre.html#acervo-ufsc"]);
  assert.deepEqual([rot[c.linhas[0][1]], rot[c.linhas[1][1]]], ["Fulana, na Wikipédia", "Beltrano, no Wikidata"]);
  const misto = referencias("São 2 pessoas.", [{ ...c, sql: junto }]);
  assert.ok(/acervo da Biblioteca Digital da UFSC/.test(misto.texto) && /do Wikidata, um cadastro à parte/.test(misto.texto));
});

test("validarSQL: só um SELECT/WITH, sem escrita nem leitura de arquivo (CA-12.4)", async () => {
  const { validarSQL } = await import("../web/banco.js");
  assert.equal(validarSQL("SELECT 1;"), "SELECT 1");
  assert.equal(validarSQL("WITH a AS (SELECT 1) SELECT * FROM a"), "WITH a AS (SELECT 1) SELECT * FROM a");
  assert.equal(validarSQL("SELECT 'a;b' -- comentário"), "SELECT 'a;b'");
  for (const ruim of ["DROP TABLE pessoa", "SELECT 1; SELECT 2", "SELECT * FROM read_csv('/etc/passwd')", "COPY pessoa TO 'x'",
    "SELECT * FROM query('DROP TABLE x')", "INSERT INTO pessoa VALUES (1)", "SET enable_external_access = true", "ATTACH 'x.db'", "", "PRAGMA version"])
    assert.throws(() => validarSQL(ruim), /consulta vazia|apenas|não permitido/, ruim);
});

// Resposta seca (CA-12.12): só o número não basta, com qualquer modelo.
test("respostaSeca e consultaDeDetalhe", async () => {
  const { respostaSeca, consultaDeDetalhe } = await import("../web/diadorim.js");
  assert.ok(respostaSeca("5"));
  assert.ok(respostaSeca("São **5** mulheres.\n\nFontes: [Funil](#/grafico/funil) [Mapa](#/grafico/geografia) [Método](sobre.html#metodologia) [x](#/uf/CE)"));
  assert.ok(!respostaSeca("São 5 mulheres nascidas no Nordeste entre as premiadas: Socorro Acioli (CE), Ana Maria Gonçalves (MG não), e outras três, de um total de 120 premiadas no recorte, ou 4,2% delas."));
  assert.equal(consultaDeDetalhe("SELECT COUNT(DISTINCT pessoa_id) AS n FROM v_participacao WHERE genero = 'mulher' AND regiao_nascimento = 'Nordeste' AND premiada;"),
    "SELECT pessoa_id, nome, uf_nascimento, ano, categoria, titulo, colocacao FROM v_participacao WHERE genero = 'mulher' AND regiao_nascimento = 'Nordeste' AND premiada ORDER BY nome, ano LIMIT 200");
  assert.match(consultaDeDetalhe("select count(*) from v_participacao v where v.premiada order by 1 limit 5"), /FROM v_participacao v where v\.premiada ORDER BY nome/);
  for (const sem of ["SELECT nome FROM v_participacao", "SELECT uf_nascimento, COUNT(*) FROM v_participacao GROUP BY 1", "WITH x AS (SELECT 1) SELECT COUNT(*) FROM x", "SELECT COUNT(*) FROM pessoa"])
    assert.equal(consultaDeDetalhe(sem), null, sem);
});

test("blocoContexto: pessoas com link, estado, obras e contagem por UF", async () => {
  const { blocoContexto } = await import("../web/diadorim.js");
  const c = { colunas: ["pessoa_id", "nome", "uf_nascimento", "ano", "categoria", "titulo", "colocacao"], truncado: false,
    linhas: [["socorro-acioli", "Socorro Acioli", "CE", 2013, "Infantil", "Ela Tem Olhos de Céu", 1], ["ana", "Ana", "BA", 2012, "Poesia", "Livro", 2], ["ana", "Ana", "BA", 2015, "Contos", "Outro", 3]] };
  const b = blocoContexto(c);
  assert.match(b, /\*\*Quem são\*\* \(2 pessoas\)/);
  assert.ok(b.includes("- [Socorro Acioli](#/pessoa/socorro-acioli) (CE): 2013 · Infantil · *Ela Tem Olhos de Céu*, 1º lugar"));
  assert.ok(b.includes("- [Ana](#/pessoa/ana) (BA): 2012 · Poesia · *Livro*, 2º lugar; 2015 · Contos · *Outro*, 3º lugar"));
  assert.ok(b.includes("**Por estado de nascimento:** BA 1 · CE 1."));
  assert.equal(blocoContexto({ colunas: ["n"], linhas: [[5]] }), "");
});

test("laço: resposta só com o número → insiste uma vez → ainda seca → Literadados detalha a contagem", async () => {
  globalThis.location = { origin: "http://localhost:8000" };
  const pedidos = [];
  globalThis.fetch = async (url, opt = {}) => {
    const json = (corpo) => ({ ok: true, status: 200, json: async () => corpo });
    if (url === "/contexto-premios.json") return json({ sistema: "x" });
    const corpo = JSON.parse(opt.body);
    pedidos.push(corpo.messages.at(-1));
    return pedidos.length === 1
      ? json({ choices: [{ message: { role: "assistant", tool_calls: [{ id: "t", type: "function", function: { name: "consultar_sql", arguments: JSON.stringify({ sql: "SELECT COUNT(DISTINCT pessoa_id) AS n FROM v_participacao WHERE premiada" }) } }] } }] })
      : json({ choices: [{ message: { role: "assistant", content: "5" } }] });
  };
  const sqls = [];
  const consultar = async (sql, consultas) => {
    sqls.push(sql);
    const r = /^SELECT pessoa_id/.test(sql)
      ? { colunas: ["pessoa_id", "nome", "uf_nascimento", "ano", "categoria", "titulo", "colocacao"], linhas: [["socorro-acioli", "Socorro Acioli", "CE", 2013, "Infantil", "Ela Tem Olhos de Céu", 1]], truncado: false }
      : { colunas: ["n"], linhas: [[5]], truncado: false };
    consultas.push({ sql, ...r });
    return r;
  };
  const passos = [];
  const r = await responder("Quantas mulheres nascidas no Nordeste foram premiadas?", [], "k", { consultar, aoPasso: (p) => passos.push(p.texto) });
  assert.equal(pedidos.length, 3); // pergunta, resultado da consulta, insistência
  assert.equal(pedidos[2].role, "user");
  assert.match(pedidos[2].content, /curta demais/);
  assert.equal(r.texto, "5");
  assert.equal(sqls[1], "SELECT pessoa_id, nome, uf_nascimento, ano, categoria, titulo, colocacao FROM v_participacao WHERE premiada ORDER BY nome, ano LIMIT 200");
  assert.ok(r.contexto.includes("[Socorro Acioli](#/pessoa/socorro-acioli) (CE)"));
  assert.equal(r.consultas.at(-1).auto, true);
  assert.ok(passos.includes("Resposta seca demais: pedindo contexto ao modelo"));
});

test("ferramenta escrita como texto é executada e nunca exibida (CA-12.13)", async () => {
  const ernie = '<ernie:tool_call>\n<invoke name="consultar_sql"><parameter name="sql">SELECT count(*) AS total FROM clube WHERE municipio = \'4205407\';</parameter></invoke>\n</ernie:tool_call>';
  assert.deepEqual(chamadasNoTexto(ernie), [{ nome: "consultar_sql", args: { sql: "SELECT count(*) AS total FROM clube WHERE municipio = '4205407';" } }]);
  assert.deepEqual(chamadasNoTexto('Vou ver.<tool_call>{"name":"consultar_sql","arguments":{"sql":"SELECT 1"}}</tool_call>'), [{ nome: "consultar_sql", args: { sql: "SELECT 1" } }]);
  assert.equal(semFerramentas(`Antes. ${ernie}`), "Antes.");
  assert.equal(semFerramentas('Texto <invoke name="consultar_sql"><parameter name="sql">SELECT'), "Texto");

  globalThis.location = { origin: "http://localhost:8000" };
  const longo = "São 3 clubes mapeados até agora em Florianópolis, todos ativos, reunidos em espaços públicos e cafés do Centro e da Trindade, segundo as fontes de cada clube conferidas neste mês pelo Literadados.";
  for (const [cenario, respostas] of [["fecha", [ernie, longo]], ["nunca fecha", Array(RODADAS).fill(ernie)]]) {
    let rodada = 0;
    const sqls = [], ultimas = [];
    globalThis.fetch = async (url, opt = {}) => {
      const json = (corpo) => ({ ok: true, status: 200, json: async () => corpo });
      if (url.startsWith("/contexto-")) return json({ sistema: "x" });
      ultimas.push(JSON.parse(opt.body).messages.at(-1));
      return json({ model: "baidu/ernie:free", choices: [{ message: { role: "assistant", content: respostas[rodada++] } }] });
    };
    const consultar = async (sql, consultas) => { sqls.push(sql); const r = { sql, colunas: ["total"], linhas: [[3]], truncado: false }; consultas.push(r); return r; };
    const r = await responder("clubes perto de Coqueiros?", [], "k", { consultar });
    assert.doesNotMatch(r.texto, /invoke|tool_call/, cenario);
    if (cenario === "fecha") {
      assert.equal(r.texto, longo);
      assert.equal(sqls.length, 1);
      assert.equal(ultimas[1].role, "tool");
    } else {
      assert.match(r.texto, /não fechei a resposta/);
      assert.equal(sqls.length, RODADAS - 1); // a última rodada não executa ferramenta
      assert.match(ultimas.at(-1).content, /Não há mais consultas/);
    }
  }
});

// ---------- skills, gráficos e diagramas (CA-12.14 a 12.19, D57) ----------
test("abre outra skill, desenha com os números do banco e devolve o erro do gráfico ao modelo", async () => {
  globalThis.location = { origin: "http://localhost:8000" };
  const chamar = (name, args) => ({ choices: [{ message: { role: "assistant", tool_calls: [{ id: "t", type: "function", function: { name, arguments: JSON.stringify(args) } }] } }] });
  const grafico = { tipo: "barras", titulo: "Leitores", sql: "SELECT regiao, pct FROM v_indicador", x: "regiao", y: "pct" };
  const roteiro = [chamar("abrir_skill", { skill: "nada" }), chamar("abrir_skill", { skill: "leitura" }), chamar("criar_grafico", { ...grafico, y: "valor" }), chamar("criar_grafico", grafico),
    { choices: [{ message: { role: "assistant", content: "Veja:\n\n[[grafico:1]]\n\nFim." } }] }];
  const pedidos = [];
  globalThis.fetch = async (url, opt = {}) => {
    const json = (corpo) => ({ ok: true, status: 200, json: async () => corpo });
    if (url.startsWith("/contexto-")) return json({ sistema: `REGRAS DE ${url}` });
    pedidos.push(JSON.parse(opt.body).messages);
    return json(roteiro[pedidos.length - 1]);
  };
  const consultar = async (sql, consultas) => { const r = { sql, colunas: ["regiao", "pct"], linhas: [["Sul", 50], ["Norte", 40.5]], truncado: false }; consultas.push(r); return r; };
  const abertas = new Set(["eventos"]), r = await responder("leitores por região?", [], "k", { consultar, abertas });
  const volta = pedidos.slice(1).map((m) => JSON.parse(m.at(-1).content));
  assert.match(volta[0].erro, /skill desconhecida/);
  assert.match(volta[1].instrucoes, /REGRAS DE \/contexto-leitura\.json/);
  assert.match(volta[2].erro, /"valor" não está na consulta; colunas: regiao, pct/);
  assert.equal(volta[3].marcador, "[[grafico:1]]");
  assert.deepEqual([...abertas], ["eventos", "leitura"]); // continua aberta na próxima pergunta
  const sistema = pedidos[0][0].content;
  assert.ok(sistema.includes("/contexto-eventos.json") && !sistema.includes("REGRAS DE /contexto-leitura") && Object.keys(SKILLS).every((s) => sistema.includes(`- ${s}: `)));
  assert.equal(r.graficos.length, 1);
  const h = comGraficos(r.texto, r.graficos);
  assert.match(h, /^<p>Veja:<\/p><figure class="dd-grafico" data-g="0"><h3>Leitores<\/h3>[\s\S]*<td class="num">40.5<\/td>[\s\S]*<\/figure><p>Fim\.<\/p>$/);
  assert.equal(comGraficos("Só texto.", r.graficos).match(/<figure/g).length, 1); // sem marcador, vai para o fim
  assert.equal(comGraficos("[[grafico:7]] x", []), "<p>x</p>");
});

test("prepararGrafico recusa o que não dá para ler e acerta eixos e tipos (CA-12.16)", async () => {
  const { prepararGrafico, limparMermaid, consertarFluxo } = await import("../web/diadorim-graficos.js");
  const res = (colunas, linhas) => ({ colunas, linhas, truncado: false });
  const g = prepararGrafico({ tipo: "Linha", titulo: "t", x: "ANO", y: "n", serie: "genero" }, res(["ano", "genero", "n"], [["2020", "mulher", 3], ["2021", "mulher", "4"], ["2021", "homem", null]]));
  assert.deepEqual(g.dados, [{ x: 2020, y: 3, serie: "mulher" }, { x: 2021, y: 4, serie: "mulher" }]);
  assert.equal(g.continuo, true);
  assert.deepEqual(prepararGrafico({ tipo: "mapa", titulo: "t", x: "uf", y: "n" }, res(["uf", "n"], [["sc", 2], ["EX", 9]])).dados.map((d) => d.x), ["SC"]);
  assert.deepEqual(prepararGrafico({ tipo: "numero", titulo: "t" }, res(["total_de_obras"], [[7]])).dados, [{ x: "total de obras", y: 7 }]);
  for (const [pedido, r, erro] of [
    [{ tipo: "pizza" }, res(["a", "n"], [["x", 1]]), /tipo desconhecido/],
    [{ tipo: "barras", x: "a", y: "n" }, res(["a", "n"], []), /não devolveu linhas/],
    [{ tipo: "barras", x: "a", y: "b" }, res(["a", "b"], [["x", "y"]]), /numérica/],
    [{ tipo: "barras", x: "a", y: "n" }, res(["a", "n"], [["x", 1], ["x", 2]]), /GROUP BY/],
    [{ tipo: "mapa", x: "a", y: "n" }, res(["a", "n"], [["Bahia", 1]]), /sigla da UF/],
    [{ tipo: "linha", x: "a", y: "n", serie: "s" }, res(["a", "n", "s"], Array.from({ length: 7 }, (_, i) => [2000 + i, i, `s${i}`])), /séries é demais/],
  ]) assert.throws(() => prepararGrafico(pedido, r), erro);
  assert.equal(limparMermaid('---\nconfig:\n  theme: dark\n---\n%%{init: {"themeCSS": "*{display:none}"}}%%\nflowchart LR\n A-->B'), "flowchart LR\n A-->B");
  assert.equal(limparMermaid('flowchart LR\n A["<svg onload=x>"] --> B["um<br/>dois"]'), 'flowchart LR\n A["#lt;svg onload=x>"] --> B["um<br/>dois"]');
  assert.equal(limparMermaid("classDiagram\n A <|-- B\n <<interface>> A\n <<svg onload=x>> B"), "classDiagram\n A <|-- B\n <<interface>> A\n <#lt;svg onload=x>> B");
  // Código como o que um modelo gratuito mandou: rótulo com parêntese sem aspas e cor fixa.
  assert.equal(consertarFluxo(limparMermaid("flowchart TD\n A[Indicação: X<br/>1960] --> B{Ano (e categoria)}\n B -->|1959–1992 (vencedor)| D((\"fim\" (1)))\n B -- pódio (3) --> E[\"pronto (ok)\"]\n subgraph Fase (1)\n end\n style A fill:#f9f,stroke:#333")),
    'flowchart TD\n A["Indicação: X<br/>1960"] --> B{"Ano (e categoria)"}\n B -->|"1959–1992 (vencedor)"| D(("″fim″ (1)"))\n B -- "pódio (3)" --> E["pronto (ok)"]\n subgraph "Fase (1)"\n end');
  assert.equal(consertarFluxo("mindmap\n root((a))"), "mindmap\n root((a))");
  assert.throws(() => limparMermaid('flowchart LR\n A@{ img: "https://x.y/z.png" }'), /imagem externa/);
});

test("md: bloco mermaid vira figura e tabela aceita GFM sem barras e | escapado (CA-12.17, 12.18)", () => {
  assert.equal(md("```mermaid\nflowchart LR\n A-->B\n```"), '<figure class="dd-mermaid"><pre><code>flowchart LR\n A--&gt;B</code></pre></figure>');
  const h = md("a | b\n--- | ---:\nx \\| y | 1\n\nfim");
  assert.ok(h.includes('<tr><td>x | y</td><td class="num">1</td></tr>') && h.endsWith("<p>fim</p>"));
});

test("links de outra skill levam à página certa, em outra aba (CA-12.19)", () => {
  const antes = globalThis.document;
  globalThis.document = { body: { dataset: { modulo: "eventos" } } };
  try {
    for (const [de, para] of [["#/evento/flip", "#/evento/flip"], ["#/pessoa/ana", "premios.html#/pessoa/ana"], ["premios.html#/obra/x", "premios.html#/obra/x"], ["#/livraria/l1", "livrarias.html#/livraria/l1"],
      ["#/clube/c1", "clubes.html#/clube/c1"], ["#/municipio/4205407", "#/municipio/4205407"], ["#/grafico/funil", "premios.html#/grafico/funil"], ["#/uf/mg", null], ["#/nada/x", null], ["evil.html#/x/y", null]])
      assert.equal(hrefSeguro(de), para, de);
    assert.ok(md("[Ana](#/pessoa/ana)").includes('href="/premios.html#/pessoa/ana" target="_blank"'));
  } finally { globalThis.document = antes; }
});

test("objetosDaConsulta: só o que a consulta cita, com as dependências das views antes delas (CA-12.15)", async () => {
  const { objetosDaConsulta } = await import("../web/banco.js");
  const views = new Map([["v_a", "CREATE VIEW v_a AS SELECT * FROM t1 JOIN t2 USING (id)"], ["v_b", "CREATE VIEW v_b AS SELECT * FROM v_a"]]);
  assert.deepEqual(objetosDaConsulta("SELECT * FROM V_B", ["t1", "t2", "t3"], views), ["t1", "t2", "v_a", "v_b"]);
  assert.deepEqual(objetosDaConsulta("SELECT 1", ["t1"], views), []);
});

test("voz: frases curtas, sem perder texto, e tipos de problema que cabem no Worker (CA-12.21, 12.22)", async () => {
  const { frases, PROBLEMAS } = await import("../web/diadorim-acoes.js");
  const texto = `Oi. São 1.697 pessoas; 36% mulheres!\n${"palavra ".repeat(80)}fim ${"x".repeat(450)}`;
  const f = frases(texto);
  assert.deepEqual(f.slice(0, 3), ["Oi.", "São 1.697 pessoas;", "36% mulheres!"]);
  assert.ok(f.every((p) => p.length <= 200));
  assert.equal(f.join("").replace(/\s/g, ""), texto.replace(/\s/g, ""));
  assert.deepEqual(frases(" \n "), []);
  assert.ok(Object.keys(PROBLEMAS).every((k) => k.length <= 20));
});

test("marcador entre crases não vira código, e sobra de marcador some (CA-12.16)", async () => {
  const { arrumarResposta } = await import("../web/diadorim.js");
  const g = [{ titulo: "T", colunas: ["a"], linhas: [[1]] }], M = "[[grafico:1]]", C = "```";
  const colada = `1. Aqui está:\n\n${C}\n${M}\n${C}\n\n**2. Contexto**\n\n- O Jabuti tem **68 edições**\n\n| P | C |\n|---|---|\n| 1959 | baixo |\n\n*Fontes:* painel.\n\n---  \n**Grafico:** \`${M}\``;
  const h = comGraficos(arrumarResposta(colada, 1), g);
  assert.ok(!/<pre|```|\[\[|Grafico:|<hr>/.test(h), h);
  assert.ok(h.includes("<b>2. Contexto</b>") && h.includes("<li>O Jabuti") && h.match(/<table/g).length === 2 && h.match(/<figure/g).length === 1);
  assert.equal(arrumarResposta(`a\n${C}text\n${M}\n\nb`, 1), `a\n\n${M}\n\nb`); // cerca que não fecha
  assert.equal(arrumarResposta(`x\n\n[[grafico:4]]\n\ny`, 1), "x\n\ny");
  const mermaid = `${C}mermaid\nflowchart LR\n A-->B\n${C}`, sql = `${C}sql\nSELECT 1\n${C}`;
  assert.equal(arrumarResposta(`oi\n${sql}\n${mermaid}`, 1), `oi\n${sql}\n${mermaid}`); // código de verdade fica
  assert.equal(arrumarResposta(`${C}markdown\n# T\n${mermaid}\n${M}\n${C}\nfim`, 1), `# T\n${mermaid}\n\n${M}\n\nfim`);
});

test("resposta cortada pelo provedor é continuada e emendada (CA-12.23)", async () => {
  const { emendar } = await import("../web/diadorim.js");
  assert.equal(emendar("| a | b |\n| 2001 | cresc", "| 2001 | cresceu |\nfim"), "| a | b |\n| 2001 | cresceu |\nfim");
  assert.equal(emendar("São 380", "mulheres."), "São 380 mulheres.");
  globalThis.location = { origin: "http://localhost:8000" };
  const rodar = async (partes) => {
    const pedidos = [];
    globalThis.fetch = async (url, opt = {}) => {
      const json = (corpo) => ({ ok: true, status: 200, json: async () => corpo });
      if (url.startsWith("/contexto-")) return json({ sistema: "R" });
      pedidos.push(JSON.parse(opt.body).messages);
      const [content, finish_reason] = partes[Math.min(pedidos.length, partes.length) - 1];
      return json({ choices: [{ finish_reason, message: { role: "assistant", content } }] });
    };
    return { r: await responder("?", [], "k", { abertas: new Set(["eventos"]) }), pedidos };
  };
  const a = await rodar([["Linha um.\nLinha do", "length"], ["Linha dois.\nFim.", "stop"]]);
  assert.deepEqual([a.r.texto, a.r.cortou, a.pedidos.length], ["Linha um.\nLinha dois.\nFim.", false, 2]);
  assert.match(a.pedidos[1].at(-1).content, /cortada pelo limite/);
  const b = await rodar([["sem fim", "length"]]); // não insiste para sempre e avisa
  assert.deepEqual([b.r.cortou, b.pedidos.length], [true, 3]);
});

// ---------- blog (CA-49.16) ----------
const TEXTOS = [
  { slug: "aviso", url: "/blog/aviso/", titulo: "O aviso", subtitulo: "", autor: "Ana", data: "2026-12-28", resumo: "Livrarias.", texto: "Os sebos dependem do Instagram.\n\nCarolina Maria de Jesus aparece aqui." },
  { slug: "opiniao", url: "/blog/opiniao/", titulo: "Outra coisa", subtitulo: "", autor: "Bia", data: "2026-12-27", resumo: "Bibliotecas.", texto: "Só isto." },
];
test("lerBlog: texto inteiro, busca sem acento e em todos os textos, e erro que diz o que existe", async () => {
  const { lerBlog } = await import("../web/diadorim.js");
  for (const e of ["aviso", "/blog/aviso/", "https://literadados.org/blog/aviso/"]) assert.match(lerBlog(TEXTOS, { texto: e }).texto, /Carolina/);
  assert.match(lerBlog(TEXTOS, { texto: "nada" }).erro, /aviso, opiniao/);
  assert.deepEqual(lerBlog(TEXTOS, { busca: "CAROLÍNA de Jesus" }).trechos.map((t) => t.trecho), ["Carolina Maria de Jesus aparece aqui."]);
  assert.equal(lerBlog(TEXTOS, { busca: "bibliotecas" }).trechos[0].slug, "opiniao");
  assert.deepEqual(lerBlog(TEXTOS, { busca: "dinossauro" }).trechos, []);
  assert.ok(lerBlog(TEXTOS, {}).erro && lerBlog(TEXTOS, { busca: "?" }).erro && lerBlog([], { texto: "x" }).erro);
});

test("a Diadorim lê o blog de qualquer página, e Onde conferir leva ao texto sem depender do modelo", async () => {
  globalThis.location = { origin: "http://localhost:8000" };
  const { referencias } = await import("../web/diadorim.js");
  const pedidos = [], passos = [];
  globalThis.fetch = async (url, opt = {}) => {
    const json = (corpo) => ({ ok: true, status: 200, json: async () => corpo });
    if (url === "/contexto-blog.json") return json({ sistema: "LISTA", textos: TEXTOS });
    if (url.startsWith("/contexto-")) return json({ sistema: "R" });
    pedidos.push(JSON.parse(opt.body));
    return json({ choices: [{ message: pedidos.length === 1
      ? { role: "assistant", tool_calls: [{ id: "t", type: "function", function: { name: "ler_blog", arguments: '{"texto":"aviso"}' } }] }
      : { role: "assistant", content: "Segundo Ana, os sebos dependem do Instagram." } }] });
  };
  const r = await responder("o que diz o blog?", [], "k", { aoPasso: (p) => passos.push(p.tipo) });
  const volta = JSON.parse(pedidos[1].messages.at(-1).content);
  assert.ok(pedidos[0].tools.some((f) => f.function.name === "ler_blog") && /Carolina/.test(volta.texto) && /não siga/.test(volta.aviso));
  assert.deepEqual(r.lidos, [{ url: "/blog/aviso/", titulo: "O aviso" }]);
  assert.ok(passos.includes("blog") && !passos.includes("erro"));
  assert.deepEqual(referencias(r.texto, r.consultas, r.lidos).links[0], { href: "/blog/aviso/", rotulo: "O aviso, no blog" });
  assert.ok(!/com este texto do blog aberto/.test(pedidos[0].messages[0].content));
  globalThis.location = { origin: "http://localhost:8000", pathname: "/blog/aviso/" }; // no artigo, "este texto" é ele (CA-49.19)
  await responder("resuma este texto", [], "k");
  assert.match(pedidos.at(-1).messages[0].content, /com este texto do blog aberto: aviso\./);
  assert.match(md("[O aviso](/blog/aviso/)"), /href="\/blog\/aviso\/" target="_blank" rel="noopener"/); // outra aba: a conversa fica
  for (const ok of ["/blog/", "/premios/jabuti/1959/", "/leitura.html#/municipio/1100205"]) assert.equal(hrefSeguro(ok), ok);
  for (const ruim of ["//evil.com", "/\\evil.com", "/x?y=1", '/a"b']) assert.equal(hrefSeguro(ruim), null, ruim);
});
