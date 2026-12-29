// Gráficos, mapa e diagramas nas respostas da Diadorim (spec CA-12.16, CA-12.17, design D57). Importado só quando uma resposta traz um.
import * as M from "./metricas.js";
import { esc, fmt, css, largura, larguraTexto, estilo, desenhar, dica, cartaoKpi, botaoExportarGrafico, carregarGraficos, carregarMermaid, textoSobre, corDe } from "./ui.js";
import { hrefSeguro } from "./diadorim.js";

const TIPOS = ["barras", "barras_empilhadas", "linha", "area", "dispersao", "numero", "mapa"];
const UFS = "AC AL AM AP BA CE DF ES GO MA MG MS MT PA PB PE PI PR RJ RN RO RR RS SC SE SP TO".split(" ");
const MAX = { categorias: 40, series: 6, cartoes: 8 };
const numero = (v) => (v == null || v === "" ? null : Number(v));

// Pedido do modelo + resultado da consulta → gráfico pronto para desenhar. O erro volta para o modelo corrigir.
export function prepararGrafico(pedido, { colunas, linhas, truncado }) {
  const tipo = String(pedido.tipo ?? "").trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (!TIPOS.includes(tipo)) throw new Error(`tipo desconhecido; use um destes: ${TIPOS.join(", ")}`);
  if (!linhas.length) throw new Error("a consulta não devolveu linhas; confira o filtro");
  const achar = (nome, papel) => {
    if (!nome) return -1;
    const i = colunas.findIndex((c) => c.toLowerCase() === String(nome).trim().toLowerCase());
    if (i < 0) throw new Error(`a coluna ${papel} "${nome}" não está na consulta; colunas: ${colunas.join(", ")}`);
    return i;
  };
  const ehNumero = (i) => linhas.some((l) => numero(l[i]) != null) && linhas.every((l) => l[i] == null || Number.isFinite(numero(l[i])));
  let iS = achar(pedido.serie, "serie"), iY = achar(pedido.y, "y"), iX = achar(pedido.x, "x");
  if (iY < 0) iY = colunas.findIndex((_, i) => i !== iX && i !== iS && ehNumero(i));
  if (iX < 0) iX = colunas.findIndex((_, i) => i !== iY && i !== iS);
  if (iS === iX || iS === iY) iS = -1;
  if (iY < 0 || !ehNumero(iY)) throw new Error("y precisa ser uma coluna numérica");
  const g = { tipo, titulo: String(pedido.titulo || "Gráfico").slice(0, 140), unidade: String(pedido.unidade ?? "").trim().slice(0, 40), rotX: iX >= 0 ? colunas[iX].replaceAll("_", " ") : "", colunas, linhas, truncado };
  if (tipo === "numero" && iX < 0) return { ...g, dados: [{ x: colunas[iY].replaceAll("_", " "), y: numero(linhas[0][iY]) }] };
  let dados = linhas.map((l) => ({ x: l[iX], y: numero(l[iY]), serie: iS >= 0 ? String(l[iS] ?? "sem dado") : null })).filter((d) => d.x != null && d.y != null);
  if (tipo === "mapa") {
    dados = dados.map((d) => ({ ...d, x: String(d.x).trim().toUpperCase(), serie: null })).filter((d) => d.x !== "EX");
    const fora = dados.find((d) => !UFS.includes(d.x));
    if (fora) throw new Error(`no mapa, x precisa ser a sigla da UF (SC, BA…); veio "${fora.x}"`);
  }
  if (!dados.length) throw new Error("nenhuma linha tem x e y preenchidos");
  if (tipo === "dispersao" && !dados.every((d) => Number.isFinite(numero(d.x)))) throw new Error("na dispersão, x também precisa ser numérico");
  const series = [...new Set(dados.map((d) => d.serie).filter((s) => s != null))];
  if (series.length > MAX.series) throw new Error(`${series.length} séries é demais para ler; agrupe em até ${MAX.series} na consulta`);
  // Ano e número viram eixo contínuo; o resto é categoria, na ordem da consulta.
  const continuo = dados.every((d) => Number.isFinite(numero(d.x)));
  if (continuo) dados.forEach((d) => { d.x = numero(d.x); }); else dados.forEach((d) => { d.x = M.ROTULO[d.x] ?? String(d.x); });
  const categorias = [...new Set(dados.map((d) => d.x))];
  if (tipo === "numero" && dados.length > MAX.cartoes) throw new Error(`no máximo ${MAX.cartoes} cartões; use barras`);
  if (/^barras/.test(tipo) && categorias.length > MAX.categorias && !continuo) throw new Error(`${categorias.length} barras é demais; use ORDER BY … LIMIT ${MAX.categorias} ou agrupe`);
  if (tipo !== "dispersao" && new Set(dados.map((d) => `${d.x}|${d.serie}`)).size < dados.length)
    throw new Error(`há mais de uma linha para o mesmo x${series.length ? " e serie" : ""}: some na consulta com GROUP BY${series.length ? "" : " ou informe serie"}`);
  return { ...g, dados, series, categorias, continuo };
}

// ---------- desenho ----------
const casasDe = (ds) => (ds.every((d) => Number.isInteger(d.y)) ? 0 : 1);
const valor = (g, v, casas) => `${fmt(v, casas)}${g.unidade === "%" ? "%" : ""}`;
// Cor por grupo: gênero, raça e região usam a cor do painel; outras séries, a ordem fixa da paleta.
function escalaDeCor(series) {
  const dim = Object.keys(M.ORDEM).find((d) => series.every((s) => M.ORDEM[d].includes(s)));
  const dominio = dim ? M.ORDEM[dim].filter((s) => series.includes(s)) : series;
  return { domain: dominio, range: dominio.map((s, i) => (dim ? corDe(dim, s) : css(`--s${i + 1}`))), tickFormat: (s) => M.ROTULO[s] ?? s, legend: true };
}
const cortar = (s, px) => { let t = String(s); while (t.length > 4 && larguraTexto(t) > px) t = `${t.slice(0, -2).trimEnd()}…`; return t; };

function plotar(el, g) {
  const w = largura(el), casas = casasDe(g.dados), temSerie = g.series.length > 0, cor1 = css("--s1");
  const titulo = (d) => `${d.x}${d.serie != null ? `, ${M.ROTULO[d.serie] ?? d.serie}` : ""}\n${valor(g, d.y, casas)}${g.unidade && g.unidade !== "%" ? ` ${g.unidade}` : ""}`;
  const comum = { width: w, style: estilo(), ariaLabel: `${g.titulo}. Os números estão na tabela logo abaixo.`, ...(temSerie ? { color: escalaDeCor(g.series) } : {}) };
  const eixoY = { label: g.unidade || null, grid: true, nice: true, ticks: 5, tickFormat: (v) => fmt(v, v % 1 ? 1 : 0) };
  const fill = temSerie ? "serie" : cor1, pos = Math.max(...g.dados.map((d) => larguraTexto(valor(g, d.y, casas)))) + 14;
  if (/^barras/.test(g.tipo) && !g.continuo) { // categorias: barras deitadas, para o nome caber
    const margem = Math.min(w * .42, Math.max(...g.categorias.map((c) => larguraTexto(c))) + 12), curto = (c) => cortar(c, margem - 12);
    const x = g.unidade === "%" ? { ...eixoY, label: null, tickFormat: (v) => `${fmt(v)}%` } : eixoY;
    if (g.tipo === "barras" && temSerie) return Plot.plot({ ...comum, height: 40 + g.categorias.length * (g.series.length * 16 + 14), marginLeft: margem, marginRight: pos, x,
      y: { axis: null, domain: comum.color.domain }, fy: { domain: g.categorias, label: null, axis: "left", tickFormat: curto, padding: .18 },
      marks: [Plot.barX(g.dados, { x: "y", y: "serie", fy: "x", fill, rx2: 3, insetTop: 1, insetBottom: 1, tip: true, title: titulo }),
        Plot.text(g.dados, { x: "y", y: "serie", fy: "x", text: (d) => valor(g, d.y, casas), dx: 5, textAnchor: "start", fill: css("--tinta") }), Plot.ruleX([0])] });
    return Plot.plot({ ...comum, height: 44 + g.categorias.length * 26, marginLeft: margem, marginRight: temSerie ? 16 : pos, x, y: { domain: g.categorias, label: null, tickFormat: curto },
      marks: [Plot.barX(g.dados, { x: "y", y: "x", fill, insetTop: 3, insetBottom: 3, ...(temSerie ? { insetLeft: 1, insetRight: 1 } : { rx2: 3 }), tip: true, title: titulo }),
        temSerie ? null : Plot.text(g.dados, { x: "y", y: "x", text: (d) => valor(g, d.y, casas), dx: 5, textAnchor: "start", fill: css("--tinta") }), Plot.ruleX([0])] });
  }
  const passo = Math.max(1, Math.ceil(g.categorias.length / (w / 46))), poucos = g.categorias.filter((_, i) => i % passo === 0);
  const ano = (v) => String(v), base = { ...comum, height: 260, marginLeft: 44, marginBottom: 34, y: eixoY };
  if (/^barras/.test(g.tipo)) return Plot.plot({ ...base, x: { label: null, type: "band", domain: [...g.categorias].sort((a, b) => a - b), tickFormat: ano, ticks: [...poucos], padding: .2 },
    marks: [Plot.barY(g.dados, { x: "x", y: "y", fill, ...(temSerie ? { insetTop: 1 } : { ry2: 3 }), tip: true, title: titulo }), Plot.ruleY([0])] });
  if (g.tipo === "dispersao") return Plot.plot({ ...base, x: { label: g.rotX, grid: true, nice: true, ticks: 6, tickFormat: (v) => (v > 1400 && v < 2100 ? ano(v) : fmt(v, v % 1 ? 1 : 0)) },
    marks: [Plot.dot(g.dados, { x: "x", y: "y", fill, r: 4, stroke: css("--superficie"), tip: true, title: titulo })] });
  // Linha e área: ano vira eixo contínuo; categoria fica na ordem da consulta.
  const x = g.continuo ? { label: null, tickFormat: ano, ticks: Math.min(7, g.categorias.length) } : { label: null, type: "point", domain: g.categorias, ticks: poucos, tickFormat: (c) => cortar(c, 70) };
  const stroke = temSerie ? "serie" : cor1, porX = (a, b) => (g.continuo ? a.x - b.x : 0);
  // Área empilhada precisa de todas as séries em todo x: o que a consulta não trouxe entra como zero.
  const chaves = new Map(g.dados.map((d) => [`${d.x}|${d.serie}`, d]));
  const ds = (g.tipo === "area" && temSerie ? g.categorias.flatMap((c) => g.series.map((s) => chaves.get(`${c}|${s}`) ?? { x: c, y: 0, serie: s })) : [...g.dados]).sort(porX);
  return Plot.plot({ ...base, x, marks: [
    g.tipo === "area" ? Plot.areaY(ds, { x: "x", y: "y", fill, fillOpacity: temSerie ? .85 : .25 }) : null,
    g.tipo === "area" && temSerie ? null : Plot.line(ds, { x: "x", y: "y", stroke, strokeWidth: 2 }),
    g.tipo === "area" && temSerie ? null : Plot.dot(ds, { x: "x", y: "y", fill, r: ds.length > 80 ? 2 : 3.5 }),
    Plot.tip(ds, Plot.pointer(g.tipo === "area" && temSerie ? Plot.stackY({ x: "x", y: "y", z: "serie", title: titulo }) : { x: "x", y: "y", title: titulo })), Plot.ruleY([0])] });
}

let malha = null;
async function mapa(el, g) {
  malha ??= await fetch("/br-uf.json").then((r) => { if (!r.ok) throw new Error(`br-uf.json: ${r.status}`); return r.json(); });
  const w = Math.min(largura(el), 520), h = Math.round(w * .98), porUF = new Map(g.dados.map((d) => [d.x, d.y])), casas = casasDe(g.dados);
  const caminho = d3.geoPath(d3.geoIdentity().reflectY(true).fitExtent([[6, 6], [w - 6, h - 6]], malha));
  const valores = [...new Set(g.dados.map((d) => d.y).filter((v) => v > 0))].sort(d3.ascending), n = Math.min(5, valores.length);
  const rampa = n > 1 ? d3.quantize(d3.interpolateLab(css("--seq-0"), css("--seq-1")), n) : [css("--seq-1")];
  const escala = d3.scaleQuantile(valores, rampa), cor = (v) => (v > 0 ? escala(v) : css("--grade"));
  const texto = (uf) => (porUF.has(uf) ? `${valor(g, porUF.get(uf), casas)}${g.unidade && g.unidade !== "%" ? ` ${g.unidade}` : ""}` : "sem linha na consulta");
  const svg = d3.create("svg").attr("viewBox", [0, 0, w, h]).attr("width", w).attr("role", "img").attr("aria-label", `${g.titulo}. Os números estão na tabela logo abaixo.`);
  svg.append("g").selectAll("path").data(malha.features).join("path").attr("class", "uf").attr("d", caminho).attr("fill", (f) => cor(porUF.get(f.properties.uf)))
    .on("pointermove", (ev, f) => dica.mostrar(ev, `<b>${esc(f.properties.uf)}</b>${esc(texto(f.properties.uf))}`)).on("pointerleave", dica.esconder);
  svg.append("g").attr("aria-hidden", "true").selectAll("text").data(malha.features.filter((f) => caminho.area(f) > 900)).join("text")
    .attr("transform", (f) => `translate(${caminho.centroid(f)})`).attr("text-anchor", "middle").attr("dy", "0.35em").attr("font-size", 11).attr("pointer-events", "none")
    .attr("fill", (f) => { const v = porUF.get(f.properties.uf); return v > 0 ? textoSobre(n > 1 ? rampa.indexOf(escala(v)) / (n - 1) : 1) : css("--tinta-2"); })
    .text((f) => (porUF.has(f.properties.uf) ? `${f.properties.uf} ${fmt(porUF.get(f.properties.uf), casas)}` : f.properties.uf));
  const legenda = document.createElement("div");
  legenda.className = "mapa-legenda";
  legenda.style.justifyContent = "center";
  legenda.innerHTML = `<span><i style="display:inline-block;width:12px;height:12px;border-radius:3px;background:${css("--grade")};vertical-align:-1px"></i> zero ou sem dado</span>
    <span class="escala">${rampa.map((c) => `<i style="background:${c}"></i>`).join("")}</span><span>${valores.length ? `${valor(g, valores[0], casas)} → ${valor(g, valores.at(-1), casas)}` : ""}${g.unidade && g.unidade !== "%" ? ` ${esc(g.unidade)}` : ""}</span>`;
  el.replaceChildren(svg.node(), legenda, botaoExportarGrafico());
}

async function desenharGrafico(fig, g) {
  const el = fig.querySelector(".grafico");
  try {
    if (g.tipo === "numero") { const casas = casasDe(g.dados); el.innerHTML = `<div class="kpis">${g.dados.map((d) => cartaoKpi(esc(d.x), esc(valor(g, d.y, casas)), g.unidade === "%" ? "" : esc(g.unidade), null)).join("")}</div>`; return; }
    await carregarGraficos();
    if (g.tipo === "mapa") await mapa(el, g); else desenhar(el, plotar(el, g));
  } catch (e) {
    console.error(e);
    el.innerHTML = `<p class="muted">O gráfico não carregou; os números estão na tabela.</p>`;
    fig.querySelector("details").open = true;
  }
}

// ---------- Mermaid ----------
// A biblioteca só lê cor em hex/rgb: resolve var() e color-mix() num pixel, sobre a cor do painel.
let tela = null;
function hex(cor) {
  tela ??= Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
  const prova = document.body.appendChild(document.createElement("i"));
  for (const c of [css("--superficie"), cor]) { prova.style.color = c; tela.fillStyle = getComputedStyle(prova).color; tela.fillRect(0, 0, 1, 1); }
  prova.remove();
  return `#${[...tela.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}
// Do código do modelo só entra o desenho: configuração (%%{…}%% e cabeçalho YAML) sai, nó com imagem é recusado
// e qualquer tag HTML vira texto. Ficam <br> e o <<estereótipo>> dos diagramas de classe.
export function limparMermaid(codigo) {
  let c = String(codigo).replace(/^\s*---\r?\n[\s\S]*?\r?\n---\s*\r?\n/, "").replace(/%%\{[\s\S]*?\}%%/g, "").trim();
  if (FLUXO.test(c)) c = c.replace(/^[ \t]*(style|classDef|linkStyle)\s.*(\r?\n|$)/gm, "").trimEnd(); // cor fixa do modelo some no tema escuro
  if (/@\{[^}]*\bimg\s*:/i.test(c) || /<img\b/i.test(c)) throw new Error("diagrama com imagem externa");
  return c.replace(/<(?=[a-z/!?])(?!\/?br\s*\/?>)/gi, (m, i) => (/^<\w+>>/.test(c.slice(i)) && c[i - 1] === "<" ? m : "#lt;"));
}
// Modelo esquece as aspas, e parêntese solto em rótulo de fluxo é erro de sintaxe: `|1959 (único)|`, `A[Lista (curta)]`.
// Põe aspas em todo rótulo sem elas. Só roda quando o Mermaid recusa o código (CA-12.17).
const FLUXO = /^\s*(flowchart|graph)\b/i, FECHA = { "[": "]", "(": ")", "{": "}" };
const aspas = (t) => (/^\s*".*"\s*$/.test(t) ? t : `"${t.trim().replaceAll('"', "″")}"`);
export function consertarFluxo(codigo) {
  if (!FLUXO.test(codigo)) return codigo;
  return codigo.split("\n").map((l, n) => {
    if (!n || /^\s*(%%|click\b|direction\b|end\s*$)/.test(l)) return l;
    const sub = l.match(/^(\s*subgraph\s+)([^"[]*[^\w\s"[][^"[]*)$/);
    if (sub) return sub[1] + aspas(sub[2]);
    let out = "";
    for (let i = 0; i < l.length;) {
      const resto = l.slice(i), pronto = resto.match(/^"[^"]*"/), seta = resto.match(/^\|([^|]+)\|/), meio = resto.match(/^(--|==|-\.)(\s+)([^"|>\s-][^|>]*?)(\s+)(-->|---|==>|\.->)/);
      if (pronto) { out += pronto[0]; i += pronto[0].length; continue; }
      if (seta) { out += `|${aspas(seta[1])}|`; i += seta[0].length; continue; }
      if (meio) { out += `${meio[1]} ${aspas(meio[3])} ${meio[5]}`; i += meio[0].length; continue; }
      const abre = l[i], fecha = FECHA[abre];
      if (fecha && /[\p{L}\p{N}_]/u.test(l[i - 1] ?? "")) { // nó: do abre até o fecha que o equilibra
        let j = i, fundo = 0;
        do { if (l[j] === abre) fundo++; else if (l[j] === fecha) fundo--; j++; } while (fundo && j < l.length);
        if (!fundo) {
          let miolo = l.slice(i + 1, j - 1), a = abre, f = fecha;
          while (FECHA[miolo[0]] && miolo.at(-1) === FECHA[miolo[0]] && a.length < 3) { a += miolo[0]; f = miolo.at(-1) + f; miolo = miolo.slice(1, -1); } // ((x)), ([x]), [(x)], {{x}}
          out += a + aspas(miolo) + f; i = j; continue;
        }
      }
      out += l[i++];
    }
    return out;
  }).join("\n");
}
let nDiagrama = 0;
async function desenharDiagrama(fig) {
  fig._codigo ??= fig.querySelector("code").textContent;
  try {
    let codigo = limparMermaid(fig._codigo);
    const mermaid = await carregarMermaid();
    const cor = (v) => hex(css(v)), tinta = cor("--tinta"), fundo = cor("--superficie"), suave = cor("--marca-suave"), linha = cor("--tinta-2"), marca = cor("--marca");
    const escala = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [[`cScale${i}`, hex(`color-mix(in srgb, ${css(`--s${(i % 6) + 1}`)} 26%, ${fundo})`)], [`cScaleLabel${i}`, tinta], [`cScaleInv${i}`, linha]]).flat());
    const fatias = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`pie${i + 1}`, cor(`--s${(i % 6) + 1}`)]));
    mermaid.initialize({ startOnLoad: false, securityLevel: "strict", suppressErrorRendering: true, htmlLabels: false, flowchart: { htmlLabels: false }, theme: "base", fontFamily: getComputedStyle(document.body).fontFamily,
      themeVariables: { ...escala, ...fatias, background: fundo, primaryColor: suave, primaryTextColor: tinta, primaryBorderColor: marca, secondaryColor: fundo, tertiaryColor: fundo, lineColor: linha, textColor: tinta, titleColor: tinta,
        edgeLabelBackground: fundo, clusterBkg: fundo, clusterBorder: linha, noteBkgColor: suave, noteTextColor: tinta, noteBorderColor: marca, actorBkg: suave, actorTextColor: tinta, actorBorder: marca, signalColor: linha, signalTextColor: tinta, fontSize: "14px" } });
    if (!await mermaid.parse(codigo, { suppressErrors: true })) codigo = consertarFluxo(codigo);
    const { svg } = await mermaid.render(`dd-mermaid-${++nDiagrama}`, codigo);
    const el = Object.assign(document.createElement("div"), { className: "grafico" });
    el.innerHTML = svg;
    const no = el.querySelector("svg");
    no.querySelectorAll("a").forEach((a) => { // link do diagrama segue a mesma regra dos links do texto
      const h = hrefSeguro(a.getAttribute("href") ?? a.getAttribute("xlink:href") ?? "");
      a.removeAttribute("xlink:href");
      if (h) { a.setAttribute("href", h); a.setAttribute("target", h.startsWith("#") ? "_self" : "_blank"); a.setAttribute("rel", "noopener noreferrer"); } else a.removeAttribute("href");
    });
    no.setAttribute("role", "img");
    no.setAttribute("aria-label", "Diagrama; o texto dele está no código logo abaixo");
    no.style.minWidth = `${Math.min(no.viewBox.baseVal.width || 0, 560)}px`; // diagrama largo rola de lado em vez de encolher até sumir
    el.append(botaoExportarGrafico());
    const cod = document.createElement("details");
    cod.innerHTML = `<summary>Ver o código do diagrama</summary><pre><code>${esc(fig._codigo)}</code></pre>`;
    fig.replaceChildren(el, cod);
  } catch (e) {
    console.warn("diagrama:", e.message);
    fig.innerHTML = `<p class="muted pequeno">O diagrama não pôde ser desenhado. Este é o código dele:</p><pre><code>${esc(fig._codigo)}</code></pre>`;
  }
}

// ---------- redesenho: nova largura (tela cheia, janela) ou novo tema ----------
const feitos = new Map(); // figura → gráfico (null = diagrama)
const pintar = async (fig, g) => (g ? desenharGrafico(fig, g) : desenharDiagrama(fig));
let observando = false;
function observar(conversa) {
  if (observando) return;
  observando = true;
  let espera, antes = conversa.clientWidth;
  const refazer = (tambemDiagramas) => { clearTimeout(espera); espera = setTimeout(async () => {
    for (const [fig, g] of feitos) if (!fig.isConnected) feitos.delete(fig); else if (g || tambemDiagramas) await pintar(fig, g);
  }, 120); };
  new ResizeObserver(() => { const w = conversa.clientWidth; if (w && w !== antes) { antes = w; refazer(false); } }).observe(conversa); // largura 0 = chat fechado
  new MutationObserver(() => refazer(true)).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => refazer(true));
}
export async function desenharTudo(msg, graficos) {
  observar(msg.parentElement);
  // Um por vez: o Mermaid guarda configuração global.
  for (const fig of msg.querySelectorAll(".dd-grafico, .dd-mermaid")) { const g = graficos[fig.dataset.g] ?? null; feitos.set(fig, g); await pintar(fig, g); }
}
