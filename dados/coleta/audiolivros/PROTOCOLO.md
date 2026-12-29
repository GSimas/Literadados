# Protocolo de coleta de audiolivros (RF-39, CA-39.8)

O Literadados não copia catálogo de plataforma. Registra só que um livro **da base** tem edição em audiolivro, com o link da
página do título na plataforma, conferida por quem coletou.

## Fila

Obras da base sem registro: `SELECT id, titulo FROM obra WHERE id NOT IN (SELECT obra_id FROM obra_audiolivro)`, com a
autoria de `autoria`/`mapeamento_autoria` (papel `autor`). Comece pelas vencedoras e finalistas.

## Saída

`dados/obra_audiolivro.csv`, gravado com o módulo `csv` do Python (UTF-8), cabeçalho `obra_id,plataforma,url,conferido_em`.
Uma linha por obra e plataforma. Quem ficou sem audiolivro não entra.

- `obra_id`: exatamente como em `dados/obra.csv`.
- `plataforma`: nome curto e legível (`Audible`, `Storytel`, `Ubook`, `Skeelo`, `Tocalivros`, `Spotify`, `Google Play Livros`,
  `Apple Books`, `Kobo`, site da editora…).
- `url`: página **do título** na plataforma (https), não uma busca nem uma lista.
- `conferido_em`: data da conferência (AAAA-MM-DD).

## Identidade

- A página tem de mostrar o **título** (igual, ou com subtítulo a mais, sem contar acento, caixa e pontuação) **e** o
  **sobrenome** de quem escreveu batendo com a base.
- Tem de ser audiolivro em português do livro, não resumo, podcast, aula ou "livro comentado".
- Na dúvida, fica de fora.
- O Audible marca algumas páginas como "Resumido". As 12 publicadas até 26/12/2026 com essa marca ficam, por decisão do mantenedor.

## Conferência

`python build.py` derruba o build com obra que não existe na base, plataforma repetida para a mesma obra ou URL sem https.
Números de mercado (CBL/Nielsen, Bookwire) não entram aqui: vão para `indicador` com fonte, e dado de empresa aparece como
"dado da empresa" (CA-39.7).
