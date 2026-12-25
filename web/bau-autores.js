// Piloto (CA-48.8): autores do BAU que não estão no Literadados. busca.js só importa este módulo no app local (localhost);
// os dados ficam em web/bau-autores/, fora do git (coleta.py bau_autores). O site publicado não muda até haver decisão.
import * as M from "./metricas.js";
import { $, esc, fmt } from "./ui.js";
import { htmlLivros } from "./bau.js";

const ler = (nome) => fetch(`/bau-autores/${nome}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
let lista = null;
const lerLista = () => (lista ??= ler("lista"));
const endereco = (chave) => M.enderecoDePerfil({ pagina: "pessoas", tipo: "bau", chave });
const livros = (n) => `${fmt(n)} ${n === 1 ? "livro" : "livros"}`;

export const entradas = async () => ((await lerLista())?.itens ?? []).map(([rotulo, n, chave], ordem) => {
  const nome = M.normalizar(rotulo);
  return { tipo: "BAU", rotulo, sub: `${livros(n)} no BAU · piloto, só neste computador`, nome, chave: nome, ordem, href: endereco(chave) };
});

export async function htmlAutor(chave) {
  const B = await ler(encodeURIComponent(chave.slice(0, 2))), dele = B?.itens[chave];
  return dele && `<header class="perfil-cab simples"><h2>${esc(dele[0])}</h2><p>Autoria registrada no BAU. Os dados ainda não foram conferidos pelo Literadados.</p></header>
    <div class="perfil-lugar">${htmlLivros(dele[1], B.consultado_em, `${livros(dele[1].length)} com este nome`)}</div>`;
}

// Página Pessoas de A a Z: cada nome entra na sua letra, em ordem, com o número de livros.
export async function completarLista() {
  const itens = (await lerLista())?.itens, cab = $(".secao-cab"), porLetra = {};
  if (!itens || !cab) return;
  for (const [nome, n, chave] of itens) {
    const li = document.createElement("li"), c = M.normalizar(nome)[0]?.toUpperCase();
    li.innerHTML = `<a href="${esc(endereco(chave))}">${esc(nome)}</a> <small>${livros(n)} · BAU</small>`;
    (porLetra[/\p{L}/u.test(c) ? c : "#"] ??= []).push(li);
  }
  const ordem = new Intl.Collator("pt-BR").compare, nomeDe = (li) => (li.querySelector("a") ?? li.firstChild).textContent;
  for (const [letra, novos] of Object.entries(porLetra)) {
    const ul = document.getElementById(`letra-${letra}`);
    if (!ul) continue;
    ul.replaceChildren(...[...ul.children, ...novos].map((li) => [nomeDe(li), li]).sort((a, b) => ordem(a[0], b[0])).map(([, li]) => li));
    ul.previousElementSibling.lastChild.textContent = ` ${fmt(ul.children.length)} nomes`;
  }
  $("nav.letras", cab).insertAdjacentHTML("beforebegin", `<p class="aviso-piloto"><b>Piloto, só neste computador:</b> a lista abaixo inclui mais ${fmt(itens.length)} autores do BAU, com a marca “BAU”. Eles não estão no site publicado.</p>`);
}
