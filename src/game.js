// ============================================================================
// A Torre dos Mil Andares — versão antiga (Muse) — REGRAS DO JOGO
// Reescrito do zero em 2026-12-20. Nada da versão Render/nova foi aproveitado.
// Todas as regras seguem ~/MEMORY.md e os tópicos da versão antiga.
// ============================================================================
'use strict';

const crypto = require('crypto');

// ---------------------------------------------------------------- classes
const CLASSES = {
  Guerreiro: { weapon: 'Espada', weaponSlot: 'Arma', baseHp: 220, baseMp: 60, baseDmg: 14, desc: 'Espada e escudo, dano alto de perto.' },
  Arqueiro: { weapon: 'Arco', weaponSlot: 'Arma', baseHp: 170, baseMp: 80, baseDmg: 16, desc: 'Arco e flechas, ataque à distância.' },
  Mago: { weapon: 'Cajado', weaponSlot: 'Arma', baseHp: 140, baseMp: 200, baseDmg: 20, desc: 'Magia arcana devastadora.' },
  Assassino: { weapon: 'Adagas', weaponSlot: 'Arma', baseHp: 160, baseMp: 90, baseDmg: 18, desc: 'Golpes rápidos e críticos.' },
  'Guardião': { weapon: 'Maça Sagrada', weaponSlot: 'Arma', baseHp: 260, baseMp: 70, baseDmg: 12, desc: 'Muralha viva do grupo.' },
};
const CLASS_NAMES = Object.keys(CLASSES);

// Magias por classe (inventadas por classe, conforme a versão antiga)
const CLASS_MAGICS = {
  Guerreiro: ['Ataque Poderoso', 'Defesa Absoluta', 'Fúria do Guerreiro'],
  Arqueiro: ['Chuva de Flechas', 'Flecha Rápida', 'Tiro Certeiro'],
  Mago: ['Bola de Fogo', 'Meteoro', 'Explosão Arcana'],
  Assassino: ['Ataque Furtivo', 'Lâminas Sombrias', 'Golpe Fatal'],
  'Guardião': ['Muralha Sagrada', 'Proteção Divina', 'Julgamento Sagrado'],
};

// Ataques e Passivas (progressão por ouro, sem pontos de atributo ao subir de nível)
const ATTACK_UPGRADES = ['Dano', 'Velocidade', 'Crítico', 'Precisão', 'Alcance'];
const PASSIVES = ['Regeneração de HP', 'Regeneração de MP', 'Ganho de XP', 'Ganho de Ouro', 'Defesa', 'Velocidade de Movimento'];

// ---------------------------------------------------------------- raridades
const RARITIES = ['Normal', 'Incomum', 'Raro', 'Épico', 'Lendário', 'Mítico', 'Divino'];
const RARITY_COLORS = ['#9e9e9e', '#4caf50', '#2196f3', '#9c27b0', '#ff9800', '#f44336', '#ffd700'];
const SLOTS = ['Elmo', 'Peitoral', 'Calca', 'Bota', 'Luva', 'Arma', 'Escudo', 'Colar', 'Anel', 'Anel2'];

// ---------------------------------------------------------------- zodíaco
const ZODIAC_SIGNS = ['Áries', 'Touro', 'Gêmeos', 'Câncer', 'Leão', 'Virgem', 'Libra', 'Escorpião', 'Sagitário', 'Capricórnio', 'Aquário', 'Peixes'];

// ---------------------------------------------------------------- runas
const RUNE_TYPES = ['Força', 'Defesa', 'Agilidade', 'Velocidade', 'HP', 'MP'];

// ---------------------------------------------------------------- asas
// 10 asas. 4 Míticas compradas com 💎; as demais criadas com materiais.
// Preços das Míticas definidos aqui (Magno não deu valores): documentado no README.
const WINGS = {
  ceu: { key: 'ceu', name: 'Asa do Céu', rarity: 0, mythic: false, cost: { pena: 10, essencia: 5, gold: 5000 }, bonus: { power: 20, hp: 100 } },
  alma: { key: 'alma', name: 'Asa da Alma', rarity: 1, mythic: false, cost: { pena: 20, essencia: 10, joia: 2, gold: 15000 }, bonus: { power: 50, hp: 250 } },
  chaos: { key: 'chaos', name: 'Asa do Chaos', rarity: 2, mythic: false, cost: { pena: 30, chaos: 10, nucleo: 5, gold: 40000 }, bonus: { power: 100, hp: 500 } },
  fenix: { key: 'fenix', name: 'Asa da Fênix', rarity: 3, mythic: false, cost: { pena: 50, essencia: 20, nucleo: 10, artefato: 2, gold: 100000 }, bonus: { power: 200, hp: 1000 } },
  dragao: { key: 'dragao', name: 'Asa do Dragão', rarity: 4, mythic: false, cost: { pena: 80, chaos: 25, nucleo: 20, artefato: 5, gold: 250000 }, bonus: { power: 350, hp: 1800 } },
  celestial: { key: 'celestial', name: 'Asa Celestial', rarity: 4, mythic: false, cost: { pena: 100, essencia: 40, nucleo: 30, artefato: 8, joia: 10, gold: 500000 }, bonus: { power: 500, hp: 2500 } },
  abismo: { key: 'abismo', name: 'Asa do Abismo', rarity: 5, mythic: true, diamonds: 800, bonus: { power: 800, hp: 4000 } },
  firmamento: { key: 'firmamento', name: 'Asa do Firmamento', rarity: 5, mythic: true, diamonds: 1200, bonus: { power: 1000, hp: 5000 } },
  eterna: { key: 'eterna', name: 'Asa Eterna', rarity: 5, mythic: true, diamonds: 1500, bonus: { power: 1300, hp: 6500 } },
  divina: { key: 'divina', name: 'Asa Divina da Torre', rarity: 5, mythic: true, diamonds: 2000, bonus: { power: 1800, hp: 9000 } },
};
const WING_KEYS = Object.keys(WINGS);

// ---------------------------------------------------------------- títulos (40, por andar)
const TITLE_NAMES = [
  'Aprendiz da Torre', 'Explorador Iniciante', 'Caçador de Andares', 'Guerreiro da Escada',
  'Desbravador', 'Sentinela da Torre', 'Caçador de Boss', 'Cavaleiro dos Andares',
  'Mestre do Labirinto', 'Guardião do Portal', 'Lorde da Torre', 'Caçador Lendário',
  'Herói dos 300', 'Senhor das Escadas', 'Protetor da Cidade', 'Mago da Torre',
  ' Campeão Ascendente', 'Dominador de Andares', 'Lenda Viva', 'Imortal da Torre',
  'Conquistador', 'Titã dos Andares', 'Soberano da Escada', 'Guardião Supremo',
  'Mestre das Torres', 'Lorde Supremo', 'Herói Mítico', 'Senhor da Lua',
  'Caminhante Celeste', 'Guardião Lunar', 'Mestre do Infinito', 'Lenda da Torre',
  'Imperador dos Andares', 'Deus Menor', 'Titã Celestial', 'Senhor do Infinito',
  'Mestre Absoluto', 'Lenda Eterna', 'Conquistador Supremo', 'Deus da Torre',
];
const TITLES = TITLE_NAMES.map((name, i) => ({ name, floor: i === 0 ? 1 : (i + 1) * 25 }));

// ---------------------------------------------------------------- nomes de andar
const FLOOR_NAME_PARTS = [
  'da Lua', 'Noturno', 'das Sombras', 'do Vento', 'de Pedra', 'das Chamas', 'do Gelo',
  'Sombrio', 'Dourado', 'Esquecido', 'do Trovão', 'das Trevas', 'Celestial', 'Maldito',
  'do Abismo', 'da Névoa', 'de Cristal', 'Sangrento', 'Ancestral', 'do Caos',
  'da Tempestade', 'Eterno', 'da Morte', 'Sagrado', 'do Deserto', 'da Floresta',
  'do Oceano', 'das Ruínas', 'do Eclipse', 'da Aurora', 'do Crepúsculo', 'Proibido',
  'do Dragão', 'da Fênix', 'do Lobo', 'da Serpente', 'do Corvo', 'da Águia',
  'do Leão', 'da Rosa',
];
function floorName(floor) {
  if (floor === 100) return 'Cidade Luar';
  return `Andar ${FLOOR_NAME_PARTS[(floor - 1) % FLOOR_NAME_PARTS.length]}`;
}

// ---------------------------------------------------------------- VIP
const VIP_TIERS = {
  ouro: { name: 'VIP Ouro', diamonds: 300, days: 15, goldBonus: 0.15, xpBonus: 0.25, dropBonus: 0.35 },
  esmeralda: { name: 'VIP Esmeralda', diamonds: 500, days: 30, goldBonus: 0.25, xpBonus: 0.45, dropBonus: 0.50 },
};

// Pacotes de diamante por ouro (Loja de Diamante)
const DIAMOND_PACKS_GOLD = [
  { id: 'p10', diamonds: 10, gold: 1500 },
  { id: 'p50', diamonds: 50, gold: 7000 },
  { id: 'p100', diamonds: 100, gold: 13000 },
  { id: 'p250', diamonds: 250, gold: 30000 },
  { id: 'p500', diamonds: 500, gold: 55000 },
  { id: 'p1000', diamonds: 1000, gold: 90000 },
];

// Pacotes Pix (valores confirmados por Magno em 2026-12-16)
const PIX_PACKS = [
  { id: 'pix100', diamonds: 100, priceBRL: 9.90, label: '100 💎 — R$ 9,90' },
  { id: 'pix350', diamonds: 350, priceBRL: 29.90, label: '350 💎 — R$ 29,90 (Combo +16%)' },
  { id: 'pix750', diamonds: 750, priceBRL: 59.90, label: '750 💎 — R$ 59,90' },
  { id: 'pix1500', diamonds: 1500, priceBRL: 109.90, label: '1.500 💎 — R$ 109,90' },
  { id: 'pix3000', diamonds: 3000, priceBRL: 199.90, label: '3.000 💎 — R$ 199,90' },
];

// ---------------------------------------------------------------- Torre dos Recursos
const RESOURCE_RARITIES = ['Comum', 'Incomum', 'Raro', 'Épico', 'Lendário', 'Mítico'];
const RESOURCE_FLOOR_LEVEL = [1, 5, 10, 15, 20, 25]; // nível da ferramenta p/ abrir o andar
const RESOURCE_PATHS = {
  corte: { name: 'Corte', tool: 'machado', resource: 'madeira', nodes: ['Árvore'] },
  mineracao: { name: 'Mineração', tool: 'picareta', resource: 'minerios', nodes: ['Rocha', 'Minério'] },
};
const TOOL_UPGRADE_COSTS = [
  null, // Comum -> Incomum
  { resources: { comum: 30 }, gold: 1000 },
  { resources: { incomum: 40, comum: 20 }, gold: 5000 },
  { resources: { raro: 40, incomum: 20 }, gold: 15000 },
  { resources: { epico: 40, raro: 20 }, gold: 50000 },
  { resources: { lendario: 40, epico: 20 }, gold: 150000 },
];
const TOOL_EXTRA_CHANCE = [0, 0.10, 0.25, 0.40, 0.55, 0.75]; // chance de +1 recurso por raridade
const TOOL_PRICE_DIAMONDS = 10; // Machado/Picareta Comum na Loja de Diamante
const RESOURCE_PETS = {
  comum: { bonus: 0.02, diamonds: 50 },
  incomum: { bonus: 0.05, diamonds: 150 },
  raro: { bonus: 0.15, diamonds: 400 },
  epico: { bonus: 0.30, diamonds: 1000 },
  lendario: { bonus: 0.50, diamonds: 2500 },
  mitico: { bonus: 0.80, diamonds: 6000 },
};

// Preços Divino (Heitor, Cidade Luar)
const DIVINO_PRICES = { Anel: 500, Colar: 500, Arma: 1500, default: 1000 };

// ---------------------------------------------------------------- util
function uid() { return crypto.randomUUID(); }
function randInt(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }
function hash01(n, salt = 0) {
  const x = Math.sin(n * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
}
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function formatGold(n) {
  if (n >= 1e9) return (n / 1e9).toFixed(1).replace(/\.0$/, '') + 'B';
  if (n >= 1e6) return (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'm';
  if (n >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'k';
  return String(Math.floor(n));
}

// ---------------------------------------------------------------- XP / nível
function xpNextForLevel(level) {
  return Math.floor(80 * Math.pow(level, 1.6)) + 100;
}
function vipActive(hero) {
  return hero.vip && hero.vip.expiresAt && hero.vip.expiresAt > Date.now() ? hero.vip : null;
}
function vipBonuses(hero) {
  const v = vipActive(hero);
  if (!v) return { gold: 0, xp: 0, drop: 0 };
  const t = VIP_TIERS[v.tier];
  if (!t) return { gold: 0, xp: 0, drop: 0 };
  return { gold: t.goldBonus, xp: t.xpBonus, drop: t.dropBonus };
}

// ---------------------------------------------------------------- herói
function createHero({ account, heroName, className }) {
  const cls = CLASSES[className];
  const equipment = {};
  for (const s of SLOTS) equipment[s] = null;
  // Equipamento inicial (Normal, teto Mítico — Divino nunca é inicial)
  equipment.Arma = newItem({ slot: 'Arma', rarity: 0, level: 1, className });
  const hero = {
    id: uid(),
    username: heroName,
    account,
    className,
    level: 1,
    xp: 0,
    xpNext: xpNextForLevel(1),
    gold: 100,
    diamonds: 0,
    floor: 1,
    maxFloor: 1,          // maior andar desbloqueado (torre normal)
    maxMestresFloor: 0,   // maior andar desbloqueado (Torre dos Mestres)
    lastFloorAbove100: 100,
    location: 'city',     // city | luar | tower | mestres | recurso
    x: 0, y: 0,
    hp: cls.baseHp, maxHp: cls.baseHp,
    mp: cls.baseMp, maxMp: cls.baseMp,
    ascensions: 0,
    zodiacPoints: 0,
    wing: null,           // key da asa equipada
    wings: [],            // keys das asas possuídas
    wingLevels: {},
    pet: null,            // {name, level, evolved, resourcePath?, resourceRarity?}
    pets: [],
    runes: [],            // {type, level}
    equipment,
    inventory: [],
    materials: { pena: 0, nucleo: 0, chaos: 0, essencia: 0, joia: 0, artefato: 0 },
    tools: {
      machado: { owned: false, level: 1, xp: 0, rarity: 0 },
      picareta: { owned: false, level: 1, xp: 0, rarity: 0 },
    },
    resources: {},        // ex: {madeira_comum: n, minerio_raro: n}
    resourcePets: {},     // {corte: 'raro', mineracao: 'comum'}
    vip: null,
    guild: null,
    guildMotto: '',
    titleChoice: 'auto',  // auto | none | <nome do título>
    titles: ['Aprendiz da Torre'],
    cleared: {},          // andares limpos (mapa revelado) — 'tower:12': true
    zodiac: {},           // {sign: level}
    forgeMastery: 0,
    attrs: { Forca: 10, Agilidade: 10, Defesa: 10, Energia: 10, Velocidade: 10 },
    magics: {},           // {nome: level}
    passives: {},         // {nome: level}
    attacks: {},          // {nome: level}
    storage: { central: [], luar: [] },
    dead: false,
    auto: false,
    createdAt: Date.now(),
  };
  for (const m of CLASS_MAGICS[className]) hero.magics[m] = 0;
  for (const a of ATTACK_UPGRADES) hero.attacks[a] = 0;
  for (const p of PASSIVES) hero.passives[p] = 0;
  for (const s of ZODIAC_SIGNS) hero.zodiac[s] = 0;
  return hero;
}

// ---------------------------------------------------------------- itens
const ITEM_PREFIX = {
  Elmo: ['Elmo', 'Capacete', 'Coroa', 'Chapéu'],
  Peitoral: ['Peitoral', 'Armadura', 'Colete', 'Manto'],
  Calca: ['Calça', 'Perneira', 'Calção'],
  Bota: ['Bota', 'Sapato', 'Greva'],
  Luva: ['Luva', 'Manopla', 'Guante'],
  Arma: ['Espada', 'Arco', 'Cajado', 'Adagas', 'Maça'],
  Escudo: ['Escudo', 'Broquel', 'Aegis'],
  Colar: ['Colar', 'Amuleto', 'Pingente'],
  Anel: ['Anel', 'Aliança', 'Selo'],
  Anel2: ['Anel', 'Aliança', 'Selo'],
};
const ITEM_SUFFIX = ['da Torre', 'do Abismo', 'Celestial', 'Sombrio', 'do Dragão', 'da Lua', 'do Trovão', 'Arcano', 'Sagrado', 'do Caos', 'Eterno', 'do Guerreiro'];

function rollRarityDrop() {
  // Drops limitados a Mítico (Divino nunca dropa)
  const r = Math.random();
  if (r < 0.45) return 0;
  if (r < 0.75) return 1;
  if (r < 0.90) return 2;
  if (r < 0.97) return 3;
  if (r < 0.995) return 4;
  return 5;
}
function rollSlots() {
  // 1 slot 1%, 2 slots 0,8%, 3 slots 0,6%, 4 slots 0,3% (só de Incomum p/ cima)
  const r = Math.random();
  if (r < 0.003) return 4;
  if (r < 0.009) return 3;
  if (r < 0.017) return 2;
  if (r < 0.027) return 1;
  return 0;
}
function newItem({ slot, rarity, level, className = null, plus = 0 }) {
  const prefixes = ITEM_PREFIX[slot] || ['Item'];
  // Arma de classe: o nome é sempre a arma da classe (Arco do Arqueiro,
  // Cajado do Mago...), nunca uma arma aleatória de outra classe.
  const classWeapon = slot === 'Arma' && className && CLASSES[className]
    ? CLASSES[className].weapon
    : null;
  const name = classWeapon
    ? `${classWeapon} ${ITEM_SUFFIX[randInt(0, ITEM_SUFFIX.length - 1)]}`
    : `${prefixes[randInt(0, prefixes.length - 1)]} ${ITEM_SUFFIX[randInt(0, ITEM_SUFFIX.length - 1)]}`;
  const base = Math.max(1, Math.round((level * 2 + 8) * (1 + rarity * 0.9)));
  const item = {
    id: uid(),
    name,
    slot,
    rarity,
    power: base,
    plus,
    slots: rarity >= 1 ? rollSlots() : 0,
    className: className || CLASS_NAMES[randInt(0, CLASS_NAMES.length - 1)],
  };
  return item;
}
function rollDrop(floor, isBoss) {
  // Drop comum 10%; boss garante 1 item
  if (!isBoss && Math.random() > 0.10) return null;
  const slot = SLOTS[randInt(0, SLOTS.length - 1)];
  const rarity = rollRarityDrop();
  const level = floor + randInt(2, 5);
  return newItem({ slot, rarity, level });
}
function rollRuneDrop(isBoss) {
  if (!isBoss) return null;
  if (Math.random() > 0.008) return null; // boss 0,8%
  return { type: RUNE_TYPES[randInt(0, RUNE_TYPES.length - 1)], level: 1 };
}
function rollMaterials(floor, isBoss) {
  const mats = {};
  const keys = ['pena', 'nucleo', 'chaos', 'essencia', 'joia', 'artefato'];
  const chance = isBoss ? 0.6 : 0.08;
  for (const k of keys) {
    if (Math.random() < chance) mats[k] = randInt(1, isBoss ? 3 : 1);
  }
  return mats;
}

// ---------------------------------------------------------------- monstros
const MONSTER_TYPES = [
  { kind: 'melee', names: ['Goblin', 'Orc', 'Esqueleto', 'Lobo Sombrio', 'Troll'] },
  { kind: 'archer', names: ['Arqueiro Sombrio', 'Caçador Espectral', 'Atirador Goblin', 'Elfo Caído'] },
  { kind: 'mage', names: ['Mago Sombrio', 'Bruxa', 'Feiticeiro', 'Elemental'] },
];
function monsterTypeForFloor(floor) {
  // variedade rotaciona a cada 2 andares
  return MONSTER_TYPES[Math.floor((floor - 1) / 2) % MONSTER_TYPES.length];
}
function monsterStats(floor, isBoss = false, mestres = false) {
  let level;
  if (mestres) {
    // Torre dos Mestres: andar 1 = nível 200, subindo até 300-400+
    level = 200 + (floor - 1) * 2 + randInt(0, 5);
  } else {
    level = floor + randInt(2, 5);
  }
  let hp = Math.round(14.6 * Math.pow(level, 1.5));
  let dmg = Math.round(3.8 * Math.pow(level, 1.35));
  let def = Math.round(1.24 * Math.pow(level, 1.3));
  // Buff andar 50 em diante (+25% dano, +30% def, +20% HP)
  if (!mestres && floor >= 50) { dmg *= 1.25; def *= 1.30; hp *= 1.20; }
  // Buff andar 101 em diante (+80% dano, +120% def, +40% HP) — acumula
  if (!mestres && floor >= 101) { dmg *= 1.80; def *= 2.20; hp *= 1.40; }
  if (isBoss) { hp *= 8; dmg *= 2.5; def *= 2; }
  const xp = Math.round((10 + level * 2) * 0.10 * (isBoss ? 10 : 1)); // XP de monstro 10%
  const gold = Math.round(level * randInt(2, 5) * (isBoss ? 10 : 1));
  return { level, hp: Math.round(hp), maxHp: Math.round(hp), dmg: Math.round(dmg), def: Math.round(def), xp, gold };
}
function spawnMonsters(floor, mestres = false) {
  const type = monsterTypeForFloor(mestres ? floor : floor);
  const count = mestres ? randInt(4, 6) : randInt(3, 6);
  const monsters = [];
  for (let i = 0; i < count; i++) {
    const st = monsterStats(floor, false, mestres);
    monsters.push({
      id: uid(),
      name: type.names[randInt(0, type.names.length - 1)],
      kind: type.kind,
      ...st,
      x: randInt(1, 18), y: randInt(1, 12),
      isBoss: false,
    });
  }
  if (floor % 5 === 0) {
    const st = monsterStats(floor, true, mestres);
    monsters.push({
      id: uid(),
      name: `Chefe do Andar ${floor}`,
      kind: 'boss',
      ...st,
      x: 9, y: 3,
      isBoss: true,
    });
  }
  return monsters;
}

// ---------------------------------------------------------------- baús
function chestForFloor(floor) {
  // ~287/1000 andares têm baú (1, às vezes 2)
  if (hash01(floor, 1) >= 0.287) return [];
  const chests = [{ id: `chest-${floor}-1`, floor, opened: false }];
  if (hash01(floor, 2) < 0.2) chests.push({ id: `chest-${floor}-2`, floor, opened: false });
  return chests;
}
function chestLoot(floor, hero) {
  const loot = [];
  const item = rollDrop(floor, true); // baú sempre dá item
  if (item) loot.push(item);
  const mats = rollMaterials(floor, true);
  for (const [k, v] of Object.entries(mats)) loot.push({ material: k, qty: v });
  const bonus = vipBonuses(hero);
  const gold = Math.round(floor * randInt(10, 30)); // ouro extra do baú NÃO leva bônus VIP
  return { items: loot, gold };
}

// ---------------------------------------------------------------- poder / dano
function equipmentPower(hero) {
  let p = 0;
  for (const s of SLOTS) {
    const it = hero.equipment[s];
    if (it) p += it.power * (1 + (it.plus || 0) * 0.15);
  }
  return Math.round(p);
}
function heroPower(hero) {
  let p = hero.level * 10;
  p += (hero.attrs.Forca + hero.attrs.Agilidade + hero.attrs.Defesa + hero.attrs.Energia + hero.attrs.Velocidade) * 2;
  p += equipmentPower(hero);
  for (const v of Object.values(hero.magics || {})) p += v * 15;
  for (const v of Object.values(hero.passives || {})) p += v * 12;
  for (const v of Object.values(hero.attacks || {})) p += v * 15;
  p += hero.ascensions * 500;
  p += (hero.zodiacPoints || 0) * 100;
  p += Object.values(hero.zodiac || {}).reduce((a, b) => a + b, 0) * 80;
  p += (hero.forgeMastery || 0) * 20;
  p += (hero.runes || []).reduce((a, r) => a + (r.level || 1) * 25, 0);
  if (hero.wing && WINGS[hero.wing]) p += WINGS[hero.wing].bonus.power;
  if (hero.pet) p += (hero.pet.level || 1) * 10 * (hero.pet.evolved ? 1.6 : 1);
  return Math.round(p);
}
function heroDamage(hero) {
  const cls = CLASSES[hero.className] || CLASSES.Guerreiro;
  let dmg = cls.baseDmg + hero.attrs.Forca * 2 + (hero.attacks.Dano || 0) * 8;
  const weapon = hero.equipment.Arma;
  if (weapon) dmg += weapon.power * (1 + (weapon.plus || 0) * 0.15);
  for (const [name, lvl] of Object.entries(hero.magics || {})) dmg += lvl * 3;
  if (hero.wing && WINGS[hero.wing]) dmg += WINGS[hero.wing].bonus.power * 0.1;
  // VIP NÃO aumenta dano (decisão de Magno, 2026-12-16)
  return Math.max(1, Math.round(dmg));
}
function recomputeMaxHpMp(hero) {
  const cls = CLASSES[hero.className] || CLASSES.Guerreiro;
  let hp = cls.baseHp + hero.level * 12 + hero.attrs.Defesa * 3 + (hero.passives['Regeneração de HP'] || 0) * 20;
  let mp = cls.baseMp + hero.level * 4 + hero.attrs.Energia * 3 + (hero.passives['Regeneração de MP'] || 0) * 10;
  if (hero.wing && WINGS[hero.wing]) hp += WINGS[hero.wing].bonus.hp;
  hero.maxHp = Math.round(hp);
  hero.maxMp = Math.round(mp);
  hero.hp = clamp(hero.hp, 0, hero.maxHp);
  hero.mp = clamp(hero.mp, 0, hero.maxMp);
}

// ---------------------------------------------------------------- upgrades por ouro
function upgradeCost(hero, kind, name) {
  const table = kind === 'magics' ? hero.magics : kind === 'passives' ? hero.passives : hero.attacks;
  const lvl = (table && table[name]) || 0;
  let base = 100 * Math.pow(lvl + 1, 1.6) * (1 + hero.level * 0.05);
  if (name === 'Velocidade' || name === 'Ganho de XP' || name === 'Ganho de Ouro') base *= 2; // os mais caros
  return Math.round(base);
}

// ---------------------------------------------------------------- ascensão
function canAscend(hero) { return hero.level >= 200; }
function ascendHero(hero) {
  if (!canAscend(hero)) return { ok: false, error: 'Precisa de nível 200 para ascender.' };
  hero.ascensions += 1;
  if (hero.ascensions >= 6) hero.zodiacPoints += 1; // 1 ponto por ascensão após desbloquear o zodíaco
  hero.level = 1;
  hero.xp = 0;
  hero.xpNext = xpNextForLevel(1);
  hero.attrs = { Forca: 10, Agilidade: 10, Defesa: 10, Energia: 10, Velocidade: 10 };
  recomputeMaxHpMp(hero);
  hero.hp = hero.maxHp;
  hero.mp = hero.maxMp;
  return { ok: true, ascensions: hero.ascensions };
}

// ---------------------------------------------------------------- desbloqueios
function unlocks(hero) {
  return {
    runes: hero.ascensions >= 2,
    pet: hero.ascensions >= 4,
    zodiac: hero.ascensions >= 6,
    wings: hero.ascensions >= 7,
    forge: hero.maxFloor >= 55,
    strengthen: hero.maxFloor >= 30,
  };
}
function earnedTitles(hero) {
  const maxF = Math.max(hero.maxFloor || 1, hero.maxMestresFloor ? 100 : 1);
  return TITLES.filter(t => maxF >= t.floor).map(t => t.name);
}
function activeTitle(hero) {
  if (hero.titleChoice === 'none') return null;
  const earned = earnedTitles(hero);
  if (hero.titleChoice === 'auto') return earned.length ? earned[earned.length - 1] : null;
  return earned.includes(hero.titleChoice) ? hero.titleChoice : null;
}

module.exports = {
  CLASSES, CLASS_NAMES, CLASS_MAGICS, ATTACK_UPGRADES, PASSIVES,
  RARITIES, RARITY_COLORS, SLOTS, ZODIAC_SIGNS, RUNE_TYPES,
  WINGS, WING_KEYS, TITLES, VIP_TIERS, DIAMOND_PACKS_GOLD, PIX_PACKS,
  RESOURCE_RARITIES, RESOURCE_FLOOR_LEVEL, RESOURCE_PATHS, TOOL_UPGRADE_COSTS,
  TOOL_EXTRA_CHANCE, TOOL_PRICE_DIAMONDS, RESOURCE_PETS, DIVINO_PRICES,
  uid, randInt, hash01, clamp, formatGold,
  xpNextForLevel, vipActive, vipBonuses,
  createHero, newItem, rollDrop, rollRuneDrop, rollMaterials, rollRarityDrop, rollSlots,
  monsterTypeForFloor, monsterStats, spawnMonsters,
  chestForFloor, chestLoot, floorName,
  equipmentPower, heroPower, heroDamage, recomputeMaxHpMp,
  upgradeCost, canAscend, ascendHero, unlocks, earnedTitles, activeTitle,
};
