# A Torre dos Mil Andares — versão antiga (backend)

Backend reescrito do zero em 2026-12-20, seguindo só as regras da versão antiga
do Muse (ver `~/MEMORY.md` e `~/memory/topics/a-torre-dos-mil-andares*.md`).
Nada da versão nova/Render foi aproveitado ou copiado.

## Stack

- Node.js + Express + Socket.IO
- PostgreSQL via `DATABASE_URL` (Neon no Render). Sem `DATABASE_URL`, usa JSON
  local (`data.json`) — é o modo usado em desenvolvimento/teste.

## Rodar

```bash
npm install
npm start            # porta $PORT (padrão 3000)
```

## Deploy (Render)

O `render.yaml` cria o serviço web Node `a-torre-dos-mil-andares`.
Configure `DATABASE_URL` no painel do Render apontando para o Neon.
Sem `DATABASE_URL` o servidor sobe mesmo assim (JSON local, dados não persistem
entre deploys — use só para teste).

## Variáveis de ambiente

| Variável | Uso |
|---|---|
| `PORT` | Porta do servidor (Render define sozinho) |
| `DATABASE_URL` | PostgreSQL (Neon). Sem ela, fallback JSON local |
| `PIX_QR_IMAGE_URL` | URL da imagem do QR Code Pix manual do ADM |
| `PIX_COPY_PASTE` | Código copia-e-cola Pix manual do ADM |
| `PIX_RECEIVER` | Nome/chave do recebedor Pix (exibido no painel) |
| `MERCADO_PAGO_ACCESS_TOKEN` | Pix automático. Sem ele, `/api/pix/status` retorna `configured:false` e só o Pix manual funciona |

**Nunca coloque chave Pix real no código** — só via variáveis de ambiente.

## Regras implementadas (versão antiga)

- Registro/login; login `sacola` é o ADM exclusivo. Até 2 heróis por conta,
  nome de 5 a 16 letras, nomes únicos. Auto-save (o cliente salva a cada 2s;
  `POST /api/save` e evento socket `save`).
- 5 classes: Guerreiro, Arqueiro, Mago, Assassino, Guardião.
- Torre de 1000 andares, desbloqueio andar por andar; boss a cada 5 andares;
  andar 100 = Cidade Luar (sem monstros; portais Descer → 99 e Subir → último
  andar aberto acima de 100). Torre dos Mestres: 100 andares, monstros nível
  200–400+, só pela Cidade Luar.
- Monstros nível andar+2 a +5, tipos rotando a cada 2 andares (corpo a corpo,
  arqueiros, magos). Buff andar 50 (+25% dano / +30% def / +20% HP) e andar 101
  (+80% / +120% / +40%, acumulando). XP de monstro 10%.
- Baús raros (~287/1000 andares, 1 às vezes 2). Morte com contagem de 4s,
  respawn com Automático desligado (Cidade Central ou Luar, conforme onde morreu).
- Divino **nunca** dropa (teto Mítico); só comprado de Heitor na Luar
  (anel/colar 500 💎, arma 1500, demais 1000). Forja de Heitor a partir de Raro.
  Runas: boss 0,8%. Slots em drops: 1 slot 1%, 2 slots 0,8%, 3 slots 0,6%,
  4 slots 0,3%. Drops de todas as classes.
- Asas: 10 tipos, 7 ascensões para criar/comprar. Míticas Abismo, Firmamento,
  Eterna e Divina da Torre compradas com 💎 (800 / 1200 / 1500 / 2000 —
  valores definidos neste backend, Magno não deu preços).
- VIP Ouro 300 💎 / 15 dias (+15% ouro, +25% XP, +35% drop) e Esmeralda
  500 💎 / 30 dias (+25% / +45% / +50%). **VIP não aumenta dano.**
  Renovar soma dias ao tempo restante.
- Loja de Diamante: pacotes de 💎 por ouro (10 💎 / 1500 até 1000 💎 / 90000)
  e ferramentas por 10 💎 cada. Pix: pacotes 100/350/750/1500/3000 💎
  (R$ 9,90 / 29,90 / 59,90 / 109,90 / 199,90); manual por padrão, automático
  só com `MERCADO_PAGO_ACCESS_TOKEN`.
- Torre dos Recursos: 2 caminhos × 6 andares por raridade; coleta 1–5 recursos,
  nó some e volta em 30s; forja de ferramentas (custos da versão antiga);
  pets de recurso só com 💎 (50/150/400/1000/2500/6000).
- ADM completo (só `sacola`): dar/tirar ouro, diamantes, XP, level, ascensões,
  VIP, renomear/mudar classe, criar/dar/remover itens, materiais, asas, pets,
  runas, zodíaco, andares, banir, resetar servidor.
- Guildas (criar: nível 50 + 300k ouro). Ranking 4 abas (Poder, Andar, Guilda,
  Ascensão) só com o nome. Chat Local/Global/Guilda/Privado, limpo após
  1 minuto fora. Trade com confirmação dos dois lados. Títulos (40).
  Baú de 30 espaços por cidade. Progressão por ouro em Ataques/Magias/Passivas
  (sem pontos de atributo ao subir de nível). Fortalecimento +15 só a partir
  do andar 30; forja de equipamentos só a partir do andar 55. Runas 2
  ascensões, pet 4, zodíaco 6 (1 ponto por ascensão depois), asas 7.

## Contrato de API

Ver `server.js` — REST com Bearer token e Socket.IO, conforme o contrato
definido para o frontend (mesmos endpoints, eventos e shape do herói).
`GET /api/version` retorna `{"build":1,"version":"2026-12-20-antiga-v2"}`.

## Arquivos

- `server.js` — Express + Socket.IO, todas as rotas e eventos.
- `src/game.js` — regras puras (classes, monstros, itens, asas, VIP, recursos).
- `src/store.js` — persistência PostgreSQL / JSON local.
- `public/` — frontend (outro agente; servido estaticamente, não mexer aqui).
