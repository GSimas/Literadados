// Banco no navegador para a Diadorim (spec CA-12.4, RNF-07, design D26): DuckDB-WASM carregado sob demanda,
// tabelas a partir dos Parquet do build, views de schema.sql, com acesso externo desligado e configuração travada.
const VERSAO = "1.32.0";
export const LIMITE_LINHAS = 200;

// Mesmo filtro do antigo server.validar_sql: um único SELECT/WITH, sem escrita nem leitura de arquivo.
const PROIBIDO = /\b(copy|attach|detach|install|load|pragma|set|reset|call|export|import|create|insert|update|delete|drop|alter|truncate|vacuum|checkpoint|use)\b|\b(read_\w+|\w+_scan|glob|getenv|query\w*|sniff_\w+)\s*\(/i;
// O acervo da UFSC e os autores do Wikidata são cadastros à parte (CA-42.14, CA-46.12): nunca na mesma consulta que uma tabela ou view dos prêmios.
const DOS_PREMIOS = /(?:\b(?:from|join)\s+|,\s*)(?:main\.)?"?(?:v_(?!indicador\b)\w+|(?:pessoa(?!_id\b)|obra|edicao)(?:_\w+)?|indicacao|autoria|mapeamento_autoria|premio|jurado|distincao|categoria_edicao)\b/i;
export class SQLRecusado extends Error {}
export function validarSQL(sql) {
  const s = String(sql).replace(/--[^\n]*|\/\*[\s\S]*?\*\//g, " ").trim().replace(/;\s*$/, "").trim();
  const semStrings = s.replace(/'(?:[^']|'')*'/g, "''");
  if (!s) throw new SQLRecusado("consulta vazia");
  if (semStrings.includes(";")) throw new SQLRecusado("apenas um comando por consulta");
  if (!/^\s*(select|with)\b/i.test(s)) throw new SQLRecusado("apenas SELECT ou WITH");
  const m = semStrings.match(PROIBIDO);
  if (m) throw new SQLRecusado(`termo não permitido: ${m[0].trim()}`);
  if (/\bautor_(ufsc|wikidata)\b/i.test(semStrings) && DOS_PREMIOS.test(semStrings)) throw new SQLRecusado("autor_ufsc e autor_wikidata são um cadastro à parte: consulte sem as tabelas dos prêmios");
  return s;
}

// Valores do Arrow → JSON simples: BigInt e inteiros grandes (SUM devolve HUGEINT, um objeto) viram número; o resto, texto.
const simples = (v) => {
  if (v == null || typeof v === "number" || typeof v === "string" || typeof v === "boolean") return v ?? null;
  if (typeof v === "bigint") return Number(v);
  const n = v instanceof Date ? NaN : Number(v);
  return Number.isFinite(n) ? n : String(v);
};

// Tabelas sob demanda (CA-12.15, D57): só entra no banco o que a consulta cita, de qualquer skill.
// `views`: nome → CREATE VIEW. Uma view puxa as tabelas e views que ela cita. Devolve na ordem de criação.
export function objetosDaConsulta(sql, tabelas, views) {
  const out = new Set(), citados = (s) => [...new Set(s.toLowerCase().match(/[a-z_]\w*/g) ?? [])];
  const por = (nome, visto = []) => {
    if (tabelas.includes(nome)) out.add(nome);
    else if (views.has(nome) && !visto.includes(nome)) { for (const n of citados(views.get(nome))) por(n, [...visto, nome]); out.add(nome); }
  };
  for (const n of citados(sql)) por(n);
  return [...out];
}

let conexao = null;
async function abrir(aoPasso) {
  aoPasso?.({ tipo: "contexto", texto: "Abrindo o banco do Literadados no navegador (só na primeira pergunta)" });
  const duckdb = await import(`https://cdn.jsdelivr.net/npm/@duckdb/duckdb-wasm@${VERSAO}/+esm`);
  const bundle = await duckdb.selectBundle(duckdb.getJsDelivrBundles());
  const urlWorker = URL.createObjectURL(new Blob([`importScripts("${bundle.mainWorker}");`], { type: "text/javascript" }));
  const db = new duckdb.AsyncDuckDB(new duckdb.VoidLogger(), new Worker(urlWorker));
  await db.instantiate(bundle.mainModule, bundle.pthreadWorker);
  URL.revokeObjectURL(urlWorker);
  const con = await db.connect();
  const ler = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(`${u}: ${r.status}`); return r; };
  const [tabelas, sqlViews] = await Promise.all([ler("/banco/tabelas.json").then((r) => r.json()), ler("/banco/views.sql").then((r) => r.text())]);
  const views = new Map(sqlViews.split(/;\s*\n/).map((x) => x.trim()).filter(Boolean).map((v) => [v.match(/CREATE VIEW (\w+)/)?.[1], v]));
  const prontos = new Set();
  // Uma carga por vez: duas consultas seguidas não criam a mesma tabela duas vezes.
  let fila = Promise.resolve();
  const garantir = (sql) => (fila = fila.catch(() => {}).then(async () => {
    const faltam = objetosDaConsulta(sql, tabelas, views).filter((n) => !prontos.has(n));
    const arquivos = await Promise.all(faltam.filter((n) => !views.has(n)).map(async (n) => [n, new Uint8Array(await (await ler(`/banco/${n}.parquet`)).arrayBuffer())]));
    for (const [n, buf] of arquivos) await db.registerFileBuffer(`${n}.parquet`, buf);
    for (const n of faltam) {
      await con.query(views.get(n) ?? `CREATE TABLE ${n} AS SELECT * FROM read_parquet('${n}.parquet')`);
      prontos.add(n);
    }
  }));
  // Antes da trava: a lista dos arquivos permitidos e a 1ª tabela, que traz a extensão do Parquet. Depois, nem a extensão nem a configuração mudam.
  await con.query(`SET allowed_paths = [${tabelas.map((t) => `'${t}.parquet'`).join(", ")}]`);
  await garantir("uf");
  await con.query("SET enable_external_access = false");
  await con.query("SET lock_configuration = true");
  return { con, garantir };
}

// Executa uma consulta validada; devolve o mesmo formato do antigo /api/sql.
export async function consultarSQL(sql, aoPasso, limite = LIMITE_LINHAS) {
  const s = validarSQL(sql);
  conexao ??= abrir(aoPasso).catch((e) => { conexao = null; throw e; });
  const { con, garantir } = await conexao;
  await garantir(s);
  const res = await con.query(s);
  const colunas = res.schema.fields.map((f) => f.name);
  const todas = res.toArray();
  const linhas = todas.slice(0, limite).map((r) => colunas.map((c) => simples(r[c])));
  return { sql: s, colunas, linhas, truncado: todas.length > limite };
}
