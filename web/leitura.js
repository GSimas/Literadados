// Módulo Leitura (spec RF-33, design D39): indicadores por território, ano e recorte. Dados em leitura.json (Brasil, regiões,
// UFs) e leitura/<indicador>/<UF>.json + leitura/municipios/<UF>.json (municípios), carregados quando a UF é escolhida.
import * as M from "./metricas.js";
import { $, $$, fmt, esc, css, largura, tabela, dica, desenhar, vazio, estilo, carregarGraficos, melhorarSelect, botaoExportarGrafico, textoSobre, luzNosBlocos, fecharPerfilAoClicarFora, info, enxugar, blocosEmJanelas, icone, linkMunicipio } from "./ui.js";
import { montarFundo, montarTema } from "./tema.js";
import { montarBusca } from "./busca.js";
import { montarDiadorim } from "./diadorim.js";
import { montarExportacao } from "./exportar.js";
import { DIMS, fmtValor, textoN, htmlIndicadores, ligarIndicadores, mapaBrasil, abrirMunicipio, blocoUfscEstado } from "./municipio.js";

const J = await fetch("leitura.json").then((r) => { if (!r.ok) throw new Error(`leitura.json: ${r.status}`); return r.json(); });
const IND = new Map(J.indicadores.map((i) => [i.id, i]));
const UFS = J.territorios.filter((t) => t.tipo === "uf").sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
const SIGLA = new Map(UFS.map((u) => [u.codigo, u.sigla])), COD_UF = new Map(UFS.map((u) => [u.sigla, u.codigo]));
const TEMAS = { habitos: "Hábitos de leitura", alfabetizacao: "Alfabetização e alfabetismo", escola: "Escola", mercado: "Livrarias e editoras", bibliotecas: "Bibliotecas" };
const nacional = (ind) => ind.nivel === "brasil";
// Mercado do livro (produção, vendas, varejo; CA-39.2, DB-14): só Brasil, fica na aba Livros e sai da primeira aba.
const deLivros = (ind) => ind.tema === "mercado" && nacional(ind);
const MERCADO = J.indicadores.filter(deLivros);
const JA = { ...J, indicadores: J.indicadores.filter((i) => !deLivros(i)) };  // a primeira aba nunca escolhe indicador do mercado
const DA_ABA = JA.indicadores;

// Aba (CA-39.1): ?aba=livros, ou um indicador do mercado na URL (links antigos), abre Livros.
const q0 = new URLSearchParams(location.search);
let mercadoI = MERCADO.some((i) => i.id === q0.get("i")) ? q0.get("i") : MERCADO[0]?.id;
let aba = q0.get("aba") === "livros" || MERCADO.some((i) => i.id === q0.get("i")) ? "livros" : "brasil";
let estado = M.leituraDeTexto(aba === "livros" ? "" : location.search, JA);
let linhas = M.expandirLeitura(J);
const carregadas = new Set(), municipios = new Map();  // "ind/UF" já expandidos; UF → lista de municípios
let malhaBR = null;
const malhas = new Map();

// ---------- formatação ----------
const unidade = (i) => IND.get(i).unidade;
// Cartão do panorama: contagem grande em milhões (fmtValor recebe o índice como 2º argumento no Plot e na tabela).
const fmtCurto = (l) => (l && !l.suprimido && l.unidade === "contagem" && l.valor >= 1e6
  ? (l.valor >= 1e9 ? `${fmt(l.valor / 1e9, 2)} bi` : `${fmt(l.valor / 1e6, 1)} mi`) : fmtValor(l));
const eixo = (ind) => ({ percentual: "%", moeda: "R$ correntes", pontuacao: "pontos" }[ind.unidade] ?? null);
const fonteLink = (l) => (l?.fonte_url ? `<a href="${esc(l.fonte_url)}" rel="noopener">fonte</a>` : "");
const fmtN = (l) => textoN(l, IND.get(l?.indicador)?.nivel);
const medidaMapa = (l) => (l.unidade === "contagem" ? l.por_100mil : l.valor);
const nomeTerr = (c) => (c === "BR" ? "Brasil" : J.territorios.find((t) => t.codigo === c)?.nome ?? municipioNome(c) ?? c);
const municipioNome = (c) => { for (const ms of municipios.values()) { const m = ms.municipios.find((x) => x[0] === c); if (m) return m[1]; } return null; };

// ---------- carga sob demanda dos municípios de uma UF ----------
async function carregarUF(sigla, inds = [estado.i]) {
  if (!municipios.has(sigla)) {
    const r = await fetch(`leitura/municipios/${sigla}.json`);
    municipios.set(sigla, r.ok ? await r.json() : { municipios: [], pessoas: {} });
  }
  const novos = [];
  for (const i of inds) {
    const k = `${i}/${sigla}`;
    if (carregadas.has(k) || !J.por_uf.includes(k)) continue;
    carregadas.add(k);
    const v = await fetch(`leitura/${k}.json`).then((r) => r.json());
    novos.push({ uf: sigla, municipios: municipios.get(sigla).municipios, valores: v.valores });
  }
  if (novos.length) linhas = linhas.concat(M.expandirLeitura({ ...J, valores: [] }, novos));
}
async function malhaUF(sigla) {
  if (!malhas.has(sigla)) malhas.set(sigla, await fetch(`malha/${sigla}.json`).then((r) => r.json()));
  return malhas.get(sigla);
}

// ---------- controles e URL ----------
function opcoes(sel, itens, atual) {
  sel.innerHTML = itens.map(([v, r]) => `<option value="${esc(v)}"${String(v) === String(atual) ? " selected" : ""}>${esc(r)}</option>`).join("");
  sel.value = String(atual);
}
function dimensoesDe(i) {
  return Object.keys(DIMS).filter((d) => linhas.some((l) => l.indicador === i && l.dimensao === d) || (d === "total"));
}
function montarControles() {
  const ind = IND.get(estado.i);
  opcoes($("#leitura-tema"), Object.entries(TEMAS).filter(([t]) => DA_ABA.some((x) => x.tema === t)), ind.tema);
  opcoes($("#leitura-indicador"), DA_ABA.filter((x) => x.tema === ind.tema).map((x) => [x.id, x.nome]), estado.i);
  opcoes($("#leitura-ano"), M.anosLeitura(J, estado.i).slice().reverse().map((a) => [a, a]), estado.a);
  opcoes($("#leitura-recorte"), dimensoesDe(estado.i).map((d) => [d, DIMS[d]]), estado.r);
  // Indicador de Brasil e regiões (Retratos) não desce a UF: território fica no Brasil.
  const terrs = ind.nivel === "regiao" || ind.nivel === "brasil" ? [["BR", "Brasil"]] : [["BR", "Brasil"], ...UFS.map((u) => [u.codigo, u.nome])];
  if (!terrs.some(([c]) => c === estado.t)) estado.t = "BR";
  opcoes($("#leitura-territorio"), terrs, estado.t);
}
function mudar(novo) {
  estado = { ...estado, ...novo };
  if (novo.i) estado = { ...M.leituraDeTexto(M.leituraParaTexto({ ...estado, a: undefined }, JA), JA), r: dimensoesDe(estado.i).includes(estado.r) ? estado.r : "total" };
  const q = M.leituraParaTexto(estado, JA);
  history.replaceState(null, "", `${location.pathname}${q ? `?${q}` : ""}${location.hash}`);
  renderTudo();
}
$("#leitura-indicador").addEventListener("change", (e) => mudar({ i: e.target.value }));
$("#leitura-tema").addEventListener("change", (e) => mudar({ i: DA_ABA.find((x) => x.tema === e.target.value).id }));
$("#leitura-ano").addEventListener("change", (e) => mudar({ a: +e.target.value }));
$("#leitura-recorte").addEventListener("change", (e) => mudar({ r: e.target.value }));
$("#leitura-territorio").addEventListener("change", (e) => mudar({ t: e.target.value }));

// ---------- desenho ----------
async function renderTudo() {
  const ind = IND.get(estado.i);
  if (estado.t !== "BR") await carregarUF(SIGLA.get(estado.t));
  montarControles();
  $("#leitura-onde").textContent = `${nomeTerr(estado.t)} · ${estado.a}`;
  $("#h-mapa").textContent = ind.nome;
  $("#vt-mapa").textContent = nacional(ind) || ind.nivel === "regiao" || ind.nivel === "brasil" ? "Gráfico" : "Mapa";
  renderPanoramaAtivo();
  $("#leitura-definicao").innerHTML = `${esc(ind.definicao)} ${info(`<b>Fonte:</b> ${esc(ind.fonte_nome)}<br><b>Limitações:</b> ${esc(ind.limitacoes)}`, "Fonte e limitações")}`;
  $("#leitura-definicao").dataset.enxuto = "1";
  renderKpis(ind);
  await renderMapa(ind);
  await carregarGraficos();
  renderSerie(ind);
  renderRecorte(ind);
}

function renderKpis(ind) {
  const aqui = M.serieLeitura(linhas, { indicador: ind.id, territorio: estado.t }).find((l) => l.ano === estado.a);
  const br = M.serieLeitura(linhas, { indicador: ind.id, territorio: "BR" }).find((l) => l.ano === estado.a);
  const card = (rot, l, extra = "") => `<div class="kpi"><div class="rot">${icone("local")}<span>${esc(rot)}</span></div><div class="val" title="${esc(fmtValor(l))}">${fmtCurto(l)}</div><div class="det">${esc(fmtN(l))} ${fonteLink(l)}${extra}</div></div>`;
  $("#leitura-kpis").innerHTML = card(`${nomeTerr(estado.t)}, ${estado.a}`, aqui)
    + (estado.t !== "BR" && br ? card(`Brasil, ${estado.a}`, br) : "")
    + `<div class="kpi"><div class="rot">${icone("documento")}<span>Tipo de fonte</span></div><div class="val kpi-texto">${esc({ censo: "Censo", registro_administrativo: "Registro administrativo", pesquisa_amostral: "Pesquisa por amostra" }[ind.tipo_fonte])}</div><div class="det">${esc(ind.fonte_nome)}</div></div>`;
}

async function renderMapa(ind) {
  const el = $("#g-leitura-mapa");
  // Indicador só nacional (INAF, PISA): nunca vira mapa; a série ocupa o lugar dele no palco (CA-33.11).
  if (nacional(ind)) {
    const vs = M.serieLeitura(linhas, { indicador: ind.id, territorio: "BR" });
    await carregarGraficos();
    desenharSerie(el, ind, vs.filter((l) => !l.suprimido));
    $("#leitura-legenda-fonte").textContent = `${ind.fonte_nome}. Brasil, por ano: a fonte não publica estados nem municípios.`;
    tabela($("#t-leitura"), vs.map((l) => ({ ...l, territorio_nome: `Brasil, ${l.ano}` })), [{ rot: "Ano", k: "territorio_nome" }, { rot: ind.nome, f: (l) => fmtValor(l), num: true }, { rot: "n", f: fmtN }]);
    $("#leitura-lado").innerHTML = `<h3>Só Brasil</h3><p class="muted">${esc(ind.fonte_nome)} não publica estados nem municípios.</p>`;
    return;
  }
  // Brasil e regiões só (Retratos): barras por região no lugar do mapa (a pesquisa não desce a UF).
  if (ind.nivel === "regiao" || ind.nivel === "brasil") {
    await carregarGraficos();
    const vs = M.valoresLeitura(linhas, { indicador: ind.id, ano: estado.a, tipo: "regiao" });
    if (!vs.length) return vazio(el, "Sem valores por região neste ano.");
    desenhar(el, Plot.plot({ ...estilo(), width: largura(el), height: 90 + vs.length * 34, marginTop: 48, marginLeft: 110, x: { label: eixo(ind), grid: true },
      y: { label: null }, marks: [Plot.barX(vs, { x: "valor", y: "territorio_nome", fill: css("--marca"), sort: { y: "-x" }, tip: true,
        title: (l) => `${l.territorio_nome}: ${fmtValor(l)}\n${fmtN(l)}` }), Plot.ruleX([0])] }));
    el.setAttribute("aria-label", `${ind.nome} por região em ${estado.a}`);
    $("#leitura-legenda-fonte").textContent = `${ind.fonte_nome}. Por região, ${estado.a}.`;
    tabelaTerritorios(vs, ind);
    $("#leitura-lado").innerHTML = `<h3>Por região</h3><p class="muted">A pesquisa publica Brasil e regiões; UFs e municípios não têm amostra suficiente.</p>`;
    return;
  }
  const sigla = estado.t === "BR" ? null : SIGLA.get(estado.t);
  const malha = sigla ? await malhaUF(sigla) : (malhaBR ??= await fetch("br-uf.json").then((r) => r.json()));
  const vs = M.valoresLeitura(linhas, { indicador: ind.id, ano: estado.a, tipo: sigla ? "municipio" : "uf", uf: sigla });
  const chave = (f) => (sigla ? f.properties.codigo : COD_UF.get(f.properties.uf));
  const por = new Map(vs.map((l) => [l.territorio, l]));
  const w = Math.min(largura(el), 640), h = Math.round(w * 0.9);
  const proj = d3.geoIdentity().reflectY(true).fitExtent([[8, 8], [w - 8, h - 8]], malha);
  const caminho = d3.geoPath(proj);
  const pos = vs.map(medidaMapa).filter((v) => v != null).sort(d3.ascending);
  const rampa = d3.quantize(d3.interpolateLab(css("--seq-0"), css("--seq-1")), 5);
  const limites = pos.length > 4 ? [0.2, 0.4, 0.6, 0.8].map((q) => d3.quantileSorted(pos, q)) : [];
  const escala = d3.scaleThreshold().domain(limites).range(rampa);
  const cor = (l) => (l && medidaMapa(l) != null ? escala(medidaMapa(l)) : css("--grade"));
  const medida = ind.unidade === "contagem" ? "por 100 mil habitantes" : ind.unidade === "percentual" ? "%" : ind.unidade === "pontuacao" ? "pontos" : "";
  const svg = d3.create("svg").attr("viewBox", [0, 0, w, h]).attr("width", w).attr("role", "group")
    .attr("aria-label", `Mapa de ${ind.nome} ${sigla ? `nos municípios de ${nomeTerr(estado.t)}` : "por UF"}, ${estado.a}`);
  svg.append("g").selectAll("path").data(malha.features).join("path")
    .attr("class", "uf").attr("d", caminho).attr("fill", (f) => cor(por.get(chave(f))))
    .attr("tabindex", 0).attr("role", "button")
    .attr("aria-label", (f) => { const l = por.get(chave(f)); return `${l?.territorio_nome ?? nomeTerr(chave(f))}: ${fmtValor(l)}`; })
    .on("pointermove", (ev, f) => { const l = por.get(chave(f));
      dica.mostrar(ev, `<b>${esc(l?.territorio_nome ?? nomeTerr(chave(f)))}</b>${fmtValor(l)}${l && ind.unidade === "contagem" ? ` (${fmt(l.por_100mil, 1)} por 100 mil)` : ""}<br>${esc(fmtN(l))}<br><span class="muted">${esc(ind.fonte_nome)}, ${estado.a}</span>`); })
    .on("pointerleave", dica.esconder)
    .on("click", (ev, f) => abrir(chave(f)))
    .on("keydown", (ev, f) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); abrir(chave(f)); } });
  if (!sigla) svg.append("g").attr("aria-hidden", "true").selectAll("text").data(malha.features.filter((f) => caminho.area(f) > 900)).join("text")
    .attr("transform", (f) => `translate(${caminho.centroid(f)})`).attr("text-anchor", "middle").attr("dy", "0.35em")
    .attr("fill", (f) => { const l = por.get(chave(f)); return l && medidaMapa(l) != null ? textoSobre(rampa.indexOf(escala(medidaMapa(l))) / 4) : css("--tinta-2"); })
    .text((f) => { const l = por.get(chave(f)); return `${f.properties.uf} ${l && medidaMapa(l) != null ? fmt(medidaMapa(l), ind.unidade === "contagem" ? 0 : 1) : ""}`; });
  const legenda = document.createElement("div");
  legenda.className = "mapa-legenda";
  legenda.innerHTML = `<span><i style="display:inline-block;width:12px;height:12px;border-radius:3px;background:${css("--grade")};vertical-align:-1px"></i> sem valor</span>
    <span class="escala">${rampa.map((c) => `<i style="background:${c}"></i>`).join("")}</span>
    <span>${fmt(pos[0], 1)} → ${fmt(pos.at(-1), 1)} ${medida} (quintis)</span>`;
  el.replaceChildren(svg.node(), legenda, botaoExportarGrafico());
  $("#leitura-legenda-fonte").textContent = `${ind.fonte_nome}, ${estado.a}. Malha: IBGE.${ind.unidade === "contagem" ? " Cor por 100 mil habitantes (população do Censo 2022)." : ""} Clique num território para abrir o perfil.`;
  tabelaTerritorios(vs, ind);
  const ord = [...vs].filter((l) => !l.suprimido).sort((a, b) => medidaMapa(b) - medidaMapa(a));
  const item = (l) => `<li>${sigla ? linkMunicipio(l.territorio, l.territorio_nome) : `<a href="#/uf/${SIGLA.get(l.territorio)}">${esc(l.territorio_nome)}</a>`} — ${fmtValor(l)}${ind.unidade === "contagem" ? ` (${fmt(l.por_100mil, 1)}/100 mil)` : ""}</li>`;
  $("#leitura-lado").innerHTML = `<h3>${sigla ? `Municípios de ${esc(nomeTerr(estado.t))}` : "Estados"}</h3>
    <p class="muted pequeno">${fmt(vs.length)} com valor em ${estado.a}.</p>
    <div class="extremos"><div><p class="pequeno"><b>Maiores</b></p><ol>${ord.slice(0, 5).map(item).join("")}</ol></div>
    <div><p class="pequeno"><b>Menores</b></p><ol>${ord.slice(-5).reverse().map(item).join("")}</ol></div></div>`;
}
function abrir(c) { if (estado.t === "BR") location.hash = `#/uf/${SIGLA.get(c)}`; else abrirMunicipio(c); }

function tabelaTerritorios(vs, ind) {
  const cols = [{ rot: "Território", h: (l) => (l.territorio_tipo === "municipio" ? linkMunicipio(l.territorio, l.territorio_nome) : esc(l.territorio_nome)) }, { rot: ind.nome, f: fmtValor, num: true }];
  if (ind.unidade === "percentual" && ind.tipo_fonte !== "pesquisa_amostral") cols.push({ rot: "Numerador", f: (l) => fmt(l.numerador), num: true }, { rot: "Denominador", f: (l) => fmt(l.denominador), num: true });
  if (ind.unidade === "contagem") cols.push({ rot: "Por 100 mil hab.", f: (l) => fmt(l.por_100mil, 1), num: true });
  if (ind.tipo_fonte === "pesquisa_amostral") cols.push({ rot: "Amostra", f: (l) => fmt(l.amostra), num: true });
  tabela($("#t-leitura"), [...vs].sort((a, b) => (medidaMapa(b) ?? -1) - (medidaMapa(a) ?? -1)), cols);
}

function renderSerie(ind) {
  const el = $("#g-leitura-serie");
  const s = M.serieLeitura(linhas, { indicador: ind.id, territorio: estado.t }).filter((l) => !l.suprimido);
  $("#leitura-serie-titulo").textContent = `${ind.nome} em ${nomeTerr(estado.t)}, por ano`;
  desenharSerie(el, ind, s);
}
function desenharSerie(el, ind, s) {
  if (s.length < 2) return vazio(el, s.length ? `Um ano só (${s[0].ano}): não há série.` : "Sem valores para este território.");
  const comMargem = s.filter((l) => l.margem != null);
  desenhar(el, Plot.plot({ ...estilo(), width: largura(el), height: 308, marginTop: 48, marginLeft: 48, x: { label: null, tickFormat: "d" },
    y: { label: eixo(ind), grid: true, zero: ind.unidade === "contagem" || ind.unidade === "moeda" },
    marks: [comMargem.length ? Plot.ruleX(comMargem, { x: "ano", y1: (l) => l.valor - l.margem, y2: (l) => l.valor + l.margem, stroke: css("--tinta-2"), strokeWidth: 3, strokeOpacity: 0.35 }) : null,
      Plot.line(s, { x: "ano", y: "valor", stroke: css("--marca"), strokeWidth: 2 }),
      Plot.dot(s, { x: "ano", y: "valor", fill: css("--marca"), r: 4, tip: true, title: (l) => `${l.ano}: ${fmtValor(l)}\n${fmtN(l)}` })] }));
}

function renderRecorte(ind) {
  const el = $("#g-leitura-recorte");
  $("#leitura-recorte-titulo").textContent = estado.r === "total" ? "Recorte" : `${DIMS[estado.r]} em ${nomeTerr(estado.t)}, ${estado.a}`;
  if (estado.r === "total") { $("#t-leitura-recorte").innerHTML = ""; return vazio(el, "Escolha um recorte (sexo, cor ou raça, faixa etária…) para comparar grupos."); }
  const vs = M.recortesLeitura(linhas, J, { indicador: ind.id, territorio: estado.t, ano: estado.a, dimensao: estado.r });
  if (!vs.length) { $("#t-leitura-recorte").innerHTML = ""; return vazio(el, "A fonte não publica este recorte neste território e ano."); }
  const ok = vs.filter((l) => !l.suprimido);
  desenhar(el, Plot.plot({ ...estilo(), width: largura(el), height: 60 + vs.length * 32, marginLeft: 150, marginRight: 48, x: { label: eixo(ind), grid: true },
    y: { label: null, domain: vs.map((l) => l.categoria_rotulo) },
    marks: [Plot.barX(ok, { x: "valor", y: "categoria_rotulo", fill: css("--marca"), tip: true, title: (l) => `${l.categoria_rotulo}: ${fmtValor(l)}\n${fmtN(l)}` }),
      Plot.text(ok, { x: "valor", y: "categoria_rotulo", text: fmtValor, dx: 6, textAnchor: "start", fill: css("--tinta") }),
      Plot.text(vs.filter((l) => l.suprimido), { x: 0, y: "categoria_rotulo", text: () => "não publicado pela fonte", dx: 6, textAnchor: "start", fill: css("--tinta-2") }),
      Plot.ruleX([0])] }));
  const cols = [{ rot: DIMS[estado.r], k: "categoria_rotulo" }, { rot: ind.nome, f: fmtValor, num: true }, { rot: "n", f: fmtN }];
  tabela($("#t-leitura-recorte"), vs, cols);
}

// ---------- panorama por tema (CA-33.10) ----------
function cartoes(inds, acao = "Mostrar no mapa ou gráfico") {
  return inds.map((ind) => {
      const s = M.serieLeitura(linhas, { indicador: ind.id, territorio: "BR" }).filter((l) => !l.suprimido);
      const ult = s.at(-1);
      if (!ult) return "";
      return `<button type="button" class="panorama-cartao" data-i="${esc(ind.id)}" title="${esc(ind.fonte_nome)}" aria-label="${esc(`${ind.nome}: ${fmtValor(ult)} em ${ult.ano}. ${acao}`)}">
        <span class="pc-nome">${esc(ind.nome)}</span><span class="pc-val">${fmtCurto(ult)}</span>
        <span class="pc-det">${esc([`Brasil, ${ult.ano}`, fmtN(ult)].filter(Boolean).join(" · "))}</span><span class="pc-serie" data-serie="${esc(ind.id)}"></span>
</button>`;
  }).join("");
}
function miniSeries(el) {
  el.querySelectorAll("[data-serie]").forEach((sp) => {
    const s = M.serieLeitura(linhas, { indicador: sp.dataset.serie, territorio: "BR" }).filter((l) => !l.suprimido);
    if (s.length < 2) { sp.textContent = s.length ? "um ano só" : ""; sp.classList.add("muted"); return; }
    sp.append(Plot.plot({ width: 180, height: 42, margin: 4, axis: null, x: { type: "linear" }, y: { zero: false },
      marks: [Plot.line(s, { x: "ano", y: "valor", stroke: css("--marca"), strokeWidth: 1.6 }), Plot.dot(s.slice(-1), { x: "ano", y: "valor", fill: css("--marca"), r: 2.5 })] }));
    sp.querySelector("svg")?.setAttribute("aria-hidden", "true");
  });
}
function renderPanorama() {
  const el = $("#leitura-panorama");
  el.innerHTML = Object.entries(TEMAS).map(([t, rot]) => {
    const inds = DA_ABA.filter((i) => i.tema === t);
    if (!inds.length) return "";
    // Tema recolhe e expande pelo título (CA-33.10a): <details> nativo, abre expandido.
    return `<details class="panorama-tema" open><summary><h3>${esc(rot)}</h3><span class="muted pequeno">${inds.length} ${inds.length > 1 ? "indicadores" : "indicador"}</span></summary><div class="panorama-cartoes">${cartoes(inds)}</div></details>`;
  }).join("");
  miniSeries(el);
  el.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-i]");
    if (!b) return;
    mudar({ i: b.dataset.i, t: nacional(IND.get(b.dataset.i)) ? "BR" : estado.t });
    irAoPalco("#mapa");
  });
}
// Em tela larga o gráfico está sempre à vista (CA-33.11); numa coluna só, o toque num bloco leva até ele.
function irAoPalco(sel) {
  if (!matchMedia("(min-width: 900px)").matches) $(sel).scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}
function renderPanoramaAtivo() {
  $$("#leitura-panorama [data-i]").forEach((b) => b.setAttribute("aria-current", b.dataset.i === estado.i ? "true" : "false"));
  const ativo = $$("#leitura-panorama [data-i]").find((b) => b.dataset.i === estado.i);
  if (ativo) ativo.closest("details").open = true;  // indicador escolhido em outro lugar reabre o tema dele
}

function renderCobertura() {
  tabela($("#t-cobertura"), J.cobertura.map((c) => ({ ...c, ind: IND.get(c.indicador) })), [
    { rot: "Indicador", f: (c) => c.ind.nome }, { rot: "Fonte", f: (c) => c.ind.fonte_nome },
    { rot: "Anos", f: (c) => (c.anos.length > 3 ? `${c.anos[0]}–${c.anos.at(-1)} (${c.anos.length})` : c.anos.join(", ")) },
    { rot: "Nível mais fino", f: (c) => ({ municipio: "município", uf: "UF", regiao: "região", brasil: "Brasil" }[c.ind.nivel]) },
    { rot: "Territórios com valor", f: (c) => fmt(c.territorios), num: true }, { rot: "Municípios", f: (c) => fmt(c.municipios), num: true },
  ]);
}

// ---------- mercado do livro, na aba Livros (CA-39.2, DB-14): cartões, série e canal de venda ----------
function renderMercado() {
  const el = $("#mercado-panorama");
  if (!MERCADO.length) return;
  if (!el.dataset.pronto) {
    el.dataset.pronto = "1";
    el.innerHTML = `<div class="panorama-cartoes">${cartoes(MERCADO, "Ver a série")}</div>`;
    miniSeries(el);
    el.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-i]");
      if (!b) return;
      mercadoI = b.dataset.i;
      const q = new URLSearchParams(location.search);
      if (mercadoI === MERCADO[0].id) q.delete("i"); else q.set("i", mercadoI);
      history.replaceState(null, "", `${location.pathname}?${q}${location.hash}`);
      renderMercado();
      irAoPalco("#mercado-fixo");
    });
  }
  $$("#mercado-panorama [data-i]").forEach((b) => b.setAttribute("aria-current", b.dataset.i === mercadoI ? "true" : "false"));
  const ind = IND.get(mercadoI), s = M.serieLeitura(linhas, { indicador: ind.id, territorio: "BR" }).filter((l) => !l.suprimido);
  $("#mercado-titulo").textContent = `${ind.nome} no Brasil, por ano`;
  $("#mercado-definicao").innerHTML = `${esc(ind.definicao)} ${info(`<b>Fonte:</b> ${esc(ind.fonte_nome)}<br><b>Limitações:</b> ${esc(ind.limitacoes)}`, "Fonte e limitações")}`;
  desenharSerie($("#g-mercado"), ind, s);
  // Canal de venda (vendas e faturamento): o último ano com recorte, em tabela junto da série.
  const anoCanal = [...new Set(linhas.filter((l) => l.indicador === ind.id && l.dimensao === "canal").map((l) => l.ano))].sort().at(-1);
  const canais = anoCanal ? M.recortesLeitura(linhas, J, { indicador: ind.id, territorio: "BR", ano: anoCanal, dimensao: "canal" }) : [];
  $("#t-mercado").innerHTML = `<div id="t-mercado-serie"></div>${canais.length ? `<h4>Por canal de venda, ${anoCanal}</h4><div id="t-mercado-canal"></div>` : ""}`;
  tabela($("#t-mercado-serie"), s, [{ rot: "Ano", k: "ano" }, { rot: ind.nome, f: fmtValor, num: true }, { rot: "Fonte", f: () => ind.fonte_nome }]);
  if (canais.length) tabela($("#t-mercado-canal"), canais, [{ rot: "Canal", k: "categoria_rotulo" }, { rot: ind.nome, f: fmtValor, num: true }]);
}

// ---------- abas (CA-39.1, D50): padrão ARIA tablist; Livros importa livros.js e baixa livros.json só quando abre ----------
const ABAS = [$("#aba-brasil"), $("#aba-livros")];
let livros = null;
function marcarAba(abas, id, foco) {
  for (const b of abas) {
    const sel = b.id === id;
    b.setAttribute("aria-selected", String(sel));
    b.tabIndex = sel ? 0 : -1;
    $(`#${b.getAttribute("aria-controls")}`).hidden = !sel;
    if (sel && foco) b.focus();
  }
}
function ligarAbas(abas, abrir) {
  abas.forEach((b, k) => {
    b.addEventListener("click", () => abrir(b.id));
    b.addEventListener("keydown", (ev) => {
      const alvo = { ArrowRight: k + 1, ArrowLeft: k - 1, Home: 0, End: abas.length - 1 }[ev.key];
      if (alvo == null) return;
      ev.preventDefault();
      abrir(abas[(alvo + abas.length) % abas.length].id, true);
    });
  });
}
async function abrirAba(nova, foco = false) {
  aba = nova;
  marcarAba(ABAS, `aba-${aba}`, foco);
  if (aba === "brasil") {
    const q = M.leituraParaTexto(estado, JA);
    history.replaceState(null, "", `${location.pathname}${q ? `?${q}` : ""}${location.hash}`);
    return renderTudo();  // gráfico desenhado com a aba escondida fica sem largura
  }
  const q = new URLSearchParams({ aba: "livros" });
  if (mercadoI !== MERCADO[0]?.id) q.set("i", mercadoI);
  history.replaceState(null, "", `${location.pathname}?${q}${location.hash}`);
  await carregarGraficos();
  renderMercado();
  livros ??= import("./livros.js").then((m) => m.montar());
  (await livros)?.mostrar();
}
ligarAbas(ABAS, (id, foco) => abrirAba(id.slice(4), foco));

// Subabas do palco (CA-33.12). Redesenha ao abrir: gráfico desenhado escondido fica sem largura.
const VISTAS = $$("#mapa [role=tab]");
ligarAbas(VISTAS, (id, foco) => { marcarAba(VISTAS, id, foco); $("#mapa .vista:not([hidden])").scrollTop = 0; renderTudo(); });
if (estado.r !== "total") marcarAba(VISTAS, "vt-evolucao");  // link com recorte abre onde o recorte aparece

// ---------- perfil de UF (CA-32.4, D38); o de município é a janela de municipio.js (RF-41) ----------
async function perfilUF(sigla) {
  const cod = COD_UF.get(sigla);
  if (!cod) return null;
  const nome = nomeTerr(cod);
  let blocoEventos = "";
  const [EVJ, CLJ, CBJ] = await Promise.all(["eventos.json", "concursos.json", "clubes.json"].map((u) => fetch(u).then((r) => (r.ok ? r.json() : null)).catch(() => null)));
  if (EVJ) {
    const doLugar = EVJ.eventos.filter((e) => EVJ.municipios[e.municipio]?.[1] === sigla);
    if (doLugar.length) blocoEventos = `<section class="cartao"><p class="sobretitulo">Eventos</p><h3>Eventos literários no estado</h3>
      <ul>${doLugar.map((e) => `<li><a href="eventos.html#/evento/${esc(e.id)}">${esc(e.nome)}</a> <span class="muted">${linkMunicipio(e.municipio, EVJ.municipios[e.municipio][0])}</span></li>`).join("")}</ul></section>`;
  }
  const concursos = CLJ?.concursos.filter((c) => CLJ.lugares[c.municipio][1] === sigla) ?? [];
  if (concursos.length) blocoEventos += `<section class="cartao"><p class="sobretitulo">Concursos</p><h3>Concursos literários organizados no estado</h3>
      <ul>${concursos.map((c) => `<li><a href="concursos.html#/concurso/${esc(c.id)}">${esc(c.nome)}</a> <span class="muted">${linkMunicipio(c.municipio, CLJ.lugares[c.municipio][0])}</span></li>`).join("")}</ul>
      <p><a href="concursos.html?uf=${esc(sigla)}">Concursos em que quem mora aqui pode se inscrever</a></p></section>`;
  const clubes = CBJ?.clubes.filter((c) => c.situacao === "ativa" && CBJ.lugares[c.municipio]?.[1] === sigla) ?? [];
  if (clubes.length) blocoEventos += `<section class="cartao"><p class="sobretitulo">Clubes do livro</p><h3>Clubes do livro ativos no estado</h3>
      <ul>${clubes.map((c) => `<li><a href="clubes.html#/clube/${esc(c.id)}">${esc(c.nome)}</a> <span class="muted">${linkMunicipio(c.municipio, CBJ.lugares[c.municipio][0])}</span></li>`).join("")}</ul>
      <p><a href="clubes.html?uf=${esc(sigla)}">Ver com filtros, e os on-line</a></p></section>`;
  return `<header class="perfil-cab lugar-cab"><div class="lugar-mapa"></div><div><p class="sobretitulo">Estado</p><h2 id="perfil-nome">${esc(nome)}</h2>
    <p class="muted">População (Censo 2022): ${fmt(J.territorios.find((t) => t.codigo === cod)?.populacao_2022)} · código IBGE ${esc(cod)}</p></div></header>
    <div class="perfil-lugar">${htmlIndicadores(J, linhas, cod) || `<p class="muted">Sem indicadores para este território.</p>`}
    <section class="cartao"><p class="sobretitulo">Prêmios</p><p><a class="botao" href="premios.html#/uf/${esc(sigla)}">Quem nasceu em ${esc(nome)} nos prêmios →</a></p></section>${await blocoUfscEstado(sigla)}${blocoEventos}</div>`;
}

let fundo = "";
async function rota() {
  const m = location.hash.match(/^#\/uf\/([A-Z]{2})$/);
  const dlg = $("#perfil");
  if (!m) { if (dlg.open) dlg.close(); fundo = location.hash; return; }
  const html = await perfilUF(m[1]);
  if (!html) return;
  $("#perfil-corpo").innerHTML = html;
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
  const cod = COD_UF.get(m[1]), corpo = $("#perfil-corpo").querySelector(".perfil-lugar"), alvo = $("#perfil-corpo .lugar-mapa");
  mapaBrasil([m[1]], (s) => nomeTerr(COD_UF.get(s)), nomeTerr(cod)).then((f) => alvo.replaceChildren(f)).catch((e) => console.error(e));
  await ligarIndicadores(corpo, J, linhas, cod);
}
$("#perfil").addEventListener("close", () => { if (/^#\/uf\//.test(location.hash)) history.replaceState(null, "", `${location.pathname}${location.search}${fundo}`); });
addEventListener("hashchange", rota);
fecharPerfilAoClicarFora($("#perfil"));

// ---------- início ----------
montarFundo(document.querySelector(".modulo-fundo .portal-fundo"));
montarTema(() => (aba === "brasil" ? renderTudo() : abrirAba("livros")));
montarControles();
$$(".leitura-controles select").forEach(melhorarSelect);  // menus próprios (CA-19.2); o MutationObserver refaz as opções
montarBusca(null, "/premios.html");
montarDiadorim();
montarExportacao();
renderCobertura();
blocosEmJanelas();
enxugar();
await carregarGraficos();
renderPanorama();
$("#gerado-em").textContent = `Dados gerados em ${new Date(J.gerado_em).toLocaleString("pt-BR")}.`;
await abrirAba(aba);
rota();
luzNosBlocos();
addEventListener("resize", () => { clearTimeout(window._rs); window._rs = setTimeout(() => (aba === "brasil" ? renderTudo() : renderMercado()), 200); });
