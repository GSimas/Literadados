# Proposta: autores, editoras e livros do BAU (RF-48)

Em 25/12/2026 o mantenedor decidiu publicar os dados de quem já está na base (§3, CA-48.5 a CA-48.7). Os autores novos (§4) aguardam decisão. Medições de 25/12/2026.

## 1. Recomendação

1. **Primeiro, completar o que já é nosso.** Usar o BAU para o ano, a editora e a bibliografia de quem já está no Literadados, só quando nome e título coincidem.
2. **Depois, um piloto com autores novos:** os cerca de 15,5 mil que têm dois livros ou mais por editora.
3. **Antes de publicar, escrever à equipe do BAU** (§6). Os termos toleram a redistribuição na API gratuita, mas reservam à empresa o direito de exigir contrato para uso em volume.

## 2. O que foi coletado

228.606 obras brasileiras de romance, conto, poesia, ensaio, quadrinhos e infantil (96% a 100% do que o BAU declara em cada bloco), 37.400 editoras, 2.008 selos, 387 prêmios e 737 eventos.
São 54.335 obras sem ano e 39.778 sem autor principal. O BAU ainda tem cerca de 1 milhão de obras sem gênero, que ficaram fora: parte delas é literatura.

## 3. O que completa a nossa base

| Dado | Quantidade |
|---|---|
| Obras nossas encontradas (título e autoria iguais) | 1.476 de 3.142 |
| Obras sem ano que ganharam ano, sem contar reedições | 383 de 1.539 |
| Obras sem editora que ganharam editora da época | 10 de 457 |
| Pessoas dos prêmios confirmadas por um título em comum | 879 de 2.369 |
| Dessas, com outros livros no BAU | 759 pessoas, 6.726 livros |
| Editoras nossas encontradas (nome simplificado) | 380 de 497 |
| Eventos com edição desde 2025 que não temos pelo nome | 656 |

O ano do BAU é o da edição, não o da primeira publicação: numa reedição ele engana. Cada um precisa entrar com a fonte e essa ressalva.
Prêmios e eventos servem de **pista** para a nossa própria coleta (APCA, FNLIJ, Açorianos, Minas Gerais), não de fonte final.

## 4. Autores novos

De 129.765 cadastros de autor, 3.298 têm nome que já temos e 2.342 não parecem uma pessoa (editora, instituição, uma palavra só, vários nomes juntos).
Outros 28.957 estão sem nacionalidade e precisam de conferência. Restam 95.168:

| Recorte | Autores |
|---|---|
| Todos | 95.168 |
| Pelo menos um livro por editora, com até três autores | 58.260 |
| **Dois livros ou mais por editora, com até três autores (piloto)** | **15.522** |
| Três livros ou mais, idem | 7.046 |

**Piloto feito em 25/12/2026, só no app local (CA-48.8).** Entraram 14.615 autores, com 55.515 livros; 7.574 têm exatamente dois livros e 2.665 têm cinco ou mais. Ficaram para conferência, em `dados/coleta/bau/bruto/conferir.csv`:

| Motivo | Nomes |
|---|---|
| Sem nacionalidade na maioria das obras | 2.482 |
| Homônimo de quem escreve em outro país, no Wikidata | 340 |
| Não parece uma pessoa | 316 |
| Grafia parecida com a de alguém do site | 144 |
| Livro em comum e nome parecido com o de outra pessoa | 100 |

Numa amostra de 100, lida só pelos títulos e editoras, um nome é claramente estrangeiro (Lori Peckham). A leitura não descobre homônimos juntados no mesmo nome. O arquivo para o mantenedor conferir é `amostra-piloto.csv`, na mesma pasta.

**Riscos.**
- **A marca "brasileiro" erra nos dois sentidos.** Tolstói tem obra com ela; Samuel Rawet, não. O piloto precisa de uma amostra lida por uma pessoa antes de sair.
- **Homônimos.** O BAU tem quase um cadastro por nome, então pessoas diferentes podem estar juntas. A página não pode afirmar biografia, só "livros registrados com este nome".
- **Grafias.** 829 grupos de nomes quase iguais entre os novos, e 157 parecidos com nomes que já temos ("Jayme" e "Jaime Caetano Braun").
- **Pessoas comuns.** Muita gente publicou um livro só, por conta própria. É dado bibliográfico público, mas pede remoção a pedido, como hoje.
- **Registro não é livro.** Um ISBN prova o registro, não a publicação.

## 5. Forma no site

- Tabela própria, à parte dos prêmios, como UFSC e Wikidata. Nenhum número de Prêmios muda.
- Entram na busca e em "Pessoas de A a Z", com link para a ficha no BAU. Sem página por pessoa: o site tem 12 mil arquivos e o limite gratuito é 20 mil.
- A lista passaria de uns 17 mil para uns 32 mil nomes, e cada letra teria de carregar só ao abrir.
- Peso do piloto: 0,4 MB de autores e 2,2 MB de obras em Parquet. Todos os 95 mil: 2,3 MB e 5,6 MB.
- Crédito pedido por eles: "Fonte: BAU, Banco de Acervos Unificado (bau.kafka.com.br)", com a data. A tabela fica fora da CC BY 4.0, em `LICENSE-DADOS.md`, e fora do download até haver resposta.

## 6. Mensagem para contato@kafka.com.br (para o mantenedor enviar)

> Olá! Mantenho o Literadados (https://literadados.guma.digital), uma plataforma aberta e gratuita de dados sobre literatura no Brasil.
> Usei a API pública do BAU, dentro do limite do acesso sem token, para reunir dados bibliográficos de obras literárias: título, ano, gênero, autoria, editora e selo, sem sinopse, capa ou preço.
>
> Gostaria de publicar parte disso, com crédito e link para a ficha de cada autor no BAU:
> 1. Posso exibir no site uma lista de cerca de 15 mil autores com os seus livros?
> 2. Posso incluir esses dados nos arquivos abertos para download? Sob qual licença?
> 3. Preferem que eu use um token ou um plano para manter a cópia atualizada?
>
> Também posso enviar os erros que encontrar, como nomes repetidos e nacionalidade trocada. Obrigado!

## 7. Decisões

1. ~~Recorte do piloto~~: dois livros ou mais por editora, feito no app local. Falta ler a amostra e decidir se vai ao site.
2. ~~Completar já o que é nosso (§3), só no app local~~: feito e publicado em 25/12/2026 (CA-48.5 a CA-48.7).
3. Depois do piloto, ampliar por etapas ou parar nele.
