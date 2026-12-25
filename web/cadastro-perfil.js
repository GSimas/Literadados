// Perfis dos módulos de cadastro (evento, concurso, clube, livraria, editora sem prêmio e estado em Leitura), à parte dos painéis:
// o mesmo HTML serve à página do módulo e à janela que abre em qualquer página (RF-44, D60). Cada `de…(J)` recebe o JSON do módulo.
import * as M from "./metricas.js";
import { esc, fmt, css, largura, estilo, desenhar, carregarGraficos, linkMunicipio } from "./ui.js";
import { htmlIndicadores, ligarIndicadores, mapaBrasil, blocoUfscEstado } from "./municipio.js";

// ---------- eventos (CA-35.6) ----------
export function deEventos(J) {
  const HOJE = new Date().toLocaleDateString("sv"); // AAAA-MM-DD, data local do navegador (DB-10)
  const EV = new Map((J?.eventos ?? []).map((e) => [e.id, e]));
  const SIT_ROT = { ...M.SITUACOES_EVENTO, a_conferir: "Prevista, a conferir" };
  const dataBR = (s) => new Date(`${s}T12:00:00`).toLocaleDateString("pt-BR", { day: "numeric", month: "short" });
  const periodo = (e) => (e.inicio === e.fim ? dataBR(e.inicio) : `${dataBR(e.inicio)} a ${dataBR(e.fim)}`) + ` de ${e.fim.slice(0, 4)}`;
  const cidade = (c) => (J.municipios[c] ? `${J.municipios[c][0]} (${J.municipios[c][1]})` : c);
  const cidadeLink = (c) => linkMunicipio(J.municipios[c] && c, cidade(c));
  const link = (u, t) => (u ? `<a href="${esc(u)}" rel="noopener" target="_blank">${t}</a>` : "");
  function perfil(id) {
    const ev = EV.get(id);
    if (!ev) return null;
    const eds = J.edicoes.filter((e) => e.evento === id).sort((a, b) => b.inicio.localeCompare(a.inicio));
    const hom = (e) => J.homenageados.filter((h) => h.evento === id && h.inicio === e.inicio)
      .map((h) => (h.pessoa_id ? `<a href="premios.html#/pessoa/${esc(h.pessoa_id)}">${esc(h.nome)}</a>` : esc(h.nome))).join(", ");
    const linhas = eds.map((e) => `<tr><td>${esc(e.numero ? `${e.numero}ª` : "")}</td><td>${esc(periodo(e))}</td><td>${cidadeLink(e.municipio)}${e.local ? ` · ${esc(e.local)}` : ""}</td>
      <td>${esc(e.tema ?? "")}${hom(e) ? `<br><span class="muted pequeno">Homenagem: ${hom(e)}</span>` : ""}</td>
      <td>${esc(SIT_ROT[M.situacaoEvento(e, HOJE)])}${e.formato && e.formato !== "presencial" ? ` · ${esc(e.formato)}` : ""}</td>
      <td class="num">${e.publico ? `${fmt(e.publico)} ${link(e.publico_fonte, "(fonte)")}` : ""}</td><td>${link(e.fonte, "fonte")}</td></tr>`).join("");
    return `<header class="perfil-cab simples"><p class="sobretitulo">${esc(M.TIPOS_EVENTO[ev.tipo])} · ${cidadeLink(ev.municipio)}</p><h2 id="perfil-nome">${esc(ev.nome)}</h2>
      <p>${ev.organizador ? `Organização: ${esc(ev.organizador)} · ` : ""}${ev.ano_inicio ? `desde ${ev.ano_inicio} · ` : ""}${fmt(eds.length)} edição(ões) no cadastro
      ${ev.site ? ` · ${link(ev.site, "site")}` : ""}</p></header>
      <div class="perfil-lugar"><div class="grafico" id="g-evento-linha"></div>
      <div class="tabela-exportavel"><div class="rolagem"><table class="tabela"><thead><tr><th scope="col">Edição</th><th scope="col">Datas</th><th scope="col">Onde</th>
      <th scope="col">Tema e homenagem</th><th scope="col">Situação</th><th class="num" scope="col">Público</th><th scope="col">Fonte</th></tr></thead><tbody>${linhas}</tbody></table></div></div>
      <p class="muted pequeno">Fonte do cadastro: ${link(ev.fonte, "página consultada")} · conferido em ${new Date(`${ev.verificado_em}T12:00:00`).toLocaleDateString("pt-BR")}.</p></div>`;
  }
  async function linhaDoTempo(id) {
    const el = document.getElementById("g-evento-linha");
    const eds = J.edicoes.filter((e) => e.evento === id).map((e) => ({ ...e, ano: +e.inicio.slice(0, 4), sit: SIT_ROT[M.situacaoEvento(e, HOJE)] }));
    if (!el || eds.length < 2) return;
    await carregarGraficos();
    // Eixo de anos inteiros (sem rótulos repetidos quando há poucas edições), no máximo ~12 rótulos.
    const [a0, a1] = d3.extent(eds, (e) => e.ano), passo = Math.max(1, Math.ceil((a1 - a0 + 1) / 12));
    desenhar(el, Plot.plot({ ...estilo(), width: largura(el), height: 120, marginLeft: 24, marginRight: 24,
      x: { label: null, tickFormat: "d", domain: [a0 - 0.5, a1 + 0.5], ticks: d3.range(a0, a1 + 1, passo) }, y: { axis: null },
      color: { legend: true, domain: Object.values(SIT_ROT) },
      marks: [Plot.ruleY([0], { stroke: css("--borda") }), Plot.dot(eds, { x: "ano", y: () => 0, r: 6, fill: "sit", tip: true, title: (e) => `${e.ano}: ${periodo(e)}\n${e.sit}` })] }));
  }
  return { EV, SIT_ROT, dataBR, periodo, cidade, cidadeLink, perfil, linhaDoTempo };
}

// ---------- concursos (CA-43.8) ----------
let lembretes = null; // "concurso|fim" → [nome, edição], dos concursos já carregados
export function deConcursos(J) {
  const HOJE = M.hojeBrasilia();
  const CON = new Map((J?.concursos ?? []).map((c) => [c.id, c]));
  const NI = "não informado";
  const data = (s, op = { day: "numeric", month: "short", year: "numeric" }) => new Date(`${s}T12:00:00`).toLocaleDateString("pt-BR", op);
  const reais = (v) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: v % 1 ? 2 : 0 });
  const link = (u, t, classe = "") => `<a href="${esc(u)}"${classe ? ` class="${classe}"` : ""} rel="noopener" target="_blank">${t}</a>`;
  const lugar = (c) => (J.lugares[c] ? `${J.lugares[c][0]} (${J.lugares[c][1]})` : c);
  const sit = (e) => M.situacaoConcurso(e, HOJE);
  const generos = (e) => (e.generos ?? []).map((g) => M.GENEROS_CONCURSO[g]).join(", ") || `Gênero ${NI}`;
  const taxa = (e) => (e.taxa == null ? "Taxa não informada" : e.taxa === 0 ? "Gratuito" : `Taxa de ${reais(e.taxa)}`);
  const premio = (e) => (e.dinheiro == null ? `Prêmio: ${NI}` : !e.dinheiro ? "Sem prêmio em dinheiro" : e.premio_maior ? `Prêmio de até ${reais(e.premio_maior)}` : "Prêmio em dinheiro");
  const idade = (e) => (e.idade_min && e.idade_max ? `de ${e.idade_min} a ${e.idade_max} anos` : e.idade_min ? `a partir de ${e.idade_min} anos` : e.idade_max ? `até ${e.idade_max} anos` : NI);
  const nome = (e) => `${e.numero ? `${e.numero}º ` : ""}${CON.get(e.concurso).nome}`;
  const faltam = (e) => { const d = M.diasAte(e.fim, HOJE); return d === 0 ? "último dia" : d === 1 ? "falta 1 dia" : `faltam ${fmt(d)} dias`; };
  const lembrete = (e) => `<button class="link-pessoa" type="button" data-ics="${esc(`${e.concurso}|${e.fim}`)}" aria-label="Baixar lembrete do prazo de ${esc(CON.get(e.concurso).nome)}">Lembrete</button>`;
  function perfil(id) {
    const c = CON.get(id);
    if (!c) return null;
    const eds = J.edicoes.filter((e) => e.concurso === id).sort((a, b) => b.fim.localeCompare(a.fim));
    const quem = (e) => e.quem_pode ?? (e.territorio ? e.territorio.map(lugar).join(", ") : NI);
    const linha = (r, v) => `<tr><th scope="row">${r}</th><td>${v}</td></tr>`;
    const edicao = (e) => `<section class="cl-edicao"><h3>${e.numero ? `${e.numero}ª edição, inscrições` : "Inscrições"} ${e.inicio ? `de ${data(e.inicio)} a ${data(e.fim)}` : `até ${data(e.fim)}`}</h3>
      <p><b>${M.SITUACOES_CONCURSO[sit(e)]}</b>${sit(e) === "aberta" ? ` · ${faltam(e)}` : ""}${e.prorrogado ? " · prazo prorrogado" : ""}</p>
      <div class="rolagem"><table class="tabela"><tbody>${linha("Gêneros", esc(generos(e)))}${linha("Quem pode", esc(quem(e)))}${linha("Idade", idade(e))}${e.publico ? linha("Reservado a", esc(e.publico)) : ""}
      ${linha("Obras", { inedita: "inéditas", publicada: "publicadas", ambas: "inéditas ou publicadas" }[e.obras] ?? NI)}${linha("Taxa", e.taxa == null ? NI : e.taxa ? reais(e.taxa) : "gratuito")}
      ${linha("Prêmio", e.dinheiro == null ? NI : e.dinheiro ? `em dinheiro${e.premio_maior ? `, até ${reais(e.premio_maior)}` : ""}` : "sem prêmio em dinheiro")}${linha("Publicação dos textos", e.publicacao == null ? NI : e.publicacao ? "prevista" : "não prevista")}
      ${linha("Inscrição", e.forma ? e.forma.map((f) => M.FORMAS_CONCURSO[f]).join(", ") : NI)}</tbody></table></div>
      <p class="links-externos">${e.edital ? link(e.edital, "Edital", "chip-link") : ""}${e.resultado ? link(e.resultado, "Resultado", "chip-link") : ""}${link(e.fonte, "Fonte", "chip-link")}${/^(aberta|abre)$/.test(sit(e)) ? lembrete(e) : ""}</p>
      <p class="muted pequeno">Conferido em ${data(e.verificado_em)}. Prazo e regras podem mudar: confira o edital antes de se inscrever.</p></section>`;
    return `<header class="perfil-cab simples"><p class="sobretitulo">${esc(M.TIPOS_ORGANIZADOR[c.tipo_organizador])} · ${linkMunicipio(c.municipio, lugar(c.municipio))}</p><h2 id="perfil-nome">${esc(c.nome)}</h2>
      <p>Organização: ${esc(c.organizador)}${c.ano_inicio ? ` · desde ${c.ano_inicio}` : ""}${c.site ? ` · ${link(c.site, "site")}` : ""}${c.premio_id ? ` · <a href="/premios/${esc(c.premio_id)}/">edições no módulo Prêmios</a>` : ""}</p></header>
      <div class="perfil-lugar">${eds.map(edicao).join("")}</div>`;
  }
  if (!lembretes) document.addEventListener("click", baixarLembrete);
  lembretes = new Map((J?.edicoes ?? []).map((e) => [`${e.concurso}|${e.fim}`, [CON.get(e.concurso).nome, e]]));
  return { CON, NI, data, reais, link, lugar, sit, generos, taxa, premio, nome, faltam, lembrete, perfil };
}
// Lembrete (CA-43.9): arquivo gerado aqui mesmo, nada é enviado.
function baixarLembrete(ev) {
  const [nome, e] = lembretes.get(ev.target.closest("[data-ics]")?.dataset.ics) ?? [];
  if (!e) return;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([M.icsConcurso(nome, e, `${location.origin}/concursos.html#/concurso/${e.concurso}`)], { type: "text/calendar" }));
  a.download = `prazo-${e.concurso}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------- clubes (CA-45.8) ----------
export function deClubes(J) {
  const HOJE = M.hojeBrasilia(), NI = "não informado";
  const CLU = new Map((J?.clubes ?? []).map((c) => [c.id, c]));
  const data = (s) => new Date(`${s}T12:00:00`).toLocaleDateString("pt-BR", { day: "numeric", month: "short", year: "numeric" });
  const link = (u, t, classe = "") => `<a href="${esc(u)}"${classe ? ` class="${classe}"` : ""} rel="noopener" target="_blank">${t}</a>`;
  const cidade = (m) => (m ? `${J.lugares[m][0]} (${J.lugares[m][1]})` : "Sem cidade informada");
  const onde = (c) => [c.local_nome ?? M.LOCAIS_CLUBE[c.local_tipo], c.bairro].filter(Boolean).join(", ");
  // Conferido há mais de um ano (CA-45.12): conta a partir de hoje, sem novo build.
  const antigo = (c) => (M.aConferir(c, HOJE) ? ' <span class="selo-conferir">conferido há mais de um ano</span>' : "");
  const encontro = (c) => (!c.ultimo_encontro ? NI : `${data(c.ultimo_encontro)}${c.ultimo_encontro > c.verificado_em ? " (anunciado)" : ""}`);

  // Sem canal próprio do clube, o link é a página onde ele foi anunciado: o rótulo não promete inscrição.
  const canal = (c) => link(c.link, c.link === c.fonte ? "Onde foi anunciado" : "Canal para entrar", "chip-link");
  function perfil(id) {
    const c = CLU.get(id);
    if (!c) return null;
    const linha = (r, v) => `<tr><th scope="row">${r}</th><td>${v}</td></tr>`;
    const local = c.livraria_id ? `<a href="livrarias.html#/livraria/${esc(c.livraria_id)}">${esc(c.local_nome)}</a>${c.bairro ? `, ${esc(c.bairro)}` : ""}` : esc(onde(c));
    return `<header class="perfil-cab simples"><p class="sobretitulo">${M.FORMATOS_CLUBE[c.formato]} · ${c.municipio ? linkMunicipio(c.municipio, cidade(c.municipio)) : cidade()}</p><h2 id="perfil-nome">${esc(c.nome)}</h2>
      <p>${{ ativa: "Ativo", incerta: "Sem prova recente de encontro", encerrada: `Encerrado${c.encerrado_em ? ` em ${data(c.encerrado_em)}` : ""}` }[c.situacao]} · Organização: ${esc(c.organizacao)}</p></header>
      <div class="perfil-lugar cl-edicao"><div class="rolagem"><table class="tabela"><tbody>${linha("Quando se reúne", esc(c.periodicidade ?? NI))}${linha("O que lê", esc(c.foco ?? NI))}${linha("Para quem", esc(c.publico ?? NI))}
      ${linha("Aceita gente nova", c.aberto == null ? NI : c.aberto ? "sim" : "não")}${linha("Custo", c.gratuito == null ? NI : M.custoClube(c).toLowerCase())}${linha("Como entrar", esc(c.como_entrar ?? NI))}${linha("Onde", local)}
      ${linha(c.ultimo_encontro > c.verificado_em ? "Encontro anunciado" : "Último encontro comprovado", c.ultimo_encontro ? data(c.ultimo_encontro) : encontro(c))}</tbody></table></div>
      <p class="links-externos">${canal(c)}${c.link === c.fonte ? "" : link(c.fonte, "Fonte", "chip-link")}${J.cenario.includes(c.municipio) ? `<a class="chip-link" href="mapeamento.html#/clube/${esc(c.id)}">Ver no Cenário de ${esc(J.lugares[c.municipio][0])}</a>` : ""}</p>
      <p class="muted pequeno">Conferido em ${data(c.verificado_em)}${antigo(c)}. Data e lugar mudam: confirme no canal do clube antes de ir.</p>
      <p class="muted pequeno">Algo mudou? <a href="sobre.html?pedido=corrigir&amp;tipo=clube&amp;registro=${encodeURIComponent(c.nome)}#sugerir">Corrija pelo formulário</a>.</p></div>`;
  }
  return { CLU, data, cidade, onde, antigo, encontro, canal, perfil };
}

// ---------- livrarias (CA-40.9) ----------
export function deLivrarias(J) {
  const LIV = new Map((J?.livrarias ?? []).map((l) => [l.id, l]));
  const data = (d) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString("pt-BR") : "–");
  const link = (u, rot) => `<a href="${esc(u)}" rel="noopener" target="_blank">${rot}</a>`;
  const sitDe = (l) => M.SITUACOES_LIVRARIA[l.sit ?? "ativa"];
  function perfil(id) {
    const l = LIV.get(id);
    if (!l) return null;
    const m = J.municipios[l.mun], cen = J.cenario.includes(l.mun), conferir = M.aConferir({ verificado_em: l.ver }, J.gerado_em);
    return `<header class="perfil-cab simples"><p class="sobretitulo">${esc(M.TIPOS_LIVRARIA[l.tipo])}${l.foco ? ` · ${esc(l.foco)}` : ""} · ${l.rede ? "rede" : "independente"}</p><h2 id="perfil-nome">${esc(l.nome)}</h2>
      <p>${esc(sitDe(l))}${l.ini ? ` · ${l.sit === "encerrada" ? "aberta em" : "desde"} ${l.ini}` : ""}${l.fim ? ` · encerrada em ${l.fim}` : ""}</p></header>
      <div class="perfil-lugar"><p>${[l.end, l.bairro].filter(Boolean).map(esc).join(" · ")}${l.end || l.bairro ? " · " : ""}${linkMunicipio(l.mun, `${m.nome} (${m.uf})`)}
        ${l.lat != null ? link(`https://www.openstreetmap.org/?mlat=${l.lat}&mlon=${l.lon}#map=18/${l.lat}/${l.lon}`, "ver no OpenStreetMap") : ""}</p>
      <p>${[l.site && link(l.site, "site"), ...(l.redes ?? "").split(" ; ").filter(Boolean).map((u) => link(u, "rede social"))].filter(Boolean).join(" · ")}</p>
      ${cen ? `<p><a href="mapeamento.html#/livraria/${esc(l.id)}">Ver no Cenário de ${esc(m.nome)}</a></p>` : ""}
      ${(J.clubes?.[l.id] ?? []).map(([id, n]) => `<p>Clube do livro aqui: <a href="clubes.html#/clube/${esc(id)}">${esc(n)}</a></p>`).join("")}
      <p class="muted pequeno">Fonte: ${link(l.fonte, "página consultada")} · conferido em ${data(l.ver)}${conferir ? ' <span class="selo-conferir" title="Verificado há mais de 12 meses">a conferir</span>' : ""}</p>
      <p class="muted pequeno">Mudou de endereço ou fechou? <a href="sobre.html?pedido=corrigir&amp;tipo=livraria&amp;registro=${encodeURIComponent(l.nome)}#sugerir">Avise pelo formulário</a>.</p></div>`;
  }
  return { data, link, sitDe, perfil };
}

// ---------- estado em Leitura (CA-32.4, D38) ----------
export function deLeitura(J) {
  const UF = new Map((J?.territorios ?? []).filter((t) => t.tipo === "uf").map((t) => [t.sigla, t]));
  async function perfil(sigla, linhas = M.expandirLeitura(J)) {
    const uf = UF.get(sigla);
    if (!uf) return null;
    const { codigo: cod, nome } = uf;
    let blocoEventos = "";
    const [EVJ, CLJ, CBJ] = await Promise.all(["/eventos.json", "/concursos.json", "/clubes.json"].map((u) => fetch(u).then((r) => (r.ok ? r.json() : null)).catch(() => null)));
    if (EVJ) {
      const doLugar = EVJ.eventos.filter((e) => EVJ.municipios[e.municipio]?.[1] === sigla);
      if (doLugar.length) blocoEventos = `<section class="cartao"><p class="sobretitulo">Eventos</p><h3>Eventos literários no estado</h3>
        <ul>${doLugar.map((e) => `<li><a href="eventos.html#/evento/${esc(e.id)}">${esc(e.nome)}</a> <span class="muted">${linkMunicipio(e.municipio, EVJ.municipios[e.municipio][0])}</span></li>`).join("")}</ul></section>`;
    }
    const concursos = CLJ?.concursos.filter((c) => CLJ.lugares[c.municipio][1] === sigla) ?? [];
    if (concursos.length) blocoEventos += `<section class="cartao"><p class="sobretitulo">Concursos</p><h3>Concursos literários organizados no estado</h3>
        <ul>${concursos.map((c) => `<li><a href="concursos.html#/concurso/${esc(c.id)}">${esc(c.nome)}</a> <span class="muted">${linkMunicipio(c.municipio, CLJ.lugares[c.municipio][0])}</span></li>`).join("")}</ul>
        <p><a href="concursos.html?uf=${esc(sigla)}">Concursos em que quem mora aqui pode se inscrever</a></p></section>`;
    const clubes = CBJ?.clubes.filter((c) => c.situacao === "ativa" && CBJ.lugares[c.municipio]?.[1] === sigla) ?? [];
    if (clubes.length) blocoEventos += `<section class="cartao"><p class="sobretitulo">Clubes do livro</p><h3>Clubes do livro ativos no estado</h3>
        <ul>${clubes.map((c) => `<li><a href="clubes.html#/clube/${esc(c.id)}">${esc(c.nome)}</a> <span class="muted">${linkMunicipio(c.municipio, CBJ.lugares[c.municipio][0])}</span></li>`).join("")}</ul>
        <p><a href="clubes.html?uf=${esc(sigla)}">Ver com filtros, e os on-line</a></p></section>`;
    const html = `<header class="perfil-cab lugar-cab"><div class="lugar-mapa"></div><div><p class="sobretitulo">Estado</p><h2 id="perfil-nome">${esc(nome)}</h2>
      <p class="muted">População (Censo 2022): ${fmt(uf.populacao_2022)} · código IBGE ${esc(cod)}</p></div></header>
      <div class="perfil-lugar">${htmlIndicadores(J, linhas, cod) || `<p class="muted">Sem indicadores para este território.</p>`}
      <section class="cartao"><p class="sobretitulo">Prêmios</p><p><a class="botao" href="premios.html#/uf/${esc(sigla)}">Quem nasceu em ${esc(nome)} nos prêmios →</a></p></section>${await blocoUfscEstado(sigla)}${blocoEventos}</div>`;
    const ligar = async (raiz) => {
      const alvo = raiz.querySelector(".lugar-mapa");
      mapaBrasil([sigla], (s) => UF.get(s)?.nome ?? s, nome).then((f) => alvo.replaceChildren(f)).catch((e) => console.error(e));
      await ligarIndicadores(raiz.querySelector(".perfil-lugar"), J, linhas, cod);
    };
    return { html, ligar };
  }
  return { perfil };
}

// ---------- editora do cadastro sem indicação a prêmio (RF-38) ----------
export function deEditoras(J) {
  const fora = (u, t) => `<a class="chip-link" href="${esc(u)}" rel="noopener" target="_blank">${t}</a>`;
  function perfil(id) {
    const e = J?.editoras.find((x) => (x.id ?? x.wd) === id);
    if (!e) return null;
    const m = J.municipios[e.mun], sede = m ? linkMunicipio(e.mun, `${m[0]} (${m[1]})`) : esc(e.uf ?? "não informada");
    return `<header class="perfil-cab simples"><p class="sobretitulo">Editora${e.grupo ? ` · grupo ${esc(e.grupo)}` : ""}</p><h2 id="perfil-nome">${esc(e.nome)}</h2>
      <p>Sede: ${sede}${e.ini ? ` · fundada em ${e.ini}` : ""}${e.fim ? ` · encerrada em ${e.fim}` : ""}</p></header>
      <div class="perfil-lugar"><p>Nenhum livro desta editora está na nossa base de prêmios até agora, e por isso ainda não há pessoas autoras ligadas a ela aqui.</p>
      <p class="links-externos">${e.site ? fora(e.site, "Site") : ""}${e.wd ? fora(`https://www.wikidata.org/wiki/${e.wd}`, "Wikidata") : ""}</p>
      <p class="muted pequeno">Algo mudou? <a href="/sobre.html?pedido=corrigir&amp;tipo=editora&amp;registro=${encodeURIComponent(e.nome)}#sugerir">Corrija pelo formulário</a>.</p></div>`;
  }
  return { perfil };
}

// Janela em qualquer página: lê o JSON do módulo (uma vez) e devolve { html, ligar?(raiz) }.
const DE = { eventos: deEventos, concursos: deConcursos, clubes: deClubes, livrarias: deLivrarias, leitura: deLeitura, editoras: deEditoras }, lidos = {};
export async function perfilDeCadastro(modulo, chave) {
  lidos[modulo] ??= fetch(`/${modulo}.json`).then((r) => { if (!r.ok) throw new Error(`${modulo}.json: HTTP ${r.status}`); return r.json(); })
    .then(DE[modulo]).catch((e) => { delete lidos[modulo]; throw e; });
  const m = await lidos[modulo], r = await m.perfil(chave);
  return typeof r === "string" ? { html: r, ligar: m.linhaDoTempo && (() => m.linhaDoTempo(chave)) } : r;
}
