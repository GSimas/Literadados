// Perfis do Cenário de Florianópolis (RF-34, D40), à parte de mapeamento.js para abrir também na janela de qualquer página (RF-44, D60).
import * as M from "./metricas.js";
import { esc, ROT_RACA, linkMunicipio } from "./ui.js";

export const TIPO_LIV = { geral: "Livraria", sebo: "Sebo", especializada: "Livraria especializada", cafe_livraria: "Café-livraria", online: "Livraria on-line" };
export const TIPO_ED = { comercial: "Comercial", universitaria: "Universitária", independente: "Independente", artesanal: "Artesanal" };
export const SIT = { ativa: "Ativa", encerrada: "Encerrada", incerta: "Situação incerta" };
export const LOCAL = { livraria: "Numa livraria", biblioteca: "Numa biblioteca", cafe: "Num café", espaco_publico: "Em espaço público", casa: "Em casa (sem endereço publicado)", online: "On-line", nao_informado: "Local não informado na fonte" };
export const data = (d) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString("pt-BR") : "–");
export const fonte = (u, rot = "fonte") => (u ? `<a href="${esc(u)}" rel="noopener" target="_blank">${rot}</a>` : "");
export const selo = (x, gerado_em) => (M.aConferir(x, gerado_em) ? ' <span class="selo-conferir" title="Verificado há mais de 12 meses">a conferir</span>' : "");
const porId = (lista) => new Map((lista ?? []).map((x) => [x.id, x]));
const osm = (x) => (x.lat != null ? ` <a href="https://www.openstreetmap.org/?mlat=${x.lat}&mlon=${x.lon}#map=18/${x.lat}/${x.lon}" rel="noopener" target="_blank">ver no OpenStreetMap</a>` : "");

// MP: mapeamento/<código>.json; MUN: o código. Devolve (tipo, id) → HTML do perfil, ou null.
export function perfisDoMapeamento(MP, MUN) {
  // Todas as pessoas autoras dos livros da editora, uma vez cada (CA-29.1).
  const autoresDe = (obras) => { const a = [...new Map(obras.flatMap((o) => (o.autoria ?? []).filter((x) => x[2] === "autor").map((x) => [x[0], x[1]])))].sort((x, y) => x[1].localeCompare(y[1], "pt-BR"));
    return a.length ? `<h3>Autoras e autores publicados (${a.length})</h3><p class="chips">${a.map(([i, n]) => `<a class="chip-link" href="#/pessoa/${esc(i)}">${esc(n)}</a>`).join("")}</p>` : ""; };
  const LIV = porId(MP?.livrarias), CLU = porId(MP?.clubes), PES = porId(MP?.pessoas), OBR = porId(MP?.obras), EDI = porId(MP?.editoras);
  const rodapeRegistro = (x) => `<p class="muted pequeno">Fonte: ${fonte(x.fonte, "página consultada")} · conferido em ${data(x.verificado_em)}${selo(x, MP.gerado_em)}</p>`;
  return (tipo, id) => {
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
        <div class="perfil-lugar">${autoresDe(obras)}<h3>Obras no cadastro</h3><ul>${obras.map((o) => `<li><a href="#/obra/${o.id}">${esc(o.titulo)}</a></li>`).join("") || "<li class='muted'>Nenhuma ainda.</li>"}</ul>
        ${e.nos_premios ? `<p><a class="botao" href="premios.html#/editora/${esc(id)}">Nos prêmios →</a></p>` : ""}${rodapeRegistro(e)}</div>`; }
    // Pessoa ou editora de fora da cidade que está na base por um livro ligado a ela: nome e livros.
    const deles = tipo === "pessoa" ? MP.obras.filter((o) => (o.autoria ?? []).some((a) => a[0] === id)) : tipo === "editora" ? MP.obras.filter((o) => o.editora_id === id) : [];
    if (deles.length) {
      return `<header class="perfil-cab simples"><p class="sobretitulo">${tipo === "pessoa" ? "Autora ou autor" : "Editora"} de livro ligado a ${linkMunicipio(MUN, MP.nome)}</p>
        <h2 id="perfil-nome">${esc(tipo === "pessoa" ? deles[0].autoria.find((a) => a[0] === id)[1] : deles[0].editora)}</h2></header>
        <div class="perfil-lugar">${tipo === "editora" ? autoresDe(deles) : ""}<h3>Obras no cadastro</h3><ul>${deles.map((o) => `<li><a href="#/obra/${o.id}">${esc(o.titulo)}</a>${o.ano_publicacao ? ` (${o.ano_publicacao})` : ""}</li>`).join("")}</ul></div>`; }
    return null;
  };
}
