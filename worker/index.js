// Literadados no Cloudflare Workers (RNF-07, D47). Os arquivos de web/ são servidos pelo Cloudflare sem passar por aqui
// (run_worker_first só em /mcp, /formulario, /contribuir e /feedback); este script recebe o formulário da página Sobre (CA-34.11), os textos de leitores do blog (CA-49.10) e é o servidor MCP (RF-36, D46): Streamable HTTP sem estado, JSON-RPC escrito à mão,
// só leitura. Os dados vêm do próprio site (binding ASSETS) e ficam na memória do isolate; as contas são as do painel (metricas.js).
import * as M from "../web/metricas.js";

const SITE = "https://literadados.guma.digital";
const LICENCA = "CC BY 4.0"; // a de seo.LICENCA (CA-36.9, conferida em tests/mcp.test.mjs)
const VERSOES = ["2025-11-25", "2025-06-18", "2025-03-26"]; // a pedida, se aceita; senão a mais nova
const MAX_CORPO = 64 * 1024;
const MAX_ITENS = 200;
const CABECALHOS = {
  "X-Content-Type-Options": "nosniff",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type, accept, authorization, mcp-protocol-version, mcp-session-id",
};
const UFS = { AC: "12", AL: "27", AM: "13", AP: "16", BA: "29", CE: "23", DF: "53", ES: "32", GO: "52", MA: "21", MG: "31", MS: "50", MT: "51", PA: "15",
  PB: "25", PE: "26", PI: "22", PR: "41", RJ: "33", RN: "24", RO: "11", RR: "14", RS: "43", SC: "42", SE: "28", SP: "35", TO: "17" };
const SIGLA = Object.fromEntries(Object.entries(UFS).map(([s, c]) => [c, s]));

const METODO = `Literadados: dados sobre quem chega aos prêmios literários de língua portuguesa e sobre leitura no Brasil (${SITE}).
Regras para usar os números:
- Raça só por autodeclaração pública (ou fonte curada), com fonte e trecho; nunca inferida. O número de pessoas negras é um PISO ("pelo menos"); "sem_declaracao" não quer dizer branca, e "% de brancos" não é calculável.
- Gênero com fonte; sem fonte, atribuído pelo primeiro nome e marcado (genero_atribuido / generoAtribuido).
- Estado = UF de nascimento. Organizadores ficam fora das contagens.
- Todo percentual vem com o n; com n < 5, é indicação, não tendência. Compare edições em proporção (as vagas mudam).
- Nunca some percentuais de prêmios diferentes: formatos e períodos diferem (use comparar_premios, uma linha por prêmio).
- Em alguns prêmios os anos antigos só têm premiados, sem lista: comparar lista e premiadas na série toda mistura regimes.
- Pesquisas amostrais (Retratos da Leitura, INAF, PNAD) têm margem; diferença dentro da margem não é diferença.
Licença: dados e textos próprios em ${LICENCA}, com crédito ao Literadados; indicadores de leitura, fotos e trechos citados seguem a de cada fonte (campo licenca; ${SITE}/dados-abertos/#licenca). Raça é dado pessoal sensível: use sempre com a evidência e a fonte.
Cite o Literadados e o link de cada resposta.`;

class Entrada extends Error {} // erro de quem chamou: volta como resultado com isError (CA-36.6)

// ---------- dados ----------
const memoria = new Map();
function ler(env, caminho) {
  if (!memoria.has(caminho)) {
    const p = env.ASSETS.fetch(new Request(`https://assets.local${caminho}`)).then((r) => (r.ok ? r.json() : null));
    p.catch(() => memoria.delete(caminho));
    memoria.set(caminho, p);
  }
  return memoria.get(caminho);
}

let painel = null; // dados.json + partes, juntados e expandidos uma vez por isolate
function dadosPainel(env) {
  painel ??= (async () => {
    const D = structuredClone(await ler(env, "/dados.json"));
    M.juntar(D, await Promise.all((D.partes ?? []).map((p) => ler(env, `/${p}`))));
    D.participacao = M.expandir(D); // antes do índice: ele lê editora, prêmio e categoria das linhas expandidas
    const busca = (await ler(env, "/busca.json")) ?? { tipos: [], e: [] };
    const indice = M.indiceBusca(D);
    indice.push(...M.entradasBusca(busca, indice));
    return { D, linhas: D.participacao, indice };
  })().catch((e) => { painel = null; throw e; });
  return painel;
}

const id = (x, nome) => {
  if (typeof x !== "string" || !/^[a-z0-9][a-z0-9_-]{0,120}$/.test(x)) throw new Entrada(`${nome} inválido: use o id que buscar devolve (letras minúsculas, números, hífen e sublinhado)`);
  return x;
};
const ano = (x, nome = "ano") => {
  if (x == null) return null;
  if (!Number.isInteger(x) || x < 1900 || x > 2100) throw new Entrada(`${nome} inválido: use um ano com 4 dígitos`);
  return x;
};
const arred = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === "number" && !Number.isInteger(v) ? Math.round(v * 10) / 10 : v]));
async function api(env, caminho, nao) {
  const j = await ler(env, `/api/v1/${caminho}.json`);
  if (!j) throw new Entrada(nao);
  return { ...j.dados, licenca: j.licenca, link: j.link, fontes: j.fontes, avisos: j.avisos };
}

// API dos resultados de busca: a partir do href do site
function destino(href) {
  const link = href.startsWith("#") ? `${SITE}/premios.html${href}` : `${SITE}${href}`;
  const m = href.match(/^#\/(pessoa|obra|editora|edicao)\/([^/]+)(?:\/(\d{4}))?$/);
  const api = !m ? null : m[1] === "pessoa" ? `/api/v1/pessoas/${m[2]}.json` : m[1] === "obra" ? `/api/v1/obras/${m[2]}.json`
    : m[1] === "editora" ? `/api/v1/editoras/${m[2]}.json` : `/api/v1/premios/${m[2]}/${m[3]}.json`;
  return { link, api, id: m && m[1] !== "edicao" ? m[2] : null };
}

function recorte(linhas, a) {
  const premios = a.premio ? [id(a.premio, "premio")] : null;
  const papel = a.papel ?? "autor";
  if (!["autor", "ilustrador", "todos"].includes(papel)) throw new Entrada("papel: autor, ilustrador ou todos");
  const etapa = M.ETAPAS.find((e) => e.id === (a.etapa ?? "lista"));
  if (!etapa) throw new Entrada(`etapa: ${M.ETAPAS.map((e) => e.id).join(", ")}`);
  const ls = M.filtrar(linhas, { anoIni: ano(a.de, "de") ?? -Infinity, anoFim: ano(a.ate, "ate") ?? Infinity, papel, premios,
    categorias: a.categoria ? [a.categoria] : null }).filter(etapa.teste);
  return { ls, etapa: etapa.id };
}

function numeros(ls) {
  const k = arred(M.kpis(ls));
  return { n_pessoas: k.pessoas, indicacoes: k.indicacoes, obras: k.obras, mulheres: k.mulheres, pct_mulheres: k.pctMulheres,
    genero_atribuido: k.generoAtribuido, negras_piso: k.negras, pct_negras_piso: k.pctNegrasPiso, com_raca_declarada: k.comRaca,
    pct_busca_raca_completa: k.pctBuscaCompleta, ufs_de_nascimento: k.ufs, nascidas_fora_do_brasil: k.exterior, editoras: k.editoras,
    anos: ls.length ? [Math.min(...ls.map((l) => l.ano)), Math.max(...ls.map((l) => l.ano))] : null,
    aviso_n: k.pessoas < 5 ? "n pequeno (< 5): trate como indicação, não como tendência" : undefined };
}

// ---------- ferramentas (CA-36.5) ----------
const SO_LEITURA = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const texto = (descricao, extra = {}) => ({ type: "string", description: descricao, ...extra });
const inteiro = (descricao) => ({ type: "integer", description: descricao });

export const FERRAMENTAS = [
  {
    name: "buscar", title: "Buscar no Literadados",
    description: "Acha pessoas (autoras, autores, jurados), livros, editoras, edições de prêmio, estados, municípios, indicadores de leitura, eventos, concursos literários e clubes do livro pelo nome. Devolve o id e o link de cada resultado, para usar nas outras ferramentas.",
    inputSchema: { type: "object", properties: { texto: texto("Nome ou trecho (sem acento funciona)."), tipo: texto("Opcional: Pessoa, Livro, Editora, Edição, Estado, Município, Indicador, Evento…"), limite: inteiro("Até 20 (padrão 10).") }, required: ["texto"] },
    async run(a, env) {
      if (typeof a.texto !== "string" || !a.texto.trim()) throw new Entrada("texto vazio");
      const { indice } = await dadosPainel(env);
      const tipo = a.tipo && M.normalizar(a.tipo);
      const lim = Math.min(Math.max(a.limite ?? 10, 1), 20);
      const res = M.buscar(indice, a.texto.slice(0, 200), MAX_ITENS).filter((e) => !tipo || M.normalizar(e.tipo) === tipo).slice(0, lim);
      return { resultados: res.map((e) => ({ tipo: e.tipo, nome: e.rotulo, detalhe: e.sub || undefined, ...destino(e.href) })) };
    },
  },
  {
    name: "perfil_pessoa", title: "Perfil de pessoa",
    description: "Perfil de uma pessoa da base: gênero (e se é atribuído), raça só por autodeclaração com fonte e trecho, nascimento, indicações a prêmios, júris e distinções.",
    inputSchema: { type: "object", properties: { id: texto("id da pessoa (de buscar).") }, required: ["id"] },
    run: (a, env) => api(env, `pessoas/${id(a.id, "id")}`, `pessoa não encontrada: ${a.id}. Use buscar.`),
  },
  {
    name: "edicao", title: "Edição de um prêmio",
    description: "Uma edição de prêmio: categorias, indicações (obra, pessoas, editora, resultado), júri, texto de contexto e resumo (mulheres, negras como piso, UF). Ano sem lista devolve o motivo.",
    inputSchema: { type: "object", properties: { premio: texto("id do prêmio (jabuti, oceanos, sao-paulo, biblioteca-nacional, sesc, leya, saramago, abl…)."), ano: inteiro("Ano da edição.") }, required: ["premio", "ano"] },
    async run(a, env) {
      const p = id(a.premio, "premio"), y = ano(a.ano);
      if (y == null) throw new Entrada("ano obrigatório");
      const j = await ler(env, `/api/v1/premios/${p}/${y}.json`);
      if (j) return { ...j.dados, licenca: j.licenca, link: j.link, fontes: j.fontes, avisos: j.avisos };
      const pr = await ler(env, `/api/v1/premios/${p}.json`);
      if (!pr) throw new Entrada(`prêmio desconhecido: ${p}. Veja literadados://premios.`);
      const sem = pr.dados.sem_lista.find((s) => s.ano === y);
      if (sem) return { premio: p, ano: y, sem_lista: true, ...sem };
      throw new Entrada(`sem dados de ${p} em ${y}. Anos com lista: ${pr.dados.edicoes.map((e) => e.ano).join(", ")}`);
    },
  },
  {
    name: "obra", title: "Livro",
    description: "Um livro da base: título, ano de publicação e todas as indicações a prêmios, com pessoas, editora e resultado.",
    inputSchema: { type: "object", properties: { id: texto("id da obra (de buscar).") }, required: ["id"] },
    run: (a, env) => api(env, `obras/${id(a.id, "id")}`, `obra não encontrada: ${a.id}. Use buscar.`),
  },
  {
    name: "estatisticas", title: "Estatísticas de um prêmio",
    description: "Perfil de quem chega a um prêmio num recorte: pessoas distintas, % de mulheres, negras (piso), cobertura racial, UFs de nascimento. Mesmos números do painel. Um prêmio por vez; para vários, use comparar_premios.",
    inputSchema: { type: "object", properties: {
      premio: texto("id do prêmio."), de: inteiro("Ano inicial (opcional)."), ate: inteiro("Ano final (opcional)."),
      categoria: texto("Categoria normalizada (ex.: Romance, Poesia, Conto). Opcional."),
      etapa: texto("lista (padrão), finalista, premiada ou vencedora.", { enum: M.ETAPAS.map((e) => e.id) }),
      papel: texto("autor (padrão), ilustrador ou todos.", { enum: ["autor", "ilustrador", "todos"] }),
    }, required: ["premio"] },
    async run(a, env) {
      const { linhas } = await dadosPainel(env);
      if (!a.premio) throw new Entrada("premio obrigatório; para vários prêmios use comparar_premios");
      const { ls, etapa } = recorte(linhas, a);
      if (!ls.length) throw new Entrada("nenhuma indicação nesse recorte (confira o id do prêmio, a categoria e os anos)");
      return { recorte: { premio: a.premio, de: a.de ?? null, ate: a.ate ?? null, categoria: a.categoria ?? null, etapa, papel: a.papel ?? "autor" },
        ...numeros(ls), licenca: LICENCA, link: `${SITE}/premios/${a.premio}/`, regras: "Negras = piso; gênero atribuído entra nas contagens; UF de nascimento. Veja literadados://metodo." };
    },
  },
  {
    name: "comparar_premios", title: "Comparar prêmios",
    description: "Os mesmos números de estatisticas, uma linha por prêmio (nunca somados), no mesmo recorte de anos e etapa.",
    inputSchema: { type: "object", properties: {
      premios: { type: "array", items: { type: "string" }, description: "ids dos prêmios; vazio = todos." },
      de: inteiro("Ano inicial (opcional)."), ate: inteiro("Ano final (opcional)."),
      etapa: texto("lista (padrão), finalista, premiada ou vencedora.", { enum: M.ETAPAS.map((e) => e.id) }),
    } },
    async run(a, env) {
      const { D, linhas } = await dadosPainel(env);
      const ids = a.premios?.length ? a.premios.map((p) => id(p, "premio")) : D.premios.map((p) => p.id);
      const linhasPor = ids.map((p) => ({ p, ...recorte(linhas, { ...a, premio: p }) }));
      return { recorte: { de: a.de ?? null, ate: a.ate ?? null, etapa: a.etapa ?? "lista" },
        premios: linhasPor.map(({ p, ls }) => ({ premio: p, nome: D.premios.find((x) => x.id === p)?.nome ?? null, ...(ls.length ? numeros(ls) : { n_pessoas: 0 }) })),
        licenca: LICENCA, aviso: "Uma linha por prêmio: formatos, períodos e etapas diferem, então não some nem tire média entre prêmios." };
    },
  },
  {
    name: "indicadores_leitura", title: "Indicadores de leitura",
    description: "Catálogo dos indicadores do módulo Leitura (hábitos, alfabetização, escola, mercado do livro, bibliotecas): definição, fonte, nível territorial, anos e limitações.",
    inputSchema: { type: "object", properties: { tema: texto("Opcional: habitos, alfabetizacao, escola, mercado ou bibliotecas.") } },
    async run(a, env) {
      const j = await ler(env, "/api/v1/leitura/indicadores.json");
      return { indicadores: j.dados.filter((i) => !a.tema || i.tema === a.tema).map(({ territorios, ...i }) => i), licenca: j.licenca, fontes: j.fontes };
    },
  },
  {
    name: "serie_leitura", title: "Série de um indicador de leitura",
    description: "Série histórica de um indicador num território: Brasil (BR), região (código IBGE 1–5), UF (sigla ou código) ou município (código IBGE de 7 dígitos). Valor, numerador, denominador, amostra, margem e fonte.",
    inputSchema: { type: "object", properties: {
      indicador: texto("id do indicador (de indicadores_leitura)."), territorio: texto("BR, sigla da UF, código IBGE da região, UF ou município."),
      dimensao: texto("Recorte (padrão total): ex. sexo, faixa_etaria, rede, cor_raca."), categoria: texto("Categoria do recorte (padrão total)."),
    }, required: ["indicador", "territorio"] },
    async run(a, env) {
      const ind = id(a.indicador, "indicador");
      const t = String(a.territorio ?? "").trim().toUpperCase();
      const codigo = UFS[t] ?? t;
      if (!/^(BR|\d{1,2}|\d{7})$/.test(codigo)) throw new Entrada("territorio: BR, sigla da UF ou código IBGE");
      const arq = codigo === "BR" || codigo.length === 1 ? "BR" : SIGLA[codigo.slice(0, 2)];
      if (!arq) throw new Entrada(`código IBGE desconhecido: ${codigo}`);
      const j = await ler(env, `/api/v1/leitura/${ind}/${arq}.json`);
      if (!j) throw new Entrada(`sem dados de ${ind} em ${t}. Veja indicadores_leitura.`);
      const { colunas, linhas, territorios, fontes_valores } = j.dados;
      const dim = a.dimensao ?? "total", cat = a.categoria ?? (dim === "total" ? "total" : null);
      const valores = linhas.map((l) => Object.fromEntries(colunas.map((c, i) => [c, c === "fonte" ? fontes_valores[l[i]] ?? null : l[i]])))
        .filter((v) => v.territorio === codigo && v.dimensao === dim && (cat == null || v.categoria === cat));
      if (!valores.length) throw new Entrada(`nada para ${t} com dimensao=${dim}${cat ? `, categoria=${cat}` : ""}`);
      return { indicador: ind, nome: j.dados.nome, unidade: j.dados.unidade, territorio: { codigo, ...territorios[codigo] },
        valores: valores.slice(0, MAX_ITENS), cortado: valores.length > MAX_ITENS || undefined, licenca: j.licenca, link: j.link, avisos: j.avisos };
    },
  },
];

const RECURSOS = [
  { uri: "literadados://metodo", name: "metodo", title: "Método e regras de uso dos números", mimeType: "text/plain" },
  { uri: "literadados://premios", name: "premios", title: "Prêmios da base, com anos e formato", mimeType: "application/json" },
];

// ---------- protocolo ----------
const ok = (id, result) => ({ jsonrpc: "2.0", id, result });
const falha = (id, code, message) => ({ jsonrpc: "2.0", id, error: { code, message } });

export async function responder(msg, env) {
  if (!msg || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") return falha(msg?.id ?? null, -32600, "pedido JSON-RPC 2.0 inválido");
  const { id: rid, method, params = {} } = msg;
  if (rid === undefined) return null; // notificação (notifications/initialized etc.): sem resposta
  try {
    switch (method) {
      case "initialize":
        return ok(rid, { protocolVersion: VERSOES.includes(params.protocolVersion) ? params.protocolVersion : VERSOES[0],
          capabilities: { tools: { listChanged: false }, resources: { listChanged: false } },
          serverInfo: { name: "literadados", title: "Literadados", version: "1.0.0", websiteUrl: SITE }, instructions: METODO });
      case "ping":
        return ok(rid, {});
      case "tools/list":
        return ok(rid, { tools: FERRAMENTAS.map(({ run, ...f }) => ({ ...f, annotations: SO_LEITURA })) });
      case "tools/call": {
        const f = FERRAMENTAS.find((x) => x.name === params.name);
        if (!f) return falha(rid, -32602, `ferramenta desconhecida: ${params.name}`);
        try {
          const r = JSON.parse(JSON.stringify(await f.run(params.arguments ?? {}, env))); // tira os undefined
          return ok(rid, { content: [{ type: "text", text: JSON.stringify(r) }], structuredContent: r });
        } catch (e) {
          if (e instanceof Entrada) return ok(rid, { content: [{ type: "text", text: e.message }], isError: true });
          throw e;
        }
      }
      case "resources/list":
        return ok(rid, { resources: RECURSOS });
      case "resources/read": {
        if (params.uri === "literadados://metodo") return ok(rid, { contents: [{ uri: params.uri, mimeType: "text/plain", text: METODO }] });
        if (params.uri === "literadados://premios") {
          const j = await ler(env, "/api/v1/premios.json");
          return ok(rid, { contents: [{ uri: params.uri, mimeType: "application/json", text: JSON.stringify(j.dados) }] });
        }
        return falha(rid, -32002, `recurso desconhecido: ${params.uri}`);
      }
      default:
        return falha(rid, -32601, `método não suportado: ${method}`);
    }
  } catch (e) {
    console.error(e);
    return falha(rid, -32603, "erro interno");
  }
}

const json = (obj, status = 200, extra = {}) =>
  new Response(JSON.stringify(obj), { status, headers: { ...CABECALHOS, "Content-Type": "application/json; charset=utf-8", ...extra } });

// ---------- formulário "Sugerir, corrigir ou sair" (CA-34.11) ----------
// Cada pedido vira uma linha no D1 (binding PEDIDOS) e um aviso por e-mail (binding AVISO). Só a gravação decide a resposta (D54).
const CAMPOS_FORM = { pedido: 20, tipo: 20, nome: 120, registro: 200, descricao: 2000, fonte: 500, contato: 200, "campo-isca": 200 }; // nome: tamanho máximo
const OBRIGATORIOS = ["pedido", "tipo", "registro", "descricao"];
const DE = "formulario@aviso.guma.digital", PARA = "contato@guma.digital";
const TABELA = `CREATE TABLE IF NOT EXISTS pedido (id INTEGER PRIMARY KEY, recebido_em TEXT NOT NULL, pedido TEXT NOT NULL, tipo TEXT NOT NULL, nome TEXT, assunto TEXT NOT NULL,
  mensagem TEXT NOT NULL, fonte TEXT, contato TEXT, robo INTEGER NOT NULL)`;
const recusa = (motivo, status, oque = "pedido", volta = "/sobre.html#sugerir") => new Response(`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Envio não recebido — Literadados</title>
<h1>O ${oque} não foi recebido</h1><p data-motivo>${motivo} Se não der certo de novo, escreva para <a href="mailto:contato@guma.digital">contato@guma.digital</a>.</p><p><a href="${volta}">Voltar ao formulário</a></p></html>`,
  { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'" } });

async function avisar(env, p) {
  try {
    await env.AVISO.send({ from: { email: DE, name: "Literadados" }, to: PARA, ...(/^[^\s@,;<>]+@[^\s@,;<>]+$/.test(p.contato) ? { replyTo: p.contato } : {}),
      subject: `[Literadados] ${p.pedido}: ${p.registro}`.replace(/\s+/g, " "),
      text: `Pedido: ${p.pedido}\nSobre: ${p.tipo}\nNome: ${p.nome || "–"}\nContato: ${p.contato || "–"}\nFonte: ${p.fonte || "–"}\nAssunto: ${p.registro}\n\n${p.descricao}` });
  } catch (e) { console.error("aviso não enviado (o pedido está no D1):", e.message); }
}
async function formulario(req, env, ctx) {
  if (req.method !== "POST") return Response.redirect(new URL("/sobre.html#sugerir", req.url).href, 303);
  if (env.LIMITE_FORM && !(await env.LIMITE_FORM.limit({ key: req.headers.get("cf-connecting-ip") ?? "sem-ip" })).success) return recusa("Foram muitos envios em pouco tempo: tente de novo em 1 minuto.", 429);
  if (+(req.headers.get("content-length") ?? 0) > MAX_CORPO) return recusa("O texto é longo demais.", 413);
  const veio = new URLSearchParams(await req.text()), p = {};
  for (const [k, max] of Object.entries(CAMPOS_FORM)) p[k] = (veio.get(k) ?? "").trim().slice(0, max);
  if (OBRIGATORIOS.some((k) => !p[k])) return recusa("Faltou preencher um campo obrigatório.", 400);
  const robo = p["campo-isca"] ? 1 : 0; // campo invisível preenchido: fica guardado e marcado, sem aviso
  try {
    await env.PEDIDOS.batch([env.PEDIDOS.prepare(TABELA),
      env.PEDIDOS.prepare("INSERT INTO pedido (recebido_em, pedido, tipo, nome, assunto, mensagem, fonte, contato, robo) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(new Date().toISOString(), p.pedido, p.tipo, p.nome, p.registro, p.descricao, p.fonte, p.contato, robo)]);
  } catch (e) {
    console.error("formulário não gravado:", e.message); // sem os dados do pedido
    return recusa("Houve uma falha no envio: tente de novo mais tarde.", 502);
  }
  if (!robo) ctx.waitUntil(avisar(env, p));
  return Response.redirect(new URL("/mapeamento-obrigado.html", req.url).href, 303);
}

// ---------- textos de leitores para o blog (RF-49, CA-49.10 a CA-49.12, D65) ----------
// O texto vem anexado: o arquivo vai para o R2 privado (binding TEXTOS), os campos para a tabela `texto` do mesmo D1, e o aviso leva o anexo
// e o cabeçalho do rascunho. Nada é publicado daqui, e o arquivo nunca é servido pelo site.
const CAMPOS_TEXTO = { tipo: 20, titulo: 160, lugar: 120, descricao: 2000, fontes: 2000, assinatura: 120, bio: 200, email: 200, resposta: 120, aceite: 3, "campo-isca": 200 };
const OBRIGATORIOS_TEXTO = ["titulo", "assinatura", "email"];
const TIPOS_TEXTO = ["analise", "opiniao", "relatorio", "resenha"]; // os de blog.TIPOS (conferidos em tests/contribuir.test.mjs)
const MAX_ARQUIVO = 10 * 1024 * 1024; // o de blog.LIMITE_ARQUIVO_MB; em base64 cabe no aviso, que vai até 25 MiB
// Extensão → tipo e a marca do formato. O tipo dito pelo navegador não conta. Sem .doc antigo, que pode levar macro.
// A marca abre o arquivo; no PDF ela pode vir até o byte 1.024, como nos leitores de PDF (há repositório que entrega o arquivo com sobra antes).
const ARQUIVOS = {
  docx: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", "PK\x03\x04"], odt: ["application/vnd.oasis.opendocument.text", "PK\x03\x04"],
  pdf: ["application/pdf", "%PDF"], txt: ["text/plain", ""], md: ["text/markdown", ""],
};
const EMAIL = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
const TABELA_TEXTO = `CREATE TABLE IF NOT EXISTS texto (id INTEGER PRIMARY KEY, recebido_em TEXT NOT NULL, tipo TEXT NOT NULL, titulo TEXT NOT NULL, lugar TEXT, arquivo TEXT NOT NULL,
  descricao TEXT, fontes TEXT, assinatura TEXT NOT NULL, bio TEXT, email TEXT NOT NULL, resposta TEXT, licenca TEXT NOT NULL, robo INTEGER NOT NULL)`;
const linha = (s) => s.replace(/\s+/g, " ").trim();

export function arquivoDoTexto(p, dia) {
  const slug = linha(p.titulo).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70).replace(/-$/, "") || "texto";
  const cab = [["titulo", p.titulo], ["data", dia], ["autor", p.assinatura], ["bio", p.bio], ["tipo", p.tipo], ["origem", "leitor"], ["lugares", "BR"], ["resumo", ""], ["resposta_a", p.resposta], ["rascunho", "sim"]]
    .filter(([k, v]) => v || k === "resumo").map(([k, v]) => `${k}: ${linha(v)}`).join("\n");
  return { slug, md: `---\n${cab}\n---\n${p.fontes ? `\n\n## Fontes\n\n${p.fontes}\n` : ""}` };
}

async function avisarTexto(env, p, agora, anexo) {
  try {
    const { slug, md } = arquivoDoTexto(p, agora.slice(0, 10));
    await env.AVISO.send({ from: { email: DE, name: "Literadados" }, to: PARA, replyTo: p.email, subject: linha(`[Literadados] texto para o blog: ${p.titulo}`), attachments: [anexo],
      text: `Texto de leitor para revisar, em anexo. Responder a este e-mail escreve para quem enviou.\n\nAssinatura: ${linha(p.assinatura)}\nE-mail (não publicar): ${p.email}\nLugar informado: ${linha(p.lugar) || "–"}\nCópia do anexo: ${p.arquivo} (Cloudflare, R2)\n\nDescrição e observações (não publicar):\n${p.descricao || "–"}\n\nPara revisar: abra o anexo só se confiar nele, porque veio de fora. Salve o que vem depois da linha em blog/rascunhos/${slug}.md (fora do git), cole o texto do anexo logo abaixo do cabeçalho, troque "lugares" pelos códigos do IBGE, escreva o resumo e veja com "python server.py rascunhos". Para publicar: mova para blog/, ponha "rascunho: nao" e rode o build.\n\n----------\n${md}` });
  } catch (e) { console.error("aviso não enviado (o texto está no R2 e no D1):", e.message); }
}

async function contribuir(req, env, ctx) {
  const nao = (motivo, status) => recusa(motivo, status, "texto", "/blog/enviar/");
  if (req.method !== "POST") return Response.redirect(new URL("/blog/enviar/", req.url).href, 303);
  if (env.LIMITE_FORM && !(await env.LIMITE_FORM.limit({ key: `texto:${req.headers.get("cf-connecting-ip") ?? "sem-ip"}` })).success) return nao("Foram muitos envios em pouco tempo: tente de novo em 1 minuto.", 429);
  const grande = "O arquivo passa de 10 MB.";
  if (+(req.headers.get("content-length") ?? 0) > MAX_ARQUIVO + MAX_CORPO) return nao(grande, 413);
  let veio;
  try { veio = await req.formData(); } catch { return nao("O envio chegou incompleto.", 400); }
  const p = {}, arquivo = veio.get("arquivo");
  for (const k of Object.keys(CAMPOS_TEXTO)) p[k] = String(veio.get(k) ?? "").replace(/\r\n/g, "\n").trim();
  if (OBRIGATORIOS_TEXTO.some((k) => !p[k]) || !TIPOS_TEXTO.includes(p.tipo)) return nao("Faltou preencher um campo obrigatório.", 400);
  if (p.aceite !== "sim") return nao("Faltou aceitar a licença do texto.", 400);
  if (!EMAIL.test(p.email)) return nao("O e-mail parece incompleto.", 400);
  // Texto cortado seria texto perdido: acima do limite, recusa e diz (no formulário, o navegador já não deixa passar).
  if (Object.entries(CAMPOS_TEXTO).some(([k, max]) => k !== "campo-isca" && p[k].length > max)) return nao("Um dos campos passou do tamanho máximo.", 413);
  if (!arquivo?.size) return nao("Faltou anexar o texto, ou o arquivo está vazio.", 400);
  if (arquivo.size > MAX_ARQUIVO) return nao(grande, 413);
  const ext = arquivo.name.split(".").pop().toLowerCase(), [tipo, inicio] = Object.hasOwn(ARQUIVOS, ext) ? ARQUIVOS[ext] : [];
  const bytes = await arquivo.arrayBuffer();
  const marca = tipo ? String.fromCharCode(...new Uint8Array(bytes, 0, Math.min(1024, bytes.byteLength))).indexOf(inicio) : -1;
  if (ext === "pdf" ? marca < 0 : marca !== 0) return nao("Não reconhecemos o arquivo: envie em .docx, .odt, .pdf, .txt ou .md.", 415);
  if (!/^[a-z0-9-]*$/.test(p.resposta)) p.resposta = "";
  const agora = new Date().toISOString(), robo = p["campo-isca"] ? 1 : 0, nome = `${arquivoDoTexto(p, agora.slice(0, 10)).slug}.${ext}`; // o nome original não é usado
  p.arquivo = `${agora.slice(0, 10)}/${crypto.randomUUID()}/${nome}`;
  try {
    await env.TEXTOS.put(p.arquivo, bytes, { httpMetadata: { contentType: tipo } });
    await env.PEDIDOS.batch([env.PEDIDOS.prepare(TABELA_TEXTO),
      env.PEDIDOS.prepare("INSERT INTO texto (recebido_em, tipo, titulo, lugar, arquivo, descricao, fontes, assinatura, bio, email, resposta, licenca, robo) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(agora, p.tipo, p.titulo, p.lugar, p.arquivo, p.descricao, p.fontes, p.assinatura, p.bio, p.email, p.resposta, LICENCA, robo)]);
  } catch (e) {
    console.error("texto não gravado:", e.message); // sem o texto nem o e-mail
    await env.TEXTOS?.delete(p.arquivo).catch(() => {}); // não guardar arquivo de um envio que dizemos não ter recebido
    return nao("Houve uma falha no envio: tente de novo mais tarde.", 502);
  }
  if (!robo) ctx.waitUntil(avisarTexto(env, p, agora, { filename: nome, type: tipo, disposition: "attachment", content: bytes }));
  return Response.redirect(new URL("/blog/recebido/", req.url).href, 303);
}

// ---------- avaliação das respostas da Diadorim (CA-12.22, D58) ----------
// Só guarda, na tabela `feedback` do mesmo D1; sem e-mail por voto. O IP serve ao limite de envios e não é gravado.
const CAMPOS_FEEDBACK = { voto: 4, categoria: 20, comentario: 4000, pergunta: 1000, resposta: 8000, consultas: 6000, modelo: 120, pagina: 20 };
const TABELA_FEEDBACK = `CREATE TABLE IF NOT EXISTS feedback (id INTEGER PRIMARY KEY, recebido_em TEXT NOT NULL, voto TEXT NOT NULL, categoria TEXT, comentario TEXT, pergunta TEXT, resposta TEXT,
  consultas TEXT, modelo TEXT, pagina TEXT)`;
async function feedback(req, env) {
  const dizer = (status, erro) => new Response(JSON.stringify(erro ? { erro } : { ok: true }), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
  if (req.method !== "POST") return dizer(405, "use POST");
  if (!/^application\/json\b/i.test(req.headers.get("content-type") ?? "")) return dizer(415, "use application/json"); // outro site não consegue mandar isto sem permissão (CORS)
  if (env.LIMITE_FORM && !(await env.LIMITE_FORM.limit({ key: `feedback:${req.headers.get("cf-connecting-ip") ?? "sem-ip"}` })).success) return dizer(429, "muitos envios em pouco tempo");
  if (+(req.headers.get("content-length") ?? 0) > MAX_CORPO) return dizer(413, "texto longo demais");
  let veio;
  try { veio = JSON.parse(await req.text()); } catch { return dizer(400, "JSON inválido"); }
  const p = Object.entries(CAMPOS_FEEDBACK).map(([k, max]) => (typeof veio?.[k] === "string" ? veio[k].trim().slice(0, max) : ""));
  if (!["bom", "ruim"].includes(p[0])) return dizer(400, "voto deve ser bom ou ruim");
  try {
    await env.PEDIDOS.batch([env.PEDIDOS.prepare(TABELA_FEEDBACK),
      env.PEDIDOS.prepare("INSERT INTO feedback (recebido_em, voto, categoria, comentario, pergunta, resposta, consultas, modelo, pagina) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(new Date().toISOString(), ...p)]);
  } catch (e) {
    console.error("feedback não gravado:", e.message);
    return dizer(502, "não foi gravado");
  }
  return dizer(201);
}

// Áudio dos textos do blog (CA-49.21): os arquivos estáticos do Workers ignoram Range, e sem 206 o Safari não toca e ninguém avança.
async function audio(req, env) {
  const r = await env.ASSETS.fetch(req);
  if (r.status !== 200) return r;
  const h = new Headers(r.headers);
  h.set("Accept-Ranges", "bytes");
  const pedido = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? ""), se = req.headers.get("if-range");
  if (req.method !== "GET" || !pedido || pedido[0] === "bytes=-" || (se && se !== h.get("etag"))) return new Response(r.body, { headers: h });
  const bytes = await r.arrayBuffer(), n = bytes.byteLength; // ponytail: lê o arquivo todo a cada trecho (uns 5 MB); R2 se os áudios crescerem
  const de = pedido[1] ? +pedido[1] : Math.max(0, n - pedido[2]), ate = pedido[1] && pedido[2] ? Math.min(+pedido[2], n - 1) : n - 1;
  h.delete("Content-Length");
  if (de > ate) { h.set("Content-Range", `bytes */${n}`); return new Response(null, { status: 416, headers: h }); }
  h.set("Content-Range", `bytes ${de}-${ate}/${n}`);
  return new Response(bytes.slice(de, ate + 1), { status: 206, headers: h });
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (url.pathname === "/formulario") return formulario(req, env, ctx);
    if (url.pathname === "/contribuir") return contribuir(req, env, ctx);
    if (url.pathname === "/feedback") return feedback(req, env);
    if (url.pathname.endsWith("/audio.mp3")) return audio(req, env);
    if (url.pathname !== "/mcp") return env.ASSETS.fetch(req);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CABECALHOS });
    if (req.method !== "POST") return new Response("MCP do Literadados: use POST com JSON-RPC (Streamable HTTP, sem estado). Documentação: " + SITE + "/api/",
      { status: 405, headers: { ...CABECALHOS, Allow: "POST, OPTIONS", "Content-Type": "text/plain; charset=utf-8" } });
    if (env.LIMITE) { // CA-36.7: 60 por minuto por IP
      const { success } = await env.LIMITE.limit({ key: req.headers.get("cf-connecting-ip") ?? "sem-ip" });
      if (!success) return json(falha(null, -32000, "limite de 60 chamadas por minuto; tente de novo em 1 minuto"), 429, { "Retry-After": "60" });
    }
    if (+(req.headers.get("content-length") ?? 0) > MAX_CORPO) return json(falha(null, -32600, "corpo acima de 64 KB"), 413);
    const corpo = await req.text();
    if (new TextEncoder().encode(corpo).length > MAX_CORPO) return json(falha(null, -32600, "corpo acima de 64 KB"), 413);
    let msg;
    try { msg = JSON.parse(corpo); } catch { return json(falha(null, -32700, "JSON inválido"), 400); }
    const r = Array.isArray(msg) ? (await Promise.all(msg.map((m) => responder(m, env)))).filter(Boolean) : await responder(msg, env);
    if (r == null || (Array.isArray(r) && !r.length)) return new Response(null, { status: 202, headers: CABECALHOS });
    return json(r);
  },
};
