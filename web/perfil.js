// Qualquer perfil em qualquer página (RF-44, D60): uma janela própria, como a de município (D53). O HTML é o mesmo do painel de
// Prêmios (`htmlDoPerfil`, usado também pela rota de app.js), do mapeamento e dos módulos (cadastro-perfil.js).
// busca.js e municipio.js só importam este módulo quando alguém abre um perfil: as páginas não ficam mais pesadas (RNF-08).
import * as M from "./metricas.js";
import { CATEGORIAS, PREMIOS, carregarDados, carregarGraficos, definirDados, fecharPerfilAoClicarFora, ligarBau } from "./ui.js";
import { htmlPerfil, htmlObra, carregarCapas, ligarMunicipios, blocoMapeamento, perfilNoMapeamento } from "./pessoas.js";
import { htmlEdicao, carregarContextos } from "./edicoes.js";
import { htmlEditora, carregarLogos } from "./editoras.js";
import { htmlLugar } from "./lugares.js";
import { ligarUfsc } from "./municipio.js";
import { perfisDoMapeamento } from "./mapeamento-perfil.js";
import { perfilDeCadastro } from "./cadastro-perfil.js";
import { montarCapas3D } from "./capas-3d.js";

// { html, desenhar? } de um perfil dos prêmios; html nulo se a base de prêmios não tem o registro.
export async function htmlDoPerfil(tipo, chave, { D, midiaPorId }) {
  if (tipo === "pessoa") return { html: htmlPerfil(chave, { D, midiaPorId }) };
  if (tipo === "obra") return { html: htmlObra(chave, { D, capas: await carregarCapas() }) };
  if (tipo === "editora") return htmlEditora(chave, { D, linhas: D.participacao, logos: await carregarLogos() });
  if (tipo === "edicao") {
    const [premio, ano] = chave.split("/");
    return htmlEdicao(premio, +ano, { D, linhas: D.participacao, contexto: (await carregarContextos())[`${premio}|${ano}`] });
  }
  return htmlLugar(tipo, chave, { D, linhas: M.filtrar(D.participacao, M.filtroDeTexto(null, D.anos, CATEGORIAS, PREMIOS, [...PREMIOS])) });
}

let dados = null;
const lerDados = () => (dados ??= carregarDados("/").then((D) => {
  D.participacao = M.expandir(D);
  definirDados(D);
  return { D, midiaPorId: new Map((D.midia ?? []).map((m) => [m.pessoa_id, m])) };
}).catch((e) => { dados = null; throw e; })); // sem rede agora: a próxima abertura tenta de novo
const mapas = {};
const lerMapa = (m) => (mapas[m] ??= fetch(`/mapeamento/${m}.json`).then((r) => { if (!r.ok) throw new Error(`mapeamento ${m}: HTTP ${r.status}`); return r.json(); })
  .then((MP) => perfisDoMapeamento(MP, m)).catch((e) => { delete mapas[m]; throw e; }));

let dlg = null, vez = 0, base = "";
const absoluto = (href) => new URL(href, base);
function montar() {
  dlg = Object.assign(document.createElement("dialog"), { className: "perfil" });
  dlg.dataset.perfil = "";
  dlg.innerHTML = `<form method="dialog"><button class="fechar" aria-label="Fechar perfil">×</button></form><div></div>`;
  document.body.append(dlg);
  fecharPerfilAoClicarFora(dlg);
  montarCapas3D(dlg.lastElementChild);
  dlg.addEventListener("close", () => { if (dlg.open) return; /* o aviso chega depois: outro perfil já abriu */ vez++; dlg.lastElementChild.replaceChildren(); }); // o que ainda chegar não escreve; ids não se repetem na página
  dlg.addEventListener("click", async (e) => {
    const pessoa = e.target.closest("[data-pessoa]");
    if (pessoa) return abrirPerfil(new URL(`/premios.html#/pessoa/${pessoa.dataset.pessoa}`, location.origin));
    const a = e.target.closest("a"), href = a?.getAttribute("href") ?? a?.getAttributeNS("http://www.w3.org/1999/xlink", "href"); // o mapa usa <a> no SVG
    if (!href || a.target === "_blank" || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const destino = absoluto(href);
    if (a.dataset.copiar != null) {
      try { await navigator.clipboard.writeText(destino.href); a.textContent = "Link copiado"; } catch { a.textContent = destino.href; }
    } else if (destino.origin === location.origin && M.rotaDePerfil(destino) && !M.mesmoPerfil(M.rotaDePerfil(destino), M.rotaDePerfil(new URL(base)))) abrirPerfil(destino);
    else { dlg.close(); location.assign(destino.href); }
  });
}

// url: endereço de um perfil (M.rotaDePerfil). O endereço da página não muda.
export async function abrirPerfil(url) {
  const rota = M.rotaDePerfil(url), { pagina, mapa, tipo, chave } = rota, endereco = new URL(M.enderecoDePerfil(rota), location.origin);
  // Os painéis têm rota própria: na página deles, o perfil abre pelo endereço, como sempre. A de Editoras não tem.
  if (pagina !== "editoras" && location.pathname.replace(/\.html$/, "") === `/${pagina}`) { dlg?.close(); location.hash = endereco.hash; return; }
  if (!dlg) montar();
  const minha = ++vez, atual = () => minha === vez, corpo = dlg.lastElementChild;
  const aviso = (titulo, texto = "") => { corpo.innerHTML = `<header class="perfil-cab simples"><h2>${titulo}</h2>${texto}</header>`; dlg.setAttribute("aria-label", titulo); };
  aviso("Carregando…");
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
  try {
    const r = pagina === "premios" ? await htmlDoPerfil(tipo, chave, await lerDados()) : pagina === "mapeamento" ? { html: (await lerMapa(mapa))(tipo, chave) }
      : tipo === "bau" ? { html: await (await import("./bau-autores.js")).htmlAutor(chave) } : await perfilDeCadastro(pagina, chave);
    const la = !r?.html && pagina === "premios" ? await perfilNoMapeamento(tipo, chave) : null; // quem só está no mapeamento
    if (!atual()) return;
    if (la) return abrirPerfil(new URL(la, location.origin));
    if (!r?.html) return aviso("Perfil não encontrado");
    base = endereco.href;
    corpo.innerHTML = r.html;
    for (const a of corpo.querySelectorAll("a[href]")) a.href = absoluto(a.getAttribute("href")).href; // nova aba e "copiar endereço" levam à página certa
    dlg.setAttribute("aria-label", corpo.querySelector("h2").textContent);
    if (tipo === "pessoa") ligarUfsc(corpo, chave);
    if (tipo !== "bau") ligarBau(corpo, tipo, chave);
    Promise.resolve(r.ligar?.(corpo)).catch((e) => console.error(e));
    if (pagina === "premios") {
      ligarMunicipios(corpo);
      if (["pessoa", "obra", "editora"].includes(tipo)) blocoMapeamento(corpo, tipo, chave);
      if (r.desenhar) carregarGraficos().then(() => { if (atual()) r.desenhar(); }).catch((e) => console.error(e)); // sem a biblioteca, ficam os números e as listas
    }
  } catch (e) {
    console.error(e);
    if (atual()) aviso("O perfil não carregou", "<p>Confira a conexão, feche esta janela e busque de novo.</p>");
  }
}
