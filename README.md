<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/literadados-logo-escuro.png">
    <img src="docs/literadados-logo.png" width="420" alt="Literadados: logotipo (um hexágono com sete células hexagonais de dados) e o nome Literadados">
  </picture>
</p>

<p align="center"><b>Dados sobre literatura e leitura no Brasil</b><br>
Plataforma de dados abertos organizada em módulos, com fonte em cada número. O módulo <b>Prêmios</b> mostra gênero, raça autodeclarada e local de nascimento de quem escreveu as obras indicadas a prêmios literários de língua portuguesa, lado a lado. Hoje a base tem oito prêmios por livro — Jabuti (1959–2026), Oceanos (2003–2025), São Paulo de Literatura (2008–2025), Biblioteca Nacional (1995–2026), Sesc de Literatura (2004–2026), LeYa (2008–2025), José Saramago (1999–2024) e os prêmios da Academia Brasileira de Letras (1999–2026) — e, à parte, dois prêmios pelo conjunto da obra: Camões (1989–2026) e Machado de Assis (1941–2026). Há painel interativo, perfis de pessoas, livros, editoras, edições e lugares, história guiada, páginas para buscadores e IAs, e uma IA que responde perguntas com SQL sobre a base.</p>

<p align="center">
  <a href="https://literadados.guma.digital"><img alt="Site no ar" src="https://img.shields.io/website?url=https%3A%2F%2Fliteradados.guma.digital&label=literadados.guma.digital&up_message=no%20ar&down_message=fora%20do%20ar"></a>
  <a href="https://literadados.guma.digital"><img alt="Deploy no Netlify" src="https://api.netlify.com/api/v1/badges/71004ad7-14d2-473b-8ac2-5244594d3421/deploy-status"></a>
  <a href="https://github.com/GSimas/Literadados/commits/main"><img alt="Último commit" src="https://img.shields.io/github/last-commit/GSimas/Literadados?label=%C3%BAltimo%20commit"></a>
  <a href="https://github.com/GSimas/Literadados"><img alt="Tamanho do repositório" src="https://img.shields.io/github/repo-size/GSimas/Literadados?label=reposit%C3%B3rio"></a>
  <br>
  <img alt="Python 3.14" src="https://img.shields.io/badge/Python-3.14-3776AB?logo=python&logoColor=white">
  <img alt="DuckDB 1.5" src="https://img.shields.io/badge/DuckDB-1.5-FFF000?logo=duckdb&logoColor=black">
  <img alt="DuckDB-WASM 1.32" src="https://img.shields.io/badge/DuckDB--WASM-1.32-FFF000?logo=webassembly&logoColor=black">
  <img alt="Observable Plot 0.6" src="https://img.shields.io/badge/Observable%20Plot-0.6-3167B1">
  <img alt="d3 7.9" src="https://img.shields.io/badge/d3-7.9-F9A03C?logo=d3dotjs&logoColor=white">
  <img alt="JavaScript sem build" src="https://img.shields.io/badge/JavaScript-m%C3%B3dulos%20ES%2C%20sem%20build-F7DF1E?logo=javascript&logoColor=black">
  <img alt="Node 24 para testes" src="https://img.shields.io/badge/Node-24%20(testes)-339933?logo=nodedotjs&logoColor=white">
  <br>
  <img alt="Testes: pytest e node:test" src="https://img.shields.io/badge/testes-pytest%20%2B%20node%3Atest-0f6b4f">
  <img alt="Acessibilidade: axe-core WCAG 2.1 AA" src="https://img.shields.io/badge/a11y-axe--core%20WCAG%202.1%20AA-0f6b4f">
  <img alt="Spec-Driven Development" src="https://img.shields.io/badge/m%C3%A9todo-SDD%20(spec%20%E2%86%92%20design%20%E2%86%92%20tarefas)-0f6b4f">
  <img alt="Dados abertos" src="https://img.shields.io/badge/dados-abertos%2C%20com%20fonte-0f6b4f">
  <img alt="SEO, AEO e GEO" src="https://img.shields.io/badge/SEO%20%C2%B7%20AEO%20%C2%B7%20GEO-sitemap%20%C2%B7%20JSON--LD%20%C2%B7%20llms.txt-0b5c43">
</p>

---

## Estado atual (out/2026)

| | |
|---|---|
| Prêmios | **Prêmio Jabuti**: 68 edições (1959–2026; listas públicas de 2000 em diante, antes só os premiados), 1.737 indicações, 1.054 pessoas-autoras. **Prêmio Oceanos**: 24 edições (2003–2026), 1.142 indicações, 674 pessoas-autoras. **Prêmio São Paulo de Literatura**: 19 edições (2008–2026, finalistas), 372 indicações, 277 pessoas-autoras. **Prêmio Biblioteca Nacional**: 31 edições (1995–2026, sem 2003; premiados), 255 indicações, 218 pessoas-autoras. **Prêmio Sesc de Literatura**: 23 edições (2004–2026; vencedores, originais inéditos), 47 indicações, 46 pessoas-autoras. **Prémio LeYa**: 14 edições (2008–2025; vencedor e finalistas cuja autoria foi revelada, originais inéditos), 43 indicações, 37 pessoas-autoras. **Prémio José Saramago**: 14 edições (1999–2026; só vencedores; inéditos desde 2022), 14 indicações. **Prêmios da ABL**: 18 edições com prêmio por livro (1999–2015 e 2026; ficção, poesia e infantojuvenil), 61 indicações, 59 pessoas-autoras. **Conjunto da obra**, à parte das contas por livro: Prêmio Camões (38 edições, 1989–2026, com júri) e Prêmio Machado de Assis da ABL (82 distinções, 1941–2026), 112 pessoas distinguidas |
| Base toda | 3.596 indicações em 2.995 obras; **1.665 pessoas-autoras** distintas (429 passaram por mais de um prêmio), 141 ilustradoras, 24 organizadoras e 595 juradas (há quem tenha mais de um papel); 510 editoras |
| Gênero (autoras) | 1.184 com fonte, **438 atribuídos pelo primeiro nome** (marcados com \*), 43 não identificados |
| Nascimento (autoras) | 874 com UF no Brasil, 132 nascidas fora do Brasil (com país, quando há fonte) |
| Raça declarada (autoras) | 48 autodeclarações públicas ou fontes curadas, 34 pessoas negras (piso). Busca do protocolo completa para 1.329 de 1.665 |
| Edições | **208 textos de contexto** (um por edição com livro), no tom de jornalismo literário, com fontes; 49 marcados para revisão humana |
| Perfis | 1.160 QIDs do Wikidata, 378 fotos com licença livre e 403 com direitos reservados, exibidas da fonte com crédito (756 das 1.665 autoras com foto), 2.813 capas (94% das obras) |
| Fontes citadas | 261 domínios, agrupados na seção Referências |
| Páginas para buscadores e IAs | 3.030 URLs no `sitemap.xml` (prêmios, edições, pessoas, editoras, estados, perguntas, dados abertos) |

Categorias no recorte: Romance, Contos, Crônica, Poesia, Infantil, Juvenil, Infantil e Juvenil e Livro do Ano (no Jabuti); a categoria única, Romance, Poesia, Conto/Crônica, Prosa e o Grande Prêmio (no Oceanos); Romance do Ano e Romance de Estreia (no São Paulo); Machado de Assis, Clarice Lispector, Alphonsus de Guimaraens, Glória Pondé e Sylvia Orthof (na Biblioteca Nacional); Romance, Conto e Poesia (no Sesc, que premia originais inéditos de autores estreantes e não se compara direto aos prêmios de livro publicado); Romance (no LeYa, inéditos, e no Saramago); Ficção, Poesia e Literatura Infantojuvenil, depois Guimarães Rosa e Manuel Bandeira (na ABL). Detalhes por ano no Método. O painel abre com todos os prêmios na série completa de cada um; cada parte tem filtro de prêmio, período e categoria, e os gráficos de taxa mostram um painel por prêmio.

## O que o painel mostra

- **Abertura:** a pergunta central e três números do recorte completo, com um carrossel de fotos livres ao fundo.
- **História guiada:** um ponto por pessoa-autora, que se reorganiza a cada passo: gênero, da lista ao 1º lugar, piso racial e região de nascimento. Um seletor escolhe todos os prêmios (padrão) ou um deles.
- **Panorama:** cartões com n, cobertura e a faixa de edições coletadas. Cada ano da faixa abre o perfil da edição.
- **Gráficos:** uma grade de cartões. Cada cartão abre uma janela com endereço próprio (`#/grafico/<id>`): linha do tempo (composição de cada edição e vencedoras), mapa por UF de nascimento (absoluto ou por milhão de habitantes) com Sankey região → editora → resultado, evolução por edição, funil (lista → finalistas → premiadas → vencedoras), categorias (índice de Duncan), idade no ano do prêmio, editoras e júri. No hover, o elemento sob o mouse fica em destaque e os demais esmaecem.
- **Autores:** um anel de retratos ao redor de um centro vazio e circular, com 100 por página e setas laterais. No hover, o retrato brilha e o centro mostra o resumo da pessoa; o clique abre o perfil completo, com link próprio (`#/pessoa/<id>`) e a fonte de cada atributo. Há também a vista em tabela, com busca e ordenação.
- **Diadorim:** a IA do Literadados, num botão flutuante no canto da tela. O login é com a conta do OpenRouter (PKCE). O padrão é o roteador gratuito `openrouter/free`, e qualquer modelo do OpenRouter pode ser escolhido na configuração, numa lista buscada ao vivo com preço, contexto e suporte a ferramentas. Ela consulta o banco com SQL somente leitura e mostra ao vivo os passos (consultas e linhas devolvidas). Cada mensagem traz horário e modelo, e cada resposta traz o SQL usado e um bloco "Onde conferir" montado pelo próprio Literadados: perfis, estados, gráfico relacionado, fontes e Método. Há botão de nova conversa.
- **Busca** no cabeçalho (atalhos `/` e Ctrl/⌘+K): determinística, sem IA, sobre pessoas, livros, editoras, estados, regiões, categorias, edições, gráficos e seções. Cada resultado leva ao perfil (de pessoa, livro, editora, edição ou lugar), ao gráfico ou à seção certa.
- **Perfil de edição** (`#/edicao/jabuti/1968`): texto de contexto histórico e de como foi a premiação, com fontes; números da edição com n e a comparação com a anterior; gráficos de gênero, raça declarada e região (lista × premiadas, com tabela); cada categoria com as obras em ordem de resultado, editora e júri; edição anterior e seguinte.
- **Perfil de editora** (`#/editora/companhia-das-letras`): identidade visual em todos os perfis (16 logotipos oficiais exibidos da fonte, com crédito e link; marca tipográfica nos demais ou se a imagem falhar), grupo ou independente, sede, indicações, premiadas e 1º lugares por prêmio, posição entre as editoras, perfil das pessoas-autoras que ela levou à lista, indicações por edição e todas as obras. A identidade visual também aparece na página permanente; `dados/editora_logo.csv` mantém o catálogo e o build gera `web/editoras-logos.json`, carregado só no perfil. O nome da editora vira link em todo o painel, e as barras do gráfico de editoras abrem o perfil.
- **Perfil de livro** (`#/obra/<id>`): autoria, ilustração e organização, editora, capa com crédito e todas as participações. A capa tem espessura e inclinação 3D que acompanha o cursor; o crédito fica imóvel. Toque e preferência por movimento reduzido mantêm a capa estática.
- **Perfis de estados e regiões** (`#/uf/SP`, `#/regiao/Nordeste`): mapa com o lugar em destaque, números (pessoas-autoras e a parcela do Brasil, indicações, premiadas, % mulheres, piso de % negras, pessoas por milhão de habitantes comparadas à média), parcela por edição e por categoria, pessoas por UF (na região) e a lista de quem nasceu ali.
- **Exportar:** todo gráfico sai como JPG com fundo ou PNG sem fundo (com título, legenda e rodapé), e toda tabela como XLSX ou CSV. O XLSX é gerado no navegador, sem biblioteca.
- **Método e referências** ([`metodo.html`](web/metodo.html)): cobertura por edição, definições, protocolo de raça, gênero atribuído e todas as fontes, agrupadas por domínio.

## Para buscadores e IAs (SEO, AEO, GEO)

O painel é desenhado por JavaScript e os perfis vivem em rotas `#/...`, que buscadores e robôs de IA não indexam. Por isso o build (`seo.py`) gera, a partir dos mesmos dados, páginas estáticas sem JavaScript, com o mesmo visual e um link para o painel:

| Página | Conteúdo |
|---|---|
| [`/premios/`](https://literadados.guma.digital/premios/), `/premios/<prêmio>/`, `/premios/<prêmio>/<ano>/` | Cada prêmio (números por etapa, mais premiados, formatos, edições) e cada edição (vencedores, texto de contexto, números, obras por categoria, júri) |
| [`/pessoas/`](https://literadados.guma.digital/pessoas/), `/pessoas/<id>/` | Pessoas de A a Z; perfil com gênero, raça declarada (trecho e fonte), nascimento e trajetória |
| [`/editoras/`](https://literadados.guma.digital/editoras/), `/editoras/<id>/` | Ranking de editoras; perfil de cada uma |
| [`/livrarias/`](https://literadados.guma.digital/livrarias/), `/livrarias/<uf>/<cidade>/`, `…/<id>/` | Livrarias conferidas, por estado e cidade; perfil de cada uma (`BookStore`) |
| [`/blog/`](https://literadados.guma.digital/blog/), `/blog/<texto>/` | Análises, opiniões, relatórios e resenhas, da redação e de leitores, com filtro por tipo e lugar (`BlogPosting`) |
| [`/estados/`](https://literadados.guma.digital/estados/), `/estados/<UF>/` | Onde nasceram as pessoas-autoras |
| [`/perguntas/`](https://literadados.guma.digital/perguntas/) | Perguntas frequentes respondidas com números da base e n (`FAQPage`) |
| [`/dados-abertos/`](https://literadados.guma.digital/dados-abertos/) | Tabelas para baixar (Parquet e CSV), regras de uso dos números e como citar (`Dataset`) |

Toda página tem título e descrição próprios, URL canônica, Open Graph e dados estruturados JSON-LD (`ProfilePage`/`Person`, `Book`, `Organization`, `ItemList`, `FAQPage`, `Dataset`, `BreadcrumbList`). As regras do painel valem nelas: percentual com n, piso de pessoas negras, raça só com autodeclaração (e nunca no JSON-LD), gênero atribuído marcado. Os números são testados contra o que o painel calcula. O build também grava `sitemap.xml` (o `lastmod` só muda quando a página muda), [`llms.txt`](https://literadados.guma.digital/llms.txt) e [`llms-full.txt`](https://literadados.guma.digital/llms-full.txt), e escreve na abertura do painel de prêmios (`premios.html`) os números reais, para quem lê sem JavaScript. `robots.txt` libera buscadores e robôs de IA.

Não há filtro global. O panorama, cada gráfico e a galeria de autores têm **filtro próprio** (período, categorias e papel), com o resumo do recorte e um botão de CSV. Cada filtro fica na URL (`?funil=2019-2025~Poesia`), e o link pode ser compartilhado. A história e a Diadorim usam o recorte completo.

## Princípios (inegociáveis)

- **Raça só por autodeclaração pública**, ou por fonte curada por identidade (Literafro/UFMG), sempre com URL e trecho literal. Nunca por foto, sobrenome ou IA. O percentual de pessoas negras é um **piso** ("pelo menos"). "Sem declaração" não significa branca.
- **Gênero com fonte** (Wikidata, Wikipédia, biografias). Sem fonte, ele é **atribuído pelo primeiro nome** e aparece com asterisco e nota de rodapé. Apelidos ambíguos e iniciais ficam como "não identificado".
- **Estado = UF de nascimento.**
- **Todo percentual mostra o n.** As séries usam proporções, porque o número de vagas mudou em 2018.
- **Edições sem dados** aparecem como lacuna, nunca como zero.

> **Encontrou um erro?** Os dados atribuídos podem estar errados. Use o [formulário da página Sobre](https://literadados.guma.digital/sobre.html#sugerir) (em último caso, **contato@guma.digital**) com o nome, o dado correto e, se possível, uma fonte pública. A correção entra pelos arquivos de `dados/` e fica registrada.

## Rodar

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt   # uma vez
.venv/bin/python build.py      # CSVs → literadados.duckdb + web/dados.json + páginas estáticas (falha se o dado for inconsistente)
.venv/bin/python server.py     # http://localhost:8000 (portal; prêmios em /premios.html, leitura em /leitura.html, mapeamento em /mapeamento.html, editoras em /editoras.html, livrarias em /livrarias.html)
```

Coletas dos módulos novos (os downloads brutos ficam em `~/Library/Caches/literadados/`, fora do repositório):

```bash
.venv/bin/python coleta.py territorio                  # municípios, UFs e regiões do IBGE + população do Censo 2022 → dados/territorio.csv
.venv/bin/python coleta.py malha_municipios            # malha municipal por UF → web/malha/<UF>.json
.venv/bin/python coleta.py leitura alfabetizacao       # Censo 2022 (SIDRA 9542) → dados/indicador_valor/alfabetizacao.csv
.venv/bin/python coleta.py leitura escolas_biblioteca  # microdados do Censo Escolar (INEP) baixados no cache
.venv/bin/python coleta.py leitura cnpj                # estabelecimentos do CNPJ filtrados pelos CNAEs de livraria e editora
.venv/bin/python coleta.py leitura retratos            # dados/coleta/leitura/retratos.csv (transcrição com página) → leitores e livros por ano
.venv/bin/python coleta.py editoras_novas              # editoras novas no SNEL e no Wikidata → dados/coleta/editoras/novas.csv (candidatas a revisar)
.venv/bin/python coleta.py editoras_wikidata           # sede, fundação e site das editoras conferidas (dados/coleta/editoras/wikidata.csv) → dados/editora_wikidata.csv
.venv/bin/python coleta.py mapeamento                  # dados/coleta/mapeamento/<código>/livrarias.csv e clubes.csv → dados/livraria.csv e clube.csv; junta as lojas de dados/coleta/livrarias/
.venv/bin/python coleta.py livrarias candidatas <IBGE>  # CNPJ e OpenStreetMap de uma cidade → lista a conferir, no cache; depois, `livrarias fechar <IBGE>`
```

O painel não precisa de chave nenhuma. Para conversar com a Diadorim, clique no botão do canto e entre com sua conta do OpenRouter: a chave fica só no seu navegador.

**No ar:** https://literadados.guma.digital (Cloudflare Workers, arquivos estáticos). O build gera `web/dados.json`, `web/edicoes.json`, `web/leitura.json` (e os arquivos por UF), `web/mapeamento/<município>.json`, `web/contexto-<módulo>.json`, `web/banco/*.parquet` e as páginas estáticas, e a Diadorim consulta o banco num DuckDB que roda no próprio navegador (DuckDB-WASM). Não há servidor de aplicação. Para publicar: `python build.py`, commit e push para o `main`. O Cloudflare publica a cada push no `main` (`wrangler.jsonc`, `worker/`); o formulário guarda os pedidos no D1 (D54).

**API e MCP:** os mesmos dados, só leitura e sem chave, em https://literadados.guma.digital/api/ (JSON estático em `web/api/v1/`, gerado pelo build) e um servidor MCP em `/mcp` (`worker/index.js`), que entra no ar com o Cloudflare.

## Testes

```bash
.venv/bin/python -m pytest -q        # build, checagens, banco do navegador igual ao build, mídia, fontes, páginas estáticas
node --test tests/*.test.mjs         # métricas, perfis de edição e editora, anel, busca, contraste AA, Markdown, SQL, Diadorim, XLSX, MCP
```

## Como o projeto é feito (SDD)

Toda mudança de comportamento segue a ordem `spec/spec.md` (requisito e critério de aceitação) → `spec/design.md` (decisão técnica) → `spec/tasks.md` (tarefas) → código. Critérios 🧪 têm teste em `tests/`; critérios 👁 são conferidos no navegador, nos temas claro e escuro e a 375 px.

## Estrutura

| Caminho | O que é |
|---|---|
| `spec/` | Especificação (SDD): requisitos, desenho técnico e tarefas |
| `schema.sql` | Modelo de dados (DuckDB) com CHECKs que barram raça sem fonte, gênero atribuído com fonte etc. |
| `dados/*.csv` | Fonte da verdade, uma tabela por arquivo |
| `dados/coleta/` | Levantamentos brutos (listas por edição, pesquisas de pessoas com `PROTOCOLO_PESSOAS.md`, textos das edições com `contexto/PROTOCOLO.md`) |
| `build.py` | CSVs → `literadados.duckdb` + `web/dados.json` + `web/edicoes.json`, com checagens de consistência |
| `seo.py` | Páginas estáticas, `sitemap.xml`, `llms.txt` e `llms-full.txt` (chamado pelo build) |
| `coleta.py` | `normalizar`, `aplicar_pessoas`, `wikidata`, `verificar` (trechos de raça), `midia` (fotos livres), `miniaturas`, `capas`, `imagens` (fotos e capas com direitos reservados), `malha` (UFs), `contexto` (textos das edições) |
| `server.py` | Servidor estático para desenvolvimento local (o site publicado não precisa dele) |
| `api.py` | API estática `web/api/v1/`, `openapi.json` e a página `/api/` (chamado pelo build) |
| `worker/index.js`, `wrangler.jsonc` | Cloudflare Workers: `web/` como arquivos estáticos, o servidor MCP em `/mcp` e o formulário da página Sobre em `/formulario` e as avaliações da Diadorim em `/feedback`, que guardam no D1 e avisa por e-mail (D54) |
| `netlify.toml` | Cópia de `web/` no Netlify; sai depois do primeiro envio do formulário conferido no Cloudflare (T55.4) |
| `web/` | Frontend sem etapa de build: Observable Plot e d3 via CDN, módulos ES. Páginas geradas em `web/premios/`, `web/pessoas/`, `web/editoras/`, `web/estados/`, `web/perguntas/` e `web/dados-abertos/` (não edite à mão) |
| `docs/` | Logotipo em PNG para o README (temas claro e escuro) |
| `tests/` | `pytest` (build, banco, páginas estáticas) e `node --test` (métricas, contraste, Diadorim) |
| `PLANO_COLETA.md` | Protocolo de coleta das edições |

Para acrescentar dados, edite `dados/coleta/*` e rode `coleta.py normalizar` / `coleta.py aplicar_pessoas` (pessoas) ou `coleta.py contexto` (textos das edições) e depois `build.py`. Nunca edite `literadados.duckdb`, `web/dados.json` ou as páginas geradas à mão.

## Sistema visual

- **Logotipo:** um hexágono com sete células hexagonais de dados (`web/logo.svg`), sem referência a um prêmio, no ícone da aba e no cabeçalho, à esquerda do nome em minúsculas; no hover, as células acendem em sequência.
- **Dois temas, duas estéticas (D51):** "papel cortado" no claro e "riso noturno" no escuro, a partir da identidade da Guma.
- **Componentes próprios:** menus de opções, caixas de seleção, diálogos, dicas dos gráficos e barras de rolagem grossas seguem a identidade do Literadados, sem a aparência nativa do sistema.
- **Links como chips:** nomes de pessoas, fontes e referências são chips clicáveis.
- **Motion:** transições sutis em botões, seções, perfis, menus e no carrossel da abertura. Tudo se desliga com `prefers-reduced-motion`.
- **Temas claro, escuro e automático:** escolhidos num menu no ícone do cabeçalho. O contraste AA dos dois temas é testado automaticamente.

## Segurança da Diadorim

A IA e o banco rodam no navegador de quem pergunta. O DuckDB-WASM é montado a partir dos Parquet do build e, depois da carga, fica com `enable_external_access=false` e `lock_configuration`. Só passam um `SELECT` ou `WITH`, sem funções de leitura de arquivo, e o resultado é cortado em 200 linhas. A chave do OpenRouter é de quem entrou e não passa por servidor nosso. As respostas são escapadas, e só viram link as rotas do painel, `metodo.html` e endereços `https`.

## Licença

- **Código:** [MIT](LICENSE).
- **Dados e textos próprios:** [CC BY 4.0](LICENSE-DADOS.md), com crédito ao Literadados.
- **Material de terceiros** (indicadores de leitura, fotos, capas, logotipos, mapas, trechos citados): a licença de cada fonte, listada em [LICENSE-DADOS.md](LICENSE-DADOS.md).

Para citar, use a referência em [Dados abertos](https://literadados.guma.digital/dados-abertos/).
