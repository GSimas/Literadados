// Envio de texto de leitor (CA-49.12, D65): manda por fetch para não sair da página quando dá erro. Sem JavaScript, o formulário comum funciona.
import { $, melhorarSelect } from "./ui.js";
melhorarSelect($("#bl-f-tipo")); // o menu do site (CA-19.2)
const form = $("#bl-form"), texto = $("#bl-f-texto"), erro = $("#bl-erro"), botao = form.querySelector("button[type=submit]");
const PADRAO = "Não deu para enviar agora. O seu texto continua aqui: tente de novo em alguns minutos ou escreva para contato@guma.digital.";

const max = texto.maxLength, conta = $("#bl-conta-texto"), inicial = conta.textContent;
const contar = () => { conta.textContent = texto.value ? `${texto.value.length.toLocaleString("pt-BR")} de ${max.toLocaleString("pt-BR")} caracteres` : inicial; };
texto.addEventListener("input", contar);
contar();

// "Responder com um texto" traz o endereço do texto respondido.
const alvo = new URLSearchParams(location.search).get("resposta") ?? "";
if (/^[a-z0-9-]{1,120}$/.test(alvo)) {
  $("#bl-resposta").value = alvo;
  const nota = $("#bl-resposta-nota"), a = document.createElement("a");
  a.href = `/blog/${alvo}/`;
  a.textContent = "texto que você está respondendo";
  nota.replaceChildren("Este é o ", a, ".");
  nota.hidden = false;
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  erro.hidden = true;
  botao.disabled = true;
  let motivo = PADRAO;
  try {
    const r = await fetch(form.action, { method: "POST", body: new URLSearchParams(new FormData(form)) });
    if (r.ok && r.redirected) return location.assign(r.url);
    if (r.headers.get("content-type")?.startsWith("text/html")) {
      const p = new DOMParser().parseFromString(await r.text(), "text/html").querySelector("[data-motivo]");
      if (p) motivo = `${p.textContent} O seu texto continua aqui.`;
    }
  } catch { /* sem rede: vale o aviso padrão */ }
  erro.textContent = motivo;
  erro.hidden = false;
  botao.disabled = false;
  erro.scrollIntoView({ block: "center" });
});
