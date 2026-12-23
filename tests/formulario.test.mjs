// Formulário "Sugerir, corrigir ou sair" no Worker (spec CA-34.11): confere, guarda no D1, avisa por e-mail e nunca agradece por pedido perdido.
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import worker from "../worker/index.js";

const OK = { pedido: "remover", tipo: "pessoa", nome: "Beltrana", registro: "Fulana", descricao: "Tirar meus dados", contato: "a@b.c", "campo-isca": "" };
// D1 de mentira sobre um SQLite de verdade: o SQL do Worker roda mesmo.
function d1() {
  const db = new DatabaseSync(":memory:");
  const prepare = (sql) => ({ bind: (...v) => ({ sql, v }), sql, v: [] });
  return { prepare, batch: async (cs) => cs.forEach(({ sql, v }) => db.prepare(sql).run(...v)), linhas: () => db.prepare("SELECT * FROM pedido").all() };
}
async function enviar(campos, { env = {}, PEDIDOS = d1(), falhaAviso = false } = {}) {
  const avisos = [], espera = [];
  const AVISO = { send: async (m) => { if (falhaAviso) throw new Error("domínio não verificado"); avisos.push(m); } };
  const r = await worker.fetch(new Request("https://x.test/formulario", { method: "POST", body: new URLSearchParams(campos) }), { PEDIDOS, AVISO, ...env }, { waitUntil: (p) => espera.push(p) });
  await Promise.all(espera);
  return { r, avisos, PEDIDOS };
}

test("guarda só os campos conhecidos, no tamanho máximo, avisa e agradece", async () => {
  const { r, avisos: [m], PEDIDOS } = await enviar({ ...OK, registro: "Fulana\r\nBcc: x@y.z", descricao: "x".repeat(3000), intruso: "1" });
  assert.equal(r.status, 303);
  assert.equal(r.headers.get("location"), "https://x.test/mapeamento-obrigado.html");
  const [l] = PEDIDOS.linhas();
  assert.deepEqual([l.pedido, l.nome, l.contato, l.mensagem.length, l.robo], ["remover", "Beltrana", "a@b.c", 2000, 0]);
  assert.equal(m.to, "contato@guma.digital");
  assert.equal(m.replyTo, "a@b.c");
  assert.doesNotMatch(m.subject, /[\r\n]/);
});

test("nome, fonte e contato são opcionais; contato que não é e-mail não vira resposta", async () => {
  const { r, avisos } = await enviar({ pedido: "outro", tipo: "outro", registro: "Oi", descricao: "Olá", contato: "(48) 9999" });
  assert.equal(r.status, 303);
  assert.equal("replyTo" in avisos[0], false);
});

test("falha ao gravar não vira agradecimento: 502 com o e-mail, e sem aviso", async () => {
  for (const PEDIDOS of [undefined, { prepare: () => ({ bind: () => 0 }), batch: async () => { throw new Error("fora do ar"); } }]) {
    const { r, avisos } = await enviar(OK, { env: { PEDIDOS } });
    assert.equal(r.status, 502);
    assert.equal(avisos.length, 0);
    assert.match(await r.text(), /não foi recebido[\s\S]*contato@guma\.digital/);
  }
});

test("aviso que falha não perde o pedido, e robô fica marcado sem aviso", async () => {
  const semAviso = await enviar(OK, { falhaAviso: true });
  assert.equal(semAviso.r.status, 303);
  assert.equal(semAviso.PEDIDOS.linhas().length, 1);
  const robo = await enviar({ ...OK, "campo-isca": "oi" });
  assert.equal(robo.PEDIDOS.linhas()[0].robo, 1);
  assert.equal(robo.avisos.length, 0);
});

test("campo obrigatório vazio, excesso de envios e corpo grande não são guardados", async () => {
  const cheio = { LIMITE_FORM: { limit: async () => ({ success: false }) } };
  for (const [campos, env, status] of [[{ ...OK, registro: "  " }, {}, 400], [{ ...OK, descricao: "" }, {}, 400], [OK, cheio, 429]]) {
    const { r, avisos } = await enviar(campos, { env });
    assert.equal(r.status, status);
    assert.equal(avisos.length, 0);
  }
  const grande = new Request("https://x.test/formulario", { method: "POST", body: "a", headers: { "content-length": "99999" } });
  assert.equal((await worker.fetch(grande, {})).status, 413);
});

test("abrir /formulario direto leva ao formulário", async () => {
  const r = await worker.fetch(new Request("https://x.test/formulario"), {});
  assert.equal(r.headers.get("location"), "https://x.test/sobre.html#sugerir");
});

// Avaliação das respostas da Diadorim (CA-12.22)
test("feedback: grava o voto cortado no tamanho, recusa o que não serve e não finge gravar", async () => {
  const PEDIDOS = d1(), linhas = [];
  const batch = PEDIDOS.batch;
  PEDIDOS.batch = async (cs) => { linhas.push(cs[1].v); return batch(cs); };
  const mandar = (corpo, env = {}, cab = { "content-type": "application/json" }) => worker.fetch(new Request("https://x.test/feedback", { method: "POST", headers: cab, body: typeof corpo === "string" ? corpo : JSON.stringify(corpo) }), { PEDIDOS, ...env }, {});
  assert.equal((await mandar({ voto: "ruim", categoria: "grafico", comentario: "x".repeat(5000), pergunta: "p", intruso: "1" })).status, 201);
  assert.equal((await mandar({ voto: "bom", comentario: { a: 1 } })).status, 201);
  assert.deepEqual([linhas[0][1], linhas[0][2], linhas[0][3].length, linhas[1][3]], ["ruim", "grafico", 4000, ""]);
  assert.equal((await mandar({ voto: "talvez" })).status, 400);
  assert.equal((await mandar("null")).status, 400);
  assert.equal((await mandar("{")).status, 400);
  assert.equal((await mandar({ voto: "bom" }, {}, { "content-type": "text/plain" })).status, 415);
  assert.equal((await mandar({ voto: "bom" }, { LIMITE_FORM: { limit: async () => ({ success: false }) } })).status, 429);
  assert.equal((await mandar({ voto: "bom" }, { PEDIDOS: undefined })).status, 502);
  assert.equal(linhas.length, 2);
});
