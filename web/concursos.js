// Módulo Concursos literários (spec RF-43, design D59): cadastro de concursos do Brasil que recebem texto inscrito. Dados em concursos.json.
// Aberto ou encerrado é calculado aqui, pela data em Brasília: o prazo vencido sai das "abertas" sem novo build (CA-43.12).
import * as M from "./metricas.js";
import { $, fmt, esc, css, largura, tabela, dica, desenhar, vazio, estilo, carregarGraficos, melhorarSelect, botaoExportarGrafico, textoSobre, luzNosBlocos, fecharPerfilAoClicarFora, enxugar, cartaoKpi, linkMunicipio } from "./ui.js";
import { montarFundo, montarTema } from "./tema.js";
import { montarBusca } from "./busca.js";
import { montarDiadorim } from "./diadorim.js";
import { montarExportacao } from "./exportar.js";

const [J, malha] = await Promise.all(["concursos.json", "br-uf.json"].map((u) => fetch(u).then((r) => (r.ok ? r.json() : null)).catch(() => null)));
const HOJE = M.hojeBrasilia(), ANO = +HOJE.slice(0, 4);
const CON = new Map((J?.concursos ?? []).map((c) => [c.id, c]));
const ED = new Map((J?.edicoes ?? []).map((e) => [`${e.concurso}|${e.fim}`, e]));
let filtro = M.concursosDeTexto(location.search), ano = ANO;
const NI = "não informado";
const data = (s, op = { day: "numeric", month: "short", year: "numeric" }) => new Date(`${s}T12:00:00`).toLocaleDateString("pt-BR", op);
const reais = (v) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: v % 1 ? 2 : 0 });
const link = (u, t, classe = "") => `<a href="${esc(u)}"${classe ? ` class="${classe}"` : ""} rel="noopener" target="_blank">${t}</a>`;
const lugar = (c) => (J.lugares[c] ? `${J.lugares[c][0]} (${J.lugares[c][1]})` : c);
const sit = (e) => M.situacaoConcurso(e, HOJE);
const generos = (e) => (e.generos ?? []).map((g) => M.GENEROS_CONCURSO[g]).join(", ") || `Gênero ${NI}`;
const taxa = (e) => (e.taxa == null ? "Taxa não informada" : e.taxa === 0 ? "Gratuito" : `Taxa de ${reais(e.taxa)}`);
const premio = (e) => (e.dinheiro == null ? `Prêmio: ${NI}` : !e.dinheiro ? "Sem prêmio em dinheiro" : e.premio_maior ? `Prêmio de até ${reais(e.premio_maior)}` : "Prêmio em dinheiro");
const idade = (e) => (e.idade_min && e.idade_max ? `de ${e.idade_min} a ${e.idade_max} anos` : e.idade_min ? `a partir de ${e.idade_min} anos` : e.idade_max ? `até ${e.idade_max} anos` : NI);
const nome = (e) => `${e.numero ? `${e.numero}º ` : ""}${CON.get(e.concurso).nome}`;
const faltam = (e) => { const d = M.diasAte(e.fim, HOJE); return d === 0 ? "último dia" : d === 1 ? "falta 1 dia" : `faltam ${fmt(d)} dias`; };
const lembrete = (e) => `<button class="link-pessoa" type="button" data-ics="${esc(`${e.concurso}|${e.fim}`)}" aria-label="Baixar lembrete do prazo de ${esc(CON.get(e.concurso).nome)}">Lembrete</button>`;

// ---------- abertas e que vão abrir (CA-43.5) ----------
function cartao(e) {
  const c = CON.get(e.concurso);
  return `<div class="cartao-grafico cartao-duplo"><span class="cg-sobre">${faltam(e)} · até ${data(e.fim)}</span>
    <a class="cg-titulo" href="#/concurso/${esc(e.concurso)}">${esc(c.nome)}</a>
    <span class="cg-desc">${esc(generos(e))}<br>${esc(e.quem_pode ?? `Quem pode: ${NI}`)}</span>
    <span class="cg-num">${taxa(e)} · ${premio(e)}</span>
    <span class="cl-acoes">${link(e.edital ?? e.fonte, e.edital ? "Edital" : "Página oficial", "chip-link")}${lembrete(e)}<span class="muted pequeno">conferido em ${data(e.verificado_em, { day: "numeric", month: "short" })}</span></span></div>`;
}
function renderAbertos() {
  const eds = M.filtrarConcursos(J, { ...filtro, sit: "" }, HOJE), abertas = eds.filter((e) => sit(e) === "aberta"), abrem = eds.filter((e) => sit(e) === "abre").sort((a, b) => a.inicio.localeCompare(b.inicio));
  const filtrou = M.concursosParaTexto({ ...filtro, sit: "" });
  $("#cl-limpar").hidden = !filtrou;
  $("#cl-abertos").innerHTML = abertas.map(cartao).join("")
    || `<p class="vazio">${filtrou ? "Nenhum concurso aberto com esses filtros. Tire um filtro ou veja os períodos de inscrição no calendário." : "Nenhum concurso do cadastro com inscrição aberta hoje. Veja os períodos de inscrição no calendário."}</p>`;
  $("#cl-abrem").innerHTML = abrem.length ? `<h3>Vão abrir</h3><ul>${abrem.map((e) => `<li><a href="#/concurso/${esc(e.concurso)}">${esc(CON.get(e.concurso).nome)}</a> <span class="muted">${data(e.inicio)} a ${data(e.fim)} · ${esc(generos(e))}</span></li>`).join("")}</ul>` : "";
}

function renderNumeros(eds) {
  const r = M.resumoConcursos(eds, HOJE);
  $("#cl-kpis").innerHTML = cartaoKpi("Concursos", fmt(r.concursos), `${fmt(r.edicoes)} ${r.edicoes === 1 ? "edição" : "edições"} nos filtros`, "lapis") + cartaoKpi("Inscrições abertas", fmt(r.abertas), `em ${data(HOJE)}`, "relogio")
    + cartaoKpi("Gratuitos", fmt(r.gratuitas), `de ${fmt(r.comTaxa)} edições com essa informação`, "lista") + cartaoKpi("Com prêmio em dinheiro", fmt(r.dinheiro), `de ${fmt(r.comDinheiro)} edições com essa informação`, "trofeu")
    + cartaoKpi("Maior prêmio, valor mediano", r.mediana ? reais(r.mediana) : "–", `do maior prêmio de cada edição; n = ${fmt(r.comValor)}`, "barras");
}

// ---------- calendário (CA-43.7): uma barra por período de inscrição ----------
const dia = (s) => new Date(`${s}T00:00:00`), fimDoDia = (s) => new Date(dia(s).getTime() + 864e5);
const COR_SIT = { abre: "--s3", aberta: "--s1", encerrada: "--s-na", suspensa: "--s4", cancelada: "--s4" };
async function renderCalendario(eds) {
  const el = $("#cl-calendario");
  if (!eds.length) return vazio(el, `Nenhuma inscrição mapeada em ${ano} com esses filtros.`);
  await carregarGraficos();
  const a = new Date(ano, 0, 1), b = new Date(ano + 1, 0, 1), hoje = dia(HOJE), w = largura(el), px = (t) => 8 + ((t - a) / (b - a)) * (w - 16);
  const linhas = [...eds].sort((x, y) => x.fim.localeCompare(y.fim) || x.concurso.localeCompare(y.concurso)).map((e) => {
    const x2 = new Date(Math.min(fimDoDia(e.fim), b)), x1 = e.inicio ? new Date(Math.max(dia(e.inicio), a)) : null, esq = px(x1 ?? x2) - 26, dir = w - px(x2) - 26;
    const n = CON.get(e.concurso).nome, cabe = Math.floor(Math.max(esq, dir) / 6.6);
    return { ...e, chave: `${e.concurso}|${e.fim}`, x1, x2, lado: dir >= esq ? "dir" : "esq", texto: n.length > cabe ? `${n.slice(0, Math.max(3, cabe - 1))}…` : n, st: sit(e) };
  });
  const cor = (l) => css(COR_SIT[l.st]), tip = (l) => `${nome(l)}\n${l.inicio ? `${data(l.inicio)} a ${data(l.fim)}` : `até ${data(l.fim)}`}\n${M.SITUACOES_CONCURSO[l.st]}`;
  const temHoje = hoje >= a && hoje < b, comum = { y: "chave", fill: css("--tinta"), fontSize: 11.5, text: "texto" };
  const plot = Plot.plot({ ...estilo(), width: w, height: 48 + linhas.length * 24, marginLeft: 8, marginRight: 8, marginTop: 34, marginBottom: 4,
    x: { type: "time", domain: [a, b], ticks: d3.range(12).map((m) => new Date(ano, m, 1)), tickFormat: (d) => { const m = d.toLocaleDateString("pt-BR", { month: "short" }); return w < 560 ? m[0].toUpperCase() : m.slice(0, 3); }, label: null, axis: "top", grid: true },
    y: { domain: linhas.map((l) => l.chave), axis: null },
    marks: [
      temHoje ? Plot.ruleX([hoje], { stroke: css("--marca"), strokeWidth: 2, strokeDasharray: "4 3" }) : null,
      Plot.barX(linhas.filter((l) => l.x1), { x1: "x1", x2: "x2", y: "chave", fill: cor, rx: 3, insetTop: 4, insetBottom: 4, title: tip, tip: true, href: (l) => `#/concurso/${l.concurso}` }),
      Plot.dot(linhas.filter((l) => !l.x1), { x: "x2", y: "chave", r: 5, fill: cor, title: tip, tip: true, href: (l) => `#/concurso/${l.concurso}` }),
      Plot.text(linhas.filter((l) => l.lado === "dir"), { ...comum, x: "x2", dx: 8, textAnchor: "start" }),
      Plot.text(linhas.filter((l) => l.lado === "esq"), { ...comum, x: (l) => l.x1 ?? l.x2, dx: -8, textAnchor: "end" }),
      temHoje ? Plot.text([hoje], { x: (d) => d, frameAnchor: "top", text: () => "hoje", dy: -2, fill: css("--marca"), fontWeight: 600 }) : null,
    ] });
  plot.setAttribute("aria-label", `Períodos de inscrição de concursos literários em ${ano}`);
  desenhar(el, plot);
  const usadas = Object.keys(COR_SIT).filter((s) => linhas.some((l) => l.st === s));
  el.insertAdjacentHTML("afterbegin", `<p class="cl-legenda pequeno">${usadas.map((s) => `<span><i style="background:var(${COR_SIT[s]})"></i>${M.SITUACOES_CONCURSO[s]}</span>`).join("")}${linhas.some((l) => !l.x1) ? `<span><i class="ponto"></i>só o fim do prazo é informado</span>` : ""}</p>`);
}

// ---------- mapa por UF de quem organiza ----------
async function renderMapa(eds) {
  const el = $("#g-cl-mapa");
  if (!malha) return vazio(el, "Mapa indisponível.");
  await carregarGraficos();
  const por = d3.rollup(eds, (v) => new Set(v.map((e) => e.concurso)).size, (e) => J.lugares[CON.get(e.concurso).municipio][1]);
  const w = Math.min(largura(el), 620), h = Math.round(w * 0.98), caminho = d3.geoPath(d3.geoIdentity().reflectY(true).fitExtent([[8, 8], [w - 8, h - 8]], malha));
  const max = Math.max(1, d3.max([...por.values()]) ?? 0), cor = d3.scaleSequential(d3.interpolateLab(css("--seq-0"), css("--seq-1"))).domain([0, max]);
  const svg = d3.create("svg").attr("viewBox", [0, 0, w, h]).attr("width", w).attr("role", "img").attr("aria-label", `Concursos por estado de quem organiza em ${ano}; os números estão na tabela ao lado`);
  svg.append("g").selectAll("path").data(malha.features).join("path").attr("class", "uf").attr("d", caminho).attr("fill", (f) => (por.get(f.properties.uf) ? cor(por.get(f.properties.uf)) : css("--grade")))
    .on("pointermove", (ev, f) => dica.mostrar(ev, `<b>${esc(J.ufs[f.properties.uf])}</b>${fmt(por.get(f.properties.uf) ?? 0)} concurso(s) em ${ano}`)).on("pointerleave", dica.esconder);
  svg.append("g").attr("aria-hidden", "true").selectAll("text").data(malha.features.filter((f) => caminho.area(f) > 900 && por.get(f.properties.uf))).join("text").attr("pointer-events", "none")
    .attr("transform", (f) => `translate(${caminho.centroid(f)})`).attr("text-anchor", "middle").attr("dy", "0.35em").attr("fill", (f) => textoSobre(por.get(f.properties.uf) / max)).text((f) => `${f.properties.uf} ${por.get(f.properties.uf)}`);
  el.replaceChildren(svg.node(), botaoExportarGrafico());
}

// ---------- filtros (CA-43.6) ----------
function render() {
  const noAno = M.filtrarConcursos(J, { ...filtro, ano }, HOJE);
  renderAbertos();
  renderNumeros(M.filtrarConcursos(J, { ...filtro, sit: "" }, HOJE));
  renderMapa(noAno);
  tabela($("#t-concursos"), [...noAno].sort((x, y) => y.fim.localeCompare(x.fim)), [{ rot: "Concurso", h: (e) => `<a href="#/concurso/${esc(e.concurso)}">${esc(CON.get(e.concurso).nome)}</a>` }, { rot: "Prazo", f: (e) => data(e.fim, { day: "2-digit", month: "2-digit", year: "numeric" }) },
    { rot: "De", h: (e) => linkMunicipio(CON.get(e.concurso).municipio, lugar(CON.get(e.concurso).municipio)) }, { rot: "Situação", f: (e) => M.SITUACOES_CONCURSO[sit(e)] }]);
  return renderCalendario(noAno);
}
function mudar(novo) {
  filtro = { ...filtro, ...novo };
  const q = M.concursosParaTexto(filtro);
  history.replaceState(null, "", `${location.pathname}${q ? `?${q}` : ""}${location.hash}`);
  render();
}
function montarFiltros() {
  const opcoes = (sel, itens, atual) => { $(sel).innerHTML = itens.map(([v, r]) => `<option value="${esc(v)}">${esc(r)}</option>`).join(""); $(sel).value = String(atual); };
  const usados = new Set(J.edicoes.flatMap((e) => e.generos ?? [])), anos = [...new Set(J.edicoes.flatMap((e) => [+e.fim.slice(0, 4), +(e.inicio ?? e.fim).slice(0, 4)]))].sort((a, b) => b - a);
  if (!anos.includes(ano)) ano = anos[0];
  const porIdade = () => { const v = Math.trunc(+$("#cl-idade").value); mudar({ idade: v > 0 && v < 121 ? v : "" }); };
  opcoes("#cl-genero", [["", "Todos"], ...Object.entries(M.GENEROS_CONCURSO).filter(([g]) => usados.has(g))], filtro.genero);
  opcoes("#cl-uf", [["", "Todo o Brasil"], ...Object.entries(J.ufs)], filtro.uf);
  opcoes("#cl-sit", [["", "Todas"], ...Object.entries(M.SITUACOES_CONCURSO).filter(([s]) => J.edicoes.some((e) => sit(e) === s))], filtro.sit);
  opcoes("#cl-ano", anos.map((a) => [a, a]), ano);
  $("#cl-idade").value = filtro.idade; $("#cl-gratis").checked = filtro.gratis; $("#cl-dinheiro").checked = filtro.dinheiro;
  for (const k of ["genero", "uf", "sit"]) $(`#cl-${k}`).addEventListener("change", (e) => mudar({ [k]: e.target.value }));
  for (const k of ["gratis", "dinheiro"]) $(`#cl-${k}`).addEventListener("change", (e) => mudar({ [k]: e.target.checked }));
  $("#cl-idade").addEventListener("input", porIdade);
  $("#cl-ano").addEventListener("change", (e) => { ano = +e.target.value; render(); });
  $("#cl-limpar").addEventListener("click", () => {
    $("#cl-idade").value = ""; $("#cl-gratis").checked = $("#cl-dinheiro").checked = false;
    for (const id of ["#cl-genero", "#cl-uf"]) { $(id).value = ""; $(id).dispatchEvent(new Event("change")); }
    mudar({ idade: "", gratis: false, dinheiro: false });
    $("#cl-genero").parentElement.querySelector("button")?.focus();
  });
  for (const id of ["#cl-genero", "#cl-uf", "#cl-sit", "#cl-ano"]) melhorarSelect($(id));
}

// ---------- perfil (CA-43.8) ----------
function perfil(id) {
  const c = CON.get(id);
  if (!c) return null;
  const eds = J.edicoes.filter((e) => e.concurso === id).sort((a, b) => b.fim.localeCompare(a.fim));
  const quem = (e) => e.quem_pode ?? (e.territorio ? e.territorio.map(lugar).join(", ") : NI);
  const linha = (r, v) => `<tr><th scope="row">${r}</th><td>${v}</td></tr>`;
  const edicao = (e) => `<section class="cl-edicao"><h3>${e.numero ? `${e.numero}ª edição, inscrições` : "Inscrições"} ${e.inicio ? `de ${data(e.inicio)} a ${data(e.fim)}` : `até ${data(e.fim)}`}</h3>
    <p><b>${M.SITUACOES_CONCURSO[sit(e)]}</b>${sit(e) === "aberta" ? ` · ${faltam(e)}` : ""}${e.prorrogado ? " · prazo prorrogado" : ""}</p>
    <div class="rolagem"><table class="tabela"><tbody>${linha("Gêneros", esc(generos(e)))}${linha("Quem pode", esc(quem(e)))}${linha("Idade", idade(e))}${e.publico ? linha("Reservado a", esc(e.publico)) : ""}
    ${linha("Obras", { inedita: "inéditas", publicada: "publicadas", ambas: "inéditas ou publicadas" }[e.obras] ?? NI)}${linha("Taxa", e.taxa == null ? NI : e.taxa ? reais(e.taxa) : "gratuito")}
    ${linha("Prêmio", e.dinheiro == null ? NI : e.dinheiro ? `em dinheiro${e.premio_maior ? `, até ${reais(e.premio_maior)}` : ""}` : "sem prêmio em dinheiro")}${linha("Publicação dos textos", e.publicacao == null ? NI : e.publicacao ? "prevista" : "não prevista")}
    ${linha("Inscrição", e.forma ? e.forma.map((f) => M.FORMAS_CONCURSO[f]).join(", ") : NI)}</tbody></table></div>
    <p class="links-externos">${e.edital ? link(e.edital, "Edital", "chip-link") : ""}${e.resultado ? link(e.resultado, "Resultado", "chip-link") : ""}${link(e.fonte, "Fonte", "chip-link")}${/^(aberta|abre)$/.test(sit(e)) ? lembrete(e) : ""}</p>
    <p class="muted pequeno">Conferido em ${data(e.verificado_em)}. Prazo e regras podem mudar: confira o edital antes de se inscrever.</p></section>`;
  return `<header class="perfil-cab simples"><p class="sobretitulo">${esc(M.TIPOS_ORGANIZADOR[c.tipo_organizador])} · ${linkMunicipio(c.municipio, lugar(c.municipio))}</p><h2 id="perfil-nome">${esc(c.nome)}</h2>
    <p>Organização: ${esc(c.organizador)}${c.ano_inicio ? ` · desde ${c.ano_inicio}` : ""}${c.site ? ` · ${link(c.site, "site")}` : ""}${c.premio_id ? ` · <a href="/premios/${esc(c.premio_id)}/">edições no módulo Prêmios</a>` : ""}</p></header>
    <div class="perfil-lugar">${eds.map(edicao).join("")}</div>`;
}
let fundo = "";
function rota() {
  const id = location.hash.match(/^#\/concurso\/([\w-]+)$/)?.[1], dlg = $("#perfil"), html = id && J ? perfil(id) : null;
  if (!html) { if (dlg.open) dlg.close(); fundo = location.hash; return; }
  $("#perfil-corpo").innerHTML = html;
  if (!dlg.open) dlg.showModal();
}
$("#perfil").addEventListener("close", () => { if (/^#\/concurso\//.test(location.hash)) history.replaceState(null, "", `${location.pathname}${location.search}${fundo}`); });
addEventListener("hashchange", rota);
fecharPerfilAoClicarFora($("#perfil"));
// Lembrete (CA-43.9): arquivo gerado aqui mesmo, nada é enviado.
document.addEventListener("click", (ev) => {
  const e = ED.get(ev.target.closest("[data-ics]")?.dataset.ics);
  if (!e) return;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([M.icsConcurso(CON.get(e.concurso).nome, e, `${location.origin}/concursos.html#/concurso/${e.concurso}`)], { type: "text/calendar" }));
  a.download = `prazo-${e.concurso}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

// ---------- início ----------
montarFundo(document.querySelector(".modulo-fundo .portal-fundo"));
montarTema(() => J && render());
montarBusca(null, "/premios.html");
montarDiadorim();
montarExportacao();
if (J) {
  $("#cl-verificado").textContent = `Mapeados até agora · conferido até ${data(J.verificado_ate)}.`;
  $("#gerado-em").textContent = `Dados gerados em ${new Date(J.gerado_em).toLocaleString("pt-BR")}.`;
  montarFiltros();
  await render();
} else $("#cl-abertos").innerHTML = `<p class="vazio">Ainda não há concursos no cadastro.</p>`;
rota();
luzNosBlocos();
enxugar();
