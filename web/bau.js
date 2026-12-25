// Ano, editora e outros livros vindos do BAU (RF-48, CA-48.6). `ligarBau` (ui.js) importa este módulo quando um perfil abre.
// Dados em web/bau/ (coleta.py bau_perfis): obras.json e um arquivo por letra inicial do id da pessoa.
import { $, esc, fmt, CONTATO } from "./ui.js";

const FICHA = "https://bau.kafka.com.br/livros/";
const partes = {};
const ler = (nome) => (partes[nome] ??= fetch(`/bau/${nome}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null));
const link = (slug, html) => `<a href="${esc(FICHA + encodeURIComponent(slug))}" target="_blank" rel="noopener noreferrer">${html}</a>`;
const item = ([titulo, ano, editora, slug]) => `<li>${link(slug, `<i>${esc(titulo)}</i>`)} <span class="muted pequeno">${[ano ?? "sem ano", editora].filter(Boolean).map(esc).join(" · ")}</span></li>`;

export function htmlLivros(livros, consulta, titulo) {
  const lista = (ls) => `<ul class="obras-lista">${ls.map(item).join("")}</ul>`, n = livros.length;
  return `<section class="cartao bloco-bau"><h3>${titulo ? esc(titulo) : `${n === 1 ? "Outro livro registrado" : `Outros ${fmt(n)} livros registrados`} com este nome`}</h3>
    ${lista(livros.slice(0, 12))}${n > 12 ? `<details><summary>Ver mais ${fmt(n - 12)}</summary>${lista(livros.slice(12))}</details>` : ""}
    <p class="muted pequeno">O ano é o da edição registrada e pode ser o de uma reedição. Pode haver livro de outra pessoa com o mesmo nome: para corrigir, use o ${CONTATO}. Fonte: BAU, Banco de Acervos Unificado (<a href="https://bau.kafka.com.br/" target="_blank" rel="noopener noreferrer">bau.kafka.com.br</a>), consulta em ${esc(consulta.split("-").reverse().join("/"))}. <a href="/sobre.html#bau">Como estes dados entram</a>.</p></section>`;
}

export async function ligar(raiz, tipo, id) {
  const alvo = $("article, .perfil-lugar", raiz), B = await ler(tipo === "obra" ? "obras" : encodeURIComponent(id[0])), dele = B?.itens[id];
  if (!dele || !alvo?.isConnected) return;
  if (tipo === "pessoa") {
    if (!$(".bloco-bau", alvo)) alvo.insertAdjacentHTML("beforeend", htmlLivros(dele, B.consultado_em));
    return;
  }
  const [ano, editora, slug] = dele;
  for (const [rot, valor, nota] of [["Publicação", ano, "ano da edição no"], ["Editora", editora, "edição no"]]) {
    const dd = [...alvo.querySelectorAll("dt")].find((dt) => dt.textContent === rot)?.nextElementSibling;
    if (valor && dd?.textContent === "–") dd.innerHTML = `${esc(valor)} <span class="muted pequeno">(${nota} ${link(slug, "BAU")})</span>`;
  }
}
