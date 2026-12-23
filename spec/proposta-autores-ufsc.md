# Proposta: autores do acervo da UFSC (RF-42)

Aprovada em 22/12/2026, com as recomendações do §7 (RF-42, D56, T57, DB-21 a DB-24). O que vale é o texto da `spec.md`;
este arquivo guarda as medições e o porquê.

## 1. Recomendação

Incluir quem nasceu no Brasil e tem ao menos uma obra no catálogo da **Biblioteca Digital de Literatura de Países
Lusófonos** (BLPL, do NUPILL/UFSC): **13.444 pessoas, das quais 12.994 ainda não estão no Literadados**.

- Elas entram numa **tabela própria**, separada de quem chegou a prêmios. Nenhum número de Prêmios muda.
- Aparecem no **perfil de município e de estado** e na **busca**, com link para a página da UFSC.
- Começa por um **piloto em Florianópolis** (67 nomes novos). O resto do Brasil só entra depois de conferido.

O ganho é de território: o Literadados tem hoje pessoas nascidas em 330 municípios. Outros **1.213 ganhariam a
primeira**.

## 2. Autorização

O NUPILL respondeu ao pedido do mantenedor em dezembro de 2026: os dados são de domínio público e podem ser usados,
desde que a fonte seja citada. Indicou dois acessos, OAI-PMH e dados ligados (`dados.literaturabrasileira.ufsc.br`).
Guarde o e-mail fora do repositório: ele é a base do uso, porque os termos publicados no site tratam só de privacidade.

**Crédito em toda tela, página, arquivo e resposta com esses dados:** "Fonte: Biblioteca Digital de Literatura de
Países Lusófonos (NUPILL/UFSC), consulta em DD/MM/AAAA", com link.

## 3. O que há na fonte (medido em 22/12/2026)

| Medida | Quantidade |
|---|---|
| Escritores e tradutores | 26.648 |
| Nascidos no Brasil | 16.047 |
| **Nascidos no Brasil e com obra no catálogo (o recorte)** | **13.444** |
| Já no Literadados | 450 |
| **Novos** | **12.994** |
| Novos com município casado com o código do IBGE | 10.884, em 1.475 municípios |
| Novos só com estado, só com país ou com cidade a conferir | 2.110 |
| Novos sem ano de nascimento | 2.229 |
| Novos nascidos de 1940 em diante, muitos deles vivos | 1.739 |
| Novos: homens / mulheres / sem informação | 11.214 / 1.736 / 44 |

**Qualidade.** Nas pessoas que estão nas duas bases, o ano de nascimento coincide em 96% dos casos, a cidade em 96% e o
gênero em 98%. Há erros evidentes na UFSC: Marcelo Mirisola em 1066 e Reinaldo Moraes em 1850.

**Limites que a tela precisa dizer:**
- É um acervo histórico, com pouca gente recente. Não representa quem escreve hoje.
- Mulheres são 13% dos novos. Isso descreve o catálogo, não a literatura brasileira.
- Não há dado de raça. O Literadados não infere.

## 4. Por que uma tabela separada

A tabela `pessoa` alimenta diretamente os prêmios, a busca, as páginas e a API. Somar 13 mil linhas a ela quebraria três coisas:

| Se entrassem em `pessoa` | Efeito |
|---|---|
| `dados.json` | Já tem 941 KB, e o teto é 1 MB (CA-RNF-06.1). O build falharia |
| Uma página e um JSON por pessoa | De 11.418 para cerca de 37 mil arquivos. O Cloudflare aceita 20 mil no plano gratuito e 100 mil no pago |
| Gênero e origem | Quem consulta `pessoa` sem filtrar por prêmio passaria a descrever o acervo da UFSC |

Por isso: tabela `autor_ufsc`, um arquivo por estado (27 no total; o maior, Rio de Janeiro, com cerca de 330 KB antes da
compressão) e **nenhuma página própria por autor**. O nome leva à página da UFSC, que tem a biografia e as obras.

## 5. Requisito proposto

### RF-42 Autores do acervo da UFSC

**Base e coleta**
- **CA-42.1 🧪** Tabela `autor_ufsc` (`dados/autor_ufsc.csv`): `id` (recurso da UFSC), `nome` (o literário, não o civil),
  `genero`, `ano_nascimento`, `ano_morte`, `municipio` (código do IBGE), `uf`, `obras` (quantidade no catálogo), `url`,
  `pessoa_id` (quando já está no Literadados) e `consultado_em`. O build falha com linha sem `url` ou sem data, com código
  de território inexistente ou com `pessoa_id` inexistente ou repetido.
- **CA-42.2 🧪** Só entra quem nasceu no Brasil e tem ao menos uma obra no catálogo. Biografias, fotos e nome civil não são
  copiados: biografias podem vir de obras protegidas, e as fotos têm licença própria.
- **CA-42.3 🧪** Município casado por nome e estado, como no CA-32.3. O que não casa (18 grafias, como "Assu" e "Santana do
  Livramento") vai para conferência humana, e a decisão fica registrada. Sem decisão, a pessoa fica só no estado.
- **CA-42.4 🧪** Ano impossível fica vazio e vai para o relatório: nascimento antes de 1500 ou no futuro, morte antes do
  nascimento, vida de mais de 110 anos. Divergência de mais de um ano com o Literadados também vai para o relatório.
- **CA-42.5 🧪** Casamento com `pessoa`, nesta ordem: decisão humana, página da Wikipédia, nome igual. Nome igual com ano
  divergente **não** casa sozinho. Nome parecido vira candidato para conferência ("Juvêncio de Araújo Figueredo" e
  "Figueiredo" são um exemplo real).

**Separação dos prêmios**
- **CA-42.6 🧪** Com ou sem `autor_ufsc`, os números de Prêmios, de Mapeamento e dos perfis existentes são idênticos.
  Nenhum total soma as duas bases.
- **CA-42.7 🧪** Nada da UFSC preenche ou corrige `pessoa` automaticamente (§7, decisão 4).

**Telas**
- **CA-42.8 🧪👁** O perfil de município ganha o bloco "No acervo da UFSC: N pessoas nascidas aqui", separado do bloco de
  Prêmios, com nome, anos de vida, número de obras e link. Quem já está no Literadados abre o perfil daqui. O bloco traz o
  crédito e uma frase com o limite: catálogo histórico, não um censo. Lista longa mostra 20 nomes e um botão para o resto.
- **CA-42.9 👁** O perfil de estado mostra o total e os municípios com mais nomes, e diz quantas pessoas têm só o estado.
- **CA-42.10 🧪👁** A busca do cabeçalho acha essas pessoas pelo nome, com o rótulo "Acervo da UFSC" e depois dos resultados
  do Literadados. Quem está nas duas bases aparece uma vez. O índice é um arquivo à parte (cerca de 0,86 MB, 0,22 MB
  comprimido), pedido só quando alguém digita.
- **CA-42.11 👁** O perfil de quem está nas duas bases ganha a linha "N obras na Biblioteca Digital da UFSC", com link.

**Uso por terceiros e direitos das pessoas**
- **CA-42.12 🧪** O CSV sai em Dados abertos com o crédito. `LICENSE-DADOS.md` lista a tabela entre os materiais de
  terceiros: ela não sai como CC BY do Literadados.
- **CA-42.13 🧪** Pedido de remoção é atendido (DB-6): o id vai para uma lista de exclusão, sem nome nem motivo, e a próxima
  coleta não o traz de volta.
- **CA-42.14 🧪** A Diadorim só responde sobre essa tabela dizendo que é o acervo da UFSC, e nunca a junta com prêmios.

**Fora deste requisito:** as obras (63.773 das pessoas novas), quem nasceu fora do Brasil, as 5.198 pessoas sem local de
nascimento, API e MCP. As obras merecem um requisito próprio: a consulta SPARQL não traz o ano de publicação, que só
aparece no OAI-PMH.

## 6. Desenho e tarefas

**Coleta:** `coleta.py ufsc`, só com a biblioteca padrão. Faz consultas SPARQL em partes, porque o servidor recusa ordenação
acima de 10 mil linhas, com 5 s entre pedidos (o intervalo que o `robots.txt` do site pede). É manual e fica fora da
atualização mensal. Se vier menos gente que na coleta anterior, para sem gravar.

**Arquivos em `dados/coleta/ufsc/`:** `autores.csv` (bruto), `casamentos.csv` e `municipios.csv` (decisões humanas),
`revisar.csv` (relatório, refeito a cada coleta) e `excluidos.csv`.

| Tarefa | Entrega | Critérios |
|---|---|---|
| T57.1 | Coleta, tabela, validações e testes | CA-42.1 a 42.5, 42.7, 42.13 |
| T57.2 | Piloto: conferir à mão os nomes de Florianópolis | CA-42.3 a 42.5 |
| T57.3 | Perfil de município, só Florianópolis | CA-42.6, 42.8, 42.11 |
| **Parada** | **O mantenedor vê o piloto e decide se segue** | |
| T57.4 | Brasil: conferir os casos do relatório e gerar os 27 arquivos | CA-42.3 a 42.6 |
| T57.5 | Perfil de estado e busca | CA-42.9, 42.10 |
| T57.6 | Dados abertos, licença, Sobre e Diadorim | CA-42.12, 42.14 |

**O piloto:** 113 pessoas nascidas em Florianópolis, 26 já no Literadados e 87 novas, das quais 67 têm obra no catálogo.
O cenário mapeado da cidade (RF-34) continua curado: ninguém entra nele por vir da UFSC.

**O piloto passa se:** nenhuma pessoa aparecer duplicada, nenhum casamento estiver errado e, em 20 nomes sorteados e
conferidos em outra fonte, no máximo 1 tiver a cidade ou o ano errado.

## 7. Decisões do mantenedor

1. **DB-21 Recorte:** só quem tem obra no catálogo (13.444)? Recomendo que sim. Sem essa regra seriam 16.047, com 2.603
   nomes sem nenhuma obra para mostrar.
2. **DB-22 Página própria:** o nome leva à UFSC, sem perfil aqui? Recomendo que sim. Dá o crédito na prática e evita milhares de
   páginas quase vazias. O custo é que essas pessoas não trazem visitas de buscadores para o Literadados.
3. **DB-23 Pessoas vivas:** publicar nome literário, ano e cidade de nascimento de quem pode estar vivo? Recomendo que sim,
   com a remoção a pedido (CA-42.13). São dados já públicos num catálogo universitário. A alternativa é mostrar só quem
   tem ano de morte.
4. **DB-24 Lacunas dos prêmios:** a UFSC preencheria 45 anos de nascimento, 49 locais e 34 gêneros sem fonte entre as
   1.697 pessoas-autoras de prêmios. Recomendo tratar **depois e à parte**, com revisão humana, porque isso muda estatísticas publicadas.

## 8. O que não consegui conferir

- **Quem mais já está na base.** O casamento por nome achou 11 casos de nome igual com ano divergente, e há variantes de
  grafia. Parte dos 12.994 "novos" é repetida; não sei quantos.
- **A taxa de erro nos novos.** Os 96% e 98% vêm de quem está nas duas bases, em geral gente mais conhecida. Entre os
  menos conhecidos pode ser pior. É o que o piloto mede.
- **Plano do Cloudflare.** Não confirmei se a conta está no plano pago. Este desenho cabe nos dois.
- **Permanência dos endereços.** Não há garantia publicada de que os links da UFSC não mudem.

## Fontes

- Biblioteca Digital de Literatura de Países Lusófonos: https://literaturabrasileira.ufsc.br/ (termos em `/terms`)
- Dados ligados: https://dados.literaturabrasileira.ufsc.br/sparql e `/resource/<nome>`. OAI-PMH: https://literaturabrasileira.ufsc.br/oai
- Limites de arquivos do Cloudflare: https://developers.cloudflare.com/workers/platform/limits/#static-assets
- Medições próprias em 22/12/2026, sobre a base local do mesmo dia.

## 9. Resultado do piloto (Florianópolis, 22/12/2026)

84 pessoas com obra no catálogo: 26 já estavam no Literadados e 58 são novas.

| Critério | Resultado |
|---|---|
| Nenhuma pessoa duplicada | Passou |
| Nenhum casamento errado | Passou. 22 casaram sozinhos e 4 por decisão humana (`casamentos.csv`) |
| No sorteio de 20 nomes, no máximo 1 com ano ou cidade errados | **Não passou.** Só 11 dos 20 puderam ser conferidos em outra fonte, e 4 deles têm outro ano de nascimento (1 ou 2 anos de diferença) |

Para não depender só do sorteio, os 50 nomes com verbete e ano na Wikipédia foram comparados: 9 têm outro ano de nascimento (4 por
um ano, 5 por dois a seis) e 2 têm outra cidade (José Artur Boiteux, em Tijucas, e Edmundo da Luz Pinto, no Rio de Janeiro). Ao todo,
10 de 50 divergem. Divergir não prova qual lado errou: para Delminda Silveira, um guia da cidade também dá 1854, o ano da UFSC.
Anos de morte não foram comparados de forma sistemática, mas dois também divergem (Boiteux e João Justino de Proença).

**Depois do piloto** (decisão DB-25: ocultar o que diverge, CA-42.15). A coleta passou a comparar cada nome com a Wikipédia e com o
Literadados. Na recoleta do mesmo dia a UFSC já devolvia 86 pessoas, com ids regravados e obras a mais. São 83 na lista da cidade; 3
saíram até conferência (Boiteux, Edmundo da Luz Pinto e Franklin Cascaes, de São José). Os casos estão em `dados/coleta/ufsc/revisar.csv`.
Quem não tem verbete continua sem segunda fonte.

## 10. Resultado do Brasil (23/12/2026)

13.591 pessoas com obra no catálogo: 11.254 com município (1.501 cidades), 1.461 só com o estado e 876 sem lugar. Já estavam no
Literadados 517. Os arquivos por estado somam 1,4 MB, e o maior (RJ) tem 290 KB. `dados.json` não mudou.

- **Segunda fonte:** 3.448 pessoas têm verbete na Wikipédia. A comparação ocultou 299 anos de nascimento e 86 de morte e tirou 250
  pessoas do lugar. Muitos são erros da UFSC (Marilena Chaui e Pagu na capital de São Paulo, Autran Dourado em Patos, PB). Outros são
  bairro, distrito ou cidade que se separou, e voltam com uma linha em `nomes_antigos.csv`.
- **Sem segunda fonte:** cerca de 10 mil pessoas ficam com o que a UFSC diz. Para estimar o erro, procuramos parte delas no Wikidata.
  Dos 110 verbetes achados sob outro título, 4 tinham outro ano de nascimento e 2 outra cidade. Só entraram nascimentos com até 3 anos
  de diferença, então erros maiores não aparecem nessa conta. Num sorteio à parte, 4 de 52 cidades divergiram. Um exemplo que ficou:
  Miguel Vieira Ferreira, de São Luís (MA), está em São Luiz do Anauá (RR). O perfil avisa que muitos nomes não têm outra fonte.
- **Nome literário:** o rótulo da UFSC às vezes é o nome civil. O nome publicado vem do `id` ("Chacal").
- **À espera de decisão humana:** 4 nomes parecidos com pessoas do Literadados, 2 possíveis repetições e 2 vidas impossíveis, em `revisar.csv`.
