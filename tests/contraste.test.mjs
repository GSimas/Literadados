// Contraste AA dos tokens de cor nos dois temas (spec CA-19.7). Rodar: node --test tests/*.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../web/style.css", import.meta.url), "utf8");
const bloco = (seletor) => {
  const i = css.indexOf(`${seletor} {`);
  assert.ok(i >= 0, `bloco ${seletor} não achado`);
  return css.slice(i, css.indexOf("}", i));
};
const tokens = (txt) => Object.fromEntries([...txt.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\b/g)].map((m) => [m[1], m[2]]));
const claro = tokens(bloco(":root"));
const escuro = { ...claro, ...tokens(bloco(':root[data-theme="dark"]')) };

const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contraste = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// Pares de texto × fundo que aparecem na interface.
const PARES = [
  ...["tinta", "tinta-2", "muted", "link"].flatMap((t) => ["pagina", "superficie", "superficie-2"].map((f) => [t, f])),
  ["tinta", "marca-suave"], ["link", "marca-suave"], ["sobre-marca", "marca"], ["erro", "superficie"],
];
// Pares que só existem num dos temas (CA-19.14): a ficha é limão no claro; o título é limão no escuro.
const SO_CLARO = ["tinta", "tinta-2", "link"].map((t) => [t, "limao"]);

for (const [nome, T] of [["claro", claro], ["escuro", escuro]]) {
  test(`contraste AA no tema ${nome}`, () => {
    const falhas = [...PARES, ...(nome === "claro" ? SO_CLARO : [])].filter(([t, f]) => {
      assert.ok(T[t] && T[f], `token ausente: --${t} ou --${f}`);
      return contraste(T[t], T[f]) < 4.5;
    }).map(([t, f]) => `--${t} sobre --${f}: ${contraste(T[t], T[f]).toFixed(2)}`);
    assert.deepEqual(falhas, []);
  });
}

test("cor de cada módulo dá contraste AA com o texto dela (CA-19.14)", () => {
  const cor = (v) => v.startsWith("#") ? v : claro[v.slice(6, -1)];
  const mods = [...css.matchAll(/--mod: ([^;]+); --sobre-mod: ([^;]+);/g)];
  assert.equal(mods.length, 9);
  for (const [, m, t] of mods) assert.ok(contraste(cor(m), cor(t)) >= 4.5, `${t} sobre ${m}: ${contraste(cor(m), cor(t)).toFixed(2)}`);
});

test("títulos e números do tema escuro têm contraste AA", () => {
  for (const t of ["cor-titulo", "cor-numero"]) for (const f of ["pagina", "superficie"])
    assert.ok(contraste(escuro[t], escuro[f]) >= 4.5, `--${t} sobre --${f}`);
});

test("tema escuro automático e escolhido são iguais, inclusive nos tokens de forma", () => {
  const corpo = (txt) => txt.slice(txt.indexOf("{") + 1).replace(/\s+/g, " ").trim();
  assert.equal(corpo(bloco(':root:not([data-theme="light"])')), corpo(bloco(':root[data-theme="dark"]')));
});

test("o corte de papel nunca fica no link ou botão, onde apagaria o contorno de foco (CA-19.14)", () => {
  const regras = [...css.matchAll(/([^{}]+)\{([^{}]*clip-path:\s*var\(--corte[^{}]*)\}/g)].map((m) => m[1].trim());
  assert.ok(regras.length > 0);
  for (const r of regras) assert.ok(!/(^|[\s,])(a|button|\.btn[\w-]*|\.cartao-grafico)(:hover)?$/m.test(r), r);
});

test("Unbounded só entra nos títulos do tema escuro (CA-19.14)", () => {
  assert.match(css, /@font-face\s*{\s*font-family: "Unbounded";[^}]*font-display: swap;/);
  assert.match(bloco(':root[data-theme="dark"]'), /--fonte-h: "Unbounded", var\(--fonte\);/);
  assert.doesNotMatch(bloco(":root"), /--fonte-h/);  // no claro o token não existe, e o navegador não baixa a fonte
});
