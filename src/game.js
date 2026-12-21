// Regras centrais de A Torre dos Mil Andares — VERSÃO ANTIGA (servidor Muse).
// Diferenças para o Render v56: 2 heróis por conta, XP de monstro 10% do
// original, baús raros (~286/1000 andares), monstros andar+2 a +5, buffs
// andar 50 e 101 em diante, andar 100 = Cidade Luar, Torre dos Mestres,
// Divino NUNCA dropa (teto Mítico), asas Míticas com os nomes da versão
// antiga, VIP sem bônus de dano, Torre dos Recursos.
// Não coloque nenhuma senha ou segredo neste arquivo.
const CLASSES = {
  Guerreiro: { emoji: '🛡️', arma: 'Espada + Escudo', hp: 155, mp: 40, atk: 12, def: 15, spd: 1.0, cor: '#c0392b', skills: ['Golpe Pesado', 'Escudo Sagrado', 'Fúria'] },
  Arqueiro: { emoji: '🏹', arma: 'Arco + Aljava', hp: 100, mp: 60, atk: 18, def: 6, spd: 1.2, cor: '#27ae60', skills: ['Flecha Dupla', 'Chuva de Flechas', 'Tiro Certeiro'] },
  Mago: { emoji: '🔮', arma: 'Cajado + Grimório', hp: 85, mp: 140, atk: 22, def: 4, spd: 0.9, cor: '#8e44ad', skills: ['Bola de Fogo', 'Raio Arcano', 'Explosão Mágica'] },
  Assassino: { emoji: '🗡️', arma: 'Adagas', hp: 95, mp: 70, atk: 20, def: 5, spd: 1.5, cor: '#2c3e50', skills: ['Apunhalada', 'Sombra', 'Golpe Fatal'] },
  'Guardião': { emoji: '✨', arma: 'Relíquia + Escudo Sagrado', hp: 160, mp: 80, atk: 13, def: 14, spd: 0.9, cor: '#f1c40f', skills: ['Proteção Divina', 'Julgamento', 'Muralha'] },
};
// ---- Armas específicas por classe ----
// Cada classe usa SÓ a sua arma: Guerreiro = Espada, Arqueiro = Arco,
// Mago = Cajado, Assassino = Adagas, Guardião = Maça Sagrada.
// Drops de monstro, baú, loja, forja e ADM criam a arma DA CLASSE do
// herói — nunca um arco para um Guerreiro, nunca uma espada para um Mago.
// O item guarda 'weapon' (o tipo) e 'weaponClass' (a classe dona dele);
// arma de outra classe não equipa (o cliente recusa e o servidor, no
// save, devolve a arma para a mochila). Itens antigos sem 'weaponClass'
// continuam equipáveis (não quebra quem já joga).
const CLASS_WEAPONS = {
  Guerreiro: { type: 'Espada', icon: '⚔️', desc: 'Espada — só Guerreiro' },
  Arqueiro: { type: 'Arco', icon: '🏹', desc: 'Arco — só Arqueiro' },
  Mago: { type: 'Cajado', icon: '🪄', desc: 'Cajado — só Mago' },
  Assassino: { type: 'Adagas', icon: '🗡️', desc: 'Adagas — só Assassino' },
  'Guardião': { type: 'Maça Sagrada', icon: '🔨', desc: 'Maça Sagrada — só Guardião' },
};
function weaponForClass(className) { return CLASS_WEAPONS[className] || CLASS_WEAPONS.Guerreiro; }
// Nome do item: a arma leva o nome da arma da classe do herói
// ("Raro Arco da Torre", "Épico Cajado da Loja"); os outros slots
// continuam com o nome do slot ("Raro Elmo da Torre").
function itemNameFor(hero, slot, rarity, suffix) {
  if (slot === 'Arma') return rarity + ' ' + weaponForClass(hero && hero.className).type + ' ' + suffix;
  return rarity + ' ' + slot + ' ' + suffix;
}
// Dano da arma: 15% da pontuação do item (poder com fortalecimento).
// É o MESMO número que entra no dano do combate no servidor (ataque),
// então a comparação do item mostra o dano de verdade: trocar de arma
// muda o dano por golpe exatamente nessa diferença. Armadura e os outros
// slots não dão dano (dão Poder/Defesa) — itemDmg devolve 0 para eles.
function itemDmg(it) {
  if (!it || it.slot !== 'Arma') return 0;
  return Math.floor((it.power || 0) * (1 + 0.1 * (it.plus || 0)) * 0.15);
}
// Raridades: Divino existe (loja do Heitor, ADM) mas NUNCA dropa —
// drops, baús, forja, loja da Marta e equipamento inicial têm teto Mítico.
const RARITIES = {
  Normal: { cor: '#bdc3c7', mult: 1, chance: 0.55 },
  Incomum: { cor: '#2ecc71', mult: 1.3, chance: 0.25 },
  Raro: { cor: '#3b82f6', mult: 1.7, chance: 0.12 }, // Raro é azul
  'Épico': { cor: '#a855f7', mult: 2.2, chance: 0.03 },
  'Lendário': { cor: '#f59e0b', mult: 3.0, chance: 0.01 },
  'Mítico': { cor: '#ef4444', mult: 4.0, chance: 0.005 },
  Divino: { cor: '#ffd700', mult: 5.5, chance: 0 }, // teto Mítico nos drops
};
// Slots de equipamento: 5 de cada lado do personagem no inventário —
// Elmo, Peito, Calça, Botas, Luvas | Arma, Escudo, Amuleto, Anel, Anel2
// (DOIS anéis — o segundo é um slot de verdade: drops, forja, Divino e ADM).
const SLOTS = ['Elmo', 'Peito', 'Calça', 'Botas', 'Luvas', 'Arma', 'Escudo', 'Amuleto', 'Anel', 'Anel2'];
const ZODIAC = ['Áries', 'Touro', 'Gêmeos', 'Câncer', 'Leão', 'Virgem', 'Libra', 'Escorpião', 'Sagitário', 'Capricórnio', 'Aquário', 'Peixes'];
// Runas: Boss tem 0,8% de chance de dropar uma runa aleatória destas.
const RUNES = ['Runa de Força', 'Runa de Defesa', 'Runa de Agilidade', 'Runa de Velocidade', 'Runa de HP', 'Runa de MP'];
// Pets: comprados BEBÊS, sobem até Nv 10 e evoluem com o Mestre das Feras
// (+60% de força, continuam até Nv 20).
const PETS = ['Dragão Bebê', 'Fada Bebê', 'Lobo Bebê', 'Golem Bebê', 'Coruja Bebê', 'Gato Bebê'];
const PET_EVOLVE = { 'Dragão Bebê': 'Dragão', 'Fada Bebê': 'Fada', 'Lobo Bebê': 'Lobo', 'Golem Bebê': 'Golem', 'Coruja Bebê': 'Coruja', 'Gato Bebê': 'Gato' };
const MONSTER_TYPES = ['Slime', 'Goblin', 'Esqueleto', 'Aranha', 'Mago Sombrio', 'Golem'];
// ---- Skills por classe (aba Magias) ----
// Cada skill é comprada com ouro (custo de magia, base 90) e o nível fica em
// hero.skills[skill.key]. O efeito entra no combate no servidor via
// skillBonus(hero): 'dmg' soma % de dano, 'def' soma defesa. Skills com
// area:true também acertam monstros próximos (splash no servidor).
const CLASS_SKILLS = {
  Guerreiro: [
    { key: 'ataquePoderoso', name: 'Ataque Poderoso', icon: '⚔️', effect: 'dmg', per: 0.25, area: false, desc: 'Golpe pesado com a espada: +25% de dano por nível.' },
    { key: 'defesaAbsoluta', name: 'Defesa Absoluta', icon: '🛡️', effect: 'def', per: 8, area: false, desc: 'Escudo impenetrável: +8 de defesa por nível, você aguenta muito mais.' },
    { key: 'furiaGuerreiro', name: 'Fúria do Guerreiro', icon: '🔥', effect: 'dmg', per: 0.12, area: false, desc: 'Fúria em batalha: +12% de dano por nível e ataques mais rápidos.' },
  ],
  Arqueiro: [
    { key: 'chuvaFlechas', name: 'Chuva de Flechas', icon: '🌧️', effect: 'dmg', per: 0.20, area: true, desc: 'Chuva de flechas cai sobre o alvo e monstros próximos: +20% de dano por nível.' },
    { key: 'flechaRapida', name: 'Flecha Rápida', icon: '🏹', effect: 'dmg', per: 0.15, area: false, desc: 'Flechas mais rápidas: +15% de dano por nível.' },
    { key: 'tiroCerteiro', name: 'Tiro Certeiro', icon: '🎯', effect: 'dmg', per: 0.30, area: false, desc: 'Tiro certeiro no ponto fraco: +30% de dano por nível.' },
  ],
  Mago: [
    { key: 'bolaFogo', name: 'Bola de Fogo', icon: '🔥', effect: 'dmg', per: 0.30, area: false, desc: 'Bola de fogo que explode no alvo: +30% de dano por nível.' },
    { key: 'meteoro', name: 'Meteoro', icon: '☄️', effect: 'dmg', per: 0.25, area: true, desc: 'Meteoro cai do céu e atinge o alvo e monstros próximos: +25% de dano por nível.' },
    { key: 'explosaoArcana', name: 'Explosão Arcana', icon: '💥', effect: 'dmg', per: 0.20, area: true, desc: 'Explosão de magia arcana em área: +20% de dano por nível.' },
  ],
  Assassino: [
    { key: 'ataqueFurtivo', name: 'Ataque Furtivo', icon: '🗡️', effect: 'dmg', per: 0.25, area: false, desc: 'Ataque pelas sombras: +25% de dano por nível.' },
    { key: 'laminasSombrias', name: 'Lâminas Sombrias', icon: '🌑', effect: 'dmg', per: 0.20, area: true, desc: 'Lâminas sombrias cortam o alvo e monstros próximos: +20% de dano por nível.' },
    { key: 'golpeFatal', name: 'Golpe Fatal', icon: '💀', effect: 'dmg', per: 0.35, area: false, desc: 'Golpe fatal: +35% de dano por nível, chance de acabar com o monstro.' },
  ],
  'Guardião': [
    { key: 'muralhaSagrada', name: 'Muralha Sagrada', icon: '🧱', effect: 'def', per: 10, area: false, desc: 'Muralha sagrada: +10 de defesa por nível.' },
    { key: 'protecaoDivina', name: 'Proteção Divina', icon: '✨', effect: 'def', per: 6, area: false, desc: 'Proteção divina: +6 de defesa por nível, você quase não sente os golpes.' },
    { key: 'julgamentoSagrado', name: 'Julgamento Sagrado', icon: '⚖️', effect: 'dmg', per: 0.20, area: false, desc: 'Julgamento sagrado: +20% de dano por nível.' },
  ],
};
function skillBonus(hero) {
  // Soma os efeitos das skills da classe do herói. Heróis antigos sem as
  // chaves novas ganham 0 — nada quebra.
  const out = { dmgPct: 0, def: 0, areaLvl: 0 };
  const list = CLASS_SKILLS[hero.className] || [];
  const sk = hero.skills || {};
  for (const s of list) {
    const lvl = sk[s.key] || 0;
    if (!lvl) continue;
    if (s.effect === 'dmg') out.dmgPct += s.per * lvl;
    if (s.effect === 'def') out.def += s.per * lvl;
    if (s.area) out.areaLvl += lvl;
  }
  return out;
}
// ---- Asas — 10 tipos, desbloqueiam com 7 ascensões ----
// 6 criadas com materiais (Comum, Incomum, Raro, Épico, Lendário x2) e
// 4 Míticas compradas com diamantes 💎 (sem rolagem de sucesso: comprou, criou).
// Nomes Míticos da versão antiga: Abismo, Firmamento, Eterna e Divina da Torre.
// Cada asa tem nível mínimo, % de sucesso na criação, bônus (dano %, vida,
// mana, defesa, velocidade %) e materiais (Pena, Núcleo, Chaos, Essência,
// Joia, Artefato e Zen = ouro). Só uma asa fica equipada por vez;
// melhorar a asa equipada (com ouro) soma +5% dos bônus por nível.
// Equipar via ADM funciona antes das 7 ascensões — as 7 ascensões são só
// para criar/comprar uma asa nova com a Luna na Cidade Luar.
const WINGS = [
  { key: 'asaCeu', name: 'Asa do Céu', icon: '🪽', rarity: 'Comum', level: 10, chance: 0.80, dmgPct: 0.20, hp: 50, mp: 30, def: 12, spdPct: 0.10, cost: { pena: 5, nucleo: 1, chaos: 1, essencia: 0, joia: 0, artefato: 0, zen: 500 }, color: '#f8fafc' },
  { key: 'asaAlma', name: 'Asa da Alma', icon: '🪽', rarity: 'Incomum', level: 16, chance: 0.65, dmgPct: 0.38, hp: 90, mp: 60, def: 22, spdPct: 0.14, cost: { pena: 10, nucleo: 2, chaos: 2, essencia: 0, joia: 0, artefato: 0, zen: 1500 }, color: '#67e8f9' },
  { key: 'asaChaos', name: 'Asa do Chaos', icon: '🪽', rarity: 'Raro', level: 22, chance: 0.50, dmgPct: 0.65, hp: 140, mp: 100, def: 36, spdPct: 0.18, cost: { pena: 16, nucleo: 6, chaos: 3, essencia: 5, joia: 0, artefato: 0, zen: 3000 }, color: '#ef4444' },
  { key: 'asaFenix', name: 'Asa da Fênix', icon: '🔥', rarity: 'Épico', level: 40, chance: 0.45, dmgPct: 0.85, hp: 200, mp: 140, def: 50, spdPct: 0.22, cost: { pena: 25, nucleo: 10, chaos: 5, essencia: 10, joia: 2, artefato: 0, zen: 6000 }, color: '#f97316' },
  { key: 'asaDragao', name: 'Asa do Dragão', icon: '🐉', rarity: 'Lendário', level: 60, chance: 0.40, dmgPct: 1.10, hp: 280, mp: 190, def: 68, spdPct: 0.26, cost: { pena: 40, nucleo: 16, chaos: 8, essencia: 20, joia: 5, artefato: 1, zen: 10000 }, color: '#22c55e' },
  { key: 'asaCelestial', name: 'Asa Celestial', icon: '✨', rarity: 'Lendário', level: 80, chance: 0.35, dmgPct: 1.40, hp: 380, mp: 260, def: 90, spdPct: 0.30, cost: { pena: 60, nucleo: 25, chaos: 12, essencia: 35, joia: 10, artefato: 3, zen: 16000 }, color: '#facc15' },
  { key: 'asaAbismo', name: 'Asa do Abismo', icon: '🌑', rarity: 'Mítico', level: 110, chance: 1.00, dmgPct: 1.75, hp: 500, mp: 350, def: 115, spdPct: 0.34, diamondPrice: 80, cost: { pena: 0, nucleo: 0, chaos: 0, essencia: 0, joia: 0, artefato: 0, zen: 0 }, color: '#a855f7' },
  { key: 'asaFirmamento', name: 'Asa do Firmamento', icon: '🌌', rarity: 'Mítico', level: 150, chance: 1.00, dmgPct: 2.20, hp: 700, mp: 500, def: 150, spdPct: 0.40, diamondPrice: 120, cost: { pena: 0, nucleo: 0, chaos: 0, essencia: 0, joia: 0, artefato: 0, zen: 0 }, color: '#38bdf8' },
  { key: 'asaEterna', name: 'Asa Eterna', icon: '👑', rarity: 'Mítico', level: 180, chance: 1.00, dmgPct: 2.60, hp: 900, mp: 650, def: 190, spdPct: 0.45, diamondPrice: 200, cost: { pena: 0, nucleo: 0, chaos: 0, essencia: 0, joia: 0, artefato: 0, zen: 0 }, color: '#f0abfc' },
  { key: 'asaDivinaTorre', name: 'Asa Divina da Torre', icon: '👼', rarity: 'Mítico', level: 200, chance: 1.00, dmgPct: 3.00, hp: 1100, mp: 800, def: 220, spdPct: 0.50, diamondPrice: 300, cost: { pena: 0, nucleo: 0, chaos: 0, essencia: 0, joia: 0, artefato: 0, zen: 0 }, color: '#ffd700' },
];
const WING_MATS = [['pena', 'Pena 🪶'], ['nucleo', 'Núcleo 💠'], ['chaos', 'Chaos 🔮'], ['essencia', 'Essência ✨'], ['joia', 'Joia 🔷'], ['artefato', 'Artefato 🏺'], ['zen', 'Zen 🪙']];
function wingBonus(hero) {
  // Bônus da asa equipada. Herói sem asa (ou asa antiga sem nível) = 0.
  const out = { dmgPct: 0, hp: 0, mp: 0, def: 0, spdPct: 0 };
  if (!hero || !hero.wing) return out;
  const w = WINGS.find(x => x.key === hero.wing);
  if (!w) return out;
  const lvl = (hero.wingLevels && hero.wingLevels[hero.wing]) || 1;
  const mult = 1 + 0.05 * (lvl - 1); // melhorar a asa: +5% dos bônus por nível
  out.dmgPct = w.dmgPct * mult; out.hp = Math.floor(w.hp * mult); out.mp = Math.floor(w.mp * mult);
  out.def = Math.floor(w.def * mult); out.spdPct = w.spdPct * mult;
  return out;
}
function wingUpgradeCost(level) { return Math.floor(1000 * Math.pow(1.5, (level || 1) - 1)); } // melhorar a asa equipada, em ouro
// ---- Títulos: 40 tipos, um a cada 25 andares (andar 1 ao 976) ----
// Só o título pulsa acima da cabeça do herói, acima do nome. O jogador
// escolhe qual equipar (Automático = sempre o maior, ou Sem título).
const TITLES = [
  [1, 'Aprendiz da Torre'], [26, 'Andarilho'], [51, 'Explorador'], [76, 'Caçador de Andares'],
  [101, 'Guardião da Lua'], [126, 'Sentinela da Torre'], [151, 'Mestre de Espadas'], [176, 'Arqueiro da Lua'],
  [201, 'Mago do Abismo'], [226, 'Lâmina Sombria'], [251, 'Guardião Ancestral'], [276, 'Senhor dos Andares'],
  [301, 'Lenda Viva'], [326, 'Herói da Torre'], [351, 'Conquistador'], [376, 'Desbravador'],
  [401, 'Campeão da Lua'], [426, 'Mestre da Torre'], [451, 'Caçador de Dragões'], [476, 'Lorde da Torre'],
  [501, 'Semideus da Torre'], [526, 'Protetor do Reino'], [551, 'Mestre das Runas'], [576, 'Senhor da Forja'],
  [601, 'Guardião do Zodíaco'], [626, 'Mestre dos Pets'], [651, 'Lenda da Lua'], [676, 'Herói Ancestral'],
  [701, 'Conquistador de Mundos'], [726, 'Mestre Supremo'], [751, 'Guardião Eterno'], [776, 'Lorde Supremo'],
  [801, 'Semideus Supremo'], [826, 'Mestre dos Mestres'], [851, 'Lenda Eterna'], [876, 'Herói Supremo'],
  [901, 'Deus da Torre'], [926, 'Senhor dos Céus'], [951, 'Mestre do Infinito'], [976, 'Lenda dos Mil Andares'],
];
function floorTitle(floor) { let t = TITLES[0][1]; for (const [f, n] of TITLES) if (floor >= f) t = n; return t; }
function titlesEarned(maxFloor) { return TITLES.filter(([f]) => f <= (maxFloor || 1)).map(([, n]) => n); }
// Nome de cada andar (além do número): gira numa lista de temas.
// Ex.: "Andar 5 – Andar Noturno", "Andar 37 – Andar da Lua".
const FLOOR_NAMES = ['Andar da Lua', 'Andar Noturno', 'Andar das Sombras', 'Andar do Fogo', 'Andar do Gelo', 'Andar da Floresta', 'Andar do Vento', 'Andar da Tempestade', 'Andar do Cristal', 'Andar do Abismo', 'Andar da Luz', 'Andar do Trovão', 'Andar da Névoa', 'Andar do Deserto', 'Andar do Mar', 'Andar da Montanha', 'Andar do Espelho', 'Andar do Silêncio', 'Andar do Caos', 'Andar da Aurora'];
function floorName(floor) { return FLOOR_NAMES[((floor - 1) % FLOOR_NAMES.length + FLOOR_NAMES.length) % FLOOR_NAMES.length]; }
// ---- Labirinto: um por andar, sempre o mesmo para o mesmo andar ----
// Mundo 800x480 em lajes de 40px = 20x12 lajes. O labirinto é gerado por
// busca em profundidade (DFS) com seed do número do andar, sobre células
// 10x6 (cada célula vira a laje ímpar 2*cx+1, 2*cy+1). 1 = parede, 0 = chão.
// O ponto de entrada é a célula (5,5), embaixo no meio: laje (11,11).
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const MAZE_COLS = 20, MAZE_ROWS = 12, MAZE_SPAWN = { x: 460, y: 460 };
function mazeForFloor(floor, mestres) {
  const seed = (((mestres ? 100000 + floor : floor) * 2654435761) >>> 0);
  const rng = mulberry32(seed);
  const walls = [];
  for (let y = 0; y < MAZE_ROWS; y++) walls.push(new Array(MAZE_COLS).fill(1));
  const visited = [];
  for (let y = 0; y < 6; y++) visited.push(new Array(10).fill(false));
  const stack = [[5, 5]]; visited[5][5] = true; walls[11][11] = 0;
  while (stack.length) {
    const cur = stack[stack.length - 1], cx = cur[0], cy = cur[1];
    const nb = [];
    if (cx > 0 && !visited[cy][cx - 1]) nb.push([cx - 1, cy]);
    if (cx < 9 && !visited[cy][cx + 1]) nb.push([cx + 1, cy]);
    if (cy > 0 && !visited[cy - 1][cx]) nb.push([cx, cy - 1]);
    if (cy < 5 && !visited[cy + 1][cx]) nb.push([cx, cy + 1]);
    if (!nb.length) { stack.pop(); continue; }
    const n = nb[Math.floor(rng() * nb.length)], nx = n[0], ny = n[1];
    walls[cy + ny + 1][cx + nx + 1] = 0; // laje entre as duas células
    walls[2 * ny + 1][2 * nx + 1] = 0; visited[ny][nx] = true; stack.push([nx, ny]);
  }
  // Corredores mais LARGOS: derruba ~40% das paredes que têm chão dos
  // dois lados (cria trechos de 2 lajes e pequenas salas abertas, sem
  // desconectar nada — derrubar parede nunca isola uma laje). Usa o
  // mesmo RNG com seed do andar, então cliente e servidor geram o MESMO
  // labirinto. As bordas do mundo nunca caem (são os limites do mapa).
  for (let y = 1; y < MAZE_ROWS - 1; y++) for (let x = 1; x < MAZE_COLS - 1; x++) {
    if (walls[y][x]) {
      const horiz = !walls[y][x - 1] && !walls[y][x + 1];
      const vert = !walls[y - 1][x] && !walls[y + 1][x];
      if ((horiz || vert) && rng() < 0.4) walls[y][x] = 0;
    }
  }
  return walls;
}
function mazeHasLineOfSight(walls, x0, y0, x1, y1) {
  // Parede é barreira: amostra pontos ao longo da linha entre atacante
  // e alvo (a cada 8 px); se algum cair numa laje de parede, não há
  // visão — não dá para atacar através da parede, em nenhum sentido.
  // Vale para corpo a corpo, flecha, magia, skills e tiro automático.
  const dist = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.max(1, Math.ceil(dist / 8));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const tx = Math.floor((x0 + (x1 - x0) * t) / 40), ty = Math.floor((y0 + (y1 - y0) * t) / 40);
    if (tx < 0 || tx >= MAZE_COLS || ty < 0 || ty >= MAZE_ROWS) return false;
    if (walls[ty][tx]) return false;
  }
  return true;
}
function mazeFloorTiles(floor, mestres) {
  const w = mazeForFloor(floor, mestres), out = [];
  for (let y = 0; y < MAZE_ROWS; y++) for (let x = 0; x < MAZE_COLS; x++) if (!w[y][x]) out.push([x, y]);
  return out;
}
function mazeBossTile(floor, mestres) {
  // Laje de chão mais longe da entrada — é onde fica o Boss do andar.
  const tiles = mazeFloorTiles(floor, mestres);
  let best = tiles[0], bd = -1;
  for (const t of tiles) { const d = Math.abs(t[0] - 11) + Math.abs(t[1] - 11); if (d > bd) { bd = d; best = t; } }
  return best;
}
function mazeExitTile(floor, mestres) {
  // ESCADA "Subir" — saída do andar, no topo do labirinto (como no print
  // da versão antiga: escada de pedra no canto superior direito, com "Subir ↑").
  // É a laje de chão mais à direita entre as lajes das 2 linhas de cima
  // (a mais longe da entrada em caso de empate); se não houver nenhuma,
  // cai para a mais longe de todas.
  const tiles = mazeFloorTiles(floor, mestres);
  const top = tiles.filter(t => t[1] <= 1);
  const pool = top.length ? top : tiles;
  let best = pool[0], bd = -1;
  for (const t of pool) { const d = Math.abs(t[0] - 11) + Math.abs(t[1] - 11); if (t[0] > best[0] || (t[0] === best[0] && d > bd)) { bd = d; best = t; } }
  return best;
}
function mazeHitsWall(walls, x, y, r) {
  // Colisão por AABB: se qualquer canto do herói (raio r) cair numa laje
  // de parede (ou fora do mundo), há colisão.
  const pts = [[x - r, y - r], [x + r, y - r], [x - r, y + r], [x + r, y + r]];
  for (const p of pts) {
    const tx = Math.floor(p[0] / 40), ty = Math.floor(p[1] / 40);
    if (tx < 0 || tx >= MAZE_COLS || ty < 0 || ty >= MAZE_ROWS) return true;
    if (walls[ty][tx]) return true;
  }
  return false;
}
function xpForLevel(l) { return Math.floor(100 * Math.pow(l, 1.55)); }
// ---- Monstros (versão antiga) ----
// Nível = andar +2 a +5. XP = 10% do original. Rotação de tipo a cada
// 2 andares: corpo a corpo, arqueiros, magos.
function monsterLevel(floor, i) { return floor + 2 + (i % 4); } // andar +2 a +5
function towerMult(level) { // força da torre: 5.5x de ataque no Nv 20
  const t = Math.min(level, 20) / 20;
  return 1 + 4.5 * t * t;
}
function monsterTypeForFloor(floor) { // rotação a cada 2 andares: corpo a corpo, arqueiro, mago
  const k = Math.floor((floor - 1) / 2) % 3;
  return ['corpo', 'arqueiro', 'mago'][k];
}
// Buffs da torre normal (acumulam): andar 50 em diante +25% dano, +30%
// defesa, +20% HP; andar 101 em diante +80% dano, +120% defesa, +40% HP.
// Abaixo do andar 50 nada muda. Não vale para a Torre dos Mestres.
function monsterBuffs(floor) {
  let dmg = 1, def = 1, hp = 1;
  if (floor >= 50) { dmg *= 1.25; def *= 1.30; hp *= 1.20; }
  if (floor >= 101) { dmg *= 1.80; def *= 2.20; hp *= 1.40; }
  return { dmg, def, hp };
}
// Torre dos Mestres: 100 andares, monstros nível 200 no andar 1 subindo
// até 300–400+ no andar 100. Sem os buffs da torre normal.
function mestresMonsterLevel(floor, i) { return 200 + floor * 2 + (i % 5); }
// XP de monstro: 10% do original (versão antiga).
const MONSTER_XP_MULT = 0.10;
function monsterXp(level, boss) { const base = boss ? 200 * level : 12 * level; return Math.floor(base * MONSTER_XP_MULT); }
// ---- Baús: raros, ~286 em 1000 andares, 1 (às vezes 2), fixo por andar ----
// Os andares com baú são fixos (seed 20261220): começa no andar 2 e o
// próximo vem 3 ou 4 andares depois — média de 3,5 andares, ~286 baús.
// 2 baús quando a sorte do andar (hash) < 0.35. Na Torre dos Mestres não há baú.
const CHEST_FLOORS = (() => {
  const rng = mulberry32(20261220);
  const set = new Set();
  let f = 2;
  while (f <= 1000) { set.add(f); f += 3 + (rng() < 0.5 ? 0 : 1); }
  return set;
})();
function hasChest(floor, mestres) { if (mestres) return false; return CHEST_FLOORS.has(floor); }
function chestCount(floor, mestres) { return hasChest(floor, mestres) ? (hashFloor(floor + 7, mestres) < 0.35 ? 2 : 1) : 0; }
function hashFloor(floor, mestres) { // sorte fixa do andar (0 a 1): decide se são 1 ou 2 baús
  let h = (floor * 2654435761 + (mestres ? 97 : 13)) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  return (h % 1000) / 1000;
}
// Raridade sorteada: Divino NUNCA sai aqui (teto Mítico).
function rollRarity(rng = Math.random) {
  const r = rng();
  let acc = 0;
  for (const [name, d] of Object.entries(RARITIES)) {
    if (name === 'Divino') continue;
    acc += d.chance; if (r <= acc) return name;
  }
  return 'Normal';
}
// Slots em itens dropados (só Incomum ou melhor): 1 slot 1%, 2 slots 0,8%,
// 3 slots 0,6%, 4 slots 0,3%.
function rollSlots(rarity) {
  if (!rarity || rarity === 'Normal') return 0;
  const r = Math.random();
  if (r < 0.010) return 1;
  if (r < 0.018) return 2;
  if (r < 0.024) return 3;
  if (r < 0.027) return 4;
  return 0;
}
// Boss tem 0,8% de chance de dropar uma runa aleatória.
function rollRuneDrop(isBoss) { return !!isBoss && Math.random() < 0.008; }
function randomRune() { return RUNES[Math.floor(Math.random() * RUNES.length)]; }
function compactGold(v) {
  if (v < 1000) return String(Math.floor(v));
  const units = [[1e18, 'Qi'], [1e15, 'Qa'], [1e12, 'T'], [1e9, 'B'], [1e6, 'm'], [1e3, 'k']];
  for (const [n, s] of units) if (v >= n) { const x = v / n; return (x >= 100 ? Math.floor(x) : x.toFixed(x >= 10 ? 1 : 2).replace(/\.0+$/, '').replace(/(\.\d)0$/, '$1')) + s; }
  return String(Math.floor(v));
}
function powerOf(hero) {
  const a = hero.upgrades || {};
  const attr = (a.Força || 0) + (a.Agilidade || 0) + (a.Defesa || 0) + (a.Energia || 0) + (a.Velocidade || 0);
  let eq = 0;
  for (const it of Object.values(hero.equipment || {})) if (it) eq += (it.power || 0) * (1 + 0.1 * (it.plus || 0));
  let skLvl = 0;
  for (const s of (CLASS_SKILLS[hero.className] || [])) skLvl += (hero.skills && hero.skills[s.key]) || 0;
  const wingTier = hero.wing ? (WINGS.findIndex(w => w.key === hero.wing) + 1) : 0;
  const wingLvl = hero.wing ? ((hero.wingLevels && hero.wingLevels[hero.wing]) || 1) : 0;
  return Math.floor(hero.level * 10 + attr * 8 + eq + (hero.ascensions || 0) * 500 + (hero.zodiacPoints || 0) * 120 + (hero.pet ? 150 : 0) + (hero.runes || []).length * 80 + skLvl * 10 + wingTier * 150 + wingLvl * 20);
}
// ---- VIP (versão antiga) ----
// VIP NÃO aumenta dano — só ouro, XP e drop. Renovar soma os dias ao tempo restante.
const VIP_TIERS = {
  ouro: { name: 'VIP Ouro', days: 15, price: 300, goldPct: 0.15, xpPct: 0.25, dropPct: 0.35 },
  esmeralda: { name: 'VIP Esmeralda', days: 30, price: 500, goldPct: 0.25, xpPct: 0.45, dropPct: 0.50 },
};
function vipActive(hero) { return !!(hero && hero.vip && hero.vip.tier && hero.vip.until && hero.vip.until > Date.now()); }
function vipBonus(hero) {
  if (!vipActive(hero)) return { goldPct: 0, xpPct: 0, dropPct: 0 };
  const t = VIP_TIERS[hero.vip.tier];
  return t ? { goldPct: t.goldPct, xpPct: t.xpPct, dropPct: t.dropPct } : { goldPct: 0, xpPct: 0, dropPct: 0 };
}
// ---- Loja de Diamante: pacotes de 💎 por ouro (em jogo) ----
const DIAMOND_PACKS = [
  { id: 'd10', diamonds: 10, gold: 1500 },
  { id: 'd50', diamonds: 50, gold: 7000 },
  { id: 'd100', diamonds: 100, gold: 13000 },
  { id: 'd250', diamonds: 250, gold: 30000 },
  { id: 'd500', diamonds: 500, gold: 55000 },
  { id: 'd1000', diamonds: 1000, gold: 90000 },
];
// ---- Pix (dinheiro de verdade): pacotes confirmados pelo Magno ----
// 100 💎 R$ 9,90 · 350 💎 R$ 29,90 · 750 💎 R$ 59,90 · 1.500 💎 R$ 109,90 · 3.000 💎 R$ 199,90.
// O Pix automático (Mercado Pago) só existe se MERCADO_PAGO_ACCESS_TOKEN
// estiver definido; sem ele, o pagamento é MANUAL (QR + copia e cola do
// Magno, via PIX_QR_IMAGE_URL / PIX_COPY_PASTE / PIX_RECEIVER).
const PIX_PACKS = [
  { id: 'p100', diamonds: 100, priceBRL: 9.90 },
  { id: 'p350', diamonds: 350, priceBRL: 29.90 },
  { id: 'p750', diamonds: 750, priceBRL: 59.90 },
  { id: 'p1500', diamonds: 1500, priceBRL: 109.90 },
  { id: 'p3000', diamonds: 3000, priceBRL: 199.90 },
];
// ---- Divino: NUNCA dropa — só comprado com 💎 de Heitor na Cidade Luar ----
// Anel/colar 500 💎 cada, arma 1.500 💎, demais peças 1.000 💎 cada.
function divinoPrice(slot) {
  if (slot === 'Anel' || slot === 'Anel2') return 500;
  if (slot === 'Amuleto') return 500;
  if (slot === 'Arma') return 1500;
  return 1000;
}
// ---- Torre dos Recursos ----
// 2 caminhos (🪓 Corte e ⛏️ Mineração), 6 andares cada (Comum→Mítico).
// A porta do próximo andar só abre quando a ferramenta chega ao nível:
// andar 2 Nv 5, 3 Nv 10, 4 Nv 15, 5 Nv 20, 6 Mítico Nv 25. Cada caminho
// conta só a sua ferramenta. Sem a ferramenta, o caminho é trancado.
// Machado/Picareta Comum: 10 💎 cada na Loja de Diamante.
const TOOL_FLOOR_LEVEL = { 1: 1, 2: 5, 3: 10, 4: 15, 5: 20, 6: 25 };
const TOOL_RARITIES = ['Comum', 'Incomum', 'Raro', 'Épico', 'Lendário', 'Mítico'];
const TOOL_PRICE_DIAMONDS = 10;
// Forja de Ferramentas: custo em recursos (do mesmo caminho) + ouro, e o
// nível da ferramenta exigido é o do andar daquela raridade.
const TOOL_UPGRADE_COSTS = {
  Incomum: { res: { Comum: 30 }, gold: 1000, toolLevel: 5 },
  Raro: { res: { Incomum: 40, Comum: 20 }, gold: 5000, toolLevel: 10 },
  'Épico': { res: { Raro: 40, Incomum: 20 }, gold: 15000, toolLevel: 15 },
  'Lendário': { res: { 'Épico': 40, Raro: 20 }, gold: 50000, toolLevel: 20 },
  'Mítico': { res: { 'Lendário': 40, 'Épico': 20 }, gold: 150000, toolLevel: 25 },
};
// Ferramenta mais rara: coleta mais rápido e tem chance de +1 recurso.
const TOOL_EXTRA_CHANCE = { Comum: 0.10, Incomum: 0.20, Raro: 0.35, 'Épico': 0.50, 'Lendário': 0.65, 'Mítico': 0.75 };
const TOOL_GATHER_MS = { Comum: 3000, Incomum: 2500, Raro: 2000, 'Épico': 1500, 'Lendário': 1000, 'Mítico': 600 };
// Pets de recurso (só com 💎, um por caminho): % de XP extra da ferramenta.
// Comum +2%, Incomum +5%, Raro +15%, Épico +30%, Lendário +50%, Mítico +80%.
const RESOURCE_PETS = {
  Comum: { price: 50, xpPct: 0.02 },
  Incomum: { price: 150, xpPct: 0.05 },
  Raro: { price: 400, xpPct: 0.15 },
  'Épico': { price: 1000, xpPct: 0.30 },
  'Lendário': { price: 2500, xpPct: 0.50 },
  'Mítico': { price: 6000, xpPct: 0.80 },
};
const RESOURCE_PATHS = {
  corte: { tool: 'machado', resource: 'madeira', icon: '🪓', name: 'Corte' },
  mineracao: { tool: 'picareta', resource: 'minerio', icon: '⛏️', name: 'Mineração' },
};
// Ferramenta: 10 de XP por nível, até Nv 25 (máximo do andar Mítico).
function toolLevelForXp(xp) { return Math.min(25, Math.floor((xp || 0) / 10) + 1); }
// Materiais de criação: itens reais na mochila (Materiais), consumidos
// em Heitor, Luna, Safira e Mestre das Feras.
const MATERIALS = {
  pena: 'Pena 🪶', nucleo: 'Núcleo 💠', chaos: 'Chaos 🔮',
  essencia: 'Essência ✨', joia: 'Joia 🔷', artefato: 'Artefato 🏺',
};
function newHero(accountUsername, className, heroName) {
  // username = NOME DO HERÓI (o que aparece no jogo, escolhido pelo jogador).
  // account = LOGIN da conta. São coisas diferentes: o herói NÃO usa o login como nome.
  const c = CLASSES[className] || CLASSES.Guerreiro;
  return {
    username: heroName || accountUsername, account: accountUsername, className, level: 1, xp: 0, gold: 100, stones: 0, diamonds: 0,
    hp: c.hp, maxHp: c.hp, mp: c.mp, maxMp: c.mp, baseAtk: c.atk, baseDef: c.def,
    floor: 1, maxFloor: 1, returnFloor: 1,
    mestresFloor: 0, maxMestresFloor: 0, lastFloorAbove100: 0, diedFloor: 0,
    ascensions: 0, zodiacPoints: 0, zodiac: {}, runes: [], pet: null,
    wing: null, wingLevels: {}, wings: [], materials: { pena: 0, nucleo: 0, chaos: 0, essencia: 0, joia: 0, artefato: 0 },
    upgrades: { 'Força': 0, Agilidade: 0, Defesa: 0, Energia: 0, Velocidade: 0 },
    skills: Object.assign({ magias: 0, passivas: 0, tiro: 0, regenHp: 0, regenMp: 0 },
      Object.fromEntries(Object.values(CLASS_SKILLS).flat().map(s => [s.key, 0]))),
    inventory: [], equipment: {}, cleared: {}, guild: null, friends: [],
    location: 'city', x: 600, y: 360, title: 'Aprendiz da Torre', equippedTitle: 'auto',
    vip: null, forgeMastery: 0,
    tools: { machado: { owned: false, rarity: 'Comum', xp: 0 }, picareta: { owned: false, rarity: 'Comum', xp: 0 } },
    equippedTool: null, resources: { madeira: {}, minerio: {} }, resourcePets: { corte: null, mineracao: null },
    storageCentral: [], storageLuar: [],
  };
}
function upgradeCost(kind, name, level) {
  const base = { attr: 30, magia: 90, passiva: 80, tiro: 250 }[kind] || 30;
  if (name === 'Velocidade') return Math.floor(30 * Math.pow(1.35, level));
  return Math.floor(base * Math.pow(1.32, level));
}
// ---- ADM: trocar de classe e dar/tirar level (só a conta 'sacola') ----
// HP/MP máximos de um herói: base da classe + 8 de HP e 4 de MP por nível
// ganho desde o nível 1 + bônus da asa equipada. É a mesma conta que o
// level-up normal faz (gainXp no servidor: +8 HP / +4 MP por nível), então
// trocar de classe ou mudar o level por ADM deixa o herói consistente.
function recomputeVitals(hero) {
  const c = CLASSES[hero.className] || CLASSES.Guerreiro;
  const wb = wingBonus(hero);
  hero.maxHp = c.hp + (hero.level - 1) * 8 + wb.hp;
  hero.maxMp = c.mp + (hero.level - 1) * 4 + wb.mp;
  hero.hp = hero.maxHp; hero.mp = hero.maxMp;
}
function applyClassStats(hero, className) {
  // Troca a classe: base de ataque/defesa da nova classe, HP/MP máximos
  // recalculados pela base da nova classe, e as skills da classe ANTIGA
  // são zeradas (as skills genéricas — magias, passivas, tiro, regen — ficam).
  const c = CLASSES[className];
  if (!c) return false;
  hero.className = className;
  hero.baseAtk = c.atk; hero.baseDef = c.def;
  hero.skills = hero.skills || {};
  for (const list of Object.values(CLASS_SKILLS)) for (const s of list) hero.skills[s.key] = 0;
  recomputeVitals(hero);
  return true;
}
function setHeroLevel(hero, level) {
  // Level do ADM: 1 a 200 (teto do jogo — acima disso é ascensão).
  // Zera o XP do nível atual e recalcula HP/MP máximos pelo novo nível.
  const n = Math.max(1, Math.min(200, parseInt(level, 10) || 1));
  hero.level = n; hero.xp = 0;
  recomputeVitals(hero);
  return n;
}
module.exports = {
  CLASSES, CLASS_WEAPONS, weaponForClass, itemNameFor, itemDmg, CLASS_SKILLS, skillBonus,
  WINGS, WING_MATS, wingBonus, wingUpgradeCost, RARITIES, SLOTS, ZODIAC, RUNES, PETS, PET_EVOLVE,
  MONSTER_TYPES, TITLES, FLOOR_NAMES, floorTitle, titlesEarned, floorName,
  MAZE_COLS, MAZE_ROWS, MAZE_SPAWN, mazeForFloor, mazeFloorTiles, mazeBossTile, mazeExitTile,
  mazeHitsWall, mazeHasLineOfSight, xpForLevel, monsterLevel, towerMult, monsterTypeForFloor,
  monsterBuffs, mestresMonsterLevel, MONSTER_XP_MULT, monsterXp,
  CHEST_FLOORS, hasChest, chestCount, rollRarity, rollSlots, rollRuneDrop, randomRune,
  compactGold, powerOf, newHero, upgradeCost, applyClassStats, setHeroLevel,
  VIP_TIERS, vipActive, vipBonus, DIAMOND_PACKS, PIX_PACKS, divinoPrice,
  TOOL_FLOOR_LEVEL, TOOL_RARITIES, TOOL_PRICE_DIAMONDS, TOOL_UPGRADE_COSTS,
  TOOL_EXTRA_CHANCE, TOOL_GATHER_MS, RESOURCE_PETS, RESOURCE_PATHS, toolLevelForXp, MATERIALS,
};
