# AGENTS.md — Literadados

Instruções para quem trabalha neste repositório, pessoa ou agente. O `CLAUDE.md` só importa este arquivo.

Plataforma de dados sobre literatura e leitura no Brasil, em módulos (RF-31, D37): portal em `web/index.html`; **Prêmios** (`premios.html`: painel e IA sobre o perfil demográfico — gênero, raça autodeclarada, UF ou país de nascimento — de quem chega a prêmios literários, sem prêmio principal: abre com todos, lado a lado, DA-4/DA-5); **Leitura** (indicadores por território, RF-33), **Mapeamento** (Florianópolis, RF-34), **Eventos** (RF-35), **Editoras** (RF-38) e **Livrarias** (Brasil, RF-40: lojas conferidas e, à parte, os cadastros oficiais; as duas leituras nunca se somam). Território comum: códigos do IBGE (RF-32). Hoje: Jabuti 1959–2026, Oceanos, São Paulo, Biblioteca Nacional, Sesc, LeYa, José Saramago e ABL (livros), mais o conjunto da obra (Camões e Machado de Assis, RF-30) à parte (RF-26, D31, D36; dados brutos em `dados/coleta/<premio>/`).

## Como trabalhar aqui (SDD)
1. Mudança de comportamento → primeiro `spec/spec.md` (requisito + critério de aceitação), depois `spec/design.md`, depois `spec/tasks.md`, só então código.
2. Critério 🧪 precisa de teste em `tests/`; critério 👁 é conferido no navegador.
3. Texto do blog entra por `blog/<endereço>.md` (RF-49, D65); o rascunho da redação fica ali mesmo, com `rascunho: sim`, e o build o deixa fora do site. Artigo da redação se escreve como reportagem de dados, em terceira pessoa, com fontes e limites (CA-49.14), e abre com uma foto, que é a capa (CA-49.17). Livros, pessoas, prêmios e lugares citados levam ao perfil no site: o build liga os nomes completos, e o que ele não reconhece se liga à mão (CA-49.15). Texto de leitor ainda não aceito fica em `blog/rascunhos/`, fora do git, porque o repositório é público. Texto de leitor chega por e-mail e pelo D1, passa por revisão do mantenedor e nunca é publicado sozinho; o e-mail de quem escreveu não vai para o repositório.
4. Dado novo entra por `dados/*.csv` (fonte da verdade) e `python build.py`. Nunca editar `literadados.duckdb` ou `web/dados.json` à mão.

## Comandos
```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt   # uma vez
.venv/bin/python build.py            # CSVs → literadados.duckdb + web/dados.json + páginas estáticas (seo.py); falha se dado inconsistente
.venv/bin/python server.py           # http://localhost:8000 = portal; painel de prêmios em /premios.html (só estático; a Diadorim usa OpenRouter + DuckDB-WASM no navegador)
.venv/bin/python server.py rascunhos # o mesmo, com os rascunhos do blog (RF-49), que só aparecem aqui, nunca em web/
git push origin main                 # deploy automático (Workers Builds do Cloudflare e, até a troca de DNS, o Netlify) em literadados.guma.digital; rode build.py e commite antes
npx --yes wrangler@4 deploy --dry-run --outdir /tmp/wr   # confere o empacotamento do Worker (MCP) sem publicar; o deploy de verdade é do Workers Builds (D47)
.venv/bin/python -m pytest -q        # testes Python
node --test tests/*.test.mjs         # testes das métricas do frontend (Node 24 não aceita pasta)
.venv/bin/python coleta.py normalizar          # dados/premio.csv + dados/coleta/<premio>/* (listas brutas) → dados/*.csv, preservando enriquecimentos
.venv/bin/python coleta.py wikidata            # candidatos de QID → confirmar → coleta.py aplicar_wikidata
.venv/bin/python coleta.py verificar           # confere trechos de raça contra as páginas-fonte
.venv/bin/python coleta.py contexto            # dados/coleta/contexto/lote_*.csv → dados/edicao_contexto.csv (texto de cada edição)
.venv/bin/python coleta.py territorio | malha_municipios       # território do IBGE (RF-32) e malha municipal por UF
.venv/bin/python coleta.py leitura <alfabetizacao|escolas_biblioteca|cnpj|retratos>   # módulo Leitura (RF-33); downloads em ~/Library/Caches/literadados/ (Linux: ~/.cache/literadados/)
.venv/bin/python coleta.py editoras_wikidata   # módulo Editoras (RF-38, D49): atributos só dos itens de dados/coleta/editoras/wikidata.csv (lista conferida à mão)
.venv/bin/python coleta.py mapeamento          # livrarias.csv/clubes.csv da coleta → dados/livraria.csv e clube.csv (RF-34); obras/editoras/pessoas entram pelo normalizar
                                               # junta também as lojas de rede do país (RF-40): dados/coleta/livrarias/lojas_*.csv
.venv/bin/python coleta.py livrarias candidatas <código IBGE>   # CNPJ + OpenStreetMap → cache local, fora do repositório; decida linha a linha e feche com `livrarias fechar <código>`
```

## Atualização automática (D42)
`.github/workflows/atualizar-dados.yml` roda no dia 1 de cada mês (e por "Run workflow" no GitHub): `coleta.py territorio`, `leitura alfabetizacao`, `leitura pnad`, `malha_cidade 4205407` e `editoras_novas` (RF-37, D48: candidatas em `dados/coleta/editoras/novas.csv`, nada entra no site sozinho), depois `build.py`, e abre um PR (`atualizar-dados`) para revisão. **Nunca publica sozinha**: o deploy só sai no merge. Build com `BuildError` = job vermelho, sem PR; fontes sem mudança = sem PR. Só roda o que está em `main`.
- Automático: só coletas de API pública que reescrevem o arquivo inteiro (IBGE localidades/SIDRA, OpenStreetMap).
- Manual: listas de prêmios, raça por autodeclaração, Retratos da Leitura, INAF, SAEB, PISA, mercado do livro, SNBP/MUNIC (`leitura arquivo`), mapeamento, eventos, concursos literários e clubes do livro (curadoria humana); `leitura cnpj` e `leitura escolas_biblioteca` (downloads de GB em cache local, pesados demais para o runner); `malha` e `malha_municipios` (mudam só com nova malha do IBGE).

## Regras inegociáveis
- Raça só com autodeclaração pública (ou fonte curada por identidade) + URL + trecho literal. Nunca inferir. Indicador de negros é **piso** ("pelo menos").
- Gênero sem fonte: atribuído pelo primeiro nome em `dados/coleta/pessoas_zgenero_N.csv` (`genero_evidencia = 'atribuicao'`), com asterisco e nota no painel (D16). Raça nunca é atribuída.
- Estado = UF de nascimento.
- Todo percentual mostra n. Séries temporais em proporção (vagas mudaram em 2018).
- Diadorim (IA): SQL num DuckDB-WASM montado dos Parquet do build (`web/banco/`), com `enable_external_access=false` e `lock_configuration` depois da carga e `validarSQL` (só um SELECT/WITH). Site 100% estático (Cloudflare). Chave OpenRouter fica no navegador de quem entrou; servidor não guarda chave. Persona inspirada no livro, sem citar trechos; sempre se declara IA.

## Aprendizados (`APRENDIZADOS.md`)
Falhas, erros e pontos de atenção do projeto ficam em [APRENDIZADOS.md](APRENDIZADOS.md), com resumo por tema e registro datado.
- **Antes** de mexer numa área, leia o resumo dela e procure o termo no registro.
- **Depois** de um erro, de uma surpresa ou de uma decisão que mudou, acrescente uma linha datada no mesmo trabalho, sem esperar pedido. Diga o que aconteceu, a causa e o que fazer da próxima vez.
