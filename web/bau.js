// Ano, editora e outros livros vindos do BAU (RF-48, CA-48.6), só no app local enquanto o mantenedor não decide publicar:
// `ligarBau` (ui.js) só importa este módulo em localhost, e bau.json (coleta.py bau_perfis) fica fora do git.
import { $, esc, fmt } from "./ui.js";

const FICHA = "https://bau.kafka.com.br/livros/";
let dados = null;
export const lerBau = () => (dados ??= fetch("/bau.json").then((r) => (r.ok ? r.json() : null)).catch(() => null));
const link = (slug, html) => `<a href="${esc(FICHA + encodeURIComponent(slug))}" target="_blank" rel="noopener noreferrer">${html}</a>`;
const item = ([titulo, ano, editora, slug]) => `<li>${link(slug, `<i>${esc(titulo)}</i>`)} <span class="muted pequeno">${[ano ?? "sem ano", editora].filter(Boolean).map(esc).join(" · ")}</span></li>`;

export function htmlLivros(livros, consulta) {
  const lista = (ls) => `<ul class="obras-lista">${ls.map(item).join("")}</ul>`, n = livros.length;
  return `<section class="cartao bloco-bau"><h3>${n === 1 ? "Outro livro registrado" : `Outros ${fmt(n)} livros registrados`} com este nome</h3>
    ${lista(livros.slice(0, 12))}${n > 12 ? `<details><summary>Ver mais ${fmt(n - 12)}</summary>${lista(livros.slice(12))}</details>` : ""}
    <p class="muted pequeno">O ano é o da edição registrada e pode ser o de uma reedição. Pode haver livro de outra pessoa com o mesmo nome. Fonte: BAU, Banco de Acervos Unificado (<a href="https://bau.kafka.com.br/" target="_blank" rel="noopener noreferrer">bau.kafka.com.br</a>), consulta em ${esc(consulta.split("-").reverse().join("/"))}.</p></section>`;
}

export async function ligar(raiz, tipo, id) {
  const alvo = $("article, .perfil-lugar", raiz), B = await lerBau();
  if (!B || !alvo?.isConnected) return;
  if (tipo === "pessoa" && B.pessoas[id] && !$(".bloco-bau", alvo)) alvo.insertAdjacentHTML("beforeend", htmlLivros(B.pessoas[id], B.consultado_em));
  if (tipo !== "obra" || !B.obras[id]) return;
  const [ano, editora, slug] = B.obras[id];
  for (const [rot, valor, nota] of [["Publicação", ano, "ano da edição no"], ["Editora", editora, "edição no"]]) {
    const dd = [...alvo.querySelectorAll("dt")].find((dt) => dt.textContent === rot)?.nextElementSibling;
    if (valor && dd?.textContent === "–") dd.innerHTML = `${esc(valor)} <span class="muted pequeno">(${nota} ${link(slug, "BAU")})</span>`;
  }
}
