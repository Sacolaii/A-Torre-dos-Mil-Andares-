# A Torre dos Mil Andares — VERSÃO ANTIGA

> ⚠️ **Este repositório agora contém a VERSÃO ANTIGA** (a do servidor Muse).
> A v56 do Render foi **substituída** por esta versão. O save da v56 **não**
> vem para cá: o banco começa vazio e todo mundo cria conta e herói novos.
> A versão antiga não tem link público — é a versão do servidor Muse, com
> registro, auto-save e até 2 heróis por conta.

MMORPG medieval: torre de 1000 andares, chefe a cada 5 andares, 5 classes
(Guerreiro, Arqueiro, Mago, Assassino, Guardião), nível 200+, ascensão,
zodíaco (12 signos), runas, pet, forja, baús raros, guilda, chat, troca,
ranking, Cidade Luar (andar 100), Torre dos Mestres, Torre dos Recursos,
VIP e Loja de Diamante.

## Como funciona

- **Servidor:** Node.js + Express + Socket.IO (`server.js`). Valida movimento, combate, ouro, XP e progressão.
- **Banco:** PostgreSQL via `DATABASE_URL` (Neon). Sem `DATABASE_URL`, o servidor usa um arquivo JSON local (`data/local-db.json`) — o progresso sobrevive ao reinício.
- **Multiplayer:** jogadores no mesmo andar/cidade se veem se mover (polling do servidor, não WebSocket em tempo real) e conversam no chat. Dois jogadores juntos em tempo real nunca foi testado — não prometa isso.
- **Save:** o progresso salva no servidor a cada 2 segundos.
- **Regras principais (versão antiga):** até 2 heróis por conta; sem pontos de atributo ao subir de nível — tudo sobe com ouro (Ataques, Magias, Passivas); XP de monstro é 10% do original; mapas começam pretos e clareiam para sempre onde o herói passa; baús são raros (~286 em 1000 andares, 1 às vezes 2); andar 100 é a Cidade Luar; Torre dos Mestres (100 andares) só entra pela Cidade Luar; Divino nunca dropa (só comprado com 💎 de Heitor); VIP não aumenta dano; ascensão só com a NPC Seraphina, na cidade, a partir do nível 200. Sem poções. Sem pesca (vem depois).

## Rodar local

```bash
npm install
npm start
```

Abra http://localhost:10000

Variáveis de ambiente (todas opcionais no desenvolvimento):

| Variável | Para quê |
|---|---|
| `DATABASE_URL` | PostgreSQL (Neon). Sem ela, usa `data/local-db.json`. |
| `SESSION_SECRET` | Segredo dos tokens de login. |
| `PIX_QR_IMAGE_URL` | URL da imagem do QR Code Pix manual do Magno. |
| `PIX_COPY_PASTE` | Código copia e cola do Pix manual do Magno. |
| `PIX_RECEIVER` | Nome de quem recebe o Pix manual. |
| `MERCADO_PAGO_ACCESS_TOKEN` | Token do Mercado Pago para o Pix automático. Sem ele, o Pix é manual e `/api/pix/status` retorna `configured: false`. |

Nunca coloque chave Pix ou token real no código — só via variável de ambiente.

## Publicar no Render (grátis, sem cartão)

O repositório já está ligado ao Render, no serviço **a-torre-dos-mil-andares**,
com auto-deploy a cada push na branch `main`.

1. No Neon, crie o projeto e copie a string de conexão.
2. No Render, no serviço **a-torre-dos-mil-andares**, deixe a variável `DATABASE_URL` com essa string. `SESSION_SECRET` já é gerada pelo `render.yaml`.
3. Preencha `PIX_QR_IMAGE_URL`, `PIX_COPY_PASTE` e `PIX_RECEIVER` com os dados do Pix manual do Magno (só se quiser o Pix manual na loja). Sem `MERCADO_PAGO_ACCESS_TOKEN`, o Pix fica manual.
4. Faça push para a branch `main` no GitHub — o Render faz deploy automático.
5. Se o deploy não começar sozinho, no serviço clique em **Manual Deploy**.

Atenção: o plano Free do Render dorme após 15 minutos sem jogadores; o primeiro jogador espera cerca de 1 minuto para acordar. O Postgres grátis do Render expira em 30 dias — por isso usamos o Neon.

## Atenção sobre o save

O save da versão do Muse **não** vem para o Render e vice-versa. Cada banco
começa vazio: todo mundo cria conta e herói novos nesta versão.

## Arquivos

- `server.js` — servidor, combate, monstros, chat, ranking, guilda, loja, recursos, asas, Pix, ADM, save
- `src/game.js` — regras (classes, raridades, XP, andares, títulos, VIP, ferramentas)
- `public/index.html`, `public/client.js`, `public/style.css` — jogo no navegador (celular e computador)
- `API-ANTIGA.md` — documentação de todos os endpoints REST da versão antiga
- `render.yaml` — configuração do Render (serviço `a-torre-dos-mil-andares`)
- `package.json` — `npm start` roda `node server.js`
