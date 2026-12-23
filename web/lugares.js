// Perfis de estados e regiões (RF-22, D23): #/uf/<UF> e #/regiao/<Região>, no mesmo <dialog> dos perfis de pessoas.
// Números de metricas.perfilLugar (testada) sobre o recorte completo de autores; gráficos desenhados depois de o diálogo abrir.
import * as M from "./metricas.js";
import { esc, fmt, fmtPct, css, largura, estilo, desenhar, tabela, astGenero, nPequeno, nomesPremios, cartaoKpi } from "./ui.js";
import { htmlIndicadores, ligarIndicadores, mapaBrasil, blocoUfscEstado } from "./municipio.js";

const ehBR = (u) => u.uf !== "EX";

// tipo: "uf" ou "regiao"; chave: sigla da UF ou nome da região. Devolve { html, desenhar } ou null.
// Bloco de leitura do perfil de lugar (CA-32.6): os mesmos números, tabela e gráficos da janela de município.
let leituraJ = null;
async function blocoLeitura() {
  const el = document.getElementById("lugar-leitura");
  if (!el) return;
  leituraJ ??= fetch("/leitura.json").then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const J = await leituraJ;
  if (!J) return;
  const t = el.dataset.tipo === "uf" ? J.territorios.find((x) => x.tipo === "uf" && x.sigla === el.dataset.territorio)
    : J.territorios.find((x) => x.tipo === "regiao" && x.nome === el.dataset.territorio);
  if (!t) return;
  const linhas = M.expandirLeitura(J), html = htmlIndicadores(J, linhas, t.codigo);
  if (!html) return;
  const link = el.dataset.tipo === "uf" ? `leitura.html?t=${t.codigo}` : "leitura.html";
  el.innerHTML = `<h3>Leitura e acesso ao livro</h3><div class="mun-leitura">${html}</div><p><a class="chip-link" href="${link}">Ver no módulo Leitura, com os municípios</a></p>`;
  await ligarIndicadores(el, J, linhas, t.codigo);
}

export function htmlLugar(tipo, chave, { D, linhas }) {
  const ufs = D.ufs.filter(ehBR);
  const uf = tipo === "uf" ? ufs.find((u) => u.uf === chave) : null;
  const ufsDoLugar = uf ? [uf] : ufs.filter((u) => u.regiao === chave);
  if (!ufsDoLugar.length) return null;
  const siglas = new Set(ufsDoLugar.map((u) => u.uf));
  const pred = (l) => siglas.has(l.uf_nascimento);
  const p = M.perfilLugar(linhas, pred);
  const pop = ufsDoLugar.reduce((s, u) => s + (u.populacao_2022 ?? 0), 0), popBR = ufs.reduce((s, u) => s + (u.populacao_2022 ?? 0), 0);
  const porMilhao = pop ? (p.pessoas / pop) * 1e6 : null, mediaBR = popBR ? (p.pessoasBR / popBR) * 1e6 : null;
  const pessoas = M.resumoPessoas(linhas.filter(pred), D.pessoas)
    .sort((a, b) => b.vitorias - a.vitorias || b.premios - a.premios || b.participacoes - a.participacoes || a.nome.localeCompare(b.nome, "pt-BR"));
  const nome = uf ? uf.nome : chave;
  const comparacao = porMilhao == null || mediaBR == null ? "" : porMilhao > mediaBR * 1.1 ? "acima" : porMilhao < mediaBR * 0.9 ? "abaixo" : "perto";

  const html = `<article class="lugar">
    <header class="perfil-cab lugar-cab">
      <div class="lugar-mapa" id="lugar-mapa"></div>
      <div>
        <p class="sobretitulo">${uf ? `Estado · <a href="#/regiao/${encodeURIComponent(uf.regiao)}">${esc(uf.regiao)}</a>` : `Região · ${ufsDoLugar.length} UFs`}</p>
        <h2 id="perfil-nome">${esc(nome)}</h2>
        <p>${p.pessoas ? `<b>${fmt(p.pessoas)} pessoas-autoras</b> nasceram ${uf ? "neste estado" : "nesta região"}: ${fmtPct(p.parcela)} das ${fmt(p.pessoasBR)} com UF de nascimento conhecida no Brasil.`
          : `Nenhuma pessoa-autora do recorte tem UF de nascimento ${uf ? "neste estado" : "nesta região"}.`}</p>
        <p class="muted pequeno">${D.premios?.length > 1 ? `Todos os prêmios da base (${esc(nomesPremios())}), cada pessoa contada uma vez` : esc(nomesPremios())}; série completa (${D.anos[0]}–${D.anos[1]}), todas as categorias, só autores. População: Censo 2022.</p>
        <div class="links-externos">${uf && p.pessoas ? `<a href="/estados/${esc(uf.uf)}/">Página permanente</a>` : ""}<a href="#/${tipo}/${encodeURIComponent(chave)}" data-copiar>Link deste perfil</a></div>
      </div>
    </header>
    <div class="lugar-corpo">
      <div class="kpis">
        ${cartaoKpi("Pessoas-autoras", fmt(p.pessoas), `${fmtPct(p.parcela)} do Brasil`)}
        ${cartaoKpi("Indicações", fmt(p.indicacoes), "obras na lista com autoria daqui")}
        ${cartaoKpi("Premiadas", fmt(p.premiadas), `pessoas; ${fmt(p.vencedoras)} venceram (1º lugar)`)}
        ${cartaoKpi("Mulheres", fmtPct(p.pctMulheres) + astGenero(p.generoAtribuido), `${fmt(p.mulheres)} de ${fmt(p.pessoas)}${nPequeno(p.pessoas)}`)}
        ${cartaoKpi("Pessoas negras", p.pessoas ? `≥ ${fmtPct(p.pctNegrasPiso)}` : "–", `pelo menos ${fmt(p.negras)}; piso por autodeclaração`)}
        ${cartaoKpi("Por milhão de hab.", fmt(porMilhao, 1), `média do Brasil: ${fmt(mediaBR, 1)}${comparacao ? ` (${comparacao} da média)` : ""}`)}
      </div>
      <section><h3>Parcela das participações na lista, por edição</h3><div class="grafico" id="lugar-anos"></div>
        <p class="muted pequeno">Participações de pessoas nascidas ${uf ? "no estado" : "na região"} sobre as participações com UF conhecida no Brasil. Passe o mouse para ver o n.</p>
        <details><summary>Ver em tabela</summary><div id="t-lugar-anos"></div></details></section>
      <section><h3>Parcela por categoria</h3><div class="grafico" id="lugar-cats"></div>
        <details><summary>Ver em tabela</summary><div id="t-lugar-cats"></div></details></section>
      ${uf ? "" : `<section><h3>Pessoas-autoras por estado</h3><div class="grafico" id="lugar-ufs"></div>
        <p class="chips">${ufsDoLugar.map((u) => `<a class="chip-link" href="#/uf/${u.uf}">${esc(u.nome)}</a>`).join("")}</p></section>`}
      <section id="lugar-leitura" data-territorio="${uf ? esc(uf.uf) : esc(chave)}" data-tipo="${uf ? "uf" : "regiao"}"></section>
      ${uf ? `<div id="lugar-ufsc" hidden></div>` : ""}
      <section><h3>Quem nasceu ${uf ? "aqui" : "na região"} (${fmt(pessoas.length)})</h3>
        <p class="chips">${pessoas.map((x) => `<button type="button" class="link-pessoa" data-pessoa="${esc(x.id)}">${esc(x.nome)}${x.vitorias ? " <span aria-hidden='true'>★</span>" : ""}</button>`).join("") || "<span class='muted'>Ninguém no recorte.</span>"}</p></section>
    </div>
  </article>`;

  const desenharTudo = () => {
    blocoLeitura();
    const elUfsc = document.getElementById("lugar-ufsc");
    if (elUfsc) blocoUfscEstado(uf.uf).then((h) => { if (h) elUfsc.outerHTML = h; });
    const corpo = document.querySelector(".lugar-corpo");
    const w = (id) => largura(document.getElementById(id));
    // Mini-mapa: o lugar em destaque; as demais UFs levam aos próprios perfis.
    const elMapa = document.getElementById("lugar-mapa");
    if (elMapa) mapaBrasil([...siglas], (s) => ufs.find((u) => u.uf === s)?.nome ?? s, nome).then((f) => elMapa.replaceChildren(f)).catch((e) => console.error(e));
    if (!corpo || !p.pessoas) return;
    const cor = css("--s1"), colunas = [{ rot: "Participações daqui", k: "n", num: true }, { rot: "Total com UF conhecida", k: "total", num: true }, { rot: "Parcela", f: (d) => fmtPct(d.pct), num: true }];
    tabela(document.getElementById("t-lugar-anos"), p.porAno, [{ rot: "Edição", k: "ano" }, ...colunas]);
    tabela(document.getElementById("t-lugar-cats"), p.porCategoria, [{ rot: "Categoria", k: "categoria" }, ...colunas]);
    desenhar(document.getElementById("lugar-anos"), Plot.plot({
      width: w("lugar-anos"), height: 230, marginLeft: 44, style: estilo(), ariaLabel: `Parcela de ${nome} por edição`,
      x: { label: null, tickFormat: "d", ticks: 8 }, y: { label: "% das participações", grid: true, domain: [0, Math.max(10, d3.max(p.porAno, (d) => d.pct) * 1.15)] },
      marks: [
        Plot.areaY(p.porAno, { x: "ano", y: "pct", fill: cor, fillOpacity: 0.12, curve: "monotone-x" }),
        Plot.lineY(p.porAno, { x: "ano", y: "pct", stroke: cor, strokeWidth: 2, curve: "monotone-x" }),
        Plot.dot(p.porAno, { x: "ano", y: "pct", fill: cor, r: 3.5, tip: { format: { y: (v) => fmtPct(v), x: (v) => String(v) } },
          channels: { n: "n", Total: (d) => `${d.total}${nPequeno(d.total)}` } }),
        Plot.ruleY([p.parcela], { stroke: css("--tinta-2"), strokeDasharray: "3 3" }),
        Plot.text([p.parcela], { x: d3.max(p.porAno, (d) => d.ano), y: (d) => d, text: () => `média ${fmtPct(p.parcela)}`, dy: -7, textAnchor: "end", fill: css("--tinta-2"), fontSize: 11 }),
      ],
    }));
    desenhar(document.getElementById("lugar-cats"), Plot.plot({
      width: w("lugar-cats"), height: 36 + p.porCategoria.length * 30, marginLeft: 130, style: estilo(), ariaLabel: `Parcela de ${nome} por categoria`,
      x: { label: "% das participações", grid: true }, y: { label: null, domain: p.porCategoria.map((d) => d.categoria) },
      marks: [Plot.barX(p.porCategoria, { y: "categoria", x: "pct", fill: cor, rx: 3, insetTop: 3, insetBottom: 3,
        tip: { format: { x: (v) => fmtPct(v) } }, channels: { n: "n", Total: (d) => `${d.total}${nPequeno(d.total)}` } })],
    }));
    const elUfs = document.getElementById("lugar-ufs");
    if (elUfs) {
      const dados = M.porUF(linhas, D.ufs).filter((d) => siglas.has(d.uf)).sort((a, b) => b.pessoas - a.pessoas);
      desenhar(elUfs, Plot.plot({
        width: w("lugar-ufs"), height: 36 + dados.length * 30, marginLeft: 150, style: estilo(), ariaLabel: `Pessoas-autoras por UF em ${nome}`,
        x: { label: "pessoas-autoras", grid: true }, y: { label: null, domain: dados.map((d) => d.nome) },
        marks: [Plot.barX(dados, { y: "nome", x: "pessoas", fill: cor, rx: 3, insetTop: 3, insetBottom: 3, tip: true,
          channels: { "Por milhão": (d) => fmt(d.porMilhao, 1) } })],
      }));
    }
  };
  return { html, desenhar: desenharTudo };
}

