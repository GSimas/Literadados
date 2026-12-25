// Dados do BAU nos perfis (spec CA-48.6). Rodar: node --test tests/*.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { htmlLivros } from "../web/bau.js";
import * as M from "../web/metricas.js";
const { fonteAno } = M;

test("livros do BAU: escapa o texto, avisa de homônimo e reedição, recolhe o que passa de 12", () => {
  const html = htmlLivros([["<b>Mar</b>", null, "Casa & Cia", "mar-1"], ...Array.from({ length: 13 }, (_, i) => [`L${i}`, 2000 + i, "", `l-${i}`])], "2026-12-25");
  assert.ok(html.includes("&lt;b&gt;Mar") && html.includes("sem ano · Casa &amp; Cia") && html.includes("Ver mais 2") && html.includes("25/12/2026"));
  assert.match(html, /outra pessoa com o mesmo nome/);
  assert.deepEqual(fonteAno("bau:mar-1"), ["BAU", "https://bau.kafka.com.br/livros/mar-1"]);
});

test("autor do piloto tem endereço próprio, que abre a janela de perfil (CA-48.8)", () => {
  const href = M.enderecoDePerfil({ pagina: "pessoas", tipo: "bau", chave: "ana-nova" });
  assert.equal(href, "/pessoas/#/bau/ana-nova");
  assert.deepEqual(M.rotaDePerfil(new URL(href, "http://localhost")), { pagina: "pessoas", mapa: "4205407", tipo: "bau", chave: "ana-nova" });
});
