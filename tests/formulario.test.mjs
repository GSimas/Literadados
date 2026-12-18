// Formulário "Sugerir, corrigir ou sair" no Worker (spec CA-34.11): confere, repassa ao Netlify e nunca agradece por pedido perdido.
import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker/index.js";

const OK = { pedido: "remover", tipo: "pessoa", registro: "Fulana", descricao: "Tirar meus dados", contato: "a@b.c", "campo-isca": "" };
async function enviar(campos, { status = 200, env = {}, cai = false } = {}) {
  const original = globalThis.fetch, idas = [];
  globalThis.fetch = async (url, op) => { idas.push([url, new URLSearchParams(op.body)]); if (cai) throw new Error("fora do ar"); return new Response("", { status }); };
  try { return [await worker.fetch(new Request("https://x.test/formulario", { method: "POST", body: new URLSearchParams(campos) }), env), idas]; }
  finally { globalThis.fetch = original; }
}

test("repassa só os campos conhecidos, no tamanho máximo, e agradece", async () => {
  const [r, [[url, b]]] = await enviar({ ...OK, descricao: "x".repeat(3000), intruso: "1", "form-name": "outro" });
  assert.equal(r.status, 303);
  assert.equal(r.headers.get("location"), "https://x.test/mapeamento-obrigado.html");
  assert.equal(url, "https://literadados.netlify.app/");
  assert.equal(b.get("form-name"), "mapeamento");
  assert.equal(b.get("registro"), "Fulana");
  assert.equal(b.get("descricao").length, 2000);
  assert.equal(b.has("intruso"), false);
});

test("falha no repasse não vira agradecimento: 502 com o e-mail", async () => {
  for (const op of [{ status: 404 }, { status: 500 }, { cai: true }]) {
    const [r] = await enviar(OK, op);
    assert.equal(r.status, 502);
    assert.match(await r.text(), /não foi recebido[\s\S]*contato@gustavosimas\.com/);
  }
});

test("campo obrigatório vazio, excesso de envios e corpo grande não são repassados", async () => {
  const cheio = { LIMITE_FORM: { limit: async () => ({ success: false }) } };
  for (const [campos, op, status] of [[{ ...OK, registro: "  " }, {}, 400], [OK, { env: cheio }, 429]]) {
    const [r, idas] = await enviar(campos, op);
    assert.equal(r.status, status);
    assert.equal(idas.length, 0);
  }
  const grande = new Request("https://x.test/formulario", { method: "POST", body: "a", headers: { "content-length": "99999" } });
  assert.equal((await worker.fetch(grande, {})).status, 413);
});

test("abrir /formulario direto leva ao formulário", async () => {
  const r = await worker.fetch(new Request("https://x.test/formulario"), {});
  assert.equal(r.headers.get("location"), "https://x.test/sobre.html#sugerir");
});
