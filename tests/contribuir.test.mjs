// Texto de leitor para o blog no Worker (spec CA-49.10 a CA-49.12): confere o anexo, guarda no R2 e no D1, avisa com o arquivo e nunca agradece por texto perdido.
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import worker, { arquivoDoTexto } from "../worker/index.js";

const OK = { tipo: "resenha", titulo: "Ação & reação", lugar: "Lages", descricao: "Sobre a feira.\r\nSaiu antes num jornal.", fontes: "https://a.b", assinatura: "Lia", bio: "leitora", email: "lia@exemplo.org", resposta: "", aceite: "sim", "campo-isca": "" };
function d1() {
  const db = new DatabaseSync(":memory:");
  const prepare = (sql) => ({ bind: (...v) => ({ sql, v }), sql, v: [] });
  return { prepare, batch: async (cs) => cs.forEach(({ sql, v }) => db.prepare(sql).run(...v)), linhas: () => { try { return db.prepare("SELECT * FROM texto").all(); } catch { return []; } } };
}
function r2() {
  const objetos = new Map();
  return { objetos, put: async (k, v, o) => { objetos.set(k, { texto: new TextDecoder().decode(v), tipo: o.httpMetadata.contentType }); }, delete: async (k) => { objetos.delete(k); } };
}
const DOCX = new File(["PK\x03\x04 corpo"], "Meu Texto FINAL.docx");
async function enviar(campos, { env = {}, PEDIDOS = d1(), TEXTOS = r2(), falhaAviso = false, arquivo = DOCX } = {}) {
  const body = new FormData();
  for (const [k, v] of Object.entries(campos)) body.append(k, v);
  if (arquivo) body.append("arquivo", arquivo);
  const avisos = [], espera = [];
  const AVISO = { send: async (m) => { if (falhaAviso) throw new Error("fora"); avisos.push(m); } };
  const r = await worker.fetch(new Request("https://x.test/contribuir", { method: "POST", body }), { PEDIDOS, TEXTOS, AVISO, ...env }, { waitUntil: (p) => espera.push(p) });
  await Promise.all(espera);
  return { r, avisos, PEDIDOS, TEXTOS };
}

test("guarda o arquivo e os campos, com a licença, e avisa com o anexo e o cabeçalho do rascunho", async () => {
  const { r, avisos: [m], PEDIDOS, TEXTOS } = await enviar({ ...OK, intruso: "1" });
  assert.equal(r.status, 303);
  assert.equal(r.headers.get("location"), "https://x.test/blog/recebido/");
  const [l] = PEDIDOS.linhas();
  assert.deepEqual([l.titulo, l.descricao, l.assinatura, l.email, l.licenca, l.robo], ["Ação & reação", "Sobre a feira.\nSaiu antes num jornal.", "Lia", "lia@exemplo.org", "CC BY 4.0", 0]);
  assert.match(l.arquivo, /^\d{4}-\d\d-\d\d\/[0-9a-f-]{36}\/acao-reacao\.docx$/); // o nome original não é usado
  const tipo = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  assert.deepEqual([...TEXTOS.objetos], [[l.arquivo, { texto: "PK\x03\x04 corpo", tipo }]]);
  const [a] = m.attachments;
  assert.deepEqual([m.attachments.length, a.filename, a.type, a.disposition, new TextDecoder().decode(a.content)], [1, "acao-reacao.docx", tipo, "attachment", "PK\x03\x04 corpo"]);
  assert.match(m.text, /Sobre a feira\.\nSaiu antes num jornal\./);
  assert.equal(m.to, "contato@guma.digital");
  assert.equal(m.replyTo, "lia@exemplo.org");
  const arquivo = m.text.split("----------\n")[1];
  assert.match(m.text, /blog\/rascunhos\/acao-reacao\.md/);
  assert.match(arquivo, /^---\ntitulo: Ação & reação\ndata: \d{4}-\d\d-\d\d\nautor: Lia\nbio: leitora\ntipo: resenha\norigem: leitor\nlugares: BR\nresumo: \nrascunho: sim\n---\n\n\n## Fontes\n\nhttps:\/\/a\.b\n$/);
  assert.doesNotMatch(arquivo, /lia@exemplo|feira/); // o e-mail e a descrição não vão para o repositório público
});

test("quebra de linha num campo não cria campo no cabeçalho nem no assunto", async () => {
  const { avisos: [m] } = await enviar({ ...OK, titulo: "Oi\r\nrascunho: nao", assinatura: "Lia\norigem: redacao" });
  assert.doesNotMatch(m.subject, /[\r\n]/);
  assert.doesNotMatch(m.text.split("----------\n")[1], /^(rascunho: nao|origem: redacao)$/m);
  assert.equal(arquivoDoTexto({ ...OK, titulo: "???" }, "2026-12-28").slug, "texto");
});

test("arquivo de 10 MB passa; maior, vazio, ausente ou de outro tipo é recusado e não fica guardado", async () => {
  const MB10 = 10 * 1024 * 1024, de = (corpo, nome) => new File([corpo], nome);
  for (const a of [de("a".repeat(MB10), "t.txt"), de("%PDF-1.7", "T.PDF"), de("-----ZENDHTTPCLIENT\r\n\r\n%PDF-1.7", "tese.pdf"), de("PK\x03\x04", "t.odt"), de("# oi", "t.md")]) assert.equal((await enviar(OK, { arquivo: a })).r.status, 303, a.name);
  for (const [a, status] of [[de("a".repeat(MB10 + 1), "t.txt"), 413], [de("", "t.txt"), 400], [null, 400], [de("MZ", "t.exe"), 415], [de("MZ", "t.docx"), 415], [de("x" + "PK\x03\x04", "t.docx"), 415], [de("a".repeat(1024) + "%PDF-1.7", "t.pdf"), 415], [de("x", "constructor"), 415], [de("PK\x03\x04", "t.docm"), 415]]) {
    const { r, avisos, PEDIDOS, TEXTOS } = await enviar(OK, { arquivo: a });
    assert.equal(r.status, status, a?.name);
    assert.equal(avisos.length + PEDIDOS.linhas().length + TEXTOS.objetos.size, 0);
  }
  assert.equal((await enviar({ ...OK, descricao: "a".repeat(2001) })).r.status, 413); // campo longo é recusado, nunca cortado
  const torto = await worker.fetch(new Request("https://x.test/contribuir", { method: "POST", body: "{}", headers: { "content-type": "application/json" } }), {});
  assert.equal(torto.status, 400);
});

test("sem aceite, sem campo obrigatório, tipo ou e-mail inválido: recusa com o motivo e não guarda", async () => {
  for (const [campos, motivo] of [[{ aceite: "" }, /licença/], [{ titulo: "  " }, /obrigatório/], [{ tipo: "conto" }, /obrigatório/], [{ email: "lia" }, /e-mail/]]) {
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
  assert.equal(semBanco.avisos.length + semBanco.TEXTOS.objetos.size, 0); // o arquivo do envio recusado não fica para trás
  const semArquivo = await enviar(OK, { env: { TEXTOS: undefined } });
  assert.deepEqual([semArquivo.r.status, semArquivo.avisos.length, semArquivo.PEDIDOS.linhas().length], [502, 0, 0]);
  const semAviso = await enviar(OK, { falhaAviso: true });
  assert.equal(semAviso.r.status, 303);
  assert.equal(semAviso.PEDIDOS.linhas().length, 1);
  const robo = await enviar({ ...OK, "campo-isca": "oi" });
  assert.deepEqual([robo.PEDIDOS.linhas()[0].robo, robo.avisos.length], [1, 0]);
});

test("abrir /contribuir direto leva ao formulário", async () => {
  assert.equal((await worker.fetch(new Request("https://x.test/contribuir"), {})).headers.get("location"), "https://x.test/blog/enviar/");
});
