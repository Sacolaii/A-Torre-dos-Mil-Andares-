# API — A Torre dos Mil Andares (VERSÃO ANTIGA)

Base: mesma origem do jogo. Autenticação: header `Authorization: Bearer <token>`
retornado por `/api/login` (exceto onde marcado "público"). Todas as respostas
de erro são JSON: `{ "error": "..." }`.

## Auth e personagens (até 2 heróis por conta)

| Endpoint | Método | Auth | Descrição |
|---|---|---|---|
| `/api/register` | POST | — | Criar conta. Body: `{username, password (mín. 8), email}`. Login sempre em minúsculas. Não cria o herói. |
| `/api/login` | POST | — | Body: `{username, password}`. Retorna `{token, hero, characters, needsCharacter}`. `hero` é o herói selecionado (ou `null`). Quem ficou fora mais de 1 minuto volta com o chat limpo. |
| `/api/create-character` | POST | sim | Criar herói. Body: `{className, heroName}`. Nome 5–16 letras, único em todas as contas. Máx. 2 heróis por conta. O herói criado vira o selecionado. Alias antigo: `/api/create-hero`. |
| `/api/characters` | GET | sim | Lista os heróis da conta: `{characters: [{name, className, level, floor, ascensions, selected}]}`. |
| `/api/select-character` | POST | sim | Trocar de personagem. Body: `{heroName}`. Retorna `{ok, hero}`. |
| `/api/hero` | GET | sim | Herói selecionado da conta. |
| `/api/save` | POST | sim | Salvar o herói (auto-save do cliente, a cada 2 s). Body: `{hero}`. O save comum nunca muda o nome do herói nem sobrescreve o HP/MP do servidor. |

## Utilidades (públicas)

| Endpoint | Método | Auth | Descrição |
|---|---|---|---|
| `/api/health` | GET | — | `{ok, db: "postgres" \| "json-local", players, resetAt}`. |
| `/api/version` | GET | — | `{build, version}` (ex.: build 1, `"2026-12-20-antiga-v1"`). |
| `/api/ranking?tab=` | GET | — | Ranking, 4 abas: `poder` (padrão), `andar`, `guilda`, `ascensao`. Só o nome do personagem (sem level e sem título). Guilda: `{name, value (poder), members, motto}`. |

## Guildas

Criar exige nível 50 e 300.000 de ouro (descontado). Entrar é grátis.

| Endpoint | Método | Body | Descrição |
|---|---|---|---|
| `/api/guild/create` | POST | `{name}` | Cria a guilda; o herói vira líder e membro. |
| `/api/guild/join` | POST | `{name}` | Entra numa guilda (grátis). |
| `/api/guild/leave` | POST | — | Sai da guilda. Se o líder sai e há membros, o mais antigo vira líder; se era o último, a guilda é apagada. |
| `/api/guild/kick` | POST | `{member}` | Expulsa um membro (só o líder). |
| `/api/guild/motto` | POST | `{motto}` | Muda o lema (máx. 80 letras, só o líder). |

Poder da guilda = soma do poder dos membros (atualizado a cada entrada/saída/expulsão).

## Chat (Local, Global, Guilda, Privado — sem aba Party)

| Endpoint | Método | Body / Query | Descrição |
|---|---|---|---|
| `/api/chat/send` | POST | `{channel: local\|global\|guilda\|privado, text, to?}` | Envia mensagem (máx. 200 letras). Guilda exige estar numa guilda; privado exige `to`. |
| `/api/chat/history` | GET | `?channel=&limit=` (máx. 100) | Últimas mensagens do canal, só as enviadas depois de `chat_visible_from` da conta (quem ficou fora mais de 1 minuto volta com o chat limpo). |

O chat também funciona por Socket.IO (`chat` → recebe `chat`). No chat só aparece o nome do herói (sem título e sem guilda), com o ícone VIP na frente do nome; o ADM escreve em vermelho com o ícone ADM; VIP Ouro em amarelo, VIP Esmeralda em verde.

## Loja de Diamante

| Endpoint | Método | Body | Descrição |
|---|---|---|---|
| `/api/shop/buy-diamonds` | POST | `{packId}` | Troca ouro por 💎. Pacotes: `d10` 10💎/1.500 ouro, `d50` 50/7.000, `d100` 100/13.000, `d250` 250/30.000, `d500` 500/55.000, `d1000` 1.000/90.000. |
| `/api/shop/buy-vip` | POST | `{tier: ouro\|esmeralda}` | VIP Ouro 15 dias / 300 💎 (+15% ouro, +25% XP, +35% drop); VIP Esmeralda 30 dias / 500 💎 (+25% ouro, +45% XP, +50% drop). Renovar soma os dias ao tempo restante. **VIP não aumenta dano.** |
| `/api/shop/buy-tool` | POST | `{tool: machado\|picareta}` | Machado/Picareta Comum por 10 💎 cada. Sem a ferramenta, o caminho da Torre dos Recursos é trancado. |
| `/api/shop/buy-divino` | POST | `{slot}` | Item Divino comprado com 💎 de Heitor — só na Cidade Luar (`location: "luar"`). Anel/Anel2 e Amuleto 500 💎, Arma 1.500 💎, demais peças 1.000 💎. Divino nunca dropa. |

## Torre dos Recursos

| Endpoint | Método | Body | Descrição |
|---|---|---|---|
| `/api/resource/gather` | POST | `{path: corte\|mineracao, floor: 1–6, node}` | Coleta num nó: 1–5 recursos (roleta) + 1 XP da ferramenta (+ bônus do pet de recurso). Exige a ferramenta comprada e equipada no lugar da arma. Porta trancada até o nível da ferramenta (andar 2 Nv 5, 3 Nv 10, 4 Nv 15, 5 Nv 20, 6 Nv 25). O nó some e volta após 30 s. Ferramenta mais rara coleta mais rápido e tem chance de +1 recurso (10% a 75%). |
| `/api/resource/upgrade-tool` | POST | `{tool: machado\|picareta}` | Forja de Ferramentas Comum→Mítico. Custos (recursos do caminho + ouro): Incomum 30 Comum + 1.000; Raro 40 Incomum + 20 Comum + 5.000; Épico 40 Raro + 20 Incomum + 15.000; Lendário 40 Épico + 20 Raro + 50.000; Mítico 40 Lendário + 20 Épico + 150.000. Exige o nível da ferramenta do andar daquela raridade. |
| `/api/resource/adopt-pet` | POST | `{path: corte\|mineracao, rarity}` | Pet de recurso, só com 💎: Comum 50, Incomum 150, Raro 400, Épico 1.000, Lendário 2.500, Mítico 6.000. Dá +2%/+5%/+15%/+30%/+50%/+80% de XP da ferramenta, só no caminho dele (um pet por caminho; comprar um de raridade maior substitui). |

Não há pesca (vem depois).

## Asas

| Endpoint | Método | Body | Descrição |
|---|---|---|---|
| `/api/wings/create` | POST | `{key}` | Cria asa com materiais (Pena, Núcleo, Chaos, Essência, Joia, Artefato + Zen). Exige 7 ascensões e o nível mínimo da asa. Rola a % de sucesso; se falhar, os materiais se perdem. Criou, já equipa. Asas Míticas NÃO entram aqui — use `buy`. |
| `/api/wings/buy` | POST | `{key}` | Compra asa Mítica com 💎 (Abismo 80, Firmamento 120, Eterna 200, Divina da Torre 300). Exige 7 ascensões e o nível mínimo. |
| `/api/wings/equip` | POST | `{key}` | Equipa uma asa já criada/comprada. |

As 10 asas: Céu, Alma, Chaos, Fênix, Dragão, Celestial (criadas) + Abismo, Firmamento, Eterna, Divina da Torre (Míticas, compradas).

## Pix

| Endpoint | Método | Body / Query | Descrição |
|---|---|---|---|
| `/api/pix/status` | GET | `?id=` (opcional) | Sem `id`: `{configured, manual: {qrImageUrl, copyPaste, receiver}, packs}`. `configured` é `false` quando não há `MERCADO_PAGO_ACCESS_TOKEN`. Com `id`: status do pagamento (consulta o Mercado Pago e credita 1x quando aprovar). |
| `/api/pix/create` | POST | `{packId}` | Cria a cobrança Pix. Sem token: retorna `{configured: false, manual: {...}}` (Pix manual — o jogador paga pelo QR/copia e cola e avisa o ADM). Com token: cria a cobrança no Mercado Pago (QR + copia e cola, 30 min) e retorna `{qrCode, qrCodeBase64, expiresAt}`. Pacotes: 100 💎 R$ 9,90; 350 💎 R$ 29,90; 750 💎 R$ 59,90; 1.500 💎 R$ 109,90; 3.000 💎 R$ 199,90. |
| `/api/pix/paid-notify` | POST | `{id}` | "Já paguei — avisar o ADM no chat": registra o pagamento e manda a mensagem no chat global para o ADM conferir e entregar os diamantes manualmente. |

Nenhuma chave Pix ou token real está no código — só via variáveis de ambiente (`PIX_QR_IMAGE_URL`, `PIX_COPY_PASTE`, `PIX_RECEIVER`, `MERCADO_PAGO_ACCESS_TOKEN`).

## Títulos (40 tipos)

| Endpoint | Método | Body | Descrição |
|---|---|---|---|
| `/api/titles/equip` | POST | `{title}` | Equipa um título ganho (`"auto"` = sempre o maior, `"none"` = sem título). Títulos: um a cada 25 andares (Aprendiz da Torre no andar 1 até Lenda dos Mil Andares no 976). |

## Baú de armazenamento (30 espaços por cidade)

| Endpoint | Método | Body | Descrição |
|---|---|---|---|
| `/api/storage/deposit` | POST | `{itemId, city: central\|luar}` | Guarda um item da mochila no baú da cidade. |
| `/api/storage/withdraw` | POST | `{itemId, city: central\|luar}` | Tira um item do baú para a mochila (precisa caber: máx. 40). |

## Torre

| Endpoint | Método | Body / Query | Descrição |
|---|---|---|---|
| `/api/tower/floors` | GET | — | `{maxFloor, floors: [{floor, name, isLuar, hasChest}], luarUnlocked, lastFloorAbove100, diedFloor, mestres: {maxFloor, floors}}`. |
| `/api/tower/enter` | POST | `{floor?, tower?: normal\|mestres}` | Entra na torre. Sem `floor`, vindo da cidade, vai primeiro ao andar 100 (Cidade Luar) se liberado. Torre dos Mestres só entra com o herói na Cidade Luar. Andar trancado = erro. |

## ADM (só a conta `sacola`)

| Endpoint | Método | Body | Descrição |
|---|---|---|---|
| `/api/admin/command` | POST | `{cmd, target?, ...}` | Executa um comando ADM. `target` é o login ou o nome do herói (padrão: o próprio ADM). Os mesmos comandos existem por Socket.IO (`admin`). |

Comandos (`cmd`):

| cmd | Campos | O que faz |
|---|---|---|
| `getHero` | — | Devolve o herói do alvo. |
| `giveItem` / `createItem` | `rarity, slot, power, slots?` | Cria e dá um item (qualquer raridade, inclusive Divino). |
| `removeItem` | `itemId` | Remove um item da mochila do alvo. |
| `giveGold` / `removeGold` | `amount` | Dá/tira ouro. |
| `giveGems` / `removeGems` | `amount` | Dá/tira diamantes 💎. |
| `giveXp` | `amount` | Dá/tira XP (positivo sobe de nível). |
| `setLevel` | `level` ou `delta` | Define o level (1–200). |
| `setAscensions` | `ascensions` ou `delta` | Define as ascensões. |
| `giveVip` | `tier: ouro\|esmeralda, days?` | Dá VIP (renovar soma os dias). |
| `removeVip` | — | Tira o VIP. |
| `renameHero` | `newName` | Renomeia (5–16 letras, único). |
| `changeClass` | `className` | Troca a classe (recalcula base, HP/MP e skills). |
| `giveMaterial` | `material, amount` | Dá material (pena, nucleo, chaos, essencia, joia, artefato). |
| `giveWing` | `key, equip?` | Dá uma asa (e equipa por padrão, mesmo antes das 7 ascensões). |
| `givePet` | `pet, level?` | Dá um pet bebê (ou adulto). |
| `evolvePet` | — | Evolui o pet (Nv 10 → adulto, +60% de força, até Nv 20). |
| `giveRune` | `rune` | Dá uma runa. |
| `setZodiac` | `path?, level?, points?` | Define signo e/ou pontos de zodíaco. |
| `setForgeMastery` | `level` | Define a maestria de forja. |
| `setAttribute` | `name, level` | Define um atributo (Força, Agilidade, Defesa, Energia, Velocidade). |
| `setSkill` | `key, level` | Define uma magia/passiva. |
| `setFloors` | `tower: normal\|mestres, maxFloor` | Libera andares das duas torres. |
| `jumpFloor` | `floor, tower?: normal\|mestres` | Pula o herói para qualquer andar (1–1000 + Torre dos Mestres); move o jogador online na hora. |
| `ban` | — | Bane a conta do alvo (desconecta na hora). |
| `resetServer` | `confirm: true` | Volta todos os heróis online para a cidade/andar 1. O banco NÃO é apagado. |

## Socket.IO (tempo real)

Autenticação: `auth: {token}`. Eventos principais do cliente → servidor:
`move`, `changeFloor`, `enterTower`, `luarPortal` (`{dir: down|up}`), `enterMestres`,
`goCity`, `attack`, `openChest`, `chat`, `pvp`, `trade` / `tradeAccept` / `tradeDecline`,
`buyShop`, `createWing`, `equipWing`, `upgradeWing`, `save` (auto-save a cada 2 s),
`buyUpgrade`, `ascend`, `admin`.

Regras do combate no servidor: monstros nível andar+2 a +5, rotação de tipo a cada
2 andares; buff andar 50 em diante (+25% dano, +30% defesa, +20% HP) e andar 101 em
diante (+80% dano, +120% defesa, +40% HP, acumulando); Torre dos Mestres com monstros
nível 200 (andar 1) a 400+ (andar 100); XP 10%; drop comum 10%; Boss 0,8% de runa;
itens Incomum+ com slots (1% / 0,8% / 0,6% / 0,3%); baús raros e fixos por andar.
Morte: painel "Você morreu" + 4 s; respawn com Automático DESLIGADO, parado na cidade
(Central se morreu abaixo de 100, Cidade Luar se morreu acima de 100 ou na Torre dos
Mestres). Não há recuo automático por HP baixo nem retorno automático ao portal.
