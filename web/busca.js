// Busca no cabeçalho (RF-21, D23): combobox sobre metricas.indiceBusca/buscar, determinística e sem IA.
import * as M from "./metricas.js";
import { $, esc, fecharAnimado } from "./ui.js";
import { abrirMunicipio } from "./municipio.js"; // também liga o perfil de município em toda página (RF-41)

// Destaca no rótulo original o trecho que casou com o termo (comparando sem acento e sem caixa).
function destacar(rotulo, termo) {
  const t = M.normalizar(termo).split(" ")[0];
  if (!t) return esc(rotulo);
  let norm = "";
  const pos = [];
  [...rotulo].forEach((c, i) => { for (const n of c.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()) { norm += n; pos.push(i); } });
  const k = norm.indexOf(t);
  if (k < 0) return esc(rotulo);
  const chars = [...rotulo], ini = pos[k], fim = pos[k + t.length - 1] + 1;
  return `${esc(chars.slice(0, ini).join(""))}<mark>${esc(chars.slice(ini, fim).join(""))}</mark>${esc(chars.slice(fim).join(""))}`;
}

// Digitar numa busca da página encolhe a lista de resultados; perto do fim, faltaria altura e a tela pularia para cima.
// Segura a altura do main enquanto se digita e, depois que a lista assenta, deixa só o que falta para a rolagem não mudar.
function segurarRolagem() {
  const main = $("main");
  let espera;
  document.addEventListener("input", (e) => {
    if (!main || !e.target.matches('main input[type="search"]')) return;
    main.style.minHeight = `${main.offsetHeight}px`;
    clearTimeout(espera);
    espera = setTimeout(() => {
      const y = scrollY;
      main.style.minHeight = "";
      const falta = y + innerHeight - document.documentElement.scrollHeight;
      if (falta > 0) main.style.minHeight = `${main.offsetHeight + falta}px`;
      if (scrollY !== y) scrollTo({ top: y, behavior: "instant" });
    }, 400);
  }, true);  // captura: antes de a página filtrar
}

// prefixo: "" no painel; "premios.html" nas outras páginas (as rotas #/… vivem no painel de prêmios).
// D: dados do painel de prêmios (índice rico), ou null nas páginas que não o carregam (portal, outros módulos).
// busca.json (CA-31.5) entra no primeiro foco ou digitação, só com o que o índice da página ainda não tem (CA-21.4).
export function montarBusca(D, prefixo = "") {
  segurarRolagem();
  const indice = D ? M.indiceBusca(D) : [];
  const campo = $("#busca-global"), lista = $("#busca-resultados");
  let extra = null;
  const carregarExtra = () => (extra ??= fetch("/busca.json").then((r) => r.ok ? r.json() : { tipos: [], e: [] })
    .then((J) => { indice.push(...M.entradasBusca(J, indice)); }).catch(() => {}));
  // Acervo da UFSC (CA-42.10): arquivo à parte, pedido ao digitar; os resultados daqui não esperam por ele.
  let acervo = null, pedido = null;
  const carregarAcervo = () => (pedido ??= fetch("/autores-ufsc/busca.json").then((r) => r.ok ? r.json() : { l: [], e: [] }).catch(() => ({ l: [], e: [] }))
    .then((J) => { acervo = M.entradasUfsc(J); if (!lista.hidden && campo.value.trim()) mostrar(true); }));
  // Piloto dos autores do BAU (CA-48.8): só no app local, até haver decisão sobre publicar.
  let bau = [], pedidoBau = null;
  const local = ["localhost", "127.0.0.1"].includes(location.hostname);
  if (local && location.pathname === "/pessoas/") import("./bau-autores.js").then(async (m) => {
    await m.completarLista();
    const aqui = new URL(location.href);
    if (!M.rotaDePerfil(aqui)) return;
    history.replaceState(null, "", location.pathname); // senão, o mesmo nome não abre de novo pela lista
    (await import("./perfil.js")).abrirPerfil(aqui);
  }).catch((e) => console.error(e));
  const carregarBau = () => (pedidoBau ??= import("./bau-autores.js").then((m) => m.entradas()).then((e) => { bau = e; if (!lista.hidden && campo.value.trim()) mostrar(true); }).catch((e) => console.error(e)));
  let itens = [], ativo = -1;

  const ir = (e) => {
    fechar();
    campo.value = "";
    campo.blur();
    if (/^https:/.test(e.href)) { window.open(e.href, "_blank", "noopener,noreferrer"); return; }
    const mun = M.codigoMunicipio(e.href);
    if (mun) return abrirMunicipio(mun);
    // "#…" e "?…" (filtro na URL) vivem no painel: fora dele ganham o prefixo "premios.html".
    const href = /^[#?]/.test(e.href) && prefixo ? `${prefixo}${e.href}` : e.href;
    if (href.startsWith("#")) { location.hash = href; return; }
    // Filtro na URL (edição de um prêmio, CA-26.12): mescla com os filtros das outras partes, sem apagá-los.
    const destino = new URL(href, location.href);
    if (destino.search && destino.pathname === location.pathname) {
      const q = new URLSearchParams(location.search);
      for (const [k, v] of destino.searchParams) q.set(k, v);
      destino.search = q.toString();
    }
    // Perfil abre por cima da página em que a pessoa está (RF-44); se a janela não carregar, o endereço leva até ele.
    if (M.rotaDePerfil(destino)) return void import("./perfil.js").then((m) => m.abrirPerfil(destino)).catch(() => location.assign(destino.href));
    location.assign(destino.href);
  };
  const marcar = (i) => {
    ativo = i;
    [...lista.children].forEach((li, k) => li.setAttribute("aria-selected", String(k === i)));
    campo.setAttribute("aria-activedescendant", i >= 0 ? `busca-op-${i}` : "");
    // Rola só a lista: scrollIntoView rolaria também a página, porque a barra fixa fica na faixa do scroll-padding-top.
    const li = lista.children[i];
    if (li) lista.scrollTop = Math.min(li.offsetTop, Math.max(lista.scrollTop, li.offsetTop + li.offsetHeight - lista.clientHeight));
  };
  const fechar = () => { if (lista.hidden) return; campo.setAttribute("aria-expanded", "false"); fecharAnimado(lista); };
  const mostrar = async (manter) => {
    await carregarExtra();
    const termo = campo.value.trim(), noAcervo = termo.length > 2, antes = manter === true ? itens[ativo] : null; // o acervo chegou depois: a linha marcada continua
    if (!termo) return fechar();
    if (noAcervo) carregarAcervo();
    if (noAcervo && local) carregarBau();
    itens = [...M.buscar(indice, termo, 12), ...(noAcervo && acervo ? M.buscar(acervo, termo, 6) : []), ...(noAcervo ? M.buscar(bau, termo, 6) : [])];
    lista.innerHTML = itens.length
      ? itens.map((e, i) => `<li id="busca-op-${i}" role="option" aria-selected="false" data-i="${i}">
          <span class="busca-tipo">${esc(e.tipo)}${/^https:/.test(e.href) ? "\u00a0↗" : ""}</span><span class="busca-txt"><b>${destacar(e.rotulo, campo.value)}</b><small>${esc(e.sub)}</small></span></li>`).join("")
      : `<li class="busca-vazio" role="option" aria-disabled="true">${noAcervo && !acervo ? "Procurando em outras fontes…" : `Nada encontrado para “${esc(termo)}”.`}</li>`;
    lista.hidden = false;
    campo.setAttribute("aria-expanded", "true");
    marcar(itens.length ? Math.max(0, itens.indexOf(antes)) : -1);
  };

  campo.addEventListener("input", mostrar);
  campo.addEventListener("focus", () => { if (campo.value.trim()) mostrar(); });
  campo.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (lista.hidden) return mostrar();
      if (itens.length) marcar((ativo + (e.key === "ArrowDown" ? 1 : -1) + itens.length) % itens.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (itens[ativo]) ir(itens[ativo]);
    } else if (e.key === "Escape") {
      e.stopPropagation();
      if (!lista.hidden) fechar(); else { campo.value = ""; campo.blur(); }
    }
  });
  lista.addEventListener("pointerdown", (e) => e.preventDefault()); // mantém o foco no campo
  lista.addEventListener("click", (e) => { const li = e.target.closest("li[data-i]"); if (li) ir(itens[+li.dataset.i]); });
  lista.addEventListener("pointermove", (e) => { const li = e.target.closest("li[data-i]"); if (li && +li.dataset.i !== ativo) marcar(+li.dataset.i); });
  campo.addEventListener("blur", () => setTimeout(fechar, 120));
  // Atalhos: "/" fora de campos de texto, ou Ctrl/⌘+K em qualquer lugar.
  document.addEventListener("keydown", (e) => {
    const digitando = e.target.closest?.("input, textarea, [contenteditable]");
    if ((e.key === "/" && !digitando) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k")) { e.preventDefault(); campo.focus(); campo.select(); }
  });
}
