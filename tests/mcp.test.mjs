// Servidor MCP do Literadados (spec CA-36.5 a 36.7, design D46). Roda o worker/index.js no Node com o web/ do build no lugar
// do binding ASSETS do Cloudflare. Rodar: node --test tests/*.test.mjs (depois de python build.py).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import worker, { responder, FERRAMENTAS } from "../worker/index.js";
import * as M from "../web/metricas.js";

const WEB = new URL("../web/", import.meta.url);
const ASSETS = {
  async fetch(req) {
    try {
      return new Response(await readFile(new URL("." + new URL(req.url).pathname, WEB)));
    } catch {
      return new Response("", { status: 404 });
    }
  },
};
const env = { ASSETS };
let n = 0;
const chamar = async (name, args) => (await responder({ jsonrpc: "2.0", id: ++n, method: "tools/call", params: { name, arguments: args } }, env)).result;
const post = (corpo, e = env, extra = {}) =>
  worker.fetch(new Request("https://x.test/mcp", { method: "POST", body: typeof corpo === "string" ? corpo : JSON.stringify(corpo), headers: { "content-type": "application/json", ...extra } }), e);
const lerJson = async (arq) => JSON.parse(await readFile(new URL(arq, WEB), "utf-8"));

test("initialize negocia a versão e devolve as regras do método", async () => {
  const r = (await responder({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {} } }, env)).result;
  assert.equal(r.protocolVersion, "2025-06-18");
  assert.ok(r.capabilities.tools && r.capabilities.resources);
  assert.match(r.instructions, /PISO/);
  const novo = (await responder({ jsonrpc: "2.0", id: 2, method: "initialize", params: { protocolVersion: "1999-01-01" } }, env)).result;
  assert.equal(novo.protocolVersion, "2025-11-25");
});

test("oito ferramentas, todas só leitura e com esquema", async () => {
  const { tools } = (await responder({ jsonrpc: "2.0", id: 3, method: "tools/list" }, env)).result;
  assert.deepEqual(tools.map((t) => t.name), ["buscar", "perfil_pessoa", "edicao", "obra", "estatisticas", "comparar_premios", "indicadores_leitura", "serie_leitura"]);
  for (const t of tools) {
    assert.equal(t.annotations.readOnlyHint, true, t.name);
    assert.equal(t.inputSchema.type, "object", t.name);
    assert.ok(!("run" in t));
  }
  assert.equal(FERRAMENTAS.length, 8);
});

test("estatisticas dá os números do painel (metricas.kpis) e bate com a API estática (seo.resumo)", async () => {
  const D = await lerJson("dados.json");
  M.juntar(D, await Promise.all(D.partes.map((p) => lerJson(p))));
  const k = M.kpis(M.filtrar(M.expandir(D), { premios: ["jabuti"], anoIni: 2010, anoFim: 2025 }));
  const r = (await chamar("estatisticas", { premio: "jabuti", de: 2010, ate: 2025 })).structuredContent;
  assert.equal(r.n_pessoas, k.pessoas);
  assert.equal(r.mulheres, k.mulheres);
  assert.equal(r.negras_piso, k.negras);
  assert.deepEqual(r.anos, [2010, 2025]);
  const total = (await chamar("estatisticas", { premio: "jabuti" })).structuredContent;
  const api = (await lerJson("api/v1/estatisticas/jabuti.json")).dados.total.lista;
  assert.equal(total.n_pessoas, api.pessoas);
  assert.equal(total.mulheres, api.mulheres);
  assert.equal(total.negras_piso, api.negras);
  const venc = (await chamar("estatisticas", { premio: "jabuti", etapa: "vencedora" })).structuredContent;
  assert.ok(venc.n_pessoas < total.n_pessoas);
});

test("comparar_premios: uma linha por prêmio, sem soma", async () => {
  const r = (await chamar("comparar_premios", { premios: ["jabuti", "oceanos"], de: 2015 })).structuredContent;
  assert.deepEqual(r.premios.map((p) => p.premio), ["jabuti", "oceanos"]);
  assert.ok(r.premios.every((p) => p.n_pessoas > 0));
  assert.ok(!("n_pessoas" in r));
  assert.match(r.aviso, /não some/);
});

test("erro de entrada volta como resultado com isError", async () => {
  for (const [nome, args] of [["estatisticas", {}], ["perfil_pessoa", { id: "ninguem-com-esse-id" }], ["perfil_pessoa", { id: "../dados" }],
    ["edicao", { premio: "jabuti", ano: 1800 }], ["serie_leitura", { indicador: "alfabetizacao", territorio: "XX" }]]) {
    const r = await chamar(nome, args);
    assert.equal(r.isError, true, `${nome} ${JSON.stringify(args)}`);
  }
  const r = await responder({ jsonrpc: "2.0", id: 9, method: "tools/call", params: { name: "apagar_tudo" } }, env);
  assert.equal(r.error.code, -32602);
});

test("buscar devolve id, link e endereço na API", async () => {
  const { resultados } = (await chamar("buscar", { texto: "conceicao evaristo", tipo: "Pessoa" })).structuredContent;
  assert.equal(resultados[0].id, "conceicao-evaristo");
  assert.equal(resultados[0].api, "/api/v1/pessoas/conceicao-evaristo.json");
  const p = (await chamar("perfil_pessoa", { id: resultados[0].id })).structuredContent;
  assert.equal(p.nome, "Conceição Evaristo");
  assert.ok(p.raca_trecho && p.raca_fonte, "raça só com fonte e trecho");
});

test("buscar acha editora e descreve o livro com autoria, prêmio e categoria", async () => {
  const achar = async (args) => (await chamar("buscar", args)).structuredContent.resultados;
  const [ed] = await achar({ texto: "companhia das letras", tipo: "Editora" });
  assert.equal(ed?.id, "companhia-das-letras");
  assert.equal(ed.api, "/api/v1/editoras/companhia-das-letras.json");
  const [livro] = await achar({ texto: "torto arado", tipo: "Livro" });
  assert.match(livro.detalhe, /Itamar Vieira Junior · Jabuti · Romance 2020/);
  assert.ok((await achar({ texto: "itamar vieira junior", tipo: "Livro" })).some((l) => l.id === "torto-arado"), "livro pelo nome do autor");
});

test("toda resposta com dados diz a licença, e a de Leitura é a da fonte (CA-36.9)", async () => {
  const lic = async (nome, args) => (await chamar(nome, args)).structuredContent.licenca;
  const padrao = (await lerJson("api/v1/index.json")).licenca;
  assert.equal(padrao, "CC BY 4.0");
  assert.equal(await lic("estatisticas", { premio: "jabuti", de: 2020, ate: 2020 }), padrao);
  assert.equal(await lic("comparar_premios", { de: 2020, ate: 2020 }), padrao);
  assert.equal(await lic("edicao", { premio: "jabuti", ano: 2020 }), padrao);
  assert.equal(await lic("obra", { id: "torto-arado" }), padrao);
  assert.match(await lic("perfil_pessoa", { id: "conceicao-evaristo" }), /menos a foto e o trecho/);
  assert.match(await lic("indicadores_leitura", {}), /^termos da fonte/);
  assert.match(await lic("serie_leitura", { indicador: "leitores", territorio: "BR" }), /^termos da fonte: .*Pró-Livro/);
});

test("edicao: ano sem lista devolve o motivo", async () => {
  const r = (await chamar("edicao", { premio: "abl", ano: 2018 })).structuredContent;
  assert.equal(r.sem_lista, true);
  assert.match(r.motivo, /suspenso/);
  const e = (await chamar("edicao", { premio: "jabuti", ano: 2020 })).structuredContent;
  assert.ok(e.categorias.length && e.resumo.lista.pessoas > 0);
});

test("leitura: catálogo e série de UF e de município", async () => {
  const { indicadores } = (await chamar("indicadores_leitura", { tema: "alfabetizacao" })).structuredContent;
  assert.ok(indicadores.some((i) => i.id === "alfabetizacao"));
  const uf = (await chamar("serie_leitura", { indicador: "alfabetizacao", territorio: "SP" })).structuredContent;
  assert.equal(uf.territorio.codigo, "35");
  assert.ok(uf.valores.length && uf.valores.every((v) => v.territorio === "35" && v.dimensao === "total"));
  const mun = (await chamar("serie_leitura", { indicador: "alfabetizacao", territorio: "4205407" })).structuredContent;
  assert.equal(mun.territorio.nome, "Florianópolis");
});

test("recursos: método e prêmios", async () => {
  const { resources } = (await responder({ jsonrpc: "2.0", id: 20, method: "resources/list" }, env)).result;
  assert.deepEqual(resources.map((r) => r.uri), ["literadados://metodo", "literadados://premios"]);
  const m = (await responder({ jsonrpc: "2.0", id: 21, method: "resources/read", params: { uri: "literadados://premios" } }, env)).result;
  assert.ok(JSON.parse(m.contents[0].text).some((p) => p.id === "jabuti"));
});

test("HTTP: GET 405, notificação 202, JSON inválido 400, corpo grande 413, limite 429, CORS", async () => {
  assert.equal((await worker.fetch(new Request("https://x.test/mcp"), env)).status, 405);
  assert.equal((await post({ jsonrpc: "2.0", method: "notifications/initialized" })).status, 202);
  assert.equal((await post("{não é json")).status, 400);
  assert.equal((await post(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping", params: { x: "a".repeat(70000) } }))).status, 413);
  const bloqueado = { ...env, LIMITE: { limit: async () => ({ success: false }) } };
  const r429 = await post({ jsonrpc: "2.0", id: 1, method: "ping" }, bloqueado);
  assert.equal(r429.status, 429);
  const r = await post({ jsonrpc: "2.0", id: 7, method: "ping" });
  assert.equal(r.headers.get("access-control-allow-origin"), "*");
  assert.deepEqual(await r.json(), { jsonrpc: "2.0", id: 7, result: {} });
  assert.equal((await worker.fetch(new Request("https://x.test/mcp", { method: "OPTIONS" }), env)).status, 204);
});
