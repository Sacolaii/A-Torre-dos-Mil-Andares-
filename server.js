// A Torre dos Mil Andares — VERSÃO ANTIGA — servidor Node.js + Express + Socket.IO + PostgreSQL.
// Este repo agora contém a VERSÃO ANTIGA (a do servidor Muse), substituindo a v56 do Render.
// Regras da versão antiga: até 2 heróis por conta, XP de monstro 10%, baús raros,
// andar 100 = Cidade Luar, Torre dos Mestres, Divino nunca dropa, VIP sem dano,
// Torre dos Recursos, chat com limpeza, guildas, títulos (40), ADM completo.
// Banco: DATABASE_URL (Neon). Sem DATABASE_URL, fallback em arquivo JSON local
// (data/local-db.json) para desenvolvimento — o progresso sobrevive ao reinício.
// NUNCA coloque senha, chave Pix ou token neste arquivo. Tudo vem de variável de ambiente.
const express = require('express');
const http = require('http');
const path = require('path');
const crypto = require('crypto');
const fs = require('fs');
const bcrypt = require('bcryptjs');
const { Server } = require('socket.io');
const G = require('./src/game');
// Versão do app (public/version.json) — o cliente compara e recarrega quando muda.
let APP_VERSION = { version: '2026-12-20-antiga-v1', build: 1 };
try { const v = JSON.parse(fs.readFileSync(path.join(__dirname, 'public', 'version.json'), 'utf8')); if (v && v.version) APP_VERSION = v; } catch (e) {}

const PORT = process.env.PORT || 10000;
const SECRET = process.env.SESSION_SECRET || 'torre-dev-secret-troque-no-render';
const LOCAL_DB_PATH = process.env.LOCAL_DB_PATH || path.join(__dirname, 'data', 'local-db.json');
// Pix MANUAL do Magno (só via variável de ambiente — NUNCA coloque a chave real aqui).
const PIX_MANUAL = {
  qrImageUrl: process.env.PIX_QR_IMAGE_URL || '',
  copyPaste: process.env.PIX_COPY_PASTE || '',
  receiver: process.env.PIX_RECEIVER || '',
};
const MP_TOKEN = process.env.MERCADO_PAGO_ACCESS_TOKEN || '';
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

// ---------- Banco (Postgres ou JSON local) ----------
let pool = null;
function ensurePool() {
  if (pool || !process.env.DATABASE_URL) return pool;
  try {
    const { Pool } = require('pg');
    pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
  } catch (e) { console.log('pg indisponível, usando JSON local:', e.message); pool = null; }
  return pool;
}
ensurePool();
// Fallback local: tudo em memória + arquivo JSON (data/local-db.json).
// accounts: login minúsculo -> {username, passhash, email, selectedHero, chatVisibleFrom, lastSeen}
// chars: login minúsculo -> Map(nome do herói minúsculo -> herói)
// guilds: nome -> {name, leader, members:[nomes de herói], motto, power}
// chatLog: [{from, text, channel, to, at, isAdmin}] (máx. 500, as mais recentes)
const mem = {
  accounts: new Map(), chars: new Map(), guilds: new Map(),
  chatLog: [], pendingPix: [], trades: new Map(),
};
const banned = new Set();
let serverResetAt = null;
let localDirty = false;
let localSaveTimer = null;
function loadLocalDb() {
  try {
    if (!fs.existsSync(LOCAL_DB_PATH)) return;
    const d = JSON.parse(fs.readFileSync(LOCAL_DB_PATH, 'utf8'));
    for (const a of d.accounts || []) mem.accounts.set(String(a.username).toLowerCase(), a);
    for (const c of d.characters || []) {
      const acc = String(c.account).toLowerCase();
      if (!mem.chars.has(acc)) mem.chars.set(acc, new Map());
      mem.chars.get(acc).set(String(c.heroName).toLowerCase(), c.data);
    }
    for (const g of d.guilds || []) mem.guilds.set(g.name, g);
    for (const b of d.banned || []) banned.add(String(b).toLowerCase());
    mem.chatLog = d.chatLog || [];
    console.log('Banco local JSON carregado:', mem.accounts.size, 'contas,', [...mem.chars.values()].reduce((n, m) => n + m.size, 0), 'heróis');
  } catch (e) { console.log('Banco local JSON não carregou (começa vazio):', e.message); }
}
function saveLocalDb() {
  if (pool) return;
  localDirty = false;
  try {
    fs.mkdirSync(path.dirname(LOCAL_DB_PATH), { recursive: true });
    const characters = [];
    for (const [acc, map] of mem.chars) for (const [hn, hero] of map) characters.push({ account: acc, heroName: hero.username, data: hero });
    fs.writeFileSync(LOCAL_DB_PATH, JSON.stringify({
      accounts: [...mem.accounts.values()],
      characters,
      guilds: [...mem.guilds.values()],
      banned: [...banned],
      chatLog: mem.chatLog.slice(-500),
    }, null, 2));
  } catch (e) { console.log('Salvar banco local falhou:', e.message); }
}
function markLocalDirty() {
  if (pool) return;
  localDirty = true;
  if (!localSaveTimer) localSaveTimer = setTimeout(() => { localSaveTimer = null; if (localDirty) saveLocalDb(); }, 500);
}
loadLocalDb();
// ---------- ADM: só a conta 'sacola' (case-insensitive) é admin. Nunca confie no cliente. ----------
const ADMIN_USER = 'sacola';
const isAdmin = (u) => String(u || '').toLowerCase() === ADMIN_USER;
async function dbInit() {
  if (!ensurePool()) return;
  try {
    await pool.query(`CREATE TABLE IF NOT EXISTS accounts (id SERIAL PRIMARY KEY, username TEXT UNIQUE NOT NULL, passhash TEXT NOT NULL, created_at TIMESTAMPTZ DEFAULT NOW());
    CREATE TABLE IF NOT EXISTS characters (id SERIAL PRIMARY KEY, account_id INT REFERENCES accounts(id) ON DELETE CASCADE, hero_name TEXT UNIQUE NOT NULL, data JSONB NOT NULL, updated_at TIMESTAMPTZ DEFAULT NOW());
    CREATE TABLE IF NOT EXISTS guilds (id SERIAL PRIMARY KEY, name TEXT UNIQUE NOT NULL, leader TEXT NOT NULL, members JSONB NOT NULL DEFAULT '[]', motto TEXT NOT NULL DEFAULT '', power INT NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS banned (username TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS chat_messages (id SERIAL PRIMARY KEY, channel TEXT NOT NULL, sender TEXT NOT NULL, target TEXT, text TEXT NOT NULL, at BIGINT NOT NULL, is_admin BOOLEAN DEFAULT FALSE, vip TEXT);
    ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS vip TEXT;
    ALTER TABLE accounts ADD COLUMN IF NOT EXISTS email TEXT;
    ALTER TABLE accounts ADD COLUMN IF NOT EXISTS selected_hero TEXT;
    ALTER TABLE accounts ADD COLUMN IF NOT EXISTS chat_visible_from BIGINT NOT NULL DEFAULT 0;
    ALTER TABLE accounts ADD COLUMN IF NOT EXISTS last_seen BIGINT NOT NULL DEFAULT 0;
    ALTER TABLE guilds ADD COLUMN IF NOT EXISTS motto TEXT NOT NULL DEFAULT '';
    CREATE UNIQUE INDEX IF NOT EXISTS accounts_email_unique ON accounts(email) WHERE email IS NOT NULL;`);
    // Migração da tabela antiga 'heroes' (1 herói por conta) para 'characters':
    // cada herói vira um personagem da conta; o selecionado passa a ser ele.
    const hasOld = await pool.query("SELECT 1 FROM information_schema.tables WHERE table_name='heroes'");
    if (hasOld.rows[0]) {
      await pool.query(`INSERT INTO characters(account_id, hero_name, data)
        SELECT account_id, data->>'username', data FROM heroes
        ON CONFLICT (hero_name) DO NOTHING`);
      await pool.query(`UPDATE accounts a SET selected_hero = h.data->>'username'
        FROM heroes h WHERE h.account_id = a.id AND a.selected_hero IS NULL`);
      console.log('Migração heroes -> characters feita');
    }
    const br = await pool.query('SELECT username FROM banned'); br.rows.forEach(r => banned.add(String(r.username).toLowerCase()));
    console.log('Postgres pronto');
  } catch (e) { console.log('Postgres falhou, usando JSON local:', e.message); pool = null; }
}
// Garante os campos novos da versão antiga num herói carregado (heróis
// antigos, da v56 ou do início da versão antiga, não têm esses campos).
// Também migra ancestralFloor -> mestresFloor (a Torre Ancestral virou
// Torre dos Mestres, que só entra pela Cidade Luar).
function ensureHeroDefaults(hero) {
  if (!hero) return hero;
  if (hero.ancestralFloor !== undefined || hero.maxAncestralFloor !== undefined) {
    hero.mestresFloor = hero.mestresFloor || hero.ancestralFloor || 0;
    hero.maxMestresFloor = hero.maxMestresFloor || hero.maxAncestralFloor || 0;
    delete hero.ancestralFloor; delete hero.maxAncestralFloor;
  }
  if (hero.location === 'ancestral') hero.location = 'city';
  hero.mestresFloor = hero.mestresFloor || 0;
  hero.maxMestresFloor = hero.maxMestresFloor || 0;
  hero.lastFloorAbove100 = hero.lastFloorAbove100 || 0;
  hero.diedFloor = hero.diedFloor || 0;
  hero.vip = hero.vip || null;
  hero.forgeMastery = hero.forgeMastery || 0;
  hero.equippedTitle = hero.equippedTitle || 'auto';
  hero.tools = hero.tools || { machado: { owned: false, rarity: 'Comum', xp: 0 }, picareta: { owned: false, rarity: 'Comum', xp: 0 } };
  hero.tools.machado = Object.assign({ owned: false, rarity: 'Comum', xp: 0 }, hero.tools.machado);
  hero.tools.picareta = Object.assign({ owned: false, rarity: 'Comum', xp: 0 }, hero.tools.picareta);
  hero.equippedTool = hero.equippedTool || null;
  hero.resources = hero.resources || { madeira: {}, minerio: {} };
  hero.resources.madeira = hero.resources.madeira || {};
  hero.resources.minerio = hero.resources.minerio || {};
  hero.resourcePets = hero.resourcePets || { corte: null, mineracao: null };
  hero.storageCentral = hero.storageCentral || [];
  hero.storageLuar = hero.storageLuar || [];
  hero.materials = hero.materials || { pena: 0, nucleo: 0, chaos: 0, essencia: 0, joia: 0, artefato: 0 };
  hero.runes = hero.runes || [];
  hero.wings = hero.wings || [];
  hero.wingLevels = hero.wingLevels || {};
  hero.zodiac = hero.zodiac || {};
  hero.zodiacPoints = hero.zodiacPoints || 0;
  hero.guild = hero.guild || null;
  return hero;
}
// ---------- Contas e personagens (ATÉ 2 heróis por conta) ----------
async function accountId(username) {
  if (!pool) return null;
  const r = await pool.query('SELECT id FROM accounts WHERE lower(username)=$1', [String(username || '').toLowerCase()]);
  return r.rows[0]?.id || null;
}
async function listHeroes(account) {
  // Todos os heróis da conta (máx. 2), com o selecionado marcado.
  const low = String(account || '').toLowerCase();
  if (pool) {
    const r = await pool.query(`SELECT c.data, a.selected_hero FROM characters c
      JOIN accounts a ON a.id=c.account_id WHERE lower(a.username)=$1 ORDER BY c.id`, [low]);
    return r.rows.map(x => ({ hero: ensureHeroDefaults(x.data), selected: x.selected_hero && String(x.selected_hero).toLowerCase() === String(x.data.username || '').toLowerCase() }));
  }
  const map = mem.chars.get(low);
  const acc = mem.accounts.get(low);
  if (!map) return [];
  return [...map.values()].map(h => ({ hero: ensureHeroDefaults(h), selected: acc && acc.selectedHero && String(acc.selectedHero).toLowerCase() === String(h.username || '').toLowerCase() }));
}
async function loadHero(account) {
  // O herói SELECIONADO da conta (o da aba de seleção de personagem).
  const list = await listHeroes(account);
  if (!list.length) return null;
  const sel = list.find(x => x.selected);
  return (sel || list[0]).hero;
}
async function loadHeroByName(account, heroName) {
  const low = String(heroName || '').toLowerCase();
  const list = await listHeroes(account);
  const f = list.find(x => String(x.hero.username || '').toLowerCase() === low);
  return f ? f.hero : null;
}
async function setSelectedHero(account, heroName) {
  const low = String(account || '').toLowerCase();
  if (pool) {
    const id = await accountId(account);
    if (!id) return false;
    await pool.query('UPDATE accounts SET selected_hero=$1 WHERE id=$2', [heroName, id]);
    return true;
  }
  const acc = mem.accounts.get(low);
  if (!acc) return false;
  acc.selectedHero = heroName; markLocalDirty();
  return true;
}
async function saveHero(account, hero, opts) {
  // Herói morrendo: NÃO grava HP 0 no banco — a morte só termina 4 s
  // depois do golpe fatal (para a animação de morte aparecer); se o
  // auto-save gravasse HP 0 nesse intervalo, o herói voltaria morto.
  if (hero._dying) return true;
  hero.title = G.floorTitle(hero.floor);
  if (!hero.username) hero.username = account;
  hero.account = account;
  ensureHeroDefaults(hero);
  // ARMA DE OUTRA CLASSE NÃO EQUIPA: se a arma equipada é de outra
  // classe (ex.: um Arco no Guerreiro, depois de trocar de classe no
  // ADM), ela volta para a mochila — desde que caiba (40). Se a mochila
  // estiver cheia, fica equipada para não perder o item.
  const eqW = hero.equipment && hero.equipment.Arma;
  if (eqW && eqW.weaponClass && eqW.weaponClass !== hero.className && (hero.inventory || []).length < 40) {
    hero.inventory.push(eqW); delete hero.equipment.Arma;
  }
  // BARREIRA DE PROTEÇÃO (vale em todo save): o nome do herói NUNCA pode
  // passar a ser um nome que já pertence a OUTRA conta. Um save comum
  // NUNCA muda o nome do herói guardado: só o comando ADM 'renameHero'
  // (opts.allowRename) pode mudar o nome.
  const existing = await loadHeroByName(account, hero.username);
  if (existing && !opts?.allowRename) {
    const storedName = String(existing.username || '').toLowerCase();
    const newName = String(hero.username || '').toLowerCase();
    if (storedName !== newName) {
      console.log('saveHero BLOQUEADO: save comum não muda o nome do herói');
      return false;
    }
  }
  const owner = await heroNameOwner(hero.username);
  if (owner && owner.toLowerCase() !== String(account).toLowerCase()) {
    console.log('saveHero BLOQUEADO: nome "' + hero.username + '" já é da conta ' + owner);
    return false;
  }
  if (pool) {
    const id = await accountId(account);
    if (!id) return false;
    await pool.query(`INSERT INTO characters(account_id, hero_name, data) VALUES($1,$2,$3)
      ON CONFLICT(hero_name) DO UPDATE SET data=$3, updated_at=NOW()`, [id, hero.username, hero]);
  } else {
    const low = String(account).toLowerCase();
    if (!mem.chars.has(low)) mem.chars.set(low, new Map());
    mem.chars.get(low).set(String(hero.username).toLowerCase(), hero);
    markLocalDirty();
  }
  return true;
}
async function deleteHero(account, heroName) {
  const low = String(account || '').toLowerCase();
  if (pool) {
    await pool.query("DELETE FROM characters WHERE hero_name=$1 AND account_id=(SELECT id FROM accounts WHERE lower(username)=$2)", [heroName, low]);
    const acc = await findAccount(account);
    if (acc && acc.selected_hero && String(acc.selected_hero).toLowerCase() === String(heroName).toLowerCase()) {
      const rest = await listHeroes(account);
      await setSelectedHero(account, rest.length ? rest[0].hero.username : null);
    }
  } else {
    mem.chars.get(low)?.delete(String(heroName).toLowerCase());
    const acc = mem.accounts.get(low);
    if (acc && acc.selectedHero && String(acc.selectedHero).toLowerCase() === String(heroName).toLowerCase()) {
      const rest = await listHeroes(account);
      acc.selectedHero = rest.length ? rest[0].hero.username : null;
    }
    markLocalDirty();
  }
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
function authMw(req, res, next) { const u = userFromToken(req.headers.authorization?.replace('Bearer ', '')); if (!u) return res.status(401).json({ error: 'Não logado.' }); req.user = u; next(); }
async function findAccount(username) {
  // Login sem diferenciar maiúscula/minúscula — o teclado do celular
  // capitaliza a primeira letra ("Sacola") e o login falhava com
  // "Usuário ou senha errados" mesmo com a senha certa.
  const low = String(username || '').toLowerCase();
  if (pool) { const r = await pool.query('SELECT * FROM accounts WHERE lower(username)=$1', [low]); return r.rows[0] || null; }
  return mem.accounts.get(low) || null;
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
  if (pool) { const r = await pool.query("SELECT 1 FROM characters WHERE lower(hero_name)=$1 LIMIT 1", [low]); return !!r.rows[0]; }
  for (const map of mem.chars.values()) if (map.has(low)) return true;
  return false;
}
// BARREIRA DE PROTEÇÃO — nunca dois heróis com o mesmo nome:
// devolve o LOGIN da conta dona do herói com esse nome (case-insensitive),
// ou null se o nome está livre. Vale para a conta ADM também.
async function heroNameOwner(name) {
  const low = String(name || '').toLowerCase();
  if (!low) return null;
  if (pool) { const r = await pool.query("SELECT a.username AS account FROM characters c JOIN accounts a ON a.id=c.account_id WHERE lower(c.hero_name)=$1 LIMIT 1", [low]); return r.rows[0]?.account || null; }
  for (const [acc, map] of mem.chars) if (map.has(low)) return acc;
  return null;
}
async function getChatVisibleFrom(account) {
  const low = String(account || '').toLowerCase();
  if (pool) { const r = await pool.query('SELECT chat_visible_from FROM accounts WHERE lower(username)=$1', [low]); return r.rows[0]?.chat_visible_from || 0; }
  return mem.accounts.get(low)?.chatVisibleFrom || 0;
}
async function setChatVisibleFrom(account, ts) {
  const low = String(account || '').toLowerCase();
  if (pool) { await pool.query('UPDATE accounts SET chat_visible_from=$1 WHERE lower(username)=$2', [ts, low]); return; }
  const acc = mem.accounts.get(low);
  if (acc) { acc.chatVisibleFrom = ts; markLocalDirty(); }
}
async function setLastSeen(account, ts) {
  const low = String(account || '').toLowerCase();
  if (pool) { await pool.query('UPDATE accounts SET last_seen=$1 WHERE lower(username)=$2', [ts, low]); return; }
  const acc = mem.accounts.get(low);
  if (acc) { acc.lastSeen = ts; markLocalDirty(); }
}
async function getLastSeen(account) {
  const low = String(account || '').toLowerCase();
  if (pool) { const r = await pool.query('SELECT last_seen FROM accounts WHERE lower(username)=$1', [low]); return r.rows[0]?.last_seen || 0; }
  return mem.accounts.get(low)?.lastSeen || 0;
}

// Criar conta: só LOGIN + SENHA + EMAIL. NÃO cria o herói aqui.
// O cliente volta automaticamente para a tela de login; depois de entrar,
// uma conta sem herói cai na seleção de personagem (ver /api/create-character).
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
  else { mem.accounts.set(username, { username, passhash: hash, email, selectedHero: null, chatVisibleFrom: 0, lastSeen: 0 }); markLocalDirty(); }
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
  const chars = await listHeroes(uname);
  const hero = chars.length ? (chars.find(x => x.selected) || chars[0]).hero : null;
  // Chat: quem ficou fora mais de 1 minuto volta com o chat limpo — só vê
  // mensagens enviadas depois que voltou. (Quem voltou em menos de 1 min
  // mantém o chat como estava.)
  const now = Date.now();
  const lastSeen = await getLastSeen(uname);
  if (lastSeen && now - lastSeen > 60000) await setChatVisibleFrom(uname, now);
  await setLastSeen(uname, now);
  res.json({
    token: tokenFor(uname),
    hero,
    characters: chars.map(x => ({ name: x.hero.username, className: x.hero.className, level: x.hero.level, floor: x.hero.floor, ascensions: x.hero.ascensions || 0, selected: x.selected })),
    needsCharacter: chars.length === 0,
  });
  } catch (e) { console.log('login erro:', e.message); res.status(500).json({ error: 'Erro no servidor. Tente de novo.' }); }
});
// Criar o herói (depois do login, na seleção de personagem).
// Nome do herói é escolhido pelo jogador, separado do login: 5 a 16 letras,
// e não pode repetir o nome de outro herói (case-insensitive).
// ATÉ 2 heróis por conta — o segundo é criado na mesma seleção.
async function createCharacterHandler(req, res) {
  try {
  const { className, heroName } = req.body || {};
  const name = String(heroName || '').trim();
  if (!G.CLASSES[className]) return res.status(400).json({ error: 'Escolha uma classe.' });
  if (name.length < 5 || name.length > 16) return res.status(400).json({ error: 'O nome do herói precisa ter de 5 a 16 letras.' });
  if (await heroNameTaken(name)) return res.status(400).json({ error: 'Nome de personagem já existe.' });
  const existing = await listHeroes(req.user);
  if (existing.length >= 2) return res.status(400).json({ error: 'Você já tem 2 heróis (o máximo por conta).' });
  const hero = G.newHero(req.user, className, name);
  // A barreira do saveHero é a última checagem: se o nome foi tomado por
  // outra conta entre a checagem acima e o save (duas telas ao mesmo
  // tempo), o herói NÃO é criado.
  if (!await saveHero(req.user, hero)) return res.status(400).json({ error: 'Nome de personagem já existe.' });
  await setSelectedHero(req.user, hero.username);
  res.json({ token: tokenFor(req.user), hero });
  } catch (e) { console.log('create-character erro:', e.message); res.status(500).json({ error: 'Erro no servidor. Tente de novo.' }); }
}
app.post('/api/create-character', authMw, createCharacterHandler);
app.post('/api/create-hero', authMw, createCharacterHandler); // alias antigo
app.get('/api/characters', authMw, async (req, res) => {
  try {
    const chars = await listHeroes(req.user);
    res.json({ characters: chars.map(x => ({ name: x.hero.username, className: x.hero.className, level: x.hero.level, floor: x.hero.floor, ascensions: x.hero.ascensions || 0, selected: x.selected })) });
  } catch (e) { res.status(500).json({ error: 'Erro no servidor. Tente de novo.' }); }
});
app.post('/api/select-character', authMw, async (req, res) => {
  try {
    const name = String(req.body?.heroName || req.body?.name || '').trim();
    if (!name) return res.status(400).json({ error: 'Informe o nome do herói.' });
    const hero = await loadHeroByName(req.user, name);
    if (!hero) return res.status(404).json({ error: 'Herói não encontrado nesta conta.' });
    await setSelectedHero(req.user, hero.username);
    res.json({ ok: true, hero });
  } catch (e) { res.status(500).json({ error: 'Erro no servidor. Tente de novo.' }); }
});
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
    const storedSave = await loadHeroByName(req.user, hero.username) || await loadHero(req.user);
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
// ---------- Ranking: 4 abas, só o nome do personagem (sem level e sem título) ----------
async function allHeroes() {
  let heroes = [];
  if (pool) { const r = await pool.query('SELECT data FROM heroes'); heroes = r.rows.map(x => ensureHeroDefaults(x.data)); }
  else for (const map of mem.chars.values()) for (const h of map.values()) heroes.push(ensureHeroDefaults(h));
  for (const p of online.values()) if (p.hero) heroes = heroes.filter(h => h.username !== p.hero.username).concat([p.hero]);
  return heroes;
}
async function computeRanking(tab) {
  const heroes = await allHeroes();
  if (tab === 'andar') {
    return heroes.map(h => ({ name: h.username, value: h.maxFloor || h.floor || 1, vip: G.vipActive(h) }))
      .sort((a, b) => b.value - a.value).slice(0, 50);
  }
  if (tab === 'ascensao') {
    return heroes.map(h => ({ name: h.username, value: h.ascensions || 0, vip: G.vipActive(h) }))
      .sort((a, b) => b.value - a.value).slice(0, 50);
  }
  if (tab === 'guilda') {
    const guilds = await listGuilds();
    return guilds.map(g => ({ name: g.name, value: g.power || 0, members: (g.members || []).length, motto: g.motto || '' }))
      .sort((a, b) => b.value - a.value).slice(0, 50);
  }
  // poder (padrão): poder total, contando tudo.
  return heroes.map(h => ({ name: h.username, value: G.powerOf(h), vip: G.vipActive(h) }))
    .sort((a, b) => b.value - a.value).slice(0, 50);
}
app.get('/api/ranking', async (req, res) => {
  const tab = ['poder', 'andar', 'guilda', 'ascensao'].includes(req.query.tab) ? req.query.tab : 'poder';
  res.json({ tab, ranking: await computeRanking(tab) });
});
app.get('/api/health', (req, res) => res.json({ ok: true, db: pool ? 'postgres' : 'json-local', players: online.size, resetAt: serverResetAt }));
app.get('/api/version', (req, res) => { res.set('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0'); res.json(APP_VERSION); });
// (O catch-all do SPA e o middleware de erro ficam no FIM do arquivo,
// depois de TODAS as rotas — senão engolem as rotas GET registradas depois.)

// ---------- Guildas ----------
async function listGuilds() {
  if (pool) {
    const r = await pool.query('SELECT * FROM guilds ORDER BY power DESC');
    return r.rows.map(g => ({ name: g.name, leader: g.leader, members: g.members || [], motto: g.motto || '', power: g.power || 0 }));
  }
  return [...mem.guilds.values()];
}
async function getGuild(name) {
  if (pool) { const r = await pool.query('SELECT * FROM guilds WHERE name=$1', [name]); return r.rows[0] ? { name: r.rows[0].name, leader: r.rows[0].leader, members: r.rows[0].members || [], motto: r.rows[0].motto || '', power: r.rows[0].power || 0 } : null; }
  return mem.guilds.get(name) || null;
}
async function saveGuild(g) {
  if (pool) {
    await pool.query(`INSERT INTO guilds(name, leader, members, motto, power) VALUES($1,$2,$3,$4,$5)
      ON CONFLICT(name) DO UPDATE SET leader=$2, members=$3, motto=$4, power=$5`, [g.name, g.leader, JSON.stringify(g.members || []), g.motto || '', g.power || 0]);
  } else { mem.guilds.set(g.name, g); markLocalDirty(); }
}
async function deleteGuild(name) {
  if (pool) await pool.query('DELETE FROM guilds WHERE name=$1', [name]);
  else { mem.guilds.delete(name); markLocalDirty(); }
}
async function guildPower(members) {
  // Poder da guilda = soma do poder dos membros.
  const heroes = await allHeroes();
  let total = 0;
  for (const m of members || []) {
    const h = heroes.find(x => String(x.username).toLowerCase() === String(m).toLowerCase());
    if (h) total += G.powerOf(h);
  }
  return total;
}
async function refreshGuildPower(name) {
  const g = await getGuild(name);
  if (!g) return;
  g.power = await guildPower(g.members);
  await saveGuild(g);
}
// Criar guilda: exige nível 50 e 300k de ouro (descontado). Entrar é grátis.
app.post('/api/guild/create', authMw, async (req, res) => {
  try {
    const name = String(req.body?.name || '').trim();
    if (name.length < 3 || name.length > 24) return res.status(400).json({ error: 'O nome da guilda precisa ter de 3 a 24 letras.' });
    if (await getGuild(name)) return res.status(400).json({ error: 'Já existe uma guilda com esse nome.' });
    const hero = await loadHero(req.user);
    if (!hero) return res.status(400).json({ error: 'Crie um herói primeiro.' });
    if (hero.guild) return res.status(400).json({ error: 'Você já está numa guilda. Saia dela primeiro.' });
    if ((hero.level || 1) < 50) return res.status(400).json({ error: 'Criar guilda exige nível 50 (você está no ' + hero.level + ').' });
    if ((hero.gold || 0) < 300000) return res.status(400).json({ error: 'Criar guilda custa 300.000 de ouro.' });
    hero.gold -= 300000;
    hero.guild = name;
    await saveHero(req.user, hero);
    await saveGuild({ name, leader: hero.username, members: [hero.username], motto: '', power: G.powerOf(hero) });
    res.json({ ok: true, hero, guild: { name, leader: hero.username, members: [hero.username], motto: '' } });
  } catch (e) { console.log('guild create erro:', e.message); res.status(500).json({ error: 'Erro no servidor. Tente de novo.' }); }
});
app.post('/api/guild/join', authMw, async (req, res) => {
  try {
    const name = String(req.body?.name || '').trim();
    const g = await getGuild(name);
    if (!g) return res.status(404).json({ error: 'Guilda não encontrada.' });
    const hero = await loadHero(req.user);
    if (!hero) return res.status(400).json({ error: 'Crie um herói primeiro.' });
    if (hero.guild) return res.status(400).json({ error: 'Você já está numa guilda.' });
    if ((g.members || []).some(m => String(m).toLowerCase() === String(hero.username).toLowerCase())) return res.status(400).json({ error: 'Você já é membro.' });
    g.members.push(hero.username);
    hero.guild = name;
    await saveHero(req.user, hero);
    await saveGuild(g);
    await refreshGuildPower(name);
    res.json({ ok: true, hero, guild: g });
  } catch (e) { console.log('guild join erro:', e.message); res.status(500).json({ error: 'Erro no servidor. Tente de novo.' }); }
});
app.post('/api/guild/leave', authMw, async (req, res) => {
  try {
    const hero = await loadHero(req.user);
    if (!hero || !hero.guild) return res.status(400).json({ error: 'Você não está numa guilda.' });
    const g = await getGuild(hero.guild);
    if (g) {
      g.members = (g.members || []).filter(m => String(m).toLowerCase() !== String(hero.username).toLowerCase());
      if (g.leader && String(g.leader).toLowerCase() === String(hero.username).toLowerCase()) {
        if (g.members.length) g.leader = g.members[0];
        else { await deleteGuild(g.name); hero.guild = null; await saveHero(req.user, hero); return res.json({ ok: true, hero, guild: null }); }
      }
      await saveGuild(g);
      await refreshGuildPower(g.name);
    }
    hero.guild = null;
    await saveHero(req.user, hero);
    res.json({ ok: true, hero, guild: null });
  } catch (e) { console.log('guild leave erro:', e.message); res.status(500).json({ error: 'Erro no servidor. Tente de novo.' }); }
});
app.post('/api/guild/kick', authMw, async (req, res) => {
  try {
    const member = String(req.body?.member || '').trim();
    const hero = await loadHero(req.user);
    if (!hero || !hero.guild) return res.status(400).json({ error: 'Você não está numa guilda.' });
    const g = await getGuild(hero.guild);
    if (!g) return res.status(404).json({ error: 'Guilda não encontrada.' });
    if (String(g.leader).toLowerCase() !== String(hero.username).toLowerCase()) return res.status(403).json({ error: 'Só o líder pode expulsar.' });
    if (String(member).toLowerCase() === String(hero.username).toLowerCase()) return res.status(400).json({ error: 'O líder não pode se expulsar — saia da guilda.' });
    if (!(g.members || []).some(m => String(m).toLowerCase() === String(member).toLowerCase())) return res.status(404).json({ error: 'Membro não encontrado.' });
    g.members = g.members.filter(m => String(m).toLowerCase() !== String(member).toLowerCase());
    await saveGuild(g);
    await refreshGuildPower(g.name);
    const target = await resolveHero(member);
    if (target && target.hero.guild === g.name) { target.hero.guild = null; await saveHero(target.account, target.hero); }
    res.json({ ok: true, guild: g });
  } catch (e) { console.log('guild kick erro:', e.message); res.status(500).json({ error: 'Erro no servidor. Tente de novo.' }); }
});
app.post('/api/guild/motto', authMw, async (req, res) => {
  try {
    const motto = String(req.body?.motto || '').slice(0, 80);
    const hero = await loadHero(req.user);
    if (!hero || !hero.guild) return res.status(400).json({ error: 'Você não está numa guilda.' });
    const g = await getGuild(hero.guild);
    if (!g) return res.status(404).json({ error: 'Guilda não encontrada.' });
    if (String(g.leader).toLowerCase() !== String(hero.username).toLowerCase()) return res.status(403).json({ error: 'Só o líder muda o lema.' });
    g.motto = motto;
    await saveGuild(g);
    res.json({ ok: true, guild: g });
  } catch (e) { console.log('guild motto erro:', e.message); res.status(500).json({ error: 'Erro no servidor. Tente de novo.' }); }
});
// ---------- Chat (Local, Global, Guilda, Privado — sem aba Party) ----------
// Regra de limpeza: quem ficou fora mais de 1 minuto volta com o chat limpo
// em todos os canais — só vê mensagens enviadas depois que voltou
// (chat_visible_from por conta, marcado no login e na conexão Socket.IO).
async function storeChatMessage(msg) {
  if (pool) {
    await pool.query('INSERT INTO chat_messages(channel, sender, target, text, at, is_admin, vip) VALUES($1,$2,$3,$4,$5,$6,$7)',
      [msg.channel, msg.from, msg.to || null, msg.text, msg.at, !!msg.isAdmin, msg.vip || null]);
    await pool.query(`DELETE FROM chat_messages WHERE id NOT IN
      (SELECT id FROM chat_messages ORDER BY id DESC LIMIT 500)`);
  } else {
    mem.chatLog.push(msg);
    if (mem.chatLog.length > 500) mem.chatLog = mem.chatLog.slice(-500);
    markLocalDirty();
  }
}
async function chatHistory(channel, visibleFrom, limit) {
  if (pool) {
    const r = await pool.query(`SELECT channel, sender AS "from", target AS "to", text, at, is_admin AS "isAdmin", vip AS "vip", vip AS "vipTier"
      FROM chat_messages WHERE channel=$1 AND at >= $2 ORDER BY at DESC LIMIT $3`, [channel, visibleFrom || 0, limit || 50]);
    return r.rows.reverse();
  }
  return mem.chatLog.filter(m => m.channel === channel && m.at >= (visibleFrom || 0)).slice(-(limit || 50));
}
app.post('/api/chat/send', authMw, async (req, res) => {
  try {
    const hero = await loadHero(req.user);
    if (!hero) return res.status(400).json({ error: 'Crie um herói primeiro.' });
    const channel = ['local', 'global', 'guilda', 'privado'].includes(req.body?.channel) ? req.body.channel : 'global';
    const text = String(req.body?.text || '').slice(0, 200);
    if (!text.trim()) return res.status(400).json({ error: 'Mensagem vazia.' });
    if (channel === 'guilda' && !hero.guild) return res.status(400).json({ error: 'Você não está numa guilda.' });
    if (channel === 'privado' && !req.body?.to) return res.status(400).json({ error: 'Informe para quem é a mensagem privada.' });
    const vipTier = (G.vipActive(hero) && hero.vip && hero.vip.tier) ? hero.vip.tier : null;
    const msg = { from: hero.username || req.user, text, channel, to: req.body?.to || null, at: Date.now(), isAdmin: isAdmin(req.user), vip: vipTier, vipTier };
    await storeChatMessage(msg);
    deliverChat(msg, hero);
    res.json({ ok: true, message: msg });
  } catch (e) { console.log('chat send erro:', e.message); res.status(500).json({ error: 'Erro no servidor. Tente de novo.' }); }
});
app.get('/api/chat/history', authMw, async (req, res) => {
  try {
    const channel = ['local', 'global', 'guilda', 'privado'].includes(req.query.channel) ? req.query.channel : 'global';
    const visibleFrom = await getChatVisibleFrom(req.user);
    const limit = Math.max(1, Math.min(100, parseInt(req.query.limit, 10) || 50));
    res.json({ channel, visibleFrom, messages: await chatHistory(channel, visibleFrom, limit) });
  } catch (e) { res.status(500).json({ error: 'Erro no servidor. Tente de novo.' }); }
});
function deliverChat(msg, senderHero) {
  // Entrega via Socket.IO para quem está online (respeitando o canal).
  if (msg.channel === 'privado' && msg.to) {
    for (const [id, q] of online) if (q.username.toLowerCase() === String(msg.to).toLowerCase() || q.hero.username === senderHero.username) io.to(id).emit('chat', msg);
    return;
  }
  if (msg.channel === 'guilda') {
    for (const [id, q] of online) if (q.hero.guild === senderHero.guild) io.to(id).emit('chat', msg);
    return;
  }
  io.emit('chat', msg);
}

// ---------- Loja de Diamante ----------
// Pacotes de 💎 por ouro (em jogo) + VIP + ferramentas Comuns (10 💎 cada).
app.post('/api/shop/buy-diamonds', authMw, async (req, res) => {
  try {
    const pack = G.DIAMOND_PACKS.find(p => p.id === req.body?.packId);
    if (!pack) return res.status(400).json({ error: 'Pacote desconhecido.', packs: G.DIAMOND_PACKS });
    const hero = await loadHero(req.user);
    if (!hero) return res.status(400).json({ error: 'Crie um herói primeiro.' });
    if ((hero.gold || 0) < pack.gold) return res.status(400).json({ error: 'Ouro insuficiente: ' + pack.diamonds + ' 💎 custam ' + pack.gold + ' de ouro.' });
    hero.gold -= pack.gold;
    hero.diamonds = (hero.diamonds || 0) + pack.diamonds;
    await saveHero(req.user, hero);
    res.json({ ok: true, hero, bought: pack });
  } catch (e) { console.log('buy-diamonds erro:', e.message); res.status(500).json({ error: 'Erro no servidor. Tente de novo.' }); }
});
app.post('/api/shop/buy-vip', authMw, async (req, res) => {
  try {
    const tier = G.VIP_TIERS[req.body?.tier];
    if (!tier) return res.status(400).json({ error: 'VIP desconhecido. Use ouro ou esmeralda.' });
    const hero = await loadHero(req.user);
    if (!hero) return res.status(400).json({ error: 'Crie um herói primeiro.' });
    if ((hero.diamonds || 0) < tier.price) return res.status(400).json({ error: 'Faltam diamantes 💎: ' + tier.name + ' custa ' + tier.price + ' 💎.' });
    hero.diamonds -= tier.price;
    // Renovar soma os dias ao tempo que ainda resta (não zera o VIP atual).
    const now = Date.now();
    const base = (hero.vip && hero.vip.until && hero.vip.until > now) ? hero.vip.until : now;
    hero.vip = { tier: req.body.tier, until: base + tier.days * 24 * 60 * 60 * 1000 };
    await saveHero(req.user, hero);
    res.json({ ok: true, hero, vip: hero.vip });
  } catch (e) { console.log('buy-vip erro:', e.message); res.status(500).json({ error: 'Erro no servidor. Tente de novo.' }); }
});
app.post('/api/shop/buy-tool', authMw, async (req, res) => {
  try {
    const tool = req.body?.tool === 'picareta' ? 'picareta' : req.body?.tool === 'machado' ? 'machado' : null;
    if (!tool) return res.status(400).json({ error: 'Ferramenta desconhecida. Use machado ou picareta.' });
    const hero = await loadHero(req.user);
    if (!hero) return res.status(400).json({ error: 'Crie um herói primeiro.' });
    ensureHeroDefaults(hero);
    if (hero.tools[tool].owned) return res.status(400).json({ error: 'Você já tem essa ferramenta.' });
    if ((hero.diamonds || 0) < G.TOOL_PRICE_DIAMONDS) return res.status(400).json({ error: 'Faltam diamantes 💎: a ferramenta Comum custa ' + G.TOOL_PRICE_DIAMONDS + ' 💎.' });
    hero.diamonds -= G.TOOL_PRICE_DIAMONDS;
    hero.tools[tool].owned = true;
    hero.tools[tool].rarity = 'Comum';
    hero.tools[tool].xp = 0;
    await saveHero(req.user, hero);
    res.json({ ok: true, hero, tool });
  } catch (e) { console.log('buy-tool erro:', e.message); res.status(500).json({ error: 'Erro no servidor. Tente de novo.' }); }
});
// ---------- Torre dos Recursos ----------
// Cada coleta: 1 recurso + 1 XP da ferramenta (com bônus do pet de recurso).
// A ferramenta precisa estar EQUIPADA no lugar da arma (sem dano a monstros).
// Cada nó dá 1–5 recursos aleatórios e some, voltando após 30 s no mesmo lugar.
// Sem a ferramenta, o caminho é trancado. NÃO há pesca aqui.
const resourceNodes = new Map(); // `${account}:${path}:${floor}:${node}` -> volta em (ms)
const lastGatherAt = new Map(); // account -> ms da última coleta (velocidade da ferramenta)
function resourceNodeKey(account, pathName, floor, node) { return String(account).toLowerCase() + ':' + pathName + ':' + floor + ':' + node; }
app.post('/api/resource/gather', authMw, async (req, res) => {
  try {
    const pathName = req.body?.path === 'mineracao' ? 'mineracao' : req.body?.path === 'corte' ? 'corte' : null;
    if (!pathName) return res.status(400).json({ error: 'Caminho desconhecido. Use corte ou mineracao.' });
    const floor = Math.max(1, Math.min(6, parseInt(req.body?.floor, 10) || 1));
    const node = String(req.body?.node || 'n1');
    const hero = await loadHero(req.user);
    if (!hero) return res.status(400).json({ error: 'Crie um herói primeiro.' });
    ensureHeroDefaults(hero);
    const cfg = G.RESOURCE_PATHS[pathName];
    const tool = hero.tools[cfg.tool];
    if (!tool || !tool.owned) return res.status(400).json({ error: 'Você não tem a ferramenta desse caminho. Compre na Loja de Diamante por 10 💎.' });
    if (hero.equippedTool !== cfg.tool) return res.status(400).json({ error: 'Equipe a ferramenta no lugar da arma para coletar (ela não dá dano a monstros).' });
    const toolLevel = G.toolLevelForXp(tool.xp);
    if (toolLevel < G.TOOL_FLOOR_LEVEL[floor]) return res.status(400).json({ error: 'A porta do andar ' + floor + ' só abre com a ferramenta no nível ' + G.TOOL_FLOOR_LEVEL[floor] + ' (ela está no ' + toolLevel + ').' });
    const now = Date.now();
    const key = resourceNodeKey(req.user, pathName, floor, node);
    const backAt = resourceNodes.get(key) || 0;
    if (now < backAt) return res.status(400).json({ error: 'Esse nó ainda não voltou. Volta em ' + Math.ceil((backAt - now) / 1000) + 's.' });
    const last = lastGatherAt.get(String(req.user).toLowerCase()) || 0;
    const wait = G.TOOL_GATHER_MS[tool.rarity] || 3000;
    if (now - last < wait) return res.status(400).json({ error: 'Coleta muito rápida. Espere ' + Math.ceil((wait - (now - last)) / 1000) + 's.' });
    lastGatherAt.set(String(req.user).toLowerCase(), now);
    // 1–5 recursos, como uma roleta; ferramenta mais rara tem chance de +1.
    let amount = 1 + Math.floor(Math.random() * 5);
    if (Math.random() < (G.TOOL_EXTRA_CHANCE[tool.rarity] || 0)) amount += 1;
    const rarity = G.TOOL_RARITIES[floor - 1];
    const resKey = cfg.resource;
    hero.resources[resKey][rarity] = (hero.resources[resKey][rarity] || 0) + amount;
    // 1 XP da ferramenta + bônus do pet de recurso desse caminho.
    const pet = hero.resourcePets[pathName];
    const petBonus = pet ? (G.RESOURCE_PETS[pet.rarity]?.xpPct || 0) : 0;
    tool.xp = Math.min(250, (tool.xp || 0) + 1 * (1 + petBonus));
    resourceNodes.set(key, now + 30000); // nó some e volta após 30 s
    await saveHero(req.user, hero);
    res.json({ ok: true, hero, gathered: { path: pathName, floor, rarity, amount, toolLevel: G.toolLevelForXp(tool.xp), toolXp: tool.xp } });
  } catch (e) { console.log('resource gather erro:', e.message); res.status(500).json({ error: 'Erro no servidor. Tente de novo.' }); }
});
app.post('/api/resource/upgrade-tool', authMw, async (req, res) => {
  try {
    const toolName = req.body?.tool === 'picareta' ? 'picareta' : req.body?.tool === 'machado' ? 'machado' : null;
    if (!toolName) return res.status(400).json({ error: 'Ferramenta desconhecida. Use machado ou picareta.' });
    const hero = await loadHero(req.user);
    if (!hero) return res.status(400).json({ error: 'Crie um herói primeiro.' });
    ensureHeroDefaults(hero);
    const tool = hero.tools[toolName];
    if (!tool.owned) return res.status(400).json({ error: 'Você não tem essa ferramenta.' });
    const idx = G.TOOL_RARITIES.indexOf(tool.rarity);
    if (idx < 0 || idx >= G.TOOL_RARITIES.length - 1) return res.status(400).json({ error: 'A ferramenta já está no máximo (Mítico).' });
    const next = G.TOOL_RARITIES[idx + 1];
    const cost = G.TOOL_UPGRADE_COSTS[next];
    const toolLevel = G.toolLevelForXp(tool.xp);
    if (toolLevel < cost.toolLevel) return res.status(400).json({ error: 'A ferramenta precisa estar no nível ' + cost.toolLevel + ' para virar ' + next + ' (está no ' + toolLevel + ').' });
    const resKey = toolName === 'machado' ? 'madeira' : 'minerio';
    for (const [rar, qty] of Object.entries(cost.res)) {
      if ((hero.resources[resKey][rar] || 0) < qty) return res.status(400).json({ error: 'Falta recurso: ' + qty + ' ' + resKey + ' ' + rar + ' (você tem ' + (hero.resources[resKey][rar] || 0) + ').' });
    }
    if ((hero.gold || 0) < cost.gold) return res.status(400).json({ error: 'Ouro insuficiente: melhorar para ' + next + ' custa ' + cost.gold + ' de ouro.' });
    for (const [rar, qty] of Object.entries(cost.res)) hero.resources[resKey][rar] -= qty;
    hero.gold -= cost.gold;
    tool.rarity = next;
    await saveHero(req.user, hero);
    res.json({ ok: true, hero, tool: toolName, rarity: next });
  } catch (e) { console.log('upgrade-tool erro:', e.message); res.status(500).json({ error: 'Erro no servidor. Tente de novo.' }); }
});
app.post('/api/resource/adopt-pet', authMw, async (req, res) => {
  try {
    const pathName = req.body?.path === 'mineracao' ? 'mineracao' : req.body?.path === 'corte' ? 'corte' : null;
    const rarity = req.body?.rarity;
    if (!pathName) return res.status(400).json({ error: 'Caminho desconhecido. Use corte ou mineracao.' });
    const petCfg = G.RESOURCE_PETS[rarity];
    if (!petCfg) return res.status(400).json({ error: 'Raridade desconhecida. Use Comum, Incomum, Raro, Épico, Lendário ou Mítico.' });
    const hero = await loadHero(req.user);
    if (!hero) return res.status(400).json({ error: 'Crie um herói primeiro.' });
    ensureHeroDefaults(hero);
    const cur = hero.resourcePets[pathName];
    if (cur && G.TOOL_RARITIES.indexOf(cur.rarity) >= G.TOOL_RARITIES.indexOf(rarity)) {
      return res.status(400).json({ error: 'Você já tem um pet de ' + (pathName === 'corte' ? 'Corte' : 'Mineração') + ' ' + cur.rarity + ' (igual ou melhor).' });
    }
    if ((hero.diamonds || 0) < petCfg.price) return res.status(400).json({ error: 'Faltam diamantes 💎: o pet ' + rarity + ' custa ' + petCfg.price + ' 💎.' });
    hero.diamonds -= petCfg.price;
    hero.resourcePets[pathName] = { rarity, xpPct: petCfg.xpPct };
    await saveHero(req.user, hero);
    res.json({ ok: true, hero, pet: hero.resourcePets[pathName] });
  } catch (e) { console.log('adopt-pet erro:', e.message); res.status(500).json({ error: 'Erro no servidor. Tente de novo.' }); }
});
// ---------- Asas ----------
function applyWing(hero, key) {
  // Troca a asa equipada: tira o bônus de vida/mana da asa antiga e soma o da nova.
  if (hero.wing) { const ob = G.wingBonus(hero); hero.maxHp = Math.max(1, hero.maxHp - ob.hp); hero.maxMp = Math.max(1, hero.maxMp - ob.mp); hero.hp = Math.min(hero.hp, hero.maxHp); hero.mp = Math.min(hero.mp, hero.maxMp); }
  hero.wing = key;
  if (!hero.wingLevels) hero.wingLevels = {};
  if (!hero.wingLevels[key]) hero.wingLevels[key] = 1;
  const nb = G.wingBonus(hero); hero.maxHp += nb.hp; hero.maxMp += nb.mp; hero.hp += nb.hp; hero.mp += nb.mp;
}
function createWingLogic(hero, key) {
  const w = G.WINGS.find(x => x.key === key);
  if (!w) return { error: 'Asa desconhecida.' };
  if ((hero.ascensions || 0) < 7) return { error: 'Asas liberam com 7 ascensões. Fale com Seraphina para ascender.' };
  if (hero.level < w.level) return { error: w.name + ' precisa do nível ' + w.level + ' (você está no ' + hero.level + ').' };
  if ((hero.wings || []).includes(w.key)) return { error: 'Você já criou a ' + w.name + '.' };
  if (w.rarity === 'Mítico') return { error: 'Asas Míticas são COMPRADAS com diamantes 💎 — use /api/wings/buy.' };
  if (!hero.materials) hero.materials = { pena: 0, nucleo: 0, chaos: 0, essencia: 0, joia: 0, artefato: 0 };
  for (const [mk, label] of G.WING_MATS) {
    const need = w.cost[mk] || 0;
    const have = mk === 'zen' ? hero.gold : (hero.materials[mk] || 0);
    if (have < need) return { error: 'Falta material: ' + label + ' (' + have + '/' + need + ').' };
  }
  for (const [mk] of G.WING_MATS) { const need = w.cost[mk] || 0; if (mk === 'zen') hero.gold -= need; else hero.materials[mk] -= need; }
  if (Math.random() < w.chance) {
    if (!hero.wings) hero.wings = [];
    hero.wings.push(w.key); applyWing(hero, w.key);
    return { ok: true, wing: w, message: '✨ ' + w.name + ' criada com sucesso! Ela já está equipada.' };
  }
  return { ok: false, wing: w, message: '💥 A criação da ' + w.name + ' falhou (' + Math.round(w.chance * 100) + '% de sucesso). Os materiais foram perdidos.' };
}
function buyWingLogic(hero, key) {
  const w = G.WINGS.find(x => x.key === key);
  if (!w) return { error: 'Asa desconhecida.' };
  if (w.rarity !== 'Mítico') return { error: 'Só as asas Míticas são compradas com diamantes 💎 — as outras são criadas com materiais.' };
  if ((hero.ascensions || 0) < 7) return { error: 'Asas liberam com 7 ascensões. Fale com Seraphina para ascender.' };
  if (hero.level < w.level) return { error: w.name + ' precisa do nível ' + w.level + ' (você está no ' + hero.level + ').' };
  if ((hero.wings || []).includes(w.key)) return { error: 'Você já tem a ' + w.name + '.' };
  const price = w.diamondPrice || 0;
  if ((hero.diamonds || 0) < price) return { error: 'Faltam diamantes 💎 para a ' + w.name + ' (' + (hero.diamonds || 0) + '/' + price + ').' };
  hero.diamonds -= price;
  if (!hero.wings) hero.wings = [];
  hero.wings.push(w.key); applyWing(hero, w.key);
  return { ok: true, wing: w, message: '✨ ' + w.name + ' comprada com ' + price + ' diamantes 💎! Ela já está equipada.' };
}
app.post('/api/wings/create', authMw, async (req, res) => {
  try {
    const hero = await loadHero(req.user);
    if (!hero) return res.status(400).json({ error: 'Crie um herói primeiro.' });
    const r = createWingLogic(hero, req.body?.key || '');
    if (r.error) return res.status(400).json({ error: r.error });
    await saveHero(req.user, hero);
    res.json({ ok: r.ok, hero, wing: r.wing, message: r.message });
  } catch (e) { console.log('wings create erro:', e.message); res.status(500).json({ error: 'Erro no servidor. Tente de novo.' }); }
});
app.post('/api/wings/buy', authMw, async (req, res) => {
  try {
    const hero = await loadHero(req.user);
    if (!hero) return res.status(400).json({ error: 'Crie um herói primeiro.' });
    const r = buyWingLogic(hero, req.body?.key || '');
    if (r.error) return res.status(400).json({ error: r.error });
    await saveHero(req.user, hero);
    res.json({ ok: true, hero, wing: r.wing, message: r.message });
  } catch (e) { console.log('wings buy erro:', e.message); res.status(500).json({ error: 'Erro no servidor. Tente de novo.' }); }
});
app.post('/api/wings/equip', authMw, async (req, res) => {
  try {
    const hero = await loadHero(req.user);
    if (!hero) return res.status(400).json({ error: 'Crie um herói primeiro.' });
    const w = G.WINGS.find(x => x.key === (req.body?.key || ''));
    if (!w) return res.status(400).json({ error: 'Asa desconhecida.' });
    if (!(hero.wings || []).includes(w.key)) return res.status(400).json({ error: 'Você ainda não criou a ' + w.name + '.' });
    if (hero.wing === w.key) return res.status(400).json({ error: 'A ' + w.name + ' já está equipada.' });
    applyWing(hero, w.key);
    await saveHero(req.user, hero);
    res.json({ ok: true, hero, wing: w });
  } catch (e) { console.log('wings equip erro:', e.message); res.status(500).json({ error: 'Erro no servidor. Tente de novo.' }); }
});
// ---------- Pix ----------
// Pix AUTOMÁTICO (Mercado Pago) só se MERCADO_PAGO_ACCESS_TOKEN estiver
// definido. Sem ele, pixShopState retorna configured:false e o pagamento é
// MANUAL: o jogador paga pelo QR / copia e cola do Magno (variáveis de
// ambiente PIX_QR_IMAGE_URL, PIX_COPY_PASTE, PIX_RECEIVER) e avisa o ADM,
// que entrega os diamantes manualmente. NUNCA há chave real neste código.
function pixShopState() {
  return {
    configured: !!MP_TOKEN,
    manual: { qrImageUrl: PIX_MANUAL.qrImageUrl, copyPaste: PIX_MANUAL.copyPaste, receiver: PIX_MANUAL.receiver },
    packs: G.PIX_PACKS,
  };
}
app.get('/api/pix/status', authMw, async (req, res) => {
  try {
    const id = req.query.id;
    if (!id) return res.json(pixShopState());
    const pay = mem.pendingPix.find(p => p.id === id && p.account === req.user);
    if (!pay) return res.status(404).json({ error: 'Pagamento não encontrado.' });
    if (pay.status === 'approved') return res.json({ id, status: 'approved', credited: pay.credited });
    if (!MP_TOKEN) return res.json({ id, status: pay.status, configured: false });
    // Com token: consulta o status no Mercado Pago e credita 1x quando aprovar.
    try {
      const r = await fetch('https://api.mercadopago.com/v1/payments/' + encodeURIComponent(pay.mpId), {
        headers: { Authorization: 'Bearer ' + MP_TOKEN },
      });
      const j = await r.json();
      if (j && j.status === 'approved' && !pay.credited) {
        const hero = await loadHero(req.user);
        if (hero) { hero.diamonds = (hero.diamonds || 0) + pay.diamonds; await saveHero(req.user, hero); }
        pay.status = 'approved'; pay.credited = true;
      } else if (j && j.status) pay.status = j.status;
    } catch (e) { console.log('pix status erro:', e.message); }
    res.json({ id, status: pay.status, credited: !!pay.credited });
  } catch (e) { res.status(500).json({ error: 'Erro no servidor. Tente de novo.' }); }
});
app.post('/api/pix/create', authMw, async (req, res) => {
  try {
    const pack = G.PIX_PACKS.find(p => p.id === req.body?.packId);
    if (!pack) return res.status(400).json({ error: 'Pacote desconhecido.', packs: G.PIX_PACKS });
    const hero = await loadHero(req.user);
    if (!hero) return res.status(400).json({ error: 'Crie um herói primeiro.' });
    if (!MP_TOKEN) {
      // Sem token: Pix MANUAL. O cliente mostra o QR / copia e cola do
      // Magno e o botão "Já paguei — avisar o ADM no chat".
      const id = 'pix-manual-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);
      mem.pendingPix.push({ id, account: req.user, heroName: hero.username, diamonds: pack.diamonds, priceBRL: pack.priceBRL, status: 'manual', credited: false, at: Date.now() });
      return res.json({ ok: true, configured: false, id, pack, manual: pixShopState().manual, message: 'Pague o valor exato pelo QR ou copia e cola e toque em "Já paguei — avisar o ADM no chat". O ADM entrega os diamantes após confirmar o pagamento.' });
    }
    // Com token: cria a cobrança Pix no Mercado Pago (QR + copia e cola, 30 min).
    const email = (await findAccount(req.user))?.email || 'jogador@torre.com';
    const r = await fetch('https://api.mercadopago.com/v1/payments', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + MP_TOKEN, 'Content-Type': 'application/json', 'X-Idempotency-Key': crypto.randomUUID() },
      body: JSON.stringify({
        transaction_amount: pack.priceBRL,
        description: pack.diamonds + ' diamantes — A Torre dos Mil Andares',
        payment_method_id: 'pix',
        payer: { email },
        date_of_expiration: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
      }),
    });
    const j = await r.json();
    if (!r.ok || !j.id) { console.log('Mercado Pago erro:', JSON.stringify(j).slice(0, 300)); return res.status(502).json({ error: 'Não consegui criar a cobrança Pix. Tente de novo.' }); }
    const id = 'pix-' + j.id;
    mem.pendingPix.push({ id, mpId: String(j.id), account: req.user, heroName: hero.username, diamonds: pack.diamonds, priceBRL: pack.priceBRL, status: j.status || 'pending', credited: false, at: Date.now() });
    res.json({
      ok: true, configured: true, id, pack,
      qrCode: j.point_of_interaction?.transaction_data?.qr_code || null,
      qrCodeBase64: j.point_of_interaction?.transaction_data?.qr_code_base64 || null,
      expiresAt: j.date_of_expiration || null,
      message: 'Pague o Pix em até 30 minutos. Os diamantes entram sozinhos quando o pagamento aprovar.',
    });
  } catch (e) { console.log('pix create erro:', e.message); res.status(500).json({ error: 'Erro no servidor. Tente de novo.' }); }
});
// "Já paguei": avisa o ADM no chat (global) e registra o pagamento pendente
// para o ADM conferir e entregar os diamantes manualmente.
app.post('/api/pix/paid-notify', authMw, async (req, res) => {
  try {
    const pay = mem.pendingPix.find(p => p.id === req.body?.id && p.account === req.user);
    if (!pay) return res.status(404).json({ error: 'Pagamento não encontrado.' });
    if (pay.status === 'approved' || pay.credited) return res.json({ ok: true, message: 'Pagamento já aprovado e creditado.' });
    pay.status = 'paid-notified';
    const hero = await loadHero(req.user);
    const msg = { from: 'Sistema', text: '💎 ' + (hero?.username || req.user) + ' avisou que pagou o Pix de ' + pay.diamonds + ' diamantes (R$ ' + String(pay.priceBRL).replace('.', ',') + '). ADM, confira e entregue pelo painel.', channel: 'global', to: null, at: Date.now(), isAdmin: false };
    await storeChatMessage(msg);
    io.emit('chat', msg);
    res.json({ ok: true, message: 'Avisado! O ADM vai conferir o pagamento e entregar seus diamantes.' });
  } catch (e) { console.log('pix paid-notify erro:', e.message); res.status(500).json({ error: 'Erro no servidor. Tente de novo.' }); }
});
// ---------- Títulos ----------
app.post('/api/titles/equip', authMw, async (req, res) => {
  try {
    const title = String(req.body?.title || '').trim();
    const hero = await loadHero(req.user);
    if (!hero) return res.status(400).json({ error: 'Crie um herói primeiro.' });
    if (title === 'auto') { hero.equippedTitle = 'auto'; }
    else if (title === 'none' || title === 'Sem título') { hero.equippedTitle = 'none'; }
    else {
      const earned = G.titlesEarned(hero.maxFloor || hero.floor || 1);
      if (!earned.includes(title)) return res.status(400).json({ error: 'Você ainda não ganhou esse título.', earned });
      hero.equippedTitle = title;
    }
    await saveHero(req.user, hero);
    res.json({ ok: true, hero, equippedTitle: hero.equippedTitle, earned: G.titlesEarned(hero.maxFloor || hero.floor || 1) });
  } catch (e) { console.log('titles equip erro:', e.message); res.status(500).json({ error: 'Erro no servidor. Tente de novo.' }); }
});
// ---------- Baú de armazenamento: 30 espaços em cada cidade ----------
function storageFor(hero, city) { return city === 'luar' ? hero.storageLuar : hero.storageCentral; }
app.post('/api/storage/deposit', authMw, async (req, res) => {
  try {
    const city = req.body?.city === 'luar' ? 'luar' : 'central';
    const hero = await loadHero(req.user);
    if (!hero) return res.status(400).json({ error: 'Crie um herói primeiro.' });
    ensureHeroDefaults(hero);
    const store = storageFor(hero, city);
    if (store.length >= 30) return res.status(400).json({ error: 'O baú da cidade está cheio (30 espaços).' });
    const idx = (hero.inventory || []).findIndex(x => x.id === req.body?.itemId);
    if (idx < 0) return res.status(404).json({ error: 'Item não encontrado na mochila.' });
    const [item] = hero.inventory.splice(idx, 1);
    store.push(item);
    await saveHero(req.user, hero);
    res.json({ ok: true, hero, storage: store });
  } catch (e) { console.log('storage deposit erro:', e.message); res.status(500).json({ error: 'Erro no servidor. Tente de novo.' }); }
});
app.post('/api/storage/withdraw', authMw, async (req, res) => {
  try {
    const city = req.body?.city === 'luar' ? 'luar' : 'central';
    const hero = await loadHero(req.user);
    if (!hero) return res.status(400).json({ error: 'Crie um herói primeiro.' });
    ensureHeroDefaults(hero);
    const store = storageFor(hero, city);
    const idx = store.findIndex(x => x.id === req.body?.itemId);
    if (idx < 0) return res.status(404).json({ error: 'Item não encontrado no baú.' });
    if ((hero.inventory || []).length >= 40) return res.status(400).json({ error: 'Mochila cheia (40).' });
    const [item] = store.splice(idx, 1);
    hero.inventory.push(item);
    await saveHero(req.user, hero);
    res.json({ ok: true, hero, storage: store });
  } catch (e) { console.log('storage withdraw erro:', e.message); res.status(500).json({ error: 'Erro no servidor. Tente de novo.' }); }
});
// ---------- Torre: andares liberados e entrada ----------
// Entrar na torre pela cidade sempre vai primeiro ao andar 100 (Cidade Luar),
// quando ele já está liberado — de lá o jogador escolhe o andar (painel de
// andares) ou desce para o 99. Sem andar informado e sem o 100 liberado,
// vai para o andar atual do herói.
app.get('/api/tower/floors', authMw, async (req, res) => {
  try {
    const hero = await loadHero(req.user);
    if (!hero) return res.status(400).json({ error: 'Crie um herói primeiro.' });
    const maxFloor = hero.maxFloor || 1;
    res.json({
      maxFloor,
      floors: Array.from({ length: maxFloor }, (_, i) => ({ floor: i + 1, name: G.floorName(i + 1), isLuar: i + 1 === 100, hasChest: G.hasChest(i + 1, false) })),
      luarUnlocked: maxFloor >= 100,
      lastFloorAbove100: hero.lastFloorAbove100 || 0,
      diedFloor: hero.diedFloor || 0,
      mestres: { maxFloor: hero.maxMestresFloor || 0, floors: Array.from({ length: hero.maxMestresFloor || 0 }, (_, i) => i + 1) },
    });
  } catch (e) { res.status(500).json({ error: 'Erro no servidor. Tente de novo.' }); }
});
app.post('/api/tower/enter', authMw, async (req, res) => {
  try {
    const hero = await loadHero(req.user);
    if (!hero) return res.status(400).json({ error: 'Crie um herói primeiro.' });
    const tower = req.body?.tower === 'mestres' ? 'mestres' : 'normal';
    if (tower === 'mestres') {
      if (hero.location !== 'luar') return res.status(400).json({ error: 'A Torre dos Mestres só entra pela Cidade Luar (andar 100).' });
      const floor = Math.max(1, Math.min(100, parseInt(req.body?.floor, 10) || 1));
      if (floor > Math.max(1, hero.maxMestresFloor || 0) && floor !== 1) return res.status(400).json({ error: 'Andar da Torre dos Mestres trancado.' });
      hero.mestresFloor = floor;
      hero.location = 'mestres';
      hero.x = G.MAZE_SPAWN.x; hero.y = G.MAZE_SPAWN.y;
      await saveHero(req.user, hero);
      return res.json({ ok: true, hero, room: 'mestres:' + floor });
    }
    let floor = parseInt(req.body?.floor, 10);
    if (!floor) floor = (hero.maxFloor || 1) >= 100 ? 100 : (hero.floor || 1);
    floor = Math.max(1, Math.min(1000, floor));
    if (floor > (hero.maxFloor || 1)) return res.status(400).json({ error: 'Andar trancado. Passe o andar anterior.' });
    hero.floor = floor;
    hero.returnFloor = floor;
    hero.location = floor === 100 ? 'luar' : 'tower';
    hero.x = G.MAZE_SPAWN.x; hero.y = G.MAZE_SPAWN.y;
    if (floor === 100) { hero.x = 600; hero.y = 360; }
    await saveHero(req.user, hero);
    res.json({ ok: true, hero, room: floor === 100 ? 'luar' : 'tower:' + floor });
  } catch (e) { console.log('tower enter erro:', e.message); res.status(500).json({ error: 'Erro no servidor. Tente de novo.' }); }
});

// ---------- Divino: só comprado com 💎 de Heitor na Cidade Luar ----------
// Anel/colar 500 💎, arma 1.500 💎, demais peças 1.000 💎. Nunca dropa.
app.post('/api/shop/buy-divino', authMw, async (req, res) => {
  try {
    const slot = req.body?.slot;
    if (!G.SLOTS.includes(slot)) return res.status(400).json({ error: 'Slot desconhecido.' });
    const hero = await loadHero(req.user);
    if (!hero) return res.status(400).json({ error: 'Crie um herói primeiro.' });
    if (hero.location !== 'luar') return res.status(400).json({ error: 'Itens Divinos só são vendidos por Heitor na Cidade Luar (andar 100).' });
    const price = G.divinoPrice(slot);
    if ((hero.diamonds || 0) < price) return res.status(400).json({ error: 'Faltam diamantes 💎: o Divino ' + slot + ' custa ' + price + ' 💎.' });
    if ((hero.inventory || []).length >= 40) return res.status(400).json({ error: 'Mochila cheia (40).' });
    hero.diamonds -= price;
    const item = { id: 'divino-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7), name: G.itemNameFor(hero, slot, 'Divino', 'de Heitor'), slot, rarity: 'Divino', power: Math.floor((5 + hero.floor * 2) * G.RARITIES.Divino.mult), plus: 0 };
    if (slot === 'Arma') { const w = G.weaponForClass(hero.className); item.weapon = w.type; item.weaponClass = hero.className; }
    hero.inventory.push(item);
    await saveHero(req.user, hero);
    res.json({ ok: true, hero, item });
  } catch (e) { console.log('buy-divino erro:', e.message); res.status(500).json({ error: 'Erro no servidor. Tente de novo.' }); }
});

// ---------- Comandos ADM (só 'sacola', checado no servidor) ----------
// Motor compartilhado entre o Socket.IO ('admin') e o REST (/api/admin/command).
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
    let r = await pool.query('SELECT a.username AS account, c.data FROM characters c JOIN accounts a ON a.id=c.account_id WHERE lower(a.username)=$1 LIMIT 1', [low]);
    if (r.rows[0]) return { account: r.rows[0].account, hero: ensureHeroDefaults(r.rows[0].data) };
    r = await pool.query("SELECT a.username AS account, c.data FROM characters c JOIN accounts a ON a.id=c.account_id WHERE lower(c.hero_name)=$1 LIMIT 1", [low]);
    if (r.rows[0]) return { account: r.rows[0].account, hero: ensureHeroDefaults(r.rows[0].data) };
    return null;
  }
  for (const [acc, map] of mem.chars)
    if (acc.toLowerCase() === low) {
      const first = [...map.values()][0];
      if (first) return { account: acc, hero: first };
    }
  for (const [acc, map] of mem.chars)
    for (const h of map.values())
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
  else markLocalDirty();
  const o = onlineSock(target);
  if (o) { io.to(o.id).emit('toast', 'Sua conta foi banida pelo ADM.'); io.to(o.id).disconnectSockets(true); }
}
function gainXp(hero, amount) {
  // Subir de nível NÃO dá pontos de atributo: força, defesa e tudo o mais
  // sobem com ouro (Ataques, Magias, Passivas). Level-up só soma HP/MP.
  hero.xp += amount;
  let leveled = false;
  while (hero.xp >= G.xpForLevel(hero.level)) { hero.xp -= G.xpForLevel(hero.level); hero.level++; leveled = true; hero.maxHp += 8; hero.hp = hero.maxHp; hero.maxMp += 4; hero.mp = hero.maxMp; }
  return leveled;
}
async function applyAdminCommand(adminUser, d) {
  // Retorna {ok, msg, hero?} — o chamador decide como responder.
  if (!isAdmin(adminUser)) return { ok: false, msg: 'Sem permissão de ADM.' };
  const cmd = d.cmd, target = String(d.target || adminUser).trim();
  try {
    if (cmd === 'getHero') {
      const h = await loadAnyHero(target);
      if (!h) return { ok: false, msg: 'Jogador não encontrado: ' + target };
      return { ok: true, msg: 'Herói carregado.', hero: h };
    }
    if (cmd === 'createItem' || cmd === 'giveItem') {
      const rarity = G.RARITIES[d.rarity] ? d.rarity : 'Raro';
      const slot = G.SLOTS.includes(d.slot) ? d.slot : 'Arma';
      const power = Math.max(1, Math.min(100000, parseInt(d.power, 10) || 50));
      const h = await loadAnyHero(target);
      if (!h) return { ok: false, msg: 'Jogador não encontrado: ' + target };
      if ((h.inventory || []).length >= 40) return { ok: false, msg: 'Mochila de ' + target + ' cheia (40).' };
      const item = { id: 'adm-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7), name: G.itemNameFor(h, slot, rarity, 'ADM'), slot, rarity, power, plus: 0, slots: Math.max(0, Math.min(4, parseInt(d.slots, 10) || 0)) };
      if (slot === 'Arma') { const w = G.weaponForClass(h.className); item.weapon = w.type; item.weaponClass = h.className; }
      h.inventory.push(item); await persistHero(target, h);
      return { ok: true, msg: 'Item ' + item.name + ' (poder ' + power + ') dado para ' + target + '.' };
    }
    if (cmd === 'giveGold' || cmd === 'giveGems' || cmd === 'removeGold' || cmd === 'removeGems') {
      const amount = parseInt(d.amount, 10) || 0;
      if (!amount) return { ok: false, msg: 'Quantidade inválida.' };
      const h = await loadAnyHero(target);
      if (!h) return { ok: false, msg: 'Jogador não encontrado: ' + target };
      const isGold = cmd === 'giveGold' || cmd === 'removeGold';
      const delta = (cmd === 'giveGold' || cmd === 'giveGems') ? Math.abs(amount) : -Math.abs(amount);
      if (isGold) h.gold = Math.max(0, (h.gold || 0) + delta);
      else h.diamonds = Math.max(0, (h.diamonds || 0) + delta); // 'Dar diamantes' dá diamantes de verdade (usados nas asas Míticas)
      await persistHero(target, h);
      return { ok: true, msg: (delta > 0 ? '+' : '') + delta + (isGold ? ' de ouro' : ' diamantes 💎') + ' para ' + target + '.' };
    }
    if (cmd === 'giveXp') {
      const amount = parseInt(d.amount, 10) || 0;
      if (!amount) return { ok: false, msg: 'Quantidade inválida.' };
      const r = await resolveHero(target);
      if (!r) return { ok: false, msg: 'Jogador não encontrado: ' + target };
      const before = r.hero.level;
      if (amount > 0) gainXp(r.hero, amount);
      else { r.hero.xp = Math.max(0, (r.hero.xp || 0) + amount); }
      await persistHero(r.account, r.hero);
      return { ok: true, msg: (amount > 0 ? '+' : '') + amount + ' XP para ' + target + ' (Nv ' + before + ' → Nv ' + r.hero.level + ').' };
    }
    if (cmd === 'setAscensions') {
      const r = await resolveHero(target);
      if (!r) return { ok: false, msg: 'Jogador não encontrado: ' + target };
      const next = (d.delta !== undefined && d.delta !== null && d.delta !== '')
        ? (r.hero.ascensions || 0) + parseInt(d.delta, 10)
        : parseInt(d.ascensions, 10);
      if (next === undefined || isNaN(next)) return { ok: false, msg: 'Digite a quantidade de ascensões.' };
      r.hero.ascensions = Math.max(0, next);
      await persistHero(r.account, r.hero);
      return { ok: true, msg: target + ' agora tem ' + r.hero.ascensions + ' ascensões.' };
    }
    if (cmd === 'giveVip' || cmd === 'removeVip') {
      const r = await resolveHero(target);
      if (!r) return { ok: false, msg: 'Jogador não encontrado: ' + target };
      if (cmd === 'removeVip') { r.hero.vip = null; await persistHero(r.account, r.hero); return { ok: true, msg: 'VIP removido de ' + target + '.' }; }
      const tier = G.VIP_TIERS[d.tier];
      if (!tier) return { ok: false, msg: 'VIP desconhecido. Use ouro ou esmeralda.' };
      const days = parseInt(d.days, 10) || tier.days;
      const now = Date.now();
      const base = (r.hero.vip && r.hero.vip.until && r.hero.vip.until > now) ? r.hero.vip.until : now;
      r.hero.vip = { tier: d.tier, until: base + days * 24 * 60 * 60 * 1000 };
      await persistHero(r.account, r.hero);
      return { ok: true, msg: tier.name + ' (' + days + ' dias) dado para ' + target + '.' };
    }
    if (cmd === 'removeItem') {
      const h = await loadAnyHero(target);
      if (!h) return { ok: false, msg: 'Jogador não encontrado: ' + target };
      const before = (h.inventory || []).length;
      h.inventory = (h.inventory || []).filter(x => x.id !== d.itemId);
      if (h.inventory.length === before) return { ok: false, msg: 'Item não encontrado na mochila de ' + target + '.' };
      await persistHero(target, h);
      return { ok: true, msg: 'Item removido de ' + target + '.' };
    }
    if (cmd === 'changeClass') {
      // Trocar de classe (só ADM): vale para o próprio herói ou outro
      // jogador. Aplica na hora: sprite, base de ataque/defesa, HP/MP
      // máximos e a lista de skills (Magias) passam a ser da nova classe.
      const className = String(d.className || '').trim();
      if (!G.CLASSES[className]) return { ok: false, msg: 'Classe inválida. Escolha Guerreiro, Arqueiro, Mago, Assassino ou Guardião.' };
      const r = await resolveHero(target);
      if (!r) return { ok: false, msg: 'Jogador não encontrado: ' + target };
      const oldClass = r.hero.className;
      G.applyClassStats(r.hero, className);
      await persistHero(r.account, r.hero);
      broadcastPlayerUpdate(r.account);
      return { ok: true, msg: r.hero.username + ' agora é ' + className + ' (antes era ' + oldClass + '). Sprite, ataque, defesa e skills atualizados.' };
    }
    if (cmd === 'setLevel') {
      // Dar ou tirar level (só ADM): para o próprio herói ou outro jogador.
      // Aceita level absoluto (d.level) ou delta (d.delta, + ou -).
      // Level 1 a 200, nunca abaixo de 1. Atualiza XP, HP/MP máximos e poder.
      const r = await resolveHero(target);
      if (!r) return { ok: false, msg: 'Jogador não encontrado: ' + target };
      const before = r.hero.level;
      const next = (d.delta !== undefined && d.delta !== null && d.delta !== '')
        ? before + parseInt(d.delta, 10)
        : parseInt(d.level, 10);
      if (!next && next !== 0) return { ok: false, msg: 'Digite o level.' };
      const n = G.setHeroLevel(r.hero, next);
      await persistHero(r.account, r.hero);
      broadcastPlayerUpdate(r.account);
      return { ok: true, msg: r.hero.username + ' agora é Nível ' + n + ' (antes Nv ' + before + ').' };
    }
    if (cmd === 'renameHero') {
      // Renomear personagem (só ADM): para o próprio herói ou outro
      // jogador. Nome de 5 a 16 letras, único em todas as contas
      // (case-insensitive) — a barreira anti-duplicata vale aqui também.
      const newName = String(d.newName || '').trim();
      if (newName.length < 5 || newName.length > 16) return { ok: false, msg: 'O novo nome precisa ter de 5 a 16 letras.' };
      const r = await resolveHero(target);
      if (!r) return { ok: false, msg: 'Jogador não encontrado: ' + target };
      const oldName = r.hero.username;
      if (oldName === newName) return { ok: false, msg: 'O nome já é ' + oldName + '.' };
      const owner = await heroNameOwner(newName);
      if (owner && owner.toLowerCase() !== String(r.account).toLowerCase()) return { ok: false, msg: 'Esse nome de personagem já existe em outra conta.' };
      r.hero.username = newName;
      if (!await saveHero(r.account, r.hero, { allowRename: true })) return { ok: false, msg: 'Esse nome de personagem já existe em outra conta.' };
      const o = onlineSock(r.account);
      if (o) io.to(o.id).emit('hero', r.hero);
      broadcastPlayerUpdate(r.account);
      return { ok: true, msg: oldName + ' agora se chama ' + newName + '.' };
    }
    if (cmd === 'giveMaterial') {
      const mat = String(d.material || '').trim();
      const amount = Math.max(1, parseInt(d.amount, 10) || 0);
      if (!G.MATERIALS[mat]) return { ok: false, msg: 'Material desconhecido. Use pena, nucleo, chaos, essencia, joia ou artefato.' };
      if (!amount) return { ok: false, msg: 'Quantidade inválida.' };
      const r = await resolveHero(target);
      if (!r) return { ok: false, msg: 'Jogador não encontrado: ' + target };
      ensureHeroDefaults(r.hero);
      r.hero.materials[mat] = (r.hero.materials[mat] || 0) + amount;
      await persistHero(r.account, r.hero);
      return { ok: true, msg: '+' + amount + ' ' + G.MATERIALS[mat] + ' para ' + target + '.' };
    }
    if (cmd === 'giveWing') {
      const w = G.WINGS.find(x => x.key === d.key);
      if (!w) return { ok: false, msg: 'Asa desconhecida.' };
      const r = await resolveHero(target);
      if (!r) return { ok: false, msg: 'Jogador não encontrado: ' + target };
      ensureHeroDefaults(r.hero);
      if (!(r.hero.wings || []).includes(w.key)) r.hero.wings.push(w.key);
      // Asa dada pelo ADM funciona mesmo antes das 7 ascensões.
      if (d.equip !== false) applyWing(r.hero, w.key);
      await persistHero(r.account, r.hero);
      return { ok: true, msg: w.name + ' dada para ' + target + (d.equip === false ? '.' : ' e equipada.') };
    }
    if (cmd === 'givePet') {
      const kind = String(d.pet || '').trim();
      if (!G.PETS.includes(kind) && !Object.values(G.PET_EVOLVE).includes(kind)) return { ok: false, msg: 'Pet desconhecido. Use um bebê (ex.: Dragão Bebê) ou adulto.' };
      const r = await resolveHero(target);
      if (!r) return { ok: false, msg: 'Jogador não encontrado: ' + target };
      r.hero.pet = { kind, level: Math.max(1, Math.min(20, parseInt(d.level, 10) || 1)), evolved: Object.values(G.PET_EVOLVE).includes(kind) };
      await persistHero(r.account, r.hero);
      return { ok: true, msg: kind + ' dado para ' + target + '.' };
    }
    if (cmd === 'evolvePet') {
      const r = await resolveHero(target);
      if (!r) return { ok: false, msg: 'Jogador não encontrado: ' + target };
      const pet = r.hero.pet;
      if (!pet) return { ok: false, msg: target + ' não tem pet.' };
      if (pet.evolved) return { ok: false, msg: 'O pet de ' + target + ' já evoluiu.' };
      if ((pet.level || 1) < 10) return { ok: false, msg: 'O pet precisa estar no Nv 10 para evoluir (está no ' + (pet.level || 1) + ').' };
      pet.kind = G.PET_EVOLVE[pet.kind] || pet.kind;
      pet.evolved = true;
      pet.powerMult = 1.6; // +60% de força
      await persistHero(r.account, r.hero);
      return { ok: true, msg: 'Pet de ' + target + ' evoluiu para ' + pet.kind + ' (+60% de força, até Nv 20).' };
    }
    if (cmd === 'giveRune') {
      const rune = String(d.rune || '').trim();
      if (!G.RUNES.includes(rune)) return { ok: false, msg: 'Runa desconhecida. Use: ' + G.RUNES.join(', ') + '.' };
      const r = await resolveHero(target);
      if (!r) return { ok: false, msg: 'Jogador não encontrado: ' + target };
      ensureHeroDefaults(r.hero);
      r.hero.runes.push(rune);
      await persistHero(r.account, r.hero);
      return { ok: true, msg: rune + ' dada para ' + target + '.' };
    }
    if (cmd === 'setZodiac') {
      const r = await resolveHero(target);
      if (!r) return { ok: false, msg: 'Jogador não encontrado: ' + target };
      ensureHeroDefaults(r.hero);
      if (d.points !== undefined && d.points !== null && d.points !== '') r.hero.zodiacPoints = Math.max(0, parseInt(d.points, 10) || 0);
      if (d.path) {
        if (!G.ZODIAC.includes(d.path)) return { ok: false, msg: 'Signo desconhecido. Use: ' + G.ZODIAC.join(', ') + '.' };
        r.hero.zodiac[d.path] = Math.max(1, parseInt(d.level, 10) || 1);
      }
      await persistHero(r.account, r.hero);
      return { ok: true, msg: 'Zodíaco de ' + target + ' atualizado (' + (r.hero.zodiacPoints || 0) + ' pontos).' };
    }
    if (cmd === 'setForgeMastery') {
      const r = await resolveHero(target);
      if (!r) return { ok: false, msg: 'Jogador não encontrado: ' + target };
      r.hero.forgeMastery = Math.max(0, parseInt(d.level, 10) || 0);
      await persistHero(r.account, r.hero);
      return { ok: true, msg: 'Maestria de forja de ' + target + ': ' + r.hero.forgeMastery + '.' };
    }
    if (cmd === 'setAttribute') {
      const name = String(d.name || '').trim();
      const ATTRS = ['Força', 'Agilidade', 'Defesa', 'Energia', 'Velocidade'];
      if (!ATTRS.includes(name)) return { ok: false, msg: 'Atributo desconhecido. Use: ' + ATTRS.join(', ') + '.' };
      const r = await resolveHero(target);
      if (!r) return { ok: false, msg: 'Jogador não encontrado: ' + target };
      r.hero.upgrades = r.hero.upgrades || {};
      r.hero.upgrades[name] = Math.max(0, parseInt(d.level, 10) || 0);
      await persistHero(r.account, r.hero);
      return { ok: true, msg: name + ' de ' + target + ': ' + r.hero.upgrades[name] + '.' };
    }
    if (cmd === 'setSkill') {
      const key = String(d.key || '').trim();
      const r = await resolveHero(target);
      if (!r) return { ok: false, msg: 'Jogador não encontrado: ' + target };
      r.hero.skills = r.hero.skills || {};
      if (!(key in r.hero.skills)) return { ok: false, msg: 'Magia/passiva desconhecida: ' + key };
      r.hero.skills[key] = Math.max(0, parseInt(d.level, 10) || 0);
      await persistHero(r.account, r.hero);
      return { ok: true, msg: 'Skill ' + key + ' de ' + target + ': ' + r.hero.skills[key] + '.' };
    }
    if (cmd === 'setFloors') {
      const tower = d.tower === 'mestres' ? 'mestres' : 'normal';
      const max = Math.max(1, Math.min(tower === 'mestres' ? 100 : 1000, parseInt(d.maxFloor, 10) || 1));
      const r = await resolveHero(target);
      if (!r) return { ok: false, msg: 'Jogador não encontrado: ' + target };
      if (tower === 'mestres') r.hero.maxMestresFloor = max;
      else r.hero.maxFloor = max;
      await persistHero(r.account, r.hero);
      return { ok: true, msg: 'Andares liberados de ' + target + ' (' + (tower === 'mestres' ? 'Torre dos Mestres' : 'torre normal') + '): até o ' + max + '.' };
    }
    if (cmd === 'jumpFloor') {
      const tower = d.tower === 'mestres' ? 'mestres' : 'normal';
      const floor = Math.max(1, Math.min(tower === 'mestres' ? 100 : 1000, parseInt(d.floor, 10) || 1));
      const r = await resolveHero(target);
      if (!r) return { ok: false, msg: 'Jogador não encontrado: ' + target };
      const hero = r.hero;
      if (tower === 'mestres') {
        hero.mestresFloor = floor; hero.maxMestresFloor = Math.max(hero.maxMestresFloor || 0, floor);
        hero.location = 'mestres';
      } else {
        hero.floor = floor; hero.returnFloor = floor;
        hero.maxFloor = Math.max(hero.maxFloor || 1, floor);
        hero.location = floor === 100 ? 'luar' : 'tower';
        if (floor > 100) hero.lastFloorAbove100 = floor;
      }
      hero.x = G.MAZE_SPAWN.x; hero.y = G.MAZE_SPAWN.y;
      if (hero.location === 'luar') { hero.x = 600; hero.y = 360; }
      await persistHero(r.account, hero);
      const o = onlineSock(r.account);
      if (o) {
        const room = tower === 'mestres' ? 'mestres:' + floor : (floor === 100 ? 'luar' : 'tower:' + floor);
        const sock = io.sockets.sockets.get(o.id);
        if (sock) { sock.leave(o.p.room); sock.join(room); }
        o.p.room = room; o.p.x = hero.x; o.p.y = hero.y;
        io.to(o.id).emit('floor', { hero, room: publicRoom(room) });
      }
      return { ok: true, msg: target + ' pulou para o andar ' + floor + (tower === 'mestres' ? ' da Torre dos Mestres.' : ' da torre.') };
    }
    if (cmd === 'ban') {
      if (isAdmin(target)) return { ok: false, msg: 'Não dá para banir o ADM.' };
      await banAccount(target);
      return { ok: true, msg: 'Conta ' + target + ' banida.' };
    }
    if (cmd === 'resetServer') {
      if (!d.confirm) return { ok: false, msg: 'Confirme o reset do servidor.' };
      serverResetAt = Date.now();
      rooms.clear();
      for (const [id, p] of online) {
        p.hero.floor = 1; p.hero.returnFloor = 1; p.hero.mestresFloor = 0; p.hero.maxMestresFloor = 0;
        p.hero.location = 'city'; p.hero.x = 600; p.hero.y = 360; p.x = 600; p.y = 360; p.room = 'city';
        p.hero.hp = p.hero.maxHp; p.hero.mp = p.hero.maxMp;
        await saveHero(p.username, p.hero);
        io.to(id).emit('floor', { hero: p.hero, room: publicRoom('city') });
        io.to(id).emit('hero', p.hero);
      }
      io.emit('chat', { from: 'Sistema', text: '⚠️ Servidor reiniciado pelo ADM: todos voltaram para a cidade (andar 1).', channel: 'global', to: null, at: Date.now(), isAdmin: false });
      return { ok: true, msg: 'Servidor resetado: heróis online voltaram ao andar 1 / cidade. O banco NÃO foi apagado.' };
    }
    return { ok: false, msg: 'Comando ADM desconhecido.' };
  } catch (e) { console.log('admin erro:', e.message); return { ok: false, msg: 'Erro no comando ADM.' }; }
}
app.post('/api/admin/command', authMw, async (req, res) => {
  const r = await applyAdminCommand(req.user, req.body || {});
  if (!r.ok) return res.status(400).json({ error: r.msg });
  res.json({ ok: true, message: r.msg, hero: r.hero || undefined });
});

// ---------- Mundo em tempo real ----------
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });
const online = new Map(); // socketId -> {username, hero, room, x, y, pvp}
const rooms = new Map(); // room -> {monsters: [], chests: []}
// VELOCIDADE NORMAL dos monstros: 8 px por tick (1 tick = 1 s), igual para
// TODOS os monstros e para o Boss, na torre e na Torre dos Mestres.
const MONSTER_SPEED = 8;
// Cache dos labirintos por sala (a geração é determinística por andar).
const mazeCache = new Map();
function roomMaze(roomName) {
  if (roomName === 'city' || roomName === 'luar') return null;
  if (mazeCache.has(roomName)) return mazeCache.get(roomName);
  const mestres = roomName.startsWith('mestres:');
  const floor = parseInt(roomName.split(':')[1] || '1', 10);
  const m = G.mazeForFloor(floor, mestres);
  mazeCache.set(roomName, m);
  return m;
}
function roomMonsters(room) {
  if (rooms.has(room)) return rooms.get(room);
  const mestres = room.startsWith('mestres:');
  const floor = parseInt(room.split(':')[1] || '1', 10);
  // Andar 100 = 🌙 Cidade Luar: sem monstros, sem escuridão, sem baú.
  if (room === 'city' || room === 'luar') { const r = { monsters: [], chests: [] }; rooms.set(room, r); return r; }
  const type = G.monsterTypeForFloor(floor);
  const monsters = [];
  // Monstros, Boss e baús nascem SEMPRE em lajes de chão do labirinto
  // (nunca dentro de uma parede).
  const tiles = G.mazeFloorTiles(floor, mestres);
  const tilePos = (t) => ({ x: t[0] * 40 + 20, y: t[1] * 40 + 20 });
  const buff = mestres ? { dmg: 1, def: 1, hp: 1 } : G.monsterBuffs(floor);
  const n = 6;
  for (let i = 0; i < n; i++) {
    const lvl = mestres ? G.mestresMonsterLevel(floor, i) : G.monsterLevel(floor, i);
    const mult = G.towerMult(lvl);
    const tp = tilePos(tiles[Math.floor(Math.random() * tiles.length)]);
    const hp = Math.floor((90 + lvl * 55) * mult * buff.hp);
    monsters.push({ id: room + '-m' + i, name: G.MONSTER_TYPES[i % G.MONSTER_TYPES.length], type, level: lvl, x: tp.x, y: tp.y, hp, maxHp: hp, atk: Math.floor((10 + lvl * 7) * mult * buff.dmg), def: Math.floor((4 + lvl * 3) * buff.def), xp: G.monsterXp(lvl, false), gold: Math.floor(8 + lvl * 4) });
  }
  if (floor % 5 === 0) {
    const lvl = mestres ? 200 + floor * 2 + 6 : floor + 6;
    const mult = G.towerMult(lvl);
    const bp = tilePos(G.mazeBossTile(floor, mestres));
    const hp = Math.floor(600 * mult * buff.hp);
    monsters.push({ id: room + '-boss', name: 'Chefe da Torre', type: 'chefe', level: lvl, boss: true, x: bp.x, y: bp.y, hp, maxHp: hp, atk: Math.floor(30 * mult * buff.dmg), def: Math.floor(20 * buff.def), xp: G.monsterXp(lvl, true), gold: Math.floor(200 + lvl * 10) });
  }
  const chests = [];
  const cc = G.chestCount(floor, mestres);
  // Baú nasce numa laje de chão, longe da entrada e da escada de saída.
  const exitT = G.mazeExitTile(floor, mestres);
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
  // Teto Mítico: rollRarity nunca devolve Divino; a raridade pedida aqui
  // também é travada em Mítico (só Heitor e o ADM criam Divino).
  if (rarity === 'Divino') rarity = 'Mítico';
  const r = G.RARITIES[rarity];
  const slot = G.SLOTS[Math.floor(Math.random() * G.SLOTS.length)];
  const base = 5 + hero.floor * 2;
  // Arma específica da classe: Guerreiro ganha Espada, Arqueiro ganha
  // Arco, Mago ganha Cajado, Assassino ganha Adagas, Guardião ganha
  // Maça Sagrada — o nome já diz qual é ("Raro Arco da Torre").
  const it = { id: Date.now() + '-' + Math.random().toString(36).slice(2, 7), name: G.itemNameFor(hero, slot, rarity, 'da Torre'), slot, rarity, power: Math.floor(base * r.mult), plus: 0, slots: G.rollSlots(rarity) };
  if (slot === 'Arma') { const w = G.weaponForClass(hero.className); it.weapon = w.type; it.weaponClass = hero.className; }
  return it;
}
io.use((socket, next) => { const u = userFromToken(socket.handshake.auth?.token); if (!u) return next(new Error('login')); if (banned.has(String(u).toLowerCase())) return next(new Error('banido')); socket.username = u; next(); });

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
  // Chat: quem ficou fora mais de 1 minuto volta com o chat limpo.
  const nowConn = Date.now();
  const lastSeen = await getLastSeen(username);
  if (lastSeen && nowConn - lastSeen > 60000) await setChatVisibleFrom(username, nowConn);
  // Se o herói salvo estiver dentro de uma parede (save antigo, de antes do
  // labirinto mudar), volta para a entrada do labirinto — NO SERVIDOR
  // também, não só no cliente (snapHeroToMaze): senão o servidor acha que
  // o herói está dentro da parede, os monstros andam até lá e nunca atacam,
  // e os ataques do cliente são ignorados (a distância é calculada da
  // posição errada) — o herói parecia travado e sem matar nada.
  if (hero.location === 'tower' || hero.location === 'mestres') {
    const spawnRoom = hero.location === 'mestres' ? 'mestres:' + (hero.mestresFloor || 1) : 'tower:' + (hero.floor || 1);
    const mz0 = roomMaze(spawnRoom);
    if (mz0 && G.mazeHitsWall(mz0, hero.x, hero.y, 10)) { hero.x = G.MAZE_SPAWN.x; hero.y = G.MAZE_SPAWN.y; await saveHero(username, hero); }
  }
  const room = hero.location === 'city' ? 'city' : hero.location === 'luar' ? 'luar' : (hero.location === 'mestres' ? 'mestres:' + (hero.mestresFloor || 1) : 'tower:' + (hero.floor || 1));
  socket.join(room);
  const p = { username, hero, room, x: hero.x || 400, y: hero.y || 300, pvp: false };
  online.set(socket.id, p);
  socket.emit('init', { hero, room: publicRoom(room), players: [...online.values()].filter(x => x.room === room && x.username !== username).map(x => ({ username: x.username, displayName: x.hero.username || x.username, className: x.hero.className, level: x.hero.level, wing: x.hero.wing, x: x.x, y: x.y })) });
  socket.to(room).emit('playerJoin', { username, displayName: hero.username || username, className: hero.className, level: hero.level, wing: hero.wing, x: p.x, y: p.y });
  socket.on('move', (d) => {
    // Limites do mapa: cidades grandes 1200x720, torre 800x480 (labirinto).
    const isCity = p.room === 'city' || p.room === 'luar';
    const maxX = isCity ? 1180 : 780, maxY = isCity ? 700 : 460;
    let nx = Math.max(20, Math.min(maxX, d.x || p.x));
    let ny = Math.max(20, Math.min(maxY, d.y || p.y));
    // Anti-teleporte: no máximo 40 px por passo (o cliente anda ~1,6 px/quadro no começo, mais com Velocidade).
    // Um passo maior que a espessura da parede (40 px) atravessaria o labirinto.
    const mdx = nx - p.x, mdy = ny - p.y, md = Math.hypot(mdx, mdy);
    if (md > 40) { nx = p.x + mdx / md * 40; ny = p.y + mdy / md * 40; }
    // Colisão com as paredes do labirinto (só na torre; as cidades são abertas).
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
    // Torre normal (1–1000). Andar 100 = Cidade Luar. A Torre dos Mestres
    // NÃO entra por aqui — só pela Cidade Luar (evento 'enterMestres').
    const floor = Math.max(1, Math.min(1000, d.floor || 1));
    const curFloor = hero.floor;
    // Para AVANÇAR de andar é preciso matar TODOS os monstros do andar atual
    // (o Boss conta — ele é um dos monstros do andar). Voltar para um andar
    // já liberado continua livre.
    if (floor > curFloor) {
      const cur = rooms.get(p.room);
      const alive = cur ? cur.monsters.filter(m => m.hp > 0).length : 0;
      if (alive > 0) return socket.emit('toast', 'Derrote todos os monstros deste andar para avançar — ainda faltam ' + alive + '.');
    }
    if (floor > hero.maxFloor) return socket.emit('toast', 'Andar trancado. Passe o andar anterior.');
    socket.leave(p.room);
    p.room = floor === 100 ? 'luar' : 'tower:' + floor;
    hero.floor = floor; hero.returnFloor = floor;
    if (floor > 100) hero.lastFloorAbove100 = floor;
    // Nasce na entrada do labirinto (laje de chão (11,11), embaixo no meio)
    // — no andar 100, nasce na praça da Cidade Luar.
    hero.location = floor === 100 ? 'luar' : 'tower';
    hero.x = floor === 100 ? 600 : G.MAZE_SPAWN.x;
    hero.y = floor === 100 ? 360 : G.MAZE_SPAWN.y;
    p.x = hero.x; p.y = hero.y;
    socket.join(p.room);
    socket.emit('floor', { hero, room: publicRoom(p.room) });
    socket.to(p.room).emit('playerJoin', { username, displayName: hero.username || username, className: hero.className, level: hero.level, wing: hero.wing, x: p.x, y: p.y });
  });
  // Entrar na torre pela cidade: sempre vai primeiro ao andar 100
  // (Cidade Luar), quando liberado — de lá o jogador escolhe o andar.
  socket.on('enterTower', (d) => {
    const floor = (hero.maxFloor || 1) >= 100 ? 100 : (hero.floor || 1);
    socket.leave(p.room);
    p.room = floor === 100 ? 'luar' : 'tower:' + floor;
    hero.floor = floor; hero.returnFloor = floor;
    hero.location = floor === 100 ? 'luar' : 'tower';
    hero.x = floor === 100 ? 600 : G.MAZE_SPAWN.x;
    hero.y = floor === 100 ? 360 : G.MAZE_SPAWN.y;
    p.x = hero.x; p.y = hero.y;
    socket.join(p.room);
    socket.emit('floor', { hero, room: publicRoom(p.room) });
  });
  // Portais da Cidade Luar: "⬇ Descer andar" (direto ao 99) e
  // "⬆ Subir andar" (último andar aberto acima de 100, nunca direto ao 101).
  socket.on('luarPortal', (d) => {
    if (p.room !== 'luar') return socket.emit('toast', 'Os portais ficam na Cidade Luar.');
    if (d.dir === 'down') {
      socket.leave(p.room); p.room = 'tower:99';
      hero.floor = 99; hero.returnFloor = 99; hero.location = 'tower';
      hero.x = G.MAZE_SPAWN.x; hero.y = G.MAZE_SPAWN.y; p.x = hero.x; p.y = hero.y;
      socket.join(p.room);
      socket.emit('floor', { hero, room: publicRoom(p.room) });
      return;
    }
    const up = hero.lastFloorAbove100 || ((hero.maxFloor || 1) > 100 ? hero.maxFloor : 0);
    if (!up) return socket.emit('toast', 'Você ainda não abriu nenhum andar acima de 100.');
    socket.leave(p.room); p.room = 'tower:' + up;
    hero.floor = up; hero.returnFloor = up; hero.location = 'tower';
    hero.x = G.MAZE_SPAWN.x; hero.y = G.MAZE_SPAWN.y; p.x = hero.x; p.y = hero.y;
    socket.join(p.room);
    socket.emit('floor', { hero, room: publicRoom(p.room) });
  });
  // Torre dos Mestres: só pela Cidade Luar, com o Mestre das Torres.
  socket.on('enterMestres', (d) => {
    if (p.room !== 'luar') return socket.emit('toast', 'A Torre dos Mestres só entra pela Cidade Luar (andar 100).');
    const floor = Math.max(1, Math.min(100, d.floor || 1));
    if (floor > Math.max(1, hero.maxMestresFloor || 0) && floor !== 1) return socket.emit('toast', 'Andar da Torre dos Mestres trancado.');
    socket.leave(p.room); p.room = 'mestres:' + floor;
    hero.mestresFloor = floor; hero.location = 'mestres';
    hero.x = G.MAZE_SPAWN.x; hero.y = G.MAZE_SPAWN.y; p.x = hero.x; p.y = hero.y;
    socket.join(p.room);
    socket.emit('floor', { hero, room: publicRoom(p.room) });
  });
  socket.on('goCity', () => { socket.leave(p.room); p.room = 'city'; hero.location = 'city'; hero.x = 600; hero.y = 360; p.x = 600; p.y = 360; socket.join('city'); socket.emit('floor', { hero, room: publicRoom('city') }); });
  // Recompensa por matar um monstro (ouro, XP, drop, liberar próximo andar).
  // Usado pelo ataque normal e pelo splash das skills de área.
  function handleKill(mon) {
    const vb = G.vipBonus(hero);
    const gold = Math.floor(mon.gold * (1 + vb.goldPct)); // VIP: +ouro (o ouro extra do baú NÃO leva bônus VIP)
    hero.gold += gold;
    const leveled = gainXp(hero, Math.floor(mon.xp * (1 + vb.xpPct))); // VIP: +XP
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
    // Boss tem 0,8% de chance de dropar uma runa aleatória.
    let rune = null;
    if (G.rollRuneDrop(mon.boss)) { rune = G.randomRune(); hero.runes.push(rune); }
    let drop = null;
    const dropChance = 0.10 * (1 + vb.dropPct); // VIP: +drop; drop comum 10%
    if (mon.boss || Math.random() < dropChance) { drop = makeItem(hero, mon.boss ? (Math.random() < 0.5 ? 'Lendário' : 'Épico') : G.rollRarity()); if (hero.inventory.length < 40) hero.inventory.push(drop); }
    // Andar limpo: matou TODOS os monstros do andar (o Boss conta) — o
    // próximo andar é liberado. O toast só sai uma vez por andar.
    const rr = roomMonsters(p.room);
    if (rr.monsters.every(x => x.hp <= 0)) {
      const isMest = p.room.startsWith('mestres:');
      if (isMest) { if ((hero.maxMestresFloor || 0) <= hero.mestresFloor) hero.maxMestresFloor = Math.max(hero.maxMestresFloor || 0, Math.min(100, hero.mestresFloor + 1)); }
      else if (hero.maxFloor <= hero.floor) { hero.maxFloor = Math.max(hero.maxFloor, Math.min(1000, hero.floor + 1)); socket.emit('toast', 'Andar ' + hero.floor + ' limpo! Andar ' + (hero.floor + 1) + ' liberado — ' + G.floorName(hero.floor + 1) + '.'); }
    }
    io.to(p.room).emit('killed', { monsterId: mon.id, gold, drop, rune, by: username });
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
    // VIP NÃO aumenta dano (decisão do Magno) — nenhum bônus VIP aqui.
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
  socket.on('chat', async (d) => {
    const msg = { from: hero.username || username, text: String(d.text || '').slice(0, 200), channel: ['local', 'global', 'guilda', 'privado'].includes(d.channel) ? d.channel : 'global', to: d.to || null, at: Date.now(), isAdmin: isAdmin(username) };
    if (msg.channel === 'guilda' && !hero.guild) return socket.emit('toast', 'Você não está numa guilda.');
    await storeChatMessage(msg);
    deliverChat(msg, hero);
  });
  socket.on('pvp', (d) => { p.pvp = !!d.on; io.to(p.room).emit('pvp', { username, on: p.pvp }); });
  socket.on('trade', (d) => {
    const target = [...online.values()].find(x => x.username === d.to);
    if (!target) return socket.emit('toast', 'Jogador offline.');
    const key = username.toLowerCase() + ':' + String(d.to).toLowerCase();
    mem.trades.set(key, { from: username, to: d.to, itemId: d.itemId, gold: d.gold || 0, at: Date.now() });
    io.to([...online.entries()].find(([_, x]) => x.username === d.to)[0]).emit('tradeOffer', { from: username, itemId: d.itemId, gold: d.gold || 0 });
  });
  // Troca com confirmação dos dois lados: oferta + aceite. Sem aceite, nada muda.
  socket.on('tradeAccept', async (d) => {
    const key = String(d.from || '').toLowerCase() + ':' + username.toLowerCase();
    const offer = mem.trades.get(key);
    if (!offer) return socket.emit('toast', 'Oferta de troca não encontrada (expirou?).');
    mem.trades.delete(key);
    const sender = await resolveHero(offer.from);
    if (!sender) return socket.emit('toast', 'Quem ofereceu saiu do jogo.');
    const item = (sender.hero.inventory || []).find(x => x.id === offer.itemId);
    if (offer.itemId && !item) return socket.emit('toast', 'O item da oferta não existe mais.');
    if ((hero.inventory || []).length >= 40 && item) return socket.emit('toast', 'Sua mochila está cheia (40).');
    if (offer.gold > 0 && (sender.hero.gold || 0) < offer.gold) return socket.emit('toast', 'Quem ofereceu não tem mais esse ouro.');
    if (item) { sender.hero.inventory = sender.hero.inventory.filter(x => x.id !== item.id); hero.inventory.push(item); }
    if (offer.gold > 0) { sender.hero.gold -= offer.gold; hero.gold = (hero.gold || 0) + offer.gold; }
    await saveHero(sender.account, sender.hero);
    await saveHero(username, hero);
    socket.emit('hero', hero);
    const sid = onlineSock(sender.account);
    if (sid) io.to(sid.id).emit('hero', sender.hero);
    socket.emit('toast', 'Troca feita com ' + offer.from + '!');
    if (sid) io.to(sid.id).emit('toast', username + ' aceitou sua troca!');
  });
  socket.on('tradeDecline', (d) => {
    const key = String(d.from || '').toLowerCase() + ':' + username.toLowerCase();
    if (mem.trades.delete(key)) socket.emit('toast', 'Troca recusada.');
  });
  socket.on('buyShop', async (d) => {
    // Loja da Marta: teto Mítico — Divino nunca é vendido aqui.
    const COST = { Normal: 100, Incomum: 300, Raro: 800, 'Épico': 2500, 'Lendário': 8000, 'Mítico': 20000 };
    const rarity = COST[d.rarity] ? d.rarity : 'Raro';
    const cost = COST[rarity];
    if (hero.gold < cost) return socket.emit('toast', 'Ouro insuficiente: ' + rarity + ' custa ' + cost + ' de ouro.');
    if ((hero.inventory || []).length >= 40) return socket.emit('toast', 'Mochila cheia (40).');
    const slot = G.SLOTS.includes(d.slot) ? d.slot : G.SLOTS[Math.floor(Math.random() * G.SLOTS.length)];
    hero.gold -= cost;
    const item = { id: 'loja-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7), name: G.itemNameFor(hero, slot, rarity, 'da Loja'), slot, rarity, power: Math.floor((5 + hero.floor * 2) * G.RARITIES[rarity].mult), plus: 0, slots: G.rollSlots(rarity) };
    if (slot === 'Arma') { const w = G.weaponForClass(hero.className); item.weapon = w.type; item.weaponClass = hero.className; }
    hero.inventory.push(item);
    await saveHero(username, hero); socket.emit('hero', hero);
    socket.emit('toast', 'Comprou ' + item.name + ' por ' + cost + ' de ouro!');
  });
  // ---------- Asas — liberam com 7 ascensões ----------
  // Criar: gasta os materiais + Zen (ouro) e rola a % de sucesso;
  // se falhar, os materiais se perdem. Criou com sucesso, já equipa.
  // Míticas: compradas com 💎 (sem materiais, sem rolagem).
  socket.on('createWing', async (d) => {
    const w = G.WINGS.find(x => x.key === (d.key || ''));
    if (!w) return socket.emit('toast', 'Asa desconhecida.');
    if (w.rarity === 'Mítico') {
      const r = buyWingLogic(hero, w.key);
      if (r.error) return socket.emit('toast', r.error);
      await saveHero(username, hero); socket.emit('hero', hero);
      return socket.emit('toast', r.message);
    }
    const r = createWingLogic(hero, w.key);
    if (r.error) return socket.emit('toast', r.error);
    await saveHero(username, hero); socket.emit('hero', hero);
    socket.emit('toast', r.message);
  });
  socket.on('equipWing', async (d) => {
    const w = G.WINGS.find(x => x.key === (d.key || ''));
    if (!w) return socket.emit('toast', 'Asa desconhecida.');
    if (!(hero.wings || []).includes(w.key)) return socket.emit('toast', 'Você ainda não criou a ' + w.name + '.');
    if (hero.wing === w.key) return socket.emit('toast', 'A ' + w.name + ' já está equipada.');
    applyWing(hero, w.key); await saveHero(username, hero); socket.emit('hero', hero);
    socket.emit('toast', 'Asa equipada: ' + w.name + '.');
  });
  socket.on('upgradeWing', async () => {
    if (!hero.wing) return socket.emit('toast', 'Equipe uma asa primeiro.');
    const lvl = ((hero.wingLevels || {})[hero.wing] || 1);
    const cost = G.wingUpgradeCost(lvl);
    if (hero.gold < cost) return socket.emit('toast', 'Ouro insuficiente para melhorar a asa (precisa de ' + cost + ').');
    hero.gold -= cost;
    const ob = G.wingBonus(hero); hero.maxHp -= ob.hp; hero.maxMp -= ob.mp;
    hero.wingLevels[hero.wing] = lvl + 1;
    const nb = G.wingBonus(hero); hero.maxHp += nb.hp; hero.maxMp += nb.mp;
    hero.hp = Math.min(hero.maxHp, hero.hp + (nb.hp - ob.hp)); hero.mp = Math.min(hero.maxMp, hero.mp + (nb.mp - ob.mp));
    await saveHero(username, hero); socket.emit('hero', hero);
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
    const stored = await loadHeroByName(username, d.hero.username) || await loadHero(username);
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
  socket.on('buyUpgrade', async (d) => {
    const cost = G.upgradeCost(d.kind, d.name, (hero.upgrades[d.name] || hero.skills?.[d.name] || 0));
    if (hero.gold < cost) return socket.emit('toast', 'Ouro insuficiente.');
    hero.gold -= cost;
    if (d.kind === 'attr') hero.upgrades[d.name] = (hero.upgrades[d.name] || 0) + 1;
    else hero.skills[d.name] = (hero.skills[d.name] || 0) + 1;
    await saveHero(username, hero); socket.emit('hero', hero);
  });
  socket.on('ascend', async () => {
    // Ascensão só falando com Seraphina na cidade, a partir do nível 200.
    // (O cliente só mostra o botão perto dela; o servidor só checa o nível.)
    if (hero.level < 200) return socket.emit('toast', 'Precisa do nível 200 para ascender. Fale com Seraphina na cidade.');
    hero.ascensions++; hero.level = 1; hero.xp = 0;
    if (hero.ascensions >= 6) hero.zodiacPoints++;
    await saveHero(username, hero); socket.emit('hero', hero); socket.emit('toast', 'Ascensão ' + hero.ascensions + ' feita com Seraphina!');
  });
  socket.on('admin', async (d) => {
    const r = await applyAdminCommand(username, d || {});
    if (r.hero) return socket.emit('adminHero', { target: d.target || username, hero: r.hero });
    socket.emit(r.ok ? 'adminResult' : 'toast', r.ok ? { ok: true, msg: r.msg } : r.msg);
  });
  socket.on('disconnect', async () => { online.delete(socket.id); socket.to(room).emit('playerLeave', { username }); await setLastSeen(username, Date.now()); await saveHero(username, hero); });
});
// Auto-save a cada 2s + ranking a cada 5s + flush do JSON local
setInterval(async () => { for (const p of online.values()) await saveHero(p.username, p.hero); if (localDirty) saveLocalDb(); }, 2000);
setInterval(async () => { io.emit('ranking', { tab: 'poder', ranking: await computeRanking('poder') }); }, 5000);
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
        // O dano já era real; era a regen que cancelava o golpe mortal.
        // MORTE EM TEMPO REAL: o golpe fatal NÃO volta para a cidade na hora.
        // Primeiro o cliente vê o golpe (HP 0, sangue, animação de morte e a
        // mensagem "Você morreu") e SÓ DEPOIS de 4 s o herói volta para a
        // cidade com HP/MP cheios. O cliente desliga o Automático ao morrer,
        // para não voltar à cidade e entrar na torre de novo sozinho,
        // morrendo em loop. NÃO há recuo automático por HP baixo nem
        // retorno automático ao portal: o herói fica parado na cidade até
        // o jogador andar de volta à torre e ligar o Automático.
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
            // Quem morreu na Torre dos Mestres ou acima do andar 100
            // renasce na 🌙 Cidade Luar (com o andar onde morreu salvo
            // para escolher no painel de andares de lá); abaixo do 100,
            // renasce na Cidade Central.
            const diedInMestres = target.hero.location === 'mestres';
            const diedAbove100 = target.hero.location === 'tower' && (target.hero.floor || 1) > 100;
            const toLuar = diedInMestres || diedAbove100;
            hero.diedFloor = diedInMestres ? (hero.mestresFloor || 1) : (hero.floor || 1);
            hero.location = toLuar ? 'luar' : 'city';
            hero.x = 600; hero.y = 360;
            const oldRoom = target.room;
            target.room = toLuar ? 'luar' : 'city'; target.x = 600; target.y = 360;
            const sock = io.sockets.sockets.get(sid);
            if (sock) { sock.leave(oldRoom); sock.join(target.room); }
            saveHero(target.username, hero);
            io.to(sid).emit('died', { username: target.username });
            io.to(sid).emit('floor', { hero, room: publicRoom(target.room) });
            io.to(oldRoom).emit('playerLeave', { username: target.username });
          }, 4000);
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

dbInit().then(() => server.listen(PORT, () => console.log('A Torre dos Mil Andares (VERSÃO ANTIGA) online na porta ' + PORT + ' | banco: ' + (pool ? 'Postgres' : 'JSON local') + ' | build ' + APP_VERSION.build + ' (' + APP_VERSION.version + ')')));
// Se o Neon falhar na inicialização (ex.: banco ainda acordando), o servidor
// caía para JSON local e NENHUMA conta do Neon entrava — login sempre 401.
// Retenta a conexão a cada 60 s até o Postgres voltar.
setInterval(() => { if (!pool && process.env.DATABASE_URL) { console.log('Tentando reconectar ao Postgres...'); dbInit(); } }, 60000);

// ---------- Catch-all do SPA + erro (POR ÚLTIMO: depois de todas as rotas) ----------
app.get('*', (req, res) => { res.set('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0'); res.sendFile(path.join(__dirname, 'public', 'index.html')); });
// Erro no servidor NUNCA devolve HTML: o cliente faz r.json() em toda
// resposta da API — HTML quebrava o login sem mostrar erro nenhum.
// E um erro numa rota async NUNCA mais derruba o processo inteiro.
app.use((err, req, res, next) => { console.log('erro:', err && err.message); if (res.headersSent) return next(err); res.status(500).json({ error: 'Erro no servidor. Tente de novo.' }); });
