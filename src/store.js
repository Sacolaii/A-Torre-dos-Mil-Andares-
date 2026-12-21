// ============================================================================
// A Torre dos Mil Andares — versão antiga — PERSISTÊNCIA
// PostgreSQL (DATABASE_URL, Neon no Render) com fallback em JSON local.
// Nenhum dado da versão nova é lido ou aproveitado aqui.
// ============================================================================
'use strict';

const fs = require('fs');
const path = require('path');

const DATA_FILE = path.join(__dirname, '..', 'data.json');

let pool = null;
let usePg = false;

async function init() {
  if (process.env.DATABASE_URL) {
    try {
      const { Pool } = require('pg');
      pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
      await pool.query('SELECT 1');
      await pool.query(`
        CREATE TABLE IF NOT EXISTS accounts (
          id SERIAL PRIMARY KEY,
          username TEXT UNIQUE NOT NULL,
          password_hash TEXT NOT NULL,
          email TEXT UNIQUE NOT NULL,
          banned BOOLEAN NOT NULL DEFAULT FALSE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS characters (
          id SERIAL PRIMARY KEY,
          account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
          hero_name TEXT UNIQUE NOT NULL,
          data JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS guilds (
          id SERIAL PRIMARY KEY,
          name TEXT UNIQUE NOT NULL,
          leader TEXT NOT NULL,
          motto TEXT NOT NULL DEFAULT '',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      // Migração do esquema da v56 (Render): a tabela accounts da v56 tem
      // `passhash` (bcrypt) e não tem `password_hash`; `heroes` em vez de
      // `characters`; guilds sem `motto`. Não apaga nem altera nenhum dado.
      await pool.query(`
        ALTER TABLE accounts ADD COLUMN IF NOT EXISTS password_hash TEXT;
        ALTER TABLE accounts ADD COLUMN IF NOT EXISTS passhash TEXT;
        ALTER TABLE accounts ADD COLUMN IF NOT EXISTS banned BOOLEAN NOT NULL DEFAULT FALSE;
        ALTER TABLE guilds ADD COLUMN IF NOT EXISTS motto TEXT NOT NULL DEFAULT '';
      `);
      usePg = true;
      console.log('[store] PostgreSQL conectado.');
      return 'postgres';
    } catch (e) {
      console.error('[store] Falha no PostgreSQL, usando JSON local:', e.message);
      pool = null;
      usePg = false;
    }
  }
  ensureJson();
  console.log('[store] JSON local em uso:', DATA_FILE);
  return 'json';
}

// ---------------------------------------------------------------- JSON fallback
function ensureJson() {
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify({ accounts: [], characters: [], guilds: [], seq: { account: 1, character: 1, guild: 1 } }, null, 2));
  }
}
function readJson() {
  ensureJson();
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
}
function writeJson(db) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2));
}

// ---------------------------------------------------------------- contas
async function findAccountByUsername(username) {
  if (usePg) {
    const r = await pool.query('SELECT * FROM accounts WHERE username = $1', [username]);
    return r.rows[0] || null;
  }
  const db = readJson();
  return db.accounts.find(a => a.username === username) || null;
}
async function findAccountByEmail(email) {
  if (usePg) {
    const r = await pool.query('SELECT * FROM accounts WHERE email = $1', [email]);
    return r.rows[0] || null;
  }
  const db = readJson();
  return db.accounts.find(a => a.email === email) || null;
}
async function createAccount({ username, passwordHash, email }) {
  if (usePg) {
    const r = await pool.query(
      'INSERT INTO accounts (username, password_hash, email) VALUES ($1,$2,$3) RETURNING *',
      [username, passwordHash, email]
    );
    return r.rows[0];
  }
  const db = readJson();
  const acc = { id: db.seq.account++, username, password_hash: passwordHash, email, banned: false, created_at: new Date().toISOString() };
  db.accounts.push(acc);
  writeJson(db);
  return acc;
}
// Migração transparente de senha: regrava o hash no formato atual (scrypt).
// Usado quando uma conta antiga (bcrypt da v56) entra com a senha certa.
async function updatePasswordHash(username, passwordHash) {
  if (usePg) {
    await pool.query('UPDATE accounts SET password_hash = $2 WHERE username = $1', [username, passwordHash]);
    return;
  }
  const db = readJson();
  const a = db.accounts.find(x => x.username === username);
  if (a) { a.password_hash = passwordHash; writeJson(db); }
}
async function setBanned(username, banned) {
  if (usePg) {
    await pool.query('UPDATE accounts SET banned = $2 WHERE username = $1', [username, banned]);
    return;
  }
  const db = readJson();
  const a = db.accounts.find(x => x.username === username);
  if (a) { a.banned = banned; writeJson(db); }
}
async function listAccounts() {
  if (usePg) {
    const r = await pool.query('SELECT id, username, email, banned, created_at FROM accounts ORDER BY id');
    return r.rows;
  }
  return readJson().accounts;
}

// ---------------------------------------------------------------- personagens
async function charactersByAccount(accountId) {
  if (usePg) {
    const r = await pool.query('SELECT * FROM characters WHERE account_id = $1 ORDER BY id', [accountId]);
    return r.rows.map(row => row.data);
  }
  const db = readJson();
  return db.characters.filter(c => c.account_id === accountId).map(c => c.data);
}
async function findCharacterByHeroName(heroName) {
  if (usePg) {
    const r = await pool.query('SELECT * FROM characters WHERE hero_name = $1', [heroName]);
    return r.rows[0] ? r.rows[0].data : null;
  }
  const db = readJson();
  const c = db.characters.find(x => x.hero_name === heroName);
  return c ? c.data : null;
}
async function findCharacterById(id) {
  if (usePg) {
    const r = await pool.query("SELECT * FROM characters WHERE data->>'id' = $1", [String(id)]);
    return r.rows[0] ? r.rows[0].data : null;
  }
  const db = readJson();
  const c = db.characters.find(x => x.data.id === id);
  return c ? c.data : null;
}
// Reinsere um personagem já existente (usado pelo ADM ao renomear o herói).
async function createCharacterByAdmin(hero) {
  if (usePg) {
    const r = await pool.query(
      'INSERT INTO characters (account_id, hero_name, data) VALUES ((SELECT id FROM accounts WHERE username=$1),$2,$3) RETURNING *',
      [hero.account, hero.username, hero]
    );
    return r.rows[0].data;
  }
  const db = readJson();
  const acc = db.accounts.find(a => a.username === hero.account);
  const row = { id: db.seq.character++, account_id: acc ? acc.id : null, hero_name: hero.username, data: hero };
  db.characters.push(row);
  writeJson(db);
  return hero;
}
async function createCharacter(accountId, hero) {
  if (usePg) {
    const r = await pool.query(
      'INSERT INTO characters (account_id, hero_name, data) VALUES ($1,$2,$3) RETURNING *',
      [accountId, hero.username, hero]
    );
    return r.rows[0].data;
  }
  const db = readJson();
  const row = { id: db.seq.character++, account_id: accountId, hero_name: hero.username, data: hero };
  db.characters.push(row);
  writeJson(db);
  return hero;
}
async function saveCharacter(hero) {
  if (usePg) {
    await pool.query('UPDATE characters SET data = $2, updated_at = NOW() WHERE hero_name = $1', [hero.username, hero]);
    return;
  }
  const db = readJson();
  const c = db.characters.find(x => x.hero_name === hero.username);
  if (c) { c.data = hero; writeJson(db); }
}
async function deleteCharacterByHeroName(heroName) {
  if (usePg) {
    await pool.query('DELETE FROM characters WHERE hero_name = $1', [heroName]);
    return;
  }
  const db = readJson();
  db.characters = db.characters.filter(x => x.hero_name !== heroName);
  writeJson(db);
}
async function allCharacters() {
  if (usePg) {
    const r = await pool.query('SELECT data FROM characters');
    return r.rows.map(row => row.data);
  }
  return readJson().characters.map(c => c.data);
}

// ---------------------------------------------------------------- guildas
async function listGuilds() {
  if (usePg) {
    const r = await pool.query('SELECT * FROM guilds ORDER BY name');
    return r.rows;
  }
  return readJson().guilds;
}
async function findGuild(name) {
  if (usePg) {
    const r = await pool.query('SELECT * FROM guilds WHERE name = $1', [name]);
    return r.rows[0] || null;
  }
  return readJson().guilds.find(g => g.name === name) || null;
}
async function createGuild({ name, leader, motto = '' }) {
  if (usePg) {
    const r = await pool.query('INSERT INTO guilds (name, leader, motto) VALUES ($1,$2,$3) RETURNING *', [name, leader, motto]);
    return r.rows[0];
  }
  const db = readJson();
  const g = { id: db.seq.guild++, name, leader, motto, created_at: new Date().toISOString() };
  db.guilds.push(g);
  writeJson(db);
  return g;
}
async function updateGuildMotto(name, motto) {
  if (usePg) {
    await pool.query('UPDATE guilds SET motto = $2 WHERE name = $1', [name, motto]);
    return;
  }
  const db = readJson();
  const g = db.guilds.find(x => x.name === name);
  if (g) { g.motto = motto; writeJson(db); }
}
async function deleteGuild(name) {
  if (usePg) {
    await pool.query('DELETE FROM guilds WHERE name = $1', [name]);
    return;
  }
  const db = readJson();
  db.guilds = db.guilds.filter(x => x.name !== name);
  writeJson(db);
}

// ---------------------------------------------------------------- reset total (ADM)
async function resetAll() {
  if (usePg) {
    await pool.query('TRUNCATE characters, guilds, accounts RESTART IDENTITY CASCADE');
    return;
  }
  writeJson({ accounts: [], characters: [], guilds: [], seq: { account: 1, character: 1, guild: 1 } });
}

function dbKind() { return usePg ? 'postgres' : 'json'; }

module.exports = {
  init, dbKind,
  findAccountByUsername, findAccountByEmail, createAccount, updatePasswordHash, setBanned, listAccounts,
  charactersByAccount, findCharacterByHeroName, findCharacterById, createCharacterByAdmin,
  createCharacter, saveCharacter, deleteCharacterByHeroName, allCharacters,
  listGuilds, findGuild, createGuild, updateGuildMotto, deleteGuild,
  resetAll,
};
