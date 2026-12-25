// Aba Livros do módulo Leitura (spec RF-39, design D50): catálogo das obras da base e audiolivros. Importado por leitura.js só
// quando a aba abre; dados em livros.json (build.exportar_livros). O mercado do livro fica em leitura.js (mesmo código dos cartões).
import * as M from "./metricas.js";
import { $, fmt, fmtPct, nPequeno, esc, css, largura, larguraTexto, tabela, desenhar, vazio, estilo, melhorarSelect, cartaoKpi, corDe, ROT_GEN, LOCAL } from "./ui.js";

const pct = (n, total) => (total ? fmtPct((100 * n) / total) : "–");
const curto = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const ORDENS = { titulo: "Título", recentes: "Ano (recentes primeiro)", antigas: "Ano (antigas primeiro)", premios: "Indicações" };
const COL = (c) => (c === 1 ? "1º lugar" : c ? `${c}º lugar` : "indicada");

export async function montar() {
  const J = await fetch("livros.json").then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (!J) { $("#liv-kpis").innerHTML = `<p class="vazio">Não foi possível carregar o catálogo. Recarregue a página para tentar de novo.</p>`; return null; }
  if (LOCAL) { // ano do BAU onde só havia o da indicação (CA-48.6)
    const B = await import("./bau.js").then((m) => m.lerBau()).catch(() => null);
    for (const o of J.obras) {
      const b = B?.obras[o[0]];
      if (o[2] == null && b?.[0]) { o[2] = b[0]; o[3] = `bau:${b[2]}`; }
    }
  }
  const OBRAS = M.expandirObras(J);
  let filtro = M.obrasDeTexto(location.search, J), ordem = "titulo";
  const ed = (o) => J.editoras[o.ed];
  const nome = (p) => J.pessoas[p]?.[0] ?? p;

  // Barras horizontais com o nome à esquerda e o número na ponta (uma cor só, D50; gênero usa as cores do módulo Prêmios).
  function barras(el, dados, { rot, titulo, cor = () => css("--s1") }) {
    if (!dados.length) return vazio(el, "Nenhuma obra com esse dado no filtro.");
    const w = largura(el), maxNome = Math.floor((w * 0.42) / 6.6);
    const ls = dados.map((d, i) => ({ d, i, nome: curto(rot(d), maxNome), n: d.n }));
    const ml = Math.ceil(Math.max(...ls.map((l) => larguraTexto(l.nome)))) + 14;
    desenhar(el, Plot.plot({ style: estilo(), width: w, height: 16 + ls.length * 26, marginLeft: ml, marginRight: 52, marginTop: 4, marginBottom: 4, ariaLabel: titulo,
      x: { axis: null, domain: [0, Math.max(...ls.map((l) => l.n))] }, y: { axis: null, domain: ls.map((l) => l.i) },
      marks: [Plot.barX(ls, { x: "n", y: "i", fill: (l) => cor(l.d), insetTop: 4, insetBottom: 4, rx2: 4, tip: true, title: (l) => `${rot(l.d)}\n${fmt(l.n)}` }),
        Plot.text(ls, { x: 0, y: "i", text: "nome", dx: -8, textAnchor: "end", fill: css("--tinta") }),
        Plot.text(ls, { x: "n", y: "i", text: (l) => fmt(l.n), dx: 6, textAnchor: "start", fill: css("--tinta-2") })] }));
  }

  function renderNumeros(os, r) {
    const mulheres = r.genero.find((g) => g.k === "mulher")?.n ?? 0, comGenero = r.genero.filter((g) => g.k !== "nao_identificado").reduce((s, g) => s + g.n, 0);
    $("#liv-kpis").innerHTML = cartaoKpi("Obras", fmt(r.n), r.n === OBRAS.length ? "no catálogo do Literadados" : `de ${fmt(OBRAS.length)} no catálogo`)
      + cartaoKpi("Pessoas-autoras", fmt(r.pessoas), "distintas; cada uma conta uma vez")
      + cartaoKpi("Editoras", fmt(r.editoras), `${fmt(r.comEditora)} obras com editora conhecida`)
      + cartaoKpi("De grupo editorial", pct(r.deGrupo, r.comEditora), `${fmt(r.deGrupo)} de ${fmt(r.comEditora)} obras com editora${nPequeno(r.comEditora)}; o resto é independente ou sem grupo informado`)
      + cartaoKpi("Mulheres", pct(mulheres, comGenero), `${fmt(mulheres)} de ${fmt(comGenero)} pessoas com gênero identificado${nPequeno(comGenero)}`)
      + cartaoKpi("Ano de publicação conferido", pct(r.comAnoPub, r.n), `${fmt(r.comAnoPub)} de ${fmt(r.n)}; as outras usam o ano da 1ª indicação`);
  }

  function renderAnos(os) {
    const el = $("#g-liv-anos"), com = os.filter((o) => o.ano != null);
    const porAno = [...d3.rollup(com, (v) => [v.filter((o) => !o.anoIndicacao).length, v.filter((o) => o.anoIndicacao).length], (o) => o.ano)].sort((a, b) => a[0] - b[0]);
    const nInd = com.filter((o) => o.anoIndicacao).length;
    $("#liv-anos-nota").textContent = `n = ${fmt(com.length)} obras${nPequeno(com.length)}. ${fmt(nInd)} sem ano de publicação conferido entram pelo ano da 1ª indicação (cinza). Fontes do ano: listas dos prêmios, Google Books e Open Library.`;
    tabela($("#t-liv-anos"), porAno, [{ rot: "Ano", k: 0 }, { rot: "Ano de publicação", f: (d) => fmt(d[1][0]), num: true }, { rot: "Ano da 1ª indicação", f: (d) => fmt(d[1][1]), num: true }]);
    if (!com.length) return vazio(el, "Nenhuma obra com ano no filtro.");
    const TIPOS = ["Ano de publicação", "Ano da 1ª indicação"];
    desenhar(el, Plot.plot({ style: estilo(), width: largura(el), height: 260, marginLeft: 40, marginTop: 12, ariaLabel: "Obras por ano",
      x: { label: null, tickFormat: "d" }, y: { label: "obras", grid: true },
      color: { domain: TIPOS, range: [css("--s1"), css("--s-na")], legend: true },
      marks: [Plot.rectY(com, Plot.binX({ y: "count" }, { x: "ano", interval: 1, fill: (o) => TIPOS[+o.anoIndicacao], insetLeft: 0.5, insetRight: 0.5, tip: true })), Plot.ruleY([0])] }));
  }

  function renderUfs(os, r) {
    barras($("#g-liv-ufs"), r.ufs.slice(0, 15), { rot: (d) => (d.k === "EX" ? "Exterior" : d.k), titulo: "Obras pela UF da sede da editora" });
    $("#liv-ufs-nota").textContent = `n = ${fmt(r.comUf)} obras de editora com estado informado, de ${fmt(r.n)}${nPequeno(r.comUf)}${r.ufs.length > 15 ? "; as 15 primeiras" : ""}. É a sede da editora, não o lugar onde o livro foi escrito.`;
    tabela($("#t-liv-ufs"), r.ufs, [{ rot: "UF da sede", f: (d) => (d.k === "EX" ? "Exterior" : d.k) }, { rot: "Obras", k: "n", num: true }, { rot: "Parte", f: (d) => pct(d.n, r.comUf), num: true }]);
  }

  function renderGenero(r) {
    const n = r.genero.reduce((s, g) => s + g.n, 0), atrib = r.genero.reduce((s, g) => s + g.atribuido, 0);
    barras($("#g-liv-genero"), r.genero, { rot: (d) => ROT_GEN[d.k] ?? d.k, titulo: "Pessoas-autoras por gênero", cor: (d) => corDe("genero", d.k) });
    $("#liv-genero-nota").textContent = `n = ${fmt(n)} pessoas distintas${nPequeno(n)}. ${fmt(atrib)} têm gênero atribuído pelo primeiro nome, sem fonte (marcado com *). Gênero de quem escreveu, não gênero literário.`;
    tabela($("#t-liv-genero"), r.genero, [{ rot: "Gênero", f: (d) => ROT_GEN[d.k] ?? d.k }, { rot: "Pessoas", k: "n", num: true }, { rot: "Parte", f: (d) => pct(d.n, n), num: true },
      { rot: "Atribuído pelo nome*", f: (d) => fmt(d.atribuido), num: true }]);
  }

  function renderRegioes(r) {
    barras($("#g-liv-regioes"), r.regioes, { rot: (d) => d.k, titulo: "Pessoas-autoras por região de nascimento" });
    $("#liv-regioes-nota").textContent = `n = ${fmt(r.comNascimento)} de ${fmt(r.pessoas)} pessoas com local de nascimento conhecido${nPequeno(r.comNascimento)}. Exterior = nascidas fora do Brasil.`;
    tabela($("#t-liv-regioes"), r.regioes, [{ rot: "Região", k: "k" }, { rot: "Pessoas", k: "n", num: true }, { rot: "Parte", f: (d) => pct(d.n, r.comNascimento), num: true }]);
  }

  function renderGrupos(r) {
    barras($("#g-liv-grupos"), r.grupos.slice(0, 12), { rot: (d) => d.k, titulo: "Obras por grupo editorial" });
    $("#liv-grupos-nota").textContent = `${fmt(r.deGrupo)} de ${fmt(r.comEditora)} obras com editora são de um grupo (${pct(r.deGrupo, r.comEditora)})${nPequeno(r.comEditora)}${r.grupos.length > 12 ? "; os 12 maiores" : ""}. As outras são de editora independente ou sem grupo informado.`;
    tabela($("#t-liv-grupos"), r.grupos, [{ rot: "Grupo", k: "k" }, { rot: "Obras", k: "n", num: true }, { rot: "Parte das obras com editora", f: (d) => pct(d.n, r.comEditora), num: true }]);
  }

  function renderLista(os) {
    const porTitulo = (a, b) => a.t.localeCompare(b.t, "pt-BR");
    const ls = [...os].sort(ordem === "recentes" ? (a, b) => (b.ano ?? 0) - (a.ano ?? 0) || porTitulo(a, b) : ordem === "antigas" ? (a, b) => (a.ano ?? 9999) - (b.ano ?? 9999) || porTitulo(a, b)
      : ordem === "premios" ? (a, b) => b.pr.length - a.pr.length || porTitulo(a, b) : porTitulo);
    $("#liv-lista-n").textContent = `${fmt(ls.length)} ${ls.length === 1 ? "obra" : "obras"} no filtro. * Sem ano de publicação conferido: vale o ano da 1ª indicação.`;
    tabela($("#t-livros"), ls, [{ rot: "Título", k: "t" }, { rot: "Autoria", f: (o) => o.aut.map(nome).join(", ") }, { rot: "Editora", f: (o) => ed(o)?.[0] ?? "" },
      { rot: "Grupo", f: (o) => ed(o)?.[1] ?? "" }, { rot: "Sede", f: (o) => ed(o)?.[2] ?? "" }, { rot: "Ano", f: (o) => (o.ano == null ? "" : `${o.ano}${o.anoIndicacao ? " *" : ""}`), num: true },
      { rot: "Prêmios", f: (o) => o.pr.map((p) => `${M.nomeCurto(p.premio_nome)} ${p.ano} (${p.categoria}, ${COL(p.colocacao)})`).join("; ") || (o.fl ? "Cenário de Florianópolis" : "") }]);
    // Links nas células (tabela() escapa texto): título → perfil do livro (RF-24), autoria → perfil da pessoa, ano → fonte.
    document.querySelectorAll("#t-livros tbody tr").forEach((tr, i) => {
      const o = ls[i], tds = tr.children, f = M.fonteAno(o.af);
      const perfil = o.pr.length ? `premios.html#/obra/${encodeURIComponent(o.id)}` : o.fl ? `mapeamento.html#/obra/${encodeURIComponent(o.id)}` : null;
      if (perfil) tds[0].innerHTML = `<a href="${esc(perfil)}">${esc(o.t)}</a>`;
      if (o.aut.length) tds[1].innerHTML = o.aut.map((p) => (J.pessoas[p] ? `<a href="premios.html#/pessoa/${esc(p)}">${esc(nome(p))}</a>${J.pessoas[p][2] ? "*" : ""}` : esc(p))).join(", ");
      if (f) tds[5].innerHTML = `<a href="${esc(f[1])}" rel="noopener" target="_blank" title="Ano da edição mais antiga em ${esc(f[0])}">${esc(o.ano)}</a>`;
    });
  }

  function renderAudio() {
    const ls = OBRAS.filter((o) => J.audio[o.id]);
    if (!ls.length) return void ($("#liv-audio").innerHTML = `<p class="muted">Nenhum livro da base tem página de audiolivro conferida ainda.</p>`);
    tabela($("#liv-audio"), ls, [{ rot: "Obra", k: "t" }, { rot: "Autoria", f: (o) => o.aut.map(nome).join(", ") }, { rot: "Plataformas", f: (o) => J.audio[o.id].map((a) => a[0]).join(", ") }]);
    document.querySelectorAll("#liv-audio tbody tr").forEach((tr, i) => {
      tr.children[2].innerHTML = J.audio[ls[i].id].map(([p, u]) => `<a href="${esc(u)}" rel="noopener" target="_blank">${esc(p)}</a>`).join(", ");
    });
  }

  function escreverUrl() {
    const q = new URLSearchParams({ aba: "livros" }), i = new URLSearchParams(location.search).get("i");
    if (i) q.set("i", i);
    for (const [k, v] of new URLSearchParams(M.obrasParaTexto(filtro))) q.set(k, v);
    history.replaceState(null, "", `${location.pathname}?${q}${location.hash}`);
  }

  function render() {
    const os = M.filtrarObras(J, OBRAS, filtro), r = M.resumoObras(J, os);
    $("#liv-limpar").hidden = !M.obrasParaTexto(filtro);
    renderNumeros(os, r); renderAnos(os); renderUfs(os, r); renderGenero(r); renderRegioes(r); renderGrupos(r); renderLista(os);
  }

  // ---------- filtros (numa linha, na URL; CA-39.3) ----------
  const opcoes = (sel, itens, atual) => { sel.innerHTML = itens.map(([v, r]) => `<option value="${esc(v)}">${esc(r)}</option>`).join(""); sel.value = atual; };
  function mudar(novo) {
    filtro = { ...filtro, ...novo };
    for (const k of ["ano", "ed", "uf", "pr", "cat"]) $(`#liv-${k}`).value = filtro[k];
    if (novo.q != null && $("#liv-q").value !== novo.q) $("#liv-q").value = novo.q;
    escreverUrl();
    render();
  }
  const anos = [...new Set(OBRAS.map((o) => o.ano).filter((a) => a != null))].sort((a, b) => b - a);
  const eds = Object.entries(J.editoras).sort((a, b) => a[1][0].localeCompare(b[1][0], "pt-BR"));
  const ufs = [...new Set(Object.values(J.editoras).map((e) => e[2]).filter(Boolean))].sort();
  opcoes($("#liv-ano"), [["", "Todos"], ...anos.map((a) => [a, a])], filtro.ano);
  opcoes($("#liv-ed"), [["", "Todas"], ...eds.map(([id, e]) => [id, e[0]])], filtro.ed);
  opcoes($("#liv-uf"), [["", "Todas"], ...ufs.map((u) => [u, u === "EX" ? "Exterior" : u]), [M.SEM_SEDE, "Sem estado informado"]], filtro.uf);
  opcoes($("#liv-pr"), [["", "Todos"], ...J.premios.map(([id, n]) => [id, M.nomeCurto(n)])], filtro.pr);
  opcoes($("#liv-cat"), [["", "Todas"], ...J.categorias.map((c) => [c, c])], filtro.cat);
  opcoes($("#liv-ordem"), Object.entries(ORDENS), ordem);
  for (const k of ["ano", "ed", "uf", "pr", "cat"]) $(`#liv-${k}`).addEventListener("change", (e) => mudar({ [k]: e.target.value }));
  $("#liv-ordem").addEventListener("change", (e) => { ordem = e.target.value; renderLista(M.filtrarObras(J, OBRAS, filtro)); });
  ["ano", "ed", "uf", "pr", "cat", "ordem"].forEach((k) => melhorarSelect($(`#liv-${k}`)));
  let espera;
  $("#liv-q").value = filtro.q;
  $("#liv-q").addEventListener("input", (e) => { clearTimeout(espera); espera = setTimeout(() => mudar({ q: e.target.value.trim() }), 200); });
  $("#liv-limpar").addEventListener("click", () => { mudar({ ...M.VAZIO_OBRAS }); $("#liv-q").focus(); });
  renderAudio();
  let w = 0;
  addEventListener("resize", () => { clearTimeout(espera); espera = setTimeout(() => { if (!$("#painel-livros").hidden && largura($("#g-liv-anos")) !== w) render(); }, 200); });
  return { mostrar() { escreverUrl(); w = largura($("#g-liv-anos")); render(); } };
}
