# Comentários do blog (CA-49.20)

Os comentários rodam no [Garrul](https://github.com/KingPin/Garrul) (Apache 2.0), versão **v2.55.0**, num Worker separado do Literadados, em `comentarios.guma.digital`. O código dele não fica neste repositório: aqui estão só a configuração (`wrangler.toml`) e o passo a passo.

## Instalar (uma vez)

Feito em 2026-12-28, em `Downloads/Garrul`, ao lado deste repositório. Para refazer do zero em outra conta:

1. No painel do Cloudflare, em Turnstile, crie um widget (modo Managed) para o domínio `comentarios.guma.digital`, não o do site: a verificação roda num quadro servido de lá.
2. Numa pasta fora deste repositório:

```bash
git clone --branch v2.55.0 https://github.com/KingPin/Garrul.git && cd Garrul
npm ci
cp ../Literadados/comentarios/wrangler.toml .
git apply ../Literadados/comentarios/*.patch
npx wrangler login
npm run setup
```

O `setup` cria o banco (`garrul-db`) e três KV, gera os segredos, pede as chaves do Turnstile, publica o Worker e imprime um link de entrada no painel. Copie o `wrangler.toml` com os ids de volta para cá, sem a linha `account_id`: os ids dos recursos não são segredo, e segredos não ficam nesse arquivo.

## Moderar

Abra `https://comentarios.guma.digital/admin` em qualquer aparelho e toque em **Sign in with Google**. A entrada vale 30 dias e se renova com o uso. Reserva, só no Mac: `npm run owner-link`, na pasta do Garrul, imprime um link de uso único. A fila é **Queue → Pending**: nada aparece no site sem **Approve**. O painel é só em inglês.

Comentário que entra na fila gera um e-mail para quem está em `ADMIN_EMAILS`, em 5 a 20 minutos: o Garrul espera 5 minutos, para juntar os próximos num e-mail só, e a tarefa dele roda a cada 15. O que já foi aprovado ou apagado nesse intervalo não é avisado, nem os comentários de quem modera. O texto do e-mail é em inglês.

- `aviso.patch` faz o envio sair pelo Email Service do Cloudflare (binding `AVISO`, remetente `comentarios@aviso.guma.digital`), sem conta no Resend nem no Brevo.
- O destino precisa ser um endereço verificado na conta (painel, Email Service, Destination addresses).
- `EMAIL_FROM` fica vazio de propósito: com valor, o Garrul oferece aos leitores receber respostas por e-mail, que o plano grátis não entrega a endereço de fora.
- Para desligar: **Settings → Moderation**, no painel.

## Reações

`PAGE_REACTIONS_ENABLED` liga as reações ao artigo. Quais aparecem, e em que ordem, só se escolhe no painel (**Settings → Features**) ou no banco, na linha `page_reaction_kinds`; o texto e o emoji de cada uma são do Garrul. Hoje: `thumbsup,love,hmm,wow,cry`. Reação sem conta vale uma por conexão de internet, não por pessoa. O limite é fixo no código dele (1 a cada 10 segundos e 5 a cada 10 minutos por conexão), apertado demais para quem toca em dois emojis: `reacoes.patch` muda para 5 a cada 10 segundos e 30 a cada 10 minutos. Votos e comentários seguem com o limite original.

## Entrar com conta

Sem configuração, só há comentário sem conta. Para o Google, crie um cliente OAuth do tipo "Web application" em <https://console.cloud.google.com/auth/clients>, com o retorno `https://comentarios.guma.digital/api/v1/auth/google/callback`, e grave três segredos na pasta do Garrul, **nesta ordem**:

```bash
npx wrangler secret put ADMIN_EMAILS
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
```

- `ADMIN_EMAILS` é o e-mail da conta Google que modera. Só vale na **primeira** entrada dessa conta: se ela entrou antes, promova-a em **Users**, no painel, pelo `owner-link`. É segredo, e não variável do `wrangler.toml`, porque este repositório é público; o Cloudflare não aceita os dois com o mesmo nome.
- O botão do Google aparece sozinho, no painel e para os leitores nos artigos. Comentário de leitor com conta também espera aprovação; o de quem modera sai na hora.

## Testar no Mac

Na pasta do Garrul, com a linha `routes` do `wrangler.toml` retirada: `cp .dev.vars.example .dev.vars`, `npm run migrate` e `npm run dev -- --port 8799`. Neste repositório:

```bash
COMENTARIOS=http://localhost:8799 .venv/bin/python server.py rascunhos
```

## Atualizar

O `upgrade` só roda com a pasta sem mudanças no código, e publica a versão nova sem os dois `.patch`: até reaplicá-los, não há aviso por e-mail. Por isso, na pasta do Garrul:

```bash
git apply -R ../Literadados/comentarios/*.patch
npm run upgrade -- --dry-run   # mostra o plano
npm run upgrade
git apply ../Literadados/comentarios/*.patch && npm run deploy
```

Depois, troque a versão neste arquivo.

## Testar um artigo com o Garrul do ar

O Garrul só responde a quem está em `ALLOWED_ORIGINS`. Para testar pela prévia local (`server.py rascunhos`), acrescente `,http://localhost:8000` na pasta do Garrul, rode `npm run deploy` e **desfaça depois do teste**. A página `/embed/?slug=…` do próprio Garrul não serve para isso: aberta sozinha, o navegador não manda a origem e a resposta é 403.
