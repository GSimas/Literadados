// Módulo Mapeamento (spec RF-34, design D40): cadastro curado da cena literária de um município (hoje Florianópolis).
// Dados em mapeamento/<código>.json; contorno do município em malha/<UF>.json; sem mapa de fundo de terceiros (RNF-09).
import * as M from "./metricas.js";
import { $, $$, fmt, fmtPct, esc, css, largura, tabela, dica, astGenero, ROT_RACA, melhorarSelect, botaoExportarGrafico, luzNosBlocos, CONTATO, fecharPerfilAoClicarFora, info, enxugar, cartaoKpi, linkMunicipio } from "./ui.js";
import { montarFundo, montarTema } from "./tema.js";
import { montarBusca } from "./busca.js";
import { ligarUfsc } from "./municipio.js";
import { montarDiadorim } from "./diadorim.js";
import { montarExportacao } from "./exportar.js";

if (location.hash === "#sugerir") location.replace("sobre.html#sugerir"); // o formulário mudou de página (CA-34.11)
const MUN = new URLSearchParams(location.search).get("m") || "4205407";
const MP = await fetch(`mapeamento/${MUN}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
const R = MP ? M.resumoMapeamento(MP) : null;
const TIPO_LIV = { geral: "Livraria", sebo: "Sebo", especializada: "Livraria especializada", cafe_livraria: "Café-livraria", online: "Livraria on-line" };
const TIPO_ED = { comercial: "Comercial", universitaria: "Universitária", independente: "Independente", artesanal: "Artesanal" };
const SIT = { ativa: "Ativa", encerrada: "Encerrada", incerta: "Situação incerta" };
const LOCAL = { livraria: "Numa livraria", biblioteca: "Numa biblioteca", cafe: "Num café", espaco_publico: "Em espaço público", casa: "Em casa (sem endereço publicado)", online: "On-line", nao_informado: "Local não informado na fonte" };
const data = (d) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString("pt-BR") : "–");
const selo = (x) => (M.aConferir(x, MP.gerado_em) ? ' <span class="selo-conferir" title="Verificado há mais de 12 meses">a conferir</span>' : "");
const fonte = (u, rot = "fonte") => (u ? `<a href="${esc(u)}" rel="noopener" target="_blank">${rot}</a>` : "");
const porId = (lista) => new Map((lista ?? []).map((x) => [x.id, x]));
const LIV = porId(MP?.livrarias), CLU = porId(MP?.clubes), PES = porId(MP?.pessoas), OBR = porId(MP?.obras), EDI = porId(MP?.editoras);

// ---------- números (CA-34.10): sempre com o critério e o caráter de cadastro ----------
function renderNumeros() {
  if (!MP) { $("#mapa-kpis").innerHTML = `<p class="vazio">O mapeamento desta cidade ainda não tem registros.</p>`; return; }
  $("#mapa-cidade").innerHTML = linkMunicipio(MUN, MP.nome);
  $("#mapa-verificado").textContent = `Mapeados até agora · conferido até ${data(R.verificadoAte)}${R.aConferir ? ` · ${fmt(R.aConferir)} registro(s) a conferir (mais de 12 meses)` : ""}.`;
  const PLURAL = { geral: "livrarias", sebo: "sebos", especializada: "livrarias especializadas", cafe_livraria: "cafés-livraria", online: "livrarias on-line" };
  const tipos = Object.entries(R.livrariasPorTipo).map(([t, n]) => `${fmt(n)} ${n > 1 ? PLURAL[t] : TIPO_LIV[t].toLowerCase()}`).join(" · ");
  $("#mapa-kpis").innerHTML = cartaoKpi("Livrarias ativas mapeadas", fmt(R.livrariasAtivas), tipos || "–")
    + cartaoKpi("Clubes do livro", fmt(R.clubesAtivos), `ativos; ${fmt(R.clubes)} no cadastro`)
    + cartaoKpi("Editoras", fmt(R.editorasAtivas), `ativas; ${fmt(R.editoras)} no cadastro`)
    + cartaoKpi("Autoras e autores mapeados", fmt(R.pessoas), `${fmt(R.nasceram)} nascidos na cidade · ${fmt(R.atuam)} vivem ou trabalham nela · ${fmt(R.ambos)} nos dois`)
    + cartaoKpi("Mulheres", R.pessoas ? fmtPct(R.pctMulheres) + astGenero(R.generoAtribuido) : "–", `${fmt(R.mulheres)} de ${fmt(R.pessoas)}`)
    + cartaoKpi("Pessoas negras", R.pessoas ? `≥ ${fmtPct(R.pctNegrasPiso)}` : "–", `pelo menos ${fmt(R.negras)} de ${fmt(R.pessoas)}; piso por autodeclaração`);
  $("#mapa-nota").innerHTML = `Como contamos ${info(`Pessoa entra com vínculo (nasceu na cidade ou vive e trabalha nela, dito numa fonte) e ao menos um livro na base.
    ${R.generoAtribuido ? `* Inclui ${fmt(R.generoAtribuido)} pessoa(s) com gênero atribuído pelo primeiro nome, que pode estar errado; para corrigir, use o ${CONTATO}. ` : ""}
    Raça só por autodeclaração pública: "sem declaração" não quer dizer branca.`, "Como contamos")}`;
  enxugar();
}

// ---------- mapa da cidade: OpenStreetMap (distritos, lagoas, vizinhos) + pontos (RNF-09) ----------
let malhaCidade;
async function carregarMalha() {
  if (malhaCidade !== undefined) return malhaCidade;
  // Malha detalhada (coleta.py malha_cidade); sem ela, o contorno mínimo do IBGE.
  malhaCidade = await fetch(`malha/${MUN}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (!malhaCidade) {
    const uf = { 42: "SC" }[MUN.slice(0, 2)] ?? null;
    const malha = uf ? await fetch(`malha/${uf}.json`).then((r) => r.json()) : null;
    const f = malha?.features.find((x) => x.properties.codigo === MUN);
    malhaCidade = f ? { municipio: f, distritos: [], agua: [], vizinhos: [], fonte: "IBGE (malha mínima)" } : null;
  }
  return malhaCidade;
}
async function renderMapa() {
  const el = $("#g-mapa-cidade");
  if (!MP) return;
  const ml = await carregarMalha();
  const tipo = $("#mapa-tipo").value, sit = $("#mapa-situacao").value;
  const pontos = [
    ...MP.livrarias.filter((l) => l.lat != null).map((l) => ({ ...l, cat: l.tipo === "sebo" ? "sebo" : "livraria", href: `#/livraria/${l.id}` })),
    ...MP.clubes.filter((c) => c.lat != null && c.local_tipo !== "casa").map((c) => ({ ...c, cat: "clube", href: `#/clube/${c.id}` })),
  ].filter((p) => (!tipo || p.cat === tipo) && (!sit || p.situacao === sit));
  const w = Math.min(largura(el), 620);
  const alvo = ml?.municipio ?? { type: "FeatureCollection", features: pontos.map((p) => ({ type: "Feature", geometry: { type: "Point", coordinates: [p.lon, p.lat] } })) };
  // Projeção plana (como em mapa.js e leitura.js): a malha do IBGE não segue o sentido de anel que o d3 esférico espera.
  // A altura sai da forma da cidade (a ilha é alta e estreita), com teto para não passar da tela.
  const proj = d3.geoIdentity().reflectY(true).fitWidth(w - 20, alvo);
  const [[, y0], [, y1]] = d3.geoPath(proj).bounds(alvo);
  const h = Math.round(Math.min(Math.max(y1 - y0 + 20, w * 0.7), w * 1.3));
  proj.fitExtent([[10, 10], [w - 10, h - 10]], alvo);
  const caminho = d3.geoPath(proj);
  const COR = { livraria: css("--s1"), sebo: css("--s3"), clube: css("--s5") };
  const svg = d3.create("svg").attr("viewBox", [0, 0, w, h]).attr("width", w).attr("class", "mapa-cidade").attr("role", "group").attr("aria-label", `Mapa de ${MP.nome} com ${pontos.length} pontos`);
  svg.append("rect").attr("class", "mapa-mar").attr("width", w).attr("height", h);
  const g = svg.append("g");
  if (ml) {
    // O limite administrativo avança sobre o mar: só a terra firme (linha de costa) é preenchida.
    const chao = g.append("g");
    if (ml.terra) {
      svg.append("defs").append("clipPath").attr("id", "terra-firme").append("path").attr("d", caminho(ml.terra));
      chao.attr("clip-path", "url(#terra-firme)");
    }
    chao.append("g").selectAll("path").data(ml.vizinhos).join("path").attr("class", "mapa-vizinho").attr("d", caminho);
    chao.append("path").datum(ml.municipio).attr("class", "contorno-cidade").attr("d", caminho);
    g.append("g").selectAll("path").data(ml.distritos).join("path").attr("class", "mapa-distrito").attr("d", caminho);
    g.append("g").selectAll("path").data(ml.agua).join("path").attr("class", "mapa-agua").attr("d", caminho);
  }
  const rotulos = g.append("g").attr("class", "mapa-rotulos").attr("aria-hidden", "true");
  const rot = (feats, cls) => rotulos.append("g").selectAll("text").data(feats.map((f) => ({ f, c: caminho.centroid(f), a: caminho.area(f) }))
    .filter((d) => d.c[0] > 0 && d.c[0] < w && d.c[1] > 0 && d.c[1] < h)).join("text").attr("class", cls)
    .attr("x", (d) => d.c[0]).attr("y", (d) => d.c[1]).text((d) => d.f.properties.nome);
  const tDist = rot(ml?.distritos ?? [], "rot-distrito"), tViz = rot(ml?.vizinhos ?? [], "rot-vizinho");
  const marcas = g.append("g").selectAll("a").data(pontos).join("a").attr("href", (p) => p.href).attr("aria-label", (p) => `${p.nome} (${p.cat})`)
    .append("circle").attr("cx", (p) => proj([p.lon, p.lat])[0]).attr("cy", (p) => proj([p.lon, p.lat])[1])
    .attr("fill", (p) => COR[p.cat]).attr("stroke", css("--superficie")).attr("opacity", (p) => (p.situacao === "ativa" ? 1 : 0.45))
    .on("pointermove", (ev, p) => dica.mostrar(ev, `<b>${esc(p.nome)}</b>${esc(p.cat === "clube" ? "Clube do livro" : TIPO_LIV[p.tipo])} · ${esc(p.bairro ?? "")}<br>${esc(SIT[p.situacao])}`))
    .on("pointerleave", dica.esconder);
  // Zoom: arrastar, pinça, botões e Ctrl/⌘ + roda (a roda sozinha continua rolando a página). Rótulo de distrito só
  // aparece quando o distrito tem área para ele; pontos e textos mantêm o tamanho na tela.
  const escala = (k) => {
    marcas.attr("r", 6 / k).attr("stroke-width", 1.5 / k);
    // Estilo em linha, não atributo: o CSS dos gráficos (font-size, stroke-width) venceria o atributo.
    tDist.style("font-size", `${10.5 / k}px`).style("stroke-width", `${3 / k}px`).attr("display", (d) => (d.a * k * k > 2600 ? null : "none"));
    tViz.style("font-size", `${11 / k}px`).style("stroke-width", `${3 / k}px`);
    // Rótulos que se sobrepõem: fica o do distrito maior.
    const fica = [];
    tDist.filter(function () { return this.getAttribute("display") !== "none"; }).nodes()
      .sort((a, b) => d3.select(b).datum().a - d3.select(a).datum().a).forEach((n) => {
        const r = n.getBBox(), bate = fica.some((o) => r.x < o.x + o.width && o.x < r.x + r.width && r.y < o.y + o.height && o.y < r.y + r.height);
        if (bate) n.setAttribute("display", "none"); else fica.push(r);
      });
    g.selectAll(".mapa-distrito, .contorno-cidade, .mapa-vizinho, .mapa-agua").style("stroke-width", `${1 / k}px`);
  };
  const zoom = d3.zoom().scaleExtent([1, 12]).translateExtent([[0, 0], [w, h]])
    .filter((ev) => (ev.type === "wheel" ? ev.ctrlKey || ev.metaKey : !ev.button))
    .on("zoom", (ev) => { g.attr("transform", ev.transform); escala(ev.transform.k); });
  svg.call(zoom).on("dblclick.zoom", null);
  const botoes = document.createElement("div");
  botoes.className = "mapa-zoom";
  botoes.innerHTML = `<button type="button" data-z="1.6" aria-label="Aproximar">+</button><button type="button" data-z="0.625" aria-label="Afastar">−</button><button type="button" data-z="0" aria-label="Ver a cidade inteira">⤢</button>`;
  botoes.addEventListener("click", (ev) => {
    const z = ev.target.closest("button")?.dataset.z;
    if (z == null) return;
    const s = svg.transition().duration(300);
    +z ? zoom.scaleBy(s, +z) : zoom.transform(s, d3.zoomIdentity);
  });
  const caixa = document.createElement("div");
  caixa.className = "mapa-caixa";
  caixa.append(svg.node(), botoes);
  $("#g-mapa-cidade").closest("figure").querySelector("figcaption").textContent =
    `Contorno, distritos e lagoas: ${ml?.fonte ?? "—"}. Pontos: OpenStreetMap ou endereço público. Arraste para mover; use os botões ou Ctrl + roda para aproximar.`;
  const legenda = document.createElement("div");
  legenda.className = "mapa-legenda";
  legenda.innerHTML = Object.entries({ livraria: "Livraria", sebo: "Sebo", clube: "Clube do livro" }).map(([k, r]) =>
    `<span><i style="display:inline-block;width:11px;height:11px;border-radius:50%;background:${COR[k]};vertical-align:-1px"></i> ${r}</span>`).join("")
    + `<span class="muted">esmaecido = encerrada ou incerta</span>`;
  el.replaceChildren(caixa, legenda, botaoExportarGrafico());
  escala(1); // depois de entrar na página: getBBox dos rótulos só mede elemento visível
  // Lista equivalente (RNF-05): o mapa nunca é o único acesso.
  const lista = [...MP.livrarias.map((l) => ({ ...l, cat: l.tipo === "sebo" ? "sebo" : "livraria", href: `#/livraria/${l.id}` })),
    ...MP.clubes.map((c) => ({ ...c, cat: "clube", href: `#/clube/${c.id}` }))]
    .filter((p) => (!tipo || p.cat === tipo) && (!sit || p.situacao === sit)).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  $("#mapa-lista").innerHTML = lista.length ? `<ul class="lista-mapa">${lista.map((p) => `<li><a href="${p.href}">${esc(p.nome)}</a>
    <span class="muted pequeno">${esc(p.cat === "clube" ? `Clube · ${LOCAL[p.local_tipo]}` : TIPO_LIV[p.tipo])}${p.bairro ? ` · ${esc(p.bairro)}` : ""}${p.situacao !== "ativa" ? ` · ${esc(SIT[p.situacao])}` : ""}</span></li>`).join("")}</ul>`
    : `<p class="muted">Nada com esses filtros.</p>`;
}

// ---------- cadastro: listas com busca e filtros ----------
let aba = "pessoas";
function renderCadastro() {
  if (!MP) return;
  const termo = M.normalizar($("#mapa-busca").value), vinc = $("#mapa-vinculo").value;
  $("#mapa-vinculo-rot").hidden = aba !== "pessoas";
  const casa = (...xs) => !termo || M.normalizar(xs.filter(Boolean).join(" ")).includes(termo);
  const el = $("#t-mapa-cadastro");
  if (aba === "pessoas") {
    const ls = MP.pessoas.filter((p) => casa(p.nome) && (!vinc || (vinc === "ambos" ? p.nasceu && p.atua : p[vinc])));
    tabela(el, ls, [{ rot: "Pessoa", f: (p) => p.nome }, { rot: "Vínculo", f: (p) => [p.nasceu && "nasceu na cidade", p.atua && "vive ou trabalha na cidade"].filter(Boolean).join(" · ") },
      { rot: "Gênero", f: (p) => ({ mulher: "Mulher", homem: "Homem", nao_binario: "Não binária" }[p.genero] ?? "Não identificado") + (p.genero_evidencia === "atribuicao" ? " *" : "") },
      { rot: "Raça (autodeclarada)", f: (p) => ROT_RACA[p.raca] ?? "Sem declaração" }, { rot: "Nos prêmios", f: (p) => (p.nos_premios ? "sim" : "") }]);
    ligar(el, ls.map((p) => `#/pessoa/${p.id}`));
  } else if (aba === "obras") {
    const ls = MP.obras.filter((o) => casa(o.titulo, o.editora, ...(o.autoria ?? []).map((a) => a[1])));
    tabela(el, ls, [{ rot: "Título", f: (o) => o.titulo }, { rot: "Autoria", f: (o) => (o.autoria ?? []).filter((a) => a[2] !== "ilustrador").map((a) => a[1]).join(", ") },
      { rot: "Editora", f: (o) => o.editora ?? "" }, { rot: "Ano", f: (o) => o.ano_publicacao ?? "" },
      { rot: "Vínculo", f: (o) => o.vinculos.map((v) => ({ autoria: "autoria", editora: "editora da cidade", ambientacao: "ambientada na cidade" }[v])).join(" · ") }]);
    ligar(el, ls.map((o) => `#/obra/${o.id}`));
  } else if (aba === "editoras") {
    const ls = MP.editoras.filter((e) => casa(e.nome));
    tabela(el, ls, [{ rot: "Editora", f: (e) => e.nome }, { rot: "Tipo", f: (e) => TIPO_ED[e.tipo] }, { rot: "Situação", f: (e) => SIT[e.situacao] }, { rot: "Conferido em", f: (e) => data(e.verificado_em) }]);
    ligar(el, ls.map((e) => `#/editora/${e.id}`));
  } else if (aba === "clubes") {
    const ls = MP.clubes.filter((c) => casa(c.nome, c.foco, c.bairro));
    tabela(el, ls, [{ rot: "Clube", f: (c) => c.nome }, { rot: "Formato", f: (c) => (c.formato === "nao_informado" ? "não informado" : c.formato) }, { rot: "Onde", f: (c) => LOCAL[c.local_tipo] + (c.bairro ? ` · ${c.bairro}` : "") },
      { rot: "Foco", f: (c) => c.foco ?? "" }, { rot: "Situação", f: (c) => SIT[c.situacao] }]);
    ligar(el, ls.map((c) => `#/clube/${c.id}`));
  } else {
    const ls = MP.livrarias.filter((l) => casa(l.nome, l.bairro, l.foco));
    tabela(el, ls, [{ rot: "Livraria", f: (l) => l.nome }, { rot: "Tipo", f: (l) => TIPO_LIV[l.tipo] + (l.foco ? ` (${l.foco})` : "") }, { rot: "Bairro", f: (l) => l.bairro ?? "" },
      { rot: "Rede", f: (l) => (l.rede ? "rede" : "independente") }, { rot: "Situação", f: (l) => SIT[l.situacao] }]);
    ligar(el, ls.map((l) => `#/livraria/${l.id}`));
  }
}
// A 1ª célula de cada linha vira link para o perfil (a tabela é montada com texto escapado).
function ligar(el, hrefs) {
  el.querySelectorAll("tbody tr").forEach((tr, i) => { const td = tr.querySelector("td"); if (td && hrefs[i]) td.innerHTML = `<a href="${hrefs[i]}">${td.innerHTML}</a>`; });
}

// ---------- perfis (CA-34.9) ----------
const osm = (x) => (x.lat != null ? ` <a href="https://www.openstreetmap.org/?mlat=${x.lat}&mlon=${x.lon}#map=18/${x.lat}/${x.lon}" rel="noopener" target="_blank">ver no OpenStreetMap</a>` : "");
const rodapeRegistro = (x) => `<p class="muted pequeno">Fonte: ${fonte(x.fonte, "página consultada")} · conferido em ${data(x.verificado_em)}${selo(x)}</p>`;
function perfil(tipo, id) {
  if (tipo === "livraria" && LIV.has(id)) { const l = LIV.get(id);
    return `<header class="perfil-cab simples"><p class="sobretitulo">${esc(TIPO_LIV[l.tipo])}${l.foco ? ` · ${esc(l.foco)}` : ""} · ${l.rede ? "rede" : "independente"}</p><h2 id="perfil-nome">${esc(l.nome)}</h2>
      <p>${esc(SIT[l.situacao])}${l.ano_abertura ? ` · ${l.situacao === "encerrada" ? "aberta em" : "desde"} ${l.ano_abertura}` : ""}${l.ano_encerramento ? ` · encerrada em ${l.ano_encerramento}` : ""}</p></header>
      <div class="perfil-lugar"><p>${l.endereco ? `${esc(l.endereco)} · ` : ""}${esc(l.bairro ?? "")}${osm(l)}</p>
      <p>${[l.site && fonte(l.site, "site"), ...(l.redes ?? "").split(" ; ").filter(Boolean).map((u) => fonte(u, "rede social"))].filter(Boolean).join(" · ")}</p>
      ${MP.clubes.filter((c) => c.livraria_id === l.id).map((c) => `<p>Clube do livro aqui: <a href="#/clube/${c.id}">${esc(c.nome)}</a></p>`).join("")}
      ${rodapeRegistro(l)}</div>`; }
  if (tipo === "clube" && CLU.has(id)) { const c = CLU.get(id);
    return `<header class="perfil-cab simples"><p class="sobretitulo">Clube do livro${c.formato === "nao_informado" ? "" : ` · ${esc(c.formato)}`}</p><h2 id="perfil-nome">${esc(c.nome)}</h2>
      <p>${esc(SIT[c.situacao])}${c.periodicidade ? ` · ${esc(c.periodicidade)}` : ""}${c.aberto != null ? ` · ${c.aberto ? "aberto a novos membros" : "fechado a novos membros"}` : ""}</p></header>
      <div class="perfil-lugar"><p>${esc(LOCAL[c.local_tipo])}${c.livraria_id && LIV.has(c.livraria_id) ? `: <a href="#/livraria/${c.livraria_id}">${esc(LIV.get(c.livraria_id).nome)}</a>` : c.local_nome ? `: ${esc(c.local_nome)}` : ""}${c.bairro ? ` · ${esc(c.bairro)}` : ""}${osm(c)}</p>
      ${c.foco ? `<p><b>Foco:</b> ${esc(c.foco)}</p>` : ""}<p><b>Organização:</b> ${esc(c.organizacao)}</p>
      <p>${fonte(c.link, "canal público do clube")}</p>${rodapeRegistro(c)}</div>`; }
  if (tipo === "pessoa" && PES.has(id)) { const p = PES.get(id);
    const obras = MP.obras.filter((o) => (o.autoria ?? []).some((a) => a[0] === id));
    return `<header class="perfil-cab simples"><p class="sobretitulo">Autora ou autor · ${esc(MP.nome)}</p><h2 id="perfil-nome">${esc(p.nome)}</h2>
      <p>${[p.nasceu && `nasceu em ${esc(MP.nome)} (${fonte(p.nascimento_fonte)})`, p.atua && `vive ou trabalha em ${esc(MP.nome)} (${fonte(p.atuacao_fonte)})`].filter(Boolean).join(" · ")}</p></header>
      <div class="perfil-lugar"><p><b>Gênero:</b> ${esc({ mulher: "Mulher", homem: "Homem", nao_binario: "Não binária" }[p.genero] ?? "Não identificado")}${p.genero_evidencia === "atribuicao" ? " * (atribuído pelo primeiro nome)" : ""}
      · <b>Raça:</b> ${p.raca && p.raca !== "sem_declaracao" ? `${esc(ROT_RACA[p.raca])} — “${esc(p.raca_trecho ?? "")}” ${fonte(p.raca_fonte)}` : "sem declaração pública"}${p.ano_nascimento ? ` · nascida(o) em ${p.ano_nascimento}` : ""}</p>
      <h3>Obras no cadastro</h3><ul>${obras.map((o) => `<li><a href="#/obra/${o.id}">${esc(o.titulo)}</a>${o.ano_publicacao ? ` (${o.ano_publicacao})` : ""}</li>`).join("") || "<li class='muted'>Nenhuma.</li>"}</ul>
      <p class="links-externos"><span data-ufsc="${esc(id)}" hidden></span></p>
      ${p.nos_premios ? `<p><a class="botao" href="premios.html#/pessoa/${esc(id)}">Trajetória nos prêmios →</a></p>` : ""}</div>`; }
  if (tipo === "obra" && OBR.has(id)) { const o = OBR.get(id);
    return `<header class="perfil-cab simples"><p class="sobretitulo">Livro · ${esc(o.vinculos.map((v) => ({ autoria: "autoria da cidade", editora: "editora da cidade", ambientacao: "ambientado na cidade" }[v])).join(" · "))}</p><h2 id="perfil-nome">${esc(o.titulo)}</h2>
      <p>${(o.autoria ?? []).map((a) => `${PES.has(a[0]) ? `<a href="#/pessoa/${a[0]}">${esc(a[1])}</a>` : esc(a[1])}${a[2] !== "autor" ? ` (${a[2]})` : ""}`).join(", ")}${o.editora ? ` · ${esc(o.editora)}` : ""}${o.ano_publicacao ? ` · ${o.ano_publicacao}` : ""}${o.isbn ? ` · ISBN ${esc(o.isbn)}` : ""}</p></header>
      <div class="perfil-lugar">${o.fonte ? rodapeRegistro(o) : ""}${o.nos_premios ? `<p><a class="botao" href="premios.html#/obra/${esc(id)}">Nos prêmios →</a></p>` : ""}</div>`; }
  if (tipo === "editora" && EDI.has(id)) { const e = EDI.get(id);
    const obras = MP.obras.filter((o) => o.editora === e.nome);
    return `<header class="perfil-cab simples"><p class="sobretitulo">Editora · ${esc(TIPO_ED[e.tipo])}</p><h2 id="perfil-nome">${esc(e.nome)}</h2>
      <p>${esc(SIT[e.situacao])}${e.ano_encerramento ? ` · encerrada em ${e.ano_encerramento}` : ""}${e.site ? ` · ${fonte(e.site, "site")}` : ""}</p></header>
      <div class="perfil-lugar"><h3>Obras no cadastro</h3><ul>${obras.map((o) => `<li><a href="#/obra/${o.id}">${esc(o.titulo)}</a></li>`).join("") || "<li class='muted'>Nenhuma ainda.</li>"}</ul>
      ${e.nos_premios ? `<p><a class="botao" href="premios.html#/editora/${esc(id)}">Nos prêmios →</a></p>` : ""}${rodapeRegistro(e)}</div>`; }
  // Pessoa ou editora de fora da cidade que está na base por um livro ligado a ela: nome e livros.
  const deles = tipo === "pessoa" ? MP.obras.filter((o) => (o.autoria ?? []).some((a) => a[0] === id)) : tipo === "editora" ? MP.obras.filter((o) => o.editora_id === id) : [];
  if (deles.length) {
    return `<header class="perfil-cab simples"><p class="sobretitulo">${tipo === "pessoa" ? "Autora ou autor" : "Editora"} de livro ligado a ${linkMunicipio(MUN, MP.nome)}</p>
      <h2 id="perfil-nome">${esc(tipo === "pessoa" ? deles[0].autoria.find((a) => a[0] === id)[1] : deles[0].editora)}</h2></header>
      <div class="perfil-lugar"><h3>Obras no cadastro</h3><ul>${deles.map((o) => `<li><a href="#/obra/${o.id}">${esc(o.titulo)}</a>${o.ano_publicacao ? ` (${o.ano_publicacao})` : ""}</li>`).join("")}</ul></div>`; }
  return null;
}
let fundo = "";
function rota() {
  const m = location.hash.match(/^#\/(livraria|clube|pessoa|obra|editora)\/([\w-]+)$/), dlg = $("#perfil");
  if (!m || !MP) { if (dlg.open) dlg.close(); fundo = location.hash; return; }
  const html = perfil(m[1], m[2]);
  if (!html) { if (m[1] !== "clube") location.replace(`${m[1] === "livraria" ? "livrarias" : "premios"}.html${location.hash}`); return; } // só nos prêmios, ou livraria de outra cidade: abre lá
  $("#perfil-corpo").innerHTML = html;
  if (m[1] === "pessoa") ligarUfsc($("#perfil-corpo"), m[2]);
  if (!dlg.open) dlg.showModal();
}
$("#perfil").addEventListener("close", () => { if (/^#\/(livraria|clube|pessoa|obra|editora)\//.test(location.hash)) history.replaceState(null, "", `${location.pathname}${location.search}${fundo}`); });
addEventListener("hashchange", rota);
fecharPerfilAoClicarFora($("#perfil"));

// ---------- início ----------
montarFundo(document.querySelector(".modulo-fundo .portal-fundo"));
montarTema(() => renderMapa());
$$("#mapa .controles select").forEach(melhorarSelect);
melhorarSelect($("#mapa-vinculo"));
["#mapa-tipo", "#mapa-situacao"].forEach((s) => $(s).addEventListener("change", renderMapa));
$("#mapa-busca").addEventListener("input", renderCadastro);
$("#mapa-vinculo").addEventListener("change", renderCadastro);
$("#mapa-abas").addEventListener("click", (e) => { const b = e.target.closest("button[data-v]"); if (!b) return; aba = b.dataset.v;
  $$("#mapa-abas button").forEach((x) => x.setAttribute("aria-checked", String(x === b))); renderCadastro(); });
montarBusca(null, "/premios.html");
montarDiadorim();
montarExportacao();
renderNumeros();
// Eventos da cidade (CA-35.7), do módulo Eventos.
fetch("eventos.json").then((r) => (r.ok ? r.json() : null)).then((EVJ) => {
  const evs = EVJ?.eventos.filter((e) => e.municipio === MUN) ?? [];
  if (!evs.length) return;
  $("#mapa-eventos-lista").innerHTML = `<ul>${evs.map((e) => { const eds = EVJ.edicoes.filter((x) => x.evento === e.id).sort((a, b) => b.inicio.localeCompare(a.inicio));
    return `<li><a href="eventos.html#/evento/${esc(e.id)}">${esc(e.nome)}</a> <span class="muted pequeno">${eds.length} edição(ões); última: ${esc(eds[0]?.inicio ?? "–")}</span></li>`; }).join("")}</ul>`;
  $("#eventos-cidade").hidden = false;
}).catch(() => {});
await renderMapa();
renderCadastro();
rota();
if (MP) $("#gerado-em").textContent = `Dados gerados em ${new Date(MP.gerado_em).toLocaleString("pt-BR")}.`;
luzNosBlocos();
addEventListener("resize", () => { clearTimeout(window._rs); window._rs = setTimeout(renderMapa, 200); });
