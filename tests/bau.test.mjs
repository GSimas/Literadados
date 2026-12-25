// Dados do BAU nos perfis (spec CA-48.6). Rodar: node --test tests/*.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { htmlLivros } from "../web/bau.js";
import { LOCAL } from "../web/ui.js";
import { fonteAno } from "../web/metricas.js";

test("livros do BAU: escapa o texto, avisa de homônimo e reedição, recolhe o que passa de 12", () => {
  const html = htmlLivros([["<b>Mar</b>", null, "Casa & Cia", "mar-1"], ...Array.from({ length: 13 }, (_, i) => [`L${i}`, 2000 + i, "", `l-${i}`])], "2026-12-25");
  assert.ok(html.includes("&lt;b&gt;Mar") && html.includes("sem ano · Casa &amp; Cia") && html.includes("Ver mais 2") && html.includes("25/12/2026"));
  assert.match(html, /outra pessoa com o mesmo nome/);
  assert.equal(LOCAL, false); // fora de localhost, nada do BAU carrega
  assert.deepEqual(fonteAno("bau:mar-1"), ["BAU", "https://bau.kafka.com.br/livros/mar-1"]);
});
