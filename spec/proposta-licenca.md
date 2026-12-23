# Proposta: licença dos dados e do código (T43.0)

Aprovada em 22/12/2026 e aplicada (CA-36.9, D55). Não é parecer jurídico: resume o que as páginas oficiais
dizem e o que há no repositório. Se aprovado, segue o caminho de sempre (spec, design, tasks, código).

## 1. Recomendação

| O quê | Licença | Efeito |
|---|---|---|
| Dados e textos próprios | **CC BY 4.0** | Qualquer uso, inclusive comercial, com crédito ao Literadados |
| Código (`*.py`, `web/*.js`, `web/*.css`, `worker/`) | **MIT** | Qualquer uso, mantendo o aviso de autoria |
| `web/malha/4205407.json` (mapa de Florianópolis) | **ODbL 1.0** | Vem do OpenStreetMap e tem de continuar sob a mesma licença |
| Material de terceiros (§3) | A de cada fonte | O Literadados não pode licenciar o que não é dele |

São duas licenças porque a Creative Commons desaconselha as suas para software [1].

**A decisão não tem volta para o que já saiu.** Dá para parar de oferecer a licença, mas quem já copiou continua com
os direitos [1].

## 2. Opções para os dados

| Opção | A favor | Contra |
|---|---|---|
| **CC BY 4.0** (recomendada) | Exige o crédito, é conhecida e combina com quase tudo | Permite uso comercial e versões fechadas |
| CC0 | Reúso sem nenhum atrito; é a do Wikidata | O crédito vira só um pedido |
| CC BY-SA 4.0 | Quem adaptar tem de abrir também | Afasta quem mistura bases com outras licenças |
| ODbL 1.0 | Feita para bases; igual à do OpenStreetMap | Menos conhecida e mais difícil de cumprir |
| CC BY-NC 4.0 | Barra o uso comercial | Deixa de ser dado aberto; "não comercial" gera dúvida em jornal, editora e universidade |

O valor do projeto está em ser usado e citado com a fonte. A CC BY pede exatamente isso.

**Limite de qualquer opção:** no Brasil, a lei protege a seleção e a organização de uma base, não os dados em si
(Lei 9.610, art. 7º, XIII e § 2º) [2]. Ninguém fica "dono" do fato de que um livro venceu um prêmio.

## 3. O que fica fora da licença do Literadados

| Material | Quanto há | Situação |
|---|---|---|
| Indicadores federais (IBGE, INEP, MinC, Receita) | 254.858 valores | O Decreto 8.777/2016 prevê uso livre com crédito à fonte [3] |
| Inaf, Retratos da Leitura, Produção e Vendas, Painel do Varejo | 640 valores | Fontes privadas, sem licença aberta encontrada. Os livros da 3ª à 5ª edição da Retratos reservam os direitos [6] |
| PISA | 9 valores | Termos da OCDE não conferidos |
| Fotos do Wikimedia Commons | 378 fotos, com miniaturas em `web/fotos/` | Cada uma tem a sua licença; 191 são CC BY-SA. O `web/mosaico.webp` é montado com elas |
| Fotos, capas e logotipos com direitos reservados | 737 endereços de foto, 2.940 de capa, 185 de logotipo | A base guarda o endereço, não a imagem. Algumas dessas fotos são do Commons |
| Trechos de autodeclaração de raça (`raca_trecho`) | 61 trechos, até 327 caracteres | Citação com fonte (Lei 9.610, art. 46, III) [2]; o texto é de quem escreveu |
| Fonte tipográfica Outfit | 2 arquivos | OFL, já incluída em `web/fontes/` |

**Raça é dado pessoal sensível.** A licença trata de direito autoral e não autoriza qualquer uso de dados de pessoas.
O aviso deve dizer isso e pedir que a raça circule sempre com a evidência e a fonte.

## 4. Coordenadas do OpenStreetMap (resolve a DB-19)

A base publica 37 coordenadas (29 livrarias e 8 clubes) e não registra quais vieram do OpenStreetMap. Mesmo que
fossem todas, a orientação da fundação trata menos de 100 elementos como trecho não substancial, que não obriga a
abrir a base sob ODbL [4]. Mas extrações repetidas somam, e coleta sistemática por cidade conta contra [4][5].

Regra proposta:
1. As 37 coordenadas atuais ficam, com crédito ao OpenStreetMap.
2. Coordenada nova vem do site da loja ou de outra fonte, e a origem é registrada.
3. Se um dia as do OpenStreetMap forem necessárias em escala, vão para um arquivo separado, sob ODbL.

## 5. Se aprovado, o que muda

- `LICENSE` (MIT) e `LICENSE-DADOS.md` (CC BY 4.0, com as exceções do §3).
- README, Sobre e Dados abertos dizem a licença. A tabela de downloads ganha a coluna "Licença", e a página ganha
  o campo `license` nos dados para buscadores.
- API e MCP: hoje `api.LICENCA` vale para todas as respostas. **Preencher só essa constante estaria errado:** as
  respostas de Leitura passariam a dizer CC BY para números do Inaf e da Retratos. Elas precisam dizer "termos da fonte".
- Testes: toda tabela publicada tem licença declarada, e nenhuma resposta de Leitura sai como CC BY.
- Depois disso, o registro no MCP Registry (T43.9) fica liberado.

## 6. Decisões do mantenedor

1. **Dados e textos:** CC BY 4.0?
2. **Código:** MIT?
3. **Coordenadas:** a regra do §4?
4. **Fontes privadas:** manter os 640 valores com crédito e pedir autorização ao Instituto Pró-Livro, ao Inaf e ao
   SNEL/CBL (junto com a T44.4)? Recomendo que sim. São números avulsos com fonte, mas a autorização tira a dúvida.

## 7. O que não consegui conferir

- **IBGE e OCDE:** os sites recusaram a leitura automática.
- **Receita (CNPJ):** a página do conjunto no dados.gov.br não mostrou a licença.
- **Portais gov.br (INEP, MinC, Receita):** o rodapé declara CC BY-ND 3.0 para o conteúdo do site, sem dizer se vale
  para os arquivos de dados. Por isso me apoio no decreto.
- **Retratos:** o aviso da 3ª à 5ª edição foi visto em trechos de busca, não no PDF inteiro. O da 6ª não foi lido (arquivo
  grande demais), nem o das apresentações em PDF, de onde sai parte dos números.
- **Imagens exibidas direto de outros sites (D34):** nenhuma licença daqui resolve o risco delas. É outra decisão, já tomada.

## Fontes

1. Creative Commons, perguntas frequentes: <https://creativecommons.org/faq/>
2. Lei 9.610/1998: <https://www.planalto.gov.br/ccivil_03/leis/l9610.htm>
3. Decreto 8.777/2016, arts. 2º a 4º: <https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2016/decreto/d8777.htm>
4. OpenStreetMap Foundation, trecho substancial: <https://osmfoundation.org/wiki/Licence/Community_Guidelines/Substantial_-_Guideline>
5. OpenStreetMap Foundation, geocodificação: <https://osmfoundation.org/wiki/Licence/Community_Guidelines/Geocoding_-_Guideline>
6. Retratos da Leitura, 5ª edição: <https://www.prolivro.org.br/wp-content/uploads/2021/06/Retratos_da_leitura_5__o_livro_IPL.pdf>
