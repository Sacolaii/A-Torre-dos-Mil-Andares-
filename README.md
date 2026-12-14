# A Torre dos Mil Andares — versão Render

MMORPG medieval em tempo real: torre de 1000 andares, chefe a cada 5 andares, 5 classes (Guerreiro, Arqueiro, Mago, Assassino, Guardião), nível 200+, ascensão, zodíaco (12 signos), runas, pet, forja, baús, guilda, amigos, chat global, PvP, troca e ranking.

## Como funciona

- **Servidor:** Node.js + Express + Socket.IO (`server.js`). Valida movimento, combate, ouro, XP e progressão.
- **Banco:** PostgreSQL via `DATABASE_URL` (Neon). Sem `DATABASE_URL`, o servidor usa memória (só para teste local — o progresso não sobrevive ao reinício).
- **Multiplayer em tempo real:** todos os jogadores no mesmo andar/cidade se veem se mover, conversam no chat global, fazem PvP e trocas. O ranking é enviado a todos a cada 5 segundos via Socket.IO.
- **Save:** o progresso salva no servidor a cada 2 segundos.
- **Regras principais:** sem pontos de atributo ao subir de nível — tudo sobe com ouro (Ataques, Magias, Passivas). XP de monstro é 10% do original. Mapas começam pretos e clareiam para sempre onde o herói passa. Baús são raros (1 ou 2 a cada 3–4 andares). Torre Ancestral (100 andares) libera com 15 ascensões. Ascensão só com a NPC Seraphina, na cidade. Raro é azul.

## Rodar local

```bash
npm install
npm start
```

Abra http://localhost:10000

## Publicar no Render (grátis, sem cartão)

O repositório já está ligado ao Render. O Render já tem um Web Service criado para este repo.

1. No Neon, crie o projeto e copie a string de conexão.
2. No Render, no Environment Group **Torre**, deixe a variável `DATABASE_URL` com essa string. (O grupo já existe.)
3. Faça push para a branch `main` no GitHub — o Render faz deploy automático.
4. Se o deploy não começar sozinho, no serviço clique em **Manual Deploy**.

Atenção: o plano Free do Render dorme após 15 minutos sem jogadores; o primeiro jogador espera cerca de 1 minuto para acordar. O Postgres grátis do Render expira em 30 dias — por isso usamos o Neon.

## Atenção sobre o save

O save da versão do Muse **não** vem para cá. O banco Neon começa vazio: todo mundo cria conta e herói novos nesta versão.

## Arquivos

- `server.js` — servidor, combate, monstros, chat, ranking, save
- `src/game.js` — regras (classes, raridades, XP, andares, títulos)
- `public/index.html`, `public/client.js`, `public/style.css` — jogo no navegador (celular e computador)
- `render.yaml` — configuração do Render
- `package.json` — `npm start` roda `node server.js`
