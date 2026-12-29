// Chat da Diadorim (CA-49.19) e filtros da lista do blog (CA-49.5, D65). A lista já vem pronta do build: aqui só se escondem cartões, e o filtro fica no endereço.
import { $, melhorarSelect } from "./ui.js";
import { montarDiadorim } from "./diadorim.js";
import { montarExportacao } from "./exportar.js";
const form = $("#bl-filtros"), tipo = $("#bl-tipo"), lugar = $("#bl-lugar");
const cartoes = [...document.querySelectorAll(".bl-cartao")];

const passa = (dados, f) => (!f.tipo || dados.tipo === f.tipo) && (!f.lugar || dados.lugares.split(" ").includes(f.lugar));

function aplicar(gravar) {
  const f = { tipo: tipo.value, lugar: lugar.value };
  let n = 0;
  for (const c of cartoes) n += !(c.hidden = !passa(c.dataset, f));
  $("#bl-conta").textContent = n ? `${n} texto${n > 1 ? "s" : ""}` : "Nenhum texto com esse filtro. Que tal enviar o primeiro?";
  if (!gravar) return;
  const q = new URLSearchParams(Object.entries(f).filter(([, v]) => v));
  try { history.replaceState(null, "", q.size ? `?${q}` : location.pathname); } catch { /* sem histórico, o filtro continua valendo */ }
}

if (form) {
  const q = new URLSearchParams(location.search);
  for (const [sel, k] of [[tipo, "tipo"], [lugar, "lugar"]]) if ([...sel.options].some((o) => o.value === q.get(k))) sel.value = q.get(k);
  [tipo, lugar].forEach(melhorarSelect); // o menu do site (CA-19.2)
  form.hidden = false;
  form.addEventListener("submit", (e) => e.preventDefault());
  form.addEventListener("change", () => aplicar(true));
  aplicar(false);
}

// Comentários (CA-49.20): o Garrul só é buscado quando a seção chega perto da tela, ou se o link já aponta para um comentário.
const garrul = $("#garrul");

// "Ordenar por" com o menu do site (CA-19.2). O Garrul refaz a seção a cada troca, então o menu é vestido de novo.
function vestirMenu() {
  const raiz = garrul.shadowRoot, folha = new CSSStyleSheet();
  let focar = false;
  const regras = [...document.styleSheets].filter((f) => f.href?.startsWith(location.origin)).flatMap((f) => [...f.cssRules]).map((r) => r.cssText);
  folha.replaceSync(regras.filter((r) => /\.sel\b|^@keyframes (entra|sai)-menu/.test(r)).join("\n"));
  raiz.adoptedStyleSheets = [folha];
  const vestir = () => {
    const sel = $("#gr-sort-select:not([data-melhorado])", raiz);
    if (!sel) return;
    melhorarSelect(sel);
    if (focar) $("#gr-sort-select-botao", raiz).focus(); // o Garrul devolveria o foco ao select, agora escondido
    focar = false;
    sel.addEventListener("change", () => { focar = true; });
  };
  new MutationObserver(vestir).observe(raiz, { childList: true, subtree: true });
  vestir();
}

if (garrul) {
  const carregar = () => {
    ver.disconnect();
    if ($("#garrul-js")) return;
    const s = Object.assign(document.createElement("script"), { id: "garrul-js", src: `${garrul.dataset.api}/embed.js` });
    s.onload = vestirMenu;
    s.onerror = () => { garrul.hidden = true; $("#bl-com-erro").hidden = false; };
    document.body.append(s);
  };
  const ver = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && carregar(), { rootMargin: "500px 0px" });
  const porLink = () => location.hash.startsWith("#garrul-comment-") && carregar();
  ver.observe(garrul);
  addEventListener("hashchange", porLink);
  porLink();
  // O tema do site pode ser diferente do sistema: o Garrul segue o que estiver em <html data-theme>.
  const tema = () => { garrul.dataset.theme = document.documentElement.dataset.theme || "auto"; };
  new MutationObserver(tema).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  tema();
}

// Versão em áudio (CA-49.21): o player do site sobre o <audio> da página, que continua fazendo o trabalho.
const som = $("#bl-som");
if (som) {
  const a = $("audio", som), tocar = $(".bl-som-tocar", som), barra = $("input", som), ritmo = $(".bl-som-ritmo", som), [agora, total] = som.querySelectorAll(".bl-som-tempo span");
  const relogio = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`, RITMOS = [1, 1.25, 1.5, 1.75, 2, 0.75];
  const mostrar = (s) => {
    barra.value = s;
    barra.style.setProperty("--v", `${100 * s / barra.max}%`);
    barra.setAttribute("aria-valuetext", `${relogio(s)} de ${relogio(barra.max)}`);
    agora.textContent = relogio(s);
  };
  // Antes de carregar, mexer na barra só guarda o ponto de partida (preload="none": quem não ouve não baixa).
  const ir = (s) => { s = Math.min(Math.max(s, 0), +barra.max); mostrar(s); if (a.readyState) a.currentTime = s; };
  a.controls = false;
  $(".bl-som-ui", som).hidden = false;
  mostrar(0);
  tocar.addEventListener("click", () => (a.paused ? a.play().catch(() => {}) : a.pause()));
  barra.addEventListener("input", () => ir(+barra.value));
  for (const b of som.querySelectorAll("[data-pulo]")) b.addEventListener("click", () => ir(+barra.value + +b.dataset.pulo));
  ritmo.addEventListener("click", () => {
    a.defaultPlaybackRate = a.playbackRate = RITMOS[(RITMOS.indexOf(a.playbackRate) + 1) % RITMOS.length];
    ritmo.textContent = `${String(a.playbackRate).replace(".", ",")}×`;
    ritmo.setAttribute("aria-label", `Velocidade: ${ritmo.textContent}`);
  });
  a.addEventListener("loadedmetadata", () => {
    const s = +barra.value;
    barra.max = Math.floor(a.duration);
    total.textContent = relogio(a.duration);
    if (s) a.currentTime = s;
  });
  a.addEventListener("timeupdate", () => a.seeking || mostrar(a.currentTime));
  for (const ev of ["play", "pause", "waiting", "playing", "error"]) a.addEventListener(ev, () => {
    tocar.setAttribute("aria-label", a.paused ? "Ouvir" : "Pausar");
    som.classList.toggle("tocando", !a.paused);
    som.classList.toggle("esperando", ev === "waiting" || (ev === "play" && a.readyState < 3));
    $(".bl-som-erro", som).hidden = ev !== "error";
  });
  a.addEventListener("play", () => {
    if ("mediaSession" in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: $("h1").textContent, artist: "Literadados", artwork: [{ src: $(".bl-figura img")?.src ?? "/og.png" }] });
  }, { once: true });
}

montarDiadorim();
montarExportacao();
