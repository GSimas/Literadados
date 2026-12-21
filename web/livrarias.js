// Módulo Livrarias (spec RF-40, design D52): cadastro conferido das livrarias do Brasil e, à parte, os cadastros oficiais. Dados em livrarias.json;
// CNPJ e nome de cada município em leitura/livrarias_cnpj/<UF>.json e leitura/municipios/<UF>.json, os mesmos do módulo Leitura.
import * as M from "./metricas.js";
import { $, $$, fmt, fmtPct, nPequeno, esc, css, largura, tabela, dica, desenhar, vazio, estilo, carregarGraficos, melhorarSelect, botaoExportarGrafico, textoSobre, luzNosBlocos, enxugar, cartaoKpi, fecharPerfilAoClicarFora, linkMunicipio } from "./ui.js";
import { abrirMunicipio } from "./municipio.js";
import { montarFundo, montarTema } from "./tema.js";
import { montarBusca } from "./busca.js";
import { montarDiadorim } from "./diadorim.js";
import { montarExportacao } from "./exportar.js";

const J = await fetch("livrarias.json").then((r) => (r.ok ? r.json() : null)).catch(() => null);
const VAZIO = { q: "", uf: "", cidade: "", tipo: "", rede: "", sit: "" };
const CNPJ = J?.cnpj, MUNIC = J?.munic, LIV = new Map((J?.livrarias ?? []).map((l) => [l.id, l]));
const MEDIDAS = { ...(MUNIC ? { munic: "Municípios com livraria (IBGE)" } : {}), ...(CNPJ ? { taxa: "CNPJ ativos por 100 mil hab." } : {}), cadastro: "Livrarias conferidas" };
let filtro = J ? M.livrariasDeTexto(location.search, J) : VAZIO, medida = CNPJ ? "taxa" : "cadastro";
const nomeUF = (uf) => J.ufs[uf]?.[1] ?? uf;
const cidade = (c) => (J.municipios[c] ? `${J.municipios[c].nome} (${J.municipios[c].uf})` : "");
const plural = (n, um, varios) => `${fmt(n)} ${n === 1 ? um : varios}`;
const data = (d) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString("pt-BR") : "–");
const link = (u, rot) => `<a href="${esc(u)}" rel="noopener" target="_blank">${rot}</a>`;
const sitDe = (l) => M.SITUACOES_LIVRARIA[l.sit ?? "ativa"];
const buscarJson = (u) => fetch(u).then((r) => (r.ok ? r.json() : null)).catch(() => null);
const cache = new Map();
const umaVez = (u) => { if (!cache.has(u)) cache.set(u, buscarJson(u)); return cache.get(u); };

// ---------- números: os oficiais e o cadastro, sempre separados (CA-40.5) ----------
function renderOficiais() {
  const br = MUNIC?.ufs.BR?.at(-1), c = CNPJ?.ufs.BR, ult = M.serieCnpjLivrarias(J).filter((l) => !CNPJ || l.ano < CNPJ.ano).at(-1);
  $("#lv-oficiais").innerHTML = (c ? cartaoKpi("Livrarias com CNPJ ativo", fmt(c[0]), `Receita Federal, ${CNPJ.ano}; inclui empresa sem loja aberta e loja on-line`)
    + cartaoKpi("CNPJ por 100 mil hab.", fmt(c[1], 1), `Receita Federal, ${CNPJ.ano}; população do Censo 2022`) : "")
    + (br ? cartaoKpi("Municípios com livraria", fmtPct(br[1]), `${fmt(br[2])} de ${fmt(br[3])}, declarado pelas prefeituras; IBGE, MUNIC ${br[0]}`) : "")
    + (ult ? cartaoKpi("Aberturas e baixas", `${fmt(ult.aberturas)} e ${fmt(ult.baixas)}`, `CNPJ de livrarias abertos e baixados em ${ult.ano}; Receita Federal`) : "");
}
function renderNumeros(ls) {
  const r = M.resumoLivrarias(J, ls), todas = J.livrarias.length;
  $("#lv-kpis").innerHTML = cartaoKpi("Livrarias conferidas", fmt(r.n), r.n === todas ? `${fmt(r.ativas)} ativas` : `de ${fmt(todas)} no cadastro; ${fmt(r.ativas)} ativas`)
    + cartaoKpi("Cidades com livraria conferida", fmt(r.cidades), `em ${plural(r.ufs, "UF", "UFs")}; o país tem ${fmt(J.n_municipios)} municípios`)
    + cartaoKpi("Cidades percorridas por inteiro", fmt(r.conferidas), "todas as candidatas do CNPJ e do OpenStreetMap vistas uma a uma")
    + cartaoKpi("De rede e independentes", `${fmt(r.rede)} e ${fmt(r.independentes)}`, `livrarias ativas; ${plural(r.sebos, "é sebo", "são sebos")}`);
}

// ---------- mapa: Brasil por UF, ou uma UF por município (CA-40.6) ----------
async function dadosMapa(ls) {
  const uf = filtro.uf;
  const noCad = d3.rollup(ls, (v) => v.length, (l) => (uf ? l.mun : J.municipios[l.mun].uf));
  if (!uf) {
    const malha = await umaVez("br-uf.json");
    return { malha, itens: malha.features.map((f) => f.properties.uf).map((u) => ({ chave: u, nome: nomeUF(u), cnpj: CNPJ?.ufs[u]?.[0], taxa: CNPJ?.ufs[u]?.[1], munic: MUNIC?.ufs[u]?.at(-1),
      cadastro: noCad.get(u) ?? 0, estado: J.livrarias.some((l) => J.municipios[l.mun].uf === u) ? "parcial" : "nao" })), chave: (f) => f.properties.uf };
  }
  const [malha, ms, cs] = await Promise.all([umaVez(`malha/${uf}.json`), umaVez(`leitura/municipios/${uf}.json`), umaVez(`leitura/livrarias_cnpj/${uf}.json`)]);
  const pop = new Map(ms.municipios.map(([c, n, p]) => [c, [n, p]])), n = new Map((cs?.valores ?? []).map((v) => [v[1], v[5]]));
  return { malha, chave: (f) => f.properties.codigo, itens: malha.features.map((f) => f.properties.codigo).filter((c) => pop.has(c)).map((c) => ({ chave: c, nome: pop.get(c)[0], cnpj: n.get(c),
    taxa: n.has(c) && pop.get(c)[1] ? (1e5 * n.get(c)) / pop.get(c)[1] : null, cadastro: noCad.get(c) ?? 0, estado: M.coberturaCidade(J, c) })) };
}
const valorDe = (d, m) => (m === "munic" ? d.munic?.[1] : m === "taxa" ? d.taxa : d.estado === "nao" ? null : d.cadastro);
const textoValor = (d, m) => (m === "munic" ? (d.munic ? `${fmtPct(d.munic[1])} dos municípios (${fmt(d.munic[2])} de ${fmt(d.munic[3])}), ${d.munic[0]}` : "sem valor")
  : m === "taxa" ? (d.cnpj == null ? "sem valor" : `${fmt(d.taxa, 1)} CNPJ ativos por 100 mil hab. (${fmt(d.cnpj)})`)
    : d.estado === "nao" ? "ainda não conferida" : `${plural(d.cadastro, "livraria conferida", "livrarias conferidas")}${filtro.uf && d.estado === "parcial" ? " (cobertura parcial)" : ""}`);
let desenho = 0;
async function renderMapa(ls) {
  const el = $("#g-lv-mapa"), vez = ++desenho, uf = filtro.uf;
  // A MUNIC só publica por UF: dentro do estado, o mapa passa para o CNPJ, e a escolha volta quando o mapa volta ao Brasil.
  const m = uf && medida === "munic" ? "taxa" : medida;
  opcoes($("#lv-medida"), Object.entries(MEDIDAS).filter(([k]) => !uf || k !== "munic"), m);
  const { malha, itens, chave } = await dadosMapa(ls);
  if (vez !== desenho) return; // outro filtro chegou antes
  const por = new Map(itens.map((d) => [d.chave, d])), w = Math.min(largura(el), 620), h = Math.round(w * 0.98);
  const caminho = d3.geoPath(d3.geoIdentity().reflectY(true).fitExtent([[8, 8], [w - 8, h - 8]], malha));
  // Raiz quadrada (menos na taxa por UF): poucos lugares concentram tanto que, na escala linear, os outros ficariam iguais.
  const max = Math.max(1, d3.max(itens, (d) => valorDe(d, m)) ?? 0), raiz = m === "cadastro" || (m === "taxa" && !!uf), frac = (v) => (m === "munic" ? v / 100 : raiz ? Math.sqrt(v / max) : v / max), cor = d3.interpolateLab(css("--seq-0"), css("--seq-1"));
  const pinta = (d) => { const v = d && valorDe(d, m); return v == null ? (m === "cadastro" ? "url(#hachura)" : css("--grade")) : v === 0 ? css("--grade") : cor(frac(v)); };
  const acao = (c) => (uf ? abrirMunicipio(c) : mudar({ uf: c }));
  const svg = d3.create("svg").attr("viewBox", [0, 0, w, h]).attr("width", w).attr("role", "group").attr("aria-label", `Mapa ${uf ? `dos municípios de ${nomeUF(uf)}` : "do Brasil por UF"}: ${MEDIDAS[m]}`);
  const pad = svg.append("defs").append("pattern").attr("id", "hachura").attr("width", 6).attr("height", 6).attr("patternUnits", "userSpaceOnUse").attr("patternTransform", "rotate(45)");
  pad.append("rect").attr("width", 6).attr("height", 6).attr("fill", css("--superficie"));
  pad.append("rect").attr("width", 1.6).attr("height", 6).attr("fill", css("--s-na"));
  svg.append("g").selectAll("path").data(malha.features.filter((f) => por.has(chave(f)))).join("path").attr("class", (f) => `uf${chave(f) === filtro.cidade ? " sel" : ""}${valorDe(por.get(chave(f)), m) == null ? " sem" : ""}`).attr("d", caminho)
    .attr("fill", (f) => pinta(por.get(chave(f)))).attr("tabindex", 0).attr("role", uf ? "link" : "button")
    .attr("aria-label", (f) => { const d = por.get(chave(f)); return `${d.nome}: ${textoValor(d, m)}`; })
    .on("pointermove", (ev, f) => { const d = por.get(chave(f)); dica.mostrar(ev, `<b>${esc(d.nome)}</b>${esc(textoValor(d, m))}`); })
    .on("pointerleave", dica.esconder)
    .on("click", (ev, f) => { dica.esconder(); acao(chave(f)); })
    .on("keydown", (ev, f) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); acao(chave(f)); } });
  if (!uf) svg.append("g").attr("aria-hidden", "true").selectAll("text").data(malha.features.filter((f) => caminho.area(f) > 900 && valorDe(por.get(chave(f)), m))).join("text")
    .attr("transform", (f) => `translate(${caminho.centroid(f)})`).attr("text-anchor", "middle").attr("dy", "0.35em")
    .attr("fill", (f) => textoSobre(frac(valorDe(por.get(chave(f)), m)))).text((f) => `${chave(f)} ${fmt(valorDe(por.get(chave(f)), m))}${m === "munic" ? "%" : ""}`);
  const leg = Object.assign(document.createElement("div"), { className: "mapa-legenda" });
  leg.innerHTML = `${m === "cadastro" ? `<span><i class="amostra hachura"></i> ainda não conferid${uf ? "a" : "o"}</span>` : ""}<span><i class="amostra"></i> ${m === "cadastro" ? "nenhuma no filtro" : "zero ou sem valor"}</span>
    <span class="escala">${d3.range(5).map((i) => `<i style="background:${cor(i / 4)}"></i>`).join("")}</span><span>até ${m === "munic" ? "100%" : fmt(max, m === "taxa" ? 1 : 0)}</span>`;
  el.replaceChildren(svg.node(), leg, botaoExportarGrafico());
  $("#lv-onde").textContent = $("#lv-tempo-onde").textContent = uf ? nomeUF(uf) : "Brasil";
  $("#lv-voltar").hidden = !uf;
  $("#lv-mapa-nota").textContent = `${{ munic: `Municípios em que a prefeitura declarou haver livraria. IBGE, MUNIC ${MUNIC?.ufs.BR?.at(-1)[0]}. Não segue os filtros de loja.`,
    taxa: `Estabelecimentos com atividade principal de venda de livros, Receita Federal, ${CNPJ?.ano}; população do Censo 2022. Em município pequeno, um CNPJ só já dá uma taxa alta. Não segue os filtros de loja.`,
    cadastro: `Livrarias do cadastro no filtro (n = ${fmt(ls.length)}). O número mostra até onde a conferência chegou, não quantas livrarias o lugar tem.` }[m]}${raiz ? " Cor em escala de raiz quadrada." : ""} Malha: IBGE.`;
  const ord = [...itens].sort((a, b) => (valorDe(b, m) ?? -1) - (valorDe(a, m) ?? -1) || a.nome.localeCompare(b.nome, "pt-BR"));
  tabela($("#t-lv-mapa"), ord, [{ rot: uf ? "Município" : "UF", h: (d) => linkMunicipio(uf && d.chave, d.nome) }, ...(uf ? [] : [{ rot: "Municípios com livraria", f: (d) => (d.munic ? fmtPct(d.munic[1]) : "–"), num: true }]),
    { rot: "CNPJ ativos", f: (d) => fmt(d.cnpj), num: true }, { rot: "CNPJ por 100 mil hab.", f: (d) => fmt(d.taxa, 1), num: true },
    { rot: "Livrarias conferidas", f: (d) => (d.estado === "nao" ? "–" : fmt(d.cadastro)), num: true }, ...(uf ? [{ rot: "Cobertura", f: (d) => M.COBERTURA_CIDADE[d.estado] }] : [])]);
  const com = ord.filter((d) => valorDe(d, m));
  $("#lv-lado").innerHTML = `<h3>${uf ? `Municípios (${uf})` : "Estados"}</h3><p class="muted pequeno">${esc(MEDIDAS[m])}: ${fmt(com.length)} de ${fmt(itens.length)} ${m === "cadastro" ? "com livraria no filtro" : "acima de zero"}.</p>
    ${com.length ? `<ol>${com.slice(0, 10).map((d) => `<li>${uf ? linkMunicipio(d.chave, d.nome) : `<a href="?uf=${d.chave}" data-chave="${d.chave}">${esc(d.nome)}</a>`}<br><span class="muted pequeno">${esc(textoValor(d, m))}</span></li>`).join("")}</ol>` : `<p class="vazio">Nenhum lugar com livraria no filtro.</p>`}`;
  if (!uf) $$("#lv-lado a").forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); mudar({ uf: a.dataset.chave }); }));
}

// ---------- séries (CA-40.10): uma fonte e uma escala por gráfico ----------
function renderCnpj() {
  const el = $("#g-lv-cnpj"), s = M.serieCnpjLivrarias(J, filtro.uf);
  if (!s.length) return vazio(el);
  const lote = s.filter((l) => l.lote), partes = [["Aberturas", "aberturas", css("--s1")], ["Baixas", "baixas", css("--s3")]];
  const linhas = partes.flatMap(([serie, k]) => s.map((l) => ({ serie, ano: l.ano, v: l[k], lote: k === "baixas" ? l.lote : 0 })));
  desenhar(el, Plot.plot({ style: estilo(), width: largura(el), height: 300, marginLeft: 48, marginRight: 14, ariaLabel: `Aberturas e baixas de CNPJ de livrarias por ano, ${filtro.uf ? nomeUF(filtro.uf) : "Brasil"}`,
    x: { label: null, tickFormat: "d" }, y: { label: "estabelecimentos por ano", grid: true, zero: true, tickFormat: (v) => fmt(v) },
    color: { domain: partes.map((p) => p[0]), range: partes.map((p) => p[2]), legend: true },
    marks: [Plot.ruleY([0], { stroke: css("--eixo") }), Plot.line(linhas, { x: "ano", y: "v", stroke: "serie", strokeWidth: 2 }),
      Plot.dot(linhas, { x: "ano", y: "v", fill: "serie", r: 3, symbol: (l) => (l.serie === "Baixas" ? "square" : "circle"), tip: true,
        title: (l) => `${l.serie} em ${l.ano}: ${fmt(l.v)}${l.lote ? `\nmais ${fmt(l.lote)} baixadas em massa pela Receita` : ""}` })] }));
  $("#lv-cnpj-nota").textContent = `Receita Federal, pela atividade principal de hoje. A baixa pode sair anos depois de a loja fechar.${CNPJ && s.at(-1).ano === CNPJ.ano ? ` ${CNPJ.ano} está incompleto.` : ""}${lote.length
    ? ` Fora do gráfico: ${lote.map((l) => `${fmt(l.lote)} em ${l.ano}`).join(", ")}, baixas de dias em que a Receita encerrou mais de mil livrarias de uma vez, o que parece limpeza de cadastro.` : ""}`;
  tabela($("#t-lv-cnpj"), s, [{ rot: "Ano", k: "ano" }, { rot: "Aberturas", f: (l) => fmt(l.aberturas), num: true }, { rot: "Baixas", f: (l) => fmt(l.baixas), num: true }, { rot: "Baixas em massa", f: (l) => fmt(l.lote), num: true }]);
}
function renderMunic() {
  const el = $("#g-lv-munic"), s = (MUNIC?.ufs[filtro.uf || "BR"] ?? []).map(([ano, v, num, den]) => ({ ano, v, num, den }));
  if (!s.length) return vazio(el);
  desenhar(el, Plot.plot({ style: estilo(), width: largura(el), height: 300, marginLeft: 48, marginRight: 18, ariaLabel: `Percentual de municípios com livraria, ${filtro.uf ? nomeUF(filtro.uf) : "Brasil"}`,
    x: { label: null, ticks: s.map((l) => l.ano).filter((a) => a !== 2005 && a !== 2012), tickFormat: "d" }, y: { label: "% dos municípios", grid: true, domain: [0, Math.max(50, d3.max(s, (l) => l.v))] },
    marks: [Plot.ruleY([0], { stroke: css("--eixo") }), Plot.line(s, { x: "ano", y: "v", stroke: css("--s1"), strokeWidth: 2 }),
      Plot.dot(s, { x: "ano", y: "v", fill: css("--s1"), r: 4, tip: true, title: (l) => `${l.ano}: ${fmtPct(l.v)}\n${fmt(l.num)} de ${fmt(l.den)} municípios` })] }));
  $("#lv-munic-nota").innerHTML = `IBGE, <a href="leitura.html?i=municipios_livraria">MUNIC</a>: a prefeitura declara se há ao menos uma livraria. A pergunta mudou de bloco entre as edições: compare os anos com cautela.${nPequeno(s.at(-1).den)}`;
  tabela($("#t-lv-munic"), s, [{ rot: "Ano", k: "ano" }, { rot: "Municípios com livraria", f: (l) => fmt(l.num), num: true }, { rot: "Total", f: (l) => fmt(l.den), num: true }, { rot: "%", f: (l) => fmtPct(l.v), num: true }]);
}

// ---------- lista ----------
function renderLista(ls) {
  $("#lv-lista-n").textContent = `${plural(ls.length, "livraria", "livrarias")} no filtro.`;
  tabela($("#t-livrarias"), ls, [{ rot: "Livraria", h: (l) => `<a href="#/livraria/${esc(l.id)}">${esc(l.nome)}</a>` }, { rot: "Cidade", h: (l) => linkMunicipio(l.mun, cidade(l.mun)) }, { rot: "Bairro", f: (l) => l.bairro ?? "" }, { rot: "Tipo", f: (l) => M.TIPOS_LIVRARIA[l.tipo] },
    { rot: "Rede", f: (l) => M.REDES_LIVRARIA[l.rede ? "sim" : "nao"] }, { rot: "Situação", f: sitDe }]);
}

async function render() {
  const ls = M.filtrarLivrarias(J, filtro);
  $("#lv-limpar").hidden = !M.livrariasParaTexto(filtro);
  renderNumeros(ls);
  renderLista(ls);
  await Promise.all([carregarGraficos(), renderMapa(ls)]);
  renderCnpj(); renderMunic();
}

// ---------- perfil de livraria (CA-40.9); o de cidade é a janela de municipio.js (CA-40.7, RF-41) ----------
function perfilLivraria(l) {
  const m = J.municipios[l.mun], cen = J.cenario.includes(l.mun), conferir = M.aConferir({ verificado_em: l.ver }, J.gerado_em);
  return `<header class="perfil-cab simples"><p class="sobretitulo">${esc(M.TIPOS_LIVRARIA[l.tipo])}${l.foco ? ` · ${esc(l.foco)}` : ""} · ${l.rede ? "rede" : "independente"}</p><h2 id="perfil-nome">${esc(l.nome)}</h2>
    <p>${esc(sitDe(l))}${l.ini ? ` · desde ${l.ini}` : ""}${l.fim ? ` · encerrada em ${l.fim}` : ""}</p></header>
    <div class="perfil-lugar"><p>${[l.end, l.bairro].filter(Boolean).map(esc).join(" · ")}${l.end || l.bairro ? " · " : ""}${linkMunicipio(l.mun, `${m.nome} (${m.uf})`)}
      ${l.lat != null ? link(`https://www.openstreetmap.org/?mlat=${l.lat}&mlon=${l.lon}#map=18/${l.lat}/${l.lon}`, "ver no OpenStreetMap") : ""}</p>
    <p>${[l.site && link(l.site, "site"), ...(l.redes ?? "").split(" ; ").filter(Boolean).map((u) => link(u, "rede social"))].filter(Boolean).join(" · ")}</p>
    ${cen ? `<p><a href="mapeamento.html#/livraria/${esc(l.id)}">Ver no Cenário de ${esc(m.nome)}</a></p>` : ""}
    <p class="muted pequeno">Fonte: ${link(l.fonte, "página consultada")} · conferido em ${data(l.ver)}${conferir ? ' <span class="selo-conferir" title="Verificado há mais de 12 meses">a conferir</span>' : ""}</p>
    <p class="muted pequeno">Mudou de endereço ou fechou? <a href="sobre.html?pedido=corrigir&amp;tipo=livraria&amp;registro=${encodeURIComponent(l.nome)}#sugerir">Avise pelo formulário</a>.</p></div>`;
}
const ROTA = /^#\/livraria\/([\w-]+)$/;
function rota() {
  const m = location.hash.match(ROTA), dlg = $("#perfil");
  if (!m || !J) { if (dlg.open) dlg.close(); return; }
  if (!LIV.has(m[1])) return;
  $("#perfil-corpo").innerHTML = perfilLivraria(LIV.get(m[1]));
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
}
$("#perfil").addEventListener("close", () => { if (ROTA.test(location.hash)) history.replaceState(null, "", `${location.pathname}${location.search}`); });
addEventListener("hashchange", rota);
fecharPerfilAoClicarFora($("#perfil"));

// ---------- filtros (CA-40.8) ----------
function opcoes(sel, itens, atual) { sel.innerHTML = itens.map(([v, r]) => `<option value="${esc(v)}">${esc(r)}</option>`).join(""); sel.value = atual; }
const cidadesDe = (uf) => Object.entries(J.municipios).filter(([, m]) => !uf || m.uf === uf).sort((a, b) => a[1].nome.localeCompare(b[1].nome, "pt-BR")).map(([c]) => [c, cidade(c)]);
function mudar(novo) {
  // Trocar a UF solta a cidade de outro estado; escolher a cidade leva a UF junto.
  if (novo.uf != null && filtro.cidade && J.municipios[filtro.cidade].uf !== novo.uf) novo = { ...novo, cidade: "" };
  if (novo.cidade) novo = { ...novo, uf: J.municipios[novo.cidade].uf };
  filtro = { ...filtro, ...novo };
  for (const k of ["uf", "tipo", "rede", "sit"]) $(`#lv-${k}`).value = filtro[k];
  opcoes($("#lv-cidade"), [["", "Todas"], ...cidadesDe(filtro.uf)], filtro.cidade);
  if (novo.q != null && $("#lv-q").value !== novo.q) $("#lv-q").value = novo.q;
  const q = M.livrariasParaTexto(filtro);
  history.replaceState(null, "", `${location.pathname}${q ? `?${q}` : ""}${location.hash}`);
  render();
}
function montarFiltros() {
  const usados = (o, f) => Object.entries(o).filter(([k]) => J.livrarias.some((l) => f(l) === k));
  opcoes($("#lv-uf"), [["", "Todas"], ...Object.keys(J.ufs).map((u) => [u, nomeUF(u)]).sort((a, b) => a[1].localeCompare(b[1], "pt-BR"))], filtro.uf);
  opcoes($("#lv-cidade"), [["", "Todas"], ...cidadesDe(filtro.uf)], filtro.cidade);
  opcoes($("#lv-tipo"), [["", "Todos"], ...usados(M.TIPOS_LIVRARIA, (l) => l.tipo)], filtro.tipo);
  opcoes($("#lv-rede"), [["", "Todas"], ...Object.entries(M.REDES_LIVRARIA)], filtro.rede);
  opcoes($("#lv-sit"), [["", "Todas"], ...usados(M.SITUACOES_LIVRARIA, (l) => l.sit ?? "ativa")], filtro.sit);
  opcoes($("#lv-medida"), Object.entries(MEDIDAS), medida);
  for (const k of ["uf", "cidade", "tipo", "rede", "sit"]) $(`#lv-${k}`).addEventListener("change", (e) => mudar({ [k]: e.target.value }));
  $("#lv-medida").addEventListener("change", (e) => { medida = e.target.value; renderMapa(M.filtrarLivrarias(J, filtro)); });
  $("#lv-voltar").addEventListener("click", () => mudar({ uf: "" }));
  ["uf", "cidade", "tipo", "rede", "sit", "medida"].forEach((k) => melhorarSelect($(`#lv-${k}`)));
  let espera;
  $("#lv-q").value = filtro.q;
  $("#lv-q").addEventListener("input", (e) => { clearTimeout(espera); espera = setTimeout(() => mudar({ q: e.target.value.trim() }), 200); });
  $("#lv-limpar").addEventListener("click", () => { mudar({ ...VAZIO }); $("#lv-q").focus(); });
}

// ---------- início ----------
montarFundo(document.querySelector(".modulo-fundo .portal-fundo"));
montarTema(() => J && render());
montarBusca(null, "/premios.html");
montarDiadorim();
montarExportacao();
if (J) {
  const fora = J.livrarias.filter((l) => !J.cenario.includes(l.mun)), indep = fora.filter((l) => !l.rede).length;
  $("#lv-aviso").textContent = `O cadastro está no começo: por enquanto, as livrarias de Florianópolis e ${fmt(fora.length - indep)} lojas de rede em outras cidades. ${indep ? `Só ${fmt(indep)} independentes de fora de Florianópolis já entraram.` : "As independentes das outras cidades ainda não entraram."}`;
  $("#gerado-em").textContent = `Dados gerados em ${new Date(J.gerado_em).toLocaleString("pt-BR")}.`;
  renderOficiais();
  montarFiltros();
  rota();
  await render();
} else $("#lv-kpis").innerHTML = `<p class="vazio">Ainda não há livrarias no cadastro.</p>`;
luzNosBlocos();
enxugar();
