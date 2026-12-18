# Passaporte de Luta 🥊

O lutador preenche um formulário com seus dados, fotos, cartel e contatos de emergência e gera um
**PDF** pronto para mandar na inscrição do evento (WhatsApp, e-mail, impresso).

Começa pelo **muay thai**, mas já aceita kickboxing, K-1, MMA, boxe e jiu-jitsu.

## Como funciona

- Página única, sem login e sem banco de dados.
- O PDF é gerado **no próprio navegador** do atleta: nenhum dado vai para servidor (bom para a LGPD,
  já que há dados de saúde).
- O rascunho fica salvo no aparelho (localStorage): o atleta volta depois, atualiza o cartel e gera de novo.
- No celular, o botão **Enviar** abre o menu de compartilhar (WhatsApp etc.) com o PDF anexado.

## Arte para redes sociais

Além do PDF, o atleta gera uma **arte** com a foto de corpo inteiro, nome, apelido, equipe, cartel,
categoria e ficha (peso, altura, envergadura, base), em dois formatos:

- **Story** 1080×1920 (Instagram/WhatsApp status)
- **Post** 1080×1350 (feed do Instagram)

Também é gerada no navegador (canvas), com a fonte Bebas Neue (licença OFL, em `public/fonts`).

## O que vai no PDF

- Foto de rosto e de corpo inteiro (recorte e compressão automáticos)
- Nome, apelido, idade, sexo, documento, cidade, telefone
- Equipe, treinador, modalidade, nível (amador / semipro / pro), tempo de treino, graduação
- Peso, altura, envergadura, base, categoria
- Cartel V-D-E (digitado ou contado pela lista de lutas) e histórico de lutas
- **Em caso de emergência**: contato e telefone, tipo sanguíneo, alergias, medicamentos,
  condições de saúde, plano de saúde
- Responsável legal (obrigatório para menores de 18 anos)

## Estrutura

```
src/
  app/page.tsx                 página única
  components/passport-form.tsx formulário, rascunho local e geração do PDF
  lib/passport-pdf.tsx         layout do PDF (@react-pdf/renderer)
  lib/domain.ts                tipos, modalidades, cálculo de idade/cartel, validação
  lib/poster.ts                arte para redes sociais (Story e Post)
  lib/image.ts                 recorte/compressão das fotos no navegador
public/fonts/                  fonte Bebas Neue (OFL) usada na arte
```

## Rodar

```bash
npm install
npm run dev        # http://localhost:3000
```

## Deploy na Vercel

Importe o repositório em [vercel.com/new](https://vercel.com/new) e clique em Deploy.
Não há variáveis de ambiente nem banco para configurar.

## Ideias para depois

- Exportar/importar o rascunho (trocar de celular sem perder os dados)
- Ajuste manual do recorte da foto
- Modelo de PDF por evento (logo do evento, campos extras)

## Sobre o desenvolvimento

Projeto pessoal de Alexandre Lessa, desenvolvido com auxílio de inteligência artificial na escrita do código.
