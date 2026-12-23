// Módulo Clubes do livro (spec RF-45, design D61): clubes de leitura do Brasil com prova recente de encontro. Dados em clubes.json.
import * as M from "./metricas.js";
import { $, fmt, esc, css, largura, tabela, dica, vazio, carregarGraficos, melhorarSelect, botaoExportarGrafico, textoSobre, luzNosBlocos, fecharPerfilAoClicarFora, enxugar, cartaoKpi, linkMunicipio } from "./ui.js";
import { montarFundo, montarTema } from "./tema.js";
import { montarBusca } from "./busca.js";
import { montarDiadorim } from "./diadorim.js";
import { montarExportacao } from "./exportar.js";

const buscar = (u) => fetch(u).then((r) => (r.ok ? r.json() : null)).catch(() => null);
const [J, brasil] = await Promise.all(["clubes.json", "br-uf.json"].map(buscar));
const HOJE = M.hojeBrasilia(), NI = "não informado", VAZIO = { q: "", uf: "", mun: "", formato: "", org: "", gratis: false };
const CLU = new Map((J?.clubes ?? []).map((c) => [c.id, c]));
let filtro = J ? M.clubesDeTexto(location.search, J) : VAZIO;
const data = (s) => new Date(`${s}T12:00:00`).toLocaleDateString("pt-BR", { day: "numeric", month: "short", year: "numeric" });
const link = (u, t, classe = "") => `<a href="${esc(u)}"${classe ? ` class="${classe}"` : ""} rel="noopener" target="_blank">${t}</a>`;
const plural = (n, um, varios) => `${fmt(n)} ${n === 1 ? um : varios}`;
const maiuscula = (s) => s && s[0].toUpperCase() + s.slice(1);
const cidade = (m) => (m ? `${J.lugares[m][0]} (${J.lugares[m][1]})` : "Sem cidade informada");
const ativo = (c) => c.situacao === "ativa";
const onde = (c) => [c.local_nome ?? M.LOCAIS_CLUBE[c.local_tipo], c.bairro].filter(Boolean).join(", ");
// Conferido há mais de um ano (CA-45.12): conta a partir de hoje, sem novo build.
const antigo = (c) => (M.aConferir(c, HOJE) ? ' <span class="selo-conferir">conferido há mais de um ano</span>' : "");
const encontro = (c) => (!c.ultimo_encontro ? NI : `${data(c.ultimo_encontro)}${c.ultimo_encontro > c.verificado_em ? " (anunciado)" : ""}`);

// Sem canal próprio do clube, o link é a página onde ele foi anunciado: o rótulo não promete inscrição.
const canal = (c) => link(c.link, c.link === c.fonte ? "Onde foi anunciado" : "Canal para entrar", "chip-link");

// ---------- cartões (CA-45.5) ----------
const cartao = (c) => `<div class="cartao-grafico cartao-duplo"><span class="cg-sobre">${esc(cidade(c.municipio))} · ${M.FORMATOS_CLUBE[c.formato]}</span>
    <a class="cg-titulo" href="#/clube/${esc(c.id)}">${esc(c.nome)}</a>
    <span class="cg-desc">${c.periodicidade ? esc(maiuscula(c.periodicidade)) : "Periodicidade não informada"}<br>Lê: ${esc(c.foco ?? NI)}<br>${c.formato === "online" ? "" : esc(onde(c))}</span>
    <span class="cg-num">${M.custoClube(c)}${c.publico ? ` · ${esc(c.publico)}` : ""}</span>
    <span class="cl-acoes">${canal(c)}<span class="muted pequeno">conferido em ${data(c.verificado_em)}${antigo(c)}</span></span></div>`;
const LOTE = 24;
let visiveis = LOTE;
function renderLista({ aqui, online }) {
  const ativos = aqui.filter(ativo), incertos = aqui.filter((c) => c.situacao === "incerta"), filtrou = !!M.clubesParaTexto(filtro);
  $("#cb-limpar").hidden = !filtrou;
  $("#cb-n").textContent = `${plural(ativos.length, "clube ativo", "clubes ativos")}${filtrou ? " com esses filtros" : ""}, mapeados até agora.`;
  $("#cb-lista").innerHTML = ativos.slice(0, visiveis).map(cartao).join("") + (ativos.length > visiveis ? `<button id="cb-mais" class="botao-fantasma" type="button">Mostrar mais ${fmt(Math.min(LOTE, ativos.length - visiveis))}</button>` : "")
    || `<p class="vazio">Nenhum clube ativo do cadastro com esses filtros. Isso não quer dizer que não exista: tire um filtro, veja os on-line ou <a href="sobre.html?pedido=sugerir&amp;tipo=clube#sugerir">conte para a gente</a>.</p>`;
  $("#cb-online").innerHTML = online.length ? `<h3 class="cb-grupo">On-line, de qualquer lugar</h3><div class="graficos">${online.map(cartao).join("")}</div>` : "";
  $("#cb-incertos").innerHTML = incertos.length ? `<details class="cb-grupo"><summary>${plural(incertos.length, "clube", "clubes")} sem prova recente de encontro</summary><p class="muted">Existem numa fonte pública, mas não achamos encontro com data nos 12 meses antes da conferência. Pergunte no canal do clube.</p>
    <ul>${incertos.map((c) => `<li><a href="#/clube/${esc(c.id)}">${esc(c.nome)}</a> <span class="muted">${esc(cidade(c.municipio))}</span></li>`).join("")}</ul></details>` : "";
}
function renderNumeros(cs) {
  const r = M.resumoClubes(cs);
  $("#cb-kpis").innerHTML = cartaoKpi("Clubes ativos", fmt(r.clubes), "com encontro comprovado nos 12 meses antes da conferência") + cartaoKpi("Cidades com clube", fmt(r.cidades), "mapeadas até agora")
    + cartaoKpi("Presenciais e on-line", `${fmt(r.presenciais)} e ${fmt(r.online)}`, `mais ${plural(r.hibridos, "híbrido", "híbridos")} e ${fmt(r.clubes - r.presenciais - r.online - r.hibridos)} sem formato informado; n = ${fmt(r.clubes)}`)
    + cartaoKpi("Gratuitos", fmt(r.gratuitos), `de ${plural(r.comCusto, "clube", "clubes")} com essa informação`) + cartaoKpi("Leia Mulheres", fmt(r.rede), `clubes da rede; ${plural(r.independentes, "clube independente", "clubes independentes")}`);
}

// ---------- mapa: Brasil por UF, ou uma UF por município (CA-45.7) ----------
const malhas = new Map([["", brasil]]);
let desenho = 0;
async function renderMapa(cs) {
  const el = $("#g-cb-mapa"), vez = ++desenho, uf = filtro.uf;
  if (!malhas.has(uf)) malhas.set(uf, await buscar(`malha/${uf}.json`));
  await carregarGraficos();
  if (vez !== desenho) return; // outro filtro chegou antes
  const malha = malhas.get(uf);
  if (!malha) { malhas.delete(uf); return vazio(el, "Mapa indisponível."); }
  const chave = (f) => (uf ? f.properties.codigo : f.properties.uf), nome = (k) => (uf ? J.lugares[k]?.[0] ?? "Município sem clube no cadastro" : J.ufs[k]);
  const por = d3.rollup(cs.filter((c) => c.municipio), (v) => v.length, (c) => (uf ? c.municipio : J.lugares[c.municipio][1])), n = (f) => por.get(chave(f)) ?? 0;
  const w = Math.min(largura(el), 620), h = Math.round(w * 0.98), caminho = d3.geoPath(d3.geoIdentity().reflectY(true).fitExtent([[8, 8], [w - 8, h - 8]], malha));
  const max = Math.max(1, d3.max([...por.values()]) ?? 0), cor = d3.scaleSequential(d3.interpolateLab(css("--seq-0"), css("--seq-1"))).domain([0, max]);
  const rot = (f) => `${nome(chave(f))}: ${plural(n(f), "clube", "clubes")}`, vai = (f) => (uf ? n(f) && mudar({ mun: chave(f) }) : mudar({ uf: chave(f) }));
  const svg = d3.create("svg").attr("viewBox", [0, 0, w, h]).attr("width", w).attr("role", "group").attr("aria-label", `Clubes do livro ativos por ${uf ? `município em ${J.ufs[uf]}` : "estado"}; os clubes estão na tabela ao lado`);
  const areas = svg.append("g").selectAll("path").data(malha.features).join("path").attr("class", (f) => `uf${uf && chave(f) === filtro.mun ? " sel" : ""}`).attr("d", caminho).attr("fill", (f) => (n(f) ? cor(n(f)) : css("--grade")))
    .on("pointermove", (ev, f) => dica.mostrar(ev, `<b>${esc(nome(chave(f)))}</b>${plural(n(f), "clube", "clubes")}`)).on("pointerleave", dica.esconder).on("click", (ev, f) => { dica.esconder(); vai(f); });
  areas.filter((f) => !uf || n(f)).attr("tabindex", 0).attr("role", "button").attr("aria-label", rot).on("keydown", (ev, f) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); vai(f); } });
  if (!uf) svg.append("g").attr("aria-hidden", "true").selectAll("text").data(malha.features.filter((f) => caminho.area(f) > 900 && n(f))).join("text").attr("pointer-events", "none")
    .attr("transform", (f) => `translate(${caminho.centroid(f)})`).attr("text-anchor", "middle").attr("dy", "0.35em").attr("fill", (f) => textoSobre(n(f) / max)).text((f) => `${chave(f)} ${n(f)}`);
  el.replaceChildren(svg.node(), botaoExportarGrafico());
  $("#cb-onde").textContent = uf ? J.ufs[uf] : "Brasil";
  $("#cb-voltar").hidden = !uf;
}

// ---------- filtros (CA-45.6) ----------
function render() {
  const r = M.filtrarClubes(J, filtro), ativos = r.aqui.filter(ativo);
  renderLista(r);
  renderNumeros(ativos);
  tabela($("#t-clubes"), ativos, [{ rot: "Clube", h: (c) => `<a href="#/clube/${esc(c.id)}">${esc(c.nome)}</a>` }, { rot: "Cidade", h: (c) => linkMunicipio(c.municipio, cidade(c.municipio)) }, { rot: "Formato", f: (c) => M.FORMATOS_CLUBE[c.formato] },
    { rot: "Organização", f: (c) => M.ORGS_CLUBE[c.organizacao_tipo] }, { rot: "Custo", f: M.custoClube }, { rot: "Último encontro comprovado", f: encontro }]);
  return renderMapa(ativos);
}
const opcoes = (sel, itens, atual) => { $(sel).innerHTML = itens.map(([v, r]) => `<option value="${esc(v)}">${esc(r)}</option>`).join(""); $(sel).value = atual; };
const municipios = () => [["", "Todos"], ...Object.entries(J.lugares).filter(([, l]) => !filtro.uf || l[1] === filtro.uf).sort((a, b) => a[1][0].localeCompare(b[1][0], "pt-BR")).map(([c]) => [c, cidade(c)])];
function mudar(novo) {
  // Trocar a UF solta o município de outro estado; escolher o município leva a UF junto.
  if (novo.uf != null && filtro.mun && J.lugares[filtro.mun][1] !== novo.uf) novo = { ...novo, mun: "" };
  if (novo.mun) novo = { ...novo, uf: J.lugares[novo.mun][1] };
  filtro = { ...filtro, ...novo };
  visiveis = LOTE;
  opcoes("#cb-mun", municipios(), filtro.mun);
  for (const k of ["uf", "formato", "org"]) $(`#cb-${k}`).value = filtro[k];
  $("#cb-gratis").checked = filtro.gratis;
  if ($("#cb-q").value.trim() !== filtro.q) $("#cb-q").value = filtro.q;
  const q = M.clubesParaTexto(filtro);
  history.replaceState(null, "", `${location.pathname}${q ? `?${q}` : ""}${location.hash}`);
  render();
}
function montarFiltros() {
  const usados = (o, k) => Object.entries(o).filter(([v]) => J.clubes.some((c) => c[k] === v));
  opcoes("#cb-uf", [["", "Todos"], ...Object.entries(J.ufs)], filtro.uf);
  opcoes("#cb-mun", municipios(), filtro.mun);
  opcoes("#cb-formato", [["", "Todos"], ...usados(M.FORMATOS_CLUBE, "formato")], filtro.formato);
  opcoes("#cb-org", [["", "Todas"], ...usados(M.ORGS_CLUBE, "organizacao_tipo")], filtro.org);
  $("#cb-q").value = filtro.q; $("#cb-gratis").checked = filtro.gratis;
  for (const k of ["uf", "mun", "formato", "org"]) { $(`#cb-${k}`).addEventListener("change", (e) => mudar({ [k]: e.target.value })); melhorarSelect($(`#cb-${k}`)); }
  let espera;
  $("#cb-q").addEventListener("input", (e) => { clearTimeout(espera); espera = setTimeout(() => mudar({ q: e.target.value.trim() }), 200); });
  $("#cb-gratis").addEventListener("change", (e) => mudar({ gratis: e.target.checked }));
  $("#cb-voltar").addEventListener("click", () => mudar({ uf: "" }));
  $("#cb-limpar").addEventListener("click", () => { mudar(VAZIO); $("#cb-q").focus(); });
  $("#cb-lista").addEventListener("click", (e) => { if (e.target.id !== "cb-mais") return; const de = visiveis; visiveis += LOTE; renderLista(M.filtrarClubes(J, filtro)); $("#cb-lista").children[de]?.querySelector("a")?.focus(); });
}

// ---------- perfil (CA-45.8) ----------
function perfil(c) {
  const linha = (r, v) => `<tr><th scope="row">${r}</th><td>${v}</td></tr>`;
  const local = c.livraria_id ? `<a href="livrarias.html#/livraria/${esc(c.livraria_id)}">${esc(c.local_nome)}</a>${c.bairro ? `, ${esc(c.bairro)}` : ""}` : esc(onde(c));
  return `<header class="perfil-cab simples"><p class="sobretitulo">${M.FORMATOS_CLUBE[c.formato]} · ${c.municipio ? linkMunicipio(c.municipio, cidade(c.municipio)) : cidade()}</p><h2 id="perfil-nome">${esc(c.nome)}</h2>
    <p>${{ ativa: "Ativo", incerta: "Sem prova recente de encontro", encerrada: `Encerrado${c.encerrado_em ? ` em ${data(c.encerrado_em)}` : ""}` }[c.situacao]} · Organização: ${esc(c.organizacao)}</p></header>
    <div class="perfil-lugar cl-edicao"><div class="rolagem"><table class="tabela"><tbody>${linha("Quando se reúne", esc(c.periodicidade ?? NI))}${linha("O que lê", esc(c.foco ?? NI))}${linha("Para quem", esc(c.publico ?? NI))}
    ${linha("Aceita gente nova", c.aberto == null ? NI : c.aberto ? "sim" : "não")}${linha("Custo", c.gratuito == null ? NI : M.custoClube(c).toLowerCase())}${linha("Como entrar", esc(c.como_entrar ?? NI))}${linha("Onde", local)}
    ${linha(c.ultimo_encontro > c.verificado_em ? "Encontro anunciado" : "Último encontro comprovado", c.ultimo_encontro ? data(c.ultimo_encontro) : encontro(c))}</tbody></table></div>
    <p class="links-externos">${canal(c)}${c.link === c.fonte ? "" : link(c.fonte, "Fonte", "chip-link")}${J.cenario.includes(c.municipio) ? `<a class="chip-link" href="mapeamento.html#/clube/${esc(c.id)}">Ver no Cenário de ${esc(J.lugares[c.municipio][0])}</a>` : ""}</p>
    <p class="muted pequeno">Conferido em ${data(c.verificado_em)}${antigo(c)}. Data e lugar mudam: confirme no canal do clube antes de ir.</p>
    <p class="muted pequeno">Algo mudou? <a href="sobre.html?pedido=corrigir&amp;tipo=clube&amp;registro=${encodeURIComponent(c.nome)}#sugerir">Corrija pelo formulário</a>.</p></div>`;
}
let fundo = "";
function rota() {
  const c = CLU.get(location.hash.match(/^#\/clube\/([\w-]+)$/)?.[1]), dlg = $("#perfil");
  if (!c) { if (dlg.open) dlg.close(); fundo = location.hash; return; }
  $("#perfil-corpo").innerHTML = perfil(c);
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
}
$("#perfil").addEventListener("close", () => { if (/^#\/clube\//.test(location.hash)) history.replaceState(null, "", `${location.pathname}${location.search}${fundo}`); });
addEventListener("hashchange", rota);
fecharPerfilAoClicarFora($("#perfil"));

// ---------- início ----------
montarFundo(document.querySelector(".modulo-fundo .portal-fundo"));
montarTema(() => J && render());
montarBusca(null, "/premios.html");
montarDiadorim();
montarExportacao();
if (J) {
  $("#cb-verificado").textContent = `Mapeados até agora · conferido até ${data(J.verificado_ate)}.`;
  $("#gerado-em").textContent = `Dados gerados em ${new Date(J.gerado_em).toLocaleString("pt-BR")}.`;
  montarFiltros();
  await render();
} else $("#cb-lista").innerHTML = `<p class="vazio">Ainda não há clubes no cadastro.</p>`;
rota();
luzNosBlocos();
enxugar();
