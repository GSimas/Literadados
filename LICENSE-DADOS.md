# Licença dos dados e textos

A licença MIT do arquivo [LICENSE](LICENSE) vale só para o **código**. Os **dados e textos próprios** do Literadados
(`dados/`, `web/banco/`, `web/api/`, os JSON e os textos das páginas) estão sob
[Creative Commons Atribuição 4.0 Internacional (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/deed.pt-br)
([texto completo](https://creativecommons.org/licenses/by/4.0/legalcode.pt)).

Você pode copiar, adaptar e republicar, inclusive para fins comerciais, desde que dê o crédito, indique a licença com
um link e diga se fez mudanças. Crédito sugerido:

> SIMAS, Gustavo. *Literadados*: dados sobre literatura e leitura. Disponível em: https://literadados.guma.digital/. CC BY 4.0.

## O que não está coberto

Este material é de terceiros. A licença do Literadados não vale para ele:

| Material | Onde | Condição |
|---|---|---|
| Valores dos indicadores de leitura | `indicador_valor`, `web/api/v1/leitura/` | Termos da fonte de cada indicador (`fonte_nome`, `fonte_url`). Inaf, Retratos da Leitura, Produção e Vendas e Painel do Varejo são de fontes privadas: para republicar em volume, consulte-as |
| População, territórios e malhas dos estados | `territorio`, `uf`, `web/malha/<UF>.json` | IBGE, com crédito |
| Aberturas e baixas no CNPJ | `livraria_cnpj_ano` | Receita Federal, com crédito |
| Editoras no Wikidata | `editora_wikidata` | CC0 |
| Ano de publicação coletado | `obra_ano` | Open Library, editoras e livrarias, com a página de origem de cada ano |
| Ano, editora e outros livros vindos do BAU | `web/bau/` | Fonte: BAU, Banco de Acervos Unificado ([bau.kafka.com.br](https://bau.kafka.com.br/)). Uso conforme os [termos do BAU](https://bau.kafka.com.br/termos), que não dão licença aberta: para republicar, consulte a Kafka Tech |
| Autores do acervo da UFSC | `autor_ufsc`, `web/autores-ufsc/` | [Biblioteca Digital de Literatura de Países Lusófonos](https://literaturabrasileira.ufsc.br/) (NUPILL/UFSC), em domínio público, com citação da fonte |
| Autores no Wikidata | `autor_wikidata`, `web/autores-ufsc/` | [CC0](https://creativecommons.org/publicdomain/zero/1.0/deed.pt-br), com crédito ao [Wikidata](https://www.wikidata.org/) |
| Mapa de Florianópolis | `web/malha/4205407.json` | © colaboradores do OpenStreetMap, [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) |
| Fotos do Wikimedia Commons | `web/fotos/`, `web/mosaico.webp` | Licença de cada foto (`imagem_licenca` em `pessoa_midia`); várias são CC BY-SA |
| Fotos dos textos do blog | `blog/imagens/`, `web/blog/` | Reduzidas do Wikimedia Commons. Licença de cada foto, na legenda; várias são CC BY-SA |
| Fotos, capas e logotipos de outros sites | `pessoa_foto`, `obra_capa`, `editora_logo` | A base só guarda o endereço. A imagem é de quem a publicou |
| Trechos citados de autodeclaração de raça | `raca_trecho` em `pessoa` | Citação, com a fonte em `raca_fonte` |
| Fontes tipográficas Outfit e Unbounded | `web/fontes/` | SIL Open Font License |

Parte das coordenadas de livrarias e clubes pode vir do OpenStreetMap (© colaboradores do OpenStreetMap).

## Dados de pessoas

A licença trata de direito autoral. Ela não autoriza qualquer uso de dados pessoais, e raça é dado pessoal sensível.
Ao reutilizar, mantenha a raça junto da evidência e da fonte, e não a infira para quem está sem declaração.
Pedidos de correção ou remoção: <https://literadados.guma.digital/sobre.html#sugerir>.
