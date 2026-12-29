// Texto de leitor para o blog no Worker (spec CA-49.10 a CA-49.12): confere, guarda no D1, avisa com o arquivo pronto e nunca agradece por texto perdido.
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import worker, { arquivoDoTexto } from "../worker/index.js";

const OK = { tipo: "resenha", titulo: "Ação & reação", lugar: "Lages", texto: "Primeiro parágrafo.\r\n\r\nSegundo.", fontes: "https://a.b", assinatura: "Lia", bio: "leitora", email: "lia@exemplo.org", resposta: "", aceite: "sim", "campo-isca": "" };
function d1() {
  const db = new DatabaseSync(":memory:");
  const prepare = (sql) => ({ bind: (...v) => ({ sql, v }), sql, v: [] });
  return { prepare, batch: async (cs) => cs.forEach(({ sql, v }) => db.prepare(sql).run(...v)), linhas: () => { try { return db.prepare("SELECT * FROM texto").all(); } catch { return []; } } };
}
async function enviar(campos, { env = {}, PEDIDOS = d1(), falhaAviso = false } = {}) {
  const avisos = [], espera = [];
  const AVISO = { send: async (m) => { if (falhaAviso) throw new Error("fora"); avisos.push(m); } };
  const r = await worker.fetch(new Request("https://x.test/contribuir", { method: "POST", body: new URLSearchParams(campos) }), { PEDIDOS, AVISO, ...env }, { waitUntil: (p) => espera.push(p) });
  await Promise.all(espera);
  return { r, avisos, PEDIDOS };
}

test("guarda o texto inteiro, com a licença, e avisa com o arquivo como rascunho de leitor", async () => {
  const { r, avisos: [m], PEDIDOS } = await enviar({ ...OK, intruso: "1" });
  assert.equal(r.status, 303);
  assert.equal(r.headers.get("location"), "https://x.test/blog/recebido/");
  const [l] = PEDIDOS.linhas();
  assert.deepEqual([l.titulo, l.texto, l.assinatura, l.email, l.licenca, l.robo], ["Ação & reação", "Primeiro parágrafo.\n\nSegundo.", "Lia", "lia@exemplo.org", "CC BY 4.0", 0]);
  assert.equal(m.to, "contato@guma.digital");
  assert.equal(m.replyTo, "lia@exemplo.org");
  const arquivo = m.text.split("----------\n")[1];
  assert.match(m.text, /blog\/rascunhos\/acao-reacao\.md/);
  assert.match(arquivo, /^---\ntitulo: Ação & reação\ndata: \d{4}-\d\d-\d\d\nautor: Lia\nbio: leitora\ntipo: resenha\norigem: leitor\nlugares: BR\nresumo: \nrascunho: sim\n---\nPrimeiro parágrafo\.\n\nSegundo\.\n\n## Fontes\n\nhttps:\/\/a\.b\n$/);
  assert.doesNotMatch(arquivo, /lia@exemplo/); // o e-mail não vai para o repositório público
});

test("quebra de linha num campo não cria campo no cabeçalho nem no assunto", async () => {
  const { avisos: [m] } = await enviar({ ...OK, titulo: "Oi\r\nrascunho: nao", assinatura: "Lia\norigem: redacao" });
  assert.doesNotMatch(m.subject, /[\r\n]/);
  assert.doesNotMatch(m.text.split("----------\n")[1], /^(rascunho: nao|origem: redacao)$/m);
  assert.equal(arquivoDoTexto({ ...OK, titulo: "???" }, "2026-12-28").slug, "texto");
});

test("texto de 20.000 letras acentuadas passa; acima disso é recusado, nunca cortado", async () => {
  const cheio = await enviar({ ...OK, texto: "ã".repeat(20000) });
  assert.equal(cheio.r.status, 303);
  assert.equal(cheio.PEDIDOS.linhas()[0].texto.length, 20000);
  const passou = await enviar({ ...OK, texto: "a".repeat(20001) });
  assert.equal(passou.r.status, 413);
  assert.equal(passou.PEDIDOS.linhas().length, 0);
});

test("sem aceite, sem campo obrigatório, tipo ou e-mail inválido: recusa com o motivo e não guarda", async () => {
  for (const [campos, motivo] of [[{ aceite: "" }, /licença/], [{ texto: "  " }, /obrigatório/], [{ tipo: "conto" }, /obrigatório/], [{ email: "lia" }, /e-mail/]]) {
    const { r, avisos, PEDIDOS } = await enviar({ ...OK, ...campos });
    assert.equal(r.status, 400);
    assert.match(await r.text(), new RegExp(`O texto não foi recebido[\\s\\S]*data-motivo>[^<]*${motivo.source}`));
    assert.equal(avisos.length + PEDIDOS.linhas().length, 0);
  }
  const { r } = await enviar(OK, { env: { LIMITE_FORM: { limit: async () => ({ success: false }) } } });
  assert.equal(r.status, 429);
});

test("falha ao gravar não agradece; aviso que falha não perde o texto; robô fica marcado e sem aviso", async () => {
  const semBanco = await enviar(OK, { env: { PEDIDOS: undefined } });
  assert.equal(semBanco.r.status, 502);
  assert.equal(semBanco.avisos.length, 0);
  const semAviso = await enviar(OK, { falhaAviso: true });
  assert.equal(semAviso.r.status, 303);
  assert.equal(semAviso.PEDIDOS.linhas().length, 1);
  const robo = await enviar({ ...OK, "campo-isca": "oi" });
  assert.deepEqual([robo.PEDIDOS.linhas()[0].robo, robo.avisos.length], [1, 0]);
});

test("abrir /contribuir direto leva ao formulário", async () => {
  assert.equal((await worker.fetch(new Request("https://x.test/contribuir"), {})).headers.get("location"), "https://x.test/blog/enviar/");
});
