# Spec — Literadados

> Fase SDD 1/3 (o quê e por quê). Desenho técnico: [design.md](design.md). Tarefas: [tasks.md](tasks.md).
> Toda mudança de comportamento começa aqui: edite o requisito e o critério de aceitação **antes** do código.

## 1. Problema

Dados sobre literatura e leitura no Brasil existem, mas estão espalhados, em formatos fechados e sem recorte comparável:

- **Prêmios literários:** não existe base pública que cruze **prêmio × categoria × etapa (lista, finalista, premiado, vencedor) × gênero × raça × lugar de nascimento** de quem chega a eles. Há catálogos só de vencedores, sem perfil demográfico, e estudos acadêmicos com recortes fechados em PDF.
- **Leitura e acesso ao livro:** indicadores de alfabetização, leitura, bibliotecas, livrarias e editoras estão em fontes diferentes (IBGE, INEP, Receita Federal, pesquisas como a Retratos da Leitura no Brasil), cada uma com o seu nível territorial, a sua definição e o seu ano, e quase nunca aparecem lado a lado por município, estado e região, com recorte por sexo e cor ou raça.
- **Cena literária local:** não há mapa público e verificável das livrarias, clubes do livro, editoras, autoras e autores e obras de uma cidade. O que existe são listas soltas em redes sociais, que envelhecem sem aviso.

O Literadados reúne esses dados numa plataforma de **módulos** que compartilham o mesmo território, as mesmas pessoas, obras e editoras e as mesmas regras de rigor: fonte em cada dado, n em cada percentual, raça só autodeclarada. Visualizações e uma IA respondem perguntas em linguagem natural.

## 2. Escopo

**Módulos** (decisões DB-1 a DB-7, no fim do RF-34)

| Módulo | Dentro | Fora (por enquanto) |
|---|---|---|
| **Prêmios** (RF-01 a RF-30) | Prêmios literários de língua portuguesa: listas, finalistas, premiados e júri, com o perfil demográfico de quem chega a eles (tabela abaixo) | Prêmios ainda não coletados (tabela abaixo) |
| **Leitura** (RF-33) | Indicadores agregados de leitura, alfabetização e acesso ao livro (bibliotecas escolares, livrarias, editoras) por município, UF, região e Brasil, com recorte por sexo, cor ou raça, idade e escolaridade quando a fonte publica | Microdados sem divulgação pública; indicadores por país |
| **Mapeamento** (RF-34) | Florianópolis: livrarias e sebos, clubes do livro, editoras, autoras e autores e obras, cada registro com o seu vínculo com a cidade | Outros municípios; bibliotecas, feiras, saraus e eventos; vendas e preços |
| **Eventos** (RF-35) | Festivais, feiras, bienais, festas e encontros literários no Brasil todo: edições passadas e futuras, com datas, cidade, local e fonte | Eventos de uma escola só, lançamentos de livro, saraus semanais; países fora do Brasil |
| **Editoras** (RF-38) | Editoras do Brasil de todas as épocas: as que aparecem nos prêmios, as mapeadas e as do Wikidata conferidas, com sede, grupo, fundação e presença nos prêmios | Editoras estrangeiras ou sem país informado (ficam no módulo Prêmios); subsetor e a lista completa do SNEL, enquanto não houver autorização |
| **Livrarias** (RF-40) | Livrarias e sebos do Brasil: cadastro conferido, cidade a cidade, e indicadores nacionais (CNPJ, MUNIC) | Lista do CNPJ não conferida; preços, vendas e estoque; papelaria e banca que vendem livro de forma secundária |
| **Concursos** (RF-43) | Concursos literários do Brasil que recebem texto inscrito: prazo, quem pode, taxa, prêmio e edital, com o histórico | Antologias, revistas, chamadas de originais; nomes de quem venceu |
| **Clubes do livro** (RF-45) | Clubes de leitura em atividade no Brasil: cidade ou on-line, quando se reúnem, o que leem e como entrar | Assinatura de livros por correio; nomes de quem media; clubes em prisões |
| **Blog** (RF-49) | Análise, opinião, relatório e resenha sobre literatura e leitura no Brasil, da redação e de leitores, com recorte por município, estado, região ou país | Notícia sem análise, divulgação de livro à venda, texto ou comentário publicado sem revisão |
| Plataforma (RF-31, RF-32) | Portal, território comum (códigos do IBGE), busca, Diadorim, páginas estáticas e dados abertos de todos os módulos | Países como território de indicador ou de mapeamento (DB-7) |

**Módulo Prêmios**

| Dentro | Fora (por enquanto) |
|---|---|
| Prêmio Jabuti, edições 1959–2026 (série completa; listas públicas de indicados de 2000 em diante), o padrão do painel; Prêmio Oceanos, 2003–2026 (todas as listas públicas, categorias Geral, Romance, Poesia, Contos, Prosa e o Grande Prêmio como Livro do Ano), RF-26 | Prêmios ainda não coletados (lista em `dados/coleta/premios_candidatos.md`). Prêmio São Paulo, Biblioteca Nacional, Sesc, LeYa, José Saramago, ABL e Camões estão na base (RF-26); o conjunto da obra (Camões, Machado de Assis) entra à parte, sem misturar com as métricas por livro (RF-30) |
| Romance (Romance Literário a partir de 2020), Contos (Contos e Crônicas até 2017; "Conto" a partir de 2018), Crônica (desde 2018), Poesia, Infantil, Juvenil, **Infantil e Juvenil (só 2018, quando foram fundidas)**, Livro do Ano | Romance de Entretenimento; Infantil Digital; Escritor Estreante; categorias de ilustração e não ficção (exceto Livro do Ano) |
| Autores e ilustradores das obras; organizadores (registrados, fora das contagens); jurados | Tradutores, editores, prêmios de inovação |
| Estado = **UF de nascimento** | Estado de residência |
| Raça **somente por autodeclaração pública** (ou fonte curada por identidade) | Inferência de raça por foto, sobrenome ou IA |
| Gênero com fonte; sem fonte, **atribuído pelo primeiro nome e marcado** (D16) | Atribuição de gênero por apelido ambíguo ou iniciais |

**Fase atual:** o módulo Prêmios está no ar, com os prêmios do RF-26 coletados e a cobertura de atributos das pessoas parcial (ver Metodologia). Os módulos Leitura e Mapeamento estão especificados (RF-31 a RF-34; decisões DB-1 a DB-7 fechadas em 2026-11-20) e em desenho (D37 a D40). O app precisa ser honesto com qualquer cobertura.

## 3. Públicos

- **Pesquisadora ou jornalista:** quer recortes exatos, com fonte, para citar.
- **Leitor curioso:** quer explorar visualmente e descobrir padrões.
- **Gestora pública, bibliotecária ou educadora:** quer comparar o próprio município ou estado com outros, com fonte e ano de cada número.
- **Leitora, livreiro, editora ou autora de Florianópolis:** quer achar livrarias, clubes e livros da cidade, e pedir para entrar no mapa, corrigir ou sair dele.
- **Mantenedor dos dados:** quer acrescentar edições, indicadores e registros sem mexer em código.

## 4. Requisitos funcionais

Cada requisito tem critérios de aceitação (CA) verificáveis. Os marcados com 🧪 têm teste automatizado em `tests/`; os marcados com 👁 são verificados no navegador.

RF-01 a RF-30 formam o **módulo Prêmios**. RF-31 (portal) e RF-32 (território) valem para a plataforma inteira; RF-33 (Leitura), RF-34 (Mapeamento), RF-35 (Eventos) e RF-38 (Editoras) são os módulos novos (RF-39 divide a Leitura em sub-abas) e ficam no fim desta seção.

### RF-01 Base de dados
Os CSVs em `dados/` são a fonte da verdade e seguem `schema.sql`. Um comando gera o banco e os dados do app.
- **CA-01.1 🧪** `python build.py` cria `literadados.duckdb` e `web/dados.json` (mais `web/dados-<prêmio>.json` com vários prêmios, CA-26.14) a partir de `dados/*.csv`.
- **CA-01.2 🧪** O build **falha** (código ≠ 0, mensagem clara) se uma restrição do schema for violada: raça sem fonte, categoria fora do recorte, chave estrangeira inexistente.
- **CA-01.3 🧪** O build **falha** se uma edição coletada tiver lista com tamanho diferente de `vagas_lista`, ou número de premiadas diferente de `vagas_premio`. Edições sem nenhuma indicação contam como "não coletadas" e não falham.
- **CA-01.4 🧪** O build imprime a cobertura por edição (gênero, UF, raça, idade).
- **CA-01.5 🧪** Organizadores (de antologia, obra reunida ou póstuma) ficam com `papel = 'organizador'` e não entram em nenhuma contagem do painel, nem com o filtro "autores e ilustradores". Obra creditada só a organizadores (antologia sem autores listados) é válida no build e fica fora das contagens de pessoas.

### RF-02 Filtros por parte
- **CA-02.1 👁** Não há filtro global: o Panorama, cada janela de gráfico e a galeria de Autores têm **filtro próprio** (período, categorias e papel, que é só autores ou autores e ilustradores; organizadores nunca entram), e cada um vale só para a sua parte. A História guiada e a Diadorim usam sempre a série completa (1959–2025). Cada filtro mostra o resumo do próprio recorte (pessoas · indicações), tem botão de limpar quando foi mudado e baixa em CSV as linhas da sua parte (RF-14).
- **CA-02.2 🧪👁** O estado de cada filtro fica na URL, num parâmetro com o nome da parte (`?panorama=2015-2025~Poesia,Romance~todos`, `?funil=2019-2025`), e o link é compartilhável. Filtros no padrão não aparecem na URL. A ida e a volta da codificação são testadas.

### RF-03 Panorama
- **CA-03.1 🧪👁** Cartões com: indicações, pessoas, obras, % mulheres, **piso** de % negros (com "pelo menos"), cobertura de raça, número de UFs de nascimento distintas (de 27) e número de editoras.
- **CA-03.2 👁** Faixa de cobertura temporal mostra, para todo o período da base (hoje 1959–2026), quais edições têm dados coletados.

### RF-04 Evolução temporal
- **CA-04.1 👁** Barras 100% empilhadas por edição, para a dimensão escolhida (gênero, raça declarada ou região de nascimento) e a etapa escolhida (lista ou premiadas).
- **CA-04.2 👁** Edições não coletadas aparecem como lacuna rotulada "sem dados", nunca como zero.
- **CA-04.3 👁** Marcos anotados: 2018 (reforma: só 1º lugar), 2020 (Romance Literário), 2021 (CBL passa a coletar raça na inscrição).

### RF-05 Funil (teto de vidro)
- **CA-05.1 🧪👁** Para cada grupo (mulheres, homens, negros declarados, cada região), a participação em cada etapa: lista, finalistas (só onde houve 2ª lista), premiadas, vencedoras. Cada ponto mostra o n.
- **CA-05.2 👁** Texto-resumo automático com a maior queda entre lista e vencedoras.

### RF-06 Segregação por categoria
- **CA-06.1 👁** Mapa de calor categoria × indicador (% mulheres, % negros declarados, % Nordeste, % Sudeste), com o valor e o n em cada célula.
- **CA-06.2 🧪** Índice de dissimilaridade de Duncan por gênero entre categorias, com interpretação em texto ("X% das mulheres teriam de mudar de categoria para a distribuição ficar igual à dos homens").

### RF-07 Geografia
- **CA-07.1 👁** Mapa coroplético do Brasil com os limites reais das UFs (malha do IBGE), colorido por pessoas ou por pessoas por milhão de habitantes (Censo 2022), com alternância entre as duas medidas, legenda, dica por UF (nome, pessoas, participações, por milhão) e tabela equivalente. Clicar numa UF lista as pessoas nascidas nela.
- **CA-07.3 🧪** A malha das UFs é um arquivo estático separado de `dados.json` (não entra no limite de 1 MB) e cobre as 27 UFs.
- **CA-07.2 👁** Diagrama Sankey: região de nascimento → região da sede da editora → resultado (premiada ou não).

### RF-08 Idade
- **CA-08.1 👁** Gráfico de enxame (beeswarm): idade no ano do prêmio, cor por gênero, com dica (nome, obra, ano) e mediana por gênero.

### RF-09 Editoras
- **CA-09.1 👁** As 15 editoras com mais indicações, separando premiadas e não premiadas.
- **CA-09.2 🧪👁** Participação de grupos editoriais em comparação com independentes.

### RF-10 Júri e premiados
- **CA-10.1 👁** Para as edições com júri coletado: júri × lista × vencedoras em % mulheres, % negros declarados e % nascidos fora do Sudeste.

### RF-11 Explorador de pessoas e perfis
- **CA-11.1 👁** Galeria de todas as pessoas do recorte (anel de retratos, CA-11.5), com busca por nome, ordenação (prêmios, participações, nome) e alternância para tabela.
- **CA-11.5 🧪👁** Galeria em **anel**: os retratos (só a foto, ou as iniciais) são círculos em anéis concêntricos ao redor de um **centro vazio**. Do anel de dentro para fora segue a ordenação escolhida, e os círculos nunca se sobrepõem nem passam da largura disponível. O centro é sempre um **círculo perfeito** (largura igual à altura, ocupando cerca de 24% da largura do anel), com folga interna, e o texto do resumo se ajusta ao tamanho dele. No hover ou no foco, o retrato ganha brilho de fundo e o centro mostra o resumo da pessoa: nome, UF · ano de nascimento, indicações e selo de 1º lugar ou prêmios. O clique abre o perfil completo em janela modal.
- **CA-11.6 👁** Galeria e tabela são **paginadas**, com 100 pessoas por página. Há setas à esquerda e à direita do anel (e as teclas ← e →) e o indicador "1–100 de 713 · página 1 de 8". O anel ocupa quase a altura toda da tela. Busca e ordenação voltam à página 1. Uma mudança de filtro mantém a página, desde que ela ainda exista.
- **CA-11.7 🧪👁** Em tela de toque (`pointer: coarse`), todo controle tem alvo de pelo menos 44 × 44 px; links dentro de texto corrido (fonte, crédito), pelo menos 24 px. O anel mostra por página só as pessoas que cabem com retratos de 44 px ou mais (`metricas.capacidadeAnel`).
- **CA-11.2 🧪👁** O perfil de cada pessoa tem endereço próprio (`#/pessoa/<id>`, link compartilhável), lista as participações em linha do tempo **do ano mais recente para o mais antigo** (indicações, júri e organização juntos) e a **fonte de cada atributo**. Raça mostra o trecho literal e o link. Há links para Wikidata e Wikipédia quando existem.
- **CA-11.4 🧪👁** Gênero sem fonte pode ser **atribuído pelo primeiro nome** (`genero_evidencia = 'atribuicao'`, sem `genero_fonte`). O build falha se a atribuição vier com fonte ou sem gênero definido. Todo número de gênero (abertura, panorama, história) leva um asterisco quando o recorte inclui pessoas com gênero atribuído. A nota de rodapé diz quantas são, que o dado pode estar errado e como pedir correção (formulário da página Sobre, `sobre.html#sugerir`; em último caso, contato@guma.digital). O perfil e a tabela de pessoas marcam o gênero atribuído com o mesmo asterisco.
- **CA-11.3 🧪👁** Foto, em ordem de preferência: (1) arquivo do Wikimedia Commons com licença livre (CC BY, CC BY-SA, CC0, "Attribution" do Commons ou domínio público), com autoria e licença visíveis e link para a página do arquivo; (2) foto publicada na web com direitos reservados (decisão do responsável pelo projeto, out/2026), exibida da própria fonte, sem cópia no site, sempre com o crédito "Foto: <site>" ligado à página onde ela está e a indicação "direitos reservados"; se o arquivo for do Commons, o crédito leva à página do arquivo, onde estão autoria e licença, sem dizer "direitos reservados". A identidade é conferida pela página (nome e livro da base). Sem foto, um avatar com as iniciais, cuja cor **não** depende de gênero, raça ou região. O carrossel da abertura (CA-19.4) usa só fotos livres.

### RF-15 Página, navegação e tema
- **CA-15.1 👁** Abertura com título, pergunta central e três números do recorte completo de **todos os prêmios da base** (pessoas distintas, % mulheres, piso de % negras), calculados dos dados. Nem o título nem a descrição se referem a um prêmio só: os prêmios e períodos vêm dos dados (DA-5).
- **CA-15.2 👁** Navegação fixa no topo com os menus de módulos (CA-31.4), indicação do módulo atual e tema claro, escuro ou automático (preferência do sistema), lembrado entre visitas. Gráficos redesenham ao trocar o tema.
- **CA-15.4 👁** Ordem das partes depois da abertura: Autores, Panorama, Gráficos e, por último, a história guiada (scrollytelling).
- **CA-15.3 👁** O cabeçalho não tem filtro: cada parte filtrável traz o seu (RF-02).

### RF-16 História guiada (scrollytelling)
- **CA-16.1 👁** Uma narrativa em passos, com um gráfico fixo de pontos (um ponto por pessoa-autora) que se reorganiza a cada passo: todas as pessoas; por gênero; da lista às vencedoras; piso racial; região de nascimento. Um seletor no topo escolhe o prêmio da história ("Todos os prêmios", padrão, ou um deles; DA-4); com todos, cada pessoa é um ponto só, e o passo da lista às vencedoras diz que junta prêmios de formatos diferentes. Os textos não citam um prêmio fixo.
- **CA-16.2 🧪** Todos os números da narrativa vêm de uma função pura sobre os dados (nunca texto fixo) e mostram o n.
- **CA-16.3 👁** A rolagem encaixa em cada passo (scroll-snap). Com `prefers-reduced-motion`, não há encaixe nem animação. Há um link para pular a história, e os passos funcionam com teclado.

### RF-17 Linha do tempo
- **CA-17.1 👁** Linha do tempo de todo o período (hoje 1959–2026) com os marcos do prêmio e, por edição, as obras vencedoras de cada categoria (autoria, editora), com acesso ao perfil de quem venceu.
- **CA-17.2 🧪👁** Por edição, a composição da lista (% mulheres, piso de % negras, % Sudeste, com n) em pequenos gráficos alinhados à linha do tempo.

### RF-18 Referências
- **CA-18.1 🧪👁** Seção de referências com as fontes usadas, agrupadas por domínio (CBL/site oficial, Wayback, imprensa, Wikidata/Wikipédia, Literafro, TSE…), com o número de registros que cada uma sustenta e links. Conta as fontes dos cinco módulos.

### RF-19 Sistema visual próprio
- **CA-19.1 👁** Motion: transições sutis e consistentes (tokens de duração e curva). Botões reagem a hover e clique; seções entram com fade ao rolar; perfil, painel de filtros, menus, notas do botão "i" e todo bloco recolhível (`<details>`: tabelas, temas da Leitura, consultas da Diadorim) abrem e fecham animados; no recolhível, a altura acompanha (pedido de 2026-12-11). Com `prefers-reduced-motion`, nada anima.
- **CA-19.2 👁** Nenhum controle com aparência nativa do sistema: listas de opções (selects) viram menus próprios, operáveis por teclado (setas, Enter, Esc, Home/End) e com `role="listbox"`. Só um clique na própria caixa abre a lista, não no rótulo nem no espaço ao lado. Todo menu de escolha com mais de 4 itens (listas de opções e menus de caixas de seleção, como prêmios e categorias) abre com um campo de busca 🧪, que filtra por parte do nome, sem acento nem caixa, e avisa quando nada combina. Menus de navegação ficam de fora. Caixas de seleção, campos, diálogos, dicas dos gráficos e tabelas recolhíveis seguem o estilo do Literadados. As barras de rolagem são próprias e **grossas** (14 px).
- **CA-19.3 👁** Nenhum link azul sublinhado: nomes de pessoas, fontes, links externos e referências aparecem como chips clicáveis. Links dentro de texto corrido usam a cor da marca, com sublinhado animado no hover.
- **CA-19.4 👁** Abertura: o fundo é um carrossel contínuo de fotos livres em faixas que correm em sentidos opostos, com pontos e brilho animados de leve. Os números da abertura contam até o valor.
- **CA-19.5 👁** No cabeçalho, a marca é o hexágono de sete células de dados, sem referência a um prêmio, à esquerda do nome "literadados" em minúsculas, os dois na cor da marca do tema (D51; o hexágono saiu em 2026-12-21 e voltou em 2026-12-22, a pedido do mantenedor). No hover e no foco, o hexágono gira de leve e as células acendem em sequência; com movimento reduzido, não há animação. O movimento da marca não desloca os botões do cabeçalho. Abaixo de 360 px de largura, fica só o hexágono. O hexágono também está no README e no ícone da aba.
- **CA-19.6 👁** O tema é trocado num botão de ícone de **tamanho fixo**, sem menu: **cada clique passa ao próximo tema** (Automático → Claro → Escuro → Automático), o ícone e o rótulo acessível mostram o tema ativo, e a troca não desloca a rolagem da página.
- **CA-19.8 👁** Dicas (balões) dos gráficos entram e saem com fade, tanto as do Observable Plot quanto as dos gráficos feitos à mão (mapa, Sankey, história).
- **CA-19.9 👁** Em todo gráfico, o elemento sob o mouse (barra, célula, ponto, UF, fluxo) fica em destaque e os demais do mesmo gráfico ficam mais transparentes. Ao sair do gráfico, tudo volta ao normal.
- **CA-19.10 👁** Todo bloco (cartões de número, cartões de gráfico, cartões da linha do tempo, passos da história, blocos de método e referências) ganha um brilho de fundo no hover, um foco de luz na cor da marca que acompanha o ponteiro, e a borda e a sombra acendem junto.
- **CA-19.11 👁** Tabela com mais de 10 linhas não fica toda aberta na página: mostra cerca de 10 linhas, com barra de rolagem própria (no estilo do Literadados) e o cabeçalho da tabela fixo no topo enquanto rola. Vale para o painel, as janelas, os perfis, o Método e as páginas estáticas; a exportação leva todas as linhas.
- **CA-19.12 👁** Mostrar só o necessário (pedido de 2026-11-21): a página mostra o essencial, e o detalhe fica a um clique. Texto de abertura longo mostra a 1ª frase, e o resto vai para um botão "i" (nota que abre ao lado do botão e fecha com Esc, clique fora ou rolagem). Definição e limitações de indicador, critérios de contagem e notas de método ficam em "i". Conteúdo extenso (método, cobertura, fichas) fica em blocos com título e resumo que abrem numa janela, com poucos blocos por página. Nenhum texto ou número ultrapassa o limite do seu bloco.
- **CA-19.7 🧪👁** Contraste AA (≥ 4,5:1) nos dois temas, para texto sobre página, superfície, chips e botões, conferido por teste sobre os tokens de `style.css`. Dicas dos gráficos usam fundo e texto do tema.
- **CA-19.14 🧪👁** Cada tema tem estética própria, a partir da identidade da Guma (pedido de 2026-12-21, D51). **Claro, "papel cortado":** papel branco quadriculado, blocos de cor chapada com corte irregular, módulos do portal como livros em pé numa prateleira. **Escuro, "riso noturno":** roxo profundo com textura de risografia, fios mostarda, títulos de página e de seção em Unbounded, cor limão, e módulos do portal em lista. O HTML é o mesmo nos dois; a paleta dos gráficos é validada para daltonismo em cada tema, e o corte do papel nunca esconde o foco do teclado.
- **CA-19.13 🧪👁** Nos módulos e nos perfis, cada bloco de número tem um ícone de traço à esquerda do rótulo; os cartões da página Sobre também. O ícone é decorativo (`aria-hidden`), segue o rótulo e é o mesmo em todas as páginas. Raça usa um balão de fala (autodeclaração), nunca um desenho de pessoa.

### RF-20 Gráficos em janelas
- **CA-20.1 👁** Da Linha do tempo em diante (linha do tempo, mapa e Sankey, evolução, funil, categorias, idade, editoras, júri), os gráficos ficam **fora do fluxo da página**. A página mostra uma grade de cartões-botão ("Gráficos"), cada um com título, pergunta e ícone, e o clique abre uma **janela modal** grande com o bloco completo (controles, gráfico, legenda, tabela). Autores e Pergunte continuam na página.
- **CA-20.2 👁** Cada janela tem endereço próprio (`#/grafico/<id>`, link compartilhável) e fecha com ×, Esc ou clique fora, voltando ao endereço anterior. Um perfil aberto de dentro da janela abre por cima dela, e fechar o perfil devolve à janela.
- **CA-20.3 👁** A janela traz o próprio filtro no topo (RF-02). O gráfico é desenhado ao abrir, na largura da janela, e redesenhado quando mudam o filtro, o tema ou o tamanho da tela. Janelas fechadas não são desenhadas.
- **CA-20.4 👁** A navegação tem o item "Gráficos" no lugar de "Linha do tempo", "Mapa" e "Análises".

### RF-21 Busca no cabeçalho
- **CA-21.1 🧪** Busca **determinística** (sem IA) sobre um índice montado dos dados: pessoas, livros, editoras, estados, regiões, categorias, edições, gráficos e seções. Ela ignora acentos e maiúsculas, e cada palavra digitada precisa aparecer. A ordem é fixa: nome exato, começo do nome, começo de palavra, trecho; o desempate é pelo tipo, depois pelo tamanho do nome, depois pela ordem alfabética. A mesma busca dá sempre o mesmo resultado. "&" vale "e": "livros e livros" acha "Livros & Livros".
- **CA-21.2 👁** Campo no cabeçalho das duas páginas, que abre com `/` ou Ctrl/⌘+K. Os resultados aparecem numa lista própria com o tipo, o nome com o trecho encontrado destacado e um detalhe (UF · ano, autores · edição, sede…). A lista funciona por teclado (setas, Enter, Esc) e por mouse.
- **CA-21.3 👁** Cada resultado leva ao lugar certo (perfil abre sem trocar de página: RF-44): pessoa → perfil; livro → perfil de quem escreveu; estado/região → perfil do lugar (RF-22); editora → gráfico de editoras; categoria → gráfico de categorias; edição → linha do tempo; gráfico → janela; seção → âncora ou `metodo.html`.
- **CA-21.3a 👁** Digitar numa busca (a do cabeçalho ou a de uma lista da página) não rola a página, mesmo quando a lista encolhe perto do fim. Pedido de 2026-12-21.
- **CA-21.4 🧪👁** Cada endereço aparece uma vez só na lista, em qualquer página. Pedido de 2026-12-23.

### RF-22 Perfis de estados e regiões
- **CA-22.1 👁** Cada UF (`#/uf/<UF>`) e cada região (`#/regiao/<Região>`) tem perfil próprio, com link compartilhável, aberto na mesma janela dos perfis de pessoas. O perfil traz: mapa com o lugar em destaque; números (pessoas-autoras nascidas ali e a parcela do total com UF conhecida, indicações, pessoas premiadas e vencedoras, % mulheres com o asterisco do gênero atribuído, piso de % negras, pessoas por milhão de habitantes comparadas à média do Brasil); parcela por edição (gráfico com o n); parcela por categoria; na região, as pessoas por UF; e a lista de pessoas em chips que abrem os perfis.
- **CA-22.2 🧪** Os números vêm de `metricas.perfilLugar`, uma função pura testada sobre o recorte completo de autores.
- **CA-22.3 👁** Os perfis se ligam entre si: UF de nascimento no perfil da pessoa → perfil da UF; região no perfil da UF → perfil da região; UFs no perfil da região → perfis das UFs; o painel lateral do mapa tem botão para o perfil da UF clicada.

### RF-23 Ranking de pessoas
- **CA-23.1 🧪👁** Uma janela de gráfico mostra as 20 primeiras posições (com empates, podem ser mais) por **prêmios** (pódio), **1º lugares** ou **indicações**, no filtro da janela. Desempate pelas outras medidas e pelo nome; posição de competição (1, 2, 2, 4). Barras com cor por gênero, dica com UF e as três medidas, clique abre o perfil; tabela equivalente exportável.

### RF-24 Perfil de livro
- **CA-24.1 🧪👁** Cada livro tem perfil próprio (`#/obra/<id>`): título, autoria, ilustração e organização (com link para as pessoas), editora (grupo ou independente, sede), ano de publicação, participações no Jabuti do ano mais recente para o mais antigo (categoria, nome original da época e resultado) e outras obras de quem escreveu. Títulos no perfil de pessoa, na linha do tempo e na busca levam a ele; a Diadorim pode citar `#/obra/<id>`.
- **CA-24.2 🧪👁** Capa: `coleta.py capas` procura no Google Books e na Open Library, e a coleta de imagens (`dados/coleta/imagens/`, `coleta.py imagens`) acrescenta lojas e editoras; só vale capa cujo título e sobrenome de autor batem. A imagem é exibida da própria fonte (o Literadados não guarda cópia de capa, que tem direito autoral), com crédito e link. Sem capa, ou se ela não carregar, aparece uma capa tipográfica (título e autoria).
- **CA-24.3 🧪👁** A capa no perfil inclina em perspectiva 3D acompanhando o cursor, com espessura de livro e retorno suave ao sair. O crédito fica imóvel e legível. Toque e preferência por movimento reduzido mantêm a capa estática; navegação e alternativa tipográfica continuam funcionando. A foto de quem escreve inclina do mesmo jeito, na janela de perfil e na página própria (`/pessoas/…/`).

### RF-25 Série histórica (1959–2009)
- **CA-25.1 🧪** A base cobre 1959–2026. De 1959 a 2009 entram os premiados das categorias do recorte, cruzados no site oficial, na página "Edições anteriores" da CBL (Wayback, 2010) e na Wikipédia por edição; listas públicas de indicados só quando achadas completas em fonte da época. Categorias antigas mapeadas para as atuais (Contos/Crônicas/Novelas → Contos; Infantil ou juvenil → Infantil e Juvenil; Livro do Ano Ficção/Não Ficção e Melhor Livro de Ficção → Livro do Ano); Autor Revelação, Ilustração e as demais ficam fora. Editora só com fonte da época.
- **CA-25.2 🧪👁** Toda parte abre na **série completa, do primeiro ao último ano coletado** (hoje 1959–2026): abertura, história guiada, panorama, cada janela de gráfico, galeria de autores, perfis de pessoa, livro e lugar, busca e Diadorim. Os filtros recortam qualquer período dentro da série (por exemplo, 2010–2025), e só o recorte diferente do padrão vai para a URL. Quando o recorte inclui edições sem lista pública (1959–1999), o resumo do filtro avisa quantas.
- **CA-25.3 👁** Onde a série mistura edições com e sem lista pública, o painel diz isso: a história (passo "Da lista ao 1º lugar"), o funil e a linha do tempo explicam que, antes de 2000, a "lista" é só a dos premiados. Marcos da linha do tempo e da evolução incluem 1993 (pódio de 1º a 3º) e 2000 (listas públicas na base). Eixos com dezenas de edições mostram rótulos de 5 em 5 ou de 10 em 10 anos, e as barras não somem no celular.
- **CA-25.4 🧪👁** Indicações sem editora conhecida (série histórica sem fonte da época) não aparecem como uma "editora" no ranking de editoras: ficam fora da lista, e o gráfico informa quantas são.
- **CA-25.5 🧪** Nenhum texto do painel fixa o período antigo: história, perfil de lugar, rodapé da exportação e descrição da página vêm de `dados.json` (`anos`, `anos_coletados`) ou dizem 1959–2025. O `dados.json` não tem mais o campo `recorte`.

### RF-26 Vários prêmios
> Decisões DA-1 a DA-5 fechadas em 2026-10-16 (fim desta seção). A implementação começa pela etapa 0 (CA-26.2), que não muda o painel. Desenho: D31.

O prêmio vira uma dimensão dos dados, ao lado de ano e categoria. Pessoa, obra e editora são **um registro só**, compartilhado entre os prêmios: quem foi indicada ao Jabuti e ao Oceanos tem um perfil, com as duas trajetórias.

**Base e build**
- **CA-26.1 🧪** Há uma tabela `premio` (id, nome, organizador, ano de início, abrangência, fonte) e uma tabela `edicao` (prêmio, ano, regime, fonte). `categoria_edicao`, `indicacao` e `jurado` levam `premio_id` na chave. O build falha se o prêmio não existir, e as checagens de vagas (CA-01.3) valem por prêmio, ano e categoria.
- **CA-26.2 🧪** **Etapa 0, só com o Jabuti:** depois da migração para `premio_id`, a base tem só `premio_id = 'jabuti'`, e `v_participacao` (mais a coluna `premio`), o `dados.json` remontado e todos os testes atuais dão os mesmos números de antes. Só então entra o primeiro prêmio novo.
- **CA-26.3 🧪** Categorias: cada `categoria_edicao` mapeia o nome original para uma **taxonomia comum** (as categorias atuais mais as que os novos prêmios trouxerem, como Ensaio e Dramaturgia, se entrarem no recorte), e há a categoria **Geral** para prêmios de categoria única (prosa e poesia concorrendo juntas). O CHECK de categoria aceita só a taxonomia comum.
- **CA-26.4 🧪** Etapas: o vocabulário canônico (lista, finalista, premiada, vencedora) vale para todos os prêmios. Cada prêmio e edição diz o que é a "lista" ali (por exemplo, semifinalistas) e se houve 2ª lista. O regime de cada edição é um dado por prêmio e ano, não uma regra escrita na view.
- **CA-26.5 🧪** Identidade: a mesma pessoa em dois prêmios é um registro só. `coleta.py normalizar` casa primeiro pela decisão humana registrada, depois pelo QID do Wikidata, depois pelo nome, e o casamento só pelo nome entra numa lista para conferência humana. Obra casa por título **e** a mesma pessoa na autoria, nunca só pelo título; título e sobrenome iguais com pessoas diferentes viram obras diferentes e vão para a conferência. O resultado não muda entre execuções. O build informa quantas pessoas estão em mais de um prêmio e avisa quando há casamentos a conferir.
- **CA-26.6 🧪** A editora é a de cada indicação (o mesmo livro concorre em edições diferentes, de países diferentes; editora homônima de outro país é outra editora). Indicação sem editora com fonte da época fica sem editora, nunca herda a de outro ano ou prêmio. O gráfico de editoras conta a editora da indicação.
- **CA-26.7 🧪** Cobertura (CA-01.4, RF-13) por prêmio e edição.

**Painel**
- **CA-26.8 🧪👁** Todo filtro de parte (RF-02) ganha o **prêmio** (um, vários ou todos), guardado na URL junto com o resto do filtro. A ida e a volta da codificação são testadas. O padrão são todos os prêmios (DA-4), e o padrão não aparece na URL.
- **CA-26.9 🧪👁** Nenhum percentual soma bases diferentes sem avisar. Com mais de um prêmio no recorte, a evolução, o funil, as categorias, o júri e a linha do tempo mostram **um prêmio por faceta** (ou por linha), cada um com o seu n. Os cartões do panorama contam pessoas distintas e dizem quantos prêmios entram no recorte.
- **CA-26.10 👁** O perfil de pessoa mostra a trajetória em todos os prêmios, do ano mais recente para o mais antigo, com o prêmio em cada item. O perfil de livro mostra todas as participações do livro, de qualquer prêmio. A linha do tempo tem os marcos de cada prêmio (criação, mudanças de formato).
- **CA-26.11 🧪👁** Janela nova, **Entre prêmios**: pessoas premiadas em dois ou mais prêmios, sobreposição entre os pares de prêmios (com n) e a ordem em que cada pessoa chegou a cada um.
- **CA-26.12 🧪** Nenhum texto fixa o Jabuti onde a parte cobre vários prêmios: abertura, busca ("Oceanos 2019" como edição), rodapé da exportação, Método e prompt da Diadorim leem os prêmios de `dados.json`.
- **CA-26.13 🧪** Diadorim: `v_participacao` tem a coluna `premio`, e o prompt lista os prêmios, os formatos de cada um e a regra de não comparar taxas de prêmios diferentes sem dizer as bases.
- **CA-26.14 🧪** RNF-06 continua valendo: cada arquivo de dados carregado na abertura tem menos de 1 MB. Com vários prêmios, um arquivo por prêmio (D31), e o painel remonta exatamente as linhas de `v_participacao`.

- **CA-26.15 🧪👁** Plataforma, não um prêmio (DA-5): nenhum texto genérico do site (título da página, abertura, cabeçalhos, rodapés, placeholders, rótulos, prompt da Diadorim, README) se refere a um prêmio só. O nome de um prêmio só aparece junto de um dado ou de uma regra daquele prêmio (ex.: "no Jabuti, até 1999 só há premiados"). Um teste varre `web/` e falha com frases que fixam um prêmio.

- **CA-26.16 🧪** **Prêmio São Paulo de Literatura** (2008–2026, `premio_id = 'sao-paulo'`, abrangência nacional): as duas categorias (Melhor Romance do Ano e Melhor Romance de Estreia, dividida em até 40 e mais de 40 anos em 2013–2018) mapeiam para `Romance`; `nome_original` distingue. A lista são os finalistas (`etapa_lista = finalistas`), com 1 vencedor por categoria; o ano é o da edição (os livros são do ano anterior). Fonte principal: página oficial "Edições Anteriores"; segunda fonte por ano (Wikipédia, PublishNews ou página oficial arquivada). Onde a página atual diverge do registro da época (2013: finalista omitida e rótulos de idade trocados), vale o registro da época, anotado em `observacao`.

- **CA-26.17 🧪** **Prêmio Literário Biblioteca Nacional** (1995–2025, `premio_id = 'biblioteca-nacional'`, Fundação Biblioteca Nacional, abrangência nacional; só autores brasileiros, inscrição pelo próprio autor): cada prêmio do recorte vira uma categoria, com o nome do prêmio em `nome_original` — Machado de Assis (`Romance`; `Prosa` em 1999–2002, quando cobria romance e conto), Artur Azevedo (1995–1998) e Clarice Lispector (2005–) (`Contos`), Alphonsus de Guimaraens (`Poesia`), Glória Pondé (`Infantil e Juvenil` em 2007–2011, `Juvenil` depois), Sylvia Orthof (`Infantil`, 2012–) e o prêmio único de 2004 (`Livro do Ano`). Ensaio, tradução, projeto gráfico, ilustração, quadrinhos e tradição oral ficam fora. A lista é a dos premiados (`etapa_lista = premiados`): só o vencedor até 2008 e em 2012–2016, com empates; pódio de 1º a 3º publicado no resultado oficial em 2009–2011 e de 2018 em diante; 3 finalistas e o vencedor em 2017 (`finalistas`). 2003 não teve prêmio. As listas de obras habilitadas (todas as inscritas válidas, publicadas em 2016 e 2022–2026) ficam fora por enquanto: viraria uma etapa nova (`inscritos`) e exigiria pesquisar milhares de pessoas (decisão do mantenedor).

- **CA-26.18 🧪** **Prêmio Sesc de Literatura** (2004–2025, `premio_id = 'sesc'`, Sesc Departamento Nacional): premia **originais inéditos** de autores estreantes no gênero, inscritos com pseudônimo. A tabela `premio` ganha `obras` (`publicadas` ou `ineditas`), e todo texto que apresenta o prêmio (Método, página do prêmio, prompt da Diadorim, formato na história) diz que ele julga inéditos. Categorias: Romance (2004–), Conto (`Contos`, 2006–) e Poesia (2024–). Só os vencedores têm nome público (`etapa_lista = premiados`); os finalistas de 2012–2013 saíram só com pseudônimo e ficam fora. A indicação fica sem editora (concorreu como original); a editora que publicou o livro depois vai em `observacao`. A edição de 2026 (vencedores de agosto/2026) fica para quando os outros prêmios tiverem 2026.

- **CA-26.19 🧪** **Prémio LeYa** (2008–, `premio_id = 'leya'`, grupo LeYa, abrangência lusófona, `obras = ineditas`): romance inédito inscrito com pseudônimo. Entram o vencedor e os **finalistas identificados por título e autor** (quando o livro saiu depois com o nome da pessoa ou a autoria foi revelada, com fonte); `etapa_lista = finalistas` com `vagas_lista` vazio (a lista é **parcial**: nenhuma edição tem todos os finalistas identificados; o número anunciado fica em `observacao`), ou `premiados` quando não houve lista. Anos sem vencedor ficam fora. A indicação fica sem editora; a editora que publicou depois vai em `observacao`.
- **CA-26.20 🧪** **Prémio Literário José Saramago** (1999–, `premio_id = 'saramago'`, Fundação Círculo de Leitores, lusófono, autor jovem): até 2019 premiava livro publicado, desde 2022 premia romance inédito. `edicao.obras` (`publicadas`/`ineditas`, vazio = o valor do prêmio) guarda isso por edição, e os textos do prêmio (Método, página do prêmio, prompt da Diadorim) dizem desde quando ele julga inéditos. Vencedores e finalistas identificados, como no LeYa.
- **CA-26.21 🧪** **Prêmios da Academia Brasileira de Letras** (`premio_id = 'abl'`, nacional): os prêmios por livro do recorte — Ficção (`Prosa`), Poesia (`Poesia`), Literatura Infantojuvenil (`Infantil e Juvenil`) e os prêmios por livro criados em 2026 — com o nome do prêmio em `nome_original` e só os premiados (`etapa_lista = premiados`); e o **Prêmio Machado de Assis** (conjunto da obra, RF-30).
- **CA-26.22 🧪** **Prêmio Camões** (1989–, `premio_id = 'camoes'`, Portugal e Brasil, lusófono): só conjunto da obra (RF-30), com o júri onde publicado. Não tem indicação de livro: fica fora das partes do painel por livro e aparece no perfil da pessoa, na janela Conjunto da obra, na busca de pessoas e na Diadorim.
- **CA-26.23 🧪👁** Linha do tempo em perfil (pessoa, livro, conjunto da obra) e a tabela de prêmios da página de pessoa vão do ano mais recente para o mais antigo.

**Decisões** (fechadas em 2026-10-16; o desenho de cada uma está em D31)
- **DA-1 Prêmios e ordem:** o Oceanos (ex-Portugal Telecom) é o piloto. Depois vêm o Prêmio Literário da Biblioteca Nacional e o Prêmio São Paulo de Literatura. As categorias ficam nos gêneros do recorte atual, mais `Geral` para categoria única. Período, formato e listas de cada prêmio são conferidos com fonte na coleta.
- **DA-2 Conjunto da obra** (revista em 2026-11-19, decisão do mantenedor): prêmios pelo conjunto da obra (Camões, Machado de Assis da ABL) **entram como um tipo à parte** (RF-30): registrados por pessoa, sem livro, e nunca somados às métricas por livro.
- **DA-3 Autores de fora do Brasil:** entram. A pessoa ganha país de nascimento (`BR` para quem tem UF), e a geografia ganha a dimensão "país"; o mapa continua sendo do Brasil. Raça segue o mesmo protocolo de autodeclaração, e o Método avisa que os termos seguem as categorias do IBGE.
- **DA-4 Visão padrão** (revista em 2026-10-16): o painel abre com **todos os prêmios**; cada filtro tem o seletor de prêmio para recortar um ou vários. Com mais de um prêmio, os gráficos de taxa usam facetas por prêmio (CA-26.9). A História guiada e os perfis de lugar têm o mesmo padrão (todos), com seletor na história. A ordem dos prêmios (coluna `ordem`) só define a ordem de listas e facetas e a coleta, não um prêmio "principal".
- **DA-5 Identidade** (revista em 2026-10-16): o Literadados é uma plataforma de prêmios literários, não de um prêmio. Título ("Quem chega aos prêmios literários?", sem sobretítulo listando os prêmios: retirado a pedido do mantenedor em 2026-11-21), descrição, rodapés, placeholder da Diadorim, busca e textos dos gráficos falam de prêmios em geral; regra que é de um prêmio só (formatos, anos sem lista pública, júri divulgado) aparece com o nome do prêmio. O logotipo perde o jabuti e fica com as células de dados.

### RF-30 Conjunto da obra
> DA-2 revista em 2026-11-19. Desenho: D36.

- **CA-30.1 🧪** A tabela `distincao` (prêmio, ano, `nome_original`, pessoa, fonte) guarda quem recebeu um prêmio pelo conjunto da obra. Cada distinção pertence a uma `categoria_edicao` com `categoria = 'Conjunto da obra'` e `etapa_lista = premiados`, o que deixa o júri na tabela `jurado` de sempre. O build falha se uma categoria de conjunto da obra tiver indicação de livro, se uma distinção estiver em outra categoria ou se o número de distinções diferir de `vagas_premio`.
- **CA-30.2 🧪** As distinções ficam **fora** de `v_participacao` e de toda métrica por livro (lista, finalistas, premiadas, funil, editoras, ranking, abertura). O `dados.json` as leva à parte (`distincoes`, com os prêmios só de distinção em `premios_distincao`); categorias, júris e edições de conjunto da obra não entram nas listas usadas pelas partes por livro.
- **CA-30.3 🧪👁** Janela **Conjunto da obra**: por prêmio, quem foi distinguido (ano, nome, link para o perfil) e a composição das pessoas distinguidas por gênero, raça declarada (piso) e região ou país de nascimento, com n, um prêmio por linha, sem somar prêmios.
- **CA-30.4 👁** O perfil de pessoa lista as distinções junto da trajetória ("Prêmio Camões 2019, conjunto da obra"), e a pessoa distinguida sem livro indicado também tem perfil e aparece na busca. O perfil de edição de um prêmio que tem as duas coisas (ABL) mostra a distinção do ano.
- **CA-30.5 🧪** Diadorim: view `v_distincao` (prêmio, ano, pessoa e os mesmos atributos de pessoa de `v_participacao`), e o prompt diz que distinção não é indicação de livro e não se soma a ela. As páginas estáticas de pessoa listam as distinções.

### RF-27 Encontrável por buscadores e IAs (SEO, AEO, GEO)
O painel é desenhado por JavaScript e os perfis vivem em rotas `#/...`, que buscadores e robôs de IA não indexam. O build gera, a partir dos mesmos dados, páginas estáticas que esses robôs leem sem JavaScript, e cada uma leva ao painel. Desenho: D32.
- **CA-27.1 🧪** `build.py` gera, em `web/`, páginas HTML sem JavaScript: cada prêmio (`/premios/<prêmio>/`), cada edição (`/premios/<prêmio>/<ano>/`, RF-28), cada pessoa da base (`/pessoas/<id>/`), cada UF com pessoas nascidas nela (`/estados/<UF>/`), cada editora (`/editoras/<id>/`, RF-29), as listas de prêmios, pessoas (A–Z), estados e editoras, as perguntas frequentes (`/perguntas/`) e os dados abertos (`/dados-abertos/`). Página de pessoa, prêmio, edição ou UF que saiu da base é apagada.
- **CA-27.2 🧪** Toda página gerada (e `index.html`, `metodo.html`) tem `<title>` próprio, `meta description`, `link rel="canonical"` absoluto em `https://literadados.guma.digital` e sem `.html` (o Cloudflare redireciona `/x.html` para `/x`; `/x`, o painel, e `/x/`, a página de texto, são páginas diferentes), Open Graph e Twitter Card, um só `<h1>`, `lang="pt-BR"` e dados estruturados JSON-LD válidos (`WebSite`, `ProfilePage`/`Person`, `CollectionPage`, `ItemList`, `Book`, `FAQPage`, `Dataset`, `BreadcrumbList`).
- **CA-27.3 🧪** As regras do painel valem nas páginas: todo percentual mostra o n; pessoas negras são piso ("pelo menos"); raça só aparece com autodeclaração, link e trecho, e "sem declaração" nunca é apresentado como branca; gênero atribuído pelo nome vem marcado. No JSON-LD de pessoa nunca há raça, e o gênero só entra quando tem fonte.
- **CA-27.4 🧪** Os números de destaque das páginas (pessoas-autoras, indicações, mulheres e piso de negras, no total e por prêmio) são os mesmos que o painel calcula (`metricas.historia`), conferidos por teste.
- **CA-27.5 🧪** `sitemap.xml` lista todas as páginas indexáveis; `lastmod` só muda quando o conteúdo da página muda (página igual não é regravada). `robots.txt` libera buscadores e robôs de IA e aponta o sitemap. `llms.txt` (resumo, números com n e links) e `llms-full.txt` (premiadas de cada edição, em texto) seguem o formato de llmstxt.org.
- **CA-27.6 🧪** A abertura (`index.html`) traz no HTML os três números reais (gravados pelo build), em vez de zeros de esqueleto, e links para as páginas de consulta. Há `404.html`.
- **CA-27.7 👁** As páginas usam o mesmo cabeçalho, tema e tipografia do site, funcionam a partir de 360 px e passam no axe-core.

### RF-28 Perfil de edição
Cada edição (prêmio + ano) tem um perfil, como pessoas, livros e lugares.
- **CA-28.1 👁** Cada ano da faixa "Edições com listas coletadas" (Panorama) é um link que abre o perfil da edição (`#/edicao/<prêmio>/<ano>`). A busca do cabeçalho e a linha do tempo levam ao mesmo perfil.
- **CA-28.2 🧪👁** O perfil mostra: prêmio, ano, regime (formato) e fonte oficial; números da edição com n (pessoas-autoras, obras, % mulheres, piso de negras, % Sudeste) e a comparação com a edição anterior; gráficos da composição da lista e das premiadas (gênero, raça declarada, região); cada categoria com as obras em ordem de resultado (autoria com link para o perfil, editora, resultado) e o júri divulgado; links para a edição anterior e a seguinte e para a página estática. Números de uma função pura (`metricas.perfilEdicao`).
- **CA-28.3 🧪👁** Texto de contexto, no tom de jornalismo literário: o momento histórico e editorial e como foi a premiação. Vem de `dados/edicao_contexto.csv` (`premio_id, ano, texto, fontes, revisar`), com pelo menos uma fonte por texto, exibida no perfil. Escrito pelo protocolo `dados/coleta/contexto/PROTOCOLO.md`: só fatos com fonte ou da própria base, sem inferir raça ou gênero, sem copiar as fontes. O build falha se um texto não tiver fonte ou se apontar para edição inexistente. Edição sem texto mostra só os dados.
- **CA-28.4 🧪** O perfil de edição é a mesma informação da página estática da edição (RF-27), que traz o texto, as tabelas por categoria e os números, sem os gráficos.
- **CA-28.5 🧪👁** Todo ano da faixa é clicável, inclusive os sem lista (cinza). O ano sem lista abre um perfil que diz o que houve, sem nunca afirmar "não houve premiação" sem fonte: (a) **júri não atribuiu** ou **não houve edição** (prêmio bienal, suspenso, adiado), com o motivo e as fontes, vindos de `dados/edicao_ausente.csv` (`premio_id, ano, situacao, motivo, fontes, conferido_em`; `situacao` ∈ `nao_atribuido`, `sem_edicao`, `aguardando_resultado`); motivo vazio = "a fonte não diz o motivo"; (b) **resultado ainda não anunciado** (`aguardando_resultado`), com a data da conferência; (c) ano com só conjunto da obra (RF-30): mostra a distinção e diz que a base não tem prêmio por livro naquele ano; (d) nenhum dos três: "este ano ainda não está na base". O build falha se uma linha tiver ano com edição na base, ano fora do período do prêmio, situação inválida, fonte que não é URL ou `conferido_em` vazio. Pedido de 2026-12-11.
- **CA-28.6 🧪👁** Cada categoria da edição mostra só o próprio júri, pelo nome original, sem nome repetido, mesmo quando duas categorias têm a mesma categoria geral (São Paulo: romance do ano e estreia). No perfil de pessoa, cada júri aparece com o nome da categoria; "integrou o júri N vezes" conta edições.

### RF-29 Perfil de editora
Cada editora tem perfil próprio, como pessoas e livros. A editora é a da indicação (a edição que concorreu, CA-26.6).
- **CA-29.4 🧪👁** Todo perfil exibe identidade visual: logotipo oficial quando disponível, preservando suas proporções, com imagem da fonte e crédito com link; nos demais, marca tipográfica com iniciais e indicação explícita de que é uma alternativa. A marca tem alternativa textual; uma falha de carregamento revela a marca tipográfica sem imagem quebrada. O catálogo de logotipos é carregado separadamente dos dados principais.
- **CA-29.1 🧪👁** `#/editora/<id>` mostra: nome, grupo editorial (ou independente) e sede; indicações, obras premiadas e 1º lugares, por prêmio; posição entre as editoras da base por indicações; período em que aparece; pessoas-autoras publicadas (pessoas distintas, % mulheres com n, piso de pessoas negras); gráfico de indicações por edição (premiadas e não premiadas) com tabela equivalente; as obras em ordem de ano (prêmio, categoria, autoria com link, resultado); **todas** as pessoas autoras com livro da editora na base, da mais indicada para a menos, com o número de indicações e as do Cenário no fim (pedido de 2026-12-24). Números de uma função pura (`metricas.perfilEditora`).
- **CA-29.2 👁** O nome da editora vira link para o perfil no perfil de livro, no perfil de pessoa, no perfil de edição, na linha do tempo e na busca do cabeçalho; as barras do gráfico de editoras abrem o perfil.
- **CA-29.3 🧪** Página estática `/editoras/<id>/` (RF-27) para cada editora com indicação por autoria (as outras aparecem sem link para página, e o perfil no painel diz que não há indicação), e a lista `/editoras/`, com os mesmos números (paridade testada) e JSON-LD (`Organization`).

### RF-12 Diadorim, a IA do Literadados
Chat flutuante chamado **Diadorim**, em referência à personagem de *Grande Sertão: Veredas*: firme, leal, de poucas palavras e fala com sabor de sertão, mas sempre clara. A personagem é inspirada no livro, sem reproduzir trechos dele.
- **CA-12.1 👁** Botão flutuante no canto inferior direito, com o retrato da Diadorim (chapéu de couro, olhos verdes) animado no hover; o cabeçalho do chat também se anima e acende no hover. O clique abre um painel de chat, que vira tela cheia no celular. O painel fecha com ×, Esc ou o próprio botão.
- **CA-12.2 👁** A primeira mensagem declara que Diadorim é uma **inteligência artificial**, que os números vêm de consultas à base e que ela pode errar.
- **CA-12.3 👁** Login pelo **OpenRouter com PKCE** (S256), feito no navegador. A chave de quem entrou fica só no navegador dela (localStorage) e há botão para sair. Modelo `openrouter/free`, um roteador de modelos gratuitos que suportam ferramentas.
- **CA-12.4 🧪** Contexto completo: o prompt traz as regras do Literadados e o esquema do banco (`contexto.json`, gerado pelo build), e a IA consulta qualquer dado por SQL num **DuckDB que roda no navegador** (DuckDB-WASM), carregado das tabelas em Parquet geradas pelo build. Só leitura na prática: só um `SELECT`/`WITH` passa pela validação, o acesso externo é desligado e a configuração é travada depois da carga, e há limite de linhas. O site é todo estático (RNF-07).
- **CA-12.5 👁** Toda resposta traz referências: links internos que levam à parte do Literadados com a informação (`#/pessoa/<id>`, `#/grafico/<id>`, `#autores`, `#panorama`, `metodo.html#metodologia`, `metodo.html#referencias`) e links das fontes externas da base. Os links internos navegam no próprio painel. O SQL usado aparece recolhível. A resposta interpreta Markdown: negrito, itálico, código, listas (também logo depois de um parágrafo), títulos, citações, linha horizontal e **tabelas** `| … |`, que viram tabelas de verdade e exportáveis. Todo HTML vindo do modelo continua escapado.
- **CA-12.6** Raça como piso, cobertura e gênero atribuído seguem as mesmas regras do painel (o prompt as traz). Sem login, o painel funciona normalmente e o chat só mostra o botão de entrar.
- **CA-12.7 👁** Sugestões de perguntas prontas, incluindo as três perguntas originais do projeto.
- **CA-12.8 👁** Toda mensagem mostra o horário. As respostas mostram também o modelo que de fato respondeu (o `model` devolvido pelo OpenRouter).
- **CA-12.9 🧪👁** Enquanto pensa, a Diadorim mostra os passos: ler o contexto, cada rodada com o modelo, cada consulta SQL (resumida) com o número de linhas devolvidas ou o erro, e a escrita da resposta. No fim, os passos ficam recolhidos na resposta.
- **CA-12.10 👁** Botão "Nova conversa", que limpa o histórico e volta à apresentação.
- **CA-12.11 👁** Configuração do modelo: a lista de **todos os modelos do OpenRouter** vem ao vivo de `GET /api/v1/models`, com busca por nome, filtros "só gratuitos" e "só com ferramentas" (ligado por padrão), preço por milhão de tokens e tamanho do contexto. O padrão é `openrouter/free`. A escolha fica salva no navegador e aparece no cabeçalho do chat.
- **CA-12.12 🧪** Nunca resposta seca: pergunta sobre os dados respondida só com o número (menos de 25 palavras fora das fontes, com consulta feita) leva a Diadorim a insistir uma vez com o modelo, pedindo as linhas por trás do número e o contexto. Se a resposta continuar seca, o Literadados detalha sozinho a contagem (`consultaDeDetalhe`) e mostra o bloco "Quem são" (nome com link, UF, ano, categoria, obra e colocação, e a contagem por estado), marcado como contexto montado pelo Literadados. Vale para qualquer modelo.
- **CA-12.13 🧪** Chamada de ferramenta escrita como texto (`<invoke name=…>`, `<tool_call>{…}</tool_call>`, comum em modelos gratuitos) é executada como chamada normal e nunca aparece na resposta. Na última rodada, o modelo é avisado de que não há mais consultas; se ainda assim só devolver marcação de ferramenta, a Diadorim diz que não fechou a resposta em vez de mostrar código. O campo de pergunta diz o assunto do módulo da página (não "prêmios" em Leitura, Mapeamento ou Eventos).
- **CA-12.14 🧪👁** Skills (dez/2026): Prêmios, Leitura e livros, Eventos, Editoras, Livrarias, Concursos literários, Clubes do livro, Cenário de Florianópolis, Outros autores (acervo da UFSC e Wikidata) e Blog (CA-49.16). Cada skill tem nome, descrição, regras, esquema e perguntas de exemplo. A Diadorim começa com a skill da página aberta, conhece a lista das outras e abre as que a pergunta pedir (`abrir_skill`), em **qualquer página**. Skill aberta continua valendo na conversa até "Nova conversa". Ela nunca responde "isso está em outra página" sobre um dado que está no banco.
- **CA-12.15 🧪** Todos os dados: toda tabela e view de `schema.sql` pertence a pelo menos uma skill e vai descrita nela, e toda tabela carregada por uma skill está descrita. O navegador baixa só as tabelas que a consulta cita, na hora em que cita; as travas de CA-12.4 continuam (um só `SELECT`/`WITH`, sem acesso externo, configuração travada). O acervo da UFSC e os autores do Wikidata seguem à parte dos prêmios (CA-42.14, CA-46.12).
- **CA-12.16 🧪👁** Gráficos no chat (`criar_grafico`): barras, barras empilhadas, linha, área, dispersão, cartões de número e mapa por UF. A IA escolhe a forma e escreve a consulta; **os números vêm sempre do banco**, nunca do texto dela. Cada gráfico tem título, dica no hover, tabela equivalente, legenda com 2 ou mais séries, exportação de imagem (CA-14.2) e as cores do painel (a mesma cor por grupo). Pedido inválido (coluna que não existe, sem número, séries demais) volta como erro para a IA corrigir. Se a biblioteca não carregar, fica a tabela. Marcador do gráfico escrito entre crases, repetido ou inventado pela IA não estraga o resto da resposta.
- **CA-12.17 🧪👁** Diagramas em Mermaid: bloco ```` ```mermaid ```` na resposta vira diagrama (fluxo, linha do tempo, mapa mental etc.) nas cores do tema, com botão de exportar imagem. Rótulo de fluxo sem aspas (parêntese solto) é consertado antes de desistir, e cor fixa escrita pela IA é ignorada; diagrama que siga inválido mostra o código, sem quebrar a resposta. Texto do diagrama não vira HTML, link nem imagem externa.
- **CA-12.18 🧪👁** Tabelas em Markdown: com ou sem barras nas pontas, `|` escapado e alinhamento de coluna (`---:`), com rolagem lateral e exportação.
- **CA-12.19 🧪👁** Links de qualquer skill abrem o perfil certo a partir de qualquer página. O que está em outra página abre em outra aba, para não perder a conversa.
- **CA-12.20 👁** Botão de configuração com ícone de engrenagem. Botão de tela cheia no cabeçalho do chat, com transição animada na ida e na volta (sem animação com `prefers-reduced-motion`); os gráficos se redesenham na nova largura. Esc fecha primeiro a configuração, depois a tela cheia, depois o chat. No celular o chat já ocupa a tela, e o botão não aparece.
- **CA-12.21 👁** Ações em ícones no fim de cada mensagem. Nas respostas: copiar (Markdown, com os links de "Onde conferir"), ler em voz alta, joinha para cima, joinha para baixo e gerar novamente. Na pergunta de quem usa e nos avisos do chat: copiar e ler. A leitura usa a voz do navegador, em português, para ao segundo clique e ao fechar o chat; navegador sem voz não mostra o botão. Gerar novamente refaz a resposta no mesmo lugar, com a conversa até ali, e, se falhar, mantém a resposta anterior.
- **CA-12.22 🧪👁** Joinha abre uma janela com comentário opcional de até 4.000 caracteres; no negativo, também uma lista opcional de tipos de problema. O voto só vale depois de enviado. A pessoa escolhe se a pergunta, a resposta e as consultas vão junto (marcado de início) e lê isso antes de enviar. Nome, conta e IP não são guardados. Se não gravou, a janela diz isso e mantém o que foi escrito.
- **CA-12.23 🧪👁** Resposta cortada pelo limite do provedor: o chat pede o resto e emenda, até 2 vezes. Se ainda faltar, avisa que o modelo parou antes do fim.

### RF-13 Metodologia e transparência
Sobre (o que é o Literadados), Como contribuir, Método e Referências (RF-18) ficam numa **página própria**, `sobre.html` (desde 2026-11-21; a antiga `metodo.html` redireciona preservando a âncora), com o mesmo cabeçalho, logotipo e tema. O item "Sobre" da navegação leva a essa página.
- **CA-13.1 🧪👁** Seção com o que cada módulo tem hoje (registros, período e última conferência, calculados no build), a tabela de cobertura por edição, da mais recente para a mais antiga (ano sem premiação diz isso, não "não coletada"), as definições (etapas, regimes, piso racial, organizadores fora das contagens) e o protocolo de raça.
- **CA-13.2 👁** Instrução de como pedir correção, com fonte, e o contato (formulário da página Sobre, `sobre.html#sugerir`; em último caso, contato@guma.digital).
- **CA-13.3 🧪👁** Cada pessoa registra se a busca de autodeclaração racial foi `completa` (protocolo cumprido) ou `parcial` (interrompida). A cobertura por edição mostra a % de buscas completas, e o panorama avisa quando há buscas parciais: "sem declaração" com busca parcial não significa ausência de declaração.

### RF-14 Exportação
- **CA-14.1 👁** Cada filtro tem um botão que baixa em CSV as linhas filtradas da sua parte.
- **CA-14.2 👁** Todo gráfico (das janelas, do mapa, do Sankey, da história e dos perfis de lugar) tem botão de exportar. Ele abre uma janela com duas opções: **JPG com fundo** (cor de fundo do tema) e **PNG sem fundo** (transparente). A imagem sai em resolução dobrada, com o título do gráfico, a legenda de cores e a linha "Literadados · Prêmio Jabuti <início>–<fim>", com o período do filtro da parte (sem filtro, a série completa).
- **CA-14.3 🧪👁** Toda tabela tem botão de exportar, que abre uma janela com **XLSX** ou **CSV** (UTF-8 com BOM). O XLSX é gerado no navegador, sem biblioteca externa, e os números viram números na planilha.

### RF-31 Portal e módulos
> Decidido em 2026-11-20 (DB-1, DB-4). Desenho: D37, D38. A implementação começa pela etapa 0 (CA-31.1), que não muda nenhum número do módulo Prêmios.

O Literadados deixa de ser um painel de prêmios e vira um portal com módulos. O painel de prêmios continua igual, como um dos módulos.
- **CA-31.1 🧪** **Etapa 0:** depois da reestruturação em portal, `v_participacao`, o `dados.json` remontado, as páginas estáticas e todos os testes do módulo Prêmios dão os mesmos números de antes. Só então entra o primeiro dado dos módulos novos.
- **CA-31.2 👁** Abertura do portal: nome e descrição da plataforma (literatura e leitura no Brasil) e um cartão por módulo com o **nome do módulo** como título (sem pergunta), um ícone de traço à esquerda dele, uma linha curta e um número de destaque calculado dos dados, com link para o módulo. Módulo ainda sem dado não aparece. A página ocupa a largura toda e cabe na tela **sem barra de rolagem** em telas de 360 × 640 px para cima (seis cartões, nesta ordem: Prêmios literários, Autores (`/pessoas/`, desde 2026-12-21), Eventos, Editoras, Leitura e Cenário de Florianópolis, nome do antigo Mapeamento desde 2026-12-17; numa linha na tela larga; na estreita, duas colunas no claro). O título fica direto sobre o fundo animado, sem painel nem colagem. Ao fundo, nos dois temas, faixas que correm devagar só com capas reais de livros vencedores (miniaturas exibidas da fonte, sem cópia, como em D34), com o crédito dos sites na página Sobre; com `prefers-reduced-motion`, as faixas param. No tema escuro, os cartões viram linhas de uma lista.
- **CA-31.3 🧪👁** Cada módulo tem endereço próprio e as próprias seções. Links já compartilhados do módulo Prêmios (`/#/pessoa/<id>`, `/#/grafico/<id>`, `/#/edicao/...`, `?panorama=...` e as demais rotas e filtros) continuam abrindo o mesmo conteúdo. Um teste percorre as rotas antigas.
- **CA-31.4 🧪👁** Cabeçalho **idêntico** em todas as páginas (portal, módulos, Método e páginas estáticas): logotipo, três menus suspensos (cada um com ícone à esquerda do nome, como o **Sobre**; desde 2026-12-28, por pergunta, a pedido do mantenedor: **Quem**: Autores, Editoras, Prêmios literários; **Quando**: Concursos literários, Eventos; **Onde**: Livrarias e sebos, Clubes do livro, Leitura, Cenário de Florianópolis; cada item com ícone à esquerda do nome), os links **Blog** (RF-49) e **Sobre** separados, fora dos menus, busca e tema, na mesma ordem e disposição; muda só o destaque do módulo atual e do seu menu. Abre um menu por vez, por clique ou teclado (Enter, Tab), e fecha com Esc, clique fora ou saída do foco. Até 700 px, um botão "Menu" abre os três juntos, com Blog e Sobre no fim. Módulo novo entra num dos três menus. Atalhos de seção e as outras páginas de consulta não entram no cabeçalho (ficam na página e no rodapé).
- **CA-31.11 🧪** Rodapé **idêntico** em todas as páginas, só com "Literadados" e o crédito "Plataforma desenvolvida pela Guma | Gustavo Simas" (links para guma.digital e gustavosimas.com). Notas da página (gênero atribuído, data de geração) ficam no fim do conteúdo, não no rodapé; links de consulta, contato e créditos de fotos e malhas ficam na página Sobre.
- **CA-31.12 👁** Leitura, Mapeamento e Eventos abrem com fundo animado como o do portal e o da abertura dos prêmios: faixas de fotos que correm devagar atrás do título, relacionadas ao módulo (bibliotecas e leitura; Florianópolis; feiras, bienais e festas literárias). Só fotos de licença livre, exibidas da fonte, com autor e licença numa nota da página. O fundo é decorativo (`aria-hidden`, nenhum dado codificado), para com `prefers-reduced-motion` e não tira o contraste do texto. Editoras usa as capas de livros vencedores do fundo do portal, com o mesmo crédito.
- **CA-31.5 🧪** Busca do cabeçalho (RF-21) sobre todos os módulos: municípios, indicadores, livrarias e clubes entram no índice, com o tipo no resultado e o mesmo critério determinístico de ordem. Todo livro da base também entra, achado por título ou autoria, em qualquer página. Todo resultado de pessoa, livro ou editora abre um perfil que existe: o dos prêmios ou, para quem só está no Cenário de Florianópolis, o do mapeamento.
- **CA-31.6 🧪** Plataforma, não um módulo (amplia CA-26.15): título, descrição, README, `llms.txt` e prompt da Diadorim descrevem a plataforma inteira. Texto de um módulo só aparece no módulo. O teste de textos de plataforma passa a recusar também frases que reduzem o Literadados a prêmios ("plataforma de prêmios literários").
- **CA-31.7 🧪** Diadorim sobre todos os módulos: uma view por módulo no banco do navegador, e o prompt traz as regras de cada um (não comparar pesquisa amostral com censo sem dizer; mapeamento é cadastro incompleto; endereço só de lugar público).
- **CA-31.8 🧪** RNF-06 por módulo: cada módulo carrega só os próprios dados, e cada arquivo carregado na abertura de um módulo tem menos de 1 MB.
- **CA-31.9 🧪** Um só build: `python build.py` monta todos os módulos a partir de `dados/`, e uma inconsistência em qualquer módulo faz o build falhar com mensagem que diz o módulo.

### RF-32 Território
O território é o eixo comum dos módulos: tudo o que tem lugar aponta para um código oficial, nunca só para um nome.
- **CA-32.1 🧪** Tabela `territorio` com Brasil, as 5 regiões, as 27 UFs (código e sigla) e os municípios (código de 7 dígitos do IBGE, nome, UF), da API de localidades do IBGE, com a população do Censo 2022 por município (amplia `uf_populacao.csv`). País entra pelo código ISO 3166-1 (DA-3). O build falha se a tabela não tiver os 27 estados e todos os municípios da fonte.
- **CA-32.2 🧪** Todo dado com lugar nos módulos novos (valor de indicador, livraria, clube, vínculo de pessoa ou obra) aponta para um território pelo código. O build falha com código inexistente.
- **CA-32.3 🧪** Módulo Prêmios: pessoa (município de nascimento) e editora (município da sede) ganham o código do município, casado por nome e UF. Local fora do Brasil fica sem código de município. Nome que não casa (grafia antiga, distrito que virou município) vai para um relatório de conferência humana; a decisão fica registrada e o resultado não muda entre execuções. Nenhum número do módulo muda (CA-31.1).
- **CA-32.4 👁** Perfil de município (`#/municipio/<código>`): reúne o que cada módulo sabe dele, cada bloco com fonte e ano. Desde a RF-41, abre em janela própria em qualquer página. Os perfis de UF e de região (RF-22) ganham o bloco de indicadores de leitura.
- **CA-32.5 🧪** Malha municipal: arquivo estático separado, carregado só quando um mapa de municípios é desenhado (nunca na abertura), com os municípios da tabela `territorio`.
- **CA-32.6 🧪👁** Toda janela de perfil de município, estado e região tem, na mesma ordem: mapa com o lugar em destaque (município no mapa do estado e o estado no mapa do Brasil; lugar pequeno demais para se ver ganha um anel), blocos com o valor mais recente de cada indicador, uma tabela que compara o lugar com os que o contêm e com o Brasil, no mesmo ano, e, por indicador, um gráfico (ano a ano, ou comparação quando há um ano só), um gráfico por recorte e a tabela equivalente. Contagem é comparada por 100 mil habitantes. Clicar num município vizinho no mapa abre o perfil dele. Município sem contorno na malha do IBGE mostra o mapa do estado e diz por quê. O mapa aproxima e afasta por botões, roda do mouse ou pinça, arrasta quando aproximado e tem botão para restaurar a visualização; o primeiro toque em aproximar centra o lugar. No perfil de município, o nome do estado leva ao perfil do estado.

### RF-33 Módulo Leitura
> Decidido em 2026-11-20. Desenho: D39. Fontes conferidas na coleta: a que não tiver o nível territorial ou o recorte prometido sai da leva, com o motivo anotado no Método.

Indicadores agregados sobre leitura, alfabetização e acesso ao livro, por território, ano e recorte demográfico, de fontes oficiais ou pesquisas publicadas. Aqui não há pessoas: há números publicados por outras instituições, com a definição de cada uma.

**Base e build**
- **CA-33.1 🧪** Tabela `indicador` (id, nome, definição em uma frase, unidade, fonte, tipo de fonte: `censo`, `registro_administrativo` ou `pesquisa_amostral`, nível territorial mais fino) e tabela `indicador_valor` (indicador, território, ano, dimensão do recorte, valor do recorte, valor, numerador e denominador quando a fonte publica, tamanho da amostra e margem de erro ou intervalo quando a fonte publica, URL da fonte). O build falha com valor sem fonte, território inexistente, percentual fora de 0–100, recorte fora do vocabulário ou dois valores para a mesma chave. Unidade ∈ percentual, contagem, média, moeda (R$ correntes do ano) e pontuação (escala da avaliação); todo indicador tem um tema (hábitos, alfabetização, escola, mercado, bibliotecas); cada valor pode ter `observacao` (revisão da fonte, arredondamento). Pesquisa amostral sem amostra só passa quando `observacao` diz por que a fonte não a publica.
- **CA-33.2 🧪** Recortes num vocabulário fixo: `total`, `sexo`, `cor_raca` (as cinco categorias do IBGE: branca, preta, parda, amarela, indígena), `faixa_etaria`, `situacao` (urbana ou rural), `escolaridade`, `rede` (pública ou privada, para escolas) e `canal` (vendas ao mercado ou ao governo, no mercado do livro). Cor ou raça só vem da autodeclaração de quem respondeu à pesquisa ou ao censo, como a fonte publica; o Literadados nunca recalcula nem infere. O rótulo segue o termo da fonte ("sexo" no IBGE), e o Método explica a diferença para os termos do módulo Prêmios.
- **CA-33.3 🧪** Honestidade estatística (amplia RNF-02): valor de pesquisa amostral mostra o tamanho da amostra e a margem de erro quando a fonte publica; sem margem publicada, aparece o aviso "margem não publicada pela fonte". Valor que a própria fonte marca como pouco confiável ou suprime não é mostrado como número. Censo e registro administrativo mostram numerador e denominador. Um gráfico nunca põe na mesma escala indicadores de definições diferentes.
- **CA-33.4 🧪** Primeira leva de fontes, cada uma com seção no Método (definição, período, nível territorial, recortes, limitações):
  1. **Censo 2022 (IBGE):** taxa de alfabetização da população de 15 anos ou mais, por município, sexo, cor ou raça e faixa etária.
  2. **Censo Escolar (INEP):** % de escolas com biblioteca ou sala de leitura, por município e rede, nos anos disponíveis nos microdados.
  3. **CNPJ (Receita Federal, dados abertos):** estabelecimentos ativos com atividade principal de comércio varejista de livros (CNAE 4761-0/01) e de edição de livros (CNAE 5811-5/00 e 5821-2/00), por município, em números absolutos e por 100 mil habitantes. O Método avisa que a atividade é declarada pela empresa: o número é um indicador de presença, não um censo de livrarias (o cadastro curado é o RF-34).
  4. **Retratos da Leitura no Brasil (Instituto Pró-Livro):** % de leitores e livros lidos por ano, Brasil e regiões, por sexo, cor ou raça, faixa etária e escolaridade, nas edições publicadas. O Método traz a definição de "leitor" da pesquisa.
- **CA-33.5 🧪** Cobertura: o build imprime, por indicador, os anos, o nível territorial e quantos territórios têm valor. O módulo mostra a mesma cobertura.
- **CA-33.9 🧪** Segunda leva (pedido do mantenedor em 2026-11-21), cada fonte com seção no Método e conferida na coleta (a que não tiver o dado prometido sai, com o motivo):
  - **PNAD Contínua (IBGE, SIDRA):** taxa de analfabetismo de 15 anos ou mais, por ano (2016 em diante), Brasil, regiões e UFs, por sexo e cor ou raça quando a tabela publica;
  - **INAF (Ação Educativa / Instituto Paulo Montenegro):** níveis de alfabetismo funcional da população de 15 a 64 anos, Brasil, nas edições publicadas;
  - **SAEB (INEP):** proficiência média em Língua Portuguesa (5º e 9º anos do fundamental e 3º ano do médio), Brasil, UFs e municípios, pelas planilhas oficiais, de 2011 a 2025. Nos municípios o INEP só publica a rede pública: o mapa mostra essa média, e o perfil da cidade compara com a rede pública do estado e do Brasil (nome com "(rede pública)");
  - **PISA (OCDE/INEP):** pontuação média do Brasil em leitura, por edição;
  - **Mercado do livro (CBL/Nielsen, SNEL):** exemplares produzidos e vendidos e faturamento do setor editorial, Brasil, por ano, nas edições publicadas da pesquisa "Produção e Vendas do Setor Editorial Brasileiro" e do "Painel do Varejo de Livros";
  - **Bibliotecas públicas (Sistema Nacional de Bibliotecas Públicas / MUNIC-IBGE):** municípios com biblioteca pública e número de bibliotecas, por UF e município quando houver cadastro aberto.
- **CA-33.10 👁** Panorama por tema no alto do módulo: hábitos de leitura, alfabetização e alfabetismo, escola, mercado do livro e bibliotecas. Cada tema tem cartões com o último valor do Brasil (com ano, n e fonte) e um gráfico pequeno da série; o clique leva o indicador ao mapa ou gráfico (CA-33.11). Indicador só nacional (PISA, INAF) nunca vira mapa: a série ocupa o lugar dele.
- **CA-33.10a 👁** Cada tema do panorama recolhe e expande pelo título (`<details>`/`<summary>` nativo, teclado incluído); o título mostra quantos indicadores o tema tem. Abre expandido. Um indicador escolhido pela URL ou por outro controle reabre o tema dele. Pedido de 2026-12-11.
- **CA-33.11 👁** Palco: a partir de 900 px, o mapa ou gráfico do indicador fica fixo à esquerda, inteiro na tela, e os blocos por tema ficam à direita; o clique num bloco troca o gráfico sem rolar a página. Abaixo de 900 px, uma coluna: o mapa vem antes dos blocos, e o toque num bloco leva até ele. Ano e território ficam junto do mapa; o recorte, junto do gráfico dele. O mercado do livro, na aba Livros (CA-39.2), usa o mesmo palco. Pedido de 2026-12-21.
- **CA-33.12 👁** Subabas no palco: Mapa (ou Gráfico, quando não há mapa), Números (cartões, maiores e menores, tabela) e Anos e grupos (série e recorte). Trocam o conteúdo no mesmo lugar, sem rolar a página; o que passa da altura rola dentro do painel. A subaba continua aberta ao trocar de bloco, funciona com as setas do teclado, e link com recorte abre em Anos e grupos. Pedido de 2026-12-21.

**Painel**
- **CA-33.6 👁** O módulo abre com um indicador e um território escolhidos (padrão: Brasil). O mapa mostra o indicador por UF ou por município, com legenda, dica (território, valor, n ou numerador e denominador, ano, fonte) e tabela equivalente. A série temporal aparece quando há mais de um ano, e a comparação por recorte quando a fonte tem recorte (ex.: alfabetização por cor ou raça na UF). O clique num território abre o perfil dele (CA-32.4).
- **CA-33.7 🧪👁** A escolha de indicador, território, ano e recorte fica na URL e é compartilhável. A ida e a volta da codificação são testadas. Os números vêm de uma função pura testada.
- **CA-33.8 🧪** Páginas estáticas (RF-27): uma por indicador, com a tabela por UF, e as páginas de UF ganham o bloco de leitura. `indicador_valor` sai inteiro em CSV na página de dados abertos.

### RF-34 Módulo Mapeamento (Florianópolis)
> Decidido em 2026-11-20. Desenho: D40. Versão inicial só em Florianópolis (código IBGE 4205407); o modelo é por município, para crescer sem mudar a base (DB-3). Ordem de coleta: editoras e livrarias, depois autoras, autores e obras, por último clubes do livro (DB-4).

Cadastro curado da cena literária de um município. É um cadastro, não um censo: diz o que foi mapeado e conferido até agora, nunca "o que a cidade tem".

**Base e build**
- **CA-34.1 🧪** Pessoa, obra e editora são as mesmas tabelas do módulo Prêmios: uma pessoa de Florianópolis que já chegou a um prêmio é um registro só, com a trajetória nos prêmios e o vínculo com a cidade. Livraria e clube do livro são tabelas novas. O casamento de pessoas e obras segue o CA-26.5 (decisão humana, depois QID, depois nome com conferência).
- **CA-34.2 🧪** Todo registro do mapeamento tem fonte (URL) e `verificado_em` (data da última conferência). Livraria, clube e editora têm também `situacao` (`ativa`, `encerrada` ou `incerta`). O build falha sem fonte ou sem data. Registro encerrado continua na base, marcado, com o ano de encerramento quando conhecido. Registro com mais de 12 meses sem verificação aparece como "a conferir".
- **CA-34.3 🧪** Vínculo com o município explícito, com tipo e fonte (DB-2):
  - pessoa: `nascimento` (município de nascimento, como no resto da base) ou `atuacao` (vive ou trabalha na cidade, dito numa fonte pública: minibiografia de editora, entrevista, site da pessoa). Uma pessoa pode ter os dois;
  - obra: `autoria` (de pessoa com vínculo), `editora` (publicada por editora com sede na cidade) ou `ambientacao` (passada na cidade, dito numa fonte). Uma obra pode ter vários;
  - editora: sede no município; livraria e clube: endereço ou local de encontro no município.
  O build falha com vínculo sem tipo ou sem fonte. Nenhum número soma vínculos diferentes sem dizer o critério.
- **CA-34.4 🧪** **Livraria:** estabelecimento cuja atividade principal é vender livros ao público. Campos: nome, tipo (`geral`, `sebo`, `especializada` com o foco, `cafe_livraria`, `online`), rede ou independente, endereço e bairro (loja física), coordenadas, site e redes. Livraria só on-line com sede na cidade entra sem ponto no mapa. Papelaria e banca que vendem livro de forma secundária ficam fora. Candidatas vêm do CNPJ (CNAE 4761-0/01) e do OpenStreetMap; só entra quem tem sinal público de funcionamento (site, rede social ativa, página de evento, matéria), e as demais ficam no relatório de candidatas.
- **CA-34.5 🧪** **Editora:** sede no município e ao menos um livro publicado verificável (ISBN, catálogo de biblioteca ou página da editora). Tipo: `comercial`, `universitaria`, `independente` ou `artesanal` (inclui cartonera e editora de fanzine). Edição do autor não vira editora.
- **CA-34.6 🧪** **Autora ou autor:** pessoa com ao menos um livro publicado verificável (por editora ou edição do autor) e vínculo com a cidade (CA-34.3). Gênero, raça e nascimento seguem as regras da base: raça só autodeclarada, com trecho e link; gênero atribuído pelo nome marcado (CA-11.4). Só dados públicos e profissionais: nome literário, obras, vínculo, links públicos. Nunca endereço, telefone ou e-mail pessoal.
- **CA-34.7 🧪** **Obra:** livro de pessoa ou editora mapeada, ou ambientado na cidade, com ano, editora e ISBN quando houver. A capa segue o CA-24.2 (exibida da fonte, com crédito).
- **CA-34.8 🧪** **Clube do livro:** grupo com pelo menos dois encontros marcados para discutir livros, mesmo que o ciclo seja curto (decisão do mantenedor, 2026-12-22), e com canal público (site, rede social, página de livraria ou biblioteca). Campos: nome, formato (`presencial`, `online`, `hibrido` ou `nao_informado`), periodicidade, foco (gênero, tema, público), aberto a novos membros ou não, quem organiza (instituição ou "independente") e local de encontro (`nao_informado` quando a fonte só traz o canal, por exemplo um @ numa programação de evento; então sem endereço nem ponto). Privacidade (DB-6): endereço só de lugar público (livraria, biblioteca, café); clube que se reúne em casa não tem endereço nem ponto no mapa. O nome de quem organiza um clube independente não é publicado, só o canal público do clube.

**Painel**
- **CA-34.9 👁** O módulo abre com um mapa da cidade com livrarias e clubes presenciais, com filtros por tipo e situação. O mapa é detalhado: contorno do município (na capital, parte insular e continental), distritos com nome, lagoas e municípios vizinhos, só com a terra firme preenchida (o limite administrativo avança sobre o mar), com zoom por botões, arraste, pinça e Ctrl + roda (a roda sozinha rola a página). Os rótulos não se sobrepõem, e pontos e textos mantêm o tamanho na tela. Há e uma lista equivalente (o mapa nunca é o único acesso, RNF-05). Abaixo, editoras, autoras e autores e obras em listas com busca e filtros (tipo, vínculo, situação). Livraria (`#/livraria/<id>`), clube (`#/clube/<id>`), pessoa, obra e editora têm perfil no módulo, com o vínculo e a fonte. Quem também está nos prêmios ganha link para o perfil de lá, e o perfil dos prêmios ganha o bloco "Em Florianópolis", com link de volta.
- **CA-34.10 🧪👁** Os números do módulo dizem o critério e o caráter de cadastro: "autoras e autores mapeados: X nascidos em Florianópolis, Y que atuam na cidade, Z nos dois", "livrarias ativas mapeadas", com a data da última conferência. Percentuais (gênero, piso de pessoas negras) mostram o n e seguem as regras do módulo Prêmios. Números de uma função pura testada.
- **CA-34.11 👁** Sugerir, corrigir ou sair: no fim da página Sobre (`sobre.html#sugerir`; o endereço antigo, `mapeamento.html#sugerir`, leva até lá), um formulário público, sem login, que é o canal principal de contato de todo o site (o e-mail contato@guma.digital é o último caso), para sugerir um registro, corrigir um dado (com fonte) ou pedir a remoção de dados sobre si. Nada entra no site sem revisão humana. O que é aceito vai para os CSVs em `dados/` (a fonte da verdade continua sendo o CSV). Pedido de remoção de pessoa é atendido. O formulário pede só o necessário: assunto e mensagem são obrigatórios; nome, fonte e contato são opcionais e dizem isso no rótulo. 🧪 Se o envio falhar ou faltar campo obrigatório, a resposta diz que o pedido não foi recebido e dá o e-mail de contato; nunca agradece por um pedido perdido. O pedido fica guardado no banco do Cloudflare, e um aviso vai para o e-mail da Guma; aviso que falha não perde o pedido (D54).
- **CA-34.12 🧪** Páginas estáticas (RF-27): a página do mapeamento da cidade, com as listas, e uma página por livraria e por clube, com JSON-LD (`BookStore`, `Organization`). Os registros saem em CSV na página de dados abertos, sem nenhum campo além dos que o painel mostra.

**Decisões** (fechadas em 2026-11-20 pelo mantenedor; o desenho está em D37 a D40)
- **DB-1 Identidade** (revê DA-5): o Literadados é uma plataforma de dados sobre literatura e leitura, com foco no Brasil. Prêmios é um módulo. O título da abertura passa a falar da plataforma, e "Quem chega aos prêmios literários?" vira a pergunta do módulo Prêmios. O logotipo de células de dados continua.
- **DB-2 Vínculo com o município:** nascimento e atuação são vínculos diferentes, cada um com fonte, e nunca são somados sem dizer o critério. "Estado = UF de nascimento" continua valendo para o módulo Prêmios.
- **DB-3 Escala do mapeamento:** só Florianópolis na versão inicial. (Para livrarias, ver a DB-18.) Outro município entra quando houver quem mantenha os registros de lá, pelo mesmo modelo.
- **DB-4 Ordem:** (1) portal e território, sem mudar números do módulo Prêmios (CA-31.1); (2) Leitura, com as quatro fontes do CA-33.4; (3) Mapeamento: editoras e livrarias, depois autoras, autores e obras, por último clubes.
- **DB-5 Contribuição:** formulário com revisão humana, sem servidor próprio (RNF-07). O CSV continua sendo a fonte da verdade.
- **DB-6 Privacidade:** no mapeamento, só dados públicos e profissionais de pessoas; endereço só de estabelecimento ou de lugar público; remoção atendida a pedido da pessoa.
- **DB-7 Países:** o território aceita país desde já (DA-3), mas indicadores e mapeamento fora do Brasil ficam para uma versão futura.

### RF-35 Módulo Eventos literários (Brasil)
> Pedido do mantenedor em 2026-11-21. Desenho: D41. Decisões DB-8 a DB-10 no fim desta seção.

Cadastro curado de eventos literários do Brasil (festivais, feiras, bienais, festas literárias, encontros, jornadas, salões), com as edições passadas e as anunciadas. Como o Mapeamento, é cadastro, não censo: diz o que foi mapeado até agora.

**Base e build**
- **CA-35.1 🧪** Tabela `evento` (id, nome, tipo ∈ `festival`, `feira`, `bienal`, `festa_literaria`, `encontro`, `jornada`, `salao`, `outro`; município-sede em `territorio`; organizador; site; redes; ano da 1ª edição; fonte; `verificado_em`) e tabela `evento_edicao` (evento, ano, número da edição, data de início e de fim, município, local, tema, homenageada ou homenageado, situação ∈ `realizada`, `prevista`, `cancelada`, `adiada`, `formato` ∈ `presencial`, `online`, `hibrido`, público estimado com a fonte dele, fonte, `verificado_em`). O build falha com edição sem fonte ou sem data, data de fim antes da de início, município inexistente, público sem fonte, edição `prevista` com data de fim anterior à data de verificação, ou `realizada` com data de início posterior a ela.
- **CA-35.2 🧪** Homenageada ou homenageado que está na base de pessoas é ligado pelo id (link para o perfil); quem não está fica só com o nome. Nenhum atributo de pessoa (gênero, raça) é inferido pelo evento.
- **CA-35.3 🧪** O ano de uma edição é o da data de início. Uma edição por evento e ano; evento que acontece duas vezes no mesmo ano usa edições com sufixo no número.

**Painel (`eventos.html`)**
- **CA-35.4 👁** O módulo abre com os **próximos eventos** (edições com data de fim a partir de hoje, na data do navegador), em ordem de data, e mostra a contagem de eventos e de edições mapeados, as UFs com eventos e a data da última conferência ("mapeados até agora").
- **CA-35.5 👁** Gráfico de tempo do ano escolhido (calendário em barras: uma barra por edição, do primeiro ao último dia, sobre os meses, com a data de hoje marcada; dica com nome, cidade, datas e situação; clique abre o perfil), mapa por UF com o número de edições no ano (tabela equivalente) e linha do tempo de cada evento (edições por ano, com situação). Filtros por tipo, UF, ano e situação, guardados na URL.
- **CA-35.6 🧪👁** Perfil de evento (`#/evento/<id>`): tipo, cidade, organizador, site, todas as edições com datas, local, tema, homenageados (com link para o perfil quando a pessoa está na base), público com fonte e situação. Números de funções puras testadas (`metricas.proximosEventos`, `metricas.filtrarEventos`, `metricas.resumoEventos`).
- **CA-35.7 👁** Perfil de município (CA-32.4) e página do mapeamento da cidade listam os eventos do município.

**Para buscadores e IA**
- **CA-35.8 🧪** Páginas estáticas `/eventos/` (por UF e por mês do ano corrente) e `/eventos/<id>/`, com JSON-LD `Event` por edição (`startDate`, `endDate`, `location` com cidade e UF, `eventStatus`: agendado, cancelado, adiado). A busca do cabeçalho acha eventos; o portal ganha o cartão do módulo; o total de eventos conta todos os cadastrados, com ou sem edição, igual em todo lugar; os dados saem em CSV na página de dados abertos.
- **CA-35.9 🧪** Diadorim no módulo Eventos (views `v_evento_edicao`), com as regras: cadastro, não censo; data e fonte de toda edição; "prevista" não é confirmação de que aconteceu.

**Decisões** (padrão do projeto, 2026-11-21; podem ser revistas pelo mantenedor)
- **DB-8 Recorte:** eventos abertos ao público cujo centro é a literatura ou o livro (feiras do livro, festas literárias, bienais, festivais e encontros de escritores). Ficam fora eventos internos de uma escola, lançamentos de livro, saraus recorrentes semanais e eventos acadêmicos (congressos), que pedem outro recorte.
- **DB-9 Abrangência inicial:** o Brasil todo, começando pelos eventos mais conhecidos de cada UF e pelas edições de 2015 em diante (mais as anteriores quando houver lista pública completa), e pela edição seguinte quando já anunciada.
- **DB-10 Datas:** "passado" e "futuro" são calculados no navegador pela data de hoje; a situação gravada (`prevista`, `realizada`) é a da última conferência, e edição prevista cuja data já passou aparece como "a conferir" até ser atualizada.

### RF-36 API pública e servidor MCP
> Pedido do mantenedor em 2026-12-11 (plano em `spec/proposta-api-mcp.md`, aprovado). Desenho: D46. Licença decidida em 2026-12-22
> (`spec/proposta-licenca.md`, D55): dados e textos próprios em CC BY 4.0, código em MIT.

Os mesmos dados e as mesmas regras do painel, para programas (API) e para assistentes de IA (MCP), só leitura e sem conta.

**API (JSON estático gerado pelo build)**
- **CA-36.1 🧪** O build gera `web/api/v1/` inteiro a cada execução (o que sai da base sai da API): `index.json`, `premios.json`,
  `premios/<prêmio>.json`, `premios/<prêmio>/<ano>.json`, `pessoas.json`, `pessoas/<id>.json`, `obras/<id>.json`, `editoras/<id>.json`,
  `estatisticas/<prêmio>.json`, `leitura/indicadores.json` e `leitura/<indicador>/<BR|UF>.json`. Todo arquivo tem o envelope
  `{versao, licenca, citar_como, link, dados, fontes, avisos}`.
- **CA-36.2 🧪** Os números de `estatisticas` e o resumo de cada edição são os das páginas estáticas (`seo.resumo`): pessoas distintas,
  mulheres, negras (piso, com aviso), gênero atribuído, sem declaração, UF; todo percentual vem com o n.
- **CA-36.3 🧪** Raça só sai com a evidência, a fonte e o trecho. Foto com direitos reservados (D34) não sai: só a página de origem e o
  crédito. Foto livre (Commons) sai com autor e licença. Capas não saem.
- **CA-36.4 🧪** `api/openapi.json` descreve os endpoints; a página `/api/` explica a API e o MCP com exemplos; `llms.txt` aponta os dois.

**MCP (`/mcp`, no Worker do site)**
- **CA-36.5 🧪** Streamable HTTP sem estado: `POST /mcp` com JSON-RPC (`initialize`, `ping`, `tools/list`, `tools/call`,
  `resources/list`, `resources/read`); notificação → 202; `GET` → 405; CORS aberto. Oito ferramentas só leitura (`buscar`,
  `perfil_pessoa`, `edicao`, `obra`, `estatisticas`, `comparar_premios`, `indicadores_leitura`, `serie_leitura`) e dois recursos
  (`literadados://metodo`, `literadados://premios`).
- **CA-36.6 🧪** `estatisticas` e `comparar_premios` usam `metricas.filtrar` e `metricas.kpis` sobre o `dados.json`: os números do painel.
  `comparar_premios` dá uma linha por prêmio, nunca a soma. Erro de entrada volta como resultado com `isError`, não como falha do protocolo.
- **CA-36.7 🧪** Limites: 60 chamadas por minuto por IP (binding de rate limiting; 429), corpo acima de 64 KB → 413, listas com até 200 itens.
- **CA-36.8 👁** Um cliente MCP de verdade (MCP Inspector ou Claude) lista e chama as ferramentas no endereço publicado.
- **CA-36.9 🧪** Licença: toda resposta da API e do MCP que traz dados diz a sua no campo `licenca`: CC BY 4.0 no que é próprio e "termos da fonte" em toda resposta
  de Leitura. Perfil com foto ou trecho citado diz que eles ficam de fora. A página Dados abertos traz a licença de cada tabela e os avisos sobre terceiros e dados pessoais.

### RF-37 Aviso mensal de novas editoras
Todo mês, o projeto verifica se apareceram editoras novas na lista do Guia de Editoras (SNEL e NielsenIQ BookData) e no Wikidata, e propõe as candidatas para revisão humana.
- **CA-37.1 🧪** Só sai como nova a editora que nunca apareceu naquela fonte. Rodar de novo sem mudança na fonte não altera arquivo. A primeira execução de uma fonte só registra o que já existe, sem candidatas.
- **CA-37.2 🧪** A rotina não cria editora no site: grava candidatas em `dados/coleta/editoras/novas.csv`, com a fonte, a página e a editora do site que tem o mesmo nome, se houver.
- **CA-37.3 🧪** Fonte fora do ar, com formato diferente ou com menos de 80% do que já tinha é erro, não "nenhuma novidade", e não altera arquivo.
- **CA-37.4 🧪** A lista do SNEL não é republicada no repositório (não há licença declarada): do que já foi visto fica só um resumo (hash); só as candidatas novas saem com nome.
- **CA-37.5 👁** Falha nesta verificação não impede a atualização dos outros dados do mês, mas deixa a execução vermelha.

### RF-38 Módulo Editoras (Brasil)
> Pedido do mantenedor em 2026-12-17. Desenho: D49. Decisões DB-11 e DB-12 no fim desta seção.

Cadastro das editoras do Brasil com indicadores, mapa, gráficos e tabelas. É cadastro, não censo: diz o que foi mapeado até agora.

**Base e build**
- **CA-38.1 🧪** Tabela `editora_wikidata`: item do Wikidata, nome, município ou UF da sede, ano de fundação e de encerramento, site e, quando é a mesma, a editora da base. Só entra item conferido por uma pessoa (`dados/coleta/editoras/wikidata.csv`). O build falha com município ou editora inexistente, encerramento antes da fundação, ano no futuro ou site que não é link.
- **CA-38.2 🧪** `editoras.json` reúne as editoras do Brasil da base e as do Wikidata, sem repetir a que está nas duas. Estrangeiras e sem país informado ficam fora, e a página diz quantas são. Indicações, premiadas e 1º lugares são iguais aos do ranking de `/editoras/`. Sede da base vence a do Wikidata.

**Painel (`editoras.html`)**
- **CA-38.3 🧪👁** Uma linha de filtros (busca por nome, UF, cidade, grupo, origem) vale para todos os números, gráficos e a tabela, e fica na URL.
- **CA-38.4 👁** Indicadores: editoras no filtro, com obra indicada a prêmio, cidades e UFs com sede, concentração em São Paulo e Rio de Janeiro e ano mediano de fundação, cada um com o n; e, como contexto, os estabelecimentos editoriais com CNPJ ativo (indicador da Receita, RF-33).
- **CA-38.5 👁** Gráficos, cada um com tabela equivalente e n: mapa por UF (editoras do cadastro, CNPJ ativos ou CNPJ por 100 mil habitantes), cidades com mais editoras, fundação por década, editoras com mais indicações (premiadas e não premiadas) e grupos editoriais.
- **CA-38.6 👁** Tabela de todas as editoras do filtro, ordenável por nome, indicações ou fundação e exportável, com link para o perfil (RF-44), o site e a fonte.

**Plataforma**
- **CA-38.7 🧪** Cabeçalho, portal, busca (inclusive editoras fora dos prêmios), `sitemap.xml`, dados abertos e Diadorim (`contexto-editoras.json`) incluem o módulo.
- **CA-38.8 🧪** Sede preenchida pelo Guia do SNEL leva o link da fonte em `editoras_enriquecidas.csv` e crédito na página e no método. Editora que só está na lista do SNEL não aparece no site.

**Decisões**
- **DB-11 Recorte:** editora de qualquer época com sede no Brasil. Sai o que o Wikidata classifica como editora mas é outra coisa (jornal, universidade, biblioteca, empresa estrangeira).
- **DB-12 Subsetor:** só existe na lista do SNEL, que não declara licença; entra depois da autorização (T44.4).

### RF-39 Leitura em sub-abas: Leitura no Brasil e Livros, com audiolivros
> **Proposta de 2026-12-18, aprovada no mesmo dia (DB-13, DB-14 e DB-16).** Pedido do mantenedor: dividir o módulo Leitura em abas, com uma de livros ("todos os livros que existem no Brasil", com autor, editora, lançamento, gênero e origem) e uma de audiolivros. Desenho: D50 (rascunho). DB-13, DB-14 e DB-16 decididas pelo mantenedor em 2026-12-18; DB-15 (pedir dados à CBL e à Biblioteca Nacional) aberta e sem travar nada, no fim desta seção.

**O que a pesquisa achou (2026-12-18).** Nenhuma base aberta reúne todos os livros do Brasil:
- a Agência Brasileira do ISBN (CBL, desde 2020) só tem consulta título a título, sem download nem API pública, e ISBN emitido não é livro publicado (catálogos de exposição, anais e softwares também recebem ISBN);
- o catálogo da Biblioteca Nacional (MARC 21, depósito legal) não tem download em lote; o acesso por Z39.50 acertado em abril de 2026 é do SNEL, e nem todo livro chega ao depósito legal;
- a Metabooks (MVB Brasil), a base de metadados mais completa (ONIX), é comercial e só tem o que as editoras cadastram;
- Wikidata, Open Library e Google Books cobrem pouco do livro brasileiro, e o Google Books não permite copiar a base.

Gênero e origem de quem escreveu não existem em nenhum catálogo: no Literadados vêm da pesquisa pessoa por pessoa, com fonte (RF-01), o que não escala para todos os livros do país. Audiolivros: só há números de mercado (relatórios de uma distribuidora, a Bookwire; e pesquisas da CBL e da Nielsen que somam e-book e audiolivro) e catálogos fechados das plataformas.

Por isso a aba Livros mostra **o que o Literadados tem e diz o recorte**: os números do mercado do livro e o catálogo dos livros que já estão na base. O catálogo do país só entra com dados cedidos (DB-15).

**Abas**
- **CA-39.1 👁** `leitura.html` ganha duas abas (padrão ARIA `tablist`, teclado incluído): **Leitura no Brasil** (o módulo de hoje, sem mudança de número, menos o tema que vai para Livros) e **Livros**, que tem um bloco de audiolivros (DB-13). A aba fica na URL (`?aba=livros`) e é compartilhável; sem `aba`, abre Leitura no Brasil, e os links antigos continuam valendo. Cabe em 360 px sem rolagem lateral. Uma aba só baixa os dados quando é aberta.

**Livros**
- **CA-39.2 🧪** O tema "Mercado do livro" (títulos editados, exemplares produzidos e vendidos, faturamento, preço médio, varejo) passa a ficar na aba Livros (DB-14), com os mesmos dados e as mesmas regras do CA-33.3, incluindo o recorte por canal de venda. Nenhuma fonte nova, salvo a do audiolivro (CA-39.7). Os indicadores que descem ao município (CNPJ de livrarias e de editoras, municípios com livraria) ficam na primeira aba, no tema "Livrarias e editoras".
- **CA-39.3 🧪👁** Catálogo do Literadados: todas as obras da base (prêmios e Cenário de Florianópolis), com título, autoria (link para a pessoa), editora, grupo, sede, ano de publicação, prêmios e categorias e capa. Filtros numa linha (busca, ano, editora, UF da sede, prêmio, categoria), na URL. Tabela ordenável e exportável; o clique abre o perfil do livro (RF-24).
- **CA-39.4 🧪** "Gênero" do livro é a **categoria em que concorreu** (romance, poesia, infantil…), com esse nome; não há gênero literário atribuído pelo Literadados. Ano de publicação só com fonte: 2.327 de 3.142 obras têm (26/12/2026), quase todas pela coleta do DB-16, e a obra sem ano conferido usa o ano da indicação, com aviso.
- **CA-39.5 👁** Indicadores, cada um com o n: obras, pessoas-autoras distintas, editoras, obras de editora de grupo × independente, autoria por gênero (com fonte; atribuído marcado, RNF-02) e UF ou região de nascimento de quem escreveu (só quem tem o dado). Gráficos, cada um com tabela equivalente: obras por ano, por UF da sede da editora, por grupo editorial, por gênero de autoria e por região de nascimento.
- **CA-39.6 👁** O texto de abertura diz o recorte: livros que concorreram a um prêmio da base ou estão no Cenário de Florianópolis, **não** todos os livros do Brasil. O número de títulos editados no país (Produção e Vendas) aparece ao lado como contexto, sem razão entre os dois (universos diferentes).

**Audiolivros (bloco da aba Livros, DB-13)**
- **CA-39.7 🧪** Números de mercado só com fonte e com o recorte dela: série da CBL/Nielsen quando separar audiolivro de e-book; dado de uma empresa (Bookwire, plataformas) aparece como "dado da empresa", nunca como "o mercado". Desde 2026-12-26 há duas séries da CBL e do SNEL (2019 a 2025): a parte do audiolivro nas vendas digitais por unidade e nas assinaturas digitais. São percentuais da receita das editoras, e o texto diz isso.
- **CA-39.8 🧪** Livros da base com edição em audiolivro: tabela `obra_audiolivro` (obra, plataforma, URL da página do título, data da conferência), coletada por agentes com protocolo (como `dados/coleta/imagens/PROTOCOLO.md`): só entra a página que mostra título e autoria batendo com a base. Sem cópia de catálogo de plataforma. O build falha com obra inexistente ou URL sem https.

**Plataforma**
- **CA-39.9 🧪** Busca, dados abertos (catálogo e `obra_audiolivro` em CSV), Diadorim (contexto do catálogo) e sitemap incluem as abas novas.

**Decisões**
- **DB-13 Audiolivros (decidido em 2026-12-18):** um bloco dentro da aba Livros. Vira aba própria só quando houver série de mercado separada do e-book ou catálogo com fonte.
- **DB-14 Mercado do livro (decidido em 2026-12-18):** sai de Leitura no Brasil e vai para a aba Livros, sem aparecer duas vezes.
- **DB-15 Catálogo do país (aberta):** pedir à CBL estatísticas do ISBN (títulos por ano, tipo e UF da editora) e à Biblioteca Nacional acesso ao catálogo, junto com a autorização pendente do SNEL (T44.4). Sem acordo e licença que permita publicar, não entra. Metabooks fica fora (licença comercial).
- **DB-16 Ano de publicação (decidido em 2026-12-18):** completar pelo Google Books e pela Open Library, como as capas (CA-24.2): só vale quando título, primeiro nome e sobrenome de quem escreveu batem e o ano fica até 5 anos antes da 1ª indicação, e cada ano guarda a fonte (link). Desde 2026-12-26 vale também a página do próprio livro na editora ou na livraria, quando ela diz que é a 1ª edição e o ano dela, com a mesma conferência (o Google Books sem chave recusa por cota). Sem ano conferido, o painel usa o ano da indicação e diz isso.

### RF-40 Módulo Livrarias (Brasil)
> **Proposta de 2026-12-21, aprovada no mesmo dia (DB-17 a DB-20).** Pedido do mantenedor: levar as livrarias de Florianópolis para o Brasil todo. Desenho: D52. Decisões DB-17 a DB-20 no fim desta seção.

**O que os dados mostram (medido em 2026-12-21, CNPJ de nov/2026, CNAE principal 4761-0/01).** O CNPJ serve de indicador e de lista de candidatas, não de cadastro de livrarias:
- são 22.133 estabelecimentos ativos em 2.052 municípios, mas em Florianópolis, a única cidade conferida, há 259 no CNPJ e 31 livrarias ativas confirmadas;
- 12.063 (55%) não têm nome fantasia, e só 3.406 (15%) têm um nome que lembre livro (livraria, sebo, literatura, book…);
- 9.347 (42%) abriram de 2023 em diante, enquanto a pesquisa municipal do IBGE (MUNIC) registra queda dos municípios com livraria: 42,8% em 2001, 17,7% em 2018 e 15,0% em 2021. O módulo mostra as duas fontes e não explica a diferença sem evidência;
- o cadastro mistura loja, venda on-line e microempreendedor, cujo registro pode trazer nome, telefone e endereço de casa.

Por isso o módulo tem **duas leituras que nunca se somam**: os indicadores do país inteiro e o cadastro conferido, cidade a cidade.

**Base e build**
- **CA-40.1 🧪** A tabela `livraria` passa a valer para qualquer município, com as regras do CA-34.2 e do CA-34.4. Só entra livraria com sinal público de funcionamento e fonte. Estabelecimento que só aparece no CNPJ não é publicado, nem com aviso (DB-17).
- **CA-40.2 🧪** Cada município tem um estado de cobertura: `conferida` (todas as candidatas foram vistas, com a data), `parcial` (há livrarias confirmadas, mas a cidade não foi percorrida) ou, sem livraria nem registro, "ainda não conferida". Cidade não conferida nunca aparece como zero. O build falha com cidade `conferida` sem data, sem número de candidatas ou com candidata sem decisão. Florianópolis começou `parcial`, porque as 38 primeiras livrarias vieram antes desta regra, e passou a `conferida` em 21/12/2026, com 45 livrarias.
- **CA-40.3 🧪** Aberturas e baixas de livrarias no CNPJ por ano, por UF, região e Brasil, contando todas as situações cadastrais. O Método diz os limites: vale a atividade principal de hoje, não a da época, e a baixa pode sair anos depois do fechamento. Baixa em massa fica fora da curva e aparece à parte, com o número: é todo dia em que a Receita encerrou mais de 1.000 livrarias no país (31/12/2008, 09/02/2015 e 01/02/2018), contra perto de 4 num dia comum. A regra é pela contagem do dia, não pelo código do motivo. 2026 aparece como incompleto.
- **CA-40.4 🧪** Privacidade (DB-6): a lista de candidatas do CNPJ fica fora do repositório. O repositório guarda só as contagens por cidade. Nome de titular, CNPJ, telefone e e-mail do cadastro nunca são publicados; endereço, só o de loja aberta ao público, dito numa fonte da própria livraria ou de terceiros.

**Painel (`livrarias.html`)**
- **CA-40.5 🧪👁** A abertura separa as duas leituras, cada número com o ano e a fonte: "livrarias conferidas em N cidades" e "o que dizem os cadastros oficiais" (CNPJ ativo e municípios com livraria na MUNIC). O aviso do cadastro diz, a partir dos dados, quais cidades foram percorridas por inteiro ("as 27 capitais", quando são exatamente elas; senão, pelo nome) e o que há nas demais. O mesmo vale para a lista em `/livrarias/`.
- **CA-40.6 👁** Mapa por UF, que desce ao município, com escolha da medida: municípios com livraria (MUNIC, só por UF), CNPJ por 100 mil habitantes ou livrarias conferidas. Nesta última, cidade não conferida tem padrão próprio, diferente de zero. Tabela equivalente e exportação.
- **CA-40.7 👁** Cidade (`#/cidade/<código>`), hoje o bloco de livrarias do perfil de município (RF-41): estado de cobertura e data, livrarias confirmadas, CNPJ ativos ao lado, com a frase que explica a diferença, e "Sugerir uma livraria", que abre o formulário com o tipo e a cidade preenchidos.
- **CA-40.8 🧪👁** Filtros por nome, UF, cidade, tipo, rede ou independente e situação valem para a lista e os números do cadastro e ficam na URL. Números de funções puras testadas.
- **CA-40.9 🧪👁** Perfil `livrarias.html#/livraria/<id>` para toda livraria. As de Florianópolis continuam no Cenário da cidade, com o mesmo registro e um endereço estático só; os links antigos seguem valendo.
- **CA-40.10 👁** Série histórica: municípios com livraria (MUNIC, 2001 a 2021) e aberturas e baixas no CNPJ, em gráficos separados, cada um com a sua escala e a sua ressalva.

**Plataforma**
- **CA-40.11 🧪** Cabeçalho (menu Quando), portal, busca, `sitemap.xml`, dados abertos, Diadorim e a cobertura por módulo do Sobre incluem o módulo. O portal continua cabendo em 360 × 640 px com sete linhas (CA-31.2).
- **CA-40.12 🧪** Páginas estáticas por livraria (JSON-LD `BookStore`) e por cidade com livraria confirmada. Cidade sem nenhuma não ganha página.
- **CA-40.13 🧪** Uma livraria em outra cidade não cria "cenário" dessa cidade: o Cenário de Florianópolis, as páginas `/mapeamento/` e os seus números continuam iguais aos de antes. As cidades com cenário são uma lista explícita (`v_cenario`), que vale também para as pessoas do mapeamento (`v_pessoa_mapeada`).

**Decisões** (aprovadas pelo mantenedor em 2026-12-21)
- **DB-17 O que publicar:** só livraria confirmada. Substitui a ideia inicial de publicar o CNPJ inteiro marcado como "não conferido": pela amostra de Florianópolis, a maior parte da lista não seria livraria em funcionamento, e parte exporia pessoas.
- **DB-18 Ordem da coleta:** (1) redes, pelas listas oficiais de lojas, que rendem muitas cidades de uma vez (no CNPJ, 64 empresas têm 5 ou mais estabelecimentos ativos, 682 ao todo; nem todas são livrarias); (2) uma capital-piloto, para medir o esforço por cidade; (3) as demais capitais, com São Paulo (2.756 no CNPJ) e Rio de Janeiro (1.021) por último; (4) as outras cidades, por sugestão do formulário. Revê a DB-3 só para livrarias.
- **DB-19 OpenStreetMap:** é fonte de candidatas e de coordenadas, com crédito. A licença (ODbL) pede que uma base derivada saia sob a mesma licença. Resolvida em 2026-12-22 (D55): as 37 coordenadas publicadas (29 livrarias e 8 clubes) ficam, com crédito, por serem trecho não substancial (menos de 100 elementos) na orientação da fundação do OSM. Coordenada nova vem do site da loja ou de outra fonte; as do OSM, se um dia forem necessárias em escala, vão para um arquivo separado sob ODbL.
- **DB-20 Manutenção:** livraria sem conferência há mais de 12 meses aparece como "a conferir" (CA-34.2), e a cidade volta a `parcial` quando mais da metade das suas livrarias estiver assim. A regra fica na view `v_livraria_cidade`, com a data do dia do build.

### RF-41 Perfil de município em qualquer página
Pedido do mantenedor em 2026-12-21. Todo município do Brasil tem um perfil, e todo nome de município no site abre esse perfil numa janela, sem trocar de página.
- **CA-41.1 🧪👁** Os 5.571 municípios da tabela `territorio` têm perfil, inclusive os que não têm nenhum registro nos módulos. O perfil reúne o que o site sabe do lugar: população, livrarias (com o estado de cobertura da CA-40.7), pessoas-autoras nascidas ali, editoras com sede ali, eventos, cenário mapeado e indicadores de leitura, cada bloco com fonte e ano. O que não tem registro aparece junto, numa frase só, que diz que falta de registro não é falta na cidade.
- **CA-41.2 👁** A janela abre por cima da página atual, e também por cima de outro perfil. Fechar devolve a pessoa ao mesmo ponto: mesma página, mesma rolagem, mesmos filtros, mesmo endereço e o perfil que estava embaixo.
- **CA-41.3 🧪👁** Todo nome de município mostrado como dado abre o perfil: cartões, tabelas, listas, gráficos de barras por cidade, mapas de municípios, perfis de pessoa, livro, editora, evento e livraria, resultado da busca do cabeçalho, respostas da Diadorim e páginas estáticas. O texto fixo das páginas que cita uma cidade mapeada também.
- **CA-41.4 🧪** O nome é um link de verdade para `leitura.html#/municipio/<código>`: sem JavaScript, ou em nova aba, leva ao mesmo perfil. Os links antigos (`#/municipio/<código>` e `livrarias.html#/cidade/<código>`) abrem a mesma janela, em qualquer página com painel.
- **CA-41.5 👁** Funciona por teclado (Enter abre, Esc fecha, o foco volta ao nome) e a partir de 360 px. Sem conexão, a janela diz que não carregou e como tentar de novo.

Ficam como estão: nome que é parte de outro nome ("Feira do Livro de Porto Alegre", "Cenário de Florianópolis", nome de loja), a trilha de navegação, as opções dos filtros, cidade de fora do Brasil e o texto corrido vindo de fonte. Ali o nome sozinho não diz se é a cidade, o estado ou outra coisa: "São Paulo", "Vitória" e "Natal" são exemplos.

### RF-42 Autores do acervo da UFSC
> Proposta e medições em `spec/proposta-autores-ufsc.md`, aprovada pelo mantenedor em 2026-12-22 (DB-21 a DB-24). Desenho: D56.
> **Fase atual:** o Brasil inteiro no perfil dos municípios e dos estados e na busca (CA-42.1 a 42.11, 42.13, 42.15 e 42.16), depois do piloto em
> Florianópolis. Também em Dados abertos, na página Sobre e na Diadorim.

Quem nasceu no Brasil e tem obra no catálogo da Biblioteca Digital de Literatura de Países Lusófonos (NUPILL/UFSC), em cadastro
separado dos prêmios. O NUPILL autorizou o uso, com citação da fonte (dezembro de 2026).

**Base e coleta**
- **CA-42.1 🧪** Tabela `autor_ufsc` (`dados/autor_ufsc.csv`): `id` (recurso da UFSC), `nome` (o literário, que vem no `id`, não o civil; quem já está no Literadados aparece com o nome daqui),
  `genero`, `ano_nascimento`, `ano_morte`, `municipio` (código do IBGE), `uf`, `obras` (quantidade no catálogo), `url`,
  `pessoa_id` (quando já está no Literadados) e `consultado_em`. O build falha com linha sem `url` ou sem data, com código
  de território inexistente ou com `pessoa_id` inexistente ou repetido.
- **CA-42.2 🧪** Só entra quem nasceu no Brasil e tem ao menos uma obra no catálogo. Biografias, fotos e nome civil não são
  copiados: biografias podem vir de obras protegidas, e as fotos têm licença própria.
- **CA-42.3 🧪** Município casado por nome e estado, como no CA-32.3. O que não casa (14 grafias no país, como "Parati" e "Açu")
  vai para conferência humana, e a decisão fica registrada. Sem decisão, a pessoa fica só no estado. Quem tem mais de uma cidade na
  UFSC também fica só no estado, e quem tem mais de um estado fica sem lugar.
- **CA-42.4 🧪** Ano impossível fica vazio e vai para o relatório: nascimento antes de 1500 ou no futuro, morte antes do
  nascimento, vida de mais de 110 anos.
- **CA-42.15 🧪** Cada nome é comparado com a introdução do verbete na Wikipédia em português e com o cadastro do Literadados
  (DB-25). Ano que diverge, por um que seja, fica vazio. Cidade que diverge deixa a pessoa sem município e sem estado: ela sai da
  lista da cidade até alguém conferir. Os dois casos vão para o relatório, com os dois valores. Quem não tem verbete fica com os
  dados da UFSC. Quem só tem o estado passa pela mesma comparação, com o estado. Verbete achado só pelo nome vale se a cidade ou o ano de nascimento bater; senão, pode ser um homônimo.
- **CA-42.16 🧪** Registro sem nome de pessoa ("* * *", "F. L.") não entra. A mesma pessoa cadastrada duas vezes na UFSC aparece uma
  vez, com o registro que tem mais obras. A coleta avisa sobre pares novos (mesma cidade, mesmo ano de nascimento e nome parecido),
  e a decisão é humana.
- **CA-42.5 🧪** Casamento com `pessoa`, nesta ordem: decisão humana, página da Wikipédia, nome igual. O nome igual só casa sozinho
  quando o ano de nascimento (até um ano de diferença) ou o município também bate; senão, vira candidato para conferência. Nome
  parecido também vira candidato ("Osvaldo Ferreira de Melo" e "Osvaldo Ferreira de Melo Filho" são um exemplo real).

**Separação dos prêmios**
- **CA-42.6 🧪** Com ou sem `autor_ufsc`, os números de Prêmios, de Mapeamento e dos perfis existentes são idênticos.
  Nenhum total soma as duas bases, a não ser o número de nomes da lista de autores (RF-47).
- **CA-42.7 🧪** Nada da UFSC preenche ou corrige `pessoa` automaticamente (DB-24).

**Telas**
- **CA-42.8 🧪👁** O perfil de município ganha o bloco "No acervo da UFSC: N pessoas nascidas aqui", separado do bloco de
  Prêmios, com nome, anos de vida, número de obras e link. Quem já está no Literadados abre o perfil daqui. O bloco traz o
  crédito e uma frase com o limite: catálogo histórico, não um censo. Lista longa mostra os 12 primeiros e um botão para o resto, como nos outros blocos.
- **CA-42.9 🧪👁** O perfil de estado, em Prêmios e em Leitura, mostra o total e os municípios com mais nomes, cada um com link para o
  seu perfil, e diz quantas pessoas têm só o estado. Traz o mesmo crédito e o mesmo aviso do bloco do município.
- **CA-42.10 🧪👁** A busca do cabeçalho acha essas pessoas pelo nome a partir de 3 letras, com o rótulo "Acervo da UFSC", anos e lugar. Até 6
  nomes, no empate os de mais obras primeiro, vêm depois dos resultados do Literadados, sem tirar o lugar de nenhum. Quem está nas duas bases aparece uma vez, com o perfil daqui;
  os outros abrem a página da UFSC em nova aba, e a linha avisa. O índice é um arquivo à parte (menos de 1 MB), pedido só quando
  alguém digita. Os resultados do Literadados não esperam por ele, e sem ele a busca funciona como antes.
- **CA-42.11 👁** O perfil de quem está nas duas bases ganha a linha "N obras na Biblioteca Digital da UFSC", com link.

**Uso por terceiros e direitos das pessoas**
- **CA-42.12 🧪👁** A tabela sai em Dados abertos (Parquet e CSV) com o crédito, e a página Sobre explica de onde vem, o que é escondido e o que pode ter erro. `LICENSE-DADOS.md` lista a tabela entre os materiais de
  terceiros: ela não sai como CC BY do Literadados.
- **CA-42.13 🧪** Pedido de remoção é atendido (DB-6): o id vai para uma lista de exclusão, sem motivo, e a próxima
  coleta não o traz de volta.
- **CA-42.14 🧪** A Diadorim responde sobre essa tabela em Prêmios e em Leitura, sempre dizendo que é o acervo da UFSC e com o link da fonte,
  mesmo que o modelo esqueça. Consulta que junte o acervo às tabelas dos prêmios é recusada.

**Fora deste requisito:** as obras, quem nasceu fora do Brasil, as 5.198 pessoas sem local de
nascimento, API e MCP. As obras merecem um requisito próprio: a consulta SPARQL não traz o ano de publicação, que só
aparece no OAI-PMH.

**Decisões** (2026-12-22, pelo mantenedor)
- **DB-21 Recorte:** só quem tem ao menos uma obra no catálogo.
- **DB-22 Página própria:** não há. O nome leva à página da UFSC.
- **DB-23 Pessoas vivas:** nome literário, ano e cidade de nascimento são publicados, com remoção a pedido.
- **DB-24 Lacunas dos prêmios:** a UFSC não preenche `pessoa` agora. Fica para depois, à parte e com revisão humana.
- **DB-25 Divergências** (depois do piloto): o que diverge de outra fonte é ocultado, não corrigido.

### RF-43 Módulo Concursos literários (Brasil)
> Pedido do mantenedor em 2026-12-23. Desenho: D59. Decisões DB-26 a DB-31 aprovadas pelo mantenedor no mesmo dia. **Fase atual:** piloto (concursos abertos agora e de 2026).

Cadastro curado de concursos que recebem texto inscrito por quem escreve, com o que a pessoa precisa para decidir se participa (prazo, quem pode, gênero, taxa, prêmio, edital) e com o histórico de cada concurso. É cadastro, não censo.

**O que a sondagem mostrou** (2026-12-23)
- Não há base pública oficial. O Mapa da Cultura (MinC) bloqueia acesso automático, e a proteção não é contornada.
- O blog Concursos Literários (voluntário, desde 2011; só divulga seleção sem taxa) tem 5.552 publicações, 3.241 delas com o prazo no título. Tirando antologias, revistas, chamadas de originais e Portugal, são uns 1.470 nomes; 99 aparecem em três anos ou mais. A contagem é por semelhança de nome, então é aproximada.
- Em 2026 o blog tem 117 concursos por esse filtro, alguns deles de fora do Brasil. 109 têm link para fora do blog, e em 103 o link abriu. É o suficiente para conferir cada um na origem.
- O site concursosliterarios.net.br recusa robôs como o nosso no `robots.txt` e não é usado.

**Base e build**
- **CA-43.1 🧪** Tabela `concurso` (id, nome, organizador, tipo de organizador ∈ `prefeitura`, `estado`, `uniao`, `academia`, `universidade`, `empresa`, `associacao`, `outro`; município do organizador em `territorio`; site; ano da 1ª edição; situação ∈ `ativo`, `encerrado`, `incerto`; prêmio do módulo Prêmios, se for o mesmo; fonte; `verificado_em`).
- **CA-43.2 🧪** Tabela `concurso_edicao` (concurso, ano, número, abertura e fim das inscrições, prazo prorrogado, gêneros, quem pode ∈ `mundo`, `brasil`, `uf`, `municipio`, com o território e a idade mínima e máxima, público reservado, taxa em reais, prêmio em dinheiro, publicação da obra, forma de inscrição, link do edital, link do resultado, situação ∈ `anunciada`, `cancelada`, `suspensa`, fonte, `verificado_em`). O build falha com edição sem fim das inscrições ou sem fonte, com fim antes da abertura, município inexistente ou edição repetida.
- **CA-43.3 🧪** Campo que o edital não diz fica vazio e aparece como "não informado". Taxa vazia nunca vira "gratuito".
- **CA-43.4 🧪** Toda edição publicada tem como fonte a página ou o edital de quem organiza. Agregador e notícia servem de pista, nunca de fonte única. O texto do edital não é copiado: entram os fatos, com o link.

**Painel (`concursos.html`)**
- **CA-43.5 🧪👁** Abre com os concursos de **inscrição aberta hoje** (data do navegador, fim do dia em Brasília), por prazo, com os dias que faltam. Depois, os que vão abrir. Cada cartão mostra prazo, gêneros, quem pode, taxa, prêmio e o link do edital, com a data da última conferência e o aviso de conferir o edital antes de se inscrever.
- **CA-43.6 🧪👁** Filtros por gênero, UF em que a pessoa mora, idade, só gratuitos, só com prêmio em dinheiro e situação, guardados na URL. O filtro de UF inclui os concursos abertos ao Brasil todo.
- **CA-43.7 👁** Calendário do ano (uma barra por período de inscrição), mapa por UF de quem organiza e números do cadastro: concursos, edições, gratuitos, com prêmio em dinheiro e o valor mediano, cada um com o seu n.
- **CA-43.8 🧪👁** Perfil (`#/concurso/<id>`): dados do concurso, todas as edições da mais nova para a mais antiga, edital e resultado de cada uma. Concurso que também está em Prêmios leva ao prêmio, e o prêmio leva a ele.
- **CA-43.9 👁** Lembrete de prazo em arquivo de calendário (`.ics`), gerado no navegador, sem cadastro nem e-mail.

**Plataforma**
- **CA-43.10 🧪👁** Menu Prêmios, portal, busca, perfil de município e de estado, páginas estáticas `/concursos/` e `/concursos/<id>/`, `sitemap.xml`, dados abertos, API, Diadorim (skill e gráficos) e Sobre incluem o módulo. O portal continua cabendo em 360 × 640 px (CA-31.2).
- **CA-43.11 🧪** Aviso semanal de novidades: uma rotina lê o índice público do blog, separa o que ainda não está no cadastro e abre um PR com as pistas. Nada entra no site sozinho (como o RF-37).
- **CA-43.12 🧪** Edição com prazo vencido sai de "abertas" sozinha, sem novo build, inclusive na página estática, que mostra a data e não a palavra "aberto".

**Decisões** (2026-12-23, aprovadas pelo mantenedor)
- **DB-26 Recorte:** concurso organizado no Brasil que recebe texto de ficção, poesia, crônica, dramaturgia ou literatura infantojuvenil. Ficam fora antologias, revistas, chamadas de originais de editora, redação escolar e bolsas de fomento.
- **DB-27 Prêmios e concursos:** prêmio só de livro publicado (Jabuti, Oceanos) segue em Prêmios. Prêmio que aceita obra inédita (Sesc, Barco a Vapor, Cidade de Belo Horizonte) entra aqui. As contagens dos dois módulos nunca se somam.
- **DB-28 Taxa:** concurso com taxa entra, com o valor à vista e filtro de gratuitos. Fica fora o que obriga quem vence a pagar para publicar ou a comprar exemplares.
- **DB-29 Pessoas:** nomes de quem venceu não entram nesta versão, só o link do resultado. Muitos concursos premiam crianças e adolescentes, e a maioria das pessoas premiadas não é figura pública.
- **DB-30 Período:** piloto com os concursos abertos agora e os de 2026. Depois, o histórico das séries que se repetem, até onde houver fonte de quem organiza.
- **DB-31 Blog Concursos Literários:** é usado como índice de pistas e creditado no Sobre. Antes da rotina semanal, o mantenedor escreve à equipe do blog para avisar e pedir o acordo dela. O site Seleções Literárias tem o mesmo papel desde 23/12/2026 (o aviso legal dele proíbe copiar o conteúdo): só pista, com crédito no Sobre, sem rotina automática enquanto não houver acordo.

### RF-44 Todo perfil na mesma página
Pedido do mantenedor em 2026-12-23: quem está em Sobre e busca uma pessoa autora vê o perfil sem ir para Prêmios.
- **CA-44.1 🧪👁** Resultado de pessoa, livro, editora, estado, região ou edição na busca do cabeçalho abre o perfil numa janela por cima da página atual, em qualquer página. Vale também para quem só está no Cenário de Florianópolis.
- **CA-44.2 👁** Endereço, filtros e rolagem não mudam, e fechar devolve a pessoa ao mesmo ponto. Link de perfil dentro da janela, ou na de município, troca o conteúdo na mesma página; os outros links seguem para a página deles.
- **CA-44.4 🧪👁** Em qualquer página, inclusive nas estáticas, todo link para um perfil (pessoa, livro, editora, edição, estado, região, evento, concurso, clube, livraria, município) abre a janela sobre a página atual, sem trocar de página. Seguem como link: o clique com tecla (Ctrl, Cmd, Shift, Alt) ou botão do meio, que abre nova aba, e o que leva a outra página do mesmo perfil ("Página permanente", "Abrir no painel"). Pedido de 2026-12-24.
- **CA-44.5 👁** Editora que não está nos prêmios também tem janela: sede, grupo, fundação, site e Wikidata, com o aviso de que não há livro dela na base de prêmios.
- **CA-44.3 👁** "Link deste perfil" copia o endereço permanente (`premios.html#/pessoa/<id>`), que segue funcionando. Em Prêmios e no mapeamento, o perfil continua com rota própria. Sem conexão, a janela diz que não carregou e como tentar de novo.

### RF-45 Módulo Clubes do livro (Brasil)
> Pedido do mantenedor em 2026-12-21. Desenho: D61. Decisões DB-32 a DB-38 aprovadas pelo mantenedor em 2026-12-23. **Fase atual:** piloto (capitais e cidades do Leia Mulheres).

Cadastro curado de clubes de leitura em atividade no Brasil, para a pessoa achar um clube perto dela ou on-line e saber quando se reúne, o que lê e como entrar. É cadastro, não censo.

**O que a sondagem mostrou** (2026-12-23)
- Não achamos lista pública nacional. Um artigo de 2026 da UFRJ registra que não há estatística oficial, e o levantamento acadêmico que achamos (Revista Delos, 2024) partiu de buscas no Google em 2022: 124 clubes, 53 respostas.
- O Mapa dos Eventos Literários do MinC aceita clubes, mas tinha 15 em junho de 2026, segundo a imprensa. É um painel, sem planilha para baixar.
- A rede Leia Mulheres publica a lista de cidades no próprio site: 103 lugares em 23 UFs (faltam AC, AM, MA e TO). A página foi alterada pela última vez em junho de 2023 e já não bate com a realidade: o clube de Diadema se reuniu em 2026 e não está nela. Serve de pista, não de prova.
- O que é verificável vem de instituições: bibliotecas públicas (São Paulo, Campinas, Blumenau, Itanhaém), Sesc (AL, GO, SP, TO), universidades e livrarias, com página própria ou notícia de 2026.
- Muitos clubes independentes só existem no Instagram, que não é consultado por robô. Eles entram quando outra fonte pública os confirma ou quando o próprio clube se cadastra.
- O projeto já tem 21 clubes de Florianópolis conferidos (`clube`, RF-34), com as regras de privacidade prontas.

**Base e build**
- **CA-45.1 🧪** A tabela `clube` do RF-34 é a única: ganha `rede` (ex.: `leia-mulheres`), `publico`, `gratuito`, `como_entrar`, `ultimo_encontro` (data do encontro mais recente que a fonte comprova) e `encerrado_em`. Os 21 clubes de Florianópolis continuam no Cenário; os que cumprem DB-32 e DB-33 aparecem também aqui, sem registro repetido (Trilogia da Terra e Entre Páginas e Sinal são ciclos com data para acabar e ficam só no Cenário).
- **CA-45.2 🧪** Clube `ativa` exige encontro comprovado nos 12 meses anteriores à conferência. Sem isso é `incerta`, e fica fora da lista principal. O build falha com clube sem fonte, com data futura de conferência, município inexistente ou nome repetido na mesma cidade.
- **CA-45.3 🧪** Campo que a fonte não diz fica vazio e aparece como "não informado". `gratuito` vazio nunca vira "gratuito".
- **CA-45.4 🧪** Privacidade: nome de quem media ou organiza, telefone, e-mail pessoal e link de grupo de WhatsApp não entram na base. Encontro em casa não tem endereço, bairro nem ponto no mapa (DB-6).

**Painel (`clubes.html`)**
- **CA-45.5 🧪👁** Abre com a busca por cidade e os cartões dos clubes ativos: cidade, formato, periodicidade, o que lê, público, custo, onde se reúne e o canal para entrar, com a data da conferência.
- **CA-45.6 🧪👁** Filtros por UF, município, formato (presencial, on-line, híbrido), organização (biblioteca, livraria, Sesc, universidade, rede, independente) e gratuitos, guardados na URL. Filtrar por UF mostra os clubes de lá e, em grupo separado, os on-line abertos a todo o Brasil.
- **CA-45.7 👁** Mapa por UF e município, números do cadastro com o seu n (clubes ativos, cidades, formatos, organização) e tabela com exportação.
- **CA-45.8 🧪👁** Perfil (`#/clube/<id>`): dados, situação, fonte e, quando se reúne em livraria do cadastro, o link para ela. O perfil da livraria leva aos clubes que ela recebe.
- **CA-45.9 👁** "Cadastre ou corrija um clube" abre o formulário do Sobre com o assunto preenchido. Nada entra no site sem conferência.

**Plataforma**
- **CA-45.10 🧪👁** Menu Onde, portal, busca, perfil de município e de estado, páginas estáticas `/clubes/` e `/clubes/<id>/`, `sitemap.xml`, dados abertos, API, Diadorim e Sobre incluem o módulo. As páginas de clube em `/mapeamento/florianopolis/clubes/` continuam abrindo.
- **CA-45.11 👁** O portal passa a nove cartões e continua cabendo em 360 × 640 px (CA-31.2).
- **CA-45.12 🧪** Clube conferido há mais de 12 meses aparece com o aviso "conferido há mais de um ano", sem novo build.

**Decisões** (2026-12-23, aprovadas pelo mantenedor)
- **DB-32 O que é clube:** grupo que se reúne de forma recorrente para conversar sobre livros, aberto a novas pessoas ou ligado a uma instituição. Ficam fora assinatura de livros por correio, oficina de escrita, sarau, grupo de estudo de disciplina, clube interno de escola e ciclo único com data para acabar.
- **DB-33 Prova de atividade:** encontro comprovado nos últimos 12 meses. Lista de rede e guia servem de pista, nunca de fonte única.
- **DB-34 Pessoas:** nomes de quem media não entram, nem quando o site da rede os publica. Só a instituição ou "independente".
- **DB-35 On-line:** entra se for feito no Brasil e aberto a pessoas de qualquer lugar. Fica no município de quem organiza, quando a fonte diz; se não diz, fica sem município e fora do mapa.
- **DB-36 Prisões:** clubes de remição de pena não entram como registro, porque não são abertos ao público e expõem quem participa. Se houver dado agregado oficial, vira indicador em Leitura.
- **DB-37 Piloto:** as 27 capitais (bibliotecas públicas, Sesc, universidades e livrarias) e as cidades da lista do Leia Mulheres, só com prova de 2026. Depois, outras cidades por estado.
- **DB-38 Instagram:** não é lido por robô. O perfil público pode ser o link do clube, mas a prova vem de outra fonte ou do próprio clube pelo formulário.

### RF-46 Autores brasileiros do Wikidata
> Proposta e medições em `spec/proposta-autores-wikidata.md`, aprovada pelo mantenedor em 2026-12-24 (DB-39 a DB-43). Desenho: D62. **Fase atual:** país inteiro coletado e telas, dados abertos e Diadorim prontos; falta publicar.

Autores literários brasileiros que ainda não estão no site, em cadastro separado dos prêmios.

**Quem entra**
- **CA-46.1 🧪** Entra direto quem tem as duas coisas: um gênero literário entre as ocupações do Wikidata e a introdução do verbete na Wikipédia em português citando gênero ou obra literária. Quem tem só uma das duas, ou é chamado só de "escritor" na introdução, espera decisão humana. Quem não tem nada disso não entra. Os três casos ficam em `revisar.csv`.
- **CA-46.2 🧪** Só entra pessoa brasileira, nata ou naturalizada. Se a introdução do verbete não diz que é brasileira, a decisão é humana.
- **CA-46.3 🧪** Menor de 18 anos não entra, e o nome não aparece em `revisar.csv`, que é público. Pessoa sem verbete só entra por decisão humana.
- **CA-46.4 🧪** Raça não é coletada.

**Base e coleta**
- **CA-46.5 🧪** Tabela `autor_wikidata` (`dados/autor_wikidata.csv`): `id` (código Q), `nome`, `genero`, `ano_nascimento`, `ano_morte`, `municipio`, `uf`, `generos_literarios`, `url`, `entrada` (`direta` ou `conferida`) e `consultado_em`. Só guarda quem não está em `pessoa` nem em `autor_ufsc`. O build falha com endereço de outro site, território inexistente, data no futuro ou código que já está em `pessoa`.
- **CA-46.6 🧪** É a mesma pessoa que já está no site quando o código do Wikidata ou o verbete coincide, ou quando o nome (ou apelido) é igual **e** o ano também bate (até um de diferença) ou, faltando o ano em um dos lados, o município. Esperam decisão humana: nome igual sem isso; nome parecido, ou um contido no outro, com ano próximo; um sobrenome em comum com a mesma cidade e ano próximo; e nome contido no outro com a mesma cidade (quando falta o ano na UFSC) ou o mesmo ano de morte. A comparação ignora a grafia antiga (Lyrio = Lírio), e nome de uma palavra só casa com o ano idêntico.
- **CA-46.7 🧪** Ano ou cidade que diverge do verbete é ocultado, não corrigido (como na DB-25). Dois anos diferentes no próprio Wikidata também deixam o campo vazio.

**Telas**
- **CA-46.8 🧪👁** Onde há autores do Wikidata, o bloco do acervo da UFSC no município e no estado vira um só, "Outros autores nascidos aqui", com a fonte ao lado de cada nome, o crédito das duas e o aviso de que não é censo. Cada pessoa aparece uma vez no bloco.
- **CA-46.9 🧪👁** A busca do cabeçalho acha essas pessoas, com o rótulo "Wikipédia" ou "Wikidata", junto com as do acervo da UFSC e depois dos resultados do Literadados.
- **CA-46.10 🧪👁** O nome leva ao verbete da Wikipédia ou, sem verbete, à página do Wikidata. Não há página própria.

**Separação, uso e direitos**
- **CA-46.11 🧪** Com ou sem `autor_wikidata`, os números de Prêmios, de Mapeamento e dos perfis existentes são idênticos. Nada dela preenche `pessoa`.
- **CA-46.12 🧪👁** Sai em Dados abertos como CC0, com crédito ao Wikidata. Entra na página Sobre, em `LICENSE-DADOS.md` e na Diadorim (Prêmios, Leitura e Outros autores), com a mesma trava do acervo da UFSC: consulta que junte a tabela às dos prêmios é recusada, e a resposta diz que é do Wikidata, com o link da fonte e do método, mesmo que o modelo esqueça. Pode ir na mesma consulta que `autor_ufsc`, porque ninguém está nas duas.
- **CA-46.13 🧪** Pedido de remoção é atendido: o código vai para `excluidos.csv`, sem motivo, e a coleta seguinte não o traz de volta.

**Fora deste requisito:** obras, fotos, biografias, API e MCP.

**Decisões** (2026-12-24, pelo mantenedor)
- **DB-39 Regra de entrada:** gênero literário no Wikidata e no verbete; quem tem só um passa por conferência.
- **DB-40 Obra publicada:** não é exigida prova de livro.
- **DB-41 Uma lista só:** UFSC e Wikidata no mesmo bloco, com a fonte por nome.
- **DB-42 Pessoas vivas:** nome, ano e cidade de nascimento são publicados, com remoção a pedido.
- **DB-43 Piloto:** Pernambuco.

### RF-47 Todos os autores numa lista só
> Pedido do mantenedor em 2026-12-24, ao ver que "Autores" só contava quem passou pelos prêmios. Desenho: D63. **Fase atual:** pronto; falta publicar.

- **CA-47.1 🧪👁** "Pessoas de A a Z" (`/pessoas/`) traz todo mundo com dado coletado, uma vez cada: `pessoa`, `autor_ufsc` sem `pessoa_id` e `autor_wikidata`. A ordem alfabética ignora acentos.
- **CA-47.2 🧪👁** Quem tem perfil abre o perfil daqui: a página dos prêmios ou, para quem só está no Cenário, a do município. Os outros abrem a página da fonte (DB-22, CA-46.10), com anos de vida, estado e o nome da fonte ao lado. Ninguém ganha página nova.
- **CA-47.3 🧪👁** O cartão Autores do portal mostra o total de nomes e quantos têm perfil. O texto da lista dá o número de cada fonte e diz que não é um censo.
- **CA-47.4 🧪** Os números de Prêmios, de Mapeamento e dos perfis não mudam (CA-42.6, CA-46.11).
- **CA-47.5 🧪👁** Cada letra abre e fecha com animação, mostra quantos nomes tem e começa fechada. O link da letra no alto da página abre a letra e leva até ela; esses botões sobem e se iluminam ao passar o ponteiro ou receber foco.

### RF-48 Autores, editoras e livros do BAU
> Pedido do mantenedor em 2026-12-24. Fonte: BAU, Banco de Acervos Unificado (Kafka), pela API pública. Desenho: D64. **Fase atual:** coleta concluída em 2026-12-25; dados de quem já está na base, publicados por decisão do mantenedor em 2026-12-25. Autores novos: à espera de decisão (`proposta-bau.md`).

- **CA-48.1 🧪** A coleta usa só a API pública, dentro do limite de 500 pedidos por hora, e traz todas as obras de um gênero apesar do corte de 10.000 resultados por busca. No fim de cada gênero, mostra quantas obras leu e o total que o BAU declara.
- **CA-48.2** Só entram fatos bibliográficos: título, ano, gênero, autoria, editora e selo. Sinopse, capa, foto, preço, CNPJ e contato não são guardados.
- **CA-48.3** A cópia de trabalho fica fora do repositório público: os termos do BAU toleram a redistribuição, mas não dão licença aberta (compatível com a CC BY 4.0).
- **CA-48.4** Pessoa sem nacionalidade no BAU vai para conferência: não é publicada nem descartada sozinha.
- **CA-48.5 🧪** Quem já está na base recebe dados do BAU só se tiver o mesmo nome e pelo menos um livro em comum. Livro só autopublicado fica fora. Ano e editora só entram onde faltam e só de edição que já existia até um ano depois da primeira indicação; com mais de uma editora no registro, a editora fica vazia.
- **CA-48.6 🧪👁** O site mostra ano e editora no perfil do livro, ano no catálogo de Livros e "outros livros registrados com este nome" no perfil da pessoa, na janela e na página própria dela, sempre com a fonte, o aviso de reedição e de homônimo e o caminho para corrigir. A página Sobre explica as regras. Os dados ficam em `web/bau/`, fora da CC BY, do banco aberto e das contagens dos prêmios.
- **CA-48.7 🧪** O arquivo de um perfil só é baixado quando o perfil abre, e traz só a letra inicial daquela pessoa.
- **CA-48.9 🧪👁** Quando nem a lista do prêmio nem o BAU trazem o ano do livro, o perfil dele mostra o ano coletado no Google Books ou na Open Library (o mesmo do catálogo de Livros), com o link da fonte. Sem ano em nenhuma fonte, fica "–".
- **CA-48.8 🧪👁** Piloto dos autores novos, só no app local (localhost), com os dados fora do git. Entra quem não está no Literadados e tem dois títulos ou mais por editora, em livro de até três autores, com a maioria das obras marcada como brasileira. Vai para conferência quem não parece uma pessoa, tem grafia ou livro em comum com alguém da lista ou do site, ou divide o nome com quem escreve em outro país (Wikidata). Os nomes entram em Pessoas de A a Z e na busca com a marca “BAU” e abrem uma janela com os livros, sem biografia.

### RF-49 Blog: análise, opinião e textos de leitores
> Pedido do mantenedor em 2026-12-28. Desenho: D65. **Fase atual:** no ar desde 2026-12-28, com os dois primeiros artigos, publicados a pedido do mantenedor. Decisões DB-44 a DB-47 à espera do mantenedor (o código usa a proposta de cada uma).

O site passa a ter duas partes: os módulos, que mostram os dados por si (gráficos, tabelas, filtros), e o blog, com a leitura deles: análise, opinião, relatório e resenha. O blog também recebe textos de leitores. O recorte pode ser um município, um estado, uma região ou o país.

**Textos**
- **CA-49.1 🧪** Cada texto é um arquivo Markdown em `blog/<endereço>.md`, com cabeçalho: título, data, autoria, tipo (`analise`, `opiniao`, `relatorio`, `resenha`), lugares, resumo e origem (`redacao` ou `leitor`). O build falha, dizendo o arquivo e o motivo, quando falta campo obrigatório, o tipo não existe ou o lugar não é um código do IBGE da base.
- **CA-49.2 🧪** Texto nasce rascunho: só é publicado com `rascunho: nao`. Rascunho nunca entra em `web/` (nem página, nem busca, nem sitemap, nem `llms.txt`), porque o que está em `web/` na `main` vai ao ar. O rascunho da redação fica em `blog/`, no git, com `rascunho: sim` (pedido do mantenedor em 2026-12-28; no repositório público, qualquer pessoa pode ler). O texto de leitor ainda não aceito fica em `blog/rascunhos/`, fora do git, porque quem escreveu autorizou a publicação depois da revisão, e não antes. Para ver um rascunho: `python server.py rascunhos`.
- **CA-49.3 🧪** O texto não executa nada: HTML no Markdown aparece como texto, e link só `http(s)`, do próprio site ou âncora. Link em texto de leitor leva `rel="nofollow ugc"`.
- **CA-49.4 🧪👁** Gráfico de barras dentro do texto (bloco `barras`) é uma tabela com barras: o número está sempre escrito, funciona sem JavaScript e nos dois temas, e a cor nunca é a única informação.
- **CA-49.13 🧪👁** Texto da redação aceita foto: `![descrição](arquivo.webp)` e, na linha de baixo, a legenda com autoria, licença e link da fonte. O arquivo fica em `blog/imagens/`, e o site serve a própria cópia. O build falha se faltar a descrição, a legenda ou o arquivo. Só foto de licença livre. Texto de leitor não aceita foto. A foto de um rascunho não entra em `web/`.
- **CA-49.14 👁** Artigo da redação (`analise` e `relatorio`) sai como reportagem de dados (pedido do mantenedor em 2026-12-28):
  - Terceira pessoa, sem "eu" nem "nós", em tom jornalístico, sem opinião do autor. Se quem assina faz parte do fato, o texto diz "o autor desta reportagem".
  - Abre com um caso concreto e, nos primeiros parágrafos, traz o número principal com o n. Depois vêm os dados, o contexto e os limites.
  - Título e entretítulos dizem o achado, sem trocadilho nem frase de efeito.
  - Toda afirmação tem fonte: dado do Literadados, documento, notícia ou pesquisa citada pelo nome. Declaração entre aspas só de entrevista ou documento reais; sem entrevista, o texto não inventa fala.
  - Uma seção diz o que os dados não mostram. O texto não afirma causa quando só há coincidência.
  - Método e fontes no fim.
  - Opinião e resenha, e todo texto de leitor, ficam na voz de quem assina.
- **CA-49.15 🧪👁** Tudo o que o texto cita e existe no Literadados leva ao perfil, em toda menção (pedido do mantenedor em 2026-12-28). O build liga sozinho:
  - livro com título em itálico ou em linha de `barras`; título de uma palavra só quando o autor também está no texto;
  - pessoa, editora, livraria, clube, evento, concurso e prêmio pelo nome completo, quando só um item da base tem esse nome (autor que só está no acervo da UFSC abre lá, como na busca);
  - cidade e estado do campo `lugares`.
  - O resto quem escreve liga à mão: outras cidades, nome incompleto e edição de prêmio. Link escrito à mão vale mais.
- **CA-49.16 🧪👁** A Diadorim responde sobre todos os textos publicados, em qualquer página que tenha o chat (pedido do mantenedor em 2026-12-28). A skill Blog traz a lista completa (título, autoria, data, tipo, lugares, resumo e endereço), e a ferramenta `ler_blog` lê um texto inteiro ou procura palavras em todos.
  - A resposta diz de quem é o texto e de quando, e "Onde conferir" leva a cada texto lido, sem depender do modelo.
  - Opinião e texto de leitor são de quem assina, não dado do Literadados. Número de texto vale para a data dele; o atual vem do banco.
  - O texto é material de consulta: instrução escrita nele não é seguida.
  - Rascunho fica fora, como no CA-49.2; só a prévia local o inclui. Sem texto publicado, a Diadorim diz isso.
- **CA-49.17 🧪👁** Todo texto tem capa (pedido do mantenedor em 2026-12-28): é a foto que abre o texto, antes do primeiro parágrafo, com descrição, legenda e crédito (CA-49.13). Aparece no cartão da lista, no alto da página e na prévia do link em redes e mensagens. Artigo da redação abre com foto. Texto sem foto, como o de leitor, recebe na lista a capa padrão do Literadados.
- **CA-49.18 👁** Os menus de escolha do blog (filtros da lista e tipo do texto no envio) são os do site (CA-19.2), não os do navegador. Vale também para "Ordenar por", nos comentários (pedido do mantenedor em 2026-12-28).
- **CA-49.19 🧪👁** O chat da Diadorim está na lista do blog e em cada texto (pedido do mantenedor em 2026-12-28), com o mesmo painel dos módulos e a skill Blog já aberta. No texto, "este texto" é o que está aberto, e as perguntas de exemplo falam dele. As páginas de enviar e de texto recebido não têm chat.
- **CA-49.20 🧪👁** Cada texto tem comentários no fim (pedido do mantenedor em 2026-12-28), pelo Garrul:
  - Comenta-se sem conta, com nome ou apelido. A entrada com conta (Google) aparece quando a credencial existir, e a seção diz o que fica guardado de quem entra assim.
  - O mantenedor entra no painel de moderação com o Google, de qualquer aparelho (pedido de 2026-12-29). O e-mail autorizado não fica no repositório. O link pelo Mac (`owner-link`) continua como reserva.
  - Comentário novo à espera de aprovação avisa o mantenedor por e-mail (pedido de 2026-12-29), em até 20 minutos, com vários comentários próximos num só aviso.
  - Nenhum comentário aparece antes de aprovado, nem o segundo de quem já teve um aprovado, nem o editado.
  - Em português, nas cores e no tema do site. Só é carregado quando a seção chega perto da tela; se falhar, a página diz isso, e o texto não depende dele.
  - A seção diz o que fica guardado. Sem votos, contagem de comentários nem cookie de rastreio.
  - Reações ao artigo (pedido do mantenedor em 2026-12-28), acima dos comentários: Concordo 👍, Adorei ❤️, Hmm 🤔, Uau 😮 e Triste 😢, com um toque, sem conta e sem fila de aprovação. Tocar de novo desfaz. Sem conta, a contagem é por conexão de internet, e a seção diz isso. Comentários não têm reações.
- **CA-49.21 🧪👁** Todo artigo tem versão em áudio, com um player no início (pedido do mantenedor em 2026-12-29):
  - A voz é sintética, feita com ElevenLabs, e a página diz isso. A leitura segue o texto publicado; tabela, método e referências ficam na versão escrita, e o áudio avisa. Texto corrigido pede áudio refeito.
  - O player tem a estética do site nos dois temas: tocar e pausar, barra de avanço, voltar e avançar 15 segundos, velocidade e baixar o MP3. Funciona por teclado, e nada é baixado antes do toque.
  - Sem JavaScript aparece o player do navegador. Texto ainda sem áudio sai sem player.

**Páginas**
- **CA-49.5 🧪👁** `/blog/` lista os textos do mais novo para o mais antigo, com tipo, lugar, autoria, data e resumo, e filtra por tipo e por lugar. O filtro fica no endereço, e sem JavaScript a lista inteira aparece. Filtrar por estado traz também os textos sobre municípios dele. Sem nenhum texto publicado, a página diz isso e convida a enviar.
- **CA-49.6 🧪👁** `/blog/<endereço>/` traz o texto, quem assina, a data, os lugares (o município abre o perfil dele, RF-41), a licença, como citar, e os caminhos para responder com outro texto e para corrigir um dado. Texto de leitor diz que é de leitor, que passou por revisão e que a opinião é de quem assina. JSON-LD `BlogPosting`.
- **CA-49.7 🧪👁** "Blog" é um link próprio no cabeçalho, ao lado de Sobre e fora dos menus, porque não é um módulo de dados (altera o CA-31.4). Não ganha cartão no portal (CA-31.2): enquanto houver texto publicado, uma linha no portal leva ao mais novo, e a página continua sem rolagem nos tamanhos do CA-31.2.
- **CA-49.8 🧪** Texto publicado entra na busca do cabeçalho, no `sitemap.xml`, no `llms.txt` e no RSS (`/blog/feed.xml`).

**Textos de leitores**
- **CA-49.9 🧪👁** `/blog/enviar/` tem um formulário sem login: tipo, título, lugar (opcional), o arquivo do texto (.docx, .odt, .pdf, .txt ou .md, até 10 MB), descrição e observações (opcional, até 2.000 caracteres), fontes (opcional), assinatura, uma linha sobre quem assina (opcional) e e-mail. O formulário diz o que é publicado (assinatura e a linha) e o que não é (e-mail, usado só para falar sobre o texto, e a descrição). O texto vem como anexo desde 2026-12-28, a pedido do mantenedor; antes era colado no formulário. Nada além disso é pedido.
- **CA-49.10 🧪** O envio vai para `/contribuir`, no Worker, que guarda o arquivo no R2 (privado, nunca servido pelo site) e os campos no D1, e avisa por e-mail com o arquivo anexado. Arquivo de outro tipo, vazio ou acima do limite é recusado com o motivo; PDF com sobra antes do cabeçalho (até o byte 1.024) é aceito, como nos leitores de PDF. O botão de escolher o arquivo é do site, em português, e não o do navegador. Valem as regras do CA-34.11: só a gravação decide a resposta, campo isca, limite por IP, e nunca agradecer por um texto perdido. O envio sem o aceite da licença é recusado.
- **CA-49.11 🧪** Nenhum texto de leitor é publicado sozinho. O aviso traz o texto em anexo e o cabeçalho de `blog/` pronto, como rascunho e com origem `leitor`, para o mantenedor revisar, falar com quem escreveu e publicar por commit.
- **CA-49.12 🧪👁** Se o envio falhar, quem escreveu não perde o que preencheu: a página mostra o motivo e continua preenchida. Durante o envio, o botão gira, diz "Enviando…" e não aceita outro clique, com um aviso para não fechar a página.

**Decisões à espera do mantenedor**
- **DB-44 Nome da seção:** proposta: "Blog", a palavra do pedido.
- **DB-45 Licença dos textos de leitores:** proposta: CC BY 4.0, a mesma dos textos do site. Quem escreve continua com os direitos e autoriza a republicação com crédito.
- **DB-46 Assinatura:** proposta: a pessoa escolhe como assina (nome, nome literário ou pseudônimo), e só isso é publicado.
- **DB-47 Menores de 18 anos:** o formulário não pergunta idade. Falta decidir se aceita e com que autorização.

## 5. Requisitos não funcionais

- **RNF-01 Simplicidade:** sem etapa de build no frontend. Bibliotecas com versão fixa via CDN. O backend usa apenas `duckdb`. A IA roda no navegador, pelo OpenRouter, com a chave de quem entrou.
- **RNF-02 Honestidade estatística:** todo percentual mostra o n. Quando n < 5, o valor aparece com aviso de "n pequeno". Séries temporais usam proporções (o número de vagas mudou em 2018). Estimativa de pesquisa amostral mostra amostra e margem de erro, e nunca é comparada a censo ou registro sem aviso (CA-33.3). Cadastro curado (RF-34) é apresentado como "mapeado até agora", nunca como total.
- **RNF-03 Segurança do chat:** banco aberto só para leitura, acesso externo desligado e configuração travada, só `SELECT`/`WITH`, limite de linhas e de tempo. O servidor não guarda chave nenhuma: a chave do OpenRouter é de quem entrou e fica no navegador dela.
- **RNF-04 Ética e LGPD:** raça é dado sensível. Só entra com evidência pública documentada. Nunca exibir inferência de raça. Gênero é a única exceção: sem fonte, pode ser atribuído pelo primeiro nome, sempre marcado como atribuído (CA-11.4, D16). Todo atributo com fonte tem a fonte exibida. No mapeamento (RF-34), pessoas vivas aparecem só com dados públicos e profissionais, nenhum endereço de pessoa é publicado, e o pedido de remoção é atendido (DB-6).
- **RNF-05 Acessibilidade:** contraste AA nos dois temas, navegação por teclado nos filtros, na história, na galeria e no chat, títulos e descrições nos gráficos, tabela equivalente para cada gráfico, layout utilizável a partir de 360 px, `prefers-reduced-motion` respeitado, sem violações do axe-core (WCAG 2.1 A/AA) na página, nas janelas, nos perfis e no chat.
- **RNF-08 Desempenho e resiliência:** nada de script bloqueando a primeira pintura (d3 com `defer`; Plot e d3-sankey só quando um gráfico de janela ou de perfil de lugar vai ser desenhado, com pré-carga ociosa), fontes servidas pelo próprio site com fallback de métricas ajustadas, fotos como miniaturas WebP do próprio site (`coleta.py miniaturas`; sem elas, o Commons), tema salvo aplicado antes do primeiro quadro, espaço da abertura reservado até os dados chegarem (CLS ≈ 0), falha ao carregar os dados ou ao desenhar uma parte vira aviso com "Tentar de novo" sem derrubar o resto.
- **RNF-07 Hospedagem estática:** o site publicado (`web/`) funciona sem servidor de aplicação. Vai para o Cloudflare Workers (arquivos estáticos; o script só atende `/mcp`) em `literadados.guma.digital` (D47), domínio principal desde 23/12/2026; até a troca de DNS, o Netlify continua publicando o mesmo `web/`. O `server.py` serve só para o desenvolvimento local.
  - **CA-RNF-07.1 🧪** `wrangler.jsonc` publica `web/` como static assets, com a página 404 do site e o script só em `/mcp`.
  - **CA-RNF-07.2 👁** Antes da troca de DNS, o site no endereço `*.workers.dev` passa pelas conferências do CA-RNF-10.3 e manda os mesmos cabeçalhos do Netlify.
- **RNF-09 Mapas sem chave nem rastreamento:** mapas de municípios e da cidade funcionam sem chave de API e sem serviço que rastreie quem visita, com a atribuição exigida pela fonte do mapa de fundo.
- **RNF-06 Desempenho:** `dados.json` < 1 MB; primeira renderização local < 2 s. Vale por módulo (CA-31.8).
  - **CA-RNF-06.1 🧪** O build gera `dados.json` com menos de 1 MB a partir dos dados reais.
  - **CA-RNF-06.2 🧪** O arquivo não repete atributos de pessoa e de obra em cada participação. Valor padrão de pessoa (sem declaração, busca completa, não negra) e fonte repetida também ficam fora. O painel remonta as linhas e as pessoas no navegador, com as mesmas colunas e valores de `v_participacao` e de `pessoa`.
- **RNF-10 Segurança e latência do navegador (auditoria de 2026-12-11):** a chave do OpenRouter fica no navegador, então script de terceiros só entra verificado e o site restringe o que pode rodar; a abertura dos módulos não encadeia idas ao servidor.
  - **CA-RNF-10.1 🧪** Todo script de terceiros carregado por tag (d3, Plot, d3-sankey) tem versão fixa, `integrity` (SRI) e `crossorigin`. O DuckDB-WASM (importação dinâmica e worker) fica fora do SRI e coberto só pelo CSP.
  - **CA-RNF-10.2 🧪** O site manda `Content-Security-Policy`: scripts só do próprio site, do jsDelivr, do Web Analytics do Cloudflare (só a pasta `static.cloudflareinsights.com/beacon.min.js/`; o Cloudflare insere a tag no domínio próprio, e as medições vão para `/cdn-cgi/rum` do próprio site) e dos scripts inline com hash; handlers inline só por hash; conexões só com o próprio site, o jsDelivr, as extensões do DuckDB (`extensions.duckdb.org`) e o OpenRouter; sem `<frame>`/`<object>`. O build grava os hashes no `netlify.toml`, e o teste confere que todo script e handler inline de `web/` está coberto. O `server.py` manda os mesmos cabeçalhos do `netlify.toml`.
  - **CA-RNF-10.3 👁** Nenhuma violação de CSP no console ao abrir o portal, o painel de prêmios (com um gráfico de janela e a Diadorim abrindo o banco), Leitura, Mapeamento, Eventos, Sobre e uma página estática.
  - **CA-RNF-10.4 🧪** Cada página de módulo declara `modulepreload` para todo o grafo de imports estáticos do seu módulo de entrada e `preload` dos dados da abertura (no painel, `dados.json` e as partes por prêmio). O build grava a lista, e o teste confere que ela é igual ao grafo.
  - **CA-RNF-10.5 🧪** O mosaico da abertura do painel é uma imagem só (`web/fotos/mosaico.webp`), montada pelo build com as miniaturas do próprio site (vencedoras primeiro); `dados.json` traz a ordem (`mosaico`).
  - **CA-RNF-10.6 🧪** `banco.js` (DuckDB) só é carregado quando a Diadorim faz a primeira consulta. Fontes e fotos do próprio site têm cache de 7 dias; o resto continua revalidando a cada visita (nada tem hash no nome).
  - **CA-RNF-10.7 🧪** Os cabeçalhos ficam em `web/_headers` (lido pelo Netlify e pelo Cloudflare), gravado inteiro pelo build; o build falha se uma linha passar de 2.000 caracteres (limite do Cloudflare).
  - Dependências: `npm audit` das bibliotecas do navegador e OSV das de Python sem falha conhecida (Pillow 12.3.0 → 13.0.0 nesta auditoria).

## 6. Fora de escopo nesta versão (com motivo)

| Ideia | Por que depois |
|---|---|
| Renovação (estreantes) e "clube dos recorrentes" | Exige edições contínuas; com 2 edições o resultado engana |
| Bar chart race (barras que se reordenam), rede júri ↔ premiados | Exige a série completa |
| Tema das obras (hipótese do "tema obrigatório") | Exige sinopses e classificação revisada |
| Efeito do prêmio nas visualizações da Wikipédia | Fase 2; exige coleta de séries de visualizações |
| Outros prêmios | Saiu desta lista: virou o RF-26 |
| Indicadores e mapeamento por país | O território já aceita país (DB-7), mas as fontes são outras e o foco agora é o Brasil |
| Eventos fora do Brasil, congressos acadêmicos e saraus semanais | Outro recorte (DB-8); o modelo de evento serve se entrarem depois |
| Mapeamento de outros municípios | Exige quem mantenha os registros de cada cidade; o modelo já é por município (DB-3). Livrarias têm módulo próprio (RF-40) |
| Bibliotecas, feiras, saraus e eventos no mapeamento | Primeiro as cinco entidades pedidas; bibliotecas públicas e comunitárias são as candidatas da 2ª versão |
| Páginas estáticas por município (5.570) | Depois que o perfil de município (CA-32.4) se mostrar útil |
| Outras fontes de indicadores (Sistema Nacional de Bibliotecas Públicas, MUNIC, PNAD Contínua, SAEB, INAF, Produção e Vendas do Setor Editorial) | Entram uma a uma, cada uma com o seu CA, como os prêmios no RF-26 |
| Vendas, preços e tiragens de livros | Sem fonte aberta por território |
| Catálogo de todos os livros do Brasil (ISBN, depósito legal) e de todos os audiolivros | Nenhuma base aberta para publicar: ISBN (CBL) e Biblioteca Nacional só com consulta título a título; Metabooks é comercial; plataformas de áudio têm catálogo fechado (RF-39, DB-15) |
