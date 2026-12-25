// Ano, editora e outros livros vindos do BAU (RF-48, CA-48.6). `ligarBau` (ui.js) importa este módulo quando um perfil abre.
// Dados em web/bau/ (coleta.py bau_perfis): obras.json e um arquivo por letra inicial do id da pessoa.
import { $, esc, fmt, CONTATO } from "./ui.js";
import { fonteAno } from "./metricas.js";

const FICHA = "https://bau.kafka.com.br/livros/";
const partes = {};
const ler = (nome) => (partes[nome] ??= fetch(`/${nome}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null));
const link = (slug, html) => `<a href="${esc(FICHA + encodeURIComponent(slug))}" target="_blank" rel="noopener noreferrer">${html}</a>`;
const item = ([titulo, ano, editora, slug]) => `<li>${link(slug, `<i>${esc(titulo)}</i>`)} <span class="muted pequeno">${[ano ?? "sem ano", editora].filter(Boolean).map(esc).join(" · ")}</span></li>`;

export function htmlLivros(livros, consulta, titulo) {
  const lista = (ls) => `<ul class="obras-lista">${ls.map(item).join("")}</ul>`, n = livros.length;
  return `<section class="cartao bloco-bau"><h3>${titulo ? esc(titulo) : `${n === 1 ? "Outro livro registrado" : `Outros ${fmt(n)} livros registrados`} com este nome`}</h3>
    ${lista(livros.slice(0, 12))}${n > 12 ? `<details><summary>Ver mais ${fmt(n - 12)}</summary>${lista(livros.slice(12))}</details>` : ""}
    <p class="muted pequeno">O ano é o da edição registrada e pode ser o de uma reedição. Pode haver livro de outra pessoa com o mesmo nome: para corrigir, use o ${CONTATO}. Fonte: BAU, Banco de Acervos Unificado (<a href="https://bau.kafka.com.br/" target="_blank" rel="noopener noreferrer">bau.kafka.com.br</a>), consulta em ${esc(consulta.split("-").reverse().join("/"))}. <a href="/sobre.html#bau">Como estes dados entram</a>.</p></section>`;
}

// Ano coletado de uma obra em livros.json (DB-16), quando a lista do prêmio não o traz: [ano, [fonte, página]] ou null.
export function anoColetado(J, id) {
  const o = J?.obras.find((x) => x[0] === id);
  return o?.[2] && o[3] ? [o[2], fonteAno(o[3])] : null;
}

// raiz: o perfil da janela ou, na página própria da pessoa (seo.BAU_PAGINA), o lugar vazio reservado para o bloco.
export async function ligar(raiz, tipo, id) {
  const alvo = $("article, .perfil-lugar", raiz) ?? raiz, B = await ler(`bau/${tipo === "obra" ? "obras" : encodeURIComponent(id[0])}`), dele = B?.itens[id];
  if (!alvo.isConnected) return;
  if (tipo === "pessoa") {
    if (dele && !$(".bloco-bau", alvo)) alvo.insertAdjacentHTML("beforeend", htmlLivros(dele, B.consultado_em));
    return;
  }
  const vazio = (rot) => { const dd = [...alvo.querySelectorAll("dt")].find((dt) => dt.textContent === rot)?.nextElementSibling; return dd?.textContent === "–" ? dd : null; };
  const [ano, editora, slug] = dele ?? [];
  for (const [rot, valor, nota] of [["Publicação", ano, "ano da edição no"], ["Editora", editora, "edição no"]]) {
    const dd = valor && vazio(rot);
    if (dd) dd.innerHTML = `${esc(valor)} <span class="muted pequeno">(${nota} ${link(slug, "BAU")})</span>`;
  }
  if (!vazio("Publicação")) return;
  // ponytail: baixa o catálogo inteiro (cerca de 150 KB comprimidos, uma vez) só para este ano; um arquivo só de anos, se pesar
  const c = anoColetado(await ler("livros"), id), dd = c && alvo.isConnected && vazio("Publicação");
  if (dd) dd.innerHTML = `${esc(c[0])} <span class="muted pequeno">(ano da edição mais antiga em <a href="${esc(c[1][1])}" target="_blank" rel="noopener noreferrer">${esc(c[1][0])}</a>)</span>`;
}
