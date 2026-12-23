// Ações de cada mensagem da Diadorim (CA-12.21, CA-12.22, design D58): copiar, ler em voz alta, avaliar e gerar de novo.
import { $, esc, fecharAnimado, melhorarSelect } from "./ui.js";

const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const POLEGAR = '<path d="M7 10v11M15 5.9 14 10h5.8a2 2 0 0 1 1.9 2.6l-2.3 7a2 2 0 0 1-1.9 1.4H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h2.8a2 2 0 0 0 1.7-1.1L12 2a3.1 3.1 0 0 1 3 3.9Z"/>';
const ACOES = {
  copiar: ["Copiar a mensagem", svg('<rect x="9" y="9" width="12" height="12" rx="2.5"/><path d="M5 15H4.5A1.5 1.5 0 0 1 3 13.5v-9A1.5 1.5 0 0 1 4.5 3h9A1.5 1.5 0 0 1 15 4.5V5"/>')],
  ouvir: ["Ler em voz alta", svg('<path d="M11 5 6.5 9H3v6h3.5L11 19ZM15.5 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>')],
  bom: ["Boa resposta", svg(POLEGAR)],
  ruim: ["Resposta com problema", svg(`<g transform="rotate(180 12 12)">${POLEGAR}</g>`)],
  refazer: ["Gerar novamente", svg('<path d="M3 12a9 9 0 0 1 15.4-6.4L21 8M21 3v5h-5M21 12a9 9 0 0 1-15.4 6.4L3 16M3 21v-5h5"/>')],
};
const CERTO = svg('<path d="m5 12.5 4.5 4.5L19 7.5"/>'), PARAR = svg('<rect x="6" y="6" width="12" height="12" rx="2"/>');
const temVoz = () => "speechSynthesis" in window;

const rotular = (b, texto) => { b.title = texto; b.setAttribute("aria-label", texto); };
// Barra no fim da mensagem. `completa`: resposta da IA; sem ela (pergunta, avisos), só copiar e ouvir, que é o que faz sentido.
export function porAcoes(div, completa) {
  const quais = (completa ? Object.keys(ACOES) : ["copiar", "ouvir"]).filter((a) => a !== "ouvir" || temVoz());
  div.insertAdjacentHTML("beforeend", `<div class="dd-acoes" role="group" aria-label="Ações da mensagem">${quais.map((a) =>
    `<button type="button" data-acao="${a}" title="${ACOES[a][0]}" aria-label="${ACOES[a][0]}"${["bom", "ruim"].includes(a) ? ' aria-pressed="false"' : ""}>${ACOES[a][1]}</button>`).join("")}<span role="status"></span></div>`);
}

// O texto da mensagem sem botões, consultas nem desenho; tabela e gráfico viram uma menção.
export function textoDe(div) {
  const c = div.cloneNode(true);
  c.querySelectorAll(".dd-grafico, .dd-mermaid, table").forEach((f) => f.replaceWith(`\n${f.matches("table") ? "Há uma tabela na tela." : f.matches(".dd-mermaid") ? "Há um diagrama na tela." : `Gráfico na tela: ${f.querySelector("h3, figcaption, b")?.textContent ?? ""}.`}\n`));
  c.querySelectorAll(".dd-acoes, .dd-meta, .dd-conferir, .dd-passos, details, button, svg, style").forEach((e) => e.remove());
  c.querySelectorAll("p, li, h1, h2, h3, h4, blockquote").forEach((e) => e.append("\n"));
  return c.textContent.replace(/[ \t]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();
}

export async function copiar(botao, texto) {
  let certo = true;
  try { await navigator.clipboard.writeText(texto); } catch { certo = false; }
  if (certo) botao.innerHTML = CERTO;
  rotular(botao, certo ? "Mensagem copiada" : "O navegador não deixou copiar");
  botao.parentElement.querySelector("[role=status]").textContent = certo ? "Copiada" : "Não deu para copiar";
  setTimeout(() => { botao.innerHTML = ACOES.copiar[1]; rotular(botao, ACOES.copiar[0]); botao.parentElement.querySelector("[role=status]").textContent = ""; }, 1800);
}

// ---------- voz: a do próprio navegador, nada sai do computador por aqui ----------
// Em frases curtas: o Chrome corta fala longa no meio.
export const frases = (texto) => texto.split(/\n+|(?<=[.!?…;:])\s+/).flatMap((f) => f.match(/\S(?:.{0,198}\S)?(?=\s|$)|\S{1,200}/g) ?? []);
let lendo = null; // botão da mensagem em leitura
export function pararVoz() {
  if (!lendo) return;
  const b = lendo;
  lendo = null;
  speechSynthesis.cancel();
  b.innerHTML = ACOES.ouvir[1];
  rotular(b, ACOES.ouvir[0]);
}
export function ouvir(botao, texto) {
  const parar = lendo === botao;
  pararVoz();
  const partes = frases(texto);
  if (parar || !partes.length) return;
  lendo = botao;
  botao.innerHTML = PARAR;
  rotular(botao, "Parar a leitura");
  const voz = speechSynthesis.getVoices().find((v) => /^pt[-_]BR/i.test(v.lang));
  partes.forEach((p, i) => {
    const u = Object.assign(new SpeechSynthesisUtterance(p), { lang: "pt-BR", ...(voz ? { voice: voz } : {}) });
    if (i === partes.length - 1) u.onend = () => { if (lendo === botao) pararVoz(); };
    u.onerror = () => { if (lendo === botao) pararVoz(); };
    speechSynthesis.speak(u);
  });
}
if (typeof window !== "undefined") window.addEventListener?.("pagehide", pararVoz);

// ---------- avaliação (CA-12.22) ----------
export const PROBLEMAS = {
  dado_errado: "Dado errado ou desatualizado", inventou: "Inventou informação que não está nos dados", fonte: "Fonte ou link ausente, errado ou quebrado",
  nao_respondeu: "Não respondeu ao que perguntei", incompleta: "Resposta incompleta", consulta: "Erro ao consultar o banco",
  grafico: "Gráfico, mapa, tabela ou diagrama com problema", confusa: "Texto confuso ou mal escrito", lenta: "Demorou demais ou travou",
  ofensiva: "Conteúdo ofensivo ou preconceituoso", outro: "Outro problema",
};
export const MAX_COMENTARIO = 4000;
let dlg = null, pedido = null;
function montarJanela() {
  dlg = Object.assign(document.createElement("dialog"), { id: "dd-avaliar", className: "exportar dd-avaliar" });
  dlg.setAttribute("aria-labelledby", "dd-avaliar-titulo");
  dlg.innerHTML = `<form>
    <div class="exportar-cab"><h2 id="dd-avaliar-titulo"></h2><button class="fechar" type="button" data-fechar aria-label="Fechar">×</button></div>
    <label data-so-ruim>Tipo de problema (opcional)<select name="categoria"><option value="">Escolha uma opção</option>${Object.entries(PROBLEMAS).map(([k, r]) => `<option value="${k}">${esc(r)}</option>`).join("")}</select></label>
    <label>Comentário (opcional)<textarea name="comentario" rows="5" maxlength="${MAX_COMENTARIO}" aria-describedby="dd-avaliar-conta"></textarea></label>
    <p id="dd-avaliar-conta" class="muted pequeno dd-conta"></p>
    <label class="dd-junto"><input type="checkbox" name="junto"> <span>Enviar junto a pergunta, a resposta e as consultas, para a equipe entender o caso</span></label>
    <p class="muted pequeno">Vai para a equipe do Literadados sem seu nome nem sua conta. Não escreva dados pessoais.</p>
    <p class="exportar-erro" role="alert"></p>
    <div class="exportar-acoes"><button type="button" class="botao-fantasma" data-fechar>Cancelar</button><button type="submit" class="botao">Enviar</button></div></form>`;
  document.body.append(dlg);
  const form = dlg.firstElementChild, c = form.elements, erro = dlg.querySelector("[role=alert]"), enviarBotao = form.querySelector("[type=submit]");
  const fechar = () => fecharAnimado(dlg, () => dlg.close());
  melhorarSelect(c.categoria);
  const contar = () => { $("#dd-avaliar-conta").textContent = `${c.comentario.value.length.toLocaleString("pt-BR")} de ${MAX_COMENTARIO.toLocaleString("pt-BR")} caracteres`; };
  c.comentario.addEventListener("input", contar);
  dlg.addEventListener("cancel", (e) => { e.preventDefault(); fechar(); });
  dlg.addEventListener("click", (e) => { if (e.target.closest("[data-fechar]") || (e.target === dlg && !c.comentario.value)) fechar(); }); // clique fora não joga comentário fora
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const { voto, contexto, aoEnviar } = pedido;
    enviarBotao.disabled = true;
    erro.textContent = "";
    try {
      const r = await fetch("/feedback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        voto, categoria: voto === "ruim" ? c.categoria.value : "", comentario: c.comentario.value, ...(c.junto.checked ? contexto : { modelo: contexto.modelo, pagina: contexto.pagina }) }) });
      if (!r.ok) throw new Error(r.status === 429 ? "Foram muitos envios em pouco tempo. Tente de novo em 1 minuto." : "");
      fechar();
      aoEnviar();
    } catch (err) {
      erro.textContent = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? "Neste servidor local a avaliação não é enviada; no site publicado, é."
        : (err instanceof TypeError ? "" : err.message) || "A avaliação não foi enviada. Tente de novo mais tarde.";
    } finally { enviarBotao.disabled = false; }
  });
  dlg.abrir = (p) => {
    pedido = p;
    form.reset();
    c.categoria.value = ""; // redesenha o seletor
    c.junto.checked = true;
    erro.textContent = "";
    contar();
    $("#dd-avaliar-titulo").textContent = p.voto === "bom" ? "O que ajudou nesta resposta?" : "O que deu errado nesta resposta?";
    dlg.querySelector("[data-so-ruim]").hidden = p.voto === "bom";
    dlg.showModal();
    (p.voto === "bom" ? c.comentario : dlg.querySelector(".sel-botao")).focus();
  };
}
export function avaliar(botao, contexto) {
  if (!dlg) montarJanela();
  dlg.abrir({ voto: botao.dataset.acao, contexto, aoEnviar: () => {
    const barra = botao.closest(".dd-acoes");
    barra.querySelectorAll("[aria-pressed]").forEach((b) => b.setAttribute("aria-pressed", b === botao));
    barra.querySelector("[role=status]").textContent = "Avaliação enviada";
    botao.focus();
  } });
}
