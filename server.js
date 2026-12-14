// A Torre dos Mil Andares — servidor Node.js + Express + Socket.IO + PostgreSQL.
// Banco: DATABASE_URL (Neon). Sem DATABASE_URL, usa memória (para teste local).
// NUNCA coloque senha ou segredo neste arquivo. Tudo vem de variável de ambiente.
const express = require('express');
const http = require('http');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { Server } = require('socket.io');
const G = require('./src/game');

const PORT = process.env.PORT || 10000;
const SECRET = process.env.SESSION_SECRET || 'torre-dev-secret-troque-no-render';
const app = express();
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// ---------- Banco (Postgres ou memória) ----------
let pool = null;
if (process.env.DATABASE_URL) {
  try {
    const { Pool } = require('pg');
    pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
  } catch (e) { console.log('pg indisponível, usando memória:', e.message); }
}
const mem = { accounts: new Map(), heroes: new Map(), guilds: new Map(), trades: new Map() };
async function dbInit() {
  if (!pool) return;
  try {
    await pool.query(`CREATE TABLE IF NOT EXISTS accounts (id SERIAL PRIMARY KEY, username TEXT UNIQUE NOT NULL, passhash TEXT NOT NULL, created_at TIMESTAMPTZ DEFAULT NOW());
    CREATE TABLE IF NOT EXISTS heroes (account_id INT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE, data JSONB NOT NULL, updated_at TIMESTAMPTZ DEFAULT NOW());
    CREATE TABLE IF NOT EXISTS guilds (id SERIAL PRIMARY KEY, name TEXT UNIQUE NOT NULL, leader TEXT NOT NULL, members JSONB NOT NULL DEFAULT '[]', power INT NOT NULL DEFAULT 0);`);
    console.log('Postgres pronto');
  } catch (e) { console.log('Postgres falhou, usando memória:', e.message); pool = null; }
}
async function loadHero(username) {
  if (pool) { const r = await pool.query('SELECT h.data FROM heroes h JOIN accounts a ON a.id=h.account_id WHERE a.username=$1', [username]); return r.rows[0]?.data || null; }
  return mem.heroes.get(username) || null;
}
async function saveHero(username, hero) {
  hero.title = G.floorTitle(hero.floor);
  if (pool) {
    const a = await pool.query('SELECT id FROM accounts WHERE username=$1', [username]);
    if (a.rows[0]) await pool.query('INSERT INTO heroes(account_id,data) VALUES($1,$2) ON CONFLICT(account_id) DO UPDATE SET data=$2, updated_at=NOW()', [a.rows[0].id, hero]);
  } else mem.heroes.set(username, hero);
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
  if (pool) { const r = await pool.query('SELECT * FROM accounts WHERE username=$1', [username]); return r.rows[0] || null; }
  return mem.accounts.get(username) || null;
}
app.post('/api/register', async (req, res) => {
  const { username, password, className } = req.body || {};
  if (!username || !password || password.length < 4) return res.status(400).json({ error: 'Usuário e senha (mín. 4) obrigatórios.' });
  if (!G.CLASSES[className]) return res.status(400).json({ error: 'Classe inválida.' });
  if (await findAccount(username)) return res.status(400).json({ error: 'Esse usuário já existe.' });
  const hash = await bcrypt.hash(password, 10);
  if (pool) { const a = await pool.query('INSERT INTO accounts(username,passhash) VALUES($1,$2) RETURNING id', [username, hash]); await pool.query('INSERT INTO heroes(account_id,data) VALUES($1,$2)', [a.rows[0].id, G.newHero(username, className)]); }
  else { mem.accounts.set(username, { username, passhash: hash }); mem.heroes.set(username, G.newHero(username, className)); }
  res.json({ token: tokenFor(username), hero: await loadHero(username) });
});
app.post('/api/login', async (req, res) => {
  const { username, password } = req.body || {};
  const acc = await findAccount(username);
  if (!acc || !(await bcrypt.compare(password, acc.passhash))) return res.status(401).json({ error: 'Usuário ou senha errados.' });
  let hero = await loadHero(username);
  if (!hero) { hero = G.newHero(username, 'Guerreiro'); await saveHero(username, hero); }
  res.json({ token: tokenFor(username), hero });
});
function authMw(req, res, next) { const u = userFromToken(req.headers.authorization?.replace('Bearer ', '')); if (!u) return res.status(401).json({ error: 'Não logado.' }); req.user = u; next(); }
app.get('/api/hero', authMw, async (req, res) => res.json({ hero: await loadHero(req.user) }));
app.post('/api/save', authMw, async (req, res) => { const hero = req.body?.hero; if (!hero) return res.status(400).json({ error: 'Sem herói.' }); hero.username = req.user; await saveHero(req.user, hero); res.json({ ok: true }); });
app.get('/api/ranking', async (req, res) => res.json({ ranking: await computeRanking() }));
app.get('/api/health', (req, res) => res.json({ ok: true, db: pool ? 'postgres' : 'memoria', players: online.size }));
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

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
function roomMonsters(room) {
  if (rooms.has(room)) return rooms.get(room);
  const ancestral = room.startsWith('ancestral:');
  const floor = parseInt(room.split(':')[1] || '1', 10);
  const type = G.monsterTypeForFloor(floor);
  const monsters = [];
  const n = room === 'city' ? 0 : 6;
  for (let i = 0; i < n; i++) {
    const lvl = ancestral ? 206 + floor * 7 + i : G.monsterLevel(floor, i);
    const mult = ancestral ? 6 + floor * 0.2 : G.towerMult(lvl);
    monsters.push({ id: room + '-m' + i, name: G.MONSTER_TYPES[i % G.MONSTER_TYPES.length], type, level: lvl, x: 120 + Math.random() * 560, y: 120 + Math.random() * 360, hp: Math.floor((90 + lvl * 55) * mult), maxHp: Math.floor((90 + lvl * 55) * mult), atk: Math.floor((10 + lvl * 7) * mult), def: Math.floor(4 + lvl * 3), xp: Math.floor(12 * lvl * 0.10), gold: Math.floor(8 + lvl * 4) });
  }
  if (floor % 5 === 0 && room !== 'city') {
    const lvl = ancestral ? 220 + floor * 7 : floor + 6;
    const mult = ancestral ? 8 : G.towerMult(lvl);
    monsters.push({ id: room + '-boss', name: 'Chefe da Torre', type: 'chefe', level: lvl, boss: true, x: 400, y: 140, hp: Math.floor(600 * mult), maxHp: Math.floor(600 * mult), atk: Math.floor(30 * mult), def: 20, xp: Math.floor(200 * lvl * 0.10), gold: Math.floor(200 + lvl * 10) });
  }
  const chests = [];
  const cc = room === 'city' ? 0 : G.chestCount(floor, ancestral);
  for (let i = 0; i < cc; i++) chests.push({ id: room + '-c' + i, x: 150 + i * 400, y: 200, opened: false });
  const r = { monsters, chests };
  rooms.set(room, r);
  return r;
}
function makeItem(hero, rarity) {
  const r = G.RARITIES[rarity];
  const slot = G.SLOTS[Math.floor(Math.random() * G.SLOTS.length)];
  const base = 5 + hero.floor * 2;
  return { id: Date.now() + '-' + Math.random().toString(36).slice(2, 7), name: rarity + ' ' + slot + ' da Torre', slot, rarity, power: Math.floor(base * r.mult), plus: 0 };
}
function gainXp(hero, amount) {
  hero.xp += amount;
  let leveled = false;
  while (hero.xp >= G.xpForLevel(hero.level)) { hero.xp -= G.xpForLevel(hero.level); hero.level++; leveled = true; hero.maxHp += 8; hero.hp = hero.maxHp; hero.maxMp += 4; hero.mp = hero.maxMp; }
  return leveled;
}
io.use((socket, next) => { const u = userFromToken(socket.handshake.auth?.token); if (!u) return next(new Error('login')); socket.username = u; next(); });
io.on('connection', async (socket) => {
  const username = socket.username;
  let hero = await loadHero(username);
  if (!hero) { hero = G.newHero(username, 'Guerreiro'); await saveHero(username, hero); }
  const room = hero.location === 'city' ? 'city' : (hero.location === 'ancestral' ? 'ancestral:' + hero.ancestralFloor : 'tower:' + hero.floor);
  socket.join(room);
  const p = { username, hero, room, x: hero.x || 400, y: hero.y || 300, pvp: false };
  online.set(socket.id, p);
  socket.emit('init', { hero, room: roomMonsters(room), players: [...online.values()].filter(x => x.room === room && x.username !== username).map(x => ({ username: x.username, className: x.hero.className, level: x.hero.level, x: x.x, y: x.y })) });
  socket.to(room).emit('playerJoin', { username, className: hero.className, level: hero.level, x: p.x, y: p.y });
  socket.on('move', (d) => { p.x = Math.max(20, Math.min(780, d.x || p.x)); p.y = Math.max(20, Math.min(460, d.y || p.y)); hero.x = p.x; hero.y = p.y; socket.to(room).emit('playerMove', { username, x: p.x, y: p.y }); });
  socket.on('changeFloor', (d) => {
    const ancestral = !!d.ancestral;
    if (ancestral && (hero.ascensions || 0) < 15) return socket.emit('toast', 'Torre Ancestral precisa de 15 ascensões.');
    const floor = Math.max(1, Math.min(ancestral ? 100 : 1000, d.floor || 1));
    if (!ancestral && floor > hero.maxFloor) return socket.emit('toast', 'Andar trancado. Passe o andar anterior.');
    socket.leave(room); p.room = ancestral ? 'ancestral:' + floor : 'tower:' + floor;
    if (ancestral) hero.ancestralFloor = floor; else { hero.floor = floor; hero.returnFloor = floor; }
    hero.location = ancestral ? 'ancestral' : 'tower'; hero.x = 400; hero.y = 420; p.x = 400; p.y = 420;
    socket.join(p.room);
    socket.emit('floor', { hero, room: roomMonsters(p.room) });
    socket.to(p.room).emit('playerJoin', { username, className: hero.className, level: hero.level, x: 400, y: 420 });
  });
  socket.on('goCity', () => { socket.leave(p.room); p.room = 'city'; hero.location = 'city'; hero.x = 400; hero.y = 300; p.x = 400; p.y = 300; socket.join('city'); socket.emit('floor', { hero, room: roomMonsters('city') }); });
  socket.on('attack', (d) => {
    const r = roomMonsters(p.room); const m = r.monsters.find(x => x.id === d.monsterId && x.hp > 0);
    if (!m) return;
    const dist = Math.hypot(m.x - p.x, m.y - p.y); if (dist > 120) return;
    const up = hero.upgrades || {};
    const dmg = Math.max(1, Math.floor((10 + (up['Força'] || 0) * 2 + hero.level * 2) * (1 + (hero.skills?.magias || 0) * 0.12) - m.def * 0.5));
    m.hp -= dmg;
    io.to(p.room).emit('hit', { monsterId: m.id, hp: Math.max(0, m.hp), dmg, by: username });
    if (m.hp <= 0) {
      const gold = m.gold; hero.gold += gold;
      const leveled = gainXp(hero, m.xp);
      let drop = null;
      if (m.boss || Math.random() < 0.10) { drop = makeItem(hero, m.boss ? (Math.random() < 0.5 ? 'Lendário' : 'Épico') : G.rollRarity()); if (hero.inventory.length < 40) hero.inventory.push(drop); }
      if (m.boss) { hero.maxFloor = Math.max(hero.maxFloor, Math.min(1000, hero.floor + 1)); }
      io.to(p.room).emit('killed', { monsterId: m.id, gold, drop, by: username });
      if (leveled) io.to(p.room).emit('levelUp', { username, name: hero.username });
      saveHero(username, hero); socket.emit('hero', hero);
    }
  });
  socket.on('openChest', (d) => { const r = roomMonsters(p.room); const c = r.chests.find(x => x.id === d.chestId && !x.opened); if (!c) return; c.opened = true; const gold = 50 + hero.floor * 10; hero.gold += gold; const item = makeItem(hero, G.rollRarity()); if (hero.inventory.length < 40) hero.inventory.push(item); io.to(p.room).emit('chestOpened', { chestId: c.id, by: username }); socket.emit('hero', hero); socket.emit('toast', 'Baú aberto! +' + gold + ' ouro e 1 item.'); });
  socket.on('chat', (d) => {
    const msg = { from: username, text: String(d.text || '').slice(0, 200), channel: d.channel || 'global', to: d.to || null, at: Date.now() };
    if (msg.channel === 'private' && msg.to) { for (const [id, q] of online) if (q.username === msg.to) io.to(id).emit('chat', msg); socket.emit('chat', msg); }
    else if (msg.channel === 'guild') { for (const [id, q] of online) if (q.hero.guild === hero.guild) io.to(id).emit('chat', msg); }
    else io.emit('chat', msg);
  });
  socket.on('pvp', (d) => { p.pvp = !!d.on; io.to(p.room).emit('pvp', { username, on: p.pvp }); });
  socket.on('trade', (d) => { const target = [...online.values()].find(x => x.username === d.to); if (!target) return socket.emit('toast', 'Jogador offline.'); io.to([...online.entries()].find(([_, x]) => x.username === d.to)[0]).emit('tradeOffer', { from: username, itemId: d.itemId, gold: d.gold || 0 }); });
  socket.on('save', async (d) => { if (d.hero) { Object.assign(hero, d.hero, { username }); await saveHero(username, hero); } });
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
      if (dist > 90) { m.x += Math.sign(target.x - m.x) * 8; m.y += Math.sign(target.y - m.y) * 8; }
      else {
        const hero = target.hero; const def = 5 + (hero.upgrades?.Defesa || 0) * 2;
        const dmg = Math.max(1, Math.floor(m.atk - def * 0.4));
        hero.hp = Math.max(0, hero.hp - dmg);
        // Regeneração automática de HP/MP quando cai
        hero.hp = Math.min(hero.maxHp, hero.hp + 1 + (hero.skills?.regenHp || 0));
        hero.mp = Math.min(hero.maxMp, hero.mp + 3 + (hero.skills?.regenMp || 0));
        if (hero.hp <= 0) { hero.hp = hero.maxHp; hero.location = 'city'; target.room = 'city'; io.to(target.room).emit('died', { username: target.username }); }
        io.to(roomName).emit('monsterMove', { id: m.id, x: m.x, y: m.y });
      }
    }
  }
}, 1000);

dbInit().then(() => server.listen(PORT, () => console.log('A Torre dos Mil Andares online na porta ' + PORT + ' | banco: ' + (pool ? 'Postgres' : 'memória'))));
