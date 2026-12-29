// Utilitários de interface compartilhados pelos módulos do painel (formatação, tokens, tabelas, fotos e dicas).
import * as M from "./metricas.js";

export const $ = (s, raiz = document) => raiz.querySelector(s);
export const $$ = (s, raiz = document) => [...raiz.querySelectorAll(s)];
export const fmt = (v, casas = 0) => (v == null ? "–" : v.toLocaleString("pt-BR", { maximumFractionDigits: casas, minimumFractionDigits: casas }));
export const fmtPct = (v) => (v == null ? "–" : `${fmt(v, v < 10 && v % 1 ? 1 : 0)}%`);
export const nPequeno = (total) => (total < 5 ? " (n pequeno)" : "");
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const rotulo = (g) => M.ROTULO[g] ?? g;
export const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
export const movimentoReduzido = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
export const largura = (el) => Math.max(300, el.clientWidth || 600);
export const estilo = () => ({ background: "transparent", color: css("--tinta"), fontSize: "12px", fontFamily: "inherit" });

export const ROT_RACA = { branca: "Branca", preta: "Preta", parda: "Parda", negra: "Negra (sem especificar)", amarela: "Amarela", indigena: "Indígena", sem_declaracao: "Sem declaração" };
export const ROT_GEN = { mulher: "Mulher", homem: "Homem", nao_binario: "Não binária", nao_identificado: "Não identificado" };
// Gênero atribuído pelo primeiro nome (CA-11.4, D16): asterisco que leva à nota de rodapé.
export const CONTATO = `<a href="/sobre.html#sugerir">formulário da página Sobre</a>`; // o e-mail (contato@guma.digital) é o último caso, dito lá
export const astGenero = (n) => (n ? `<a class="nota-ref" href="#nota-genero" title="Inclui gênero atribuído pelo nome: ver nota">*</a>` : "");
// Taxonomia comum (CA-26.3), na ordem dos menus e gráficos. CATEGORIAS = as que existem nos dados (definirDados).
export const ORDEM_CATEGORIAS = ["Romance", "Contos", "Crônica", "Prosa", "Poesia", "Infantil", "Juvenil", "Infantil e Juvenil", "Geral", "Livro do Ano"];
export const CATEGORIAS = ORDEM_CATEGORIAS.filter((c) => c !== "Geral" && c !== "Prosa");
// Prêmios da base, na ordem de D.premios (só ordena listas e facetas; o padrão são todos, DA-4), e o nome de cada um.
export const PREMIOS = [];
export const NOME_PREMIO = {};
export function definirDados(D) {
  const presentes = new Set(D.categorias.map((c) => c.categoria));
  // Categoria nova da taxonomia (ex.: Ensaio) que ainda não está na ordem conhecida entra no fim, nunca some do menu.
  CATEGORIAS.splice(0, CATEGORIAS.length, ...ORDEM_CATEGORIAS.filter((c) => presentes.has(c)),
    ...[...presentes].filter((c) => !ORDEM_CATEGORIAS.includes(c)).sort((a, b) => a.localeCompare(b, "pt-BR")));
  PREMIOS.splice(0, PREMIOS.length, ...(D.premios ?? []).map((p) => p.id));
  for (const p of [...(D.premios ?? []), ...(D.premios_distincao ?? [])]) NOME_PREMIO[p.id] = p.nome;
}
// Gráfico que junta prêmios (contagens, medianas, fluxos; CA-26.9): com mais de um prêmio no recorte, um aviso logo
// antes do gráfico diz quantas participações vêm de cada um. Com um prêmio só, o aviso some.
export function avisoPremios(el, L) {
  const por = new Map();
  for (const l of L) por.set(l.premio, (por.get(l.premio) ?? 0) + 1);
  let p = el.previousElementSibling?.classList.contains("aviso-premios") ? el.previousElementSibling : null;
  if (por.size < 2) { p?.remove(); return; }
  if (!p) { p = Object.assign(document.createElement("p"), { className: "aviso-premios muted pequeno" }); el.before(p); }
  const ps = [...por].sort((a, b) => PREMIOS.indexOf(a[0]) - PREMIOS.indexOf(b[0]));
  p.textContent = `Este gráfico junta ${ps.length} prêmios (${ps.map(([k, n]) => `${NOME_PREMIO[k] ?? k}: ${fmt(n)} participações`).join("; ")}), `
    + "com formatos e períodos diferentes. Para comparar, escolha um prêmio por vez no filtro.";
}
// Ano, editora e outros livros do BAU (RF-48, CA-48.6), buscados só quando um perfil abre.
export const ligarBau = async (raiz, tipo, id) => {
  if (tipo !== "pessoa" && tipo !== "obra") return; // o ponto e vírgula antes do import() também tira o módulo do pré-carregamento (seo._IMPORT)
  await import("./bau.js").then((m) => m.ligar(raiz, tipo, id)).catch((e) => console.error(e));
};
// dados.json e, se houver, as partes de outros prêmios (dados-<prêmio>.json, CA-26.14), carregadas em paralelo.
export async function carregarDados(base = "") {
  const ler = (arq) => fetch(`${base}${arq}`).then((r) => { if (!r.ok) throw new Error(`${arq}: HTTP ${r.status}`); return r.json(); });
  const D = await ler("dados.json");
  return M.juntar(D, await Promise.all((D.partes ?? []).map(ler)));
}
// País de nascimento (DA-3): código ISO → nome em português ("PT" → "Portugal").
const PAISES = typeof Intl !== "undefined" && Intl.DisplayNames ? new Intl.DisplayNames(["pt-BR"], { type: "region" }) : null;
export const nomePais = (iso) => { try { return (iso && PAISES?.of(iso)) || iso || ""; } catch { return iso; } };
// "Prêmio Jabuti", "Prêmios Jabuti e Oceanos", "3 prêmios" (rodapés e resumos). Padrão: todos os prêmios da base (DA-4).
export function nomesPremios(ids = PREMIOS) {
  const ns = ids.map((p) => NOME_PREMIO[p] ?? p);
  if (ns.length > 2) return `${ns.length} prêmios`;
  return ns.length === 2 && ns.every((n) => /^Prêmio\s/.test(n)) ? `Prêmios ${ns.map(M.nomeCurto).join(" e ")}` : ns.join(" e ");
}
// "no Prêmio Jabuti" com um prêmio só; "nos prêmios" com vários (títulos e rótulos de participação).
export const noPremio = (ids = PREMIOS) => (ids.length === 1 ? `no ${NOME_PREMIO[ids[0]] ?? ids[0]}` : "nos prêmios");

// Cor fixa por grupo (a mesma em todos os gráficos); dado faltante sempre em cinza.
export function cores(dim) {
  const s = ["--s1", "--s2", "--s3", "--s4", "--s5", "--s6"].map(css);
  const dominio = M.ORDEM[dim];
  const faltante = { genero: "nao_identificado", raca: "sem_declaracao", regiao: "sem dado" }[dim];
  let i = 0;
  return { domain: dominio, range: dominio.map((g) => (g === faltante ? css("--s-na") : s[i++])) };
}
export const corDe = (dim, g) => { const c = cores(dim); return c.range[c.domain.indexOf(g)] ?? css("--s-na"); };
// Texto sobre a rampa sequencial: branco abaixo de L* 49,4, preto acima. É o ponto em que os dois
// empatam (4,58:1), então o rótulo passa em AA em qualquer valor e em qualquer tema.
export function textoSobre(fracao) {
  return d3.lab(d3.interpolateLab(css("--seq-0"), css("--seq-1"))(fracao)).l < 49.4 ? "#fff" : "#000";
}

// Botão de exportar tabela (CA-14.3): vai junto de toda tabela, dentro de .tabela-exportavel.
export const BOTAO_TABELA = `<button type="button" class="exportar-botao exportar-tabela" data-exportar="tabela" title="Exportar tabela"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 19h14"/></svg><span>Exportar</span></button>`;
// Nome de município que abre o perfil dele na própria página (RF-41): municipio.js pega o clique; o href é o caminho sem JavaScript.
export const linkMunicipio = (cod, texto, classe = "mun") => (cod ? `<a class="${classe}" href="/leitura.html#/municipio/${esc(cod)}" aria-haspopup="dialog">${esc(texto)}</a>` : esc(texto ?? ""));
// Coluna: k = campo, f = texto calculado (os dois escapados aqui), h = HTML pronto, já escapado por quem monta.
export function tabela(el, linhas, colunas) {
  if (!linhas.length) { el.innerHTML = `<p class="vazio">Sem dados no recorte.</p>`; return; }
  el.innerHTML = `<div class="tabela-exportavel">${BOTAO_TABELA}<div class="rolagem"><table class="tabela"><thead><tr>${colunas.map((c) => `<th class="${c.num ? "num" : ""}" scope="col">${esc(c.rot)}</th>`).join("")}</tr></thead>
  <tbody>${linhas.map((l) => `<tr>${colunas.map((c) => `<td class="${c.num ? "num" : ""}">${c.h ? c.h(l) : esc(c.f ? c.f(l) : l[c.k])}</td>`).join("")}</tr>`).join("")}</tbody></table></div></div>`;
}
// Todo gráfico do Plot passa por aqui: destaque no hover (CA-19.9) e fade das dicas (CA-19.8).
// Botão de exportar imagem (CA-14.2): fica dentro do contêiner do gráfico, e exportar.js usa o pai dele como alvo.
export const botaoExportarGrafico = () => {
  const b = document.createElement("button");
  Object.assign(b, { type: "button", className: "exportar-botao", title: "Exportar imagem" });
  b.dataset.exportar = "grafico";
  b.setAttribute("aria-label", "Exportar gráfico como imagem");
  b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 19h14"/></svg>';
  return b;
};
// Plot e d3-sankey (dependem do d3 global) só carregam quando um gráfico de janela ou de perfil de lugar vai ser desenhado (RNF-08).
// Versão fixa + SRI (CA-RNF-10.1): se o jsDelivr servir outro arquivo, o navegador recusa.
const BIBLIOTECAS = [["https://cdn.jsdelivr.net/npm/d3@7.9.0/dist/d3.min.js", "sha384-CjloA8y00+1SDAUkjs099PVfnY2KmDC2BZnws9kh8D/lX1s46w6EPhpXdqMfjK6i"],
  ["https://cdn.jsdelivr.net/npm/@observablehq/plot@0.6.16/dist/plot.umd.min.js", "sha384-XzQ+KW4LBWHv6FLjiPA1vjDz//oGlY8We4XROgpir5jHgg2+Qvo/6fT5TjbnqyYi"],
  ["https://cdn.jsdelivr.net/npm/d3-sankey@0.12.3/dist/d3-sankey.min.js", "sha384-SM54CE5h+qdDI046d2Y5ym7wq1kq4uxcQ1cqGq5/+5jrE5tPLeDJSq711Q8sIska"],
  ["https://cdn.jsdelivr.net/npm/mermaid@11.17.2/dist/mermaid.min.js", "sha384-EOXBFmc3gx5mb+vn0vPvvGqACToJD24hhacX5Yx+8NUUQrHIle/Qi5Bg9o3zKwW2"]];
const carregarScript = ([src, integrity]) => new Promise((ok, erro) => document.head.append(Object.assign(document.createElement("script"),
  { src, integrity, crossOrigin: "anonymous", onload: ok, onerror: () => erro(new Error(`não carregou ${src}`)) })));
let carregando = null, mermaid = null;
// Mermaid (CA-12.17): só quando a Diadorim responde com um diagrama.
export const carregarMermaid = () => (mermaid ??= carregarScript(BIBLIOTECAS.at(-1)).then(() => globalThis.mermaid, (e) => { mermaid = null; throw e; }));
export function carregarGraficos() {
  const um = (b) => carregarScript(b).catch((e) => { carregando = null; throw e; });
  const [d3js, ...resto] = BIBLIOTECAS.slice(0, -1); // o d3 vem antes: já está nas páginas com gráfico, e nas outras só entra ao abrir um perfil
  carregando ??= (globalThis.d3 ? Promise.resolve() : um(d3js)).then(() => Promise.all(resto.map(um)));
  return carregando;
}
export const desenhar = (el, no) => {
  no.querySelectorAll("g[aria-label]").forEach((g) => g.setAttribute("aria-hidden", "true")); // marcas do Plot: o <svg> leva o rótulo e há tabela equivalente
  el.replaceChildren(no, botaoExportarGrafico()); realcarNoHover(no); suavizarDicas(no);
};
export const vazio = (el, msg = "Sem dados no recorte selecionado.") => { el.innerHTML = `<p class="vazio">${msg}</p>`; };

// Largura de um texto na fonte dos gráficos, para margens que caibam o rótulo inteiro.
let ctx2d = null;
export const larguraTexto = (s, px = 12, peso = 400) => {
  ctx2d ??= document.createElement("canvas").getContext("2d");
  ctx2d.font = `${peso} ${px}px ${getComputedStyle(document.body).fontFamily}`;
  return ctx2d.measureText(String(s)).width;
};

// Vários prêmios (CA-26.9): o nome de cada painel vai no alto dele, alinhado à esquerda. No eixo fy da direita,
// nomes longos ("Prêmio São Paulo de Literatura") eram cortados pela margem.
// fyPaineis reserva `folga` px entre um painel e outro; o 1º usa o marginTop do gráfico, que precisa ser ≥ folga.
export const FOLGA_PAINEL = 34;
export const fyPaineis = (dominio, { altura, marginTop, marginBottom, folga = FOLGA_PAINEL }) => {
  const passo = (altura - marginTop - marginBottom + folga) / dominio.length; // painel + folga (banda com paddingOuter 0)
  return { domain: dominio, label: null, axis: null, paddingOuter: 0, paddingInner: Math.min(0.6, folga / passo) };
};
// Altura total para painéis de `painel` px; o inverso de fyPaineis.
export const alturaPaineis = (n, painel, { marginTop, marginBottom, folga = FOLGA_PAINEL }) => marginTop + marginBottom + n * painel + (n - 1) * folga;
// `acima`: px a mais entre o nome e o painel (rótulos de marcos, eixo no topo do 1º painel); `extra`: canais a mais (fx).
export const nomesPaineis = (dominio, { acima = 0, acimaPrimeiro = acima, extra = {} } = {}) => {
  const t = (ds, a) => Plot.text(ds, { fy: (d) => d, ...extra, text: (d) => d, frameAnchor: "top-left", textAnchor: "start", lineAnchor: "bottom",
    dy: -10 - a, fill: css("--tinta"), fontWeight: 600, fontSize: 12 }); // -10: acima do rótulo "100" do eixo y, que sobe ~7px
  return [t(dominio.slice(0, 1), acimaPrimeiro), t(dominio.slice(1), acima)];
};

// Dica flutuante única para os gráficos desenhados à mão (mapa, Sankey, história).
export const dica = {
  mostrar(ev, html) {
    const t = $("#tip");
    clearTimeout(t._saida);
    t.classList.remove("saindo");
    t.innerHTML = html;
    t.hidden = false;
    const r = t.getBoundingClientRect();
    t.style.left = `${Math.min(ev.clientX + 14, innerWidth - r.width - 8)}px`;
    t.style.top = `${Math.min(ev.clientY + 14, innerHeight - r.height - 8)}px`;
  },
  // Fade de saída (CA-19.8): some depois da transição; um novo mostrar() cancela.
  esconder() {
    const t = $("#tip");
    if (t.hidden) return;
    t.classList.add("saindo");
    clearTimeout(t._saida);
    t._saida = setTimeout(() => { t.hidden = true; t.classList.remove("saindo"); }, movimentoReduzido() ? 0 : 180);
  },
};

// Foto do Commons (licença livre), senão foto com direitos reservados exibida da fonte (CA-11.3, D34); sem nenhuma,
// avatar de iniciais com matiz neutro derivado do id.
export const urlFoto = (arquivo, w = 320) => `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(arquivo)}?width=${w}`;
export const temFoto = (m) => !!(m?.imagem || m?.foto_url);
// Miniatura WebP servida pelo site (coleta.py miniaturas, RNF-08) quando existe; senão, o Commons; senão, a fonte da foto.
export const srcFoto = (id, m, w) => (m.miniatura ? `/fotos/${id}-${w <= 160 ? 160 : 480}.webp` : m.imagem ? urlFoto(m.imagem, w) : m.foto_url);
export const paginaArquivo = (arquivo) => `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(arquivo.replace(/ /g, "_"))}`;
export function foto(p, midia, { w = 320, classe = "foto" } = {}) {
  const avatar = `<span class="avatar" aria-hidden="true" data-iniciais="${esc(M.iniciais(p.nome))}" style="--h:${M.corAvatar(p.id)}"></span>`;
  if (!temFoto(midia)) return `<span class="${classe}">${avatar}</span>`;
  // O avatar fica por baixo: se a foto não carregar, ela some e as iniciais aparecem.
  return `<span class="${classe}">${avatar}<img src="${esc(srcFoto(p.id, midia, w))}" alt="" loading="lazy" decoding="async"${midia.imagem ? "" : ' referrerpolicy="no-referrer"'} onerror="this.remove()"></span>`;
}
export const credito = (m) => (m?.imagem
  ? `Foto: ${esc(m.imagem_autor)} · <a href="${esc(paginaArquivo(m.imagem))}" target="_blank" rel="noopener noreferrer">${esc(m.imagem_licenca)}, Wikimedia Commons</a>`
  : m?.foto_url ? `Foto: <a href="${esc(m.foto_pagina)}" target="_blank" rel="noopener noreferrer">${esc(m.foto_fonte)}</a> · ${m.foto_fonte === "Wikimedia Commons" ? "autoria e licença na página do arquivo" : "direitos reservados"}`
  : "");

// ---------- sistema visual próprio (RF-19, D17) ----------

// Roda a animação de saída (.saindo) e só então esconde; sem animação (movimento reduzido), esconde na hora.
export function fecharAnimado(el, fechar = () => { el.hidden = true; }) {
  if (el.classList.contains("saindo")) return;
  el.classList.add("saindo");
  let feito = false;
  const fim = () => { if (feito) return; feito = true; el.removeEventListener("animationend", h); el.classList.remove("saindo"); fechar(); };
  const h = (e) => { if (e.target === el) fim(); };
  if (getComputedStyle(el).animationName === "none") return fim();
  el.addEventListener("animationend", h);
  setTimeout(fim, 600); // aba em segundo plano pode não entregar animationend
}

// Perfil em <dialog> (CA-19.1, CA-20.2): ×, Esc e clique fora fecham com animação. "Fora" = fora da caixa do diálogo
// (o clique no fundo escurecido chega ao próprio <dialog>); clique no conteúdo não fecha.
export function fecharPerfilAoClicarFora(dlg) {
  const fechar = () => fecharAnimado(dlg, () => dlg.close());
  dlg.addEventListener("cancel", (e) => { e.preventDefault(); fechar(); });
  dlg.querySelector("form")?.addEventListener("submit", (e) => { e.preventDefault(); fechar(); });
  dlg.addEventListener("click", (e) => {
    if (e.target !== dlg) return;
    const r = dlg.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom || e.detail === 0) fechar();
  });
}

// Conta de 0 até o valor (abertura). O texto final é sempre o valor formatado exato.
export function contar(el, alvo, formatar, ms = 1200) {
  if (alvo == null || movimentoReduzido()) { el.textContent = formatar(alvo); return; }
  const t0 = performance.now();
  const passo = (t) => {
    const k = Math.min(1, (t - t0) / ms), v = alvo * (1 - (1 - k) ** 3);
    el.textContent = formatar(k < 1 ? v : alvo);
    if (k < 1) requestAnimationFrame(passo);
  };
  requestAnimationFrame(passo);
}

// Ícones de traço dos blocos (CA-19.13): um por assunto; os cinco de módulo são os de seo.ICONES_MODULO.
export const ICONES = {
  trofeu: "M8 4h8v6a4 4 0 0 1-8 0V4ZM8 6H4.5v1.5A3.5 3.5 0 0 0 8 11M16 6h3.5v1.5A3.5 3.5 0 0 1 16 11M12 14v4M8.5 20.5h7M10 18h4",
  calendario: "M4 6.5h16v14H4zM4 11h16M8 3.5v5M16 3.5v5M8 15.5h3",
  predio: "M5 20.5v-17h9v17M14 9.5h5v11M3 20.5h18M8 7.5h3M8 11.5h3M8 15.5h3",
  livro: "M12 6.5C10 4.8 7 4.2 3.5 4.5v13.5c3.5-.3 6.5.3 8.5 2 2-1.7 5-2.3 8.5-2V4.5C17 4.2 14 4.8 12 6.5ZM12 6.5V20",
  local: "M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21ZM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
  mapa: "M3.5 6 9 4l6 2 5.5-2v14L15 20l-6-2-5.5 2ZM9 4v14M15 6v14",
  camadas: "M12 4l8 4-8 4-8-4ZM4 12l8 4 8-4M4 16l8 4 8-4",
  relogio: "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17ZM12 7.5V12l3 2",
  documento: "M6 3.5h8l4 4v13H6zM14 3.5v4h4M9 12h6M9 16h6",
  loja: "M4 10v10.5h16V10M3 10l2-6h14l2 6ZM9.5 20.5v-6h5v6",
  pessoas: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20a6.5 6.5 0 0 1 13 0M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.2a6.5 6.5 0 0 1 3.5 5.8",
  lapis: "M4 20l1-4L16.5 4.5l3 3L8 19ZM14 7l3 3",
  mulher: "M12 13.5a5 5 0 1 0 0-10 5 5 0 0 0 0 10ZM12 13.5v7M9 17.5h6",
  fala: "M4 5h16v11H10l-4 4v-4H4ZM8 9h8M8 12h5",
  barras: "M4 20.5h16M7 17v-5M12 17V6M17 17V9",
  lista: "M9 6h11M9 12h11M9 18h11M4 6h.1M4 12h.1M4 18h.1",
  pessoa: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.5 20.5a7.5 7.5 0 0 1 15 0",
  etiqueta: "M4 4h7.5l8.5 8.5-7.5 7.5L4 11.5ZM8 8h.1",
  elo: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  carta: "M3.5 5.5h17v13h-17zM3.5 7l8.5 6 8.5-6",
  enviar: "M20.5 3.5 10 14M20.5 3.5 14 20.5l-4-6.5-6.5-4Z",
  grade: "M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z",
};
export const ICONE_DO_ROTULO = {
  "Eventos mapeados": "calendario", "Edições": "camadas", "Próximas edições": "relogio",
  "Editoras": "predio", "Com obra indicada": "trofeu", "Cidades com sede": "local", "Em SP ou RJ": "mapa", "Ano mediano de fundação": "relogio", "CNPJ ativos no Brasil": "documento",
  "Livrarias ativas mapeadas": "loja", "Livrarias": "loja", "Livrarias conferidas": "loja", "Cidades com livraria conferida": "local", "Cidades percorridas por inteiro": "lista", "De rede e independentes": "camadas",
  "Livrarias com CNPJ ativo": "documento", "CNPJ por 100 mil hab.": "barras", "Municípios com livraria": "mapa", "Aberturas e baixas": "relogio", "Clubes do livro": "fala", "Clubes ativos": "fala", "Cidades com clube": "local", "Presenciais e on-line": "lista", "Leia Mulheres": "mulher", "Autoras e autores mapeados": "lapis", "Mulheres": "mulher", "Pessoas negras": "fala",
  "Pessoas": "pessoas", "Pessoas-autoras": "pessoas", "Cobertura de raça": "barras", "Estados de nascimento": "mapa", "Nascidas no Sudeste": "mapa",
  "Indicações": "lista", "Premiadas": "trofeu", "Por milhão de hab.": "barras", "Tipo de fonte": "documento",
  "Módulos e princípios": "grade", "Como contribuir": "lapis", "Prêmios: fontes e definições": "trofeu", "Raça, gênero e fotos": "fala", "Cobertura e referências": "lista",
  "Leitura": "livro", "Cenário de Florianópolis": "local", "Eventos": "calendario", "Acervo da UFSC": "pessoas", "Autores do Wikidata": "pessoas", "Livros do BAU": "livro",
  "Concursos literários": "lapis", "Concursos": "lapis", "Inscrições abertas": "relogio", "Gratuitos": "etiqueta", "Com prêmio em dinheiro": "trofeu", "Maior prêmio, valor mediano": "barras",
  "Obras": "livro", "De grupo editorial": "camadas", "Ano de publicação conferido": "relogio",
};
export const icone = (nome) => (ICONES[nome] ? `<svg class="ic-modulo" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONES[nome]}"/></svg>` : "");
// Bloco de número: rótulo com ícone, valor e detalhe (HTML já escapado por quem chama).
export const cartaoKpi = (rot, val, det = "", ic = ICONE_DO_ROTULO[rot]) =>
  `<div class="kpi"><div class="rot">${icone(ic)}<span>${rot}</span></div><div class="val">${val}</div><div class="det">${det}</div></div>`;

// Campo de busca dos menus com mais de 4 itens (CA-19.2). Os eventos não sobem: filtro e formulário em volta só ouvem a escolha.
const MAX_SEM_BUSCA = 4;
const VAZIO_MENU = `<p class="menu-vazio muted pequeno" role="status" hidden>Nenhum item encontrado.</p>`;
const toque = () => matchMedia("(pointer: coarse)").matches; // no toque, o teclado do aparelho só abre se a pessoa tocar no campo
function campoDeMenu(nome, aoDigitar) {
  const campo = Object.assign(document.createElement("input"), { type: "search", className: "menu-busca", placeholder: "Buscar", autocomplete: "off", spellcheck: false });
  campo.setAttribute("aria-label", nome ? `Buscar em ${nome}` : "Buscar na lista");
  for (const t of ["input", "change"]) campo.addEventListener(t, (e) => { e.stopPropagation(); if (t === "input") aoDigitar(); });
  return campo;
}
// Mostra o menu, trava a largura (a busca esconde itens sem o menu encolher) e o puxa para dentro da tela quando passa da borda.
function mostrarMenu(menu) {
  Object.assign(menu.style, { minWidth: "", left: "", right: "" });
  menu.hidden = false;
  const w = menu.offsetWidth, x = menu.offsetParent.getBoundingClientRect().left + menu.offsetLeft, tela = document.documentElement.clientWidth;
  const dx = Math.max(8 - x, Math.min(0, tela - 8 - x - w));
  Object.assign(menu.style, { left: `${menu.offsetLeft + dx}px`, right: "auto", minWidth: `${w}px` }); // fixa a posição: o botão muda de largura com a escolha
}

// Select próprio (CA-19.2): o <select> nativo fica escondido como fonte do valor e dos eventos "change";
// por cima, um botão que abre uma listbox operável por teclado.
let nSel = 0;
export function melhorarSelect(sel) {
  if (sel.dataset.melhorado) return; // a barra de filtro já melhora os seus
  sel.dataset.melhorado = "1";
  const id = sel.id || `sel-${++nSel}`;
  const raiz = Object.assign(document.createElement("span"), { className: "sel" });
  const botao = Object.assign(document.createElement("button"), { type: "button", className: "sel-botao", id: `${id}-botao` });
  const caixa = Object.assign(document.createElement("div"), { className: "sel-lista", hidden: true, innerHTML: VAZIO_MENU });
  const lista = Object.assign(document.createElement("ul"), { id: `${id}-lista`, tabIndex: -1 });
  botao.setAttribute("aria-haspopup", "listbox");
  botao.setAttribute("aria-controls", lista.id);
  botao.setAttribute("aria-expanded", "false");
  lista.setAttribute("role", "listbox");
  const rotulo = sel.closest("label");
  // Sem rotulo.htmlFor: o <label> ocupa a coluna toda e um clique ao lado da caixa abriria a lista. O nome vai por aria-label.
  const nome = rotulo?.firstChild?.textContent.trim() ?? "";
  if (nome) lista.setAttribute("aria-label", nome);
  sel.hidden = true;
  sel.tabIndex = -1;
  sel.after(raiz);
  let ativo = 0;
  const visiveis = () => [...lista.children].filter((li) => !li.hidden);
  const filtrar = () => {
    for (const li of lista.children) li.hidden = !M.opcaoCombina(li.textContent, campo.value);
    $(".menu-vazio", caixa).hidden = visiveis().length > 0;
  };
  const campo = campoDeMenu(nome, () => { filtrar(); ativo = +(visiveis()[0]?.dataset.i ?? -1); marcar(); });
  campo.setAttribute("role", "combobox");
  campo.setAttribute("aria-autocomplete", "list");
  campo.setAttribute("aria-expanded", "true");
  campo.setAttribute("aria-controls", lista.id);
  caixa.prepend(campo, lista);
  raiz.append(botao, caixa);

  const desenhar = () => {
    const ops = [...sel.options];
    lista.innerHTML = ops.map((o, i) => `<li role="option" id="${lista.id}-${i}" data-i="${i}" aria-selected="${o.selected}">${esc(o.textContent)}</li>`).join("");
    botao.innerHTML = `<span>${esc(sel.selectedOptions[0]?.textContent ?? "")}</span><svg class="sel-seta" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>`;
    if (nome) botao.setAttribute("aria-label", `${nome}: ${sel.selectedOptions[0]?.textContent ?? ""}`);
    campo.hidden = ops.length <= MAX_SEM_BUSCA;
    if (campo.hidden) campo.value = "";
    filtrar();
  };
  // Mudança programática (sel.value = x) não dispara evento: o setter da instância redesenha.
  const proto = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value");
  Object.defineProperty(sel, "value", { configurable: true, get() { return proto.get.call(this); }, set(v) { proto.set.call(this, v); desenhar(); } });
  new MutationObserver(desenhar).observe(sel, { childList: true, subtree: true, attributes: true });
  desenhar();

  const marcar = () => {
    [...lista.children].forEach((li, i) => li.classList.toggle("ativo", i === ativo));
    for (const el of [lista, campo]) {
      if (ativo < 0) el.removeAttribute("aria-activedescendant");
      else el.setAttribute("aria-activedescendant", `${lista.id}-${ativo}`);
    }
    lista.children[ativo]?.scrollIntoView({ block: "nearest" });
  };
  const abrir = () => {
    if (!caixa.hidden) return;
    campo.value = "";
    filtrar();
    mostrarMenu(caixa);
    raiz.classList.add("aberto");
    botao.setAttribute("aria-expanded", "true");
    ativo = Math.max(0, sel.selectedIndex);
    marcar();
    (campo.hidden || toque() ? lista : campo).focus();
  };
  const fechar = (foco = true) => {
    if (caixa.hidden) return;
    raiz.classList.remove("aberto");
    botao.setAttribute("aria-expanded", "false");
    fecharAnimado(caixa);
    if (foco) botao.focus();
  };
  const escolher = (i) => {
    if (i !== sel.selectedIndex) {
      sel.selectedIndex = i;
      desenhar();
      sel.dispatchEvent(new Event("change", { bubbles: true }));
    }
    fechar();
  };
  botao.addEventListener("click", () => (caixa.hidden ? abrir() : fechar()));
  botao.addEventListener("keydown", (e) => { if (["ArrowDown", "ArrowUp"].includes(e.key)) { e.preventDefault(); abrir(); } });
  lista.addEventListener("click", (e) => { const li = e.target.closest("li"); if (li) escolher(+li.dataset.i); });
  caixa.addEventListener("keydown", (e) => {
    const noCampo = e.target === campo, vs = visiveis(), pos = vs.findIndex((li) => +li.dataset.i === ativo);
    // No campo, espaço escreve e, com texto digitado, Home e End andam no texto.
    const mover = { ArrowDown: pos + 1, ArrowUp: pos - 1, PageDown: pos + 5, PageUp: pos - 5, ...(!noCampo || !campo.value ? { Home: 0, End: vs.length - 1 } : {}) }[e.key];
    if (mover != null) { e.preventDefault(); if (vs.length) { ativo = +vs[Math.max(0, Math.min(vs.length - 1, mover))].dataset.i; marcar(); } }
    else if (e.key === "Enter" || (e.key === " " && !noCampo)) { e.preventDefault(); if (ativo >= 0) escolher(ativo); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); fechar(); }
    else if (e.key === "Tab") fechar(false);
  });
  document.addEventListener("pointerdown", (e) => { if (!e.composedPath().includes(raiz)) fechar(false); }); // composedPath: vale também em Shadow DOM (comentários)
}

// ---------- destaque no hover e fade das dicas do Plot (CA-19.8, CA-19.9, D19) ----------
const FORMAS = ':is(g[aria-label="bar"], g[aria-label="cell"], g[aria-label="dot"], g[aria-label="rect"]) > :is(rect, circle, path)';
const svgsDeMarcas = (raiz) => [raiz, ...raiz.querySelectorAll("svg")].filter((s) => s instanceof SVGSVGElement && s.querySelector("g[aria-label]"));

// Marca .em-foco na forma sob o ponteiro (ou a mais próxima, até 28 px, como faz a dica do Plot); o CSS esmaece as demais.
export function realcarNoHover(raiz) {
  for (const svg of svgsDeMarcas(raiz)) {
    const formas = [...svg.querySelectorAll(FORMAS)];
    if (formas.length < 2) continue;
    let atual = null;
    const marcar = (f) => {
      if (f === atual) return;
      atual?.classList.remove("em-foco");
      atual = f;
      f?.classList.add("em-foco");
      svg.classList.toggle("com-foco", !!f);
    };
    svg.addEventListener("pointermove", (e) => {
      if (formas.includes(e.target)) return marcar(e.target);
      let melhor = null, dMin = 28;
      for (const f of formas) {
        const r = f.getBoundingClientRect();
        const d = Math.hypot(Math.max(r.left - e.clientX, 0, e.clientX - r.right), Math.max(r.top - e.clientY, 0, e.clientY - r.bottom));
        if (d < dMin) { dMin = d; melhor = f; }
      }
      marcar(melhor);
    });
    svg.addEventListener("pointerleave", () => marcar(null));
  }
}

// O Plot troca o grupo "tip" inteiro a cada movimento e o esvazia ao sair. Entrada: fade por CSS (só quando a dica
// aparece, não ao pular de um ponto para outro). Saída: reinsere uma cópia da última dica com animação e a remove.
export function suavizarDicas(raiz) {
  for (const svg of svgsDeMarcas(raiz)) {
    new MutationObserver((ms) => {
      for (const m of ms) {
        const novo = [...m.addedNodes].find((n) => n.getAttribute?.("aria-label") === "tip");
        const velho = [...m.removedNodes].find((n) => n.getAttribute?.("aria-label") === "tip");
        if (!novo || !velho) continue;
        svg.querySelectorAll(".dica-saindo").forEach((n) => n.remove());
        if (novo.childElementCount && velho.childElementCount) novo.classList.add("sem-fade");
        if (!novo.childElementCount && velho.childElementCount && !movimentoReduzido()) {
          velho.classList.add("dica-saindo");
          novo.after(velho);
          setTimeout(() => velho.remove(), 200);
        }
      }
    }).observe(svg, { childList: true });
  }
}

// Brilho de fundo que segue o ponteiro nos blocos (CA-19.10): só define --mx/--my; o CSS faz a luz e a transição.
export const BLOCOS = ".kpi, .cartao, .tempo-trilho > li, .cartao-grafico, .passo-cartao";
export function luzNosBlocos() {
  document.addEventListener("pointermove", (e) => {
    const b = e.target.closest?.(BLOCOS);
    if (!b) return;
    const r = b.getBoundingClientRect();
    b.style.setProperty("--mx", `${e.clientX - r.left}px`);
    b.style.setProperty("--my", `${e.clientY - r.top}px`);
  }, { passive: true });
}

// ---------- filtro de uma parte (RF-02, D22) ----------
// Desenha a barra em `el` e altera `estado` (anoIni, anoFim, categorias, papel e, com vários prêmios, premios);
// chama aoMudar() a cada mudança. Devolve resumo(html), para a parte mostrar o tamanho do próprio recorte.
let nFiltro = 0;
// Menu de caixas de seleção (categorias, prêmios): botão com resumo, lista com "todos", Esc e clique fora fecham.
function menuMarcavel(wrap, { id, rotulo, opcoes, todos, obter, definir, resumo, aoMudar }) {
  wrap.innerHTML = `<button type="button" class="sel-botao" id="${id}" aria-haspopup="true" aria-expanded="false" aria-controls="${id}-menu"></button>
    <span class="menu filtro-menu" id="${id}-menu" role="group" aria-label="${esc(rotulo)}" hidden>
      ${opcoes.map((o) => `<label class="chip"><input type="checkbox" value="${esc(o.v)}">${esc(o.rot)}</label>`).join("")}
      ${VAZIO_MENU}
      <span class="filtro-menu-acoes"><button type="button" class="chip-link" data-todas>${esc(todos)}</button></span>
    </span>`;
  const botao = $("button.sel-botao", wrap), menu = $(".filtro-menu", wrap), caixas = $$("input", menu);
  // Mais de 4 opções: busca no topo, que só esconde caixas; o que está marcado continua marcado.
  const filtrar = () => {
    for (const c of caixas) c.parentElement.hidden = !M.opcaoCombina(c.parentElement.textContent, campo.value);
    $(".menu-vazio", menu).hidden = caixas.some((c) => !c.parentElement.hidden);
  };
  const campo = campoDeMenu(rotulo, filtrar);
  if (opcoes.length > MAX_SEM_BUSCA) menu.prepend(campo);
  const sincronizar = () => {
    caixas.forEach((c) => { c.checked = obter().includes(c.value); });
    botao.innerHTML = `<span>${esc(resumo())}</span><svg class="sel-seta" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>`;
  };
  const fechar = (foco = false) => { if (menu.hidden) return; botao.setAttribute("aria-expanded", "false"); wrap.closest(".filtro")?.classList.remove("cats-aberto"); fecharAnimado(menu); if (foco) botao.focus(); };
  // Desmarcar tudo não deixa o recorte vazio: volta a marcar todos.
  menu.addEventListener("change", () => { const v = opcoes.map((o) => o.v).filter((x) => caixas.find((c) => c.value === x).checked); definir(v.length ? v : opcoes.map((o) => o.v)); aoMudar(); });
  $("[data-todas]", menu).addEventListener("click", () => { definir(opcoes.map((o) => o.v)); aoMudar(); });
  botao.addEventListener("click", () => {
    if (!menu.hidden) return fechar();
    campo.value = "";
    filtrar();
    mostrarMenu(menu);
    botao.setAttribute("aria-expanded", "true");
    wrap.closest(".filtro")?.classList.add("cats-aberto");
    (campo.isConnected && !toque() ? campo : caixas[0])?.focus();
  });
  menu.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); fechar(true); } });
  document.addEventListener("pointerdown", (e) => { if (!wrap.contains(e.target)) fechar(); });
  return sincronizar;
}
export function montarFiltro(el, estado, { anos, padrao, aoMudar, baixar }) {
  const id = `filtro-${++nFiltro}`;
  const opAnos = (v) => anos.map((a) => `<option ${a === v ? "selected" : ""}>${a}</option>`).join("");
  const comPremios = PREMIOS.length > 1 && !!estado.premios; // com um prêmio só, nada muda na barra (CA-26.2)
  el.classList.add("filtro");
  el.innerHTML = `<span class="filtro-rot"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4"/></svg>Filtro</span>
    ${comPremios ? `<span class="filtro-cats filtro-premios"></span>` : ""}
    <label>De <select id="${id}-ini">${opAnos(estado.anoIni)}</select></label>
    <label>até <select id="${id}-fim">${opAnos(estado.anoFim)}</select></label>
    <span class="filtro-cats filtro-categorias"></span>
    <label>Pessoas <select id="${id}-papel"><option value="autor">só autores</option><option value="todos">autores e ilustradores</option></select></label>
    <span class="filtro-resumo" aria-live="polite"></span>
    <button type="button" class="chip-link" data-limpar>limpar</button>
    <button type="button" class="chip-link" data-csv>CSV</button>`;
  const ini = $(`#${id}-ini`, el), fim = $(`#${id}-fim`, el), papel = $(`#${id}-papel`, el);
  const iguais = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
  let sincCats = () => {}, sincPremios = () => {};
  const sincronizar = () => {
    ini.value = estado.anoIni; fim.value = estado.anoFim; papel.value = estado.papel;
    sincCats(); sincPremios();
    const p = padrao();
    $("[data-limpar]", el).hidden = estado.anoIni === p.anoIni && estado.anoFim === p.anoFim && estado.papel === p.papel
      && estado.categorias.length === CATEGORIAS.length && (!comPremios || iguais(estado.premios, p.premios));
  };
  const mudou = () => { sincronizar(); aoMudar(); };
  sincCats = menuMarcavel($(".filtro-categorias", el), {
    id: `${id}-cats`, rotulo: "Categorias", todos: "todas", opcoes: CATEGORIAS.map((c) => ({ v: c, rot: c })),
    obter: () => estado.categorias, definir: (v) => { estado.categorias = v; }, aoMudar: mudou,
    resumo: () => (estado.categorias.length === CATEGORIAS.length ? "Todas as categorias"
      : estado.categorias.length === 1 ? estado.categorias[0] : `${estado.categorias.length} categorias`),
  });
  if (comPremios) sincPremios = menuMarcavel($(".filtro-premios", el), {
    id: `${id}-premios`, rotulo: "Prêmios", todos: "todos", opcoes: PREMIOS.map((p) => ({ v: p, rot: NOME_PREMIO[p] ?? p })),
    obter: () => estado.premios, definir: (v) => { estado.premios = v; }, aoMudar: mudou,
    resumo: () => (estado.premios.length === PREMIOS.length ? "Todos os prêmios" : nomesPremios(estado.premios)),
  });
  [ini, fim, papel].forEach(melhorarSelect);
  sincronizar();
  ini.addEventListener("change", () => { estado.anoIni = +ini.value; estado.anoFim = Math.max(estado.anoFim, estado.anoIni); mudou(); });
  fim.addEventListener("change", () => { estado.anoFim = Math.max(+fim.value, estado.anoIni); mudou(); });
  papel.addEventListener("change", () => { estado.papel = papel.value; mudou(); });
  $("[data-limpar]", el).addEventListener("click", () => { Object.assign(estado, padrao()); mudou(); });
  $("[data-csv]", el).addEventListener("click", baixar);
  return { resumo: (html) => { $(".filtro-resumo", el).innerHTML = html; } };
}


// Mostrar só o necessário (pedido de 2026-11-21): cada .bloco (data-titulo, data-resumo opcional) vira um botão com título e
// resumo, e o conteúdo abre numa janela. O nó vai inteiro para o <dialog>: ids preenchidos depois continuam valendo. Os blocos
// ficam onde estão (filhos diretos de uma seção ou dentro de .blocos-fonte). Âncora (#id) de um bloco ou de algo dentro dele abre a janela.
export function blocosEmJanelas(raiz = document) {
  const resumo = (b) => {
    if (b.dataset.resumo) return b.dataset.resumo;
    const txt = (b.querySelector("p, li")?.textContent ?? b.textContent).replace(/\s+/g, " ").trim();
    return txt.length > 95 ? `${txt.slice(0, txt.lastIndexOf(" ", 92))}…` : txt;
  };
  const grupos = new Map();
  for (const b of raiz.querySelectorAll(".bloco:not(dialog .bloco)")) {
    const pai = b.parentElement;
    if (!grupos.has(pai)) grupos.set(pai, []);
    grupos.get(pai).push(b);
  }
  let n = document.querySelectorAll("dialog.janela-bloco").length;
  for (const [pai, blocos] of grupos) {
    const grade = document.createElement("div");
    grade.className = "blocos";
    if (pai.classList.contains("blocos-fonte")) pai.replaceWith(grade); else blocos[0].before(grade);
    const sobretitulo = pai.closest("section")?.querySelector(".sobretitulo")?.textContent ?? "";
    for (const b of blocos) {
      const id = `janela-${++n}`, titulo = b.dataset.titulo;
      const botao = document.createElement("button");
      botao.type = "button";
      botao.className = "bloco-botao";
      botao.setAttribute("aria-haspopup", "dialog");
      botao.innerHTML = `<b>${icone(ICONE_DO_ROTULO[titulo])}${esc(titulo)}</b><span>${esc(resumo(b))}</span>`;
      const dlg = document.createElement("dialog");
      dlg.className = "perfil janela-bloco";
      dlg.setAttribute("aria-labelledby", `${id}-t`);
      dlg.innerHTML = `<form method="dialog"><button class="fechar" aria-label="Fechar">×</button></form>
        <header class="perfil-cab simples"><p class="sobretitulo">${esc(sobretitulo)}</p><h2 id="${id}-t">${esc(titulo)}</h2></header>`;
      b.classList.add("bloco-corpo");  // não "janela-corpo": aquela tem overscroll-behavior: contain e travava a rolagem
      dlg.append(b);
      document.body.append(dlg);
      fecharPerfilAoClicarFora(dlg);
      botao.addEventListener("click", () => dlg.showModal());
      dlg.addEventListener("click", (e) => { // link para fora da janela, na mesma página: fecha antes de rolar
        const a = e.target.closest('a[href^="#"]');
        if (a && !dlg.querySelector(a.getAttribute("href"))) dlg.close();
      });
      grade.append(botao);
    }
  }
  const abrirAncora = () => {
    const alvo = location.hash.length > 1 && !location.hash.startsWith("#/") ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
    const dlg = alvo?.closest("dialog.janela-bloco");
    if (dlg && !dlg.open) { dlg.showModal(); if (alvo !== dlg.querySelector(".bloco")) alvo.scrollIntoView({ block: "start" }); }
  };
  abrirAncora();
  addEventListener("hashchange", abrirAncora);
}


// Botão "i" com uma nota curta (popover nativo: abre no clique, fecha com Esc, clique fora ou rolagem). A nota fica ao lado do botão.
let nInfo = 0;
export function info(html, rotulo = "Mais informações") {
  const id = `info-${++nInfo}`;
  return `<button type="button" class="info" popovertarget="${id}" aria-label="${esc(rotulo)}">i</button><span id="${id}" class="info-pop" popover>${html}</span>`;
}
if (typeof document !== "undefined") document.addEventListener("toggle", (e) => {  // (testes no Node não têm document)
  const pop = e.target;
  if (!pop.classList?.contains("info-pop") || e.newState !== "open") return;
  const botao = document.querySelector(`[popovertarget="${pop.id}"]`);
  if (!botao) return;
  const b = botao.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight, m = 12;
  pop.style.left = `${Math.max(m, Math.min(b.left - 16, innerWidth - w - m))}px`;
  pop.style.top = `${b.bottom + 8 + h > innerHeight - m ? Math.max(m, b.top - h - 8) : b.bottom + 8}px`;
}, true);
if (typeof document !== "undefined") addEventListener("scroll", () => document.querySelectorAll(".info-pop:popover-open").forEach((p) => p.hidePopover()), { passive: true });

// Texto de abertura longo (lead): fica a 1ª frase; o resto vai para um "i". Roda de novo sem efeito (data-enxuto).
export function enxugar(raiz = document, limite = 140) {
  for (const p of raiz.querySelectorAll(".secao-cab .lead, .hero-lead, .lead-enxugar")) {
    if (p.dataset.enxuto || p.querySelector(".info") || p.textContent.trim().length < limite) continue;
    const m = p.innerHTML.trim().match(/^(.{40,}?[.!?])\s+([A-ZÀ-Ú"“(][\s\S]*)$/);
    if (!m) continue;
    p.innerHTML = `${m[1]} ${info(m[2])}`;
    p.dataset.enxuto = "1";
  }
}

// Destaque de estado e município nos mapas: cópia do contorno por cima dos vizinhos, que cobririam metade do traço do próprio path.
if (typeof document !== "undefined") for (const ev of ["pointerover", "pointerout", "focusin", "focusout"]) document.addEventListener(ev, (e) => {
  const svg = e.target.closest?.(".mapa svg");
  if (!svg || !e.target.matches("path.uf")) return;
  svg.querySelectorAll(".contorno").forEach((x) => x.remove());
  for (const p of svg.querySelectorAll("path.uf:hover, path.uf:focus-visible")) {
    const c = document.createElementNS("http://www.w3.org/2000/svg", "path");
    c.setAttribute("d", p.getAttribute("d")); c.setAttribute("class", "contorno");
    p.parentNode.append(c);
  }
});
