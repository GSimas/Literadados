// Envio de texto de leitor (CA-49.12, D65): manda por fetch para não sair da página quando dá erro. Sem JavaScript, o formulário comum funciona.
import { $, melhorarSelect } from "./ui.js";
melhorarSelect($("#bl-f-tipo")); // o menu do site (CA-19.2)
const form = $("#bl-form"), arquivo = $("#bl-f-arquivo"), erro = $("#bl-erro"), botao = form.querySelector("button[type=submit]");
const PADRAO = "Não deu para enviar agora. O que você preencheu continua aqui: tente de novo em alguns minutos ou escreva para contato@guma.digital.";

// O botão do navegador sai no idioma dele ("Choose File"): o do site fica por baixo do campo transparente. Arquivo grande demais é avisado antes de subir.
const max = +arquivo.dataset.maxMb, nome = $("#bl-f-arquivo-nome"), SEM_ARQUIVO = nome.textContent;
const mostrarArquivo = () => {
  const a = arquivo.files[0];
  nome.textContent = a?.name ?? SEM_ARQUIVO;
  arquivo.setCustomValidity((a?.size ?? 0) > max * 1024 * 1024 ? `O arquivo passa de ${max} MB. Escolha um menor.` : "");
};
arquivo.addEventListener("change", mostrarArquivo);
addEventListener("pageshow", mostrarArquivo); // ao voltar, o navegador pode devolver o arquivo já escolhido

// Enquanto envia: o botão gira e o aviso diz para esperar. Ao voltar pelo navegador, a página pode vir como estava: solta o botão.
const rotulo = botao.textContent, espera = $("#bl-espera");
const enviando = (sim) => {
  botao.disabled = sim;
  botao.setAttribute("aria-busy", sim);
  botao.textContent = sim ? "Enviando…" : rotulo;
  espera.textContent = sim ? "Pode levar um minuto. Não feche a página." : "";
};
addEventListener("pageshow", (e) => { if (e.persisted) enviando(false); });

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
  enviando(true);
  let motivo = PADRAO;
  try {
    const r = await fetch(form.action, { method: "POST", body: new FormData(form) });
    if (r.ok && r.redirected) return location.assign(r.url);
    if (r.headers.get("content-type")?.startsWith("text/html")) {
      const p = new DOMParser().parseFromString(await r.text(), "text/html").querySelector("[data-motivo]");
      if (p) motivo = `${p.textContent} O que você preencheu continua aqui.`;
    }
  } catch { /* sem rede: vale o aviso padrão */ }
  erro.textContent = motivo;
  erro.hidden = false;
  enviando(false);
  erro.scrollIntoView({ block: "center" });
});
