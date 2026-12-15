# Passaporte de Luta 🥊

Passaporte digital do lutador: perfil, cartel por modalidade e nível, tempo de experiência e inscrição em eventos — substituindo as inscrições soltas por WhatsApp.

**Começa pelo muay thai**, mas o modelo de dados já está preparado para MMA, jiu-jitsu e outras modalidades.

## Ideia central

| Conceito | O que é |
|---|---|
| **Atleta** | Perfil permanente, criado uma vez. Link público: `/p/{uuid}` |
| **Cartel** | Uma linha por luta, separada por **modalidade** e **nível** (amador / semipro / pro) |
| **Verificação** | `autodeclarado` → `com_prova` → `confirmado_evento` |
| **Evento** | Criado pelo organizador, com link de inscrição e exigências próprias |
| **Inscrição** | "Foto" do passaporte no momento da inscrição + autorização para o organizador ver os dados privados |
| **Luta (bout)** | Montada pelo organizador; ao lançar o resultado, **o cartel dos dois atletas é atualizado automaticamente** e marcado como verificado |

## Stack

- **Next.js** (App Router, TypeScript)
- **Supabase**: Postgres + Auth + Storage + Row Level Security
- **@react-pdf/renderer** + **qrcode** para o PDF
- **next/og** para a imagem de prévia no WhatsApp
- **zod** para validação

## Estrutura

```
supabase/
  migrations/…_schema_inicial.sql   tabelas, trigger do cartel, RLS e buckets
  seed.sql                          muay thai: níveis, métodos de vitória, categorias
  templates/magic_link.html         e-mail com código de acesso
  config.toml                       Supabase local
src/
  app/
    page.tsx                        página inicial
    p/[id]/page.tsx                 passaporte público
    p/[id]/opengraph-image.tsx      prévia ao compartilhar o link
    p/[id]/pdf/route.tsx            PDF com QR code de autenticidade
    entrar/                         login por código no e-mail
    auth/callback, auth/sair        link mágico e logout
    cadastro/                       criar/editar passaporte + fotos
    painel/                         painel do atleta + lutas
  lib/
    domain.ts                       tipos, rótulos, cálculo de idade/experiência/cartel
    passport.ts                     busca do passaporte
    validation.ts                   schemas zod (cadastro, luta autodeclarada)
    image.ts                        recorte/compressão das fotos no navegador
  proxy.ts                          renova a sessão e protege /cadastro e /painel
    supabase/                       clientes server/browser
```

## Como rodar

Pré-requisitos: Node 20+ e Docker (para o Supabase local).

```bash
npm install
cp .env.example .env.local
npx supabase start          # sobe Postgres/Auth/Storage locais e aplica migration + seed
# copie a "anon key" que aparecer para o .env.local
npm run dev                 # http://localhost:3000
```

Painel do banco local: http://localhost:54323

## Deploy na Vercel + Supabase

O site roda na **Vercel**; o banco, o login e as fotos ficam no **Supabase** (plano gratuito serve para começar).

1. **Supabase** — crie um projeto em [supabase.com](https://supabase.com) (região São Paulo) e aplique o banco:
   ```bash
   npx supabase login
   npx supabase link --project-ref SEU_PROJECT_REF
   npx supabase db push                     # cria tabelas, regras e buckets
   ```
   Depois rode o conteúdo de `supabase/seed.sql` no **SQL Editor** do painel (modalidades e categorias).
2. **E-mail com código** — em *Authentication → Emails*, nos modelos **Magic Link** e **Confirm signup**,
   cole o conteúdo de `supabase/templates/magic_link.html` (ele inclui o código `{{ .Token }}`).
3. **URLs de login** — em *Authentication → URL Configuration*:
   - Site URL: `https://seu-dominio.vercel.app`
   - Redirect URLs: `https://seu-dominio.vercel.app/auth/callback` e `https://*-seu-usuario.vercel.app/auth/callback` (previews)
4. **Vercel** — importe o repositório do GitHub em [vercel.com/new](https://vercel.com/new) e cadastre as variáveis:
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` e (opcional) `NEXT_PUBLIC_SITE_URL`.
5. **E-mails em produção** — o envio padrão do Supabase tem limite baixo por hora e é só para testes.
   Antes de abrir para atletas, configure um SMTP próprio (Resend, Brevo, Amazon SES…) em *Authentication → SMTP*.

## Git / GitHub

```bash
git init
git add .
git commit -m "Estrutura inicial do Passaporte de Luta"
# com o GitHub CLI:
gh repo create passaporte-lutador --private --source=. --push
```

## Segurança e LGPD

- Dados públicos (`athletes`) separados de dados privados (`athlete_private`, `athlete_documents`).
- Exames e atestados são **dados sensíveis**: ficam no bucket privado `athlete-docs` e só o dono e o organizador de um evento em que o atleta se inscreveu conseguem ler.
- Menores de idade exigem dados do responsável (validado em `validation.ts`).
- O atleta não pode criar nem editar lutas "confirmadas pelo evento", e não pode mudar o próprio papel (atleta → organizador).
- Consentimento registrado com data e versão do termo (`consent_lgpd_at`, `consent_version`).

## Como adicionar outra modalidade

Nenhuma coluna nova é necessária:

1. Ative/insira a modalidade em `modalities` (com regras em `config`).
2. Cadastre os métodos de vitória em `victory_methods` (ex.: jiu-jitsu: finalização, pontos, vantagens).
3. Cadastre as categorias em `weight_classes` com um `ruleset` (ex.: `cbjj_adulto`).
4. Se houver graduação (faixas), cadastre em `grades`.

## Roadmap

**MVP**
- [x] Modelo de dados multi-modalidade + RLS
- [x] Página pública do passaporte
- [x] Prévia para WhatsApp
- [x] PDF com QR code
- [x] Login sem senha (código de 6 dígitos ou link por e-mail)
- [x] Cadastro/edição do atleta + fotos (recorte e compressão automáticos no celular)
- [x] Painel do atleta + cadastro de lutas autodeclaradas (com link de prova)
- [ ] Criação de evento + link de inscrição
- [ ] Painel do organizador (lista de inscritos, aprovar/recusar, filtros)

**Depois**
- [ ] Montagem do card + lançamento de resultados (o trigger já está pronto)
- [ ] Matchmaking sugerido (peso, nível, cartel)
- [ ] Pesagem oficial no dia
- [ ] Pagamento da inscrição via Pix
- [ ] Graduações (kruang) por associação
- [ ] Login por WhatsApp/SMS (exige provedor pago, ex.: Twilio)
- [ ] Ajuste manual do recorte da foto
- [ ] MMA e jiu-jitsu

> As categorias de peso no seed (`pro_libras`) são um exemplo no estilo profissional; revise conforme a federação ou o evento.
