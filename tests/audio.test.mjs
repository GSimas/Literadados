// Áudio do blog em trechos (spec CA-49.21): o Safari só toca com 206, e avançar depende disso em todo navegador.
import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker/index.js";

const ASSETS = { fetch: async (r) => (r.url.includes("/nada/") ? new Response("", { status: 404 }) : new Response("0123456789", { headers: { "content-type": "audio/mpeg", etag: '"a"' } })) };
const pedir = (headers = {}, slug = "um", method = "GET") => worker.fetch(new Request(`https://x.test/blog/${slug}/audio.mp3`, { headers, method }), { ASSETS }, {});

test("devolve o trecho pedido, com o tamanho total", async () => {
  for (const [range, corpo, cr] of [["bytes=0-1", "01", "bytes 0-1/10"], ["bytes=7-", "789", "bytes 7-9/10"], ["bytes=-3", "789", "bytes 7-9/10"], ["bytes=8-99", "89", "bytes 8-9/10"], ["bytes=0-", "0123456789", "bytes 0-9/10"]]) {
    const r = await pedir({ range });
    assert.deepEqual([r.status, await r.text(), r.headers.get("content-range"), r.headers.get("content-type")], [206, corpo, cr, "audio/mpeg"], range);
  }
});

test("sem trecho, com trecho estranho ou arquivo trocado, vai inteiro; fora do arquivo é 416; ausente é 404", async () => {
  for (const h of [{}, { range: "bytes=-" }, { range: "bytes=0-1,3-4" }, { range: "bytes=0-1", "if-range": '"velho"' }]) {
    const r = await pedir(h);
    assert.deepEqual([r.status, await r.text(), r.headers.get("accept-ranges")], [200, "0123456789", "bytes"], JSON.stringify(h));
  }
  const fora = await pedir({ range: "bytes=10-" });
  assert.deepEqual([fora.status, fora.headers.get("content-range")], [416, "bytes */10"]);
  assert.equal((await pedir({ range: "bytes=0-1" }, "nada")).status, 404);
});
