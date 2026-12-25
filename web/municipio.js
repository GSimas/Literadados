// Perfil de município em qualquer página (RF-41, D53): uma janela própria, aberta por qualquer link #/municipio/<código> ou
// #/cidade/<código>, ou elemento com data-municipio, sem trocar de página. busca.js importa este módulo, e toda página carrega a busca.
import * as M from "./metricas.js";
import { esc, fmt, css, tabela, largura, larguraTexto, estilo, desenhar, cartaoKpi, carregarGraficos, fecharPerfilAoClicarFora, linkMunicipio, movimentoReduzido } from "./ui.js";

// ---------- indicadores de leitura: formatação e cartões, usados também pelo módulo Leitura ----------
export const DIMS = { total: "Sem recorte", sexo: "Sexo", cor_raca: "Cor ou raça", faixa_etaria: "Faixa etária", escolaridade: "Escolaridade", rede: "Rede (escolas)", situacao: "Situação do domicílio", canal: "Canal de venda" };
// Moeda em R$ correntes do ano; valores grandes em mil, mi e bi (o número inteiro vai na tabela).
export function fmtMoeda(v) {
  const a = Math.abs(v);
  return a >= 1e9 ? `R$ ${fmt(v / 1e9, 2)} bi` : a >= 1e6 ? `R$ ${fmt(v / 1e6, 1)} mi` : `R$ ${fmt(v, 2)}`;
}
export function fmtValor(l) {
  if (!l || l.suprimido) return "não publicado";
  if (l.unidade === "percentual") return `${fmt(l.valor, 1)}%`;
  if (l.unidade === "media") return fmt(l.valor, 2);
  if (l.unidade === "moeda") return fmtMoeda(l.valor);
  if (l.unidade === "pontuacao") return `${fmt(l.valor, 1)} pontos`;
  return fmt(l.valor);
}
// O n de cada número (RNF-02, CA-33.3): numerador e denominador no censo e no registro; amostra e margem na pesquisa. `nivel` é o do indicador.
export function textoN(l, nivel) {
  if (!l || l.suprimido) return "a fonte não publica este valor";
  if (l.tipo_fonte === "pesquisa_amostral") {
    const m = l.margem != null ? `margem ±${fmt(l.margem, 1)}${l.unidade === "percentual" ? " p.p." : ""}` : null;
    if (l.amostra == null && !m) return "amostra e margem não publicadas pela fonte";
    return `${l.amostra != null ? `amostra ${fmt(l.amostra)}` : "amostra não publicada pela fonte"} · ${m ?? "margem não publicada pela fonte"}`;
  }
  if (l.unidade === "percentual") return `${fmt(l.numerador)} de ${fmt(l.denominador)}`;
  // Por 100 mil só em contagem que desce ao território (CNPJ, bibliotecas): vendas nacionais por habitante não dizem nada.
  if (l.unidade === "contagem") return l.por_100mil != null && nivel === "municipio" ? `${fmt(l.por_100mil, 1)} por 100 mil habitantes (população de 2022)` : "";
  return "";
}
// ---------- indicadores no perfil de lugar (CA-32.6): blocos de número, tabela, gráficos ----------
// Um só desenho para município, estado e região. `htmlIndicadores` monta; `ligarIndicadores` preenche tabelas e gráficos depois de o HTML entrar.
const nomeDoLugar = (J, linhas, cod) => J.territorios.find((t) => t.codigo === cod)?.nome ?? linhas.find((l) => l.territorio === cod)?.territorio_nome ?? cod;
const ICONE_DO_TEMA = { alfabetizacao: "livro", escolas_biblioteca: "predio", livrarias_cnpj: "loja", editoras_cnpj: "predio", municipios_livraria: "loja" };
export function htmlIndicadores(J, linhas, cod) {
  const quadro = M.quadroLeitura(linhas, J, cod);
  if (!quadro.length) return "";
  return `<div class="kpis">${quadro.map(({ ind, ult }) => cartaoKpi(esc(ind.nome), fmtValor(ult), `${ult.ano}${textoN(ult, ind.nivel) ? ` · ${esc(textoN(ult, ind.nivel))}` : ""}`,
    ICONE_DO_TEMA[ind.id] ?? (/biblioteca/.test(ind.id) ? "livro" : "barras"))).join("")}</div>
    <section class="cartao"><h3>Indicadores em tabela</h3><div data-quadro></div>
      <p class="muted pequeno">Valor mais recente de cada indicador, no mesmo ano em todos os lugares. Contagens trazem a taxa por 100 mil habitantes entre parênteses (população de 2022).</p></section>
    ${quadro.map(({ ind, ult, recortes }) => `<section class="cartao" data-ind="${esc(ind.id)}"><h3>${esc(ind.nome)}</h3>
      <p class="pequeno muted">${esc(ind.fonte_nome)}${ult.fonte_url ? ` · <a href="${esc(ult.fonte_url)}" rel="noopener" target="_blank">fonte</a>` : ""}</p>
      <div class="graficos-lugar"><figure><h4></h4><div class="grafico" data-dim="total"></div></figure>
        ${[...new Set(recortes.filter((l) => l.territorio === cod).map((l) => l.dimensao))].map((d) => `<figure><h4>${esc(DIMS[d])}, ${ult.ano}</h4><div class="grafico" data-dim="${esc(d)}"></div></figure>`).join("")}</div>
      <details><summary>Ver em tabela</summary><div data-tabela></div></details></section>`).join("")}`;
}
const eixoLeitura = (ind) => ({ percentual: "%", media: "média", moeda: "R$", pontuacao: "pontos", contagem: "por 100 mil habitantes" }[ind.unidade]);
const comTaxa = (l) => (l ? `${fmtValor(l)}${l.unidade === "contagem" && l.por_100mil != null ? ` (${fmt(l.por_100mil, 1)})` : ""}` : "–");
const textoMedida = (l) => (l.unidade === "contagem" ? `${fmt(l.por_100mil, 1)} por 100 mil` : fmtValor(l));
export async function ligarIndicadores(raiz, J, linhas, cod) {
  const quadro = M.quadroLeitura(linhas, J, cod);
  if (!quadro.length) return;
  const escala = M.escalaDoLugar(cod), nome = Object.fromEntries(escala.map((c) => [c, nomeDoLugar(J, linhas, c)]));
  const achar = (ls, c, ano, cat = "total") => ls.find((l) => l.territorio === c && l.ano === ano && l.categoria === cat);
  tabela(raiz.querySelector("[data-quadro]"), quadro, [{ rot: "Indicador", f: (q) => q.ind.nome }, { rot: "Ano", f: (q) => q.ult.ano, num: true },
    ...escala.map((c) => ({ rot: nome[c], f: (q) => comTaxa(achar(q.totais, c, q.ult.ano)), num: true }))]);
  for (const { ind, ult, totais, recortes } of quadro) {
    const anos = [...new Set(totais.filter((l) => l.territorio === cod).map((l) => l.ano))].sort((a, b) => b - a);
    const linhasT = [...anos.map((ano) => ({ ano, dim: "Total", rot: "", de: (c) => achar(totais, c, ano) })),
      ...recortes.filter((l) => l.territorio === cod).map((l) => ({ ano: l.ano, dim: DIMS[l.dimensao], rot: l.categoria_rotulo, de: (c) => recortes.find((x) => x.territorio === c && x.dimensao === l.dimensao && x.categoria === l.categoria) }))];
    tabela(raiz.querySelector(`[data-ind="${ind.id}"] [data-tabela]`), linhasT, [{ rot: "Ano", k: "ano", num: true }, { rot: "Grupo", f: (r) => (r.rot ? `${r.dim}: ${r.rot}` : "Total") },
      ...escala.map((c) => ({ rot: nome[c], f: (r) => comTaxa(r.de(c)), num: true })), { rot: `n em ${nome[cod]}`, f: (r) => textoN(r.de(cod), ind.nivel) }]);
  }
  try { await carregarGraficos(); } catch (e) { console.error(e); raiz.querySelectorAll(".graficos-lugar").forEach((g) => { g.innerHTML = `<p class="muted">O gráfico não carregou; os números estão na tabela.</p>`; }); return; }
  if (!raiz.isConnected) return; // a janela trocou de lugar enquanto a biblioteca chegava
  const cores = [css("--s1"), css("--s2"), css("--tinta-2")].slice(0, escala.length - 1).concat(css("--tinta-2")); // o lugar, o que o contém e o Brasil em neutro
  const dominio = escala.map((c) => nome[c]);
  for (const { ind, ult, totais, recortes } of quadro) {
    const secao = raiz.querySelector(`[data-ind="${ind.id}"]`), dica = (l) => `${l.territorio_nome}, ${l.ano}\n${comTaxa(l)}\n${textoN(l, ind.nivel)}`;
    const ok = totais.filter((l) => M.medidaLeitura(l) != null).map((l) => ({ ...l, medida: M.medidaLeitura(l), lugar: nome[l.territorio] }));
    const el = secao.querySelector('[data-dim="total"]'), h4 = el.previousElementSibling, serie = ok.filter((l) => l.territorio === cod).length > 1;
    h4.textContent = serie ? "Ano a ano" : `Comparação, ${ult.ano}`;
    if (serie) {
      const visiveis = ok.filter((l) => l.ano >= ok.find((x) => x.territorio === cod).ano);
      desenhar(el, Plot.plot({ width: largura(el), height: 230, marginLeft: 44, style: estilo(), ariaLabel: `${ind.nome}, por ano: ${dominio.join(", ")}`,
        x: { label: null, tickFormat: "d", ticks: 6 }, y: { label: eixoLeitura(ind), grid: true, nice: true }, color: { domain: dominio, range: cores, legend: true },
        marks: [Plot.line(visiveis, { x: "ano", y: "medida", stroke: "lugar", strokeWidth: (l) => (l.territorio === cod ? 3 : 1.6), z: "lugar" }),
          Plot.dot(visiveis, { x: "ano", y: "medida", fill: "lugar", r: (l) => (l.territorio === cod ? 4 : 2.5), tip: true, title: dica })] }));
    } else barras(el, ok.filter((l) => l.ano === ult.ano), "lugar", dominio.filter((n) => ok.some((l) => l.ano === ult.ano && l.lugar === n)), ind, dica, (l) => (l.territorio === cod ? css("--s1") : css("--s-na")));
    secao.querySelectorAll('[data-dim]:not([data-dim="total"])').forEach((g) => {
      const ls = recortes.filter((l) => l.territorio === cod && l.dimensao === g.dataset.dim).map((l) => ({ ...l, medida: M.medidaLeitura(l) }));
      barras(g, ls, "categoria_rotulo", ls.map((l) => l.categoria_rotulo), ind, (l) => `${l.categoria_rotulo}\n${comTaxa(l)}\n${textoN(l, ind.nivel)}`, () => css("--s1"));
    });
  }
}
function barras(el, ls, y, dominio, ind, dica, cor) {
  const ok = ls.filter((l) => l.medida != null);
  desenhar(el, Plot.plot({ width: largura(el), height: 44 + dominio.length * 30, marginLeft: 16 + Math.max(...dominio.map((d) => larguraTexto(d))), marginRight: 74, style: estilo(), ariaLabel: `${ind.nome}: ${dominio.join(", ")}`,
    x: { label: eixoLeitura(ind), grid: true, ticks: 4, ...(ind.unidade === "percentual" ? { domain: [0, 100] } : {}) }, y: { label: null, domain: dominio },
    marks: [Plot.barX(ok, { x: "medida", y, fill: cor, rx: 3, insetTop: 4, insetBottom: 4, tip: true, title: dica }),
      Plot.text(ok, { x: "medida", y, text: (l) => (l.unidade === "contagem" ? fmt(l.medida, 1) : fmtValor(l)), dx: 6, textAnchor: "start", fill: css("--tinta") }),
      Plot.text(ls.filter((l) => l.medida == null), { x: 0, y, text: () => "não publicado", dx: 6, textAnchor: "start", fill: css("--tinta-2") }), Plot.ruleX([0])] }));
}

// ---------- mapas do perfil (CA-32.6): o lugar em destaque; clicar num vizinho abre o perfil dele ----------
const LADO = 220, MEIO = LADO / 2, BORDA = 16, ZOOM_MAX = 16, NORONHA = "2605459"; // ilha a 350 km da costa: só entra no enquadramento quando é ela o lugar
function svgMapa(malha, { rotulo, destaque, nome, link = null, dados = null, fora = () => false }) {
  const quadro = { type: "FeatureCollection", features: malha.features.filter((f) => !fora(f)) };
  const caminho = d3.geoPath(d3.geoIdentity().reflectY(true).fitExtent([[BORDA, BORDA], [LADO - BORDA, LADO - BORDA]], quadro));
  const svg = d3.create("svg").attr("viewBox", [0, 0, LADO, LADO]).attr("class", "mini-mapa").attr("role", "img").attr("aria-label", rotulo);
  const g = svg.append("g"), no = g.append("g").selectAll("a").data(malha.features).join(link ? "a" : "g");
  if (link) no.attr("href", link).attr("tabindex", -1); // atalho de mouse: o mesmo lugar está na busca e nas listas
  no.append("path").attr("d", caminho).attr("class", (f) => (destaque(f) ? "uf destaque" : "uf")).attr("data-municipio", dados).append("title").text(nome);
  svg.selectAll(".destaque").each(function () { (this.closest("a") ?? this.parentNode).parentNode.append(this.closest("a") ?? this.parentNode); }); // contorno por cima dos vizinhos
  const alvo = malha.features.find(destaque), b = alvo && caminho.bounds(alvo);
  const tam = b ? Math.max(b[1][0] - b[0][0], b[1][1] - b[0][1]) : 0, centro = b ? [(b[0][0] + b[1][0]) / 2, (b[0][1] + b[1][1]) / 2] : [MEIO, MEIO];
  const mira = b && tam < 16 ? g.append("circle").attr("class", "mira").attr("cx", centro[0]).attr("cy", centro[1]).attr("r", 13) : null; // pequeno demais para se ver: um anel aponta
  return [svg.node(), zoomDoMapa(svg, g, centro, (k) => mira?.attr("r", 13 / k).attr("display", tam * k < 16 ? null : "none"))];
}
// Zoom por roda, arrasto, pinça e botões. Afastar até o fim volta ao mapa inteiro; no tamanho inicial, um dedo e a roda para trás rolam a janela.
function zoomDoMapa(svg, g, centro, escala) {
  const botoes = document.createElement("div");
  botoes.className = "mapa-zoom em-linha";
  botoes.innerHTML = `<button type="button" data-z="2" aria-label="Aproximar" title="Aproximar">+</button><button type="button" data-z="0.5" aria-label="Afastar" title="Afastar">−</button><button type="button" data-z="0" aria-label="Restaurar visualização" title="Restaurar visualização">⤢</button>`;
  const estado = (k) => botoes.querySelectorAll("button").forEach((x) => x.setAttribute("aria-disabled", x.dataset.z === "2" ? k >= ZOOM_MAX : k <= 1));
  const k0 = () => d3.zoomTransform(svg.node()).k;
  const zoom = d3.zoom().scaleExtent([1, ZOOM_MAX])
    .constrain((t) => { // o centro da vista não sai do mapa, e volta ao meio conforme se afasta
      const folga = MEIO * Math.min(1, t.k - 1), eixo = (v) => MEIO - t.k * Math.max(MEIO - folga, Math.min(MEIO + folga, (MEIO - v) / t.k));
      return d3.zoomIdentity.translate(eixo(t.x), eixo(t.y)).scale(t.k);
    })
    .filter((ev) => ev.type === "wheel" || (!ev.button && (k0() > 1 || ev.touches?.length > 1)))
    .on("zoom", ({ transform: t }) => { g.attr("transform", t); svg.style("--k", t.k).classed("perto", t.k > 1); escala(t.k); estado(t.k); });
  svg.call(zoom).on("dblclick.zoom", null);
  estado(1);
  botoes.addEventListener("click", (ev) => {
    const b = ev.target.closest("button"), z = +b?.dataset.z;
    if (!b || b.getAttribute("aria-disabled") === "true") return;
    const s = movimentoReduzido() ? svg : svg.transition().duration(300);
    if (!z) zoom.transform(s, d3.zoomIdentity);
    else if (z > 1 && k0() === 1) zoom.transform(s, d3.zoomIdentity.translate(MEIO, MEIO).scale(z).translate(-centro[0], -centro[1])); // a primeira aproximação centra o lugar
    else zoom.scaleBy(s, z);
  });
  return botoes;
}
const figura = (partes, legenda) => { const f = document.createElement("figure"), c = document.createElement("figcaption"); c.textContent = legenda; f.append(...partes, c); return f; };
// siglas: as UFs em destaque; nomeUF: sigla -> nome. `links` leva ao perfil do estado (só nas páginas que têm a rota #/uf/).
export async function mapaBrasil(siglas, nomeUF, rotulo, links = true) {
  const [malha] = await Promise.all([ler("/br-uf.json"), carregarGraficos()]);
  return figura(svgMapa(malha, { rotulo: `Mapa do Brasil com ${rotulo} em destaque`, destaque: (f) => siglas.includes(f.properties.uf), nome: (f) => nomeUF(f.properties.uf), link: links ? (f) => `#/uf/${f.properties.uf}` : null }), "No Brasil");
}
async function mapaEstado(uf, nomeEstado, cod, nomes) {
  const [malha] = await Promise.all([ler(`/malha/${uf}.json`), carregarGraficos()]);
  const tem = malha.features.some((f) => f.properties.codigo === cod);
  return figura(svgMapa(malha, { rotulo: tem ? `Mapa de ${nomeEstado} com ${nomes.get(cod)} em destaque` : `Mapa de ${nomeEstado}`, destaque: (f) => f.properties.codigo === cod, nome: (f) => nomes.get(f.properties.codigo) ?? "",
    dados: (f) => f.properties.codigo, fora: (f) => f.properties.codigo === NORONHA && cod !== NORONHA }), tem ? nomeEstado : `${nomeEstado}. A malha do IBGE ainda não traz o contorno deste município, criado depois dela.`);
}

// ---------- dados: só ao abrir, guardados em memória; falha não fica guardada (CA-41.5) ----------
const cache = new Map();
function ler(u) {
  if (!cache.has(u)) cache.set(u, fetch(u).then((r) => { if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.json(); }).catch((e) => { cache.delete(u); throw e; }));
  return cache.get(u);
}
const talvez = (u) => ler(u).catch(() => null); // módulo que não carregou só deixa o bloco dele de fora

// ---------- blocos ----------
const data = (d) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString("pt-BR") : "–");
const plural = (n, um, varios) => `${fmt(n)} ${n === 1 ? um : varios}`;
const CABEM = 12;
function lista(xs, item) {
  const ul = (ys) => `<ul>${ys.map((x) => `<li>${item(x)}</li>`).join("")}</ul>`;
  return xs.length <= CABEM ? ul(xs) : `${ul(xs.slice(0, CABEM))}<details><summary>Ver mais ${fmt(xs.length - CABEM)}</summary>${ul(xs.slice(CABEM))}</details>`;
}
// Rota de um painel: no próprio painel, só o hash (não recarrega a página); fora dele, o endereço inteiro.
const rota = (pagina, h) => (new RegExp(`^/${pagina}(\\.html)?$`).test(location.pathname) ? h : `/${pagina}.html${h}`);
// Perfil do estado: no painel de Prêmios, o de lá; nas outras páginas, o da Leitura.
const linkUF = (uf) => (rota("premios", "") === "" ? "" : rota("leitura", "")) + `#/uf/${uf}`;
const cartao = (sobre, titulo, corpo) => `<section class="cartao"><p class="sobretitulo">${sobre}</p><h3>${titulo}</h3>${corpo}</section>`;

function blocoLivrarias(cod, uf, nome, L, C, ls) {
  const m = L.municipios[cod], n = C?.valores.find((v) => v[1] === cod)?.[5];
  const estado = { conferida: `Cidade percorrida por inteiro em ${data(m?.conf)}: ${plural(m?.cand ?? 0, "candidata vista", "candidatas vistas")}, ${fmt(m?.desc ?? 0)} descartadas e ${fmt(m?.sem ?? 0)} sem sinal público de funcionamento.`,
    parcial: "Cobertura parcial: há livrarias conferidas aqui, mas a cidade ainda não foi percorrida, ou foi há mais de 12 meses. Podem faltar outras.",
    nao: "Ainda não conferida: nenhuma livraria daqui passou pela conferência. Isso não quer dizer que a cidade não tenha livraria." }[M.coberturaCidade(L, cod)];
  return cartao("Livrarias", `Livrarias conferidas: ${fmt(ls.length)}`, `<p>${esc(estado)}</p>
    ${ls.length ? lista(ls, (l) => `<a href="${rota("livrarias", `#/livraria/${esc(l.id)}`)}">${esc(l.nome)}</a> <span class="muted">${esc([l.bairro, M.TIPOS_LIVRARIA[l.tipo], l.sit && M.SITUACOES_LIVRARIA[l.sit]].filter(Boolean).join(" · "))}</span>`) : ""}
    ${n == null ? "" : `<p class="pequeno"><b>CNPJ ativos: ${fmt(n)}.</b> É o número de estabelecimentos registrados na Receita Federal com venda de livros como atividade principal (${L.cnpj?.ano}). Inclui empresas sem loja aberta ao público e lojas on-line, e deixa de fora livraria registrada com outra atividade${n === ls.length ? "." : ": por isso não bate com a lista conferida."}</p>`}
    <p><a class="botao" href="/sobre.html?tipo=livraria&amp;cidade=${encodeURIComponent(`${nome} (${uf})`)}#sugerir">Sugerir uma livraria</a></p>`);
}

// Acervo da UFSC (RF-42): cadastro à parte dos prêmios, com o crédito pedido pelo NUPILL e o limite do que ele diz.
const CREDITO_UFSC = `<a href="https://literaturabrasileira.ufsc.br/" target="_blank" rel="noopener noreferrer">Biblioteca Digital de Literatura de Países Lusófonos (NUPILL/UFSC)</a>`;
const vida = (n, m) => (n && m ? `${n}–${m}` : n ? `nasc. ${n}` : m ? `m. ${m}` : "");
// Com autores do Wikidata no lugar (linha sem número de obras), o bloco vira um só, com a fonte por nome (CA-46.8).
const temWikidata = (xs) => xs.some((x) => x[3] == null);
// Quem já está na lista de Prêmios do mesmo município não se repete entre os "outros".
const outros = (xs, premiadas = []) => { const ja = new Set(premiadas.map(([id]) => id)); return xs.filter((x) => !ja.has(x[5])); };
function blocoOutros(xs, consulta) {
  const fora = (url, texto) => `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(texto)}\u00a0↗</a>`;
  return cartao("Outras fontes", `Outros autores nascidos aqui: ${fmt(xs.length)}`, `
    ${lista(xs, ([nome, n, m, obras, url, id, generos]) => `${id ? `<a href="${rota("premios", `#/pessoa/${esc(id)}`)}">${esc(nome)}</a>` : fora(url, nome)}
      <span class="muted">${[vida(n, m), obras ? plural(obras, "obra", "obras") : esc((generos ?? "").replaceAll("|", ", ")), M.fonteDoAutor(url)].filter(Boolean).join(" · ")}</span>`)}
    ${rodapeOutros(consulta)}`);
}
const rodapeOutros = (consulta) => `<p class="muted pequeno">Não é um censo: a lista junta quem tem obra registrada no acervo da UFSC e autores literários brasileiros do Wikidata. Quando o ano ou a cidade divergem da Wikipédia ou do nosso cadastro, o dado não aparece. Pode haver erro. Quem está aqui não necessariamente concorreu a prêmio.</p>
    <p class="muted pequeno">Fontes: ${CREDITO_UFSC} e <a href="https://www.wikidata.org/" target="_blank" rel="noopener noreferrer">Wikidata</a>, última consulta em ${data(consulta)}.</p>`;
function blocoUfsc(xs, consulta) {
  return cartao("Acervo da UFSC", `No acervo da UFSC: ${plural(xs.length, "pessoa nascida aqui", "pessoas nascidas aqui")}`, `
    ${lista(xs, ([nome, n, m, obras, url, id]) => `${id ? `<a href="${rota("premios", `#/pessoa/${esc(id)}`)}">${esc(nome)}</a>` : `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(nome)}\u00a0↗</a>`}
      <span class="muted">${[vida(n, m), id ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${plural(obras, "obra", "obras").replace(" ", "\u00a0")}\u00a0↗</a>` : plural(obras, "obra", "obras")].filter(Boolean).join(" · ")}</span>`)}
    ${rodapeUfsc(consulta)}`);
}
const rodapeUfsc = (consulta) => `<p class="muted pequeno">É um catálogo histórico, não um censo: mostra quem tem obra registrada nele. Datas e cidades são as da UFSC. Quando divergem da Wikipédia ou do nosso cadastro, o ano não aparece, e quem teria nascido em outra cidade sai desta lista até ser conferido. Muitos nomes não têm outra fonte para comparar, e pode haver erro. Quem está aqui não necessariamente concorreu a prêmio.</p>
    <p class="muted pequeno">Fonte: ${CREDITO_UFSC}, consulta em ${data(consulta)}.</p>`;
// O mesmo acervo no perfil do estado, em Prêmios e em Leitura: total, cidades com mais nomes e quem só tem o estado (CA-42.9). Vazio se não há dado.
export async function blocoUfscEstado(uf) {
  const [U, T] = await Promise.all([talvez(`/autores-ufsc/${uf}.json`), talvez(`/leitura/municipios/${uf}.json`)]);
  if (!U || !T) return "";
  const misto = Object.values(U.municipios).some(temWikidata);
  const nomes = new Map(T.municipios), cidades = Object.entries(U.municipios).map(([cod, xs]) => [cod, misto ? outros(xs, T.pessoas[cod]).length : xs.length]).filter(([, n]) => n).sort((a, b) => b[1] - a[1] || nomes.get(a[0]).localeCompare(nomes.get(b[0]), "pt-BR"));
  const total = cidades.reduce((s, [, n]) => s + n, U.so_estado);
  if (!total) return "";
  return cartao(misto ? "Outras fontes" : "Acervo da UFSC", misto ? `Outros autores nascidos no estado: ${fmt(total)}` : `No acervo da UFSC: ${plural(total, "pessoa nascida no estado", "pessoas nascidas no estado")}`, `
    ${cidades.length ? `<p>Em ${plural(cidades.length, "município", "municípios")}, do que tem mais nomes para o que tem menos:</p>
    ${lista(cidades, ([cod, n]) => `${linkMunicipio(cod, nomes.get(cod))} <span class="muted">${plural(n, "pessoa", "pessoas")}</span>`)}` : ""}
    ${U.so_estado ? `<p>${plural(U.so_estado, "pessoa tem", "pessoas têm")} só o estado, sem a cidade.</p>` : ""}
    ${(misto ? rodapeOutros : rodapeUfsc)(U.consultado_em)}`);
}
// "N obras na Biblioteca Digital da UFSC" no perfil de quem está nas duas bases (CA-42.11). O arquivo só é pedido quando um perfil abre.
export async function ligarUfsc(raiz, id) {
  const [obras, url] = (await talvez("/autores-ufsc/pessoas.json"))?.[id] ?? [], alvo = raiz.querySelector(`[data-ufsc="${CSS.escape(id)}"]`);
  if (obras && alvo) alvo.outerHTML = `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${plural(obras, "obra", "obras")} na Biblioteca Digital da UFSC</a>`;
}

async function preencher(corpo, cod, atual) {
  const uf = M.ufDoMunicipio(cod);
  const [T, L, C, E, V, U, K, B] = await Promise.all([ler(`/leitura/municipios/${uf}.json`), talvez("/livrarias.json"), talvez(`/leitura/livrarias_cnpj/${uf}.json`), talvez("/editoras.json"), talvez("/eventos.json"), talvez(`/autores-ufsc/${uf}.json`), talvez("/concursos.json"), talvez("/clubes.json")]);
  if (!atual()) return;
  const mun = T.municipios.find((x) => x[0] === cod);
  if (!mun) throw new Error(`município ${cod} fora da lista de ${uf}`);
  const [, nome, pop] = mun, pessoas = T.pessoas[cod] ?? [], r = M.registrosDoMunicipio(cod, { L, E, V, K, B });
  const cenario = L?.cenario.includes(cod) ? await talvez(`/mapeamento/${cod}.json`) : null;
  if (!atual()) return;
  const vazios = [!pessoas.length && "pessoas-autoras nascidas aqui", E && !r.editoras.length && "editoras", V && !r.eventos.length && "eventos literários", K && !r.concursos.length && "concursos literários", B && !r.clubes.length && !cenario && "clubes do livro"].filter(Boolean);
  const nomeUF = (s) => L?.ufs[s]?.[1] ?? s;
  corpo.innerHTML = `<header class="perfil-cab lugar-cab"><div class="lugar-mapa duplo"></div>
      <div><p class="sobretitulo">Município · <a class="mun" href="${linkUF(uf)}" title="Abrir o perfil do estado">${esc(nomeUF(uf))}</a></p><h2 id="municipio-nome">${esc(nome)}</h2>
      <p class="muted">População (Censo 2022): ${pop == null ? "sem dado" : fmt(pop)} · código IBGE ${esc(cod)}</p></div></header>
    <div class="perfil-lugar">
      ${cenario ? cartao("Cenário de Florianópolis", "Cena literária mapeada", `<p>${fmt(cenario.livrarias.filter((x) => x.situacao === "ativa").length)} livrarias ativas · ${fmt(cenario.clubes.length)} clubes do livro · ${fmt(cenario.editoras.length)} editoras · ${fmt(cenario.pessoas.length)} autoras e autores</p>
        <p><a class="botao" href="/mapeamento.html">Abrir o mapeamento →</a></p>`) : ""}
      ${pessoas.length ? cartao("Prêmios", `Pessoas-autoras nascidas aqui: ${fmt(pessoas.length)}`, lista(pessoas, ([id, n]) => `<a href="${rota("premios", `#/pessoa/${esc(id)}`)}">${esc(n)}</a>`)) : ""}
      ${!U?.municipios[cod] ? "" : temWikidata(U.municipios[cod]) ? blocoOutros(outros(U.municipios[cod], pessoas), U.consultado_em) : blocoUfsc(U.municipios[cod], U.consultado_em)}
      ${r.editoras.length ? cartao("Editoras", `Editoras com sede aqui: ${fmt(r.editoras.length)}`, `${lista(r.editoras, (x) => `<a href="${M.enderecoDeEditora(x)}">${esc(x.nome)}</a>${x.ind ? ` <span class="muted">${plural(x.ind, "indicação", "indicações")} a prêmios</span>` : ""}`)}
        <p class="muted pequeno">Mapeadas até agora; não é censo.</p>`) : ""}
      ${r.eventos.length ? cartao("Eventos", `Eventos literários: ${fmt(r.eventos.length)}`, lista(r.eventos, (x) => `<a href="${rota("eventos", `#/evento/${esc(x.id)}`)}">${esc(x.nome)}</a> <span class="muted">${esc(M.TIPOS_EVENTO[x.tipo])}</span>`)) : ""}
      ${r.concursos.length ? cartao("Concursos", `Concursos literários: ${fmt(r.concursos.length)}`, lista(r.concursos, (x) => `<a href="${rota("concursos", `#/concurso/${esc(x.id)}`)}">${esc(x.nome)}</a>`)) : ""}
      ${r.clubes.length ? cartao("Clubes do livro", `Clubes do livro ativos: ${fmt(r.clubes.length)}`, `${lista(r.clubes, (x) => `<a href="${rota("clubes", `#/clube/${esc(x.id)}`)}">${esc(x.nome)}</a>${x.periodicidade ? ` <span class="muted">${esc(x.periodicidade)}</span>` : ""}`)}
        <p class="muted pequeno">Mapeados até agora; não é censo.</p>`) : ""}
      ${L ? blocoLivrarias(cod, uf, nome, L, C, r.livrarias) : ""}
      ${vazios.length ? `<p class="muted">Sem registro no Literadados até agora: ${vazios.join(", ")}. Isso não quer dizer que não existam na cidade.</p>` : ""}
      <div class="mun-leitura" aria-live="polite"><p class="muted">Carregando os indicadores de leitura…</p></div></div>`;
  const mapas = corpo.querySelector(".lugar-mapa");
  Promise.all([mapaEstado(uf, nomeUF(uf), cod, new Map(T.municipios)), mapaBrasil([uf], nomeUF, nomeUF(uf), false)])
    .then((fs) => mapas.replaceChildren(...fs)).catch((e) => { console.error(e); mapas.innerHTML = `<p class="muted pequeno">O mapa não carregou.</p>`; });
  // Indicadores buscados por último: são os arquivos maiores. Só as linhas do município e dos lugares que o contêm são expandidas.
  const alvo = corpo.querySelector(".mun-leitura");
  try {
    const J = await ler("/leitura.json");
    const inds = J.por_uf.filter((k) => k.endsWith(`/${uf}`) && k !== `livrarias_cnpj/${uf}`); // o CNPJ de livrarias já está no bloco delas
    const vs = await Promise.all(inds.map((k) => ler(`/leitura/${k}.json`)));
    const escala = M.escalaDoLugar(cod); // o estado e o Brasil entram para comparar
    const linhas = M.expandirLeitura({ ...J, valores: J.valores.filter((x) => escala.includes(x[1])) }, vs.map((v) => ({ uf, municipios: [mun], valores: v.valores.filter((x) => x[1] === cod) })));
    if (!atual()) return;
    alvo.innerHTML = htmlIndicadores(J, linhas, cod) || `<p class="muted">Sem indicadores de leitura para este município.</p>`;
    await ligarIndicadores(alvo, J, linhas, cod);
  } catch (e) { console.error(e); if (atual()) alvo.innerHTML = `<p class="muted">Os indicadores de leitura não carregaram. Feche e abra o perfil para tentar de novo.</p>`; }
}

// ---------- janela ----------
let dlg = null, vez = 0;
function montar() {
  dlg = Object.assign(document.createElement("dialog"), { id: "municipio", className: "perfil" });
  dlg.setAttribute("aria-labelledby", "municipio-nome");
  dlg.innerHTML = `<form method="dialog"><button class="fechar" aria-label="Fechar perfil do município">×</button></form><div class="mun-corpo"></div>`;
  document.body.append(dlg);
  fecharPerfilAoClicarFora(dlg);
  dlg.addEventListener("close", () => { if (!dlg.open) vez++; }); // o que ainda estiver chegando não escreve mais
  // Link de dentro leva a outro perfil ou página: a janela sai da frente. (Outro município troca o conteúdo; ver o clique, abaixo.)
  dlg.addEventListener("click", (e) => {
    const a = e.target.closest("a[href]");
    if (a && /^[/#]/.test(a.getAttribute("href")) && !comTecla(e)) dlg.close();
  });
}
export async function abrirMunicipio(cod) {
  if (!dlg) montar();
  const minha = ++vez, atual = () => minha === vez, corpo = dlg.querySelector(".mun-corpo");
  corpo.innerHTML = `<header class="perfil-cab simples"><h2 id="municipio-nome">Carregando…</h2></header>`;
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
  try { await preencher(corpo, cod, atual); } catch (e) {
    console.error(e);
    if (atual()) corpo.innerHTML = `<header class="perfil-cab simples"><h2 id="municipio-nome">O perfil não carregou</h2><p>Confira a conexão, feche esta janela e clique de novo no nome da cidade.</p></header>`;
  }
}

// ---------- quem abre (D53) ----------
const comTecla = (e) => e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button > 0; // nova aba, nova janela: segue o link
document.addEventListener("click", (e) => {
  const el = e.target.closest?.("a, [data-municipio]");
  if (!el || comTecla(e)) return;
  const href = el.getAttribute("href") ?? el.getAttributeNS("http://www.w3.org/1999/xlink", "href"); // o Plot faz <a xlink:href> no SVG
  const cod = el.dataset?.municipio ?? M.codigoMunicipio(href);
  if (!cod) return abrirAqui(e, el, href);
  e.preventDefault();
  e.stopPropagation(); // o cartão ou a linha em volta não abre junto
  abrirMunicipio(cod);
}, true);
// Link de qualquer outro perfil: janela por cima da página atual (RF-44). Seguem como link: "#/…" (rota da própria página), o perfil
// em que a pessoa já está ("Abrir no painel", "Página permanente") e os links de dentro da janela de perfil.js, que ela mesma trata.
function abrirAqui(e, el, href) {
  if (!href || href.startsWith("#") || el.closest("dialog[data-perfil]")) return;
  const destino = new URL(href, location.href), r = destino.origin === location.origin && M.rotaDePerfil(destino);
  if (!r || M.mesmoPerfil(r, M.rotaDePerfil(new URL(location.href)))) return;
  e.preventDefault();
  e.stopPropagation();
  if (dlg?.open) dlg.close();
  import("./perfil.js").then((m) => m.abrirPerfil(destino)).catch(() => location.assign(destino.href));
}
// Endereço com #/municipio/…: abre a janela e devolve o endereço anterior antes que a rota da página o veja.
addEventListener("hashchange", (e) => {
  const cod = M.codigoMunicipio(location.hash);
  if (!cod) return;
  e.stopImmediatePropagation();
  history.replaceState(null, "", e.oldURL);
  abrirMunicipio(cod);
});
const inicial = M.codigoMunicipio(location.hash);
if (inicial) {
  history.replaceState(null, "", location.pathname + location.search);
  abrirMunicipio(inicial);
}
