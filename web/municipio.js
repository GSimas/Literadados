// Perfil de município em qualquer página (RF-41, D53): uma janela própria, aberta por qualquer link #/municipio/<código> ou
// #/cidade/<código>, ou elemento com data-municipio, sem trocar de página. busca.js importa este módulo, e toda página carrega a busca.
import * as M from "./metricas.js";
import { esc, fmt, fecharPerfilAoClicarFora } from "./ui.js";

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
// Um cartão por indicador com valor no território: o ano mais recente, os recortes dele e a série.
export function htmlIndicadores(J, linhas, cod) {
  return J.indicadores.map((ind) => {
    const s = M.serieLeitura(linhas, { indicador: ind.id, territorio: cod });
    if (!s.length) return "";
    const ult = s.at(-1);
    const dims = [...new Set(linhas.filter((l) => l.indicador === ind.id && l.territorio === cod && l.ano === ult.ano && l.dimensao !== "total").map((l) => l.dimensao))];
    const rec = dims.map((d) => `<p class="pequeno"><b>${esc(DIMS[d])}:</b> ${M.recortesLeitura(linhas, J, { indicador: ind.id, territorio: cod, ano: ult.ano, dimensao: d })
      .map((l) => `${esc(l.categoria_rotulo)} ${fmtValor(l)}`).join(" · ")}</p>`).join("");
    const serie = s.length > 1 ? `<p class="muted pequeno">Série: ${s.map((l) => `${l.ano} ${fmtValor(l)}`).join(" · ")}</p>` : "";
    return `<section class="cartao"><p class="sobretitulo">${esc(ind.fonte_nome)}</p><h3>${esc(ind.nome)}: ${fmtValor(ult)} <small class="muted">(${ult.ano})</small></h3>
      <p class="pequeno">${[esc(textoN(ult, ind.nivel)), ult.fonte_url && `<a href="${esc(ult.fonte_url)}" rel="noopener" target="_blank">fonte</a>`].filter(Boolean).join(" · ")}</p>${rec}${serie}</section>`;
  }).join("");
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

async function preencher(corpo, cod, atual) {
  const uf = M.ufDoMunicipio(cod);
  const [T, L, C, E, V] = await Promise.all([ler(`/leitura/municipios/${uf}.json`), talvez("/livrarias.json"), talvez(`/leitura/livrarias_cnpj/${uf}.json`), talvez("/editoras.json"), talvez("/eventos.json")]);
  if (!atual()) return;
  const mun = T.municipios.find((x) => x[0] === cod);
  if (!mun) throw new Error(`município ${cod} fora da lista de ${uf}`);
  const [, nome, pop] = mun, pessoas = T.pessoas[cod] ?? [], r = M.registrosDoMunicipio(cod, { L, E, V });
  const cenario = L?.cenario.includes(cod) ? await talvez(`/mapeamento/${cod}.json`) : null;
  if (!atual()) return;
  const vazios = [!pessoas.length && "pessoas-autoras nascidas aqui", E && !r.editoras.length && "editoras", V && !r.eventos.length && "eventos literários"].filter(Boolean);
  corpo.innerHTML = `<header class="perfil-cab simples"><p class="sobretitulo">Município · ${esc(L?.ufs[uf]?.[1] ?? uf)}</p><h2 id="municipio-nome">${esc(nome)}</h2>
      <p class="muted">População (Censo 2022): ${pop == null ? "sem dado" : fmt(pop)} · código IBGE ${esc(cod)}</p></header>
    <div class="perfil-lugar">
      ${cenario ? cartao("Cenário de Florianópolis", "Cena literária mapeada", `<p>${fmt(cenario.livrarias.filter((x) => x.situacao === "ativa").length)} livrarias ativas · ${fmt(cenario.clubes.length)} clubes do livro · ${fmt(cenario.editoras.length)} editoras · ${fmt(cenario.pessoas.length)} autoras e autores</p>
        <p><a class="botao" href="/mapeamento.html">Abrir o mapeamento →</a></p>`) : ""}
      ${pessoas.length ? cartao("Prêmios", `Pessoas-autoras nascidas aqui: ${fmt(pessoas.length)}`, lista(pessoas, ([id, n]) => `<a href="${rota("premios", `#/pessoa/${esc(id)}`)}">${esc(n)}</a>`)) : ""}
      ${r.editoras.length ? cartao("Editoras", `Editoras com sede aqui: ${fmt(r.editoras.length)}`, `${lista(r.editoras, (x) => `<a href="${x.ind ? rota("premios", `#/editora/${encodeURIComponent(x.id)}`) : `/editoras.html?q=${encodeURIComponent(x.nome)}`}">${esc(x.nome)}</a>${x.ind ? ` <span class="muted">${plural(x.ind, "indicação", "indicações")} a prêmios</span>` : ""}`)}
        <p class="muted pequeno">Mapeadas até agora; não é censo.</p>`) : ""}
      ${r.eventos.length ? cartao("Eventos", `Eventos literários: ${fmt(r.eventos.length)}`, lista(r.eventos, (x) => `<a href="${rota("eventos", `#/evento/${esc(x.id)}`)}">${esc(x.nome)}</a> <span class="muted">${esc(M.TIPOS_EVENTO[x.tipo])}</span>`)) : ""}
      ${L ? blocoLivrarias(cod, uf, nome, L, C, r.livrarias) : ""}
      ${vazios.length ? `<p class="muted">Sem registro no Literadados até agora: ${vazios.join(", ")}. Isso não quer dizer que não existam na cidade.</p>` : ""}
      <div class="mun-leitura" aria-live="polite"><p class="muted">Carregando os indicadores de leitura…</p></div></div>`;
  // Indicadores por último: são os arquivos maiores. Só as linhas do município são expandidas.
  const alvo = corpo.querySelector(".mun-leitura");
  try {
    const J = await ler("/leitura.json");
    const inds = J.por_uf.filter((k) => k.endsWith(`/${uf}`) && k !== `livrarias_cnpj/${uf}`); // o CNPJ de livrarias já está no bloco delas
    const vs = await Promise.all(inds.map((k) => ler(`/leitura/${k}.json`)));
    const linhas = M.expandirLeitura({ ...J, valores: [] }, vs.map((v) => ({ uf, municipios: [mun], valores: v.valores.filter((x) => x[1] === cod) })));
    if (atual()) alvo.innerHTML = htmlIndicadores(J, linhas, cod) || `<p class="muted">Sem indicadores de leitura para este município.</p>`;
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
  dlg.addEventListener("close", () => { vez++; }); // o que ainda estiver chegando não escreve mais
  // Link de dentro leva a outro perfil ou página: a janela sai da frente. (Outro município troca o conteúdo; ver o clique, abaixo.)
  dlg.addEventListener("click", (e) => { const a = e.target.closest("a[href]"); if (a && /^[/#]/.test(a.getAttribute("href")) && !comTecla(e)) dlg.close(); });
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
  const cod = el.dataset?.municipio ?? M.codigoMunicipio(el.getAttribute("href") ?? el.getAttributeNS("http://www.w3.org/1999/xlink", "href")); // o Plot faz <a xlink:href> no SVG
  if (!cod) return;
  e.preventDefault();
  e.stopPropagation(); // o cartão ou a linha em volta não abre junto
  abrirMunicipio(cod);
}, true);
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
