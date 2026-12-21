// ============================================================================
// A Torre dos Mil Andares — versão antiga (Muse) — SERVIDOR
// Reescrito do zero em 2026-12-20. Nada da versão Render/nova foi aproveitado.
// Node + Express + Socket.IO + PostgreSQL (DATABASE_URL) com fallback JSON.
// ============================================================================
'use strict';

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const path = require('path');

const game = require('./src/game');
const store = require('./src/store');

const VERSION = { build: 1, version: '2026-12-20-antiga-v2' };
const PORT = process.env.PORT || 3000;
const ADMIN_LOGIN = 'sacola';

// ---------------------------------------------------------------- senhas
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}
function checkPassword(password, stored) {
  const s = String(stored || '');
  if (!s) return false;
  // Hash bcrypt da v56 (começa com $2) — conferido com bcryptjs.
  if (s.startsWith('$2')) {
    try { return bcrypt.compareSync(password, s); } catch (e) { return false; }
  }
  // Formato atual: scrypt `salt:hash`.
  const [salt, hash] = s.split(':');
  if (!salt || !hash) return false;
  const h = crypto.scryptSync(password, salt, 64).toString('hex');
  const a = Buffer.from(h), b = Buffer.from(hash);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// ---------------------------------------------------------------- sessões (memória)
const sessions = new Map(); // token -> { accountId, username, characterId, isAdmin }
function newSession(account) {
  const token = crypto.randomBytes(24).toString('hex');
  sessions.set(token, {
    accountId: account.id,
    username: account.username,
    characterId: null,
    isAdmin: account.username === ADMIN_LOGIN,
  });
  return token;
}
function sessionFromReq(req) {
  const h = req.headers.authorization || '';
  const m = h.match(/^Bearer\s+(.+)$/);
  if (!m) return null;
  return sessions.get(m[1]) || null;
}
function requireAuth(req, res, next) {
  const s = sessionFromReq(req);
  if (!s) return res.status(401).json({ error: 'Não autenticado.' });
  req.session = s;
  next();
}
async function requireHero(req, res, next) {
  const s = req.session;
  if (!s.characterId) return res.status(400).json({ error: 'Nenhum personagem selecionado.' });
  const hero = await store.findCharacterById(s.characterId);
  if (!hero) return res.status(404).json({ error: 'Personagem não encontrado.' });
  if (hero.account !== s.username) return res.status(403).json({ error: 'Personagem de outra conta.' });
  req.hero = hero;
  next();
}
function requireAdmin(req, res, next) {
  if (!req.session.isAdmin) return res.status(403).json({ error: 'Só o ADM (sacola) pode fazer isso.' });
  next();
}

// ---------------------------------------------------------------- estado em memória
const onlineHeroes = new Map(); // heroName -> { hero, socketId, location, floor }
const rooms = new Map();        // roomKey -> { monsters, chests }
const chatMessages = [];        // {name,text,channel,vipTier,isAdmin,at,to,location,guild}
const chatCutoff = new Map();   // username -> timestamp (limpeza após 1 min fora)
const lastDisconnect = new Map(); // username -> timestamp
const pendingTrades = new Map();  // targetHeroName -> {from, offer}
const pendingPix = [];          // pedidos Pix manuais aguardando confirmação do ADM
const shopStock = new Map();    // heroName -> [items]

function roomKey(location, floor) { return `${location}:${floor || 0}`; }
function getRoom(location, floor) {
  const key = roomKey(location, floor);
  if (!rooms.has(key)) {
    const isTower = location === 'tower';
    const isMestres = location === 'mestres';
    rooms.set(key, {
      monsters: (isTower || isMestres) ? game.spawnMonsters(floor, isMestres) : [],
      chests: isTower ? game.chestForFloor(floor) : [],
    });
  }
  return rooms.get(key);
}
function publicHero(hero) {
  // o que outros jogadores / ranking veem: só o nome (+ vip/guilda p/ exibição)
  return { name: hero.username, power: game.heroPower(hero), floor: hero.maxFloor, ascensions: hero.ascensions, vipTier: game.vipActive(hero) ? hero.vip.tier : null, guildName: hero.guild || null };
}

// ---------------------------------------------------------------- chat (regra: fora > 1 min = chat limpo)
function chatVisibleFor(username) {
  const cutoff = chatCutoff.get(username) || 0;
  return chatMessages.filter(m => m.at > cutoff);
}
function pushChat(msg) {
  chatMessages.push({ ...msg, at: Date.now() });
  if (chatMessages.length > 500) chatMessages.splice(0, chatMessages.length - 500);
}
function noteDisconnect(username) {
  lastDisconnect.set(username, Date.now());
}
function noteReturn(username) {
  const last = lastDisconnect.get(username);
  if (last && Date.now() - last > 60000) chatCutoff.set(username, Date.now());
  lastDisconnect.delete(username);
}

// ---------------------------------------------------------------- app
const app = express();
app.use(express.json({ limit: '2mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// ---------------------------------------------------------------- REST: públicas
app.get('/api/health', (req, res) => {
  res.json({ ok: true, db: store.dbKind(), players: onlineHeroes.size });
});
app.get('/api/version', (req, res) => res.json(VERSION));

app.post('/api/register', async (req, res) => {
  try {
    const { username, password, email } = req.body || {};
    if (!username || !password || !email) return res.status(400).json({ error: 'Login, senha e e-mail são obrigatórios.' });
    if (String(username).length < 3 || String(username).length > 20) return res.status(400).json({ error: 'Login de 3 a 20 caracteres.' });
    if (String(password).length < 4) return res.status(400).json({ error: 'Senha com no mínimo 4 caracteres.' });
    if (await store.findAccountByUsername(username)) return res.status(409).json({ error: 'Esse login já existe.' });
    if (await store.findAccountByEmail(email)) return res.status(409).json({ error: 'Esse e-mail já está em uso.' });
    const acc = await store.createAccount({ username, passwordHash: hashPassword(password), email });
    res.status(201).json({ ok: true, account: { username: acc.username, email: acc.email } });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/login', async (req, res) => {
  try {
    const { username, password } = req.body || {};
    const acc = await store.findAccountByUsername(username);
    // Conta antiga da v56 guarda a senha em `passhash` (bcrypt);
    // conta nova guarda em `password_hash` (scrypt).
    const stored = acc && (acc.password_hash || acc.passhash);
    if (!acc || !checkPassword(password, stored)) return res.status(401).json({ error: 'Login ou senha inválidos.' });
    // Migração transparente: senha bcrypt conferida -> regrava em scrypt.
    if (stored && String(stored).startsWith('$2')) {
      try { await store.updatePasswordHash(acc.username, hashPassword(password)); } catch (e) { console.error('[login] migração de senha falhou:', e.message); }
    }
    if (acc.banned) return res.status(403).json({ error: 'Conta banida.' });
    const token = newSession(acc);
    noteReturn(username);
    res.json({ token, account: { username: acc.username, email: acc.email, isAdmin: acc.username === ADMIN_LOGIN } });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ---------------------------------------------------------------- REST: personagens
app.get('/api/characters', requireAuth, async (req, res) => {
  const chars = await store.charactersByAccount(req.session.accountId);
  res.json({ characters: chars.map(h => ({ id: h.id, heroName: h.username, className: h.className, level: h.level, floor: h.floor, ascensions: h.ascensions })) });
});

app.post('/api/create-character', requireAuth, async (req, res) => {
  try {
    const { className, heroName } = req.body || {};
    if (!game.CLASS_NAMES.includes(className)) return res.status(400).json({ error: 'Classe inválida.' });
    const name = String(heroName || '').trim();
    if (!/^[A-Za-zÀ-ú ]{5,16}$/.test(name)) return res.status(400).json({ error: 'Nome do herói: 5 a 16 letras.' });
    const existing = await store.charactersByAccount(req.session.accountId);
    if (existing.length >= 2) return res.status(400).json({ error: 'Cada conta pode ter até 2 personagens.' });
    if (await store.findCharacterByHeroName(name)) return res.status(409).json({ error: 'Esse nome de herói já existe.' });
    const hero = game.createHero({ account: req.session.username, heroName: name, className });
    await store.createCharacter(req.session.accountId, hero);
    req.session.characterId = hero.id;
    res.status(201).json({ hero });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/select-character', requireAuth, async (req, res) => {
  const { characterId } = req.body || {};
  const hero = await store.findCharacterById(characterId);
  if (!hero) return res.status(404).json({ error: 'Personagem não encontrado.' });
  if (hero.account !== req.session.username) return res.status(403).json({ error: 'Personagem de outra conta.' });
  req.session.characterId = hero.id;
  noteReturn(req.session.username);
  res.json({ hero });
});

app.get('/api/hero', requireAuth, requireHero, (req, res) => {
  res.json({ hero: req.hero });
});

app.post('/api/save', requireAuth, requireHero, async (req, res) => {
  const incoming = (req.body || {}).hero;
  if (!incoming || incoming.username !== req.hero.username) return res.status(400).json({ error: 'Herói inválido para salvar.' });
  // O servidor é autoridade: nunca deixa HP/MP acima do máximo nem andar acima do desbloqueado.
  incoming.account = req.session.username;
  game.recomputeMaxHpMp(incoming);
  if ((incoming.maxFloor || 1) > (req.hero.maxFloor || 1) && !req.session.isAdmin) {
    incoming.maxFloor = req.hero.maxFloor; // desbloqueio só por matar o boss / ADM
  }
  await store.saveCharacter(incoming);
  res.json({ ok: true, hero: incoming });
});

// ---------------------------------------------------------------- REST: ranking / torre
app.get('/api/ranking', async (req, res) => {
  const tab = req.query.tab || 'poder';
  const all = await store.allCharacters();
  let ranking = [];
  if (tab === 'guilda') {
    const guilds = await store.listGuilds();
    const byGuild = {};
    for (const h of all) if (h.guild) byGuild[h.guild] = (byGuild[h.guild] || 0) + game.heroPower(h);
    ranking = guilds.map(g => ({ name: g.name, power: byGuild[g.name] || 0, floor: 0, ascensions: 0, vipTier: null, guildName: g.name }))
      .sort((a, b) => b.power - a.power);
  } else {
    ranking = all.map(publicHero);
    if (tab === 'andar') ranking.sort((a, b) => b.floor - a.floor);
    else if (tab === 'ascensao') ranking.sort((a, b) => b.ascensions - a.ascensions);
    else ranking.sort((a, b) => b.power - a.power);
  }
  res.json({ ranking: ranking.slice(0, 100) });
});

app.get('/api/tower/floors', requireAuth, requireHero, (req, res) => {
  const floors = [];
  for (let f = 1; f <= 1000; f++) floors.push({ floor: f, unlocked: f <= (req.hero.maxFloor || 1), name: game.floorName(f) });
  res.json({ floors, mestres: { unlocked: req.hero.maxMestresFloor || 0 } });
});

app.post('/api/tower/enter', requireAuth, requireHero, async (req, res) => {
  const { floor, tower } = req.body || {};
  const hero = req.hero;
  if (tower === 'mestres') {
    if (hero.location !== 'luar') return res.status(400).json({ error: 'A Torre dos Mestres só é acessada pela Cidade Luar.' });
    const f = Math.max(1, Math.min(100, Number(floor) || 1));
    const max = hero.maxMestresFloor || 0;
    if (f > Math.max(1, max) && f !== 1) return res.status(400).json({ error: 'Andar ainda bloqueado na Torre dos Mestres.' });
    hero.location = 'mestres'; hero.floor = f;
  } else {
    const f = Math.max(1, Math.min(1000, Number(floor) || 1));
    if (f > (hero.maxFloor || 1)) return res.status(400).json({ error: 'Andar ainda bloqueado. Suba andar por andar.' });
    if (f > 100 && hero.location === 'city') {
      // Entrar na torre pela cidade sempre vai primeiro ao andar 100 (Cidade Luar)
      hero.location = 'luar'; hero.floor = 100;
      await store.saveCharacter(hero);
      return res.json({ hero, note: 'Você chegou à Cidade Luar (andar 100). Use o portal Subir para ir além.' });
    }
    if (f > 100) hero.lastFloorAbove100 = Math.max(hero.lastFloorAbove100 || 100, f);
    hero.location = f === 100 ? 'luar' : 'tower'; hero.floor = f;
  }
  await store.saveCharacter(hero);
  res.json({ hero, room: getRoom(hero.location, hero.floor) });
});

// ---------------------------------------------------------------- REST: guildas
app.post('/api/guild/create', requireAuth, requireHero, async (req, res) => {
  const { name } = req.body || {};
  const hero = req.hero;
  if (hero.guild) return res.status(400).json({ error: 'Você já está numa guilda.' });
  if (!name || String(name).trim().length < 3) return res.status(400).json({ error: 'Nome da guilda muito curto.' });
  if (hero.level < 50) return res.status(400).json({ error: 'Criar guilda precisa de nível 50.' });
  if (hero.gold < 300000) return res.status(400).json({ error: 'Criar guilda custa 300.000 de ouro.' });
  if (await store.findGuild(name)) return res.status(409).json({ error: 'Já existe uma guilda com esse nome.' });
  hero.gold -= 300000;
  hero.guild = String(name).trim();
  await store.createGuild({ name: hero.guild, leader: hero.username, motto: '' });
  await store.saveCharacter(hero);
  res.json({ ok: true, hero });
});
app.post('/api/guild/join', requireAuth, requireHero, async (req, res) => {
  const { name } = req.body || {};
  const hero = req.hero;
  if (hero.guild) return res.status(400).json({ error: 'Você já está numa guilda.' });
  const g = await store.findGuild(name);
  if (!g) return res.status(404).json({ error: 'Guilda não encontrada.' });
  hero.guild = g.name;
  await store.saveCharacter(hero);
  res.json({ ok: true, hero });
});
app.post('/api/guild/leave', requireAuth, requireHero, async (req, res) => {
  const hero = req.hero;
  if (!hero.guild) return res.status(400).json({ error: 'Você não está numa guilda.' });
  const g = await store.findGuild(hero.guild);
  if (g && g.leader === hero.username) {
    await store.deleteGuild(hero.guild); // líder saindo dissolve a guilda
    const all = await store.allCharacters();
    for (const h of all) if (h.guild === hero.guild) { h.guild = null; await store.saveCharacter(h); }
  }
  hero.guild = null;
  await store.saveCharacter(hero);
  res.json({ ok: true, hero });
});
app.post('/api/guild/kick', requireAuth, requireHero, async (req, res) => {
  const { member } = req.body || {};
  const hero = req.hero;
  const g = hero.guild && await store.findGuild(hero.guild);
  if (!g || g.leader !== hero.username) return res.status(403).json({ error: 'Só o líder expulsa membros.' });
  const target = await store.findCharacterByHeroName(member);
  if (!target || target.guild !== hero.guild) return res.status(404).json({ error: 'Membro não encontrado na guilda.' });
  target.guild = null;
  await store.saveCharacter(target);
  res.json({ ok: true });
});
app.post('/api/guild/motto', requireAuth, requireHero, async (req, res) => {
  const { motto } = req.body || {};
  const hero = req.hero;
  const g = hero.guild && await store.findGuild(hero.guild);
  if (!g || g.leader !== hero.username) return res.status(403).json({ error: 'Só o líder muda o lema.' });
  await store.updateGuildMotto(hero.guild, String(motto || '').slice(0, 100));
  hero.guildMotto = String(motto || '').slice(0, 100);
  await store.saveCharacter(hero);
  res.json({ ok: true, hero });
});

// ---------------------------------------------------------------- REST: chat
function chatSender(hero) {
  return { name: hero.username, vipTier: game.vipActive(hero) ? hero.vip.tier : null, isAdmin: hero.account === ADMIN_LOGIN };
}
app.post('/api/chat/send', requireAuth, requireHero, (req, res) => {
  const { channel, text, to } = req.body || {};
  const hero = req.hero;
  const ch = ['local', 'global', 'guilda', 'privado'].includes(channel) ? channel : 'global';
  const msg = String(text || '').trim().slice(0, 300);
  if (!msg) return res.status(400).json({ error: 'Mensagem vazia.' });
  if (ch === 'guilda' && !hero.guild) return res.status(400).json({ error: 'Você não está numa guilda.' });
  pushChat({ ...chatSender(hero), text: msg, channel: ch, to: to || null, location: hero.location, guild: hero.guild || null });
  res.json({ ok: true });
});
app.get('/api/chat/history', requireAuth, requireHero, (req, res) => {
  const channel = req.query.channel || 'global';
  const hero = req.hero;
  const withName = req.query.with;
  let msgs = chatVisibleFor(req.session.username).filter(m => m.channel === channel);
  if (channel === 'guilda') msgs = msgs.filter(m => m.guild === hero.guild);
  if (channel === 'local') msgs = msgs.filter(m => m.location === hero.location);
  if (channel === 'privado' && withName) {
    msgs = msgs.filter(m => (m.name === hero.username && m.to === withName) || (m.name === withName && m.to === hero.username));
  }
  res.json({ messages: msgs.slice(-50) });
});

// ---------------------------------------------------------------- REST: loja / VIP / ferramentas
app.post('/api/shop/buy-diamonds', requireAuth, requireHero, async (req, res) => {
  const { packId } = req.body || {};
  const hero = req.hero;
  const pack = game.DIAMOND_PACKS_GOLD.find(p => p.id === packId);
  if (!pack) return res.status(400).json({ error: 'Pacote inválido.' });
  if (hero.gold < pack.gold) return res.status(400).json({ error: 'Ouro insuficiente.' });
  hero.gold -= pack.gold;
  hero.diamonds += pack.diamonds;
  await store.saveCharacter(hero);
  res.json({ ok: true, hero });
});
app.post('/api/shop/buy-vip', requireAuth, requireHero, async (req, res) => {
  const { tier } = req.body || {};
  const hero = req.hero;
  const t = game.VIP_TIERS[tier];
  if (!t) return res.status(400).json({ error: 'VIP inválido.' });
  if (hero.diamonds < t.diamonds) return res.status(400).json({ error: 'Diamantes insuficientes.' });
  hero.diamonds -= t.diamonds;
  const now = Date.now();
  const base = hero.vip && hero.vip.expiresAt > now ? hero.vip.expiresAt : now;
  hero.vip = { tier, expiresAt: base + t.days * 24 * 3600 * 1000 };
  await store.saveCharacter(hero);
  res.json({ ok: true, hero });
});
app.post('/api/shop/buy-tool', requireAuth, requireHero, async (req, res) => {
  const { tool } = req.body || {};
  const hero = req.hero;
  if (!['machado', 'picareta'].includes(tool)) return res.status(400).json({ error: 'Ferramenta inválida.' });
  if (hero.tools[tool].owned) return res.status(400).json({ error: 'Você já tem essa ferramenta.' });
  if (hero.diamonds < game.TOOL_PRICE_DIAMONDS) return res.status(400).json({ error: 'Precisa de 10 💎.' });
  hero.diamonds -= game.TOOL_PRICE_DIAMONDS;
  hero.tools[tool].owned = true;
  await store.saveCharacter(hero);
  res.json({ ok: true, hero });
});
app.post('/api/shop/buy-divino', requireAuth, requireHero, async (req, res) => {
  const { slot } = req.body || {};
  const hero = req.hero;
  if (hero.location !== 'luar') return res.status(400).json({ error: 'Itens Divinos só são vendidos por Heitor na Cidade Luar.' });
  if (!game.SLOTS.includes(slot)) return res.status(400).json({ error: 'Slot inválido.' });
  const price = game.DIVINO_PRICES[slot] || game.DIVINO_PRICES.default;
  if (hero.diamonds < price) return res.status(400).json({ error: `Precisa de ${price} 💎.` });
  hero.diamonds -= price;
  const item = game.newItem({ slot, rarity: 6, level: Math.max(hero.level, hero.floor), className: hero.className });
  hero.inventory.push(item);
  await store.saveCharacter(hero);
  res.json({ ok: true, hero, item });
});

// ---------------------------------------------------------------- REST: recursos
app.post('/api/resource/gather', requireAuth, requireHero, async (req, res) => {
  const { path: pathName, floor } = req.body || {};
  const hero = req.hero;
  const pathDef = game.RESOURCE_PATHS[pathName];
  if (!pathDef) return res.status(400).json({ error: 'Caminho inválido.' });
  const tool = hero.tools[pathDef.tool];
  if (!tool.owned) return res.status(400).json({ error: 'Compre a ferramenta na Loja de Diamante (10 💎).' });
  const f = Math.max(1, Math.min(6, Number(floor) || 1));
  if (tool.level < game.RESOURCE_FLOOR_LEVEL[f - 1]) {
    return res.status(400).json({ error: `A porta do andar ${f} abre no nível ${game.RESOURCE_FLOOR_LEVEL[f - 1]} da ferramenta.` });
  }
  // Nó some e volta em 30s: 6 nós por andar, cada um com cooldown próprio.
  const key = `${pathName}:${f}`;
  const now = Date.now();
  const nodes = (global.__nodes = global.__nodes || {});
  nodes[key] = nodes[key] || Array.from({ length: 6 }, () => 0);
  const idx = nodes[key].findIndex(t => t <= now);
  if (idx === -1) return res.status(429).json({ error: 'Todos os nós foram coletados. Aguarde 30s para renascerem.' });
  nodes[key][idx] = now + 30000;
  const rarityName = game.RESOURCE_RARITIES[f - 1].toLowerCase();
  let qty = game.randInt(1, 5);
  if (Math.random() < game.TOOL_EXTRA_CHANCE[tool.rarity]) qty += 1;
  const resKey = `${pathDef.resource}_${rarityName}`;
  hero.resources[resKey] = (hero.resources[resKey] || 0) + qty;
  // XP da ferramenta (+ bônus do pet de recurso, se houver)
  let xpGain = 1;
  const petRarity = hero.resourcePets[pathName];
  if (petRarity) xpGain *= 1 + game.RESOURCE_PETS[petRarity].bonus;
  tool.xp += xpGain;
  while (tool.xp >= tool.level * 10) { tool.xp -= tool.level * 10; tool.level += 1; }
  await store.saveCharacter(hero);
  res.json({ ok: true, hero, gathered: { resource: resKey, qty }, node: idx });
});
app.post('/api/resource/upgrade-tool', requireAuth, requireHero, async (req, res) => {
  const { tool: toolName } = req.body || {};
  const hero = req.hero;
  if (!['machado', 'picareta'].includes(toolName)) return res.status(400).json({ error: 'Ferramenta inválida.' });
  const tool = hero.tools[toolName];
  if (!tool.owned) return res.status(400).json({ error: 'Você não tem essa ferramenta.' });
  if (tool.rarity >= 5) return res.status(400).json({ error: 'Ferramenta já está Mítica.' });
  const cost = game.TOOL_UPGRADE_COSTS[tool.rarity + 1];
  const needLevel = game.RESOURCE_FLOOR_LEVEL[tool.rarity + 1];
  if (tool.level < needLevel) return res.status(400).json({ error: `Precisa do nível ${needLevel} na ferramenta.` });
  if (hero.gold < cost.gold) return res.status(400).json({ error: 'Ouro insuficiente.' });
  for (const [rar, qty] of Object.entries(cost.resources)) {
    const key = Object.keys(hero.resources).find(k => k.endsWith('_' + rar));
    const have = key ? hero.resources[key] : 0;
    if (have < qty) return res.status(400).json({ error: `Faltam recursos ${rar} (${have}/${qty}).` });
  }
  hero.gold -= cost.gold;
  for (const [rar, qty] of Object.entries(cost.resources)) {
    const key = Object.keys(hero.resources).find(k => k.endsWith('_' + rar));
    hero.resources[key] -= qty;
  }
  tool.rarity += 1;
  await store.saveCharacter(hero);
  res.json({ ok: true, hero });
});
app.post('/api/resource/adopt-pet', requireAuth, requireHero, async (req, res) => {
  const { path: pathName, rarity } = req.body || {};
  const hero = req.hero;
  if (!['corte', 'mineracao'].includes(pathName)) return res.status(400).json({ error: 'Caminho inválido.' });
  const petDef = game.RESOURCE_PETS[rarity];
  if (!petDef) return res.status(400).json({ error: 'Raridade inválida.' });
  if (hero.diamonds < petDef.diamonds) return res.status(400).json({ error: `Precisa de ${petDef.diamonds} 💎.` });
  hero.diamonds -= petDef.diamonds;
  hero.resourcePets[pathName] = rarity;
  await store.saveCharacter(hero);
  res.json({ ok: true, hero });
});

// ---------------------------------------------------------------- REST: asas
function wingGate(hero, key, forCreate) {
  const w = game.WINGS[key];
  if (!w) return 'Asa inválida.';
  if (forCreate && hero.ascensions < 7) return 'Asas exigem 7 ascensões (criar/comprar com Luna).';
  return null;
}
app.post('/api/wings/create', requireAuth, requireHero, async (req, res) => {
  const { key } = req.body || {};
  const hero = req.hero;
  const err = wingGate(hero, key, true);
  if (err) return res.status(400).json({ error: err });
  const w = game.WINGS[key];
  if (w.mythic) return res.status(400).json({ error: 'Asas Míticas são compradas com 💎, não criadas.' });
  if (hero.wings.includes(key)) return res.status(400).json({ error: 'Você já tem essa asa.' });
  for (const [mat, qty] of Object.entries(w.cost)) {
    if (mat === 'gold') { if (hero.gold < qty) return res.status(400).json({ error: 'Ouro insuficiente.' }); }
    else if ((hero.materials[mat] || 0) < qty) return res.status(400).json({ error: `Faltam materiais: ${mat} (${hero.materials[mat] || 0}/${qty}).` });
  }
  for (const [mat, qty] of Object.entries(w.cost)) {
    if (mat === 'gold') hero.gold -= qty; else hero.materials[mat] -= qty;
  }
  hero.wings.push(key);
  await store.saveCharacter(hero);
  res.json({ ok: true, hero });
});
app.post('/api/wings/buy', requireAuth, requireHero, async (req, res) => {
  const { key } = req.body || {};
  const hero = req.hero;
  const err = wingGate(hero, key, true);
  if (err) return res.status(400).json({ error: err });
  const w = game.WINGS[key];
  if (!w.mythic) return res.status(400).json({ error: 'Essa asa é criada com materiais, não comprada.' });
  if (hero.wings.includes(key)) return res.status(400).json({ error: 'Você já tem essa asa.' });
  if (hero.diamonds < w.diamonds) return res.status(400).json({ error: `Precisa de ${w.diamonds} 💎.` });
  hero.diamonds -= w.diamonds;
  hero.wings.push(key);
  await store.saveCharacter(hero);
  res.json({ ok: true, hero });
});
app.post('/api/wings/equip', requireAuth, requireHero, async (req, res) => {
  const { key } = req.body || {};
  const hero = req.hero;
  if (!game.WINGS[key]) return res.status(400).json({ error: 'Asa inválida.' });
  if (!hero.wings.includes(key)) return res.status(400).json({ error: 'Você não tem essa asa.' });
  hero.wing = key;
  game.recomputeMaxHpMp(hero);
  await store.saveCharacter(hero);
  res.json({ ok: true, hero });
});

// ---------------------------------------------------------------- REST: Pix
function pixManual() {
  return {
    available: Boolean(process.env.PIX_QR_IMAGE_URL || process.env.PIX_COPY_PASTE),
    qrImageUrl: process.env.PIX_QR_IMAGE_URL || null,
    copyPaste: process.env.PIX_COPY_PASTE || null,
    receiver: process.env.PIX_RECEIVER || null,
  };
}
app.get('/api/pix/status', (req, res) => {
  res.json({
    configured: Boolean(process.env.MERCADO_PAGO_ACCESS_TOKEN),
    manual: pixManual(),
    packs: game.PIX_PACKS,
  });
});
app.post('/api/pix/create', requireAuth, requireHero, async (req, res) => {
  const { packId } = req.body || {};
  const pack = game.PIX_PACKS.find(p => p.id === packId);
  if (!pack) return res.status(400).json({ error: 'Pacote inválido.' });
  const hero = req.hero;
  const order = { id: game.uid(), packId, diamonds: pack.diamonds, priceBRL: pack.priceBRL, hero: hero.username, account: hero.account, status: 'pending', createdAt: Date.now() };
  if (process.env.MERCADO_PAGO_ACCESS_TOKEN) {
    // Pix automático via Mercado Pago (só com o token configurado)
    try {
      const r = await fetch('https://api.mercadopago.com/v1/payments', {
        method: 'POST',
        headers: { Authorization: `Bearer ${process.env.MERCADO_PAGO_ACCESS_TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transaction_amount: pack.priceBRL,
          description: `${pack.diamonds} diamantes — A Torre dos Mil Andares`,
          payment_method_id: 'pix',
          payer: { email: hero.account + '@torre.local' },
        }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.message || 'Mercado Pago recusou a cobrança.');
      order.mpId = data.id;
      order.status = 'awaiting_payment';
      pendingPix.push(order);
      const tx = data.point_of_interaction && data.point_of_interaction.transaction_data;
      return res.json({ configured: true, id: order.id, qrCode: tx ? tx.qr_code : null, qrCodeBase64: tx ? tx.qr_code_base64 : null, expiresAt: Date.now() + 30 * 60 * 1000 });
    } catch (e) {
      return res.status(502).json({ configured: true, error: 'Falha ao criar a cobrança Pix: ' + e.message });
    }
  }
  // Pix manual: o jogador paga pelo QR/copia-e-cola do ADM e avisa que pagou.
  pendingPix.push(order);
  res.json({ configured: false, id: order.id, manual: pixManual(), pack, note: 'Pague pelo QR ou copia e cola e toque em "Já paguei". O ADM entrega os diamantes após confirmar.' });
});
app.post('/api/pix/paid-notify', requireAuth, requireHero, async (req, res) => {
  const { id } = req.body || {};
  const order = pendingPix.find(o => o.id === id);
  if (!order) return res.status(404).json({ error: 'Pedido não encontrado.' });
  if (order.hero !== req.hero.username) return res.status(403).json({ error: 'Pedido de outro jogador.' });
  order.status = 'paid_notified';
  order.notifiedAt = Date.now();
  pushChat({ name: 'Sistema', text: `💰 ${order.hero} avisou que pagou o Pix de ${order.diamonds} 💎 (R$ ${order.priceBRL}). ADM, confira e entregue!`, channel: 'global', vipTier: null, isAdmin: false, to: null, location: null, guild: null });
  res.json({ ok: true, order });
});

// ---------------------------------------------------------------- REST: títulos / baú
app.post('/api/titles/equip', requireAuth, requireHero, async (req, res) => {
  const { title } = req.body || {};
  const hero = req.hero;
  const earned = game.earnedTitles(hero);
  if (title !== 'auto' && title !== 'none' && !earned.includes(title)) {
    return res.status(400).json({ error: 'Título ainda não conquistado.' });
  }
  hero.titleChoice = title;
  await store.saveCharacter(hero);
  res.json({ ok: true, hero, activeTitle: game.activeTitle(hero) });
});
app.post('/api/storage/deposit', requireAuth, requireHero, async (req, res) => {
  const { itemId, city } = req.body || {};
  const hero = req.hero;
  const box = city === 'luar' ? 'luar' : 'central';
  if (hero.storage[box].length >= 30) return res.status(400).json({ error: 'Baú cheio (30 espaços).' });
  const idx = hero.inventory.findIndex(i => i.id === itemId);
  if (idx === -1) return res.status(404).json({ error: 'Item não está na mochila.' });
  const [item] = hero.inventory.splice(idx, 1);
  hero.storage[box].push(item);
  await store.saveCharacter(hero);
  res.json({ ok: true, hero });
});
app.post('/api/storage/withdraw', requireAuth, requireHero, async (req, res) => {
  const { itemId, city } = req.body || {};
  const hero = req.hero;
  const box = city === 'luar' ? 'luar' : 'central';
  const idx = hero.storage[box].findIndex(i => i.id === itemId);
  if (idx === -1) return res.status(404).json({ error: 'Item não está no baú.' });
  const [item] = hero.storage[box].splice(idx, 1);
  hero.inventory.push(item);
  await store.saveCharacter(hero);
  res.json({ ok: true, hero });
});

// ---------------------------------------------------------------- REST: ADM
async function resolveTarget(hero, targetName) {
  if (!targetName || targetName === 'me' || targetName === hero.username) return hero;
  return await store.findCharacterByHeroName(targetName);
}
async function adminCommand(session, hero, command, args = {}) {
  const target = await resolveTarget(hero, args.target);
  const save = async (h) => { game.recomputeMaxHpMp(h); await store.saveCharacter(h); };
  switch (command) {
    case 'giveGold': if (!target) return { error: 'Herói não encontrado.' }; target.gold += Number(args.amount) || 0; await save(target); return { ok: true, hero: target };
    case 'takeGold': if (!target) return { error: 'Herói não encontrado.' }; target.gold = Math.max(0, target.gold - (Number(args.amount) || 0)); await save(target); return { ok: true, hero: target };
    case 'giveDiamonds': if (!target) return { error: 'Herói não encontrado.' }; target.diamonds += Number(args.amount) || 0; await save(target); return { ok: true, hero: target };
    case 'takeDiamonds': if (!target) return { error: 'Herói não encontrado.' }; target.diamonds = Math.max(0, target.diamonds - (Number(args.amount) || 0)); await save(target); return { ok: true, hero: target };
    case 'giveXp': if (!target) return { error: 'Herói não encontrado.' }; target.xp += Number(args.amount) || 0; while (target.xp >= target.xpNext) { target.xp -= target.xpNext; target.level += 1; target.xpNext = game.xpNextForLevel(target.level); } await save(target); return { ok: true, hero: target };
    case 'setLevel': if (!target) return { error: 'Herói não encontrado.' }; target.level = Math.max(1, Number(args.level) || 1); target.xp = 0; target.xpNext = game.xpNextForLevel(target.level); await save(target); return { ok: true, hero: target };
    case 'giveAscensions': if (!target) return { error: 'Herói não encontrado.' }; target.ascensions += Number(args.amount) || 1; if (target.ascensions >= 6) target.zodiacPoints += Number(args.amount) || 1; await save(target); return { ok: true, hero: target };
    case 'giveVip': if (!target) return { error: 'Herói não encontrado.' }; { const t = game.VIP_TIERS[args.tier]; if (!t) return { error: 'Tier inválido.' }; const now = Date.now(); const base = target.vip && target.vip.expiresAt > now ? target.vip.expiresAt : now; target.vip = { tier: args.tier, expiresAt: base + t.days * 24 * 3600 * 1000 }; await save(target); return { ok: true, hero: target }; }
    case 'takeVip': if (!target) return { error: 'Herói não encontrado.' }; target.vip = null; await save(target); return { ok: true, hero: target };
    case 'rename': if (!target) return { error: 'Herói não encontrado.' }; { const n = String(args.newName || '').trim(); if (!/^[A-Za-zÀ-ú ]{5,16}$/.test(n)) return { error: 'Nome inválido (5-16 letras).' }; if (await store.findCharacterByHeroName(n)) return { error: 'Nome já existe.' }; const old = target.username; await store.deleteCharacterByHeroName(old); target.username = n; await store.createCharacterByAdmin(target); return { ok: true, hero: target }; }
    case 'changeClass': if (!target) return { error: 'Herói não encontrado.' }; if (!game.CLASS_NAMES.includes(args.className)) return { error: 'Classe inválida.' }; target.className = args.className; target.magics = {}; for (const m of game.CLASS_MAGICS[args.className]) target.magics[m] = 0; await save(target); return { ok: true, hero: target };
    case 'createItem': if (!target) return { error: 'Herói não encontrado.' }; { const item = game.newItem({ slot: args.slot || 'Arma', rarity: Math.max(0, Math.min(6, Number(args.rarity) || 0)), level: Number(args.level) || target.level, className: args.className || target.className, plus: Number(args.plus) || 0 }); target.inventory.push(item); await save(target); return { ok: true, hero: target, item }; }
    case 'removeItem': if (!target) return { error: 'Herói não encontrado.' }; { const idx = target.inventory.findIndex(i => i.id === args.itemId); if (idx === -1) { for (const s of game.SLOTS) if (target.equipment[s] && target.equipment[s].id === args.itemId) { target.equipment[s] = null; await save(target); return { ok: true, hero: target }; } return { error: 'Item não encontrado.' }; } target.inventory.splice(idx, 1); await save(target); return { ok: true, hero: target }; }
    case 'giveMaterial': if (!target) return { error: 'Herói não encontrado.' }; if (!(args.material in target.materials)) return { error: 'Material inválido.' }; target.materials[args.material] += Number(args.qty) || 1; await save(target); return { ok: true, hero: target };
    case 'giveWing': if (!target) return { error: 'Herói não encontrado.' }; if (!game.WINGS[args.key]) return { error: 'Asa inválida.' }; if (!target.wings.includes(args.key)) target.wings.push(args.key); if (args.equip) { target.wing = args.key; } await save(target); return { ok: true, hero: target };
    case 'givePet': if (!target) return { error: 'Herói não encontrado.' }; { const pet = { name: args.name || 'Dragão Bebê', level: Number(args.level) || 1, evolved: Boolean(args.evolved) }; target.pets.push(pet); if (!target.pet) target.pet = pet; await save(target); return { ok: true, hero: target }; }
    case 'giveRune': if (!target) return { error: 'Herói não encontrado.' }; target.runes.push({ type: args.type || 'Força', level: Number(args.level) || 1 }); await save(target); return { ok: true, hero: target };
    case 'giveZodiac': if (!target) return { error: 'Herói não encontrado.' }; if (args.sign && game.ZODIAC_SIGNS.includes(args.sign)) target.zodiac[args.sign] = (target.zodiac[args.sign] || 0) + (Number(args.points) || 1); target.zodiacPoints = (target.zodiacPoints || 0) + (Number(args.points) || 0); await save(target); return { ok: true, hero: target };
    case 'setForgeMastery': if (!target) return { error: 'Herói não encontrado.' }; target.forgeMastery = Number(args.value) || 0; await save(target); return { ok: true, hero: target };
    case 'setAttr': if (!target) return { error: 'Herói não encontrado.' }; if (!(args.attr in target.attrs)) return { error: 'Atributo inválido.' }; target.attrs[args.attr] = Number(args.value) || 0; await save(target); return { ok: true, hero: target };
    case 'setMagic': if (!target) return { error: 'Herói não encontrado.' }; target.magics[args.name] = Number(args.level) || 0; await save(target); return { ok: true, hero: target };
    case 'setPassive': if (!target) return { error: 'Herói não encontrado.' }; target.passives[args.name] = Number(args.level) || 0; await save(target); return { ok: true, hero: target };
    case 'unlockFloors': if (!target) return { error: 'Herói não encontrado.' }; { const f = Math.max(1, Math.min(1000, Number(args.floor) || 1)); if (args.tower === 'mestres') target.maxMestresFloor = Math.max(target.maxMestresFloor || 0, Math.min(100, f)); else { target.maxFloor = Math.max(target.maxFloor || 1, f); if (f > 100) target.lastFloorAbove100 = f; } await save(target); return { ok: true, hero: target }; }
    case 'setFloor': if (!target) return { error: 'Herói não encontrado.' }; target.floor = Math.max(1, Math.min(1000, Number(args.floor) || 1)); target.location = target.floor === 100 ? 'luar' : 'tower'; await save(target); return { ok: true, hero: target };
    case 'giveTool': if (!target) return { error: 'Herói não encontrado.' }; if (!['machado', 'picareta'].includes(args.tool)) return { error: 'Ferramenta inválida.' }; target.tools[args.tool].owned = true; await save(target); return { ok: true, hero: target };
    case 'ban': { const acc = await store.findAccountByUsername(args.username || (target && target.account)); if (!acc) return { error: 'Conta não encontrada.' }; await store.setBanned(acc.username, true); return { ok: true }; }
    case 'unban': { const acc = await store.findAccountByUsername(args.username || (target && target.account)); if (!acc) return { error: 'Conta não encontrada.' }; await store.setBanned(acc.username, false); return { ok: true }; }
    case 'resetServer': await store.resetAll(); rooms.clear(); onlineHeroes.clear(); chatMessages.length = 0; return { ok: true };
    case 'listPix': return { ok: true, orders: pendingPix };
    case 'pixGrant': { const o = pendingPix.find(x => x.id === args.id); if (!o) return { error: 'Pedido não encontrado.' }; const h = await store.findCharacterByHeroName(o.hero); if (!h) return { error: 'Herói não encontrado.' }; h.diamonds += o.diamonds; o.status = 'granted'; await save(h); return { ok: true, hero: h }; }
    default: return { error: `Comando ADM desconhecido: ${command}` };
  }
}
app.post('/api/admin/command', requireAuth, requireAdmin, requireHero, async (req, res) => {
  const { command, ...args } = req.body || {};
  const out = await adminCommand(req.session, req.hero, command, args);
  if (out.error) return res.status(400).json(out);
  res.json(out);
});

// ---------------------------------------------------------------- socket.io
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

io.use((socket, next) => {
  const token = socket.handshake.auth && socket.handshake.auth.token;
  const s = token && sessions.get(token);
  if (!s) return next(new Error('Não autenticado.'));
  socket.session = s;
  next();
});

io.on('connection', async (socket) => {
  const s = socket.session;
  noteReturn(s.username);
  let hero = null;
  if (s.characterId) {
    hero = await store.findCharacterById(s.characterId);
    if (hero) {
      onlineHeroes.set(hero.username, { hero, socketId: socket.id, location: hero.location, floor: hero.floor });
      socket.join(roomKey(hero.location, hero.floor));
    }
  }
  socket.emit('hero', { hero });

  const needHero = () => {
    if (!hero) { socket.emit('toast', { text: 'Selecione um personagem primeiro.' }); return null; }
    return hero;
  };
  const saveHero = async () => { if (hero) await store.saveCharacter(hero); };
  const emitRoom = () => {
    if (!hero) return;
    const room = getRoom(hero.location, hero.floor);
    socket.emit('floor', {
      hero,
      room: {
        floor: hero.floor, location: hero.location, name: game.floorName(hero.floor),
        monsters: room.monsters, chests: room.chests,
        players: [...onlineHeroes.values()].filter(p => p.location === hero.location && p.floor === hero.floor).map(p => p.hero.username),
      },
    });
  };

  socket.on('move', (d) => {
    if (!needHero()) return;
    hero.x = Number(d.x) || 0; hero.y = Number(d.y) || 0;
    socket.to(roomKey(hero.location, hero.floor)).emit('floor', { hero: { username: hero.username, x: hero.x, y: hero.y }, room: null });
  });

  socket.on('changeFloor', async (d) => {
    if (!needHero()) return;
    const f = Math.max(1, Math.min(1000, Number(d.floor) || 1));
    if (f > (hero.maxFloor || 1)) return socket.emit('toast', { text: 'Andar ainda bloqueado.' });
    if (f > 100 && hero.location === 'city') {
      hero.location = 'luar'; hero.floor = 100;
      await saveHero(); emitRoom();
      return socket.emit('toast', { text: 'Você chegou à Cidade Luar (andar 100). Use o portal Subir para ir além.' });
    }
    socket.leave(roomKey(hero.location, hero.floor));
    hero.location = f === 100 ? 'luar' : 'tower'; hero.floor = f;
    if (f > 100) hero.lastFloorAbove100 = Math.max(hero.lastFloorAbove100 || 100, f);
    socket.join(roomKey(hero.location, hero.floor));
    await saveHero(); emitRoom();
  });

  socket.on('enterTower', async (d) => {
    if (!needHero()) return;
    const f = Math.max(1, Math.min(1000, Number(d.floor) || 1));
    if (f > (hero.maxFloor || 1)) return socket.emit('toast', { text: 'Andar ainda bloqueado. Suba andar por andar.' });
    socket.leave(roomKey(hero.location, hero.floor));
    hero.location = f === 100 ? 'luar' : 'tower'; hero.floor = f;
    if (f > 100) hero.lastFloorAbove100 = Math.max(hero.lastFloorAbove100 || 100, f);
    socket.join(roomKey(hero.location, hero.floor));
    await saveHero(); emitRoom();
  });

  socket.on('luarPortal', async (d) => {
    if (!needHero()) return;
    if (hero.location !== 'luar') return socket.emit('toast', { text: 'Os portais ficam na Cidade Luar.' });
    socket.leave(roomKey(hero.location, hero.floor));
    if (d.dir === 'down') { hero.location = 'tower'; hero.floor = 99; }
    else { const f = Math.max(101, hero.lastFloorAbove100 || 101); hero.location = 'tower'; hero.floor = Math.min(1000, f); }
    socket.join(roomKey(hero.location, hero.floor));
    await saveHero(); emitRoom();
  });

  socket.on('enterMestres', async (d) => {
    if (!needHero()) return;
    if (hero.location !== 'luar') return socket.emit('toast', { text: 'A Torre dos Mestres só é acessada pela Cidade Luar.' });
    const f = Math.max(1, Math.min(100, Number(d.floor) || 1));
    if (f > Math.max(1, hero.maxMestresFloor || 0)) return socket.emit('toast', { text: 'Andar ainda bloqueado na Torre dos Mestres.' });
    socket.leave(roomKey(hero.location, hero.floor));
    hero.location = 'mestres'; hero.floor = f;
    socket.join(roomKey(hero.location, hero.floor));
    await saveHero(); emitRoom();
  });

  socket.on('goCity', async () => {
    if (!needHero()) return;
    socket.leave(roomKey(hero.location, hero.floor));
    hero.location = 'city'; hero.floor = 1;
    socket.join(roomKey(hero.location, hero.floor));
    await saveHero(); emitRoom();
  });

  socket.on('attack', async (d) => {
    if (!needHero() || hero.dead) return;
    if (hero.location !== 'tower' && hero.location !== 'mestres') return;
    const room = getRoom(hero.location, hero.floor);
    const m = room.monsters.find(x => x.id === d.monsterId);
    if (!m) return;
    if (hero.mp < 3) return socket.emit('toast', { text: 'MP insuficiente.' });
    hero.mp -= 3;
    const dmg = Math.max(1, game.heroDamage(hero) - m.def);
    m.hp -= dmg;
    socket.emit('hero', { hero });
    if (m.hp > 0) {
      // contra-ataque do monstro
      const mdmg = Math.max(1, Math.round(m.dmg - hero.attrs.Defesa * 0.5 - (hero.passives.Defesa || 0) * 2));
      hero.hp -= mdmg;
      if (hero.hp <= 0) return die(hero, socket);
      socket.emit('hero', { hero });
      return;
    }
    // monstro morto
    room.monsters = room.monsters.filter(x => x.id !== m.id);
    const bonus = game.vipBonuses(hero);
    const xpGain = Math.round(m.xp * (1 + bonus.xp) * (1 + (hero.passives['Ganho de XP'] || 0) * 0.05));
    const goldGain = Math.round(m.gold * (1 + bonus.gold) * (1 + (hero.passives['Ganho de Ouro'] || 0) * 0.05));
    hero.xp += xpGain;
    hero.gold += goldGain;
    let leveled = false;
    while (hero.xp >= hero.xpNext) {
      hero.xp -= hero.xpNext; hero.level += 1; hero.xpNext = game.xpNextForLevel(hero.level); leveled = true;
    }
    if (leveled) {
      game.recomputeMaxHpMp(hero);
      socket.emit('toast', { text: `Parabéns, ${hero.username}! Level up!` });
    }
    // drops
    const dropChance = 0.10 * (1 + bonus.drop);
    let item = null;
    if (m.isBoss || Math.random() < dropChance) item = game.rollDrop(hero.floor, m.isBoss);
    if (item) hero.inventory.push(item);
    if (m.isBoss) hero.diamonds += 3; // boss sempre dá 3 💎
    const rune = game.rollRuneDrop(m.isBoss);
    if (rune) hero.runes.push(rune);
    const mats = game.rollMaterials(hero.floor, m.isBoss);
    for (const [k, v] of Object.entries(mats)) hero.materials[k] = (hero.materials[k] || 0) + v;
    // desbloquear o próximo andar ao limpar o andar (matou todos)
    if (room.monsters.length === 0) {
      hero.cleared[`${hero.location}:${hero.floor}`] = true;
      if (hero.location === 'tower' && hero.floor < 1000) hero.maxFloor = Math.max(hero.maxFloor || 1, hero.floor + 1);
      if (hero.location === 'mestres' && hero.floor < 100) hero.maxMestresFloor = Math.max(hero.maxMestresFloor || 0, hero.floor + 1);
      socket.emit('toast', { text: `Andar ${hero.floor} limpo! O próximo andar foi desbloqueado.` });
    }
    await saveHero();
    socket.emit('hero', { hero });
    emitRoom();
  });

  socket.on('openChest', async (d) => {
    if (!needHero()) return;
    const room = getRoom(hero.location, hero.floor);
    const chest = room.chests.find(c => c.id === d.chestId);
    if (!chest || chest.opened) return socket.emit('toast', { text: 'Baú já aberto ou inexistente.' });
    chest.opened = true;
    const loot = game.chestLoot(hero.floor, hero);
    hero.gold += loot.gold;
    for (const it of loot.items) {
      if (it.material) hero.materials[it.material] = (hero.materials[it.material] || 0) + it.qty;
      else hero.inventory.push(it);
    }
    await saveHero();
    socket.emit('chestOpened', { chestId: chest.id });
    socket.emit('chestLoot', { loot });
    socket.emit('hero', { hero });
  });

  socket.on('chat', (d) => {
    if (!needHero()) return;
    const ch = ['local', 'global', 'guilda', 'privado'].includes(d.channel) ? d.channel : 'global';
    const text = String(d.text || '').trim().slice(0, 300);
    if (!text) return;
    if (ch === 'guilda' && !hero.guild) return socket.emit('toast', { text: 'Você não está numa guilda.' });
    const msg = { ...chatSender(hero), text, channel: ch, to: d.to || null, location: hero.location, guild: hero.guild || null };
    pushChat(msg);
    io.emit('chat', msg);
  });

  socket.on('pvp', (d) => {
    if (!needHero()) return;
    hero.pvp = Boolean(d.on);
    io.to(roomKey(hero.location, hero.floor)).emit('pvp', { name: hero.username, on: hero.pvp });
  });

  socket.on('trade', (d) => {
    if (!needHero()) return;
    const target = onlineHeroes.get(d.to);
    if (!target) return socket.emit('toast', { text: 'Jogador offline ou inexistente.' });
    pendingTrades.set(d.to, { from: hero.username, offer: d.offer || {} });
    io.to(target.socketId).emit('toast', { text: `${hero.username} quer negociar com você. Use tradeAccept ou tradeDecline.` });
  });
  socket.on('tradeAccept', async () => {
    if (!needHero()) return;
    const t = pendingTrades.get(hero.username);
    if (!t) return socket.emit('toast', { text: 'Nenhuma troca pendente.' });
    pendingTrades.delete(hero.username);
    const from = onlineHeroes.get(t.from);
    if (!from) return socket.emit('toast', { text: 'O outro jogador saiu.' });
    const offer = t.offer || {};
    // confirmação dos dois lados: aceitar aqui conclui a troca da oferta enviada
    const fromHero = from.hero;
    if ((offer.gold || 0) > 0) {
      if (fromHero.gold < offer.gold) return socket.emit('toast', { text: 'O outro jogador não tem esse ouro.' });
      fromHero.gold -= offer.gold; hero.gold += offer.gold;
    }
    if ((offer.diamonds || 0) > 0) {
      if (fromHero.diamonds < offer.diamonds) return socket.emit('toast', { text: 'O outro jogador não tem esses diamantes.' });
      fromHero.diamonds -= offer.diamonds; hero.diamonds += offer.diamonds;
    }
    for (const itemId of offer.itemIds || []) {
      const idx = fromHero.inventory.findIndex(i => i.id === itemId);
      if (idx !== -1) { const [it] = fromHero.inventory.splice(idx, 1); hero.inventory.push(it); }
    }
    await store.saveCharacter(fromHero);
    await saveHero();
    socket.emit('toast', { text: 'Troca concluída!' });
    io.to(from.socketId).emit('toast', { text: 'Troca concluída!' });
    socket.emit('hero', { hero });
  });
  socket.on('tradeDecline', () => {
    if (!needHero()) return;
    const t = pendingTrades.get(hero.username);
    if (!t) return;
    pendingTrades.delete(hero.username);
    const from = onlineHeroes.get(t.from);
    if (from) io.to(from.socketId).emit('toast', { text: `${hero.username} recusou a troca.` });
  });

  socket.on('buyShop', async (d) => {
    if (!needHero()) return;
    let stock = shopStock.get(hero.username);
    if (!stock) {
      stock = Array.from({ length: 6 }, () => game.newItem({ slot: game.SLOTS[game.randInt(0, game.SLOTS.length - 1)], rarity: game.rollRarityDrop(), level: hero.level, className: hero.className }));
      stock.forEach(it => { it.price = Math.round(it.power * 12 * (1 + it.rarity)); });
      shopStock.set(hero.username, stock);
    }
    const item = stock.find(i => i.id === d.itemId);
    if (!item) return socket.emit('toast', { text: 'Item não está na loja.' });
    if (hero.gold < item.price) return socket.emit('toast', { text: 'Ouro insuficiente.' });
    hero.gold -= item.price;
    hero.inventory.push(item);
    shopStock.set(hero.username, stock.filter(i => i.id !== item.id));
    await saveHero();
    socket.emit('hero', { hero });
    socket.emit('toast', { text: `Você comprou ${item.name}!` });
  });

  socket.on('createWing', async (d) => {
    if (!needHero()) return;
    const key = d.key;
    const w = game.WINGS[key];
    if (!w || w.mythic) return socket.emit('toast', { text: 'Asa inválida para criação.' });
    if (hero.ascensions < 7) return socket.emit('toast', { text: 'Asas exigem 7 ascensões.' });
    if (hero.wings.includes(key)) return socket.emit('toast', { text: 'Você já tem essa asa.' });
    for (const [mat, qty] of Object.entries(w.cost)) {
      if (mat === 'gold') { if (hero.gold < qty) return socket.emit('toast', { text: 'Ouro insuficiente.' }); }
      else if ((hero.materials[mat] || 0) < qty) return socket.emit('toast', { text: `Faltam materiais: ${mat}.` });
    }
    for (const [mat, qty] of Object.entries(w.cost)) {
      if (mat === 'gold') hero.gold -= qty; else hero.materials[mat] -= qty;
    }
    hero.wings.push(key);
    await saveHero();
    socket.emit('hero', { hero });
    socket.emit('toast', { text: `Você criou ${w.name}!` });
  });
  socket.on('equipWing', async (d) => {
    if (!needHero()) return;
    if (!hero.wings.includes(d.key)) return socket.emit('toast', { text: 'Você não tem essa asa.' });
    hero.wing = d.key;
    game.recomputeMaxHpMp(hero);
    await saveHero();
    socket.emit('hero', { hero });
  });
  socket.on('upgradeWing', async () => {
    if (!needHero()) return;
    if (!hero.wing) return socket.emit('toast', { text: 'Nenhuma asa equipada.' });
    const lvl = (hero.wingLevels[hero.wing] || 0) + 1;
    const cost = lvl * 5000;
    if (hero.gold < cost) return socket.emit('toast', { text: 'Ouro insuficiente.' });
    hero.gold -= cost;
    hero.wingLevels[hero.wing] = lvl;
    await saveHero();
    socket.emit('hero', { hero });
  });

  socket.on('save', async (d) => {
    if (!needHero()) return;
    const incoming = d.hero;
    if (!incoming || incoming.username !== hero.username) return;
    Object.assign(hero, incoming);
    hero.account = s.username;
    game.recomputeMaxHpMp(hero);
    await saveHero();
  });

  socket.on('buyUpgrade', async (d) => {
    if (!needHero()) return;
    const kind = d.kind; // attacks | magics | passives
    const name = d.name;
    const table = kind === 'magics' ? hero.magics : kind === 'passives' ? hero.passives : hero.attacks;
    if (!table || !(name in table)) return socket.emit('toast', { text: 'Melhoria inválida.' });
    const cost = game.upgradeCost(hero, kind, name);
    if (hero.gold < cost) return socket.emit('toast', { text: 'Ouro insuficiente.' });
    hero.gold -= cost;
    table[name] += 1;
    game.recomputeMaxHpMp(hero);
    await saveHero();
    socket.emit('hero', { hero });
  });

  socket.on('ascend', async () => {
    if (!needHero()) return;
    const out = game.ascendHero(hero);
    if (!out.ok) return socket.emit('toast', { text: out.error });
    await saveHero();
    socket.emit('hero', { hero });
    socket.emit('toast', { text: `Ascensão ${out.ascensions} concluída! Fale com Seraphina para ascender de novo.` });
  });

  socket.on('admin', async (d) => {
    if (!s.isAdmin) return socket.emit('toast', { text: 'Só o ADM pode usar isso.' });
    if (!needHero()) return;
    const { command, ...args } = d || {};
    const out = await adminCommand(s, hero, command, args);
    if (out.error) return socket.emit('toast', { text: out.error });
    socket.emit('hero', { hero: out.hero || hero });
    socket.emit('toast', { text: `ADM: ${command} executado.` });
  });

  socket.on('disconnect', () => {
    if (hero) {
      onlineHeroes.delete(hero.username);
      socket.to(roomKey(hero.location, hero.floor)).emit('playerLeave', { name: hero.username });
      noteDisconnect(s.username);
      store.saveCharacter(hero).catch(() => {});
    }
  });

  // ---------------------------------------------------------------- morte (4s, respawn com Automático OFF)
  async function die(h, sock) {
    h.dead = true;
    h.hp = 0;
    const above100 = h.location === 'mestres' || (h.location === 'tower' && h.floor > 100);
    const respawnLoc = above100 ? 'luar' : 'city';
    sock.emit('toast', { text: '☠️ Você morreu' });
    await store.saveCharacter(h);
    setTimeout(async () => {
      h.dead = false;
      h.location = respawnLoc;
      h.floor = respawnLoc === 'luar' ? 100 : 1;
      h.auto = false; // Automático desliga após a morte e fica desligado
      game.recomputeMaxHpMp(h);
      h.hp = h.maxHp; h.mp = h.maxMp;
      await store.saveCharacter(h);
      sock.emit('hero', { hero: h });
      sock.emit('toast', { text: 'Você renasceu' });
      emitRoom();
    }, 4000);
  }
});

// ---------------------------------------------------------------- boot
(async () => {
  const db = await store.init();
  server.listen(PORT, () => {
    console.log(`[torre] servidor no ar na porta ${PORT} (db=${db}) — ${VERSION.version}`);
  });
})();
