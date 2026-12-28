// Filtros da lista do blog (CA-49.5, D65). A lista já vem pronta do build: aqui só se escondem cartões, e o filtro fica no endereço.
const $ = (s) => document.querySelector(s);
const form = $("#bl-filtros"), tipo = $("#bl-tipo"), lugar = $("#bl-lugar");
const cartoes = [...document.querySelectorAll(".bl-cartao")];

const passa = (dados, f) => (!f.tipo || dados.tipo === f.tipo) && (!f.lugar || dados.lugares.split(" ").includes(f.lugar));

function aplicar(gravar) {
  const f = { tipo: tipo.value, lugar: lugar.value };
  let n = 0;
  for (const c of cartoes) n += !(c.hidden = !passa(c.dataset, f));
  $("#bl-conta").textContent = n ? `${n} texto${n > 1 ? "s" : ""}` : "Nenhum texto com esse filtro. Que tal enviar o primeiro?";
  if (!gravar) return;
  const q = new URLSearchParams(Object.entries(f).filter(([, v]) => v));
  try { history.replaceState(null, "", q.size ? `?${q}` : location.pathname); } catch { /* sem histórico, o filtro continua valendo */ }
}

if (form) {
  const q = new URLSearchParams(location.search);
  for (const [sel, k] of [[tipo, "tipo"], [lugar, "lugar"]]) if ([...sel.options].some((o) => o.value === q.get(k))) sel.value = q.get(k);
  form.hidden = false;
  form.addEventListener("submit", (e) => e.preventDefault());
  form.addEventListener("change", () => aplicar(true));
  aplicar(false);
}
