# Proposta — API pública e servidor MCP do Literadados

Rascunho para decisão (11/12/2026). Nada aqui foi implementado. Se aprovado, segue o caminho de sempre:
requisito e critérios em `spec.md`, decisão em `design.md`, tarefas em `tasks.md`, depois código.

## 0. Decisões que vêm antes (do responsável)

1. **Licença.** O repositório não declara licença; o README diz que os dados são públicos "sem permissão explícita de
   reúso". Uma API pública é um convite ao reúso, então precisa de licença antes. Sugestão: **CC BY 4.0** para os dados
   próprios (curadoria, listas, raça e gênero com fonte) e MIT para o código. Duas ressalvas entram na própria resposta da API:
   - **Dados de terceiros** (Retratos da Leitura, INAF, SAEB, PISA, mercado do livro) seguem a licença de cada fonte.
     O catálogo da API diz qual é a fonte e o termo de uso de cada indicador.
   - **Fotos e capas com direitos reservados** (D34) não saem na API: só o link da página de origem e o crédito.
     Fotos livres do Commons saem com autor e licença.
2. **Endereço.** `literadados.gustavosimas.com/api/v1/...` e `/mcp`, no mesmo Worker do site (§8).
3. **Hospedagem.** Pedido de 11/12/2026: o site inteiro sai do Netlify para o **Cloudflare Workers** (§8), e o DNS
   de gustavosimas.com vai para o Cloudflare (§9). A conta já tem Workers Paid e Workers Builds (usados pelo
   Scientata) e as zonas scientata.com e simetrics.app, segundo o pedido; não conferi a conta daqui. As §4 e §5
   ficam como comparação e como custo do que se deixa de pagar.
4. **Ordem.** Migrar primeiro (site idêntico no Cloudflare), depois a API e o MCP. Misturar as duas mudanças
   dificulta saber o que quebrou.

## 1. Princípios

- **Só leitura e sem conta.** Nenhuma chave de API na v1; nada que grave.
- **As regras do painel valem na API.** Todo percentual vem com `n`; negras é **piso** ("pelo menos"); gênero atribuído
  vem marcado; raça só por autodeclaração com fonte e trecho; UF é de nascimento. A API não oferece nenhum número que o
  painel não ofereceria.
- **Fonte em toda resposta.** Cada objeto traz `fontes` (URLs) e `link` (página do site), para que gente e IAs citem.
- **Mesmos números do site.** Estatísticas saem de `metricas.js`, que já tem paridade testada com `v_participacao`.
- **Estático primeiro.** Quase tudo o que alguém pediria a uma API do Literadados cabe em arquivos gerados pelo build:
  servidos pela CDN, sem servidor, sem fila e com custo quase zero.

## 2. API (v1, JSON estático gerado pelo `build.py`)

Todos os endpoints são `GET`, com CORS aberto (`Access-Control-Allow-Origin: *`) e envelope comum:

```json
{ "versao": "1", "gerado_em": "2026-12-11T20:16:00-03:00", "licenca": "CC BY 4.0",
  "citar_como": "Literadados (literadados.gustavosimas.com)", "dados": { … }, "fontes": ["…"], "avisos": ["…"] }
```

| Endpoint | Conteúdo | Tamanho aprox. |
|---|---|---|
| `/api/v1/index.json` | Catálogo: endpoints, versão, licença, tabelas para download | 3 KB |
| `/api/v1/premios.json` | Prêmios: id, nome, país, período, formato do pódio, obras inéditas ou publicadas | 5 KB |
| `/api/v1/premios/{premio}.json` | Edições do prêmio, com vagas e fonte, e anos sem lista com o motivo (`edicao_ausente`) | 5–30 KB |
| `/api/v1/premios/{premio}/{ano}.json` | Edição: categorias, indicações (obra, pessoas, papel, etapa, colocação, editora), júri, texto de contexto | 2–40 KB |
| `/api/v1/pessoas.json` | Índice leve: id, nome, nº de indicações e de júris | ~150 KB |
| `/api/v1/pessoas/{id}.json` | Perfil: Wikidata, gênero (com evidência e fonte), raça (só autodeclaração, com trecho), nascimento, participações e júris em todos os prêmios | 1–5 KB |
| `/api/v1/obras/{id}.json` | Obra: título, autoria por prêmio, editora, indicações | 1 KB |
| `/api/v1/editoras/{id}.json` | Editora: grupo, sede, obras indicadas por prêmio | 1–10 KB |
| `/api/v1/estatisticas/{premio}.json` | Série por ano: % de mulheres (n), piso de negras (n), UFs; lista × premiadas | 5–20 KB |
| `/api/v1/leitura/indicadores.json` | Indicadores da Leitura: tema, fonte, nível territorial, anos, termo de uso | 15 KB |
| `/api/v1/leitura/{indicador}/{territorio}.json` | Série com valor, `n`, margem e fonte (Brasil, UF ou município) | 1–5 KB |
| `/api/v1/eventos.json`, `/api/v1/mapeamento/{municipio}.json` | Eventos e mapeamento (o que já vai para o site) | existentes |
| Downloads em massa | Parquet (`/banco/*.parquet`, 2,6 MB no total) e CSV no GitHub | existentes |

- **Volume:** cerca de 6 mil arquivos pequenos (2,3 mil pessoas, 3,1 mil obras, 311 edições). O build já gera ~1.800
  páginas estáticas do mesmo jeito (`seo.py`), e o Netlify só envia o que mudou.
- **Contrato:** um `openapi.yaml` gerado junto, e uma página `/api/` com exemplos (`curl`, Python, R).
- **Versão:** mudança que quebra contrato vira `/api/v2/`, e a v1 continua por 12 meses.
- **Testes:** esquema JSON de cada endpoint; paridade de `/estatisticas` com `v_participacao` (como o
  CA-RNF-06.2); teste de que nenhuma URL de foto com direitos reservados sai na API.

## 3. Servidor MCP (Streamable HTTP, sem estado)

Endereço `/mcp`, `POST` JSON-RPC, sem sessão, sem autenticação, todas as ferramentas com `readOnlyHint: true`.
Feito com o SDK oficial (`@modelcontextprotocol/sdk`) numa função só. Os dados vêm dos JSON da API (§2), empacotados
com a função, e as contas são do `metricas.js` (o mesmo do site, que já roda no Node nos testes).

| Ferramenta | Entrada | Saída |
|---|---|---|
| `buscar` | `texto`, `tipo?` (pessoa, obra, editora, prêmio, lugar) | Até 20 resultados com id e link (índice da `busca.json`) |
| `perfil_pessoa` | `id` | O mesmo de `/pessoas/{id}.json` |
| `edicao` | `premio`, `ano` | O mesmo de `/premios/{premio}/{ano}.json`, ou o motivo, se o ano não tem lista |
| `obra` | `id` | O mesmo de `/obras/{id}.json` |
| `estatisticas` | `premio?`, `de?`, `ate?`, `categoria?`, `papel?`, `etapa?` (lista, finalistas, premiadas) | % de mulheres, piso de negras e UFs, sempre com `n` e avisos (n pequeno, gênero atribuído, mistura de regimes) |
| `comparar_premios` | `medida` (genero, raca, uf), `premios[]`, `de?`, `ate?` | Uma linha por prêmio, nunca somando prêmios diferentes |
| `indicadores_leitura` | `tema?` | Lista de indicadores com fonte e anos |
| `serie_leitura` | `indicador`, `territorio` (código IBGE ou sigla), `recorte?` | Série com `n`, margem e fonte |

- **Recursos MCP:** `literadados://metodo` (as regras de raça, gênero e piso, em texto curto) e `literadados://premios`.
  Assim o modelo lê o método antes de interpretar um número.
- **Limites por resposta:** até 200 linhas (igual à Diadorim), até 10 s.
- **Fora da v1:** SQL livre (DuckDB). O binário do DuckDB para Node é grande demais para uma função comum, e SQL aberto
  facilita abuso caro. Quem precisa de SQL baixa os Parquet (2,6 MB) ou usa a Diadorim no site. Pode entrar na v2 se
  houver procura, com o mesmo filtro do `validarSQL`.
- **Divulgação:** registro no MCP Registry oficial, link no `llms.txt` e na página `/api/`.

## 4. Onde hospedar

| | **A. Tudo no Netlify** (mesmo site) | **B. API e MCP no Cloudflare Workers** |
|---|---|---|
| API estática | Arquivos do próprio deploy | Static assets do Worker: requisições e banda grátis e sem limite |
| MCP | Netlify Function (Node), padrão documentado pelo Netlify | Worker (JS), padrão parecido |
| Infra nova | Nenhuma | Conta Cloudflare, `wrangler deploy` numa GitHub Action, subdomínio `api.` |
| Limite de taxa | `rateLimit` na config da função, por IP (janela até 180 s); conferir se o plano da conta inclui | Binding de rate limiting do Workers |
| Risco | No plano Free, créditos esgotados **pausam o site inteiro** até o mês seguinte: um robô na API derruba o painel | Tráfego da API não toca o site; no plano grátis o excedente é recusado, sem cobrança |
| Custo em escala | Banda e requisições cobradas (§5) | US$ 0 até 100 mil req/dia; US$ 5/mês com 10 milhões de req/mês |

**Decisão (11/12/2026): B, com o site junto.** Em vez de só a API e o MCP no Cloudflare, o site inteiro migra (§8):
um Worker só, um deploy só, e o plano Workers Paid da conta já cobre o volume dos três cenários da §5.

## 5. Estimativa de custo (Netlify por créditos, tabela oficial de dez/2026)

Unidades: deploy de produção = 15 créditos; banda = 20 créditos/GB; requisições = 2 créditos/10 mil; compute de
função = 10 créditos/GB-hora. Planos: Free 300 créditos/mês (para ao acabar), Personal US$ 9 (1.000), Pro US$ 20
(3.000 ou mais); pacotes extras de 500 créditos por US$ 5.

**Base de hoje (sem API):** ~10 deploys de produção no último mês ≈ **150 créditos**, mais a banda e as requisições
das visitas ao site (não medidas daqui; o painel do Netlify mostra).

**Só a API e o MCP**, supondo respostas de 5 KB na API e 10 KB no MCP, função com 256 MB e 0,3 s por chamada:

| Cenário/mês | Chamadas API | Chamadas MCP | Requisições | Banda | Compute | **Créditos** | Cloudflare (B) |
|---|---|---|---|---|---|---|---|
| Baixo | 20 mil | 2 mil | 4 | 3 | < 1 | **≈ 8** | US$ 0 |
| Médio | 300 mil | 50 mil | 70 | 40 | 10 | **≈ 120** | US$ 0 |
| Alto | 3 milhões | 500 mil | 700 | 400 | 105 | **≈ 1.200** | US$ 0–5 |
| Raspagem | 1.000 downloads completos dos Parquet (31 arquivos, 2,6 GB) | — | 6 | 52 | — | **≈ 58** | US$ 0 |

Leitura: no cenário médio, o Free (300) já fica apertado com os deploys; o Personal (US$ 9) cobre. No alto, o
Pro (US$ 20, 3.000 créditos) cobre com folga. No Cloudflare, os três cenários cabem no grátis ou nos US$ 5.

## 6. Limites propostos

| O quê | Limite | Por quê |
|---|---|---|
| API estática | Sem limite de taxa (CDN); alarme de créditos no Netlify em 50% e 80% | Arquivo estático é barato; o risco é o volume total |
| MCP por IP | 60 chamadas/min e 2.000/dia | Uma conversa de IA faz 5–20 chamadas; isso cabe e corta robôs |
| MCP por resposta | 200 linhas, 10 s, 256 MB | Igual à Diadorim; mantém o custo por chamada previsível |
| Corpo da requisição MCP | 64 KB | Nenhuma ferramenta precisa de mais |
| Teto de gasto | Cloudflare grátis: recusa ao passar; Netlify pago: avaliar recarga automática | Evita conta surpresa |

Quem precisar de mais baixa os Parquet, que são a base inteira em 2,6 MB.

## 7. Fases e esforço

| Fase | Entrega | Esforço |
|---|---|---|
| F0 | Licença (§0) | Decisão do responsável |
| M1 | Site no Worker em `*.workers.dev`, `_headers` com o CSP, testes e conferência lado a lado com o Netlify (§8, §10) | 1 dia |
| M2 | Zona gustavosimas.com no Cloudflare, troca de nameservers, `literadados.` no Worker, Netlify desligado depois de 1 semana (§9) | ½ dia + espera |
| F1 | API estática gerada pelo build, `openapi.yaml`, página `/api/`, testes de esquema e paridade | 1–2 dias |
| F2 | MCP (8 ferramentas e 2 recursos), limite de taxa, testes com o MCP Inspector, deploy | 2–3 dias |
| F3 | Registro no MCP Registry, `llms.txt`, alarme de uso no Cloudflare, uma semana olhando o uso | ½ dia |

## 8. Migração do site: Netlify → Cloudflare Workers

Um Worker `literadados` com **static assets** (a pasta `web/`) e um script pequeno que só atende `/mcp`.
O resto continua igual: o build roda local, `web/` vai versionado, `main` publica.

```jsonc
// wrangler.jsonc (na raiz)
{
  "name": "literadados",
  "main": "worker/index.js",              // só /mcp; o resto são arquivos
  "compatibility_date": "2026-12-01",
  "assets": {
    "directory": "web",
    "not_found_handling": "404-page",     // usa web/404.html, como o Netlify
    "html_handling": "auto-trailing-slash",
    "run_worker_first": ["/mcp"]          // o script só roda em /mcp; arquivo estático não paga invocação
  },
  "routes": [{ "pattern": "literadados.gustavosimas.com", "custom_domain": true }]
}
```

| Hoje (Netlify) | No Cloudflare |
|---|---|
| Deploy ao dar push em `main` (`command = ""`, publica `web/`) | **Workers Builds** ligado ao repositório: comando de deploy `npx wrangler deploy`, sem comando de build |
| Prévia de deploy por PR | Workers Builds publica versão de prévia por ramo/PR (URL `*.workers.dev`) |
| `netlify.toml` `[[headers]]` | `web/_headers` (gravado pelo build, §10) |
| `server.py` lê os cabeçalhos do `netlify.toml` | `server.py` lê o `web/_headers` (parser de ~15 linhas) |
| `test_csp_cobre_todo_script_inline` lê o `netlify.toml` | Lê o `_headers`; acrescentar teste de linha ≤ 2.000 caracteres |
| Workflow mensal abre PR; deploy no merge | Igual (é o merge em `main` que publica) |
| Compressão e HTTP/3 | Igual (Brotli e HTTP/3 automáticos) |

- **Volume:** 4.364 arquivos e 66 MB hoje; com a API, ~10,5 mil. O limite é 100 mil arquivos por versão no
  Workers Paid (20 mil no grátis) e 25 MiB por arquivo; o maior arquivo de `web/` tem menos de 25 MB.
- **Custo:** arquivo estático não conta requisição nem banda. Só `/mcp` conta: até 10 milhões de requisições/mês
  e 30 milhões de ms de CPU já vêm nos US$ 5 do Workers Paid, que a conta já paga. Custo marginal estimado: **US$ 0**
  nos três cenários da §5. O Netlify deixa de custar o que custa hoje (os ~150 créditos/mês dos deploys e a banda).
- **Cache:** o Cloudflare serve os arquivos com revalidação por ETag por padrão, como o Netlify; os 7 dias de
  `/fontes/*` e `/fotos/*` vão no `_headers`. **Mesma armadilha do Netlify:** no `_headers`, um cabeçalho que aparece
  em duas regras que casam tem os valores juntados com vírgula; `Cache-Control` continua fora do `/*`.
- **Cabeçalhos de `/mcp`:** o `_headers` não vale para respostas geradas pelo script; o Worker põe os seus
  (`Content-Type`, CORS, `X-Content-Type-Options`). JSON não precisa do CSP da página.
- **Limite de taxa do MCP:** binding de rate limiting do Workers (60/min por IP, §6) e teto de gasto no painel.
- **Conferência antes de trocar o DNS:** abrir o site em `literadados.<conta>.workers.dev` e repetir as conferências
  do D45 (zero violação de CSP em todas as páginas, Diadorim consultando, gráficos, rotas antigas do portal, página
  estática de pessoa, 404). Comparar os cabeçalhos dos dois hosts com `curl -I` página a página.
- **Volta atrás:** o site do Netlify fica no ar, sem domínio, por uma semana. Para voltar, basta apontar o registro
  `literadados` de novo para o Netlify.

## 9. Migração do DNS de gustavosimas.com para o Cloudflare

Retrato público de 11/12/2026 (`dig`):

| Item | Hoje |
|---|---|
| Registrador | PDR Ltd. (PublicDomainRegistry), expira em 05/12/2027; sem DNSSEC (nenhum DS) |
| Nameservers | Netlify DNS (`dns1..4.p07.nsone.net`) |
| `gustavosimas.com` e `www` | Site no Netlify (A 54.232.119.62 e 15.229.173.185, `server: Netlify`) |
| `literadados` | Site do Literadados no Netlify (mesmos IPs) |
| E-mail | Hostinger: MX `mx1`/`mx2.hostinger.com`, SPF `include:_spf.mail.hostinger.com`, DKIM `hostingermail-a/b/c._domainkey` (CNAME), DMARC `p=none` |

O `dig` só acha o que se pergunta: **a lista completa sai do painel do Netlify DNS** (exportar a zona) antes de tudo.

Passos (só o domínio muda de DNS; o registro continua no registrador):

1. No Cloudflare, "Add a domain" `gustavosimas.com` no plano Free. O Cloudflare importa os registros que encontra;
   conferir linha a linha contra a exportação do Netlify DNS e acrescentar o que faltar.
2. Registros que apontam para o Netlify (`@`, `www`, enquanto o site pessoal continuar lá) ficam **só DNS (nuvem
   cinza)**: o Netlify desaconselha proxy na frente dele e precisa responder ao desafio do certificado. `@` vira
   CNAME para `apex-loadbalancer.netlify.com` (o Cloudflare achata o CNAME no ápice) ou os A que o Netlify indicar.
3. E-mail da Hostinger: MX, SPF, DKIM (CNAMEs, só DNS) e DMARC copiados iguais. Testar envio e recebimento logo depois.
4. Baixar o TTL dos registros no Netlify DNS para 300 s um dia antes.
5. Trocar os nameservers no painel do registrador (Hostinger/PDR) pelos dois que o Cloudflare indicar. Propagação:
   minutos a 48 h. O site não cai durante a troca, porque os dois DNS respondem a mesma coisa.
6. Depois que a zona ficar "Active": no Worker, `literadados.gustavosimas.com` como **Custom Domain** (o Cloudflare
   cria o registro e o certificado). Tirar o domínio do site do Netlify.
   **Atualizado (2026-12-21):** o formulário passou para o D1 do Cloudflare (D54); o site do Netlify pode sair depois do primeiro envio conferido em produção.
7. Uma semana depois, apagar a zona no Netlify DNS (com a zona lá, o Netlify continua achando que é dono do DNS) e o
   site do Literadados no Netlify.
8. Opcional: ligar DNSSEC no Cloudflare e publicar o DS no registrador.

Riscos: esquecer um registro (por isso a exportação), e-mail parado por DKIM/SPF errados (testar no mesmo dia), e o
site pessoal (`@`, `www`) perder o certificado se ficar com proxy laranja.

## 10. CSP no Cloudflare

O CSP de hoje tem **1.039 caracteres** com 12 hashes. No `_headers` cada **linha** pode ter até 2.000 caracteres,
contando nome, dois-pontos e espaços: a linha fica com ~1.070. Cada hash a mais acrescenta ~54 caracteres, então
cabem **mais ~17 scripts ou handlers inline** antes do limite.

- **Agora:** o CSP vai no `_headers`. O `seo.gravar_csp` passa a regravar a linha `Content-Security-Policy:` do
  `web/_headers` (com marcadores, como hoje no `netlify.toml`), e o build **falha** se a linha passar de 2.000.
- **Se um dia passar:** a saída certa é diminuir os inline (dos 12 hashes, 4 são handlers `on*=` e o resto
  `<script>` inline; os dois podem ir para arquivos `.js`), não ir para o Worker. CSP no código do Worker exigiria `run_worker_first: true` em todas as
  rotas: cada página passaria a contar como invocação paga, e o Worker teria de reescrever toda resposta para
  acrescentar o cabeçalho. Só vale se aparecer outra razão para isso (nonce por pedido, por exemplo).
- **Diretivas:** iguais às de hoje, sem mudança: `connect-src` continua com `extensions.duckdb.org`, `cdn.jsdelivr.net`
  e `openrouter.ai`; `/mcp` é do mesmo domínio (`'self'`).

## Fontes

- Netlify, preços: https://www.netlify.com/pricing/ e "How credits work":
  https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/how-credits-work/ (lidas em 11/12/2026)
- Netlify, limite de taxa: https://docs.netlify.com/manage/security/secure-access-to-sites/rate-limiting/
- Netlify, funções (memória e tempo): https://docs.netlify.com/build/functions/configuration/
- Netlify, MCP numa função: https://developers.netlify.com/guides/write-mcps-on-netlify/
- Cloudflare Workers, preços: https://developers.cloudflare.com/workers/platform/pricing/
- Cloudflare Workers, limites (arquivos por versão, tamanho): https://developers.cloudflare.com/workers/platform/limits/
- Cloudflare, `_headers` (100 regras, 2.000 caracteres por linha, valores juntados, não vale para o script):
  https://developers.cloudflare.com/workers/static-assets/headers/
- Cloudflare, `run_worker_first`: https://developers.cloudflare.com/workers/static-assets/routing/worker-script/
- DNS atual: `dig` e `whois` de 11/12/2026
