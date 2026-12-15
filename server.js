// A Torre dos Mil Andares — servidor Node.js + Express + Socket.IO + PostgreSQL.
// Banco: DATABASE_URL (Neon). Sem DATABASE_URL, usa memória (para teste local).
// NUNCA coloque senha ou segredo neste arquivo. Tudo vem de variável de ambiente.
const express = require('express');
const http = require('http');
const path = require('path');
const crypto = require('crypto');
const fs = require('fs');
const bcrypt = require('bcryptjs');
const { Server } = require('socket.io');
const G = require('./src/game');
// Versão do app (public/version.json) — o cliente compara e recarrega quando muda.
let APP_VERSION = { version: '2026-12-14-v3', build: 3 };
try { const v = JSON.parse(fs.readFileSync(path.join(__dirname, 'public', 'version.json'), 'utf8')); if (v && v.version) APP_VERSION = v; } catch (e) {}

const PORT = process.env.PORT || 10000;
const SECRET = process.env.SESSION_SECRET || 'torre-dev-secret-troque-no-render';
const app = express();
app.use(express.json({ limit: '1mb' }));
// Arquivos do jogo NÃO podem ficar em cache do navegador/instalado:
// senão o app instalado abre a versão velha. HTML/JS/CSS/JSON/manifest/sw
// sempre no-store; ícones podem ficar em cache curto.
app.use(express.static(path.join(__dirname, 'public'), {
  setHeaders: (res, filePath) => {
    if (/\.(html|js|css|json)$/.test(filePath) || filePath.endsWith('sw.js')) {
      res.set('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
      res.set('Pragma', 'no-cache');
      res.set('Expires', '0');
    }
  }
}));

// ---------- Banco (Postgres ou memória) ----------
let pool = null;
function ensurePool() {
  if (pool || !process.env.DATABASE_URL) return pool;
  try {
    const { Pool } = require('pg');
    pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
  } catch (e) { console.log('pg indisponível, usando memória:', e.message); pool = null; }
  return pool;
}
ensurePool();
const mem = { accounts: new Map(), heroes: new Map(), guilds: new Map(), trades: new Map() };
// ---------- ADM: só a conta 'sacola' (case-insensitive) é admin. Nunca confie no cliente. ----------
const ADMIN_USER = 'sacola';
const isAdmin = (u) => String(u || '').toLowerCase() === ADMIN_USER;
const banned = new Set();
let serverResetAt = null;
async function dbInit() {
  if (!ensurePool()) return;
  try {
    await pool.query(`CREATE TABLE IF NOT EXISTS accounts (id SERIAL PRIMARY KEY, username TEXT UNIQUE NOT NULL, passhash TEXT NOT NULL, created_at TIMESTAMPTZ DEFAULT NOW());
    CREATE TABLE IF NOT EXISTS heroes (account_id INT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE, data JSONB NOT NULL, updated_at TIMESTAMPTZ DEFAULT NOW());
    CREATE TABLE IF NOT EXISTS guilds (id SERIAL PRIMARY KEY, name TEXT UNIQUE NOT NULL, leader TEXT NOT NULL, members JSONB NOT NULL DEFAULT '[]', power INT NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS banned (username TEXT PRIMARY KEY);
    ALTER TABLE accounts ADD COLUMN IF NOT EXISTS email TEXT;
    CREATE UNIQUE INDEX IF NOT EXISTS accounts_email_unique ON accounts(email) WHERE email IS NOT NULL;`);
    const br = await pool.query('SELECT username FROM banned'); br.rows.forEach(r => banned.add(String(r.username).toLowerCase()));
    console.log('Postgres pronto');
  } catch (e) { console.log('Postgres falhou, usando memória:', e.message); pool = null; }
}
async function loadHero(username) {
  // Busca sem diferenciar maiúscula/minúscula: a conta pode ter sido
  // criada como "Sacola" e o login digitado como "sacola" (ou o contrário).
  const low = String(username || '').toLowerCase();
  if (pool) { const r = await pool.query('SELECT h.data FROM heroes h JOIN accounts a ON a.id=h.account_id WHERE lower(a.username)=$1', [low]); return r.rows[0]?.data || null; }
  for (const [k, v] of mem.heroes) if (k.toLowerCase() === low) return v;
  return null;
}
async function saveHero(username, hero, opts) {
  // Herói morrendo: NÃO grava HP 0 no banco — a morte só termina 1,4 s
  // depois do golpe fatal (para a animação de morte aparecer); se o
  // auto-save gravasse HP 0 nesse intervalo, o herói voltaria morto.
  if (hero._dying) return true;
  hero.title = G.floorTitle(hero.floor);
  if (!hero.username) hero.username = username;
  hero.account = username;
  // ARMA DE OUTRA CLASSE NÃO EQUIPA: se a arma equipada é de outra
  // classe (ex.: um Arco no Guerreiro, depois de trocar de classe no
  // ADM), ela volta para a mochila — desde que caiba (40). Se a mochila
  // estiver cheia, fica equipada para não perder o item.
  const eqW = hero.equipment && hero.equipment.Arma;
  if (eqW && eqW.weaponClass && eqW.weaponClass !== hero.className && (hero.inventory || []).length < 40) {
    hero.inventory.push(eqW); delete hero.equipment.Arma;
  }
  // BARREIRA DE PROTEÇÃO (vale em todo save: criar herói, save da API,
  // save do Socket.IO, auto-save de 2 s e comandos ADM): o nome do herói
  // NUNCA pode passar a ser um nome que já pertence a OUTRA conta.
  // - Conta sem herói guardado + nome de outra conta -> bloqueia (não cria
  //   o duplicado). - Herói guardado com outro nome + novo nome de outra
  //   conta -> bloqueia (não deixa renomear / trocar o herói por cima).
  // Salvar o progresso do MESMO herói (mesmo nome) continua normal — um
  // duplicado antigo, se existir no banco, não perde o progresso por isso;
  // a barreira só impede CRIAR ou TROCAR para um nome já usado por outro.
  // Além disso, um save comum NUNCA muda o nome do herói guardado: o
  // cliente manda o herói inteiro a cada 2 s, e um save velho (com o nome
  // antigo, antes de uma renomeação do ADM) desfaria a renomeação. Só o
  // comando ADM 'renameHero' (opts.allowRename) pode mudar o nome.
  const existing = await loadHero(username);
  const newName = String(hero.username || '').toLowerCase();
  const oldName = existing ? String(existing.username || '').toLowerCase() : '';
  if (existing && newName && oldName !== newName && !opts?.allowRename) {
    console.log('saveHero BLOQUEADO: save comum não muda o nome do herói (guardado "' + existing.username + '", recebido "' + hero.username + '")');
    return false;
  }
  if (newName && (!existing || oldName !== newName)) {
    const owner = await heroNameOwner(hero.username);
    if (owner && owner.toLowerCase() !== String(username).toLowerCase()) {
      console.log('saveHero BLOQUEADO: nome "' + hero.username + '" já é da conta ' + owner + ' (não da conta ' + username + ')');
      return false;
    }
  }
  if (pool) {
    const a = await pool.query('SELECT id FROM accounts WHERE lower(username)=$1', [String(username || '').toLowerCase()]);
    if (a.rows[0]) await pool.query('INSERT INTO heroes(account_id,data) VALUES($1,$2) ON CONFLICT(account_id) DO UPDATE SET data=$2, updated_at=NOW()', [a.rows[0].id, hero]);
  } else mem.heroes.set(username, hero);
  return true;
}

// ---------- Auth (REST) ----------
function tokenFor(username) {
  const body = Buffer.from(username).toString('base64url');
  const sig = crypto.createHmac('sha256', SECRET).update(body).digest('hex').slice(0, 32);
  return body + '.' + sig;
}
function userFromToken(t) {
  if (!t) return null;
  const [body, sig] = String(t).split('.');
  if (!body || !sig) return null;
  const expect = crypto.createHmac('sha256', SECRET).update(body).digest('hex').slice(0, 32);
  if (sig !== expect) return null;
  try { return Buffer.from(body, 'base64url').toString(); } catch { return null; }
}
async function findAccount(username) {
  // Login sem diferenciar maiúscula/minúscula — o teclado do celular
  // capitaliza a primeira letra ("Sacola") e o login falhava com
  // "Usuário ou senha errados" mesmo com a senha certa.
  const low = String(username || '').toLowerCase();
  if (pool) { const r = await pool.query('SELECT * FROM accounts WHERE lower(username)=$1', [low]); return r.rows[0] || null; }
  for (const a of mem.accounts.values()) if (String(a.username || '').toLowerCase() === low) return a;
  return null;
}
async function findAccountByEmail(email) {
  const low = String(email || '').toLowerCase();
  if (pool) { const r = await pool.query('SELECT * FROM accounts WHERE lower(email)=$1', [low]); return r.rows[0] || null; }
  for (const a of mem.accounts.values()) if (String(a.email || '').toLowerCase() === low) return a;
  return null;
}
async function heroNameTaken(name) {
  // Nome de personagem duplicado (case-insensitive) — checa o nome do HERÓI, não o login.
  const low = String(name || '').toLowerCase();
  if (pool) { const r = await pool.query("SELECT data FROM heroes WHERE lower(data->>'username')=$1 LIMIT 1", [low]); return !!r.rows[0]; }
  for (const h of mem.heroes.values()) if (String(h.username || '').toLowerCase() === low) return true;
  return false;
}
// BARREIRA DE PROTEÇÃO — nunca dois heróis com o mesmo nome:
// devolve o LOGIN da conta dona do herói com esse nome (case-insensitive),
// ou null se o nome está livre. Vale para a conta ADM também.
async function heroNameOwner(name) {
  const low = String(name || '').toLowerCase();
  if (!low) return null;
  if (pool) { const r = await pool.query("SELECT a.username AS account FROM heroes h JOIN accounts a ON a.id=h.account_id WHERE lower(h.data->>'username')=$1 LIMIT 1", [low]); return r.rows[0]?.account || null; }
  for (const [acc, h] of mem.heroes) if (String(h.username || '').toLowerCase() === low) return acc;
  return null;
}
// Criar conta: só LOGIN + SENHA + EMAIL. NÃO cria o herói aqui.
// O cliente volta automaticamente para a tela de login; depois de entrar,
// uma conta sem herói cai na seleção de personagem (ver /api/create-hero).
app.post('/api/register', async (req, res) => {
  try {
  const { password } = req.body || {};
  // Login sempre em minúsculas: "Sacola" e "sacola" passam a ser a mesma conta.
  const username = String(req.body?.username || '').trim().toLowerCase();
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!username || username.length < 3) return res.status(400).json({ error: 'O login precisa de ao menos 3 letras.' });
  if (!password || password.length < 8) return res.status(400).json({ error: 'A senha precisa de no mínimo 8 caracteres.' });
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return res.status(400).json({ error: 'Digite um email válido.' });
  if (banned.has(String(username).toLowerCase())) return res.status(403).json({ error: 'Essa conta está banida.' });
  if (await findAccount(username)) return res.status(400).json({ error: 'Esse usuário já existe.' });
  if (await findAccountByEmail(email)) return res.status(400).json({ error: 'Email já existe.' });
  const hash = await bcrypt.hash(password, 10);
  if (pool) { await pool.query('INSERT INTO accounts(username,passhash,email) VALUES($1,$2,$3)', [username, hash, email]); }
  else { mem.accounts.set(username, { username, passhash: hash, email }); }
  res.json({ ok: true });
  } catch (e) { console.log('register erro:', e.message); res.status(500).json({ error: 'Erro no servidor. Tente de novo.' }); }
});
app.post('/api/login', async (req, res) => {
  try {
  const { password } = req.body || {};
  // Login sem diferenciar maiúscula/minúscula e sem exigir email nem
  // senha nova: contas antigas (como a ADM 'sacola', criada antes do
  // email ser obrigatório e da regra de 8 caracteres) entram normalmente.
  const username = String(req.body?.username || '').trim().toLowerCase();
  if (banned.has(username)) return res.status(403).json({ error: 'Essa conta está banida.' });
  const acc = await findAccount(username);
  // Senha vazia ou hash corrompido NÃO pode derrubar o servidor: antes o
  // bcrypt.compare(undefined) estourava e o processo inteiro morria — o
  // botão de entrar ficava sem resposta e sem erro nenhum na tela.
  if (!acc || !password || !acc.passhash) return res.status(401).json({ error: 'Usuário ou senha errados.' });
  let ok = false;
  try { ok = await bcrypt.compare(password, acc.passhash); } catch (e) { ok = false; }
  if (!ok) return res.status(401).json({ error: 'Usuário ou senha errados.' });
  // Usa o login canônico guardado no banco (ex.: "sacola") para o token
  // e para carregar o herói — nunca o texto digitado.
  const uname = acc.username;
  let hero = await loadHero(uname);
  if (!hero) return res.json({ token: tokenFor(uname), hero: null, needsCharacter: true });
  // O herói é carregado SEMPRE pela CONTA (nunca pelo nome do herói):
  // entrar como 'sacola' carrega o herói da conta sacola, e nenhum outro.
  // Se o registro guardado tiver o campo 'account' com outra conta (resto
  // de um save antigo cruzado), conserta o campo na hora — sem apagar nada.
  if (hero.account && String(hero.account).toLowerCase() !== uname.toLowerCase()) { hero.account = uname; await saveHero(uname, hero); }
  res.json({ token: tokenFor(uname), hero });
  } catch (e) { console.log('login erro:', e.message); res.status(500).json({ error: 'Erro no servidor. Tente de novo.' }); }
});
// Criar o herói (depois do login, na seleção de personagem).
// Nome do herói é escolhido pelo jogador, separado do login: 5 a 16 letras,
// e não pode repetir o nome de outro herói (case-insensitive).
app.post('/api/create-hero', authMw, async (req, res) => {
  try {
  const { className, heroName } = req.body || {};
  const name = String(heroName || '').trim();
  if (!G.CLASSES[className]) return res.status(400).json({ error: 'Escolha uma classe.' });
  if (name.length < 5 || name.length > 16) return res.status(400).json({ error: 'O nome do herói precisa ter de 5 a 16 letras.' });
  if (await heroNameTaken(name)) return res.status(400).json({ error: 'Nome de personagem já existe.' });
  const existing = await loadHero(req.user);
  if (existing) return res.status(400).json({ error: 'Você já tem um herói.' });
  const hero = G.newHero(req.user, className, name);
  // A barreira do saveHero é a última checagem: se o nome foi tomado por
  // outra conta entre a checagem acima e o save (duas telas ao mesmo
  // tempo), o herói NÃO é criado.
  if (!await saveHero(req.user, hero)) return res.status(400).json({ error: 'Nome de personagem já existe.' });
  res.json({ token: tokenFor(req.user), hero });
  } catch (e) { console.log('create-hero erro:', e.message); res.status(500).json({ error: 'Erro no servidor. Tente de novo.' }); }
});
function authMw(req, res, next) { const u = userFromToken(req.headers.authorization?.replace('Bearer ', '')); if (!u) return res.status(401).json({ error: 'Não logado.' }); req.user = u; next(); }
app.get('/api/hero', authMw, async (req, res) => { try { res.json({ hero: await loadHero(req.user) }); } catch (e) { res.status(500).json({ error: 'Erro no servidor. Tente de novo.' }); } });
app.post('/api/save', authMw, async (req, res) => {
  try {
    const hero = req.body?.hero;
    if (!hero) return res.status(400).json({ error: 'Sem herói.' });
    hero.account = req.user;
    if (!hero.username) hero.username = req.user;
    // Save comum NUNCA muda o nome do herói guardado (só o comando ADM
    // 'renameHero' muda): um save velho com o nome antigo não pode desfazer
    // uma renomeação. Devolve o herói certo sem salvar nada.
    const storedSave = await loadHero(req.user);
    if (storedSave && String(hero.username || '').toLowerCase() !== String(storedSave.username || '').toLowerCase()) {
      return res.status(400).json({ error: 'O nome do herói mudou — atualize o jogo.', hero: storedSave });
    }
    // HP/MP são do servidor (mesmo motivo do save por Socket.IO): o save
    // do cliente nunca apaga o dano do monstro.
    if (storedSave) { hero.hp = storedSave.hp; hero.mp = storedSave.mp; }
    // Barreira de nome: o cliente nunca pode salvar por cima do herói
    // desta conta um herói com o nome de OUTRA conta (ex.: o herói velho
    // de outra conta que ficou na tela ao trocar de login). Se bloquear,
    // o cliente recebe o herói certo de volta e o banco não muda.
    if (!await saveHero(req.user, hero)) {
      const kept = await loadHero(req.user);
      return res.status(400).json({ error: 'Esse nome de personagem já existe em outra conta.', hero: kept });
    }
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: 'Erro no servidor. Tente de novo.' }); }
});
app.get('/api/ranking', async (req, res) => res.json({ ranking: await computeRanking() }));
app.get('/api/health', (req, res) => res.json({ ok: true, db: pool ? 'postgres' : 'memoria', players: online.size, resetAt: serverResetAt }));
app.get('/api/version', (req, res) => { res.set('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0'); res.json(APP_VERSION); });
app.get('*', (req, res) => { res.set('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0'); res.sendFile(path.join(__dirname, 'public', 'index.html')); });
// Erro no servidor NUNCA devolve HTML: o cliente faz r.json() em toda
// resposta da API — HTML quebrava o login sem mostrar erro nenhum.
// E um erro numa rota async NUNCA mais derruba o processo inteiro.
app.use((err, req, res, next) => { console.log('erro:', err && err.message); if (res.headersSent) return next(err); res.status(500).json({ error: 'Erro no servidor. Tente de novo.' }); });

async function computeRanking() {
  let heroes = [];
  if (pool) { const r = await pool.query('SELECT data FROM heroes ORDER BY (data->>\'level\')::int DESC LIMIT 100'); heroes = r.rows.map(x => x.data); }
  else heroes = [...mem.heroes.values()];
  for (const p of online.values()) if (p.hero) heroes = heroes.filter(h => h.username !== p.hero.username).concat([p.hero]);
  return heroes.map(h => ({ name: h.username, level: h.level, className: h.className, power: G.powerOf(h) }))
    .sort((a, b) => b.power - a.power).slice(0, 50);
}

// ---------- Mundo em tempo real ----------
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });
const online = new Map(); // socketId -> {username, hero, room, x, y, pvp}
const rooms = new Map(); // room -> {monsters: [], chests: []}
// VELOCIDADE NORMAL dos monstros: 8 px por tick (1 tick = 1 s), igual para
// TODOS os monstros e para o Boss, na torre e na Torre Ancestral. Sem bônus
// por nível, por tipo de andar ou por ser Boss — a velocidade é sempre a
// mesma, normal. (v36 tinha subido para 11 px/tick; v37 voltou para 8.)
const MONSTER_SPEED = 8;
// Dano dos monstros -35% (v47): o Magno pediu para abaixar o dano, estava
// muito forte. Só o ATK cai (×0.65); HP, XP, ouro e velocidade (8 px/tick)
// NÃO mudam, e a escala com o andar/nível (towerMult) continua igual.
const MONSTER_DMG_MULT = 0.65;
// Cache dos labirintos por sala (a geração é determinística por andar).
const mazeCache = new Map();
function roomMaze(roomName) {
  if (roomName === 'city') return null;
  if (mazeCache.has(roomName)) return mazeCache.get(roomName);
  const ancestral = roomName.startsWith('ancestral:');
  const floor = parseInt(roomName.split(':')[1] || '1', 10);
  const m = G.mazeForFloor(floor, ancestral);
  mazeCache.set(roomName, m);
  return m;
}
function roomMonsters(room) {
  if (rooms.has(room)) return rooms.get(room);
  const ancestral = room.startsWith('ancestral:');
  const floor = parseInt(room.split(':')[1] || '1', 10);
  const type = G.monsterTypeForFloor(floor);
  const monsters = [];
  // Monstros, Boss e baús nascem SEMPRE em lajes de chão do labirinto
  // (nunca dentro de uma parede).
  const tiles = room === 'city' ? [] : G.mazeFloorTiles(floor, ancestral);
  const tilePos = (t) => ({ x: t[0] * 40 + 20, y: t[1] * 40 + 20 });
  const n = room === 'city' ? 0 : 6;
  // Monstros com a força de antes (v34/v35): o Magno pediu para aumentar
  // só o XP, não HP nem dano — os monstros já estão fortes o bastante.
  // O multiplicador da torre (towerMult: até 5,5x no Nv 20) NÃO mudou,
  // nem o XP (3x) nem o ouro — só a força base voltou aos valores antigos.
  // v47: o dano dos monstros caiu 35% (MONSTER_DMG_MULT = 0.65) — estava
  // muito forte. HP, XP, ouro e velocidade não mudam.
  for (let i = 0; i < n; i++) {
    const lvl = ancestral ? 206 + floor * 7 + i : G.monsterLevel(floor, i);
    const mult = ancestral ? 6 + floor * 0.2 : G.towerMult(lvl);
    const tp = tilePos(tiles[Math.floor(Math.random() * tiles.length)]);
    monsters.push({ id: room + '-m' + i, name: G.MONSTER_TYPES[i % G.MONSTER_TYPES.length], type, level: lvl, x: tp.x, y: tp.y, hp: Math.floor((90 + lvl * 55) * mult), maxHp: Math.floor((90 + lvl * 55) * mult), atk: Math.floor((10 + lvl * 7) * mult * MONSTER_DMG_MULT), def: Math.floor(4 + lvl * 3), xp: Math.floor(12 * lvl * 0.30), gold: Math.floor(8 + lvl * 4) });
  }
  if (floor % 5 === 0 && room !== 'city') {
    const lvl = ancestral ? 220 + floor * 7 : floor + 6;
    const mult = ancestral ? 8 : G.towerMult(lvl);
    const bp = tilePos(G.mazeBossTile(floor, ancestral));
    monsters.push({ id: room + '-boss', name: 'Chefe da Torre', type: 'chefe', level: lvl, boss: true, x: bp.x, y: bp.y, hp: Math.floor(600 * mult), maxHp: Math.floor(600 * mult), atk: Math.floor(30 * mult * MONSTER_DMG_MULT), def: 20, xp: Math.floor(200 * lvl * 0.30), gold: Math.floor(200 + lvl * 10) });
  }
  const chests = [];
  const cc = room === 'city' ? 0 : G.chestCount(floor, ancestral);
  // Baú nasce numa laje de chão, longe da entrada e da escada de saída.
  const exitT = room === 'city' ? null : G.mazeExitTile(floor, ancestral);
  const chestTiles = tiles.filter(t => !(t[0] === 11 && t[1] === 11) && !(exitT && t[0] === exitT[0] && t[1] === exitT[1]));
  for (let i = 0; i < cc; i++) { const tp = tilePos(chestTiles[Math.floor(Math.random() * chestTiles.length)]); chests.push({ id: room + '-c' + i, x: tp.x, y: tp.y, opened: false }); }
  const r = { monsters, chests };
  rooms.set(room, r);
  return r;
}
// O que o cliente recebe da sala: os monstros (vivos e mortos — o cliente
// filtra os vivos) e SÓ os baús ainda FECHADOS. Um baú já aberto que volta
// na lista ao re-entrar no andar fazia o Automático andar até ele e ficar
// parado lá para sempre: o servidor ignora abrir baú aberto (sem resposta),
// e o ramo do baú no Automático vem ANTES do ramo da escada — então o herói
// nunca subia de andar e parecia "travado no cantinho da sala".
// O estado interno (rooms) continua com todos os baús; só o envio filtra.
function publicRoom(room) {
  const r = roomMonsters(room);
  return { monsters: r.monsters, chests: r.chests.filter(c => !c.opened) };
}
function makeItem(hero, rarity) {
  const r = G.RARITIES[rarity];
  const slot = G.SLOTS[Math.floor(Math.random() * G.SLOTS.length)];
  const base = 5 + hero.floor * 2;
  // Arma específica da classe: Guerreiro ganha Espada, Arqueiro ganha
  // Arco, Mago ganha Cajado, Assassino ganha Adagas, Guardião ganha
  // Maça Sagrada — o nome já diz qual é ("Raro Arco da Torre").
  const it = { id: Date.now() + '-' + Math.random().toString(36).slice(2, 7), name: G.itemNameFor(hero, slot, rarity, 'da Torre'), slot, rarity, power: Math.floor(base * r.mult), plus: 0 };
  if (slot === 'Arma') { const w = G.weaponForClass(hero.className); it.weapon = w.type; it.weaponClass = hero.className; }
  return it;
}
function gainXp(hero, amount) {
  hero.xp += amount;
  let leveled = false;
  while (hero.xp >= G.xpForLevel(hero.level)) { hero.xp -= G.xpForLevel(hero.level); hero.level++; leveled = true; hero.maxHp += 8; hero.hp = hero.maxHp; hero.maxMp += 4; hero.mp = hero.maxMp; }
  return leveled;
}
io.use((socket, next) => { const u = userFromToken(socket.handshake.auth?.token); if (!u) return next(new Error('login')); if (banned.has(String(u).toLowerCase())) return next(new Error('banido')); socket.username = u; next(); });

// ---------- Comandos ADM (só 'sacola', checado no servidor) ----------
function onlineSock(target) { for (const [id, p] of online) if (p.username.toLowerCase() === String(target).toLowerCase()) return { id, p }; return null; }
// Acha um herói pelo NOME DO HERÓI ou pelo LOGIN da conta (case-insensitive).
// O ADM digita o nome que aparece no jogo (ex.: "SacoLa"), que nem sempre é
// igual ao login da conta — por isso os comandos ADM aceitam os dois.
async function resolveHero(target) {
  const low = String(target || '').toLowerCase();
  // Primeiro a CONTA (login) exata, depois o nome do herói: se duas contas
  // tiverem heróis com o mesmo nome (duplicado antigo), o ADM mandar
  // "sacola" tem que achar a CONTA sacola — e não o primeiro herói com
  // aquele nome que aparecer. Vale para jogadores online e no banco.
  for (const p of online.values())
    if (p.username.toLowerCase() === low)
      return { account: p.username, hero: p.hero };
  for (const p of online.values())
    if (String(p.hero.username || '').toLowerCase() === low)
      return { account: p.username, hero: p.hero };
  if (pool) {
    let r = await pool.query('SELECT a.username AS account, h.data FROM heroes h JOIN accounts a ON a.id=h.account_id WHERE lower(a.username)=$1 LIMIT 1', [low]);
    if (r.rows[0]) return { account: r.rows[0].account, hero: r.rows[0].data };
    r = await pool.query("SELECT a.username AS account, h.data FROM heroes h JOIN accounts a ON a.id=h.account_id WHERE lower(h.data->>'username')=$1 LIMIT 1", [low]);
    if (r.rows[0]) return { account: r.rows[0].account, hero: r.rows[0].data };
    return null;
  }
  for (const [acc, h] of mem.heroes)
    if (acc.toLowerCase() === low)
      return { account: acc, hero: h };
  for (const [acc, h] of mem.heroes)
    if (String(h.username || '').toLowerCase() === low)
      return { account: acc, hero: h };
  return null;
}
async function loadAnyHero(target) { const r = await resolveHero(target); return r ? r.hero : null; }
async function persistHero(target, hero) {
  // Salva pela CONTA (não pelo nome do herói) e avisa o jogador online.
  const r = await resolveHero(target);
  const account = r ? r.account : target;
  await saveHero(account, hero);
  const o = onlineSock(account);
  if (o) io.to(o.id).emit('hero', hero);
}
// Depois de trocar a classe ou o level de um jogador online, os outros
// jogadores da sala dele precisam ver o herói novo (sprite e level mudam).
function broadcastPlayerUpdate(account) {
  const o = onlineSock(account);
  if (!o) return;
  const h = o.p.hero;
  io.to(o.p.room).emit('playerJoin', { username: o.p.username, displayName: h.username || o.p.username, className: h.className, level: h.level, wing: h.wing, x: o.p.x, y: o.p.y });
}
async function banAccount(target) {
  const low = String(target).toLowerCase();
  banned.add(low);
  if (pool) { try { await pool.query('INSERT INTO banned(username) VALUES($1) ON CONFLICT DO NOTHING', [low]); } catch (e) { console.log('ban persist falhou:', e.message); } }
  const o = onlineSock(target);
  if (o) { io.to(o.id).emit('toast', 'Sua conta foi banida pelo ADM.'); io.to(o.id).disconnectSockets(true); }
}

io.on('connection', async (socket) => {
  const username = socket.username;
  let hero = await loadHero(username);
  if (!hero) {
    // NUNCA criar um herói sozinho aqui: antes, uma conta sem herói ganhava
    // na hora um herói com o NOME DO LOGIN (Guerreiro, Nv 1), sem passar
    // pela seleção de personagem e sem checar se o nome já existia — e
    // depois a seleção recusava ("Você já tem um herói"), então o nome
    // escolhido pelo jogador NUNCA entrava. Conta sem herói vai para a
    // seleção de personagem (o cliente mostra ela ao receber 'needCharacter').
    socket.emit('needCharacter');
    setTimeout(() => { try { socket.disconnect(true); } catch (e) {} }, 100);
    return;
  }
  // Se o herói salvo estiver dentro de uma parede (save antigo, de antes do
  // labirinto mudar), volta para a entrada do labirinto — NO SERVIDOR
  // também, não só no cliente (snapHeroToMaze): senão o servidor acha que
  // o herói está dentro da parede, os monstros andam até lá e nunca atacam,
  // e os ataques do cliente são ignorados (a distância é calculada da
  // posição errada) — o herói parecia travado e sem matar nada.
  if (hero.location !== 'city') {
    const spawnRoom = hero.location === 'ancestral' ? 'ancestral:' + (hero.ancestralFloor || 1) : 'tower:' + (hero.floor || 1);
    const mz0 = roomMaze(spawnRoom);
    if (mz0 && G.mazeHitsWall(mz0, hero.x, hero.y, 10)) { hero.x = G.MAZE_SPAWN.x; hero.y = G.MAZE_SPAWN.y; await saveHero(username, hero); }
  }
  const room = hero.location === 'city' ? 'city' : (hero.location === 'ancestral' ? 'ancestral:' + hero.ancestralFloor : 'tower:' + hero.floor);
  socket.join(room);
  const p = { username, hero, room, x: hero.x || 400, y: hero.y || 300, pvp: false };
  online.set(socket.id, p);
  socket.emit('init', { hero, room: publicRoom(room), players: [...online.values()].filter(x => x.room === room && x.username !== username).map(x => ({ username: x.username, displayName: x.hero.username || x.username, className: x.hero.className, level: x.hero.level, wing: x.hero.wing, x: x.x, y: x.y })) });
  socket.to(room).emit('playerJoin', { username, displayName: hero.username || username, className: hero.className, level: hero.level, wing: hero.wing, x: p.x, y: p.y });
  socket.on('move', (d) => {
    // Limites do mapa: cidade grande 1200x720, torre 800x480 (labirinto).
    const maxX = p.room === 'city' ? 1180 : 780, maxY = p.room === 'city' ? 700 : 460;
    let nx = Math.max(20, Math.min(maxX, d.x || p.x));
    let ny = Math.max(20, Math.min(maxY, d.y || p.y));
    // Anti-teleporte: no máximo 40 px por passo (o cliente anda ~1,6 px/quadro no começo, mais com Velocidade).
    // Um passo maior que a espessura da parede (40 px) atravessaria o labirinto.
    const mdx = nx - p.x, mdy = ny - p.y, md = Math.hypot(mdx, mdy);
    if (md > 40) { nx = p.x + mdx / md * 40; ny = p.y + mdy / md * 40; }
    // Colisão com as paredes do labirinto (só na torre; a cidade é aberta).
    // Eixo X e depois eixo Y, para o herói deslizar ao longo da parede.
    const maze = roomMaze(p.room);
    if (maze) {
      // Raio de colisão 10 (antes 13): corredor mais largo para andar.
      if (!G.mazeHitsWall(maze, nx, p.y, 10)) p.x = nx;
      if (!G.mazeHitsWall(maze, p.x, ny, 10)) p.y = ny;
    } else { p.x = nx; p.y = ny; }
    hero.x = p.x; hero.y = p.y; socket.to(room).emit('playerMove', { username, x: p.x, y: p.y });
  });
  socket.on('changeFloor', (d) => {
    const ancestral = !!d.ancestral;
    if (ancestral && (hero.ascensions || 0) < 15) return socket.emit('toast', 'Torre Ancestral precisa de 15 ascensões.');
    const floor = Math.max(1, Math.min(ancestral ? 100 : 1000, d.floor || 1));
    const curFloor = ancestral ? (hero.ancestralFloor || 1) : hero.floor;
    // Para AVANÇAR de andar é preciso matar TODOS os monstros do andar atual
    // (o Boss conta — ele é um dos monstros do andar). Voltar para um andar
    // já liberado continua livre.
    if (floor > curFloor) {
      const cur = rooms.get(p.room);
      const alive = cur ? cur.monsters.filter(m => m.hp > 0).length : 0;
      if (alive > 0) return socket.emit('toast', 'Derrote todos os monstros deste andar para avançar — ainda faltam ' + alive + '.');
    }
    if (!ancestral && floor > hero.maxFloor) return socket.emit('toast', 'Andar trancado. Passe o andar anterior.');
    socket.leave(p.room); p.room = ancestral ? 'ancestral:' + floor : 'tower:' + floor;
    if (ancestral) hero.ancestralFloor = floor; else { hero.floor = floor; hero.returnFloor = floor; }
    // Nasce na entrada do labirinto (laje de chão (11,11), embaixo no meio).
    hero.location = ancestral ? 'ancestral' : 'tower'; hero.x = G.MAZE_SPAWN.x; hero.y = G.MAZE_SPAWN.y; p.x = hero.x; p.y = hero.y;
    socket.join(p.room);
    socket.emit('floor', { hero, room: publicRoom(p.room) });
    socket.to(p.room).emit('playerJoin', { username, displayName: hero.username || username, className: hero.className, level: hero.level, wing: hero.wing, x: p.x, y: p.y });
  });
  socket.on('goCity', () => { socket.leave(p.room); p.room = 'city'; hero.location = 'city'; hero.x = 600; hero.y = 360; p.x = 600; p.y = 360; socket.join('city'); socket.emit('floor', { hero, room: publicRoom('city') }); });
  // Recompensa por matar um monstro (ouro, XP, drop, liberar próximo andar).
  // Usado pelo ataque normal e pelo splash das skills de área.
  function handleKill(mon) {
    const gold = mon.gold; hero.gold += gold;
    const leveled = gainXp(hero, mon.xp);
    // Materiais das Asas: Pena cai de monstro (12%), Núcleo do Boss.
    // (Chaos cai de baú, Essência também — ver 'openChest'.)
    if (!hero.materials) hero.materials = { pena: 0, nucleo: 0, chaos: 0, essencia: 0, joia: 0, artefato: 0 };
    if (Math.random() < 0.12) hero.materials.pena++;
    if (mon.boss) hero.materials.nucleo++;
    // Materiais das asas mais fortes: Joia cai de monstros/boss a partir do
    // andar 70, Artefato a partir do andar 80 (mais chance no andar 100+).
    // Diamantes 💎: boss sempre dá 3, monstro comum tem 2% de dar 1.
    if (hero.floor >= 70 && Math.random() < 0.10) hero.materials.joia++;
    if (mon.boss && hero.floor >= 70) hero.materials.joia++;
    if (hero.floor >= 80 && Math.random() < 0.06) hero.materials.artefato++;
    if (mon.boss && hero.floor >= 80) hero.materials.artefato++;
    if (hero.floor >= 100 && Math.random() < 0.08) hero.materials.artefato++;
    if (mon.boss) hero.diamonds = (hero.diamonds || 0) + 3; else if (Math.random() < 0.02) hero.diamonds = (hero.diamonds || 0) + 1;
    let drop = null;
    if (mon.boss || Math.random() < 0.10) { drop = makeItem(hero, mon.boss ? (Math.random() < 0.5 ? 'Lendário' : 'Épico') : G.rollRarity()); if (hero.inventory.length < 40) hero.inventory.push(drop); }
    // Andar limpo: matou TODOS os monstros do andar (o Boss conta) — o
    // próximo andar é liberado. O toast só sai uma vez por andar.
    const rr = roomMonsters(p.room);
    if (rr.monsters.every(x => x.hp <= 0)) {
      const isAnc = p.room.startsWith('ancestral:');
      if (isAnc) { if ((hero.maxAncestralFloor || 0) <= hero.ancestralFloor) hero.maxAncestralFloor = Math.max(hero.maxAncestralFloor || 0, Math.min(100, hero.ancestralFloor + 1)); }
      else if (hero.maxFloor <= hero.floor) { hero.maxFloor = Math.max(hero.maxFloor, Math.min(1000, hero.floor + 1)); socket.emit('toast', 'Andar ' + hero.floor + ' limpo! Andar ' + (hero.floor + 1) + ' liberado — ' + G.floorName(hero.floor + 1) + '.'); }
    }
    io.to(p.room).emit('killed', { monsterId: mon.id, gold, drop, by: username });
    if (leveled) io.to(p.room).emit('levelUp', { username, name: hero.username });
    saveHero(username, hero); socket.emit('hero', hero);
  }
  socket.on('attack', (d) => {
    // Herói caindo (golpe fatal): não ataca mais até voltar à cidade.
    if (hero._dying) return;
    const r = roomMonsters(p.room); const m = r.monsters.find(x => x.id === d.monsterId && x.hp > 0);
    if (!m) return;
    const dist = Math.hypot(m.x - p.x, m.y - p.y); if (dist > 120) return;
    // PAREDE É BARREIRA: sem linha de visão, não há ataque — nem corpo
    // a corpo, nem flecha, nem magia, nem skill, nem tiro automático.
    // O herói precisa andar (o Automático usa BFS) até o mesmo corredor
    // do monstro para atacar. Vale também para o Boss.
    const mz = roomMaze(p.room);
    if (mz && !G.mazeHasLineOfSight(mz, p.x, p.y, m.x, m.y)) return;
    const up = hero.upgrades || {};
    // Ataque base da classe (Guerreiro: atk 12, menor dano) entra no dano.
    const bAtk = hero.baseAtk ?? G.CLASSES[hero.className]?.atk ?? 16;
    // Skills da classe (Magias): +dano / +defesa — valem em todo ataque,
    // inclusive no Automático, porque o ataque passa sempre por aqui.
    const sb = G.skillBonus(hero);
    // Bônus da asa equipada: +% de dano no ataque.
    const wb = G.wingBonus(hero);
    // Dano da ARMA equipada: 15% da pontuação da arma (G.itemDmg) entra
    // no dano por golpe, depois dos bônus de skill/asa e antes da defesa
    // do monstro. Arma melhor = dano maior de verdade — é o número que
    // a comparação do item mostra ("+3 de dano por golpe").
    const wDmg = G.itemDmg((hero.equipment || {}).Arma);
    const dmg = Math.max(1, Math.floor((10 + (bAtk - 16) * 0.5 + (up['Força'] || 0) * 2 + hero.level * 2) * (1 + (hero.skills?.magias || 0) * 0.12 + sb.dmgPct + wb.dmgPct) + wDmg - m.def * 0.5));
    // CUSTO DE MP DA SKILL EM TEMPO REAL: cada golpe usa a skill da classe
    // e gasta 3 de MP — a barra de MP cai na hora. O custo é cobrado no
    // máximo 1x a cada 600 ms (o cliente manda 'attack' a cada quadro, sem
    // isso o MP zerava em 1 s); a velocidade do ataque NÃO muda, só o MP.
    const nowAtk = Date.now();
    if (!p._lastMpCost || nowAtk - p._lastMpCost >= 600) {
      p._lastMpCost = nowAtk;
      hero.mp = Math.max(0, (hero.mp || 0) - 3);
      socket.emit('hero', hero);
    }
    m.hp -= dmg;
    io.to(p.room).emit('hit', { monsterId: m.id, hp: Math.max(0, m.hp), dmg, by: username });
    if (m.hp <= 0) handleKill(m);
    // Splash das skills de área (Chuva de Flechas, Meteoro, Explosão Arcana,
    // Lâminas Sombrias): acerta os monstros próximos ao alvo.
    if (sb.areaLvl > 0) {
      const splash = Math.max(1, Math.floor(dmg * 0.3 * Math.min(sb.areaLvl, 5)));
      for (const o of [...r.monsters]) {
        if (o.id === m.id || o.hp <= 0) continue;
        if (Math.hypot(o.x - m.x, o.y - m.y) > 120) continue;
        // O respingo da skill de área também não atravessa parede.
        if (mz && !G.mazeHasLineOfSight(mz, p.x, p.y, o.x, o.y)) continue;
        o.hp -= splash;
        io.to(p.room).emit('hit', { monsterId: o.id, hp: Math.max(0, o.hp), dmg: splash, by: username });
        if (o.hp <= 0) handleKill(o);
      }
    }
  });
  // Abrir o baú: precisa estar perto dele (o cliente só manda quando encosta).
  // Dá ouro + 1 item aleatório pela sorte (raridade sorteada, mais forte
  // com o andar, igual aos drops). O loot vai no evento 'chestLoot' só para
  // quem abriu — o cliente mostra o painel em grade com a imagem, a cor,
  // a raridade, o slot e os status do item.
  socket.on('openChest', (d) => { const r = roomMonsters(p.room); const c = r.chests.find(x => x.id === d.chestId && !x.opened); if (!c) return; if (Math.hypot(c.x - p.x, c.y - p.y) > 70) return socket.emit('toast', 'Chegue mais perto do baú para abrir.'); c.opened = true; const gold = 50 + hero.floor * 10; hero.gold += gold; let item = null, full = false; if ((hero.inventory || []).length >= 40) full = true; else { item = makeItem(hero, G.rollRarity()); hero.inventory.push(item); } if (!hero.materials) hero.materials = { pena: 0, nucleo: 0, chaos: 0, essencia: 0, joia: 0, artefato: 0 }; hero.materials.chaos++; if (Math.random() < 0.25) hero.materials.essencia++; if (hero.floor >= 70) hero.diamonds = (hero.diamonds || 0) + 1; if (hero.floor >= 100) hero.diamonds = (hero.diamonds || 0) + 1; io.to(p.room).emit('chestOpened', { chestId: c.id, by: username }); socket.emit('hero', hero); socket.emit('chestLoot', { gold, item, full, materials: hero.materials }); });
  socket.on('chat', (d) => {
    const msg = { from: hero.username || username, text: String(d.text || '').slice(0, 200), channel: d.channel || 'global', to: d.to || null, at: Date.now(), isAdmin: isAdmin(username) };
    if (msg.channel === 'private' && msg.to) { for (const [id, q] of online) if (q.username === msg.to) io.to(id).emit('chat', msg); socket.emit('chat', msg); }
    else if (msg.channel === 'guild') { for (const [id, q] of online) if (q.hero.guild === hero.guild) io.to(id).emit('chat', msg); }
    else io.emit('chat', msg);
  });
  socket.on('pvp', (d) => { p.pvp = !!d.on; io.to(p.room).emit('pvp', { username, on: p.pvp }); });
  socket.on('trade', (d) => { const target = [...online.values()].find(x => x.username === d.to); if (!target) return socket.emit('toast', 'Jogador offline.'); io.to([...online.entries()].find(([_, x]) => x.username === d.to)[0]).emit('tradeOffer', { from: username, itemId: d.itemId, gold: d.gold || 0 }); });
  socket.on('buyShop', async (d) => {
    const COST = { Normal: 100, Incomum: 300, Raro: 800, 'Épico': 2500, 'Lendário': 8000, 'Mítico': 20000, Divino: 50000 };
    const rarity = COST[d.rarity] ? d.rarity : 'Raro';
    const cost = COST[rarity];
    if (hero.gold < cost) return socket.emit('toast', 'Ouro insuficiente: ' + rarity + ' custa ' + cost + ' de ouro.');
    if ((hero.inventory || []).length >= 40) return socket.emit('toast', 'Mochila cheia (40).');
    const slot = G.SLOTS.includes(d.slot) ? d.slot : G.SLOTS[Math.floor(Math.random() * G.SLOTS.length)];
    hero.gold -= cost;
    const item = { id: 'loja-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7), name: G.itemNameFor(hero, slot, rarity, 'da Loja'), slot, rarity, power: Math.floor((5 + hero.floor * 2) * G.RARITIES[rarity].mult), plus: 0 };
    if (slot === 'Arma') { const w = G.weaponForClass(hero.className); item.weapon = w.type; item.weaponClass = hero.className; }
    hero.inventory.push(item);
    await saveHero(username, hero); socket.emit('hero', hero);
    socket.emit('toast', 'Comprou ' + item.name + ' por ' + cost + ' de ouro!');
  });
  // ---------- Asas — liberam com 7 ascensões ----------
  // Criar: gasta os materiais + Zen (ouro) e rola a % de sucesso do print;
  // se falhar, os materiais se perdem. Criou com sucesso, já equipa.
  function applyWing(hero, key) {
    // Troca a asa equipada: tira o bônus de vida/mana da asa antiga e soma o da nova.
    if (hero.wing) { const ob = G.wingBonus(hero); hero.maxHp = Math.max(1, hero.maxHp - ob.hp); hero.maxMp = Math.max(1, hero.maxMp - ob.mp); hero.hp = Math.min(hero.hp, hero.maxHp); hero.mp = Math.min(hero.mp, hero.maxMp); }
    hero.wing = key;
    if (!hero.wingLevels) hero.wingLevels = {};
    if (!hero.wingLevels[key]) hero.wingLevels[key] = 1;
    const nb = G.wingBonus(hero); hero.maxHp += nb.hp; hero.maxMp += nb.mp; hero.hp += nb.hp; hero.mp += nb.mp;
  }
  socket.on('createWing', (d) => {
    const w = G.WINGS.find(x => x.key === (d.key || ''));
    if (!w) return socket.emit('toast', 'Asa desconhecida.');
    if ((hero.ascensions || 0) < 7) return socket.emit('toast', 'Asas liberam com 7 ascensões. Fale com Seraphina para ascender.');
    if (hero.level < w.level) return socket.emit('toast', w.name + ' precisa do nível ' + w.level + ' (você está no ' + hero.level + ').');
    if ((hero.wings || []).includes(w.key)) return socket.emit('toast', 'Você já criou a ' + w.name + '.');
    // Asas MÍTICAS: são COMPRADAS com diamantes 💎 (sem materiais, sem
    // rolagem de sucesso — comprou, criou e já equipa).
    if (w.rarity === 'Mítico') {
      const price = w.diamondPrice || 0;
      if ((hero.diamonds || 0) < price) return socket.emit('toast', 'Faltam diamantes 💎 para a ' + w.name + ' (' + (hero.diamonds || 0) + '/' + price + '). Diamantes caem de Boss e de baús a partir do andar 70.');
      hero.diamonds -= price;
      if (!hero.wings) hero.wings = [];
      hero.wings.push(w.key); applyWing(hero, w.key);
      saveHero(username, hero); socket.emit('hero', hero);
      return socket.emit('toast', '✨ ' + w.name + ' comprada com ' + price + ' diamantes 💎! Ela já está equipada.');
    }
    if (!hero.materials) hero.materials = { pena: 0, nucleo: 0, chaos: 0, essencia: 0, joia: 0, artefato: 0 };
    for (const [mk, label] of G.WING_MATS) {
      const need = w.cost[mk] || 0;
      const have = mk === 'zen' ? hero.gold : (hero.materials[mk] || 0);
      if (have < need) return socket.emit('toast', 'Falta material: ' + label + ' (' + have + '/' + need + ').');
    }
    for (const [mk] of G.WING_MATS) { const need = w.cost[mk] || 0; if (mk === 'zen') hero.gold -= need; else hero.materials[mk] -= need; }
    if (Math.random() < w.chance) {
      if (!hero.wings) hero.wings = [];
      hero.wings.push(w.key); applyWing(hero, w.key);
      saveHero(username, hero); socket.emit('hero', hero);
      socket.emit('toast', '✨ ' + w.name + ' criada com sucesso! Ela já está equipada.');
    } else {
      saveHero(username, hero); socket.emit('hero', hero);
      socket.emit('toast', '💥 A criação da ' + w.name + ' falhou (' + Math.round(w.chance * 100) + '% de sucesso). Os materiais foram perdidos.');
    }
  });
  socket.on('equipWing', (d) => {
    const w = G.WINGS.find(x => x.key === (d.key || ''));
    if (!w) return socket.emit('toast', 'Asa desconhecida.');
    if (!(hero.wings || []).includes(w.key)) return socket.emit('toast', 'Você ainda não criou a ' + w.name + '.');
    if (hero.wing === w.key) return socket.emit('toast', 'A ' + w.name + ' já está equipada.');
    applyWing(hero, w.key); saveHero(username, hero); socket.emit('hero', hero);
    socket.emit('toast', 'Asa equipada: ' + w.name + '.');
  });
  socket.on('upgradeWing', () => {
    if (!hero.wing) return socket.emit('toast', 'Equipe uma asa primeiro.');
    const lvl = ((hero.wingLevels || {})[hero.wing] || 1);
    const cost = G.wingUpgradeCost(lvl);
    if (hero.gold < cost) return socket.emit('toast', 'Ouro insuficiente para melhorar a asa (precisa de ' + cost + ').');
    hero.gold -= cost;
    const ob = G.wingBonus(hero); hero.maxHp -= ob.hp; hero.maxMp -= ob.mp;
    hero.wingLevels[hero.wing] = lvl + 1;
    const nb = G.wingBonus(hero); hero.maxHp += nb.hp; hero.maxMp += nb.mp;
    hero.hp = Math.min(hero.maxHp, hero.hp + (nb.hp - ob.hp)); hero.mp = Math.min(hero.maxMp, hero.mp + (nb.mp - ob.mp));
    saveHero(username, hero); socket.emit('hero', hero);
    socket.emit('toast', 'Asa melhorada para o nível ' + (lvl + 1) + '! Bônus maiores.');
  });
  socket.on('save', async (d) => {
    if (!d.hero) return;
    // Barreira de nome ANTES de tocar no herói da sessão: o cliente manda
    // o objeto inteiro do herói a cada 2 s — se a tela ainda tem o herói
    // VELHO de outra conta (trocou de login sem sair direito), salvar por
    // cima trocaria o herói desta conta pelo da outra. Nome de outra conta
    // é recusado e o cliente recebe de volta o herói certo desta conta.
    const inName = String(d.hero.username || '').toLowerCase();
    const stored = await loadHero(username);
    const stName = stored ? String(stored.username || '').toLowerCase() : '';
    if (inName && (!stored || inName !== stName)) {
      const owner = await heroNameOwner(d.hero.username);
      if (owner && owner.toLowerCase() !== username.toLowerCase()) {
        socket.emit('toast', 'Esse nome de personagem já existe em outra conta. Seu herói não foi alterado.');
        if (stored) socket.emit('hero', stored);
        return;
      }
      // Nome diferente do guardado mas livre (ex.: save velho do cliente
      // com o nome antigo, logo depois de o ADM renomear o herói): um save
      // comum NUNCA muda o nome — devolve o herói certo e não toca em nada.
      if (stored && inName !== stName) {
        socket.emit('hero', stored);
        return;
      }
    }
    // O SERVIDOR MANDA NO HP/MP: o cliente manda o herói inteiro a cada 2 s
    // e o HP dele na tela estava sempre cheio — o save apagava o dano que o
    // monstro tinha dado no servidor e a barra nunca caía. O HP/MP do
    // servidor (dano do monstro, regen, custo de MP) nunca é sobrescrito
    // pelo save do cliente — guarda antes de copiar o save por cima.
    const srvHp = hero.hp, srvMp = hero.mp, srvDying = hero._dying;
    Object.assign(hero, d.hero, { account: username });
    hero.hp = srvHp; hero.mp = srvMp; if (srvDying) hero._dying = true;
    if (!hero.username) hero.username = username;
    if (!await saveHero(username, hero) && stored) socket.emit('hero', stored);
  });
  socket.on('buyUpgrade', (d) => {
    const cost = G.upgradeCost(d.kind, d.name, (hero.upgrades[d.name] || hero.skills?.[d.name] || 0));
    if (hero.gold < cost) return socket.emit('toast', 'Ouro insuficiente.');
    hero.gold -= cost;
    if (d.kind === 'attr') hero.upgrades[d.name] = (hero.upgrades[d.name] || 0) + 1;
    else hero.skills[d.name] = (hero.skills[d.name] || 0) + 1;
    saveHero(username, hero); socket.emit('hero', hero);
  });
  socket.on('ascend', async () => {
    if (hero.level < 200) return socket.emit('toast', 'Precisa do nível 200 para ascender. Fale com Seraphina na cidade.');
    hero.ascensions++; hero.level = 1; hero.xp = 0;
    if (hero.ascensions >= 6) hero.zodiacPoints++;
    saveHero(username, hero); socket.emit('hero', hero); socket.emit('toast', 'Ascensão ' + hero.ascensions + ' feita com Seraphina!');
  });
  socket.on('admin', async (d) => {
    if (!isAdmin(username)) return socket.emit('toast', 'Sem permissão de ADM.');
    const cmd = d.cmd, target = String(d.target || username).trim();
    try {
      if (cmd === 'getHero') {
        const h = await loadAnyHero(target);
        if (!h) return socket.emit('toast', 'Jogador não encontrado: ' + target);
        return socket.emit('adminHero', { target, hero: h });
      }
      if (cmd === 'createItem' || cmd === 'giveItem') {
        const rarity = G.RARITIES[d.rarity] ? d.rarity : 'Raro';
        const slot = G.SLOTS.includes(d.slot) ? d.slot : 'Arma';
        const power = Math.max(1, Math.min(100000, parseInt(d.power, 10) || 50));
        const h = await loadAnyHero(target);
        if (!h) return socket.emit('toast', 'Jogador não encontrado: ' + target);
        if ((h.inventory || []).length >= 40) return socket.emit('toast', 'Mochila de ' + target + ' cheia (40).');
        const item = { id: 'adm-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7), name: G.itemNameFor(h, slot, rarity, 'ADM'), slot, rarity, power, plus: 0 };
        if (slot === 'Arma') { const w = G.weaponForClass(h.className); item.weapon = w.type; item.weaponClass = h.className; }
        h.inventory.push(item); await persistHero(target, h);
        return socket.emit('adminResult', { ok: true, msg: 'Item ' + item.name + ' (poder ' + power + ') dado para ' + target + '.' });
      }
      if (cmd === 'giveGold' || cmd === 'giveGems') {
        const amount = Math.max(1, Math.min(1000000000, parseInt(d.amount, 10) || 0));
        if (!amount) return socket.emit('toast', 'Quantidade inválida.');
        const h = await loadAnyHero(target);
        if (!h) return socket.emit('toast', 'Jogador não encontrado: ' + target);
        if (cmd === 'giveGold') h.gold = (h.gold || 0) + amount; else h.diamonds = (h.diamonds || 0) + amount; // 'Dar diamantes' dá diamantes de verdade (usados nas asas Míticas)
        await persistHero(target, h);
        return socket.emit('adminResult', { ok: true, msg: (cmd === 'giveGold' ? amount + ' de ouro' : amount + ' diamantes 💎') + ' dados para ' + target + '.' });
      }
      if (cmd === 'removeItem') {
        const h = await loadAnyHero(target);
        if (!h) return socket.emit('toast', 'Jogador não encontrado: ' + target);
        const before = (h.inventory || []).length;
        h.inventory = (h.inventory || []).filter(x => x.id !== d.itemId);
        if (h.inventory.length === before) return socket.emit('toast', 'Item não encontrado na mochila de ' + target + '.');
        await persistHero(target, h);
        return socket.emit('adminResult', { ok: true, msg: 'Item removido de ' + target + '.' });
      }
      if (cmd === 'changeClass') {
        // Trocar de classe (só ADM): vale para o próprio herói ou outro
        // jogador. Aplica na hora: sprite, base de ataque/defesa, HP/MP
        // máximos e a lista de skills (Magias) passam a ser da nova classe.
        const className = String(d.className || '').trim();
        if (!G.CLASSES[className]) return socket.emit('toast', 'Classe inválida. Escolha Guerreiro, Arqueiro, Mago, Assassino ou Guardião.');
        const r = await resolveHero(target);
        if (!r) return socket.emit('toast', 'Jogador não encontrado: ' + target);
        const oldClass = r.hero.className;
        G.applyClassStats(r.hero, className);
        await persistHero(r.account, r.hero);
        broadcastPlayerUpdate(r.account);
        return socket.emit('adminResult', { ok: true, msg: r.hero.username + ' agora é ' + className + ' (antes era ' + oldClass + '). Sprite, ataque, defesa e skills atualizados.' });
      }
      if (cmd === 'setLevel') {
        // Dar ou tirar level (só ADM): para o próprio herói ou outro jogador.
        // Aceita level absoluto (d.level) ou delta (d.delta, + ou -).
        // Level 1 a 200, nunca abaixo de 1. Atualiza XP, HP/MP máximos e poder.
        const r = await resolveHero(target);
        if (!r) return socket.emit('toast', 'Jogador não encontrado: ' + target);
        const before = r.hero.level;
        const next = (d.delta !== undefined && d.delta !== null && d.delta !== '')
          ? before + parseInt(d.delta, 10)
          : parseInt(d.level, 10);
        if (!next && next !== 0) return socket.emit('toast', 'Digite o level.');
        const n = G.setHeroLevel(r.hero, next);
        await persistHero(r.account, r.hero);
        broadcastPlayerUpdate(r.account);
        return socket.emit('adminResult', { ok: true, msg: r.hero.username + ' agora é Nível ' + n + ' (antes Nv ' + before + ').' });
      }
      if (cmd === 'renameHero') {
        // Renomear personagem (só ADM): para o próprio herói ou outro
        // jogador. Nome de 5 a 16 letras, único em todas as contas
        // (case-insensitive) — a barreira anti-duplicata vale aqui também.
        // Atualiza HUD, ranking, chat e lista de jogadores na hora, e o
        // nome novo fica salvo (o save comum não pode desfazer a renomeação).
        const newName = String(d.newName || '').trim();
        if (newName.length < 5 || newName.length > 16) return socket.emit('toast', 'O novo nome precisa ter de 5 a 16 letras.');
        const r = await resolveHero(target);
        if (!r) return socket.emit('toast', 'Jogador não encontrado: ' + target);
        const oldName = r.hero.username;
        if (oldName === newName) return socket.emit('toast', 'O nome já é ' + oldName + '.');
        const owner = await heroNameOwner(newName);
        if (owner && owner.toLowerCase() !== String(r.account).toLowerCase()) return socket.emit('toast', 'Esse nome de personagem já existe em outra conta.');
        r.hero.username = newName;
        if (!await saveHero(r.account, r.hero, { allowRename: true })) return socket.emit('toast', 'Esse nome de personagem já existe em outra conta.');
        const o = onlineSock(r.account);
        if (o) io.to(o.id).emit('hero', r.hero);
        broadcastPlayerUpdate(r.account);
        return socket.emit('adminResult', { ok: true, msg: oldName + ' agora se chama ' + newName + '.' });
      }
      if (cmd === 'ban') {
        if (isAdmin(target)) return socket.emit('toast', 'Não dá para banir o ADM.');
        await banAccount(target);
        return socket.emit('adminResult', { ok: true, msg: 'Conta ' + target + ' banida.' });
      }
      if (cmd === 'resetServer') {
        if (!d.confirm) return socket.emit('toast', 'Confirme o reset do servidor.');
        serverResetAt = Date.now();
        rooms.clear();
        for (const [id, p] of online) {
          p.hero.floor = 1; p.hero.returnFloor = 1; p.hero.ancestralFloor = 0;
          p.hero.location = 'city'; p.hero.x = 600; p.hero.y = 360; p.x = 600; p.y = 360; p.room = 'city';
          p.hero.hp = p.hero.maxHp; p.hero.mp = p.hero.maxMp;
          await saveHero(p.username, p.hero);
          io.to(id).emit('floor', { hero: p.hero, room: publicRoom('city') });
          io.to(id).emit('hero', p.hero);
        }
        io.emit('chat', { from: 'Sistema', text: '⚠️ Servidor reiniciado pelo ADM: todos voltaram para a cidade (andar 1).', channel: 'global', to: null, at: Date.now(), isAdmin: false });
        return socket.emit('adminResult', { ok: true, msg: 'Servidor resetado: heróis online voltaram ao andar 1 / cidade. O banco NÃO foi apagado.' });
      }
      return socket.emit('toast', 'Comando ADM desconhecido.');
    } catch (e) { console.log('admin erro:', e.message); socket.emit('toast', 'Erro no comando ADM.'); }
  });
  socket.on('disconnect', async () => { online.delete(socket.id); socket.to(room).emit('playerLeave', { username }); await saveHero(username, hero); });
});
// Auto-save a cada 2s + ranking a cada 5s
setInterval(async () => { for (const p of online.values()) await saveHero(p.username, p.hero); }, 2000);
setInterval(async () => { io.emit('ranking', await computeRanking()); }, 5000);
// Monstros atacam a cada 1s (servidor valida o combate)
setInterval(() => {
  for (const [roomName, r] of rooms) {
    for (const m of r.monsters) {
      if (m.hp <= 0) continue;
      const players = [...online.values()].filter(p => p.room === roomName);
      if (!players.length) continue;
      const target = players[0];
      const dist = Math.hypot(m.x - target.x, m.y - target.y);
      // O monstro também NÃO ataca através da parede: sem linha de visão
      // ele continua andando atrás do herói (e desliza ao longo da parede)
      // em vez de dar dano do outro lado do muro.
      const mz = roomMaze(roomName);
      const los = !mz || G.mazeHasLineOfSight(mz, m.x, m.y, target.x, target.y);
      if (dist > 90 || !los) {
        // Monstros também respeitam as paredes do labirinto (eixo X, depois Y).
        // E avisam o cliente que andaram (monsterMove) — senão o monstro
        // ficava parado na tela até chegar perto do herói, e a direção dele
        // (para onde ele olha) nunca mudava.
        // Monstros andam na velocidade normal: MONSTER_SPEED px por tick.
        const ox = m.x, oy = m.y;
        const nx = m.x + Math.sign(target.x - m.x) * MONSTER_SPEED, ny = m.y + Math.sign(target.y - m.y) * MONSTER_SPEED;
        if (!mz || !G.mazeHitsWall(mz, nx, m.y, 10)) m.x = nx;
        if (!mz || !G.mazeHitsWall(mz, m.x, ny, 10)) m.y = ny;
        if (m.x !== ox || m.y !== oy) io.to(roomName).emit('monsterMove', { id: m.id, x: m.x, y: m.y });
      }
      else {
        const hero = target.hero;
        // Herói já caindo (golpe fatal): não leva mais golpe até voltar à cidade.
        if (hero._dying) continue;
        const bDef = hero.baseDef ?? G.CLASSES[hero.className]?.def ?? 10;
        // Defesa das skills da classe (Defesa Absoluta, Muralha Sagrada, Proteção Divina) + da asa equipada.
        const def = 5 + (hero.upgrades?.Defesa || 0) * 2 + (bDef - 10) * 0.5 + (G.skillBonus(hero).def || 0) + (G.wingBonus(hero).def || 0);
        const dmg = Math.max(1, Math.floor(m.atk - def * 0.4));
        hero.hp = Math.max(0, hero.hp - dmg);
        const sid = [...online.entries()].find(([_, q]) => q === target)?.[0];
        // MORTE ANTES da regeneração — era o bug do Magno: a regen de +1 HP/s
        // curava o herói de 0 para 1 HP no MESMO tick do golpe, então ele
        // ficava preso com 1 HP e nunca morria (e o monstro "não dava dano").
        // O dano já era real (ex.: ~40 por golpe no andar 1); era a regen
        // que cancelava o golpe mortal.
        // MORTE EM TEMPO REAL: o golpe fatal NÃO volta para a cidade na hora.
        // Primeiro o cliente vê o golpe (HP 0, sangue, animação de morte e a
        // mensagem "Você morreu") e SÓ DEPOIS de 3 s o herói volta para a
        // cidade com HP/MP cheios. O cliente desliga o Automático ao morrer
        // (ver client.js), para não voltar à cidade e entrar na torre de
        // novo sozinho, morrendo em loop.
        // Antes ele morria "com HP cheio" porque a volta era instantânea e
        // a animação de morte nunca chegava a aparecer. O andar salvo
        // (returnFloor) e o mapa clareado (hero.cleared) NÃO mudam — ao
        // entrar no portal de novo ele volta direto para o andar onde estava,
        // com o mapa aberto como estava.
        if (hero.hp <= 0) {
          hero._dying = true;
          if (sid) {
            io.to(sid).emit('heroHit', { dmg, hp: 0, maxHp: hero.maxHp, mp: hero.mp, maxMp: hero.maxMp, monsterId: m.id, monsterName: m.name, dying: true });
            io.to(sid).emit('hero', hero);
          }
          io.to(roomName).emit('monsterMove', { id: m.id, x: m.x, y: m.y });
          setTimeout(() => {
            if (!sid || !online.has(sid) || !hero._dying) return;
            delete hero._dying;
            hero.hp = hero.maxHp; hero.mp = hero.maxMp;
            hero.location = 'city'; hero.x = 600; hero.y = 360;
            const oldRoom = target.room;
            target.room = 'city'; target.x = 600; target.y = 360;
            const sock = io.sockets.sockets.get(sid);
            if (sock) { sock.leave(oldRoom); sock.join('city'); }
            saveHero(target.username, hero);
            io.to(sid).emit('died', { username: target.username });
            io.to(sid).emit('floor', { hero, room: publicRoom('city') });
            io.to(oldRoom).emit('playerLeave', { username: target.username });
          }, 3000);
          continue;
        }
        // Regeneração automática de HP/MP quando cai (só se continua vivo).
        hero.hp = Math.min(hero.maxHp, hero.hp + 1 + (hero.skills?.regenHp || 0));
        hero.mp = Math.min(hero.maxMp, hero.mp + 3 + (hero.skills?.regenMp || 0));
        // DANO EM TEMPO REAL: antes o servidor tirava o HP e NÃO AVISAVA o
        // cliente — a barra do herói só mudava num 'hero' esporádico, e o
        // save de 2 s do cliente (com HP cheio) apagava o dano no servidor.
        // Agora cada golpe avisa a vítima na hora (heroHit: número do dano,
        // HP/MP novos) e manda o herói atualizado — a barra cai golpe a golpe.
        if (sid) {
          io.to(sid).emit('heroHit', { dmg, hp: hero.hp, maxHp: hero.maxHp, mp: hero.mp, maxMp: hero.maxMp, monsterId: m.id, monsterName: m.name });
          io.to(sid).emit('hero', hero);
        }
        io.to(roomName).emit('monsterMove', { id: m.id, x: m.x, y: m.y });
      }
    }
  }
}, 1000);

dbInit().then(() => server.listen(PORT, () => console.log('A Torre dos Mil Andares online na porta ' + PORT + ' | banco: ' + (pool ? 'Postgres' : 'memória'))));
// Se o Neon falhar na inicialização (ex.: banco ainda acordando), o servidor
// caía para memória e NENHUMA conta do Neon entrava — login sempre 401.
// Retenta a conexão a cada 60 s até o Postgres voltar.
setInterval(() => { if (!pool && process.env.DATABASE_URL) { console.log('Tentando reconectar ao Postgres...'); dbInit(); } }, 60000);
