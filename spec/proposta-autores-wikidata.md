# Proposta: autores brasileiros do Wikidata (RF-46)

Aprovada em 24/12/2026, com as cinco recomendações do §7, para o piloto em Pernambuco (RF-46, D62, T65, DB-39 a DB-43). O que vale é o
texto da `spec.md`; este arquivo guarda as medições e o porquê.

## 1. Recomendação

Incluir os autores literários brasileiros do Wikidata que ainda não estão no site: **cerca de 400 entram direto e até 540
passam antes por conferência humana**. O teto é de uns 940 nomes, e não os 3 mil da primeira estimativa.

- A diferença vem da medição. O Wikidata chama de "escritor" também médicos, políticos, cineastas e juristas. De 400
  verbetes sorteados entre os que só têm esse rótulo, 19% citam um gênero literário na introdução.
- Eles ficam em **tabela própria**, como os da UFSC. Nenhum número de Prêmios muda.
- Aparecem no **perfil de município e de estado** e na **busca**, na mesma lista dos autores da UFSC, cada um com a sua fonte.
- Começa por um **piloto em Pernambuco**: 86 nomes, todos lidos por uma pessoa.

**O que se ganha.** Gente que o acervo da UFSC não tem: cordelistas e poetas populares (J. Borges, Mestre Dila, Cancão, Miró da
Muribeca) e autores recentes. Quase metade dos que têm gênero declarado (313 de 647) nasceu de 1940 em diante. O trabalho também
deixa a lista pronta para receber outras fontes.

**O que não se ganha.** "Todos os autores do Brasil". Para quem publica hoje, a fonte que mais falta é o registro de ISBN
(BAU ou CBL), que depende de acordo (§8).

## 2. O que há na fonte (medido em 24/12/2026)

Recorte: nacionalidade brasileira e ocupação de escritor, poeta, romancista, contista, dramaturgo, prosador, ensaísta, crítico
literário, autor, autor infantil ou de ficção científica.

| Medida | Quantidade |
|---|---|
| Pessoas no recorte | 5.306 |
| Já em `pessoa` (822 pelo código do Wikidata, 14 por nome e ano) | 836 |
| Já em `autor_ufsc`, por nome e mais ano ou cidade | 1.419 |
| Nome igual, sem ano nem cidade que confirme | 100 |
| **Novas** | **2.951** |
| Novas com verbete, obra ligada ou código de biblioteca, sem os 2 nascidos de 2009 em diante | 2.568 |

As 2.568, pela regra do §3:

| Grupo | Quantas | Destino |
|---|---|---|
| Gênero literário declarado no Wikidata **e** citado na introdução do verbete | ~400 | Entram direto |
| Gênero declarado, mas verbete que não o cita, ou sem verbete | ~250 | Conferência |
| Só "escritor", "autor", "ensaísta" ou "crítico", com gênero citado no verbete | ~290 | Conferência |
| O resto | ~1.630 | Não entra |

Os valores com "~" são estimativas: foram lidas as introduções de 600 verbetes sorteados (200 dos 530 com gênero declarado, 400
dos 1.502 sem). A margem é de uns 30 nomes no primeiro grupo e de uns 55 no terceiro. A coleta dá o número exato.

**Perfil das 647 com gênero declarado:** 159 mulheres (25%, contra 13% nos novos da UFSC), 495 com município (224 cidades, 41 delas
sem ninguém da UFSC), 57 sem ano de nascimento e 245 nascidas de 1940 em diante sem data de morte, muitas delas vivas.

## 3. Requisito proposto

### RF-46 Autores brasileiros do Wikidata

**Quem entra**
- **CA-46.1 🧪** Entra direto quem tem as duas coisas: um gênero literário entre as ocupações do Wikidata (poeta, romancista, contista,
  dramaturgo, prosador, autor infantil ou de ficção científica) e a introdução do verbete na Wikipédia em português citando gênero ou obra
  literária. Quem tem só uma das duas vai para `revisar.csv` e espera decisão. Quem não tem nenhuma não entra.
- **CA-46.2 🧪** Só entra pessoa brasileira, nata ou naturalizada. Se o verbete dá outra nacionalidade, vai para conferência: Inez Haynes
  Irwin nasceu no Rio e consta como brasileira, mas é uma autora estadunidense.
- **CA-46.3 🧪** Menor de 18 anos não entra. Pessoa sem verbete só entra por decisão humana.
- **CA-46.4 🧪** Raça não é coletada. Vale a regra do site: só autodeclaração pública, com fonte.

**Base e coleta**
- **CA-46.5 🧪** Tabela `autor_wikidata`: `id` (o código Q), `nome`, `genero`, `ano_nascimento`, `ano_morte`, `municipio`, `uf`,
  `generos_literarios`, `url`, `pessoa_id`, `autor_ufsc_id`, `entrada` (`direta` ou `conferida`) e `consultado_em`. O build falha
  com código, território ou vínculo inexistente ou repetido.
- **CA-46.6 🧪** Casamento com quem já está no site, nesta ordem: decisão humana, código do Wikidata, verbete, nome ou apelido igual **com** ano (até
  um de diferença) ou município igual. Nome igual sem isso vai para conferência.
- **CA-46.7 🧪** Ano ou cidade que diverge do verbete é ocultado, não corrigido (como na DB-25). Dois anos diferentes no próprio Wikidata também
  deixam o campo vazio.

**Telas**
- **CA-46.8 🧪👁** O bloco "No acervo da UFSC", no município e no estado, vira **"Outros autores nascidos aqui"**. Cada pessoa aparece uma vez, com a
  fonte ao lado do nome. O crédito da UFSC e o aviso de que a lista não é um censo continuam.
- **CA-46.9 🧪👁** A busca do cabeçalho acha essas pessoas, com o rótulo "Wikipédia" ou "Wikidata", depois dos resultados do Literadados.
- **CA-46.10 🧪👁** O nome leva ao verbete da Wikipédia ou, sem verbete, à página do Wikidata. Não há página própria.

**Separação, uso e direitos**
- **CA-46.11 🧪** Com ou sem a tabela, os números de Prêmios e de Mapeamento são idênticos. Nada dela preenche `pessoa`.
- **CA-46.12 🧪👁** Sai em Dados abertos como CC0, com crédito ao Wikidata. Entra na página Sobre, em `LICENSE-DADOS.md` e na Diadorim, com a mesma trava
  do acervo da UFSC.
- **CA-46.13 🧪** Pedido de remoção é atendido, e a coleta seguinte não traz a pessoa de volta.

**Fora deste requisito:** obras, fotos, biografias, API, MCP e quem o site já tem. Só 437 dos 2.951 têm alguma obra ligada no Wikidata.

## 4. Desenho

- **Coleta:** `coleta.py autores_wikidata`, à mão, só com a biblioteca padrão. O Wikidata respondeu em 30 segundos com lotes de 450 pessoas; consultas
  únicas sobre todas dão erro 500. A leitura dos verbetes reaproveita a da UFSC, com o mesmo intervalo de 6,5 s, e leva uns 11 minutos.
- **Proteção:** se vier menos gente que na coleta anterior, para sem gravar. O Wikidata é aberto a edição, então nome novo aparece em relatório.
- **Decisões humanas** em `dados/coleta/autores-wikidata/`: `decisoes.csv` (entra ou não, com o motivo), `casamentos.csv` e `excluidos.csv`.
- **Saída:** nenhum arquivo novo no site. O build junta as duas tabelas nos 27 arquivos por estado e no índice de busca que já existem. O índice tem
  579 KB e ganharia uns 40 KB; o teto é 1 MB. `dados.json` não muda.
- **Próximas fontes:** com uma terceira, vale trocar as tabelas por uma lista única de autores com várias fontes por pessoa. Com duas, não compensa.

## 5. Piloto: Pernambuco

O estado tem 800 autores da UFSC e 86 candidatos novos. A regra, aplicada em 24/12/2026, separou assim:

| Destino | Quantos | Exemplos |
|---|---|---|
| Entram direto | 31 | J. Borges, Mestre Dila, Cancão, Maximiano Campos |
| Conferência | 16 | Miró da Muribeca, Fátima Quintas, Urariano Mota (parecem entrar); Paulo Freire, Marco Nanini (em dúvida) |
| Não entram | 39 | |

Uma pessoa lê os 86, inclusive os 39 de fora, para saber quem a regra perde.

**O piloto passa se:** ninguém aparecer duplicado, nenhum casamento estiver errado, no máximo 1 dos 31 diretos não for autor literário
brasileiro e no máximo 2 dos 39 de fora forem. Anotar o tempo por nome, para estimar a conferência do país.

## 6. Tarefas

| Tarefa | Entrega | Critérios |
|---|---|---|
| T65.1 | Coleta, tabela, validações e testes | CA-46.1 a 46.7, 46.11, 46.13 |
| T65.2 | Piloto: ler os 86 nomes de Pernambuco | CA-46.1 a 46.3 |
| T65.3 | Bloco único e busca, só com Pernambuco | CA-46.8 a 46.10 |
| **Parada** | **O mantenedor vê o piloto e decide se segue** | |
| T65.4 | Brasil: entradas diretas, depois a conferência em lotes | CA-46.1 a 46.7 |
| T65.5 | Dados abertos, licença, Sobre e Diadorim | CA-46.12 |

## 7. Decisões do mantenedor

1. **DB-39 Regra de entrada:** exigir gênero literário no Wikidata e no verbete, com conferência de quem tem só um? Recomendo que sim. Aceitar todo
   "escritor" traria uns 1.600 nomes a mais, a maioria sem sinal de obra literária.
2. **DB-40 Obra publicada:** aceitar quem as fontes chamam de poeta ou romancista sem exigir um livro comprovado? Recomendo que sim, porque quase
   ninguém tem obra ligada no Wikidata. O custo é entrar gente mais conhecida pela música, como Zé Dantas.
3. **DB-41 Uma lista só:** juntar UFSC e Wikidata no mesmo bloco, com a fonte por nome? Recomendo que sim. Dois blocos confundiriam quem lê e
   se multiplicariam a cada fonte nova.
4. **DB-42 Pessoas vivas:** publicar nome, ano e cidade de nascimento, com remoção a pedido, como na DB-23? Recomendo que sim.
5. **DB-43 Piloto:** Pernambuco? Recomendo que sim: tem o maior número de autores com gênero declarado fora de SP, RJ e RS, e poesia popular.

## 8. Outras fontes, em paralelo

Pedidos que só o mantenedor pode enviar, e que podem demorar:

| A quem | O que pedir | Por quê |
|---|---|---|
| BAU (Kafka Tech) | Lista de autores com nacionalidade brasileira e livro de ficção, poesia ou infantil | 1.259.606 profissionais e 2,85 milhões de ISBNs. Os termos vedam espelhar a API sem contrato |
| Biblioteca Nacional | Cópia do catálogo de autoridades | Ela o descreve como a lista mais completa de autores brasileiros; não consta no inventário de dados abertos de 2023 a 2025 |
| Ministério da Cultura | Licença de uso do Mapa da Cultura | 17.312 pessoas na área de Literatura; não achei a condição de reúso |

## 9. O que não consegui conferir

- **Precisão das entradas diretas no país.** Em Pernambuco, os 31 são chamados de autores literários no verbete. Fora dali, só li uma amostra.
- **Fontes independentes.** O Wikidata copia muito da Wikipédia. As duas concordarem é um filtro, não uma prova dupla. Na amostra, o ano de
  nascimento do Wikidata não aparecia no começo do verbete em 19 de 526 casos.
- **Repetidos.** Variantes de grafia ("Queirós" e "Queiroz") não foram procuradas. Parte dos novos já pode estar no site.
- **Quem fica de fora.** Autor sem verbete e sem gênero declarado se perde, e isso pesa mais sobre quem tem menos visibilidade.

## 10. Resultado do piloto (24/12/2026)

De 226 pessoas de Pernambuco no recorte, 128 já estavam no site e 98 foram lidas (a coleta alcança mais gente que a medição do §5).
Ficaram **43 autores: 27 diretos e 16 conferidos**.

| Critério do §5 | Resultado com a regra aprovada | Passou? |
|---|---|---|
| Ninguém duplicado | 2 dos 30 diretos já estavam na UFSC com outra grafia: Jomard Muniz de Britto ("Jornard José Muniz de Brito") e Ferreyra dos Santos ("Luís Ferreira dos Santos") | **Não** |
| Nenhum casamento errado | 0 errados nos 128 | Sim |
| No máximo 1 direto que não seja autor literário brasileiro | Nenhum: as fontes chamam todos de poeta, romancista ou dramaturgo. Alguns são mais conhecidos pela música (DB-40) | Sim |
| No máximo 2 autores literários entre os de fora | 5 entre 42: André Laurentino, Ivan Mizanzuk, Tatiana Maciel, Tito Aureliano e Ulisses Lins | **Não** |

**Duplicados: corrigido.** Mesma cidade, ano próximo e um sobrenome em comum agora esperam leitura (CA-46.6). Nos 43 nomes finais, uma
segunda busca, com critério mais largo, não achou outro repetido. Um caso ficou sem prova e foi deixado de fora: Maria Cristina Cavalcanti de Albuquerque
(1943, Vertentes), que pode ser a autora de nome quase igual da UFSC (1934, Caruaru).

**Autores perdidos: falta decidir.** Quatro dos cinco são chamados de "escritor" na introdução, sem gênero. Opções para o país:

| Regra | Perdidos em PE | Leitura a mais em PE | Leitura a mais no país |
|---|---|---|---|
| Como está | 5 | 0 | 0 |
| Procurar gênero no verbete inteiro | 3 | 6 | não medida |
| Mandar para leitura quem a introdução chama de "escritor" | 1 | 17 | ~780 |

A terceira cumpre o critério; é a recomendada. O ~780 vem da amostra do §2 (207 de 400 verbetes, sobre 1.502) e se soma aos ~540 do §2.

**Limites.** Quem já está na UFSC com grafia diferente só é achado na busca por essa grafia: "Jomard Muniz" não traz resultado. Lula Côrtes, Dirceu Rabelo e
Diomedes Chinaski ficaram sem ano ou sem cidade, porque o Wikidata e a Wikipédia divergem. O tempo por nome não foi cronometrado.

## 11. Resultado do país (24/12/2026)

Com o ajuste (quem é só "escritor" também vai para leitura), a coleta trouxe 5.306 pessoas:

| Situação | Pessoas |
|---|---|
| Entraram | **919** (310 diretas, 609 depois da leitura) |
| Já estavam no site | 2.470 |
| Ficaram de fora | 1.917 (647 depois da leitura; 5 são menores de idade e não aparecem no relatório) |
| Em espera | 0 |

**Leitura.** `decisoes.csv` tem 1.464 decisões, cada uma com o motivo. Quem leu foi o Claude, em lotes, a partir do Wikidata e do verbete; o mantenedor não revisou.
Depois da leitura, os 919 nomes foram vistos de novo, um a um, em lista. Das 71 dúvidas, 10 foram resolvidas a favor em busca na web; as outras entraram em
`nao_entra` ou `ja_esta`. As 59 com "sem confirmação" no motivo são as primeiras a rever.

**Repetidos.** A segunda busca, mais larga, achou 26 nomes que a leitura ou a entrada direta tinha deixado passar, quase todos por grafia antiga, nome de batismo ou
erro de digitação na outra base (Rafael Zoehler = "Zoheler"; Francisco Roberto Silveira de Pontes Medeiros = Roberto Pontes). Os casos de entrada direta viraram regra
(CA-46.6). Os apelidos do Wikidata e os pares de anos iguais não mostraram outros. Dois casamentos têm ano divergente e se apoiam no nome e na cidade: Fábio Porchat (1942 e 1952) e Myriam Campello (1948 e 1940).

**Entrada direta errada.** Uma em 311: Helen Caldwell, estadunidense. A introdução fala em "escritores brasileiros", e a regra leu isso como nacionalidade.

**Limites.**
- 211 dos 919 não têm estado, porque falta o lugar no Wikidata ou ele diverge da Wikipédia. Só aparecem na busca.
- Músico chamado de "poeta" nas duas fontes entra direto (Cazuza, Nelson Sargento); quem passou pela leitura só entrou com obra literária (Cartola ficou de fora). A DB-40 aceita os primeiros; a diferença fica registrada.
- O Wikidata só conhece quem tem item lá. Isto não é um censo.

## Fontes

- Wikidata: https://query.wikidata.org/ (CC0: https://www.wikidata.org/wiki/Wikidata:Licensing)
- Wikipédia em português: https://pt.wikipedia.org/w/api.php (só leitura da introdução; nenhum texto é copiado)
- BAU: https://bau.kafka.com.br/banco e https://bau.kafka.com.br/termos
- Mapa da Cultura: https://mapa.cultura.gov.br/
- Medições próprias em 24/12/2026, sobre a base local do mesmo dia.
