// Módulo Editoras (spec RF-38, design D49): cadastro das editoras do Brasil. Dados em editoras.json; o perfil abre em janela (RF-44).
import * as M from "./metricas.js";
import { $, $$, fmt, fmtPct, nPequeno, esc, css, largura, larguraTexto, tabela, dica, desenhar, vazio, estilo, carregarGraficos, melhorarSelect, botaoExportarGrafico, textoSobre, luzNosBlocos, enxugar, cartaoKpi, linkMunicipio } from "./ui.js";
import { montarFundo, montarTema } from "./tema.js";
import { montarBusca } from "./busca.js";
import { montarDiadorim } from "./diadorim.js";
import { montarExportacao } from "./exportar.js";

const J = await fetch("editoras.json").then((r) => (r.ok ? r.json() : null)).catch(() => null);
const CNPJ = J?.cnpj;
const VAZIO = { q: "", uf: "", cidade: "", grupo: "", origem: "" };
const MEDIDAS = { cadastro: "Editoras do cadastro", ...(CNPJ ? { cnpj: "CNPJ ativos", taxa: "CNPJ ativos por 100 mil hab." } : {}) };
const ORDENS = { nome: "Nome", ind: "Indicações", ini: "Fundação (mais antigas)" };
let filtro = J ? M.editorasDeTexto(location.search, J) : VAZIO, medida = "cadastro", ordem = "nome", malha = null;
const cidade = (c) => (J.municipios[c] ? `${J.municipios[c][0]} (${J.municipios[c][1]})` : "");
const sede = (e) => cidade(e.mun) || e.uf || "";
const pct = (n, total) => (total ? fmtPct((100 * n) / total) : "–");
const plural = (n, um, varios) => `${fmt(n)} ${n === 1 ? um : varios}`;
const curto = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

function renderNumeros(eds) {
  const r = M.resumoCadastro(eds);
  $("#ed-kpis").innerHTML = cartaoKpi("Editoras", fmt(r.n), r.n === J.editoras.length ? "mapeadas até agora" : `de ${fmt(J.editoras.length)} no cadastro`)
    + cartaoKpi("Com obra indicada", pct(r.premio, r.n), `${fmt(r.premio)} de ${fmt(r.n)}${nPequeno(r.n)}`)
    + cartaoKpi("Cidades com sede", fmt(r.cidades), `em ${plural(r.ufs, "UF", "UFs")}; ${fmt(r.n - r.comUf)} sem estado informado`)
    + cartaoKpi("Em SP ou RJ", pct(r.eixo, r.comUf), `${fmt(r.eixo)} de ${fmt(r.comUf)} com estado informado${nPequeno(r.comUf)}`)
    + cartaoKpi("Ano mediano de fundação", r.anoMediano ?? "–", `n = ${fmt(r.comAno)} com ano no Wikidata${nPequeno(r.comAno)}`)
    + (CNPJ ? cartaoKpi("CNPJ ativos no Brasil", fmt(CNPJ.total), `edição de livros, <a href="leitura.html?i=editoras_cnpj">Receita Federal</a>, ${CNPJ.ano}; não muda com o filtro`) : "");
}

// Barras horizontais de uma medida, com o nome à esquerda (link, quando há perfil) e o número na ponta. `partes` = séries empilhadas.
function barras(el, dados, { rot, n, href = () => null, partes = null, titulo, rotulo }) {
  if (!dados.length) return vazio(el, "Nenhuma editora com esse dado no filtro.");
  const w = largura(el), maxNome = Math.floor((w * 0.42) / 6.6);
  const linhas = dados.map((d, i) => ({ d, i, nome: curto(rot(d), maxNome), n: n(d) }));
  const ml = Math.ceil(Math.max(...linhas.map((l) => larguraTexto(l.nome)))) + 14;
  const seg = partes ? linhas.flatMap((l) => partes.map((p) => ({ ...l, serie: p.rot, v: p.f(l.d) }))).filter((s) => s.v) : linhas.map((l) => ({ ...l, serie: rotulo, v: l.n }));
  const dom = partes?.map((p) => p.rot);
  desenhar(el, Plot.plot({ style: estilo(), width: w, height: 38 + linhas.length * 26, marginLeft: ml, marginRight: 44, marginTop: partes ? 8 : 34, marginBottom: partes ? 30 : 4, ariaLabel: titulo,
    x: { axis: null, domain: [0, Math.max(...linhas.map((l) => l.n))] }, y: { axis: null, domain: linhas.map((l) => l.i) },
    ...(partes ? { color: { domain: dom, range: partes.map((p) => p.cor), legend: true } } : {}),
    marks: [
      Plot.barX(seg, Plot.stackX({ order: dom, x: "v", y: "i", fill: partes ? "serie" : css("--s1"), insetTop: 4, insetBottom: 4, insetRight: partes ? 1 : 0, rx2: partes ? 0 : 4, tip: true,
        title: (s) => `${rot(s.d)}\n${partes ? `${s.serie}: ${fmt(s.v)} de ${fmt(s.n)}` : `${fmt(s.v)} ${rotulo}`}` })),
      Plot.text(linhas, { x: 0, y: "i", text: "nome", dx: -8, textAnchor: "end", fill: css("--tinta"), href: (l) => href(l.d) }),
      Plot.text(linhas, { x: "n", y: "i", text: (l) => fmt(l.n), dx: 6, textAnchor: "start", fill: css("--tinta-2") }),
    ] }));
}
const contagem = (eds, k) => [...d3.rollup(eds.filter((e) => e[k]), (v) => v.length, (e) => e[k])].sort((a, b) => b[1] - a[1] || cidade(a[0]).localeCompare(cidade(b[0]), "pt-BR"));

function renderCidades(eds) {
  const todas = contagem(eds, "mun"), com = d3.sum(todas, (d) => d[1]);
  barras($("#g-ed-cidades"), todas.slice(0, 12), { rot: (d) => cidade(d[0]), n: (d) => d[1], href: (d) => `/leitura.html#/municipio/${d[0]}`, rotulo: "editoras", titulo: "Cidades com mais editoras no cadastro" });
  $("#ed-cidades-nota").textContent = `n = ${fmt(com)} editoras com cidade informada, em ${plural(todas.length, "cidade", "cidades")}${todas.length > 12 ? " (as 12 primeiras)" : ""}${nPequeno(com)}.`;
  tabela($("#t-ed-cidades"), todas, [{ rot: "Cidade", h: (d) => linkMunicipio(d[0], cidade(d[0])) }, { rot: "Editoras", k: 1, num: true }, { rot: "Parte do total", f: (d) => pct(d[1], com), num: true }]);
}

function renderDecadas(eds) {
  const el = $("#g-ed-decadas"), ds = M.decadasEditoras(eds), n = d3.sum(ds, (d) => d.n);
  $("#ed-decadas-nota").textContent = `n = ${fmt(n)} editoras com ano de fundação no Wikidata${nPequeno(n)}. O Wikidata cobre melhor as mais conhecidas: o gráfico não mede quantas editoras nasceram em cada época.`;
  tabela($("#t-ed-decadas"), ds, [{ rot: "Década", f: (d) => `${d.decada}–${d.decada + 9}` }, { rot: "Editoras fundadas", k: "n", num: true }]);
  if (!n) return vazio(el, "Nenhuma editora com ano de fundação no filtro.");
  const w = largura(el), passo = Math.max(1, Math.ceil((ds.length * 44) / w));
  desenhar(el, Plot.plot({ style: estilo(), width: w, height: 260, marginLeft: 36, marginRight: 8, marginTop: 20, ariaLabel: "Editoras fundadas em cada década",
    x: { label: null, type: "band", padding: 0.15, tickFormat: (d) => String(d), ticks: ds.map((d) => d.decada).filter((_, i) => (ds.length - 1 - i) % passo === 0) },
    y: { label: "editoras", grid: true, tickFormat: (v) => (Number.isInteger(v) ? fmt(v) : "") },
    marks: [Plot.ruleY([0], { stroke: css("--eixo") }),
      Plot.barY(ds, { x: "decada", y: "n", fill: css("--s1"), ry2: 4, tip: true, title: (d) => `${d.decada} a ${d.decada + 9}\n${fmt(d.n)} editoras fundadas` })] }));
}

function renderPremios(eds) {
  const com = eds.filter((e) => e.ind).sort((a, b) => b.ind - a.ind || (b.pre ?? 0) - (a.pre ?? 0) || a.nome.localeCompare(b.nome, "pt-BR")), total = d3.sum(com, (e) => e.ind);
  const top = com.slice(0, 15), n15 = d3.sum(top, (e) => e.ind);
  barras($("#g-ed-premios"), top, { rot: (e) => e.nome, n: (e) => e.ind, href: M.enderecoDeEditora, titulo: "Editoras com mais indicações a prêmios literários",
    partes: [{ rot: "Premiadas", f: (e) => e.pre ?? 0, cor: css("--s1") }, { rot: "Não premiadas", f: (e) => e.ind - (e.pre ?? 0), cor: css("--s-na") }] });
  $("#ed-premios-nota").textContent = com.length > 15 ? `As 15 primeiras reúnem ${pct(n15, total)} das indicações do filtro (${fmt(n15)} de ${fmt(total)}).` : `${fmt(total)} indicações no filtro${nPequeno(total)}.`;
  tabela($("#t-ed-premios"), com, [{ rot: "Editora", k: "nome" }, { rot: "Indicações", k: "ind", num: true }, { rot: "Premiadas", f: (e) => fmt(e.pre ?? 0), num: true },
    { rot: "1º lugar", f: (e) => fmt(e.ven ?? 0), num: true }, { rot: "Premiadas por indicação", f: (e) => `${pct(e.pre ?? 0, e.ind)}${nPequeno(e.ind)}`, num: true }]);
}

function renderGrupos(eds) {
  const gs = M.gruposEditoras(eds), com = d3.sum(gs, (g) => g.selos);
  barras($("#g-ed-grupos"), gs, { rot: (g) => g.grupo, n: (g) => g.selos, rotulo: "editoras e selos", titulo: "Editoras e selos de cada grupo editorial" });
  $("#ed-grupos-nota").textContent = `Editoras e selos de cada grupo no cadastro: ${fmt(com)} de ${fmt(eds.length)}${nPequeno(eds.length)}. As outras são independentes ou não têm o grupo informado.`;
  tabela($("#t-ed-grupos"), gs, [{ rot: "Grupo", k: "grupo" }, { rot: "Editoras e selos", k: "selos", num: true }, { rot: "Indicações", k: "ind", num: true }, { rot: "Premiadas", k: "pre", num: true }]);
}

async function renderMapa(eds) {
  const el = $("#g-ed-mapa");
  malha ??= await fetch("br-uf.json").then((r) => r.json());
  // Os CNPJ são outro universo: não seguem os filtros, só o destaque da UF.
  const por = medida === "cadastro" ? d3.rollup(eds.filter((e) => e.uf), (v) => v.length, (e) => e.uf) : new Map(Object.entries(CNPJ.ufs).map(([u, [n, taxa]]) => [u, medida === "cnpj" ? n : taxa]));
  const casas = medida === "taxa" ? 1 : 0, unid = { cadastro: "editoras no cadastro", cnpj: "CNPJ ativos", taxa: "CNPJ ativos por 100 mil hab." }[medida];
  const w = Math.min(largura(el), 620), h = Math.round(w * 0.98);
  const caminho = d3.geoPath(d3.geoIdentity().reflectY(true).fitExtent([[8, 8], [w - 8, h - 8]], malha));
  // Escala raiz nas contagens: São Paulo concentra tanto que, na linear, os outros estados ficariam iguais.
  const max = Math.max(1, d3.max([...por.values()]) ?? 0), frac = (v) => (medida === "taxa" ? v / max : Math.sqrt(v / max)), cor = (v) => d3.interpolateLab(css("--seq-0"), css("--seq-1"))(frac(v));
  const svg = d3.create("svg").attr("viewBox", [0, 0, w, h]).attr("width", w).attr("role", "group").attr("aria-label", `Mapa do Brasil por UF: ${unid}`);
  svg.append("g").selectAll("path").data(malha.features).join("path").attr("class", (f) => `uf${f.properties.uf === filtro.uf ? " sel" : ""}`).attr("d", caminho)
    .attr("fill", (f) => (por.get(f.properties.uf) ? cor(por.get(f.properties.uf)) : css("--grade")))
    .attr("tabindex", 0).attr("role", "button").attr("aria-pressed", (f) => String(f.properties.uf === filtro.uf)).attr("aria-label", (f) => `${f.properties.uf}: ${fmt(por.get(f.properties.uf) ?? 0, casas)} ${unid}`)
    .on("pointermove", (ev, f) => dica.mostrar(ev, `<b>${esc(f.properties.uf)}</b>${fmt(por.get(f.properties.uf) ?? 0, casas)} ${unid}`))
    .on("pointerleave", dica.esconder)
    .on("click", (ev, f) => escolherUF(f.properties.uf))
    .on("keydown", (ev, f) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); escolherUF(f.properties.uf); } });
  svg.append("g").attr("aria-hidden", "true").selectAll("text").data(malha.features.filter((f) => caminho.area(f) > 900 && por.get(f.properties.uf))).join("text")
    .attr("transform", (f) => `translate(${caminho.centroid(f)})`).attr("text-anchor", "middle").attr("dy", "0.35em")
    .attr("fill", (f) => textoSobre(frac(por.get(f.properties.uf)))).text((f) => `${f.properties.uf} ${fmt(por.get(f.properties.uf), casas)}`);
  el.replaceChildren(svg.node(), botaoExportarGrafico());
  const com = eds.filter((e) => e.uf).length;
  $("#ed-mapa-nota").textContent = medida === "cadastro" ? `n = ${fmt(com)} de ${fmt(eds.length)} editoras com estado informado${nPequeno(com)}. Cor em escala de raiz quadrada. Malha: IBGE.`
    : `Estabelecimentos com atividade principal de edição de livros, Receita Federal, ${CNPJ.ano}${medida === "taxa" ? "; população do Censo 2022" : ". Cor em escala de raiz quadrada"}. É outro universo e não segue os filtros. Malha: IBGE.`;
  const ufs = malha.features.map((f) => f.properties.uf).sort(), noCad = d3.rollup(eds, (v) => v.length, (e) => e.uf);
  tabela($("#t-ed-mapa"), ufs.map((uf) => ({ uf, n: noCad.get(uf) ?? 0, c: CNPJ?.ufs[uf] })).sort((a, b) => b.n - a.n || a.uf.localeCompare(b.uf)), [{ rot: "UF", k: "uf" }, { rot: "Editoras do cadastro", k: "n", num: true },
    ...(CNPJ ? [{ rot: "CNPJ ativos", f: (d) => fmt(d.c?.[0]), num: true }, { rot: "CNPJ por 100 mil hab.", f: (d) => fmt(d.c?.[1], 1), num: true }] : [])]);
}

function renderLista(eds) {
  const porNome = (a, b) => a.nome.localeCompare(b.nome, "pt-BR");
  const ls = [...eds].sort(ordem === "ind" ? (a, b) => (b.ind ?? 0) - (a.ind ?? 0) || porNome(a, b) : ordem === "ini" ? (a, b) => (a.ini ?? 9999) - (b.ini ?? 9999) || porNome(a, b) : porNome);
  $("#ed-lista-n").textContent = `${plural(ls.length, "editora", "editoras")} no filtro.`;
  tabela($("#t-editoras"), ls, [{ rot: "Editora", k: "nome" }, { rot: "Sede", h: (e) => linkMunicipio(e.mun, sede(e)) }, { rot: "Grupo", f: (e) => e.grupo ?? "" }, { rot: "Fundação", f: (e) => (e.ini ? `${e.ini}${e.fim ? `–${e.fim}` : ""}` : e.fim ? `até ${e.fim}` : ""), num: true },
    { rot: "Indicações", f: (e) => fmt(e.ind ?? 0), num: true }, { rot: "Premiadas", f: (e) => fmt(e.pre ?? 0), num: true }, { rot: "1º lugar", f: (e) => fmt(e.ven ?? 0), num: true }, { rot: "Links", f: () => "" }]);
  $$("#t-editoras tbody tr").forEach((tr, i) => { const e = ls[i], tds = tr.children;
    tds[0].innerHTML = `<a href="${esc(M.enderecoDeEditora(e))}">${esc(e.nome)}</a>`;
    tds[7].innerHTML = [e.site && `<a href="${esc(e.site)}" rel="noopener" target="_blank" aria-label="Site de ${esc(e.nome)}">site</a>`,
      e.wd && `<a href="https://www.wikidata.org/wiki/${esc(e.wd)}" rel="noopener" target="_blank" aria-label="${esc(e.nome)} no Wikidata">Wikidata</a>`].filter(Boolean).join(" · "); });
}

async function render() {
  const eds = M.filtrarEditoras(J, filtro);
  $("#ed-limpar").hidden = !M.editorasParaTexto(filtro);
  renderNumeros(eds);
  renderLista(eds);
  await Promise.all([carregarGraficos(), renderMapa(eds)]);
  renderCidades(eds); renderDecadas(eds); renderPremios(eds); renderGrupos(eds);
}

// ---------- filtros ----------
const opcoes = (sel, itens, atual) => { sel.innerHTML = itens.map(([v, r]) => `<option value="${esc(v)}">${esc(r)}</option>`).join(""); sel.value = atual; };
const cidadesDe = (uf) => Object.entries(J.municipios).filter(([, m]) => !uf || m[1] === uf).sort((a, b) => a[1][0].localeCompare(b[1][0], "pt-BR")).map(([c]) => [c, cidade(c)]);
function mudar(novo) {
  // Trocar a UF solta a cidade de outro estado.
  if (novo.uf != null && filtro.cidade && J.municipios[filtro.cidade][1] !== novo.uf) novo = { ...novo, cidade: "" };
  filtro = { ...filtro, ...novo };
  for (const k of ["uf", "grupo", "origem"]) $(`#ed-${k}`).value = filtro[k];
  opcoes($("#ed-cidade"), [["", "Todas"], ...cidadesDe(filtro.uf === M.SEM_SEDE ? "" : filtro.uf)], filtro.cidade);
  if (novo.q != null && $("#ed-q").value !== novo.q) $("#ed-q").value = novo.q;
  const q = M.editorasParaTexto(filtro);
  history.replaceState(null, "", `${location.pathname}${q ? `?${q}` : ""}${location.hash}`);
  render();
}
const escolherUF = (uf) => mudar({ uf: filtro.uf === uf ? "" : uf });
function montarFiltros() {
  const unicos = (k) => [...new Set(J.editoras.map((e) => e[k]).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  opcoes($("#ed-uf"), [["", "Todas"], ...unicos("uf").map((u) => [u, u]), [M.SEM_SEDE, "Sem estado informado"]], filtro.uf);
  opcoes($("#ed-cidade"), [["", "Todas"], ...cidadesDe(filtro.uf === M.SEM_SEDE ? "" : filtro.uf)], filtro.cidade);
  opcoes($("#ed-grupo"), [["", "Todos"], ...unicos("grupo").map((g) => [g, g])], filtro.grupo);
  opcoes($("#ed-origem"), [["", "Todas"], ...Object.entries(M.ORIGENS_EDITORA)], filtro.origem);
  opcoes($("#ed-medida"), Object.entries(MEDIDAS), medida);
  opcoes($("#ed-ordem"), Object.entries(ORDENS), ordem);
  for (const k of ["uf", "cidade", "grupo", "origem"]) $(`#ed-${k}`).addEventListener("change", (e) => mudar({ [k]: e.target.value }));
  $("#ed-medida").addEventListener("change", (e) => { medida = e.target.value; renderMapa(M.filtrarEditoras(J, filtro)); });
  $("#ed-ordem").addEventListener("change", (e) => { ordem = e.target.value; renderLista(M.filtrarEditoras(J, filtro)); });
  ["uf", "cidade", "grupo", "origem", "medida", "ordem"].forEach((k) => melhorarSelect($(`#ed-${k}`)));
  let espera;
  $("#ed-q").value = filtro.q;
  $("#ed-q").addEventListener("input", (e) => { clearTimeout(espera); espera = setTimeout(() => mudar({ q: e.target.value.trim() }), 200); });
  $("#ed-limpar").addEventListener("click", () => { mudar({ ...VAZIO }); $("#ed-q").focus(); });
}

// ---------- início ----------
montarFundo(document.querySelector(".modulo-fundo .portal-fundo"));
montarTema(() => J && render());
montarBusca(null, "/premios.html");
montarDiadorim();
montarExportacao();
if (J) {
  $("#ed-aviso").textContent = `Mapeadas até agora. ${fmt(J.fora)} editoras estrangeiras ou sem país informado aparecem só no módulo Prêmios.`;
  $("#gerado-em").textContent = `Dados gerados em ${new Date(J.gerado_em).toLocaleString("pt-BR")}.`;
  montarFiltros();
  // Endereço #/editora/<id> de quem não está nos prêmios (as outras vivem em premios.html).
  const doEndereco = () => {
    const u = new URL(location.href);
    if (!M.rotaDePerfil(u)) return;
    history.replaceState(null, "", location.pathname + location.search); // fechada a janela, o mesmo link abre de novo
    import("./perfil.js").then((m) => m.abrirPerfil(u));
  };
  addEventListener("hashchange", doEndereco);
  doEndereco();
  await render();
} else $("#ed-kpis").innerHTML = `<p class="vazio">Ainda não há editoras no cadastro.</p>`;
luzNosBlocos();
enxugar();
