# Ano de publicação pela página do livro (RF-39, CA-39.4, DB-16)

`paginas.csv` guarda o que a página do próprio livro, na editora ou na livraria, diz: edição, ano, título e autoria, como estão lá.
`coleta.py anos paginas` lê o arquivo e grava em `dados/obra_ano.csv` só o que passa em `ano_da_pagina` e `escolher_ano`.

- `obra_id`: como em `dados/obra.csv`.
- `ano`, `edicao`: o ano e o número da edição que a página mostra. Só a 1ª edição vale: o ano de uma reedição engana. As
  outras ficam no arquivo para quem quiser conferir. Goodreads: só o que a página chama de "First published".
- `titulo_fonte`, `autores_fonte`: copiados da página, sem corrigir. A comparação já trata "CIDADE, A" e o apóstrofo curvo.
- `fonte`, `pagina`: nome legível do site e endereço https da página do livro (não de uma busca).
- `conferido_em`: AAAA-MM-DD.

Título e um mesmo nome (primeiro nome e sobrenome) de quem escreveu têm de bater com a base, e o ano fica até 5 anos antes da
1ª indicação. Na dúvida, a obra continua sem ano e o painel usa o ano da indicação, com aviso.

1ª coleta em 26/12/2026: Martins Fontes, Companhia das Letras e Goodreads, 1 pedido por segundo ou menos. A Estante Virtual recusa
robô (403). O Google Books sem chave responde 429; com `GOOGLE_BOOKS_KEY` no ambiente, `coleta.py anos` usa a cota da chave.
