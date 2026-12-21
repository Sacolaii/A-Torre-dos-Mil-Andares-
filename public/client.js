/* =====================================================================
   A TORRE DOS MIL ANDARES — versão antiga (rebuild do zero)
   Frontend 100% canvas 2D desenhado em código. Sem imagens externas.
   Backend: REST + Socket.IO (contrato /api/*). Defensivo: fallbacks
   quando campos vierem ausentes; modo offline local se o servidor
   não responder (herói local salvo em localStorage).
   ===================================================================== */
'use strict';

/* ---------------- util ---------------- */
const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));
const clamp = (v,a,b)=>Math.max(a,Math.min(b,v));
const rand = (a,b)=>a+Math.random()*(b-a);
const randi = (a,b)=>Math.floor(rand(a,b+1));
const pick = arr=>arr[Math.floor(Math.random()*arr.length)];
function hashStr(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0}
function rng(seed){let s=seed>>>0||1;return()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296}}
function fmtGold(n){n=Math.floor(n||0);if(n>=1e12)return (n/1e12).toFixed(1).replace('.0','')+'T';if(n>=1e9)return (n/1e9).toFixed(1).replace('.0','')+'B';if(n>=1e6)return (n/1e6).toFixed(1).replace('.0','')+'m';if(n>=1e3)return (n/1e3).toFixed(1).replace('.0','')+'k';return ''+n}
function fmtNum(n){return (n||0).toLocaleString('pt-BR')}
function fmtTime(ms){if(ms==null)return '—';const d=Math.max(0,Math.floor(ms/86400000));const h=Math.floor(ms%86400000/3600000);if(d>0)return d+'d '+h+'h';const m=Math.floor(ms%3600000/60000);if(h>0)return h+'h '+m+'m';return m+'m'}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function toast(msg,ms){const r=$('#toast-root');if(!r)return;const d=document.createElement('div');d.className='toast';d.textContent=msg;r.appendChild(d);setTimeout(()=>{d.style.opacity='0';d.style.transition='opacity .4s';setTimeout(()=>d.remove(),450)},ms||2600)}

/* ---------------- raridade / classes ---------------- */
const RARITY=['Normal','Incomum','Raro','Épico','Lendário','Mítico','Divino'];
const RARITY_COLOR=['#b8bec9','#2ecc71','#3d8bff','#a55eea','#ff8c1a','#ff3b3b','#ffd700'];
const CLASSES={
  Guerreiro:{icon:'⚔️',color:'#c0392b',hair:'#3b2a1a',skin:'#e8b98a',cloth:'#8e2f26',desc:'Espada e escudo. Dano alto e muita defesa.',skills:['Ataque Poderoso','Defesa Absoluta','Fúria do Guerreiro']},
  Arqueiro:{icon:'🏹',color:'#27ae60',hair:'#5a3a1a',skin:'#eec39a',cloth:'#1e6b3a',desc:'Arco e flecha. Rápido, ataca de longe.',skills:['Chuva de Flechas','Flecha Rápida','Tiro Certeiro']},
  Mago:{icon:'🔮',color:'#7b2ff7',hair:'#e8e8e8',skin:'#f0c8a0',cloth:'#4a2a8a',desc:'Cajado arcano. Magias de fogo e meteoro.',skills:['Bola de Fogo','Meteoro','Explosão Arcana']},
  Assassino:{icon:'🗡️',color:'#2c3e50',hair:'#111',skin:'#e8b98a',cloth:'#22303e',desc:'Adagas sombrias. Golpes fatais e velozes.',skills:['Ataque Furtivo','Lâminas Sombrias','Golpe Fatal']},
  'Guardião':{icon:'🔨',color:'#d4a017',hair:'#7a5a2a',skin:'#eec39a',cloth:'#8a6d1f',desc:'Maça sagrada. Muralha viva do grupo.',skills:['Muralha Sagrada','Proteção Divina','Julgamento Sagrado']}
};
const CLASS_ORDER=['Guerreiro','Arqueiro','Mago','Assassino','Guardião'];
const ATTACKS=['Força','Agilidade','Defesa','Energia','Velocidade'];
const PASSIVES=['Regeneração de HP','Regeneração de MP','XP extra','Ouro extra','Drop extra'];
const RUNE_NAMES=['Força','Defesa','Agilidade','Velocidade','HP','MP'];
const ZODIAC=['Áries','Touro','Gêmeos','Câncer','Leão','Virgem','Libra','Escorpião','Sagitário','Capricórnio','Aquário','Peixes'];
const TITLES=['Aprendiz da Torre','Explorador','Caçador de Andares','Guerreiro da Torre','Veterano','Mestre de Andar','Guardião da Escada','Conquistador','Lenda Viva','Herói da Torre','Campeão','Senhor dos Andares','Imortal','Terror dos Monstros','Rei da Torre','Soberano','Anjo da Torre','Demônio da Torre','Luz da Torre','Sombra da Torre','Protetor','Destruidor','Andarilho','Escalador','Dominador','Imperador','Deus Menor','Titã','Celestial','Infernal','Eterno','Infinito','Supremo','Onipotente','Mítico','Divino','Transcendente','Absoluto','Lendário','Deus da Torre'];
const WINGS=[
  {key:'ceu',name:'Asa do Céu',rarity:1,stats:{dano:20,vida:100,mana:40,def:10,vel:2},mats:{pena:10,essencia:2},chance:90,buy:0,desc:'Asa dourada em leque.'},
  {key:'alma',name:'Asa da Alma',rarity:2,stats:{dano:45,vida:220,mana:90,def:22,vel:4},mats:{pena:25,essencia:6,nucleo:1},chance:80,buy:0,desc:'Borboleta azul da alma.'},
  {key:'chaos',name:'Asa do Chaos',rarity:3,stats:{dano:90,vida:450,mana:180,def:45,vel:7},mats:{pena:50,essencia:15,nucleo:3,chaos:2},chance:65,buy:0,desc:'Espinhos vermelhos do caos.'},
  {key:'fenix',name:'Asa da Fênix',rarity:3,stats:{dano:110,vida:520,mana:200,def:50,vel:8},mats:{pena:60,essencia:20,nucleo:4,chaos:3},chance:60,buy:0,desc:'Chamas vivas da fênix.'},
  {key:'dragao',name:'Asa do Dragão',rarity:4,stats:{dano:180,vida:900,mana:320,def:80,vel:11},mats:{pena:100,essencia:35,nucleo:8,chaos:6,artefato:2},chance:45,buy:0,desc:'Escamas de dragão ancião.'},
  {key:'celestial',name:'Asa Celestial',rarity:4,stats:{dano:220,vida:1100,mana:400,def:95,vel:13},mats:{pena:130,essencia:45,nucleo:10,chaos:8,artefato:4},chance:40,buy:0,desc:'Luz pura dos céus.'},
  {key:'abismo',name:'Asa do Abismo',rarity:5,stats:{dano:350,vida:1800,mana:650,def:150,vel:18},mats:{},chance:100,buy:800,desc:'Trevas que engolem a luz.'},
  {key:'firmamento',name:'Asa do Firmamento',rarity:5,stats:{dano:380,vida:2000,mana:700,def:165,vel:19},mats:{},chance:100,buy:900,desc:'Estrelas do firmamento.'},
  {key:'eterna',name:'Asa Eterna',rarity:5,stats:{dano:420,vida:2300,mana:800,def:180,vel:21},mats:{},chance:100,buy:1200,desc:'A asa que nunca morre.'},
  {key:'divina',name:'Asa Divina da Torre',rarity:6,stats:{dano:600,vida:3500,mana:1200,def:260,vel:28},mats:{},chance:100,buy:2000,desc:'A própria torre em forma de asa.'}
];
const PETS=['Lobo Bebê','Dragão Bebê','Fada Bebê','Golem Bebê','Coruja Bebê','Gato Bebê'];
const RES_PETS=[{rarity:1,name:'Pet Corte Comum',bonus:2,price:50},{rarity:2,name:'Pet Corte Incomum',bonus:5,price:150},{rarity:3,name:'Pet Corte Raro',bonus:15,price:400},{rarity:4,name:'Pet Corte Épico',bonus:30,price:1000},{rarity:5,name:'Pet Corte Lendário',bonus:50,price:2500},{rarity:6,name:'Pet Corte Mítico',bonus:80,price:6000}];
const GOLD_PACKS=[{id:'g10',dia:10,gold:1500},{id:'g50',dia:50,gold:7000},{id:'g100',dia:100,gold:12000},{id:'g300',dia:300,gold:30000},{id:'g1000',dia:1000,gold:90000}];
const PIX_PACKS=[{id:'pix100',dia:100,brl:'9,90'},{id:'pix350',dia:350,brl:'29,90',tag:'Combo +16%'},{id:'pix750',dia:750,brl:'59,90'},{id:'pix1500',dia:1500,brl:'109,90'},{id:'pix3000',dia:3000,brl:'199,90'}];
const VIP_TIERS=[
  {tier:'ouro',name:'VIP Ouro',days:15,price:300,bonus:{gold:15,xp:25,drop:35},color:'#ffd700'},
  {tier:'esmeralda',name:'VIP Esmeralda',days:30,price:500,bonus:{gold:25,xp:45,drop:50},color:'#2ecc71'}
];
const FLOOR_NAMES=['Andar da Lua','Andar Noturno','Andar do Vento','Andar das Sombras','Andar do Fogo','Andar do Gelo','Andar da Terra','Andar do Trovão','Andar da Névoa','Andar Dourado','Andar Carmesim','Andar Esmeralda','Andar do Abismo','Andar Celeste','Andar Sombrio','Andar da Aurora','Andar do Crepúsculo','Andar de Cristal','Andar de Ossos','Andar de Espinhos'];
const MONSTER_TYPES=[
  {name:'Slime',color:'#5ec96a',shape:'slime'},{name:'Goblin',color:'#7fae4a',shape:'goblin'},
  {name:'Esqueleto',color:'#e8e8e8',shape:'skeleton'},{name:'Orc',color:'#4a7a3a',shape:'orc'},
  {name:'Aranha',color:'#5a3a6a',shape:'spider'},{name:'Mago Sombrio',color:'#6a3a9a',shape:'mage'},
  {name:'Lobo',color:'#8a8a8a',shape:'wolf'},{name:'Demônio',color:'#c0392b',shape:'demon'},
  {name:'Arqueiro Morto',color:'#3a6a8a',shape:'archer'},{name:'Cavaleiro',color:'#7a7a8a',shape:'knight'}
];
const TOOL_FLOORS=[{lvl:1},{lvl:5},{lvl:10},{lvl:15},{lvl:20},{lvl:25}];
const UPDATES=[
  ['antiga-v1','Versão antiga de volta — o jogo clássico do Muse, com cidade na floresta, rio 3D, Cidade Luar, Torre dos Recursos, VIP e Loja de Diamante.'],
  ['antiga-v1','Inventário — personagem inteiro no centro do inventário, num quadrado, com cabeça, pés, arma e asas visíveis.'],
  ['antiga-v1','Asas — 10 asas com desenho próprio, sempre atrás do corpo, nascendo nas omoplatas, penas em 3 camadas.'],
  ['antiga-v1','Cidade — torre real no centro com o nome "Torre" pulsando, rio entrando na cidade num laguinho de pedra, pássaros voando.'],
  ['antiga-v1','Morte — painel só com "☠️ Você morreu" e contagem de 4 segundos; ao renascer, só "Você renasceu".']
];

/* ---------------- i18n ---------------- */
const LANGS=[{code:'pt',flag:'🇧🇷',name:'Português'},{code:'en',flag:'🇺🇸',name:'English'},{code:'es',flag:'🇪🇸',name:'Español'},{code:'fr',flag:'🇫🇷',name:'Français'},{code:'ja',flag:'🇯🇵',name:'日本語'}];
const I18N={
  pt:{mmorpg:'MMORPG em tempo real',acesso:'ACESSO DO HERÓI',senha:'SENHA',mostrar:'mostrar senha',salvar:'Salvar login e senha',entrar:'ENTRAR NO JOGO',recuperar:'Recuperar conta?',clique:'Clique aqui',novo:'Novo por aqui?',criar:'Criar conta',atualizacoes:'Atualizações',oquemudou:'o que mudou no jogo',criacao:'CRIAÇÃO DE CONTA',usuario:'USUÁRIO (LOGIN)',confirmar:'CONFIRMAR SENHA',criarconta:'CRIAR CONTA',japossui:'Já possui uma conta?',fazerlogin:'Clique aqui para fazer Login',escolhaheroi:'ESCOLHA SEU HERÓI',nomeheroi:'NOME DO HERÓI (mín. 5 letras)',voltar:'Voltar',criarentrar:'CRIAR E ENTRAR',ataques:'Ataques',atributos:'atributos c/ ouro',magias:'Magias',habilidades:'habilidades c/ ouro',passivas:'Passivas',bonus:'bônus c/ ouro',automatico:'Automático'},
  en:{mmorpg:'Real-time MMORPG',acesso:'HERO LOGIN',senha:'PASSWORD',mostrar:'show password',salvar:'Save login and password',entrar:'ENTER THE GAME',recuperar:'Recover account?',clique:'Click here',novo:'New here?',criar:'Create account',atualizacoes:'Updates',oquemudou:'what changed in the game',criacao:'CREATE ACCOUNT',usuario:'USERNAME (LOGIN)',confirmar:'CONFIRM PASSWORD',criarconta:'CREATE ACCOUNT',japossui:'Already have an account?',fazerlogin:'Click here to Login',escolhaheroi:'CHOOSE YOUR HERO',nomeheroi:'HERO NAME (min. 5 letters)',voltar:'Back',criarentrar:'CREATE & ENTER',ataques:'Attacks',atributos:'attributes with gold',magias:'Spells',habilidades:'skills with gold',passivas:'Passives',bonus:'bonus with gold',automatico:'Automatic'},
  es:{mmorpg:'MMORPG en tiempo real',acesso:'ACCESO DEL HÉROE',senha:'CONTRASEÑA',mostrar:'mostrar contraseña',salvar:'Guardar login y contraseña',entrar:'ENTRAR AL JUEGO',recuperar:'¿Recuperar cuenta?',clique:'Haz clic aquí',novo:'¿Nuevo por aquí?',criar:'Crear cuenta',atualizacoes:'Actualizaciones',oquemudou:'qué cambió en el juego',criacao:'CREACIÓN DE CUENTA',usuario:'USUARIO (LOGIN)',confirmar:'CONFIRMAR CONTRASEÑA',criarconta:'CREAR CUENTA',japossui:'¿Ya tienes cuenta?',fazerlogin:'Haz clic aquí para entrar',escolhaheroi:'ELIGE TU HÉROE',nomeheroi:'NOMBRE DEL HÉROE (mín. 5 letras)',voltar:'Volver',criarentrar:'CREAR Y ENTRAR',ataques:'Ataques',atributos:'atributos con oro',magias:'Magias',habilidades:'habilidades con oro',passivas:'Pasivas',bonus:'bonus con oro',automatico:'Automático'},
  fr:{mmorpg:'MMORPG en temps réel',acesso:'ACCÈS DU HÉROS',senha:'MOT DE PASSE',mostrar:'afficher',salvar:'Enregistrer identifiant et mot de passe',entrar:'ENTRER DANS LE JEU',recuperar:'Récupérer le compte ?',clique:'Cliquez ici',novo:'Nouveau ici ?',criar:'Créer un compte',atualizacoes:'Mises à jour',oquemudou:'ce qui a changé',criacao:'CRÉATION DE COMPTE',usuario:'UTILISATEUR (LOGIN)',confirmar:'CONFIRMER LE MOT DE PASSE',criarconta:'CRÉER UN COMPTE',japossui:'Vous avez déjà un compte ?',fazerlogin:'Cliquez ici pour vous connecter',escolhaheroi:'CHOISIS TON HÉROS',nomeheroi:'NOM DU HÉROS (min. 5 lettres)',voltar:'Retour',criarentrar:'CRÉER ET ENTRER',ataques:'Attaques',atributos:'attributs avec or',magias:'Magies',habilidades:'compétences avec or',passivas:'Passifs',bonus:'bonus avec or',automatico:'Automatique'},
  ja:{mmorpg:'リアルタイムMMORPG',acesso:'ヒーローログイン',senha:'パスワード',mostrar:'表示',salvar:'ログイン情報を保存',entrar:'ゲームに入る',recuperar:'アカウントを復旧？',clique:'ここをクリック',novo:'初めての方？',criar:'アカウント作成',atualizacoes:'アップデート',oquemudou:'変更内容',criacao:'アカウント作成',usuario:'ユーザー名（ログイン）',confirmar:'パスワード確認',criarconta:'アカウント作成',japossui:'アカウントをお持ちですか？',fazerlogin:'ここからログイン',escolhaheroi:'ヒーローを選ぶ',nomeheroi:'ヒーロー名（5文字以上）',voltar:'戻る',criarentrar:'作成して入る',ataques:'攻撃',atributos:'ゴールドで属性',magias:'魔法',habilidades:'ゴールドでスキル',passivas:'パッシブ',bonus:'ゴールドでボーナス',automatico:'自動'}
};
let lang=localStorage.getItem('torre_lang')||'pt';
function t(k){return (I18N[lang]&&I18N[lang][k])||I18N.pt[k]||k}
function applyI18n(){$$('[data-i18n]').forEach(el=>{el.textContent=t(el.dataset.i18n)});$$('.lang-flag').forEach(b=>{b.textContent=(LANGS.find(l=>l.code===lang)||LANGS[0]).flag})}

/* ---------------- estado ---------------- */
const S={
  token:localStorage.getItem('torre_token')||null,
  account:null, hero:null, characters:[],
  socket:null, online:false, offline:false,
  screen:'login',
  location:'city', // city | luar | tower | mestres | recurso
  floor:1, towerKind:'normal',
  auto:false, dead:false, deadUntil:0,
  cam:{x:0,y:0,zoom:0.7},
  player:{x:0,y:0,dir:'down',moving:false,walkPhase:0,attacking:0,target:null,tx:null,ty:null,path:[]},
  monsters:[], chests:[], others:[], floaters:[], birds:[],
  maze:null, mazeSeed:0,
  clearedLocal:{}, // "floor" -> Set de tiles limpos (espelho local de hero.cleared)
  chat:{channel:'global',msgs:{local:[],global:[],guilda:[],privado:[]},unread:0,open:false},
  settings:{volume:70,music:false,gfx:'Alto',sound:true},
  selClass:'Guerreiro',
  panel:null, panelData:{},
  lastSave:0, version:'antiga-v1',
  npcNear:null, interactTarget:null,
  nodes:[], // nós de recurso (árvore/pedra)
  lastLeftAt:Date.now()
};
try{const st=JSON.parse(localStorage.getItem('torre_settings')||'{}');Object.assign(S.settings,st)}catch(e){}
try{S.clearedLocal=JSON.parse(localStorage.getItem('torre_cleared')||'{}')}catch(e){S.clearedLocal={}}
function saveSettings(){localStorage.setItem('torre_settings',JSON.stringify(S.settings))}
function saveClearedLocal(){try{localStorage.setItem('torre_cleared',JSON.stringify(S.clearedLocal))}catch(e){}}

/* ---------------- API ---------------- */
async function api(path,opts){
  opts=opts||{};
  const headers={'Content-Type':'application/json'};
  if(S.token)headers['Authorization']='Bearer '+S.token;
  let res;
  try{res=await fetch(path,{method:opts.method||'GET',headers,body:opts.body?JSON.stringify(opts.body):undefined})}catch(e){throw new Error('offline')}
  let data={};
  try{data=await res.json()}catch(e){data={}}
  if(!res.ok)throw new Error(data.error||data.message||('HTTP '+res.status));
  return data;
}
function apiSafe(p,o){return api(p,o).catch(()=>null)}

/* ---------------- socket ---------------- */
function connectSocket(){
  if(typeof io==='undefined'){S.online=false;return}
  try{
    const s=io({auth:{token:S.token||''},transports:['websocket','polling']});
    S.socket=s;
    s.on('connect',()=>{S.online=true});
    s.on('disconnect',()=>{S.online=false});
    s.on('floor',d=>{if(d){if(d.hero)applyHero(d.hero);if(d.room)applyRoom(d.room)}});
    s.on('hero',h=>{if(h)applyHero(h)});
    s.on('toast',m=>{if(typeof m==='string')toast(m);else if(m&&m.text)toast(m.text)});
    s.on('chestOpened',d=>{toast('🎁 Baú aberto!')});
    s.on('chestLoot',d=>{showChestLoot(d&&d.loot?d.loot:d)});
    s.on('playerLeave',d=>{if(d&&d.name)S.others=S.others.filter(o=>o.name!==d.name)});
    s.on('trade',d=>{if(d&&d.from)showTradeRequest(d.from)});
    s.on('tradeAccept',d=>{toast('🤝 Troca aceita por '+(d&&d.from||'outro jogador')+'!')});
    s.on('tradeDecline',d=>{toast('🤝 Troca recusada.')});
    s.on('pvp',d=>{});
  }catch(e){S.online=false}
}
function emit(ev,data){if(S.socket&&S.socket.connected){try{S.socket.emit(ev,data||{})}catch(e){}}}

/* ---------------- herói ---------------- */
function defaultHero(name,className){
  return {username:S.account&&S.account.username||'jogador',account:S.account&&S.account.username||'jogador',
    className:className||'Guerreiro',level:1,xp:0,xpNext:100,gold:100,diamonds:0,
    floor:1,location:'city',x:20,y:16,hp:100,maxHp:100,mp:50,maxMp:50,
    ascensions:0,wing:null,wingLevels:{},pet:null,runes:{},equipment:{},
    inventory:[],materials:{pena:0,nucleo:0,chaos:0,essencia:0,joia:0,artefato:0},
    tools:{machado:{level:1,xp:0,rarity:1},picareta:{level:1,xp:0,rarity:1}},
    resources:{},vip:null,guild:null,titleChoice:'auto',titles:[],cleared:{},
    zodiac:{},forgeMastery:0,attrs:{Forca:10,Agilidade:10,Defesa:10,Energia:10,Velocidade:10},
    magics:{},passives:{},storage:{central:[],luar:[]},
    heroName:name||'Herói',name:name||'Herói'};
}
function heroName(h){return (h&&(h.heroName||h.name))||'Herói'}
function applyHero(h){
  if(!h)return;
  const keep={x:S.player.x,y:S.player.y};
  const prev=S.hero;
  S.hero=Object.assign(prev||defaultHero(),h);
  // normaliza campos que podem vir ausentes
  S.hero.equipment=S.hero.equipment||{};
  S.hero.inventory=S.hero.inventory||[];
  S.hero.materials=S.hero.materials||{pena:0,nucleo:0,chaos:0,essencia:0,joia:0,artefato:0};
  S.hero.tools=S.hero.tools||{machado:{level:1,xp:0,rarity:1},picareta:{level:1,xp:0,rarity:1}};
  S.hero.resources=S.hero.resources||{};
  S.hero.attrs=S.hero.attrs||{Forca:10,Agilidade:10,Defesa:10,Energia:10,Velocidade:10};
  S.hero.magics=S.hero.magics||{};S.hero.passives=S.hero.passives||{};
  S.hero.cleared=S.hero.cleared||{};S.hero.zodiac=S.hero.zodiac||{};
  S.hero.titles=S.hero.titles||[];S.hero.storage=S.hero.storage||{central:[],luar:[]};
  S.hero.wingLevels=S.hero.wingLevels||{};
  if(typeof S.hero.x==='number'&&typeof S.hero.y==='number'){S.player.x=S.hero.x;S.player.y=S.hero.y}
  else{S.player.x=keep.x;S.player.y=keep.y}
  if(S.hero.location)S.location=S.hero.location;
  if(S.hero.floor)S.floor=S.hero.floor;
  updateHUD();
}
function isAdmin(){return S.account&&(S.account.username==='sacola')||(S.hero&&S.hero.username==='sacola')}
function totalPower(h){
  h=h||S.hero;if(!h)return 0;
  let p=(h.level||1)*10;
  const at=h.attrs||{};p+=((at.Forca||0)+(at.Agilidade||0)+(at.Defesa||0)+(at.Energia||0)+(at.Velocidade||0))*5;
  p+=(h.ascensions||0)*500;
  const eq=h.equipment||{};Object.values(eq).forEach(it=>{if(it)p+=(it.power||0)*(1+((it.plus||0)*0.2))});
  p+=Object.keys(h.zodiac||{}).length*100;
  p+=(h.forgeMastery||0)*20;
  return Math.floor(p);
}
function xpPct(h){h=h||S.hero;if(!h)return 0;if(h.xpNext)return clamp((h.xp||0)/(h.xpNext||1)*100,0,100);return clamp(h.xp||0,0,100)}
function auraRarity(h){
  h=h||S.hero;if(!h)return null;
  const eq=h.equipment||{};const slots=['Elmo','Peitoral','Calca','Bota','Luva','Arma','Escudo','Colar','Anel','Anel2'];
  let r=null;
  for(const s of slots){const it=eq[s];if(!it)return null;if(r===null)r=it.rarity;else if(it.rarity!==r)return null}
  return r===0?null:r;
}
function upgradeCost(kind,name){
  const h=S.hero;const lvl=(kind==='ataques'?(h.attrs&&h.attrs[name])||1:kind==='magias'?(h.magics&&h.magics[name])||0:(h.passives&&h.passives[name])||0);
  const base=kind==='ataques'?80:kind==='magias'?150:200;
  return Math.floor(base*Math.pow(1.35,lvl)*(1+(h.level||1)*0.08));
}

/* ---------------- mundo: mapas ---------------- */
const TILE=48;
const CITY_W=46, CITY_H=34;
// Cidade: 0 grama, 1 rua de pedra, 2 casa, 3 água, 4 árvore, 5 torre, 6 recurso, 7 baú, 8 npc, 9 portal
const CITY_NPCS=[
  {id:'seraphina',name:'Seraphina',role:'Guardiã da Ascensão ✦',x:24,y:10,face:'👸',color:'#e8b4ff'},
  {id:'marta',name:'Marta',role:'Loja de Itens',x:14,y:18,face:'👵',color:'#c9a06a'},
  {id:'elenor',name:'Sábia Elenor',role:'Missões !',x:32,y:18,face:'🧙‍♀️',color:'#9fd4ff'},
  {id:'ferreiro',name:'Ferreiro Bruno',role:'Forja 🔨',x:18,y:24,face:'🧔',color:'#d8a05a'},
  {id:'safira_c',name:'Safira',role:'Joias 💎',x:36,y:12,face:'👩',color:'#7fd4ff'}
];
const LUAR_NPCS=[
  {id:'luna',name:'Luna',role:'Criação de Asas',x:23,y:12,face:'🌙',color:'#b9c8ff'},
  {id:'heitor',name:'Heitor',role:'Forja Mítica',x:15,y:18,face:'🧔',color:'#ffb36a'},
  {id:'safira',name:'Safira',role:'Joias 💎',x:31,y:18,face:'👩',color:'#7fd4ff'},
  {id:'feras',name:'Mestre das Feras',role:'Evolução de Pet',x:19,y:24,face:'🧙',color:'#a8e6a1'},
  {id:'torres',name:'Mestre das Torres',role:'Torre dos Mestres',x:27,y:24,face:'🧙‍♂️',color:'#ffd54a'}
];
function buildCityGrid(){
  const g=[];for(let y=0;y<CITY_H;y++){g.push(new Array(CITY_W).fill(0))}
  // ruas de pedra: praça central + ruas
  for(let x=10;x<=36;x++){g[17][x]=1;g[16][x]=1}
  for(let y=4;y<=30;y++){g[y][22]=1;g[y][23]=1}
  for(let x=4;x<=42;x++){g[8][x]=1}
  for(let x=4;x<=42;x++){g[28][x]=1}
  for(let y=8;y<=28;y++){g[y][5]=1;g[y][40]=1}
  // praça central (ao redor da torre)
  for(let y=14;y<=20;y++)for(let x=19;x<=27;x++)g[y][x]=1;
  // rio: entra pelo norte, desce pelo oeste, lago no sudoeste, laguinho de pedra na cidade
  for(let y=0;y<10;y++){g[y][8]=3;g[y][9]=3}
  for(let x=8;x<=12;x++){g[10][x]=3}
  for(let y=10;y<14;y++){g[y][11]=3;g[y][12]=3}
  // laguinho de pedra dentro da cidade (perto da praça, oeste)
  for(let y=19;y<=22;y++)for(let x=13;x<=16;x++)g[y][x]=3;
  // lago sudoeste
  for(let y=26;y<=31;y++)for(let x=8;x<=14;x++)g[y][x]=3;
  // casas (retângulos 3x2) com telhado
  const houses=[[12,5],[16,5],[29,5],[33,5],[7,12],[37,12],[7,21],[37,21],[12,25],[29,25],[16,12],[30,12]];
  houses.forEach(([hx,hy])=>{for(let y=hy;y<hy+2;y++)for(let x=hx;x<hx+3;x++)g[y][x]=2});
  // torre no centro da cidade
  for(let y=14;y<=16;y++)for(let x=21;x<=25;x++)g[y][x]=5;
  // torre dos recursos na ponta oeste da rua da praça
  g[16][10]=6;g[17][10]=6;
  // baú da cidade na praça
  g[18][26]=7;
  // árvores na floresta ao redor (determinístico)
  const r=rng(1234);
  for(let y=0;y<CITY_H;y++)for(let x=0;x<CITY_W;x++){
    if(g[y][x]===0&&r()<0.16)g[y][x]=4;
  }
  // limpa árvores das ruas e da frente das casas
  for(let y=0;y<CITY_H;y++)for(let x=0;x<CITY_W;x++)if(g[y][x]===4&&(x<6||x>39||y<3||y>31))g[y][x]=4;
  return g;
}
const CITY_GRID=buildCityGrid();
function cityWalkable(tx,ty){
  if(tx<0||ty<0||tx>=CITY_W||ty>=CITY_H)return false;
  const v=CITY_GRID[ty][tx];
  return v!==2&&v!==3&&v!==4&&v!==5&&v!==6;
}
function cityTileAt(tx,ty){if(tx<0||ty<0||tx>=CITY_W||ty>=CITY_H)return 0;return CITY_GRID[ty][tx]}

/* ---------------- labirinto da torre ---------------- */
function genMaze(floor){
  const W=34,H=26;const r=rng(hashStr('andar'+floor));
  const g=[];for(let y=0;y<H;y++)g.push(new Array(W).fill(1)); // 1 parede
  // escavação por corredores (recursive backtracker) em células 2x2
  const cw=Math.floor((W-1)/2),ch=Math.floor((H-1)/2);
  const vis=[];for(let y=0;y<ch;y++)vis.push(new Array(cw).fill(false));
  const stack=[[0,0]];vis[0][0]=true;g[1][1]=0;
  while(stack.length){
    const [cx,cy]=stack[stack.length-1];
    const dirs=[[1,0],[-1,0],[0,1],[0,-1]].filter(([dx,dy])=>cx+dx>=0&&cx+dx<cw&&cy+dy>=0&&cy+dy<ch&&!vis[cy+dy][cx+dx]);
    if(!dirs.length){stack.pop();continue}
    const [dx,dy]=dirs[Math.floor(r()*dirs.length)];
    g[cy*2+1+dy][cx*2+1+dx]=0;g[(cy+dy)*2+1][(cx+dx)*2+1]=0;
    vis[cy+dy][cx+dx]=true;stack.push([cx+dx,cy+dy]);
  }
  // alarga corredores: abre vizinhos aleatórios
  for(let i=0;i<26;i++){const x=randi(1,W-2),y=randi(1,H-2);if(g[y][x]===1&&((g[y-1][x]===0&&g[y+1][x]===0)||(g[y][x-1]===0&&g[y][x+1]===0)))g[y][x]=0}
  // entrada (baixo) e portal (topo)
  g[H-2][1]=0;g[1][W-2]=0;
  // baú raro: ~2 em cada 3 andares
  const hasChest=(floor%3!==0);
  let chest=null;
  if(hasChest){for(let tries=0;tries<40;tries++){const x=randi(2,W-3),y=randi(2,H-3);if(g[y][x]===0&&!(x<3&&y>H-4)){chest={x:x+0.5,y:y+0.5,id:'chest'+floor};break}}}
  return {w:W,h:H,grid:g,portal:{x:W-2.5,y:1.5},spawn:{x:1.5,y:H-2.5},chest};
}
function mazeWalkable(m,tx,ty){
  if(!m)return false;
  if(tx<0||ty<0||tx>=m.w||ty>=m.h)return false;
  return m.grid[ty][tx]===0;
}
function floorName(f){return 'Andar '+f+' — '+FLOOR_NAMES[(f-1)%FLOOR_NAMES.length]}
function floorClearedKey(){return S.towerKind+':'+S.floor}
function getClearedSet(){
  const k=floorClearedKey();
  if(!S.clearedLocal[k])S.clearedLocal[k]={};
  return S.clearedLocal[k];
}
function markCleared(tx,ty){
  const set=getClearedSet();const key=tx+','+ty;
  if(!set[key]){set[key]=1;saveClearedLocal();
    if(S.hero){S.hero.cleared=S.hero.cleared||{};S.hero.cleared[floorClearedKey()]=set}}
}

/* ---------------- monstros / sala ---------------- */
function genMonsters(floor,kind){
  const r=rng(hashStr('mob'+kind+floor));
  const n=floor%5===0?6:randi(5,8);
  const list=[];
  const boss=floor%5===0;
  for(let i=0;i<n;i++){
    const lvl=floor+randi(2,5);
    const typeIdx=(Math.floor((floor-1)/2)*3+i)%MONSTER_TYPES.length;
    const tp=MONSTER_TYPES[typeIdx];
    const isBoss=boss&&i===0;
    const mult=isBoss?4.2:1;
    const hp=Math.round((120+lvl*38)*mult);
    list.push({id:'m'+floor+'_'+i,name:isBoss?'👹 Boss do Andar '+floor:tp.name,level:lvl,type:tp,
      x:0,y:0,hp,maxHp:hp,dmg:Math.round((8+lvl*3)*mult),boss:isBoss,alive:true,hitFlash:0,lunge:0});
  }
  return list;
}
function placeMonsters(maze,monsters){
  const r=rng(hashStr('pos'+S.floor));
  monsters.forEach(m=>{
    for(let t=0;t<60;t++){const x=randi(1,maze.w-2),y=randi(1,maze.h-2);
      if(maze.grid[y][x]===0&&Math.hypot(x-maze.spawn.x,y-maze.spawn.y)>5){m.x=x+0.5;m.y=y+0.5;return}}
    m.x=maze.spawn.x+2;m.y=maze.spawn.y-2;
  });
}
function applyRoom(room){
  if(!room)return;
  if(Array.isArray(room.monsters)&&room.monsters.length){
    S.monsters=room.monsters.map((m,i)=>({id:m.id||('m'+i),name:m.name||'Monstro',level:m.level||S.floor+2,
      type:MONSTER_TYPES[i%MONSTER_TYPES.length],x:m.x!=null?m.x:5,y:m.y!=null?m.y:5,
      hp:m.hp!=null?m.hp:100,maxHp:m.maxHp||m.hp||100,dmg:m.dmg||10,boss:!!m.boss,alive:m.hp!==0,hitFlash:0,lunge:0}));
  }
  if(Array.isArray(room.players))S.others=room.players.filter(p=>p&&heroName(p)!==heroName(S.hero)).map(p=>({name:heroName(p),className:p.className||'Guerreiro',x:p.x||10,y:p.y||10,dir:'down',vip:p.vip||null,guild:p.guild||null,wing:p.wing||null}));
  if(Array.isArray(room.chests))S.chests=room.chests.map(c=>({x:c.x||5,y:c.y||5,id:c.id||'chest',opened:!!c.opened}));
}

/* ---------------- entrar em lugares ---------------- */
function enterCity(luar){
  S.location=luar?'luar':'city';
  emit('goCity',{});
  S.maze=null;S.monsters=[];S.chests=[];S.nodes=[];
  if(luar){S.player.x=23;S.player.y=15}else{S.player.x=23;S.player.y=19}
  S.player.dir='down';S.cam.zoom=0.7;
  if(S.hero){S.hero.location=S.location}
  toast(luar?'🌙 Bem-vindo à Cidade Luar':'🏰 Bem-vindo à Cidade Central');
  updateFloorLabel();
}
function enterTower(floor,kind){
  kind=kind||'normal';
  S.towerKind=kind;S.floor=floor||1;S.location=kind==='mestres'?'mestres':'tower';
  S.maze=genMaze(S.floor);S.mazeSeed=hashStr('andar'+S.floor);
  S.monsters=genMonsters(S.floor,kind);placeMonsters(S.maze,S.monsters);
  S.chests=S.maze.chest?[{x:S.maze.chest.x,y:S.maze.chest.y,id:S.maze.chest.id,opened:false}]:[];
  S.player.x=S.maze.spawn.x;S.player.y=S.maze.spawn.y;S.player.dir='up';S.cam.zoom=0.56;
  if(S.hero){S.hero.floor=S.floor;S.hero.location=S.location}
  updateFloorLabel();
  emit('changeFloor',{floor:S.floor});
  emit('enterTower',{floor:S.floor});
  apiSafe('/api/tower/enter',{method:'POST',body:{floor:S.floor,tower:kind}});
}
function enterRecurso(path,floor){
  S.location='recurso';S.resPath=path;S.resFloor=floor||1;
  S.maze=null;S.monsters=[];S.chests=[];
  S.nodes=[];
  const r=rng(hashStr('rec'+path+floor));
  for(let i=0;i<8;i++)S.nodes.push({x:6+r()*30,y:6+r()*18,respawn:0,kind:path});
  S.player.x=20;S.player.y=16;S.cam.zoom=0.7;
  updateFloorLabel();
}
function updateFloorLabel(){
  const el=$('#floor-label');if(!el)return;
  if(S.location==='city')el.textContent='🏰 Cidade Central';
  else if(S.location==='luar')el.textContent='🌙 Cidade Luar';
  else if(S.location==='recurso')el.textContent=(S.resPath==='corte'?'🪓 Corte':'⛏️ Mineração')+' — Andar '+(S.resFloor||1)+' ('+RARITY[S.resFloor-1||0]+')';
  else if(S.location==='mestres')el.textContent='🏯 Torre dos Mestres — Andar '+S.floor;
  else el.textContent='🏯 '+floorName(S.floor);
}

/* ---------------- canvas / câmera ---------------- */
const cv=$('#game'),ctx=cv.getContext('2d');
let CW=0,CH=0,DPR=1;
function resizeCanvas(){
  DPR=Math.min(2,window.devicePixelRatio||1);
  CW=cv.clientWidth||window.innerWidth;CH=cv.clientHeight||window.innerHeight;
  cv.width=Math.floor(CW*DPR);cv.height=Math.floor(CH*DPR);
  ctx.setTransform(DPR,0,0,DPR,0,0);
}
window.addEventListener('resize',resizeCanvas);
function w2s(x,y){return{x:(x-S.cam.x)*TILE*S.cam.zoom+CW/2,y:(y-S.cam.y)*TILE*S.cam.zoom+CH/2}}
function s2w(px,py){return{x:(px-CW/2)/(TILE*S.cam.zoom)+S.cam.x,y:(py-CH/2)/(TILE*S.cam.zoom)+S.cam.y}}

/* ---------------- desenho: herói / NPC / monstro ---------------- */
function drawWing(c,x,y,s,dir,wingKey,phase,attacking){
  if(!wingKey)return;
  const w=WINGS.find(w=>w.key===wingKey)||WINGS[0];
  const flap=attacking?1:phase;
  const spread=0.9+flap*0.25;
  const cols={ceu:['#ffd700','#ffef9e','#e8a800'],alma:['#5aa2ff','#9fd4ff','#2f6fd8'],chaos:['#ff3b3b','#ff8a8a','#a80000'],fenix:['#ff7a1a','#ffc46b','#d83a00'],dragao:['#8a2be2','#c58cff','#4a148c'],celestial:['#fff8d6','#ffe98a','#c9a227'],abismo:['#3a2a5a','#6a4a9a','#160a2a'],firmamento:['#2a4a8a','#7fb2ff','#0a1a3a'],eterna:['#ffd700','#fff','#b8860b'],divina:['#ffffff','#ffd700','#ff8c1a']};
  const col=cols[wingKey]||cols.ceu;
  c.save();c.translate(x,y);
  if(dir==='up')c.scale(1,0.92);
  // penas em 3 camadas descendo pelas laterais até a cintura, centro livre
  for(let side=-1;side<=1;side+=2){
    for(let layer=0;layer<3;layer++){
      const L=layer;
      const len=(34-L*7)*s*spread;
      const baseAng=side*(0.55+L*0.28);
      const bx=side*7*s,by=-8*s+L*4*s;
      c.save();c.translate(bx,by);c.rotate(baseAng*(dir==='up'?1:1));
      c.fillStyle=col[L];
      c.beginPath();
      c.moveTo(0,0);
      c.quadraticCurveTo(side*len*0.9,-len*0.55,side*len*0.55,-len);
      c.quadraticCurveTo(side*len*0.12,-len*0.45,0,0);
      c.fill();
      // nervura
      c.strokeStyle='rgba(255,255,255,.45)';c.lineWidth=1;
      c.beginPath();c.moveTo(side*4*s,-4*s);c.lineTo(side*len*0.6,-len*0.8);c.stroke();
      c.restore();
    }
  }
  // placa/gema de montagem nas omoplatas
  c.fillStyle=col[2];c.beginPath();c.ellipse(0,-9*s,9*s,5.5*s,0,0,Math.PI*2);c.fill();
  c.fillStyle=col[0];c.beginPath();c.arc(0,-9*s,3.2*s,0,Math.PI*2);c.fill();
  c.restore();
}
function drawWeapon(c,x,y,s,dir,className,attacking,walkPhase){
  const swing=attacking?Math.sin(attacking*Math.PI)*0.9:Math.sin(walkPhase)*0.08;
  c.save();c.translate(x,y);
  const front=dir==='down'||dir==='right';
  const wx=front?14*s:-14*s, wy=-2*s;
  c.translate(wx,wy);
  c.rotate((dir==='up'?Math.PI:0)+swing*(dir==='left'?-1:1));
  c.lineWidth=Math.max(2,3*s);
  if(className==='Guerreiro'){
    c.strokeStyle='#c8ccd4';c.beginPath();c.moveTo(0,10*s);c.lineTo(0,-22*s);c.stroke();
    c.strokeStyle='#8a6d1f';c.lineWidth=4*s;c.beginPath();c.moveTo(-6*s,2*s);c.lineTo(6*s,2*s);c.stroke();
    c.fillStyle='#ffd700';c.beginPath();c.arc(0,12*s,3*s,0,Math.PI*2);c.fill();
  }else if(className==='Arqueiro'){
    c.strokeStyle='#7a4a1f';c.lineWidth=2.6*s;
    c.beginPath();c.arc(0,-6*s,15*s,-1.1,1.1);c.stroke();
    c.strokeStyle='rgba(255,255,255,.85)';c.lineWidth=1;
    c.beginPath();c.moveTo(0,-21*s);c.lineTo(0,9*s);c.stroke();
  }else if(className==='Mago'){
    c.strokeStyle='#6a3a1f';c.lineWidth=3*s;c.beginPath();c.moveTo(0,12*s);c.lineTo(0,-16*s);c.stroke();
    c.fillStyle='#b45eff';c.beginPath();c.arc(0,-20*s,5.5*s,0,Math.PI*2);c.fill();
    c.fillStyle='#e8d0ff';c.beginPath();c.arc(0,-20*s,2.4*s,0,Math.PI*2);c.fill();
  }else if(className==='Assassino'){
    c.strokeStyle='#c8ccd4';c.lineWidth=2.4*s;
    c.beginPath();c.moveTo(-4*s,8*s);c.lineTo(-10*s,-14*s);c.stroke();
    c.beginPath();c.moveTo(4*s,8*s);c.lineTo(10*s,-14*s);c.stroke();
  }else{ // Guardião — maça sagrada
    c.strokeStyle='#8a6d1f';c.lineWidth=3*s;c.beginPath();c.moveTo(0,12*s);c.lineTo(0,-8*s);c.stroke();
    c.fillStyle='#ffd700';c.beginPath();c.arc(0,-14*s,7*s,0,Math.PI*2);c.fill();
    c.fillStyle='#fff3b0';for(let i=0;i<6;i++){const a=i*Math.PI/3;c.beginPath();c.arc(Math.cos(a)*8*s,-14*s+Math.sin(a)*8*s,2*s,0,Math.PI*2);c.fill()}
  }
  c.restore();
}
function drawHeroFigure(c,px,py,opts){
  // opts: {className,dir,scale,walkPhase,breath,wing,wingPhase,attacking,equip,pet,aura,hideName}
  const o=opts||{};
  const s=(o.scale||1.1);
  const cls=CLASSES[o.className]||CLASSES.Guerreiro;
  const dir=o.dir||'down';
  const back=dir==='up';
  const side=dir==='left'||dir==='right';
  const flip=dir==='left'?-1:1;
  const bob=o.moving?Math.sin(o.walkPhase||0)*1.6:0;
  const breathe=Math.sin((o.breath||0))*1;
  c.save();c.translate(px,py+bob*0.4);
  // aura no chão (só quando todo o equipamento é da mesma raridade)
  if(o.aura!=null&&o.aura>0){
    c.save();c.globalAlpha=0.5+Math.sin(Date.now()/300)*0.15;
    c.fillStyle=RARITY_COLOR[o.aura];
    c.beginPath();c.ellipse(0,10*s,26*s,8*s,0,0,Math.PI*2);c.fill();c.restore();
  }
  // sombra
  c.fillStyle='rgba(0,0,0,.3)';c.beginPath();c.ellipse(0,11*s,16*s,5*s,0,0,Math.PI*2);c.fill();
  const bodyY=-breathe*0.4;
  // capa (atrás do corpo, na frente da asa? não: asa atrás da capa)
  // ORDEM: asa -> capa -> corpo -> braço da frente -> arma
  drawWing(c,0,bodyY,s,dir,o.wing,o.wingPhase||0,o.attacking);
  // capa
  if(!back){
    c.fillStyle=shade(cls.color,-30);
    c.beginPath();c.moveTo(-9*s,bodyY-26*s);c.quadraticCurveTo(-16*s,bodyY+8*s,-12*s,bodyY+10*s);c.lineTo(12*s,bodyY+10*s);c.quadraticCurveTo(16*s,bodyY+8*s,9*s,bodyY-26*s);c.closePath();c.fill();
  }
  // pernas articuladas
  const legSwing=o.moving?Math.sin(o.walkPhase||0)*5*s:0;
  c.strokeStyle='#3a2a1a';c.lineWidth=5*s;c.lineCap='round';
  c.beginPath();c.moveTo(-4*s,bodyY-8*s);c.lineTo(-4*s+legSwing*0.4,bodyY+10*s);c.stroke();
  c.beginPath();c.moveTo(4*s,bodyY-8*s);c.lineTo(4*s-legSwing*0.4,bodyY+10*s);c.stroke();
  // botas
  c.fillStyle='#5a3a1a';
  c.fillRect(-7*s,bodyY+8*s,7*s,3.5*s);c.fillRect(1*s,bodyY+8*s,7*s,3.5*s);
  // corpo / armadura
  c.fillStyle=cls.color;
  roundRect(c,-10*s,bodyY-28*s,20*s,22*s,6*s);c.fill();
  c.fillStyle='rgba(255,255,255,.18)';roundRect(c,-10*s,bodyY-28*s,20*s,7*s,6*s);c.fill();
  // cinto
  c.fillStyle='#ffd700';c.fillRect(-10*s,bodyY-12*s,20*s,3*s);
  // braço de trás
  c.strokeStyle=cls.skin;c.lineWidth=4.5*s;c.lineCap='round';
  c.beginPath();c.moveTo(-9*s*flip,bodyY-24*s);c.lineTo(-13*s*flip,bodyY-12*s);c.stroke();
  // cabeça
  const hy=bodyY-40*s;
  c.fillStyle=cls.skin;c.beginPath();c.arc(0,hy,10*s,0,Math.PI*2);c.fill();
  // cabelo
  c.fillStyle=cls.hair;
  if(back){c.beginPath();c.arc(0,hy-1*s,10.2*s,Math.PI,0);c.fill();c.fillRect(-10*s,hy-2*s,20*s,6*s)}
  else if(side){c.beginPath();c.arc(flip*1*s,hy-2*s,10*s,Math.PI*0.9,Math.PI*2.05);c.fill();c.fillRect(-10*s,hy-10*s,10*s,8*s)}
  else{c.beginPath();c.arc(0,hy-2*s,10*s,Math.PI,Math.PI*2);c.fill();c.fillRect(-10*s,hy-3*s,4*s,7*s);c.fillRect(6*s,hy-3*s,4*s,7*s)}
  if(!back){
    // rosto modelado: olhos com brilho, sobrancelha, boca, bochecha
    const ex=side?flip*3.5*s:0;
    c.fillStyle='#fff';
    c.beginPath();c.ellipse(ex-3.6*s,hy-1*s,2.1*s,2.6*s,0,0,Math.PI*2);c.fill();
    c.beginPath();c.ellipse(ex+3.6*s,hy-1*s,2.1*s,2.6*s,0,0,Math.PI*2);c.fill();
    c.fillStyle='#222';
    c.beginPath();c.arc(ex-3.6*s,hy-0.6*s,1.2*s,0,Math.PI*2);c.fill();
    c.beginPath();c.arc(ex+3.6*s,hy-0.6*s,1.2*s,0,Math.PI*2);c.fill();
    c.fillStyle='#fff';c.beginPath();c.arc(ex-3.1*s,hy-1.4*s,0.5*s,0,Math.PI*2);c.fill();c.beginPath();c.arc(ex+4.1*s,hy-1.4*s,0.5*s,0,Math.PI*2);c.fill();
    c.strokeStyle=cls.hair;c.lineWidth=1.2*s;
    c.beginPath();c.moveTo(ex-5.5*s,hy-5*s);c.lineTo(ex-1.8*s,hy-5.8*s);c.stroke();
    c.beginPath();c.moveTo(ex+1.8*s,hy-5.8*s);c.lineTo(ex+5.5*s,hy-5*s);c.stroke();
    c.fillStyle='rgba(255,120,120,.35)';
    c.beginPath();c.ellipse(ex-6.5*s,hy+3*s,2*s,1.4*s,0,0,Math.PI*2);c.fill();
    c.beginPath();c.ellipse(ex+6.5*s,hy+3*s,2*s,1.4*s,0,0,Math.PI*2);c.fill();
    c.strokeStyle='#8a4a2a';c.lineWidth=1.3*s;
    c.beginPath();c.arc(ex,hy+4.5*s,2.4*s,0.15*Math.PI,0.85*Math.PI);c.stroke();
  }
  // elmo equipado (desenho por cima do cabelo)
  const eq=o.equip||{};
  if(eq.Elmo){c.fillStyle=RARITY_COLOR[eq.Elmo.rarity||0]||'#888';c.beginPath();c.arc(0,hy-4*s,10.5*s,Math.PI,Math.PI*2);c.fill();c.fillStyle='#ffd700';c.fillRect(-1.5*s,hy-15*s,3*s,6*s)}
  // braço da frente (desenhado ANTES da asa? não — a asa já foi desenhada atrás; o braço da frente fica por cima do corpo, mas nunca por cima da asa porque a asa está atrás do corpo)
  c.strokeStyle=cls.skin;c.lineWidth=4.5*s;
  const armSwing=o.moving?Math.sin(o.walkPhase||0)*3*s:0;
  c.beginPath();c.moveTo(9*s*flip,bodyY-24*s);c.lineTo(13*s*flip,bodyY-12*s+armSwing*0.3);c.stroke();
  // arma (na mão da frente)
  drawWeapon(c,0,bodyY,s,dir,o.className,o.attacking,o.walkPhase||0);
  // escudo da classe (se equipado) no braço de trás
  if(eq.Escudo){
    c.fillStyle=RARITY_COLOR[eq.Escudo.rarity||0]||'#888';
    c.beginPath();c.moveTo(-15*s*flip,bodyY-22*s);c.lineTo(-9*s*flip,bodyY-22*s);c.lineTo(-12*s*flip,bodyY-8*s);c.closePath();c.fill();
  }
  // pet ao lado
  if(o.pet){drawPet(c,20*s,8*s,0.7,o.pet)}
  c.restore();
}
function shade(hex,amt){
  const n=parseInt(hex.slice(1),16);let r=(n>>16)+amt,g=((n>>8)&255)+amt,b=(n&255)+amt;
  r=clamp(r,0,255);g=clamp(g,0,255);b=clamp(b,0,255);
  return '#'+((r<<16)|(g<<8)|b).toString(16).padStart(6,'0');
}
function roundRect(c,x,y,w,h,r){c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath()}
function drawPet(c,x,y,s,petName){
  const adult=!petName||!petName.includes('Bebê');
  const col=petName&&petName.includes('Dragão')?'#c0392b':petName&&petName.includes('Fada')?'#e8b4ff':petName&&petName.includes('Lobo')?'#8a8a8a':'#7fae4a';
  c.save();c.translate(x,y);c.scale(s,s);
  c.fillStyle=col;c.beginPath();c.ellipse(0,0,10,7,0,0,Math.PI*2);c.fill();
  c.beginPath();c.arc(8,-6,6,0,Math.PI*2);c.fill();
  c.fillStyle='#fff';c.beginPath();c.arc(10,-7,1.6,0,Math.PI*2);c.fill();
  if(adult){c.fillStyle=col;c.beginPath();c.moveTo(-8,-4);c.lineTo(-16,-12);c.lineTo(-6,-8);c.closePath();c.fill()}
  c.restore();
}
function drawNPCFigure(c,px,py,npc,now){
  const s=1.1;
  c.save();c.translate(px,py);
  c.fillStyle='rgba(0,0,0,.3)';c.beginPath();c.ellipse(0,11*s,15*s,4.5*s,0,0,Math.PI*2);c.fill();
  // corpo (túnica)
  c.fillStyle=npc.color||'#9fd4ff';
  c.beginPath();c.moveTo(-9*s,-26*s);c.lineTo(9*s,-26*s);c.lineTo(13*s,10*s);c.lineTo(-13*s,10*s);c.closePath();c.fill();
  c.fillStyle='rgba(255,255,255,.25)';c.fillRect(-9*s,-26*s,18*s,4*s);
  // cabeça + cabelo
  c.fillStyle='#eec39a';c.beginPath();c.arc(0,-38*s,9.5*s,0,Math.PI*2);c.fill();
  c.fillStyle=npc.id==='seraphina'?'#ffd700':npc.id==='luna'?'#b9c8ff':'#5a3a1a';
  c.beginPath();c.arc(0,-40*s,9.5*s,Math.PI,Math.PI*2);c.fill();
  c.fillRect(-9.5*s,-40*s,3.5*s,10*s);c.fillRect(6*s,-40*s,3.5*s,10*s);
  c.fillStyle='#fff';c.beginPath();c.ellipse(-3.4*s,-38*s,1.9*s,2.3*s,0,0,Math.PI*2);c.fill();c.beginPath();c.ellipse(3.4*s,-38*s,1.9*s,2.3*s,0,0,Math.PI*2);c.fill();
  c.fillStyle='#222';c.beginPath();c.arc(-3.4*s,-37.6*s,1.1*s,0,Math.PI*2);c.fill();c.beginPath();c.arc(3.4*s,-37.6*s,1.1*s,0,Math.PI*2);c.fill();
  c.strokeStyle='#8a4a2a';c.lineWidth=1.2*s;c.beginPath();c.arc(0,-34*s,2.2*s,0.15*Math.PI,0.85*Math.PI);c.stroke();
  // "!" só na Sábia Elenor
  if(npc.id==='elenor'){
    const pulse=1+Math.sin(now/300)*0.12;
    c.save();c.translate(14*s,-56*s);c.scale(pulse,pulse);
    c.fillStyle='#ffd700';c.font='bold 20px sans-serif';c.textAlign='center';c.fillText('!',0,0);c.restore();
  }
  c.restore();
}
function drawMonster(c,px,py,m,now){
  const s=m.boss?1.85:1.15;
  const flash=m.hitFlash>0;
  c.save();c.translate(px,py);
  if(m.lunge>0)c.translate(0,-Math.sin(m.lunge*Math.PI)*4);
  c.fillStyle='rgba(0,0,0,.3)';c.beginPath();c.ellipse(0,10*s,14*s,4.5*s,0,0,Math.PI*2);c.fill();
  const tp=m.type||MONSTER_TYPES[0];
  const bob=Math.sin(now/300+m.id.length)*1.2;
  c.translate(0,bob*0.5);
  if(flash)c.globalAlpha=0.7;
  c.fillStyle=tp.color;
  if(tp.shape==='slime'){
    c.beginPath();c.ellipse(0,-4*s,14*s,10*s,0,0,Math.PI*2);c.fill();
    c.beginPath();c.arc(-5*s,-12*s,4*s,0,Math.PI*2);c.fill();c.beginPath();c.arc(4*s,-10*s,3*s,0,Math.PI*2);c.fill();
  }else if(tp.shape==='spider'){
    c.strokeStyle='#2a1a3a';c.lineWidth=2.5*s;
    for(let i=0;i<4;i++){const a=-0.5+i*0.35;c.beginPath();c.moveTo(0,-4*s);c.lineTo(Math.cos(a)*18*s,-8*s+Math.sin(a)*8*s);c.stroke();c.beginPath();c.moveTo(0,-4*s);c.lineTo(-Math.cos(a)*18*s,-8*s+Math.sin(a)*8*s);c.stroke()}
    c.beginPath();c.ellipse(0,-4*s,11*s,8*s,0,0,Math.PI*2);c.fill();
  }else{
    // corpo humanoide
    c.fillRect(-8*s,-22*s,16*s,20*s);
    c.beginPath();c.arc(0,-28*s,8.5*s,0,Math.PI*2);c.fill();
    if(tp.shape==='skeleton'){c.fillStyle='#fff';c.beginPath();c.arc(0,-28*s,8.5*s,0,Math.PI*2);c.fill()}
    if(tp.shape==='mage'){c.fillStyle='#2a1a4a';c.beginPath();c.moveTo(-9*s,-30*s);c.lineTo(0,-44*s);c.lineTo(9*s,-30*s);c.closePath();c.fill()}
    if(tp.shape==='demon'){c.fillStyle='#ff6b5e';c.beginPath();c.moveTo(-8*s,-32*s);c.lineTo(-12*s,-42*s);c.lineTo(-3*s,-34*s);c.closePath();c.fill();c.beginPath();c.moveTo(8*s,-32*s);c.lineTo(12*s,-42*s);c.lineTo(3*s,-34*s);c.closePath();c.fill()}
    if(tp.shape==='orc'){c.fillStyle='#e8e8e8';c.beginPath();c.moveTo(-7*s,-30*s);c.lineTo(-9*s,-38*s);c.lineTo(-3*s,-32*s);c.closePath();c.fill();c.beginPath();c.moveTo(7*s,-30*s);c.lineTo(9*s,-38*s);c.lineTo(3*s,-32*s);c.closePath();c.fill()}
  }
  // olhos
  c.fillStyle=tp.shape==='skeleton'?'#222':'#ff3b3b';
  c.beginPath();c.arc(-3*s,-29*s,1.6*s,0,Math.PI*2);c.fill();c.beginPath();c.arc(3*s,-29*s,1.6*s,0,Math.PI*2);c.fill();
  if(tp.shape==='wolf'||tp.shape==='demon'){c.fillStyle='#fff';c.beginPath();c.moveTo(-8*s,-24*s);c.lineTo(-2*s,-26*s);c.lineTo(-2*s,-20*s);c.closePath();c.fill();c.beginPath();c.moveTo(8*s,-24*s);c.lineTo(2*s,-26*s);c.lineTo(2*s,-20*s);c.closePath();c.fill()}
  c.restore();
  // nível acima da cabeça, colorido por perigo
  const lvl=m.level||1;const hl=(S.hero&&S.hero.level)||1;
  const danger=lvl>hl+5?'#ff5252':lvl>hl?'#ffb300':'#7dff8a';
  c.save();c.font='bold 12px sans-serif';c.textAlign='center';
  c.fillStyle='rgba(0,0,0,.55)';const tw=c.measureText('Nv '+lvl).width+8;
  c.fillRect(px-tw/2,py-(m.boss?62:52),tw,15);
  c.fillStyle=danger;c.fillText('Nv '+lvl,px,py-(m.boss?62:52)+11.5);c.restore();
  // barrinha de HP
  const w=34*(m.boss?1.6:1);
  c.fillStyle='rgba(0,0,0,.6)';c.fillRect(px-w/2,py-(m.boss?48:40),w,5);
  c.fillStyle='#ff3b3b';c.fillRect(px-w/2,py-(m.boss?48:40),w*clamp(m.hp/m.maxHp,0,1),5);
}
function drawNameTag(c,px,py,name,opts){
  const o=opts||{};
  c.save();c.font='bold 12px sans-serif';c.textAlign='center';
  const pulse=o.pulse?1+Math.sin(Date.now()/350)*0.06:1;
  if(o.title){
    c.save();c.scale(pulse,pulse);
    c.fillStyle=o.titleColor||'#ffd700';
    c.shadowColor=o.titleColor||'#ffd700';c.shadowBlur=8;
    c.fillText(o.title,px,py-30);c.restore();
  }
  c.fillStyle=o.vipColor||'#000';
  if(o.vipColor){c.shadowColor=o.vipColor;c.shadowBlur=6}
  c.strokeStyle='rgba(255,255,255,.75)';c.lineWidth=3;
  c.strokeText(name,px,py-16);c.fillText(name,px,py-16);
  if(o.guild){c.fillStyle='#fff';c.font='11px sans-serif';c.strokeStyle='rgba(0,0,0,.6)';c.lineWidth=3;c.strokeText(o.guild,px,py-4);c.fillText(o.guild,px,py-4)}
  c.restore();
}

/* ---------------- desenho do mundo ---------------- */
function drawGrass(c,x,y,t,now){
  c.fillStyle=((x+y)%2===0)?'#4caf50':'#57b25a';
  c.fillRect(x*TILE,y*TILE,TILE,TILE);
  const r=rng(hashStr('g'+x+','+y));
  c.fillStyle='rgba(0,0,0,.08)';
  for(let i=0;i<3;i++){const gx=x*TILE+r()*TILE,gy=y*TILE+r()*TILE;c.fillRect(gx,gy,2,4)}
  if(r()<0.05){c.fillStyle='#ffeb3b';c.beginPath();c.arc(x*TILE+10+r()*28,y*TILE+10+r()*28,2.5,0,Math.PI*2);c.fill()}
}
function drawStone(c,x,y){
  c.fillStyle='#9a9a92';c.fillRect(x*TILE,y*TILE,TILE,TILE);
  c.strokeStyle='#7a7a72';c.lineWidth=1.5;
  c.strokeRect(x*TILE+3,y*TILE+3,TILE-6,TILE-6);
  c.beginPath();c.moveTo(x*TILE,y*TILE+24);c.lineTo(x*TILE+TILE,y*TILE+24);c.stroke();
  c.beginPath();c.moveTo(x*TILE+24,y*TILE);c.lineTo(x*TILE+24,y*TILE+24);c.stroke();
  c.beginPath();c.moveTo(x*TILE+12,y*TILE+24);c.lineTo(x*TILE+12,y*TILE+TILE);c.stroke();
  c.beginPath();c.moveTo(x*TILE+36,y*TILE+24);c.lineTo(x*TILE+36,y*TILE+TILE);c.stroke();
}
function drawWater(c,x,y,t,now){
  // água funda com reflexo animado e correnteza
  const g=c.createLinearGradient(x*TILE,y*TILE,x*TILE,y*TILE+TILE);
  g.addColorStop(0,'#2f7fd8');g.addColorStop(0.5,'#1f5fae');g.addColorStop(1,'#2f7fd8');
  c.fillStyle=g;c.fillRect(x*TILE,y*TILE,TILE,TILE);
  c.strokeStyle='rgba(255,255,255,.35)';c.lineWidth=1.5;
  const off=(now/900+x*0.7)%1;
  c.beginPath();c.moveTo(x*TILE+6,y*TILE+14+off*8);c.quadraticCurveTo(x*TILE+24,y*TILE+10+off*8,x*TILE+42,y*TILE+14+off*8);c.stroke();
  c.beginPath();c.moveTo(x*TILE+4,y*TILE+34-off*6);c.quadraticCurveTo(x*TILE+24,y*TILE+30-off*6,x*TILE+44,y*TILE+34-off*6);c.stroke();
  // reflexo
  c.fillStyle='rgba(255,255,255,.12)';c.fillRect(x*TILE+8,y*TILE+6,10,3);c.fillRect(x*TILE+26,y*TILE+30,14,3);
}
function drawRiverBank(c,x,y,now){
  // margens em camadas: areia seca, areia molhada, barro + espuma + pedras + junco
  const r=rng(hashStr('b'+x+','+y));
  c.fillStyle='#e8d9a0';c.fillRect(x*TILE,y*TILE,TILE,TILE); // areia seca
  c.fillStyle='#d9c27a';c.fillRect(x*TILE,y*TILE+TILE-14,TILE,14); // areia molhada
  c.fillStyle='#8a6a45';c.fillRect(x*TILE,y*TILE+TILE-5,TILE,5); // barro
  c.fillStyle='rgba(255,255,255,.85)';
  for(let i=0;i<3;i++){const fx=x*TILE+4+r()*40;c.beginPath();c.arc(fx,y*TILE+TILE-7+Math.sin(now/500+i)*1.5,2.5,0,Math.PI*2);c.fill()}
  if(r()<0.5){c.fillStyle='#8a8a8a';c.beginPath();c.arc(x*TILE+10+r()*28,y*TILE+10+r()*20,4,0,Math.PI*2);c.fill();c.fillStyle='#6a6a6a';c.beginPath();c.arc(x*TILE+14+r()*24,y*TILE+14+r()*16,2.5,0,Math.PI*2);c.fill()}
  if(r()<0.6){c.strokeStyle='#3a7a3a';c.lineWidth=2;for(let i=0;i<3;i++){const jx=x*TILE+8+r()*32;c.beginPath();c.moveTo(jx,y*TILE+TILE-4);c.quadraticCurveTo(jx+3,y*TILE+TILE-16,jx+1,y*TILE+TILE-22);c.stroke()}}
}
function drawTree(c,x,y,t){
  const px=x*TILE+TILE/2,py=y*TILE+TILE/2;
  c.fillStyle='#6a4a2a';c.fillRect(px-4,py+2,8,16);
  c.fillStyle='#2e7d32';c.beginPath();c.arc(px,py-6,20,0,Math.PI*2);c.fill();
  c.fillStyle='#43a047';c.beginPath();c.arc(px-8,py-12,12,0,Math.PI*2);c.fill();
  c.beginPath();c.arc(px+9,py-13,11,0,Math.PI*2);c.fill();
  c.fillStyle='#66bb6a';c.beginPath();c.arc(px-4,py-16,7,0,Math.PI*2);c.fill();
}
function drawHouse(c,x,y,t,now){
  const px=x*TILE,py=y*TILE;
  // parede
  c.fillStyle='#f0e0c0';c.fillRect(px,py+18,TILE*3,TILE*2-18);
  c.fillStyle='#e8d0a0';c.fillRect(px,py+18,TILE*3,6);
  // telhado
  c.fillStyle='#b03a2e';
  c.beginPath();c.moveTo(px-6,py+20);c.lineTo(px+TILE*1.5,py-14);c.lineTo(px+TILE*3+6,py+20);c.closePath();c.fill();
  c.fillStyle='#8e2f26';c.beginPath();c.moveTo(px-6,py+20);c.lineTo(px+TILE*1.5,py-14);c.lineTo(px+TILE*1.5,py+2);c.lineTo(px-6,py+20);c.closePath();c.fill();
  c.fillStyle='#d35400';c.fillRect(px+TILE*1.5-4,py-18,8,20);
  // porta e janelas
  c.fillStyle='#6a4a2a';c.fillRect(px+TILE*1.5-9,py+TILE-6,18,24);
  c.fillStyle='#ffd54a';c.fillRect(px+10,py+26,14,12);c.fillRect(px+TILE*3-24,py+26,14,12);
  c.strokeStyle='#6a4a2a';c.lineWidth=1.5;c.strokeRect(px+10,py+26,14,12);c.strokeRect(px+TILE*3-24,py+26,14,12);
}
function drawCityTower(c,cx,cy,now){
  // Torre real no centro da cidade, larga e bem alta, nome "Torre" pulsando
  const px=cx*TILE+TILE/2,py=cy*TILE+TILE/2;
  const pulse=1+Math.sin(now/600)*0.06;
  c.save();c.translate(px,py);c.scale(pulse,1);
  // corpo da torre (pedra cinza com janelas)
  const g=c.createLinearGradient(-34,0,34,0);
  g.addColorStop(0,'#8a8f9a');g.addColorStop(0.5,'#c8ccd4');g.addColorStop(1,'#7a7f8a');
  c.fillStyle=g;
  c.beginPath();c.moveTo(-34,40);c.lineTo(-26,-150);c.lineTo(26,-150);c.lineTo(34,40);c.closePath();c.fill();
  c.strokeStyle='rgba(0,0,0,.25)';c.lineWidth=1.5;
  for(let i=0;i<5;i++){c.beginPath();c.moveTo(-30+i*2,20-i*32);c.lineTo(30-i*2,20-i*32);c.stroke()}
  // janelas
  c.fillStyle='#ffd54a';
  for(let i=0;i<4;i++){const wy=-20-i*32;c.fillRect(-5,wy,10,16);c.beginPath();c.arc(0,wy,5,Math.PI,0);c.fill()}
  // topo com ameias
  c.fillStyle='#6a6f7a';
  for(let i=-2;i<=2;i++)c.fillRect(i*12-5,-164,10,16);
  c.fillRect(-30,-152,60,8);
  // porta
  c.fillStyle='#4a2a1a';c.beginPath();c.arc(0,40,13,Math.PI,0);c.fill();c.fillRect(-13,40,26,0);
  c.fillStyle='#3a2010';c.fillRect(-10,18,20,22);
  // brilho pulsante ao redor
  c.strokeStyle='rgba(255,213,74,'+(0.35+Math.sin(now/600)*0.2)+')';c.lineWidth=3;
  c.beginPath();c.ellipse(0,-50,44,110,0,0,Math.PI*2);c.stroke();
  c.restore();
  // nome "Torre" grande no meio, na frente, pulsando e brilhante
  const fs=30+Math.sin(now/600)*3;
  c.save();c.font='900 '+fs+'px sans-serif';c.textAlign='center';
  c.shadowColor='#ffd700';c.shadowBlur=18+Math.sin(now/600)*8;
  c.fillStyle='#fff';c.strokeStyle='#7a4d00';c.lineWidth=5;
  c.strokeText('Torre',px,py-60);c.fillText('Torre',px,py-60);
  c.restore();
}
function drawResourceTower(c,x,y,now){
  const px=x*TILE+TILE/2,py=y*TILE+TILE/2;
  c.fillStyle='#8a6d3b';c.fillRect(px-22,py-30,44,70);
  c.fillStyle='#6a4a2a';c.beginPath();c.moveTo(px-26,py-30);c.lineTo(px,py-58);c.lineTo(px+26,py-30);c.closePath();c.fill();
  c.fillStyle='#ffd54a';c.font='bold 13px sans-serif';c.textAlign='center';c.fillText('🪓⛏️',px,py-8);
  c.font='bold 11px sans-serif';c.fillStyle='#fff';c.fillText('Recursos',px,py+8);
}
function drawChest(c,px,py,opened){
  c.save();c.translate(px,py);
  c.fillStyle=opened?'#6a4a2a':'#8a5a2a';
  c.fillRect(-13,-12,26,16);
  c.fillStyle=opened?'#8a6a3a':'#c8901a';c.fillRect(-13,-18,26,8);
  c.fillStyle='#ffd700';c.fillRect(-2,-14,4,10);
  if(!opened){c.save();c.globalAlpha=0.6+Math.sin(Date.now()/400)*0.25;c.fillStyle='#ffd700';c.beginPath();c.arc(0,-16,3,0,Math.PI*2);c.fill();c.restore()}
  c.restore();
}
function drawLamp(c,x,y,now){
  const px=x*TILE+TILE/2,py=y*TILE+TILE/2;
  c.strokeStyle='#3a3a3a';c.lineWidth=3;c.beginPath();c.moveTo(px,py+20);c.lineTo(px,py-18);c.stroke();
  const glow=0.5+Math.sin(now/700)*0.2;
  c.fillStyle='rgba(255,213,74,'+glow+')';c.beginPath();c.arc(px,py-22,7,0,Math.PI*2);c.fill();
  c.fillStyle='rgba(255,213,74,.18)';c.beginPath();c.arc(px,py-22,16,0,Math.PI*2);c.fill();
}
function drawBird(c,x,y,now,seed){
  const flap=Math.sin(now/180+seed)*6;
  c.strokeStyle='#222';c.lineWidth=2;c.lineCap='round';
  c.beginPath();c.moveTo(x-8,y-flap);c.quadraticCurveTo(x-2,y-2,x,y);c.quadraticCurveTo(x+2,y-2,x+8,y-flap);c.stroke();
}
function drawCity(c,now){
  const vx0=Math.floor(S.cam.x-CW/(TILE*S.cam.zoom)/2)-1,vx1=Math.ceil(S.cam.x+CW/(TILE*S.cam.zoom)/2)+1;
  const vy0=Math.floor(S.cam.y-CH/(TILE*S.cam.zoom)/2)-1,vy1=Math.ceil(S.cam.y+CH/(TILE*S.cam.zoom)/2)+1;
  const luar=S.location==='luar';
  // céu / chão
  if(luar){
    const g=c.createLinearGradient(0,0,0,CH);
    g.addColorStop(0,'#7ec8ff');g.addColorStop(1,'#cfeaff');
    c.fillStyle=g;c.fillRect(0,0,CW,CH);
    // nuvens
    c.fillStyle='rgba(255,255,255,.9)';
    for(let i=0;i<8;i++){const nx=((i*173+now/60)%(CW+220))-110,ny=30+(i%4)*55;
      c.beginPath();c.ellipse(nx,ny,46,16,0,0,Math.PI*2);c.ellipse(nx+24,ny+4,32,12,0,0,Math.PI*2);c.fill()}
  }else{
    c.fillStyle='#4caf50';c.fillRect(0,0,CW,CH);
  }
  // chão por tile
  for(let y=Math.max(0,vy0);y<=Math.min(CITY_H-1,vy1);y++)
    for(let x=Math.max(0,vx0);x<=Math.min(CITY_W-1,vx1);x++){
      const v=CITY_GRID[y][x];
      const p=w2s(x,y);
      if(v===0)drawGrass(c,x,y,0,now);
      else if(v===1)drawStone(c,x,y);
      else if(v===3){
        const nearWater=(x>0&&CITY_GRID[y][x-1]===3)||(x<CITY_W-1&&CITY_GRID[y][x+1]===3)||(y>0&&CITY_GRID[y-1][x]===3)||(y<CITY_H-1&&CITY_GRID[y+1][x]===3);
        drawWater(c,x,y,0,now);
        if(!nearWater)drawRiverBank(c,x,y,now);
      }
      else drawGrass(c,x,y,0,now);
    }
  // rio: margens ao redor da água (borda onde água encontra grama)
  for(let y=Math.max(0,vy0);y<=Math.min(CITY_H-1,vy1);y++)
    for(let x=Math.max(0,vx0);x<=Math.min(CITY_W-1,vx1);x++){
      if(CITY_GRID[y][x]===3){
        const adj=[[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy])=>{const nx=x+dx,ny=y+dy;return nx>=0&&ny>=0&&nx<CITY_W&&ny<CITY_H&&CITY_GRID[ny][nx]!==3});
        if(adj)drawRiverBank(c,x,y,now);
      }
    }
  // casas (ordenadas por y para oclusão) + torre + recursos + baú + postes
  const draws=[];
  for(let y=0;y<CITY_H;y++)for(let x=0;x<CITY_W;x++){
    const v=CITY_GRID[y][x];
    if(v===2&&CITY_GRID[y][x-1]!==2)draws.push({y:y+2,fn:()=>drawHouse(c,x,y,0,now)});
    if(v===4)draws.push({y:y+1,fn:()=>drawTree(c,x,y,0)});
    if(v===5&&x===21&&y===14)draws.push({y:y+3,fn:()=>drawCityTower(c,23,15,now)});
    if(v===6&&x===10&&y===16)draws.push({y:y+2,fn:()=>drawResourceTower(c,10,16,now)});
    if(v===7)draws.push({y:y+1,fn:()=>{const p=w2s(x+0.5,y+0.5);drawChest(c,p.x,p.y,false)}});
  }
  // postes de luz nas ruas
  [[11,8],[35,8],[11,28],[35,28],[22,12]].forEach(([lx,ly])=>draws.push({y:ly+1,fn:()=>{const p=w2s(lx,ly);drawLamp(c,lx,ly,now)}}));
  draws.sort((a,b)=>a.y-b.y);
  // desenha mundo + entidades em ordem Y (oclusão: quem está atrás passa escondido)
  const entities=[];
  const hp=w2s(S.player.x,S.player.y);
  entities.push({y:S.player.y,fn:()=>drawPlayerAt(c,hp.x,hp.y,now)});
  const npcs=S.location==='luar'?LUAR_NPCS:CITY_NPCS;
  npcs.forEach(n=>{const p=w2s(n.x+0.5,n.y+0.5);entities.push({y:n.y+0.5,fn:()=>{drawNPCFigure(c,p.x,p.y,n,now);drawNameTag(c,p.x,p.y-58,n.name,{title:n.role,titleColor:'#b9c8ff'})}})});
  S.others.forEach(o=>{const p=w2s(o.x,o.y);entities.push({y:o.y,fn:()=>{drawHeroFigure(c,p.x,p.y,{className:o.className,dir:o.dir||'down',scale:1.1,wing:o.wing});drawNameTag(c,p.x,p.y-52,o.name,{guild:o.guild})}})});
  const all=[...draws.map(d=>({y:d.y,fn:d.fn})),...entities].sort((a,b)=>a.y-b.y);
  all.forEach(d=>d.fn());
  // pássaros voando
  if(!luar){
    for(let i=0;i<4;i++){
      const bx=((now/28+i*260)%(CW+120))-60,by=40+i*36+Math.sin(now/900+i)*10;
      drawBird(c,bx,by,now,i*3);
    }
  }else{
    for(let i=0;i<3;i++){const bx=((now/40+i*300)%(CW+120))-60,by=60+i*50;drawBird(c,bx,by,now,i*5)}
  }
}
function drawPlayerAt(c,px,py,now){
  const h=S.hero||defaultHero();
  drawHeroFigure(c,px,py,{
    className:h.className,dir:S.player.dir,scale:1.1,
    walkPhase:S.player.walkPhase,moving:S.player.moving,
    breath:now/900,wing:h.wing,wingPhase:S.player.moving?Math.sin(now/220)*0.7:Math.sin(now/700)*0.35,
    attacking:S.player.attacking,equip:h.equipment,aura:auraRarity(h),pet:h.pet
  });
  const title=equippedTitle(h);
  const vip=h.vip;
  drawNameTag(c,px,py-52,heroName(h),{
    title:title,titleColor:'#ffd700',
    guild:h.guild?vipColorName(h):(h.guild||null),
    vipColor:vip?(vip.tier==='esmeralda'?'#2ecc71':'#ffd700'):null,pulse:!!vip
  });
  // selo VIP na frente do nome
  if(vip){c.save();c.font='12px sans-serif';c.textAlign='center';const w=c.measureText(heroName(h)).width;c.fillText(vip.tier==='esmeralda'?'💚':'👑',px-w/2-10,py-16);c.restore()}
}
function vipColorName(h){return h.guild}
function equippedTitle(h){
  if(!h)return null;
  if(h.titleChoice==='none')return null;
  if(h.titleChoice&&h.titleChoice!=='auto')return h.titleChoice;
  const list=h.titles||[];
  if(list.length)return list[list.length-1];
  const f=h.floor||1;
  const idx=Math.min(TITLES.length-1,Math.floor((f-1)/25));
  return TITLES[idx];
}
/* ---------------- labirinto ---------------- */
function drawMaze(c,now){
  const m=S.maze;if(!m)return;
  c.fillStyle='#000';c.fillRect(0,0,CW,CH);
  const cleared=getClearedSet();
  const vx0=Math.floor(S.cam.x-CW/(TILE*S.cam.zoom)/2)-1,vx1=Math.ceil(S.cam.x+CW/(TILE*S.cam.zoom)/2)+1;
  const vy0=Math.floor(S.cam.y-CH/(TILE*S.cam.zoom)/2)-1,vy1=Math.ceil(S.cam.y+CH/(TILE*S.cam.zoom)/2)+1;
  const px=Math.floor(S.player.x),py=Math.floor(S.player.y);
  // clareia ao redor do herói
  for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++){
    if(Math.hypot(dx,dy)<=3.2)markCleared(px+dx,py+dy);
  }
  for(let y=Math.max(0,vy0);y<=Math.min(m.h-1,vy1);y++)
    for(let x=Math.max(0,vx0);x<=Math.min(m.w-1,vx1);x++){
      const lit=cleared[x+','+y];
      const p=w2s(x,y);
      if(!lit){
        // mapa escuro: só um quadrado preto com leve borda
        c.fillStyle='#050505';c.fillRect(p.x,p.y,TILE*S.cam.zoom+1,TILE*S.cam.zoom+1);
        continue;
      }
      if(m.grid[y][x]===1){
        // parede grossa
        c.fillStyle='#5a4a3a';c.fillRect(p.x,p.y,TILE*S.cam.zoom+1,TILE*S.cam.zoom+1);
        c.fillStyle='#7a6a52';c.fillRect(p.x,p.y,TILE*S.cam.zoom+1,4);
        c.fillStyle='#3a2f26';c.fillRect(p.x,p.y+TILE*S.cam.zoom-4,TILE*S.cam.zoom+1,4);
      }else{
        c.fillStyle=((x+y)%2===0)?'#3a3f4a':'#414654';
        c.fillRect(p.x,p.y,TILE*S.cam.zoom+1,TILE*S.cam.zoom+1);
        c.fillStyle='rgba(255,255,255,.04)';c.fillRect(p.x+4,p.y+4,6,6);
      }
    }
  // portal / escada
  const pp=w2s(m.portal.x,m.portal.y);
  const glow=0.5+Math.sin(now/400)*0.3;
  c.save();c.globalAlpha=cleared[Math.floor(m.portal.x)+','+Math.floor(m.portal.y)]?1:0.25;
  c.fillStyle='rgba(120,220,255,'+glow+')';
  c.beginPath();c.ellipse(pp.x,pp.y,26*S.cam.zoom,10*S.cam.zoom,0,0,Math.PI*2);c.fill();
  c.fillStyle='#e8f8ff';c.font='bold '+Math.max(11,16*S.cam.zoom)+'px sans-serif';c.textAlign='center';
  c.fillText('🌀',pp.x,pp.y-14*S.cam.zoom);
  c.restore();
  // baú
  S.chests.forEach(ch=>{if(!ch.opened){const p=w2s(ch.x,ch.y);drawChest(c,p.x,p.y,false)}});
  // monstros (ordem Y)
  const ents=S.monsters.filter(m=>m.alive).map(m=>({y:m.y,fn:()=>{const p=w2s(m.x,m.y);drawMonster(c,p.x,p.y,m,now)}}));
  ents.push({y:S.player.y,fn:()=>{const p=w2s(S.player.x,S.player.y);drawPlayerAt(c,p.x,p.y,now)}});
  S.others.forEach(o=>{const p=w2s(o.x,o.y);ents.push({y:o.y,fn:()=>{drawHeroFigure(c,p.x,p.y,{className:o.className,dir:o.dir||'down',scale:1.1,wing:o.wing});drawNameTag(c,p.x,p.y-52,o.name,{})}})});
  ents.sort((a,b)=>a.y-b.y).forEach(e=>e.fn());
  // névoa escura fora do alcance (reforça o preto onde não clareou)
  updateBossBar();
}
function drawRecurso(c,now){
  c.fillStyle='#2e5a2e';c.fillRect(0,0,CW,CH);
  // chão de floresta/mina
  for(let y=0;y<24;y++)for(let x=0;x<40;x++){const p=w2s(x,y);if(p.x<-60||p.y<-60||p.x>CW+60||p.y>CH+60)continue;
    c.fillStyle=((x+y)%2===0)?'#356b35':'#3a753a';c.fillRect(p.x,p.y,TILE*S.cam.zoom+1,TILE*S.cam.zoom+1)}
  const path=S.resPath||'corte';
  S.nodes.forEach(n=>{
    if(n.respawn>Date.now())return;
    const p=w2s(n.x,n.y);
    if(path==='corte'){
      c.fillStyle='#6a4a2a';c.fillRect(p.x-5,p.y,10,22);
      c.fillStyle='#2e7d32';c.beginPath();c.arc(p.x,p.y-8,20,0,Math.PI*2);c.fill();
      c.fillStyle='#43a047';c.beginPath();c.arc(p.x-8,p.y-14,11,0,Math.PI*2);c.fill();
      c.beginPath();c.arc(p.x+9,p.y-15,10,0,Math.PI*2);c.fill();
    }else{
      c.fillStyle='#8a8a8a';c.beginPath();c.moveTo(p.x-18,p.y+12);c.lineTo(p.x-6,p.y-16);c.lineTo(p.x+8,p.y-20);c.lineTo(p.x+18,p.y+12);c.closePath();c.fill();
      c.fillStyle='#c8c8c8';c.beginPath();c.arc(p.x-4,p.y-6,4,0,Math.PI*2);c.fill();c.beginPath();c.arc(p.x+7,p.y+2,3,0,Math.PI*2);c.fill();
    }
    c.fillStyle='#fff';c.font='bold 12px sans-serif';c.textAlign='center';c.fillText(path==='corte'?'🌳':'🪨',p.x,p.y-30);
  });
  const p=w2s(S.player.x,S.player.y);drawPlayerAt(c,p.x,p.y,now);
  c.save();c.fillStyle='#fff';c.font='bold 15px sans-serif';c.textAlign='center';
  c.fillText((path==='corte'?'🪓 Corte':'⛏️ Mineração')+' — toque numa '+(path==='corte'?'árvore':'pedra')+' para coletar',CW/2,26);c.restore();
}
/* ---------------- loop principal ---------------- */
let lastT=0;
function loop(now){
  requestAnimationFrame(loop);
  const dt=Math.min(50,now-(lastT||now));lastT=now;
  if(S.screen!=='game')return;
  if(!CW)resizeCanvas();
  stepGame(dt,now);
  ctx.clearRect(0,0,CW,CH);
  if(S.location==='tower'||S.location==='mestres')drawMaze(ctx,now);
  else if(S.location==='recurso')drawRecurso(ctx,now);
  else drawCity(ctx,now);
  drawFloaters(ctx);
}
requestAnimationFrame(loop);
function drawFloaters(c){
  const now=Date.now();
  S.floaters=S.floaters.filter(f=>now-f.born<1100);
  S.floaters.forEach(f=>{
    const k=(now-f.born)/1100;
    const p=w2s(f.x,f.y-k*1.2);
    c.save();c.globalAlpha=1-k;c.font='bold 15px sans-serif';c.textAlign='center';
    c.fillStyle=f.color||'#ff5252';c.strokeStyle='rgba(0,0,0,.7)';c.lineWidth=3;
    c.strokeText(f.text,p.x,p.y);c.fillText(f.text,p.x,p.y);c.restore();
  });
}
function addFloater(x,y,text,color){S.floaters.push({x,y,text,color:color||'#ff5252',born:Date.now()})}
function updateBossBar(){
  const bar=$('#boss-bar');if(!bar)return;
  const boss=S.monsters.find(m=>m.boss&&m.alive);
  if(!boss){bar.classList.add('hidden');return}
  bar.classList.remove('hidden');
  $('#boss-name').textContent='👹 '+boss.name+'  Nv '+boss.level;
  $('#bar-boss').style.width=clamp(boss.hp/boss.maxHp*100,0,100)+'%';
  $('#txt-boss').textContent='HP '+fmtNum(boss.hp);
}

/* ---------------- passo do jogo: movimento, combate, automático ---------------- */
function walkableAt(x,y){
  if(S.location==='tower'||S.location==='mestres'){
    if(!S.maze)return false;
    return mazeWalkable(S.maze,Math.floor(x),Math.floor(y));
  }
  if(S.location==='recurso')return x>1&&y>1&&x<39&&y<23;
  return cityWalkable(Math.floor(x),Math.floor(y));
}
function tryMove(nx,ny){
  // colisão por eixo (não atravessa parede)
  const r=0.32;
  if(walkableAt(nx+Math.sign(nx-S.player.x)*r,S.player.y))S.player.x=nx;
  if(walkableAt(S.player.x,ny+Math.sign(ny-S.player.y)*r))S.player.y=ny;
}
function nearestMonster(maxD){
  let best=null,bd=maxD||99;
  S.monsters.forEach(m=>{if(!m.alive)return;const d=Math.hypot(m.x-S.player.x,m.y-S.player.y);if(d<bd){bd=d;best=m}});
  return best;
}
function attackMonster(m){
  if(!m||!m.alive||S.dead)return;
  const h=S.hero;if(!h)return;
  if((h.mp||0)<3){addFloater(S.player.x,S.player.y-1,'Sem MP','#5aa2ff');return}
  S.player.attacking=1;
  setTimeout(()=>{S.player.attacking=0},260);
  m.lunge=1;setTimeout(()=>{m.lunge=0},220);
  // dano local (o servidor é autoridade: ele devolve o herói atualizado)
  const dmg=Math.max(1,Math.round(((h.attrs&&h.attrs.Forca)||10)*1.6+((h.level||1)*2)+randi(0,8)));
  m.hp=Math.max(0,m.hp-dmg);m.hitFlash=1;setTimeout(()=>{m.hitFlash=0},160);
  h.mp=Math.max(0,(h.mp||0)-3);
  addFloater(m.x,m.y-1,'-'+dmg,'#ff5252');
  addFloater(S.player.x,S.player.y-1,'-3 MP','#5aa2ff');
  emit('attack',{monsterId:m.id});
  if(m.hp<=0){
    m.alive=false;
    const xpGain=Math.round((m.level||1)*4);
    const goldGain=randi(8,30)+(m.boss?200:0);
    h.xp=(h.xp||0)+xpGain;h.gold=(h.gold||0)+goldGain;
    addFloater(m.x,m.y-1.5,'+'+xpGain+' XP','#c58cff');
    addFloater(m.x,m.y-2,'+'+goldGain+' ouro','#ffd54a');
    if(m.boss){h.diamonds=(h.diamonds||0)+3;toast('👹 Boss derrotado! +3 💎');}
    else if(Math.random()<0.02){h.diamonds=(h.diamonds||0)+1;toast('💎 +1 diamante!')}
    if(Math.random()<0.10)dropItem(m);
    // level up
    while(h.xpNext&&h.xp>=h.xpNext){h.xp-=h.xpNext;h.level=(h.level||1)+1;h.xpNext=Math.floor((h.xpNext||100)*1.25);h.maxHp=(h.maxHp||100)+12;h.hp=h.maxHp;h.maxMp=(h.maxMp||50)+6;h.mp=h.maxMp;toast('🎉 Parabéns, '+heroName(h)+'! Level up!')}
    updateHUD();
    if(S.monsters.every(x=>!x.alive)){
      toast('✅ Andar limpo! O portal está aberto.');
    }
  }
  updateHUD();
}
function dropItem(m){
  const h=S.hero;if(!h)return;
  const slots=['Elmo','Peitoral','Calca','Bota','Luva','Arma','Escudo','Colar','Anel','Anel2'];
  const slot=pick(slots);
  const r=Math.random();
  const rarity=r<0.55?0:r<0.8?1:r<0.92?2:r<0.98?3:4; // nunca Divino
  const names={Elmo:'Elmo',Peitoral:'Peitoral',Calca:'Calça',Bota:'Bota',Luva:'Luva',Arma:'Arma',Escudo:'Escudo',Colar:'Colar',Anel:'Anel',Anel2:'Anel'};
  const it={id:'it'+Date.now()+randi(0,999),name:RARITY[rarity]+' '+names[slot]+' '+(m.level||1),slot,rarity,power:Math.round((m.level||1)*(2+rarity*2)+randi(1,10)),plus:0,slots:0,className:pick(CLASS_ORDER)};
  h.inventory.push(it);
  toast('🎁 Drop: '+it.name);
}
function stepGame(dt,now){
  const p=S.player,h=S.hero;
  if(!h)return;
  if(S.dead){
    if(Date.now()>=S.deadUntil)respawn();
    return;
  }
  // câmera segue o herói
  S.cam.x+=(p.x-S.cam.x)*0.12;S.cam.y+=(p.y-S.cam.y)*0.12;
  // sincroniza posição com o servidor (throttle 500ms)
  if(!S._lastMove||now-S._lastMove>500){S._lastMove=now;emit('move',{x:+p.x.toFixed(2),y:+p.y.toFixed(2)})}
  // movimento por toque/arrastar
  let mx=0,my=0;
  if(p.tx!=null&&p.ty!=null){
    const dx=p.tx-p.x,dy=p.ty-p.y,d=Math.hypot(dx,dy);
    if(d>0.25){mx=dx/d;my=dy/d}else{p.tx=null;p.ty=null}
  }
  if(S.auto)autoStep(dt,now);
  else if(mx||my){
    const sp=0.0035*dt*(1+((h.attrs&&h.attrs.Velocidade)||10)*0.004);
    tryMove(p.x+mx*sp,p.y+my*sp);
    p.moving=true;
    p.walkPhase+=dt/90;
    p.dir=Math.abs(mx)>Math.abs(my)?(mx>0?'right':'left'):(my>0?'down':'up');
  }else p.moving=false;
  // monstros se aproximam e atacam (sem atravessar paredes: só se houver linha livre)
  S.monsters.forEach(m=>{
    if(!m.alive)return;
    const d=Math.hypot(m.x-p.x,m.y-p.y);
    if(d<6&&d>0.9){
      if(hasLineOfSight(m.x,m.y,p.x,p.y)){
        const sp=0.0016*dt;
        const nx=m.x+(p.x-m.x)/d*sp,ny=m.y+(p.y-m.y)/d*sp;
        if(walkableAt(nx,m.y))m.x=nx;
        if(walkableAt(m.x,ny))m.y=ny;
      }
    }
    if(d<=0.95&&now-(m.lastHit||0)>1100){
      m.lastHit=now;
      const dmg=Math.max(1,Math.round(m.dmg-((h.attrs&&h.attrs.Defesa)||0)*0.4));
      h.hp=Math.max(0,(h.hp||0)-dmg);
      addFloater(p.x,p.y-1,'-'+dmg,'#ff5252');
      updateHUD();
      if(h.hp<=0)die();
    }
  });
  // baú: tocar abre
  S.chests.forEach(ch=>{
    if(!ch.opened&&Math.hypot(ch.x-p.x,ch.y-p.y)<0.9){
      ch.opened=true;
      emit('openChest',{chestId:ch.id});
      apiSafe('/api/chest/open',{method:'POST',body:{chestId:ch.id}});
      openChestLocal(ch);
    }
  });
  // portal da torre: todos os monstros mortos
  if((S.location==='tower'||S.location==='mestres')&&S.maze){
    if(Math.hypot(S.maze.portal.x-p.x,S.maze.portal.y-p.y)<0.8&&S.monsters.every(m=>!m.alive)){
      const next=S.floor+1;
      if(S.location==='mestres'){if(next>100){enterCity(true);toast('🏆 Torre dos Mestres completa!')}else enterTower(next,'mestres')}
      else if(next===100){enterCity(true)}
      else enterTower(next,'normal');
    }
  }
  // NPC perto? mostra botão de interação
  checkNpcNear();
  // auto-save a cada 2s
  if(Date.now()-S.lastSave>2000){S.lastSave=Date.now();saveHero()}
}
function hasLineOfSight(x0,y0,x1,y1){
  // sem atacar através de paredes: amostra a linha
  const steps=Math.ceil(Math.hypot(x1-x0,y1-y0)*4);
  for(let i=1;i<steps;i++){
    const t=i/steps;
    if(!walkableAt(x0+(x1-x0)*t,y0+(y1-y0)*t))return false;
  }
  return true;
}
function autoStep(dt,now){
  const p=S.player,h=S.hero;
  // 1) monstro vivo mais perto
  const m=nearestMonster(99);
  if(m){
    const d=Math.hypot(m.x-p.x,m.y-p.y);
    if(d<=1.1){p.moving=false;if(now-(p.lastAtk||0)>650){p.lastAtk=now;attackMonster(m)}}
    else{
      const sp=0.0038*dt;
      const nx=p.x+(m.x-p.x)/d*sp,ny=p.y+(m.y-p.y)/d*sp;
      tryMove(nx,ny);p.moving=true;p.walkPhase+=dt/90;
      p.dir=Math.abs(m.x-p.x)>Math.abs(m.y-p.y)?(m.x>p.x?'right':'left'):(m.y>p.y?'down':'up');
    }
    return;
  }
  // 2) baú
  const ch=S.chests.find(c=>!c.opened);
  if(ch){
    const d=Math.hypot(ch.x-p.x,ch.y-p.y);
    if(d>0.9){const sp=0.0038*dt;tryMove(p.x+(ch.x-p.x)/d*sp,p.y+(ch.y-p.y)/d*sp);p.moving=true;p.walkPhase+=dt/90;p.dir=ch.x>p.x?'right':'left'}
    return;
  }
  // 3) portal
  if(S.maze){
    const d=Math.hypot(S.maze.portal.x-p.x,S.maze.portal.y-p.y);
    if(d>0.7){const sp=0.0038*dt;tryMove(p.x+(S.maze.portal.x-p.x)/d*sp,p.y+(S.maze.portal.y-p.y)/d*sp);p.moving=true;p.walkPhase+=dt/90;p.dir=S.maze.portal.x>p.x?'right':'left'}
  }
}
function openChestLocal(ch){
  const h=S.hero;
  const gold=randi(50,300);
  h.gold=(h.gold||0)+gold;
  toast('🎁 Baú aberto! +'+gold+' ouro');
  if(Math.random()<0.7)dropItem({level:S.floor});
  if(S.floor>=70&&Math.random()<0.5){h.diamonds=(h.diamonds||0)+1;toast('💎 +1 diamante do baú!')}
  updateHUD();
}
function checkNpcNear(){
  const npcs=S.location==='luar'?LUAR_NPCS:S.location==='city'?CITY_NPCS:[];
  let near=null;
  npcs.forEach(n=>{if(Math.hypot(n.x+0.5-S.player.x,n.y+0.5-S.player.y)<1.4)near=n});
  // torre / recurso também têm interação por proximidade
  if(!near&&(S.location==='city')){
    if(Math.hypot(23-S.player.x,15-S.player.y)<2.2)near={id:'torre',name:'Torre dos Mil Andares',role:'Entrar na torre',face:'🗼'};
    if(Math.hypot(10.5-S.player.x,16.5-S.player.y)<1.6)near={id:'recurso',name:'Torre dos Recursos',role:'Corte e Mineração',face:'🪓⛏️'};
    if(Math.hypot(26.5-S.player.x,18.5-S.player.y)<1.4)near={id:'bau',name:'Baú da Cidade',role:'Guardar itens (30 espaços)',face:'📦'};
  }
  if(S.location==='luar'){
    if(Math.hypot(23-S.player.x,10-S.player.y)<1.6)near={id:'portal_down',name:'Portal',role:'⬇ Descer andar',face:'⬇️'};
    if(Math.hypot(23-S.player.x,20-S.player.y)<1.6)near={id:'portal_up',name:'Portal',role:'⬆ Subir andar',face:'⬆️'};
    if(Math.hypot(26.5-S.player.x,18.5-S.player.y)<1.4)near={id:'bau_luar',name:'Baú da Cidade Luar',role:'Guardar itens (30 espaços)',face:'📦'};
  }
  S.npcNear=near;
  const btn=$('#btn-interact');
  if(near){btn.classList.remove('hidden');btn.textContent=(near.face||'💬')+' '+(near.id==='torre'?'Entrar na Torre':near.id==='recurso'?'Torre dos Recursos':near.id.startsWith('portal')?near.role:near.id.startsWith('bau')?'Abrir Baú':'Falar com '+near.name)}
  else btn.classList.add('hidden');
}
function die(){
  if(S.dead)return;
  S.dead=true;S.auto=false;setAutoUI(false);
  S.deadUntil=Date.now()+4000;
  $('#death-overlay').classList.remove('hidden');
  updateDeathCount();
  emit('save',{hero:S.hero});
}
function updateDeathCount(){
  const el=$('#death-count');if(!el)return;
  const left=Math.max(0,Math.ceil((S.deadUntil-Date.now())/1000));
  el.textContent=left;
  if(S.dead&&left>0)setTimeout(updateDeathCount,250);
}
function respawn(){
  S.dead=false;
  $('#death-overlay').classList.add('hidden');
  const h=S.hero;
  if(h){h.hp=h.maxHp;h.mp=h.maxMp}
  // quem morreu acima do 100 renasce na Cidade Luar; abaixo, na central
  if(S.location==='mestres'||S.floor>100)enterCity(true);else enterCity(false);
  toast('Você renasceu');
  updateHUD();
}
function saveHero(){
  const h=S.hero;if(!h)return;
  h.x=S.player.x;h.y=S.player.y;h.floor=S.floor;h.location=S.location;
  // espelho local do mapa clareado
  h.cleared=h.cleared||{};h.cleared[floorClearedKey()]=getClearedSet();
  if(S.offline){try{localStorage.setItem('torre_hero_offline',JSON.stringify(h))}catch(e){}}
  else{
    apiSafe('/api/save',{method:'POST',body:{hero:h}});
    emit('save',{hero:h});
  }
}

/* ---------------- HUD ---------------- */
function updateHUD(){
  const h=S.hero;if(!h)return;
  $('#hud-name').textContent=heroName(h);
  $('#hud-class').textContent=h.className||'';
  $('#hud-class-ico').textContent=(CLASSES[h.className]||CLASSES.Guerreiro).icon;
  $('#hud-gold').textContent=fmtGold(h.gold);
  $('#hud-diamonds').textContent=fmtNum(h.diamonds);
  $('#bar-hp').style.width=clamp((h.hp||0)/(h.maxHp||1)*100,0,100)+'%';
  $('#txt-hp').textContent='HP '+fmtNum(h.hp)+' / '+fmtNum(h.maxHp);
  $('#bar-mp').style.width=clamp((h.mp||0)/(h.maxMp||1)*100,0,100)+'%';
  $('#txt-mp').textContent='MP '+fmtNum(h.mp)+' / '+fmtNum(h.maxMp);
  $('#bar-xp').style.width=xpPct(h)+'%';
  $('#txt-xp').textContent='XP '+Math.floor(xpPct(h))+'%';
  $('#hud-level').textContent='Level '+(h.level||1);
  $('#hud-asc').textContent='Ascensão ✦ '+(h.ascensions||0);
  const vipBtn=$('#btn-vip');
  const vip=h.vip;
  vipBtn.classList.toggle('none',!vip);
  vipBtn.classList.toggle('esmeralda',!!(vip&&vip.tier==='esmeralda'));
  vipBtn.textContent=vip?(vip.tier==='esmeralda'?'💚':'👑'):'👑';
  const badge=$('#hud-vip-badge');
  badge.textContent=vip?(vip.tier==='esmeralda'?'💚':'👑'):'';
}
function setAutoUI(on){
  S.auto=on;
  $('#auto-state').textContent=on?'LIGADO':'DESLIGADO';
  $('#btn-auto').classList.toggle('on',on);
  try{localStorage.setItem('torre_auto',on?'1':'0')}catch(e){}
}

/* ---------------- entrada: toque / arrastar ---------------- */
let pointerDown=null;
cv.addEventListener('pointerdown',e=>{
  if(S.screen!=='game'||S.dead)return;
  pointerDown={x:e.clientX,y:e.clientY,moved:false,t:Date.now()};
});
cv.addEventListener('pointermove',e=>{
  if(!pointerDown)return;
  const dx=e.clientX-pointerDown.x,dy=e.clientY-pointerDown.y;
  if(Math.hypot(dx,dy)>8)pointerDown.moved=true;
  if(pointerDown.moved){
    const w=s2w(e.clientX,e.clientY);
    S.player.tx=w.x;S.player.ty=w.y;
  }
});
cv.addEventListener('pointerup',e=>{
  if(!pointerDown)return;
  const wasTap=!pointerDown.moved&&Date.now()-pointerDown.t<400;
  pointerDown=null;
  if(!wasTap)return;
  const w=s2w(e.clientX,e.clientY);
  // toque num monstro = atacar
  let hit=null;
  S.monsters.forEach(m=>{if(m.alive&&Math.hypot(m.x-w.x,m.y-w.y)<0.9)hit=m});
  if(hit){
    if(Math.hypot(hit.x-S.player.x,hit.y-S.player.y)<=1.4&&hasLineOfSight(S.player.x,S.player.y,hit.x,hit.y))attackMonster(hit);
    else{S.player.tx=hit.x;S.player.ty=hit.y;S.player.target=hit}
    return;
  }
  // toque num nó de recurso
  if(S.location==='recurso'){
    const n=S.nodes.find(n=>n.respawn<=Date.now()&&Math.hypot(n.x-w.x,n.y-w.y)<1.2);
    if(n){gatherNode(n);return}
  }
  S.player.tx=w.x;S.player.ty=w.y;S.player.target=null;
});
function gatherNode(n){
  const h=S.hero;if(!h)return;
  const path=S.resPath||'corte';
  const t=path==='corte'?(h.tools&&h.tools.machado):(h.tools&&h.tools.picareta);
  if(!t||!t.rarity){toast('Você precisa do '+(path==='corte'?'🪓 Machado':'⛏️ Picareta')+' Comum (Loja de Diamante, 10 💎)');return}
  // ferramenta equipada no lugar da arma? simplificado: precisa ter a ferramenta
  if(Math.hypot(n.x-S.player.x,n.y-S.player.y)>1.6){S.player.tx=n.x;S.player.ty=n.y;setTimeout(()=>gatherNode(n),700);return}
  const amount=randi(1,5);
  const resName=path==='corte'?['Madeira Comum','Madeira Incomum','Madeira Rara','Madeira Épica','Madeira Lendária','Madeira Mítica'][S.resFloor-1||0]:['Minério Comum','Minério Incomum','Minério Raro','Minério Épico','Minério Lendário','Minério Mítico'][S.resFloor-1||0];
  h.resources[resName]=(h.resources[resName]||0)+amount;
  t.xp=(t.xp||0)+1;
  const need=t.level*10;
  if(t.xp>=need){t.xp-=need;t.level=(t.level||1)+1;toast('🔧 Ferramenta subiu para Nv '+t.level+'!')}
  n.respawn=Date.now()+30000;
  addFloater(n.x,n.y-1,'+'+amount+' '+resName,'#3ddc97');
  toast('+' + amount + ' ' + resName);
  apiSafe('/api/resource/gather',{method:'POST',body:{path,floor:S.resFloor||1}});
  updateHUD();
}

/* ---------------- painéis (framework) ---------------- */
function openPanel(html,wide){
  closePanel();
  const root=$('#panel-root');
  const d=document.createElement('div');
  d.className='panel'+(wide?' wide':'');
  d.innerHTML=html;
  root.appendChild(d);
  $('#overlay').classList.remove('hidden');
  S.panel=d;
  d.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',closePanel));
  return d;
}
function closePanel(){
  const root=$('#panel-root');root.innerHTML='';
  $('#overlay').classList.add('hidden');
  S.panel=null;
}
$('#overlay').addEventListener('click',closePanel);
function panelHead(title,gold){
  return '<div class="panel-head"><h3>'+title+'</h3>'+(gold?'<span class="gold-pill">🪙 '+fmtGold(S.hero?S.hero.gold:0)+'</span>':'')+'<button class="x" data-close>✕</button></div>';
}
function showChestLoot(loot){
  const items=Array.isArray(loot)?loot:(loot&&loot.items)||[];
  let html=panelHead('🎁 Baú aberto!')+'<div class="panel-body">';
  if(!items.length)html+='<p class="muted">O baú estava vazio...</p>';
  items.forEach(it=>{html+='<div class="list-item"><span style="font-size:26px">'+itemEmoji(it)+'</span><div><b style="color:'+(RARITY_COLOR[it.rarity||0])+'">'+esc(it.name||'Item')+'</b><div class="sub">'+RARITY[it.rarity||0]+' · Poder '+(it.power||0)+'</div></div></div>'});
  html+='<button class="btn-purple" data-close>Fechar</button></div>';
  openPanel(html);
}
function itemEmoji(it){
  const slot=(it&&it.slot)||'';
  return {Elmo:'🪖',Peitoral:'👕',Calca:'👖',Bota:'🥾',Luva:'🧤',Arma:'⚔️',Escudo:'🛡️',Colar:'📿',Anel:'💍',Anel2:'💍'}[slot]||'📦';
}
function compareText(item){
  const h=S.hero;if(!h)return '';
  const eq=h.equipment[item.slot];
  if(!eq)return '— nenhum equipado —';
  const d=(item.power||0)-(eq.power||0);
  const arrow=d>0?'▲':d<0?'▼':'=';
  return arrow+' '+(d>0?'+':'')+d+' de dano por golpe, o equipado dá '+(eq.power||0)+', este dá '+(item.power||0);
}

/* ---------------- telas de acesso ---------------- */
function showScreen(name){
  S.screen=name;
  ['login','register','chars'].forEach(s=>$('#screen-'+s).classList.toggle('hidden',s!==name));
  $('#game-screen').classList.toggle('hidden',name!=='game');
  if(name==='game'){resizeCanvas();updateHUD();updateFloorLabel()}
}
function buildLangList(){
  const list=$('#lang-list');
  list.innerHTML=LANGS.map(l=>'<button data-lang="'+l.code+'" class="'+(l.code===lang?'sel':'')+'"><span>'+l.flag+'</span> '+l.name+' <span class="radio"></span></button>').join('');
  list.querySelectorAll('[data-lang]').forEach(b=>b.addEventListener('click',()=>{
    lang=b.dataset.lang;localStorage.setItem('torre_lang',lang);applyI18n();list.classList.add('hidden');buildLangList();
  }));
}
$('#lang-btn').addEventListener('click',e=>{e.stopPropagation();$('#lang-list').classList.toggle('hidden')});
document.addEventListener('click',e=>{const l=$('#lang-list');if(l&&!l.classList.contains('hidden')&&!e.target.closest('.langbar'))l.classList.add('hidden')});
$$('[data-langbtn]').forEach(b=>b.addEventListener('click',()=>{buildLangList();$('#lang-list').classList.toggle('hidden')}));
$$('.eye').forEach(b=>b.addEventListener('click',()=>{const i=document.getElementById(b.dataset.eye);if(i)i.type=i.type==='password'?'text':'password'}));
$$('.show-pass').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();const inp=a.closest('.auth-frame').querySelector('input[type=password],input[type=text]');}));
$('#link-register').addEventListener('click',e=>{e.preventDefault();showScreen('register')});
$('#link-login').addEventListener('click',e=>{e.preventDefault();showScreen('login')});
$('#link-recover').addEventListener('click',e=>{e.preventDefault();toast('Recuperação de conta: fale com o ADM no chat do jogo.')});
async function doLogin(){
  const u=$('#login-user').value.trim(),p=$('#login-pass').value;
  const err=$('#login-error');err.classList.add('hidden');
  if(!u||!p){err.textContent='Digite login e senha.';err.classList.remove('hidden');return}
  const btn=$('#btn-login');btn.disabled=true;btn.textContent='ENTRANDO...';
  try{
    const d=await api('/api/login',{method:'POST',body:{username:u,password:p}});
    S.token=d.token;localStorage.setItem('torre_token',S.token);
    S.account=d.account||{username:u};
    if($('#login-remember').checked){localStorage.setItem('torre_login',u);localStorage.setItem('torre_pass',p)}
    else{localStorage.removeItem('torre_login');localStorage.removeItem('torre_pass')}
    S.offline=false;
    connectSocket();
    await loadCharacters();
  }catch(e){
    // modo offline local (servidor fora do ar): entra com herói local
    if(e.message==='offline'){
      S.offline=true;S.account={username:u};
      toast('⚠️ Servidor fora do ar — entrando em modo local (progresso salvo no aparelho).');
      await loadCharacters();
    }else{
      err.textContent='Login ou senha inválidos.';err.classList.remove('hidden');
    }
  }finally{btn.disabled=false;btn.textContent=t('entrar')}
}
$('#btn-login').addEventListener('click',doLogin);
$('#login-pass').addEventListener('keydown',e=>{if(e.key==='Enter')doLogin()});
async function doRegister(){
  const u=$('#reg-user').value.trim(),em=$('#reg-email').value.trim(),p=$('#reg-pass').value,p2=$('#reg-pass2').value;
  const err=$('#register-error');err.classList.add('hidden');
  if(u.length<3){err.textContent='Login precisa de ao menos 3 letras.';err.classList.remove('hidden');return}
  if(!em.includes('@')){err.textContent='Digite um email válido.';err.classList.remove('hidden');return}
  if(p.length<8){err.textContent='Senha mínima de 8 caracteres.';err.classList.remove('hidden');return}
  if(p!==p2){err.textContent='As senhas não são iguais.';err.classList.remove('hidden');return}
  const btn=$('#btn-register');btn.disabled=true;btn.textContent='CRIANDO...';
  try{
    await api('/api/register',{method:'POST',body:{username:u,password:p,email:em}});
    toast('✅ Conta criada! Faça login.');
    $('#login-user').value=u;$('#login-pass').value=p;
    showScreen('login');
  }catch(e){
    if(e.message==='offline'){err.textContent='Servidor fora do ar. Tente de novo em instantes.'}
    else err.textContent='Não foi possível criar: '+(e.message||'login ou email já usado');
    err.classList.remove('hidden');
  }finally{btn.disabled=false;btn.textContent=t('criarconta')}
}
$('#btn-register').addEventListener('click',doRegister);

/* ---------------- seleção de personagem ---------------- */
async function loadCharacters(){
  let chars=[];
  if(S.offline){
    try{chars=JSON.parse(localStorage.getItem('torre_chars_offline')||'[]')}catch(e){chars=[]}
  }else{
    const d=await apiSafe('/api/characters');
    chars=(d&&(d.characters||d))||[];
  }
  S.characters=Array.isArray(chars)?chars:[];
  renderCharScreen();
  showScreen('chars');
}
function renderCharScreen(){
  const list=$('#char-list');
  const create=$('#char-create');
  list.innerHTML='';
  if(S.characters.length){
    S.characters.forEach(ch=>{
      const b=document.createElement('button');
      b.className='char-card';
      b.innerHTML='<span style="font-size:26px">'+(CLASSES[ch.className]||CLASSES.Guerreiro).icon+'</span><span><b>'+esc(heroName(ch))+'</b><small>'+esc(ch.className||'')+' · Level '+(ch.level||1)+' · Andar '+(ch.floor||1)+'</small></span><span class="go">ENTRAR ➤</span>';
      b.addEventListener('click',()=>selectCharacter(ch));
      list.appendChild(b);
    });
  }
  if(S.characters.length<2){
    create.classList.remove('hidden');
    renderClassList();
  }else{
    create.classList.add('hidden');
  }
}
function renderClassList(){
  const cl=$('#class-list');cl.innerHTML='';
  CLASS_ORDER.forEach(cn=>{
    const b=document.createElement('button');
    b.className='class-btn'+(S.selClass===cn?' sel':'');
    b.textContent=(CLASSES[cn].icon)+' '+cn;
    b.addEventListener('click',()=>{S.selClass=cn;renderClassList()});
    cl.appendChild(b);
  });
  const info=$('#class-info');
  const cls=CLASSES[S.selClass];
  info.innerHTML='<b>'+S.selClass+'</b><br>'+cls.desc+'<br><br>✨ <b>Magias:</b><br>'+cls.skills.join('<br>');
  drawCharPreview();
  $('#char-preview-name').textContent=$('#char-name').value||S.selClass;
}
function drawCharPreview(){
  const c=$('#char-preview-canvas');if(!c)return;
  const x=c.getContext('2d');x.clearRect(0,0,c.width,c.height);
  x.save();x.translate(c.width/2,c.height/2+30);x.scale(2.2,2.2);
  drawHeroFigure(x,0,0,{className:S.selClass,dir:'down',scale:1.1,breath:0,wing:null});
  x.restore();
}
$('#char-name').addEventListener('input',()=>{
  const v=$('#char-name').value.trim();
  const warn=$('#char-name-warn');
  $('#char-preview-name').textContent=v||S.selClass;
  if(v.length>0&&v.length<5){warn.textContent='⚠️ Nome precisa de ao menos 5 letras.';warn.classList.remove('hidden')}
  else if(S.characters.some(c=>heroName(c).toLowerCase()===v.toLowerCase())){warn.textContent='⚠️ Já existe um herói com esse nome.';warn.classList.remove('hidden')}
  else warn.classList.add('hidden');
});
$('#btn-char-back').addEventListener('click',()=>{showScreen('login')});
$('#btn-char-create').addEventListener('click',async()=>{
  const name=$('#char-name').value.trim();
  const warn=$('#char-name-warn');
  if(name.length<5){warn.textContent='⚠️ Nome precisa de ao menos 5 letras.';warn.classList.remove('hidden');return}
  if(S.characters.some(c=>heroName(c).toLowerCase()===name.toLowerCase())){warn.textContent='⚠️ Já existe um herói com esse nome.';warn.classList.remove('hidden');return}
  const btn=$('#btn-char-create');btn.disabled=true;btn.textContent='CRIANDO...';
  try{
    if(S.offline){
      const h=defaultHero(name,S.selClass);
      S.characters.push(h);
      localStorage.setItem('torre_chars_offline',JSON.stringify(S.characters));
      localStorage.setItem('torre_hero_offline',JSON.stringify(h));
      enterGame(h);
    }else{
      const d=await api('/api/create-character',{method:'POST',body:{className:S.selClass,heroName:name}});
      enterGame(d.hero||d);
    }
  }catch(e){toast('Não foi possível criar o herói: '+(e.message||''))}
  finally{btn.disabled=false;btn.textContent=t('criarentrar')}
});
async function selectCharacter(ch){
  try{
    if(S.offline){enterGame(ch);return}
    const d=await api('/api/select-character',{method:'POST',body:{characterId:ch.id||ch._id||ch.heroName}});
    enterGame(d.hero||d||ch);
  }catch(e){enterGame(ch)}
}
async function enterGame(hero){
  // busca o herói fresco do servidor quando online
  if(!S.offline){
    const fresh=await apiSafe('/api/hero');
    if(fresh&&(fresh.hero||fresh.name||fresh.className))hero=fresh.hero||fresh;
  }
  applyHero(hero||defaultHero('Herói',S.selClass));
  // restaura preferência do Automático
  try{setAutoUI(localStorage.getItem('torre_auto')==='1')}catch(e){setAutoUI(false)}
  // volta ao lugar salvo
  const loc=S.hero.location||'city';
  if(loc==='tower'||loc==='mestres')enterTower(S.hero.floor||1,loc==='mestres'?'mestres':'normal');
  else if(loc==='luar')enterCity(true);
  else if(loc==='recurso')enterCity(false);
  else enterCity(false);
  showScreen('game');
  // chat limpo se ficou fora mais de 1 minuto (registrado ao sair/fechar)
  const awayFor=Date.now()-(+localStorage.getItem('torre_last_left')||Date.now());
  if(awayFor>60000){Object.keys(S.chat.msgs).forEach(k=>S.chat.msgs[k]=[]);renderChat()}
  loadChatHistory();
}
window.addEventListener('beforeunload',()=>{try{localStorage.setItem('torre_last_left',String(Date.now()))}catch(e){}if(S.hero)saveHero()});

/* ---------------- menu rápido ---------------- */
function openMenu(){
  const h=S.hero;
  const locked=(cond,txt)=>cond?'':' locked';
  const item=(id,ico,label,sub,lock)=>'<button class="menu-item'+(lock?' locked':'')+'" data-menu="'+id+'"><span class="ico">'+ico+'</span>'+label+(sub?'<small>'+sub+'</small>':'')+'</button>';
  const html=panelHead('☰ Menu')+'<div class="panel-body"><div class="menu-grid">'
    +item('heroi','🧍','Herói','')
    +item('mochila','🎒','Mochila','')
    +item('asas','🪽','Asas','⭐ 7 ascensões',(h.ascensions||0)<7)
    +item('pet','🐾','Pet','⭐ 4 ascensões',(h.ascensions||0)<4)
    +item('runas','💠','Runas','⭐ 2 ascensões',(h.ascensions||0)<2)
    +item('forja','🔨','Forja','🔒 andar 55',(h.floor||1)<55)
    +item('zodiaco','✦','Zodíaco','⭐ 6 ascensões',(h.ascensions||0)<6)
    +item('missoes','📜','Missões','')
    +item('ranking','🏆','Ranking','')
    +item('guilda','🏰','Guilda','')
    +item('titulos','🏅','Títulos','')
    +item('loja','🛒','Loja','')
    +(isAdmin()?item('adm','👑','ADM',''):'')
    +item('config','⚙️','Config','')
    +item('cidade','🏰','Cidade','')
    +'</div><p class="muted" style="text-align:center;margin-top:10px">Voltar à Cidade</p></div>';
  const d=openPanel(html);
  d.querySelectorAll('[data-menu]').forEach(b=>b.addEventListener('click',()=>{
    const id=b.dataset.menu;closePanel();
    if(id==='heroi')openHero();
    else if(id==='mochila')openInventory();
    else if(id==='asas')openWings();
    else if(id==='pet')openPet();
    else if(id==='runas')openRunes();
    else if(id==='forja')openForge();
    else if(id==='zodiaco')openZodiac();
    else if(id==='missoes')openQuests();
    else if(id==='ranking')openRanking('poder');
    else if(id==='guilda')openGuild();
    else if(id==='titulos')openTitles();
    else if(id==='loja')openShop();
    else if(id==='adm')openAdm();
    else if(id==='config')openConfig();
    else if(id==='cidade'){enterCity(false)}
  }));
}
$('#btn-menu').addEventListener('click',openMenu);
$('#btn-shop').addEventListener('click',openShop);
$('#btn-vip').addEventListener('click',openVip);
$('#btn-chat').addEventListener('click',()=>{
  const p=$('#chat-panel');S.chat.open=!S.chat.open;
  p.classList.toggle('hidden',!S.chat.open);
  if(S.chat.open){S.chat.unread=0;updateChatBadge();$('#chat-input').focus()}
});
$('#floor-label').addEventListener('click',openFloors);
$('#btn-interact').addEventListener('click',()=>{if(S.npcNear)interactNpc(S.npcNear)});
$('#btn-auto').addEventListener('click',()=>{setAutoUI(!S.auto);toast(S.auto?'🤖 Automático LIGADO':'🤖 Automático DESLIGADO')});
$$('.bbtn[data-open]').forEach(b=>b.addEventListener('click',()=>{
  const k=b.dataset.open;
  if(k==='ataques')openUpgrades('ataques');
  if(k==='magias')openUpgrades('magias');
  if(k==='passivas')openUpgrades('passivas');
}));

/* ---------------- Config ---------------- */
function openConfig(){
  const s=S.settings;
  const html=panelHead('⚙️ Configurações',true)+'<div class="panel-body">'
    +'<div class="cfg-row"><span class="lbl">🌐 Idioma</span><select id="cfg-lang">'+LANGS.map(l=>'<option value="'+l.code+'"'+(l.code===lang?' selected':'')+'>'+l.flag+' '+l.name+'</option>').join('')+'</select></div>'
    +'<div class="cfg-row"><span class="lbl">🔊 Volume</span><input type="range" id="cfg-vol" min="0" max="100" value="'+s.volume+'"><b id="cfg-vol-txt">'+s.volume+'%</b></div>'
    +'<div class="cfg-row"><span class="lbl">🎵 Música</span><button id="cfg-music" class="toggle'+(s.music?'':' off')+'">'+(s.music?'Ligada':'Desligada')+'</button></div>'
    +'<div class="cfg-row"><span class="lbl">🎨 Gráficos</span><div class="seg">'+['Baixo','Médio','Alto'].map(g=>'<button data-gfx="'+g+'" class="'+(s.gfx===g?'sel':'')+'">'+g+'</button>').join('')+'</div></div>'
    +'<div class="cfg-row"><span class="lbl">🔊 Som</span><button id="cfg-sound" class="toggle'+(s.sound?'':' off')+'">'+(s.sound?'Ligado':'Desligado')+'</button></div>'
    +'<button class="btn-purple" id="cfg-full">⛶ Tela cheia</button>'
    +'<div style="height:8px"></div><button class="btn-purple" id="cfg-install">📲 Instalar o jogo</button>'
    +'<div style="height:8px"></div><button class="btn-purple" id="cfg-update">↻ Verificar atualização</button>'
    +'<div style="height:8px"></div><button class="btn-red" id="cfg-logout">🚪 Sair da conta</button>'
    +'<p class="muted">Sair salva o herói e volta para a tela de login. A conta e o herói continuam salvos — é só entrar de novo.</p></div>';
  const d=openPanel(html);
  d.querySelector('#cfg-lang').addEventListener('change',e=>{lang=e.target.value;localStorage.setItem('torre_lang',lang);applyI18n()});
  d.querySelector('#cfg-vol').addEventListener('input',e=>{S.settings.volume=+e.target.value;d.querySelector('#cfg-vol-txt').textContent=S.settings.volume+'%';saveSettings()});
  d.querySelector('#cfg-music').addEventListener('click',e=>{S.settings.music=!S.settings.music;saveSettings();closePanel();openConfig()});
  d.querySelector('#cfg-sound').addEventListener('click',e=>{S.settings.sound=!S.settings.sound;saveSettings();closePanel();openConfig()});
  d.querySelectorAll('[data-gfx]').forEach(b=>b.addEventListener('click',()=>{S.settings.gfx=b.dataset.gfx;saveSettings();closePanel();openConfig()}));
  d.querySelector('#cfg-full').addEventListener('click',()=>{if(document.documentElement.requestFullscreen)document.documentElement.requestFullscreen().catch(()=>{})});
  d.querySelector('#cfg-install').addEventListener('click',()=>{if(window._beforeInstall){window._beforeInstall.prompt()}else toast('Para instalar: no menu do navegador, toque em "Instalar app" / "Adicionar à tela inicial".')});
  d.querySelector('#cfg-update').addEventListener('click',async()=>{const v=await apiSafe('/api/version');toast(v?('✅ Versão atual: '+(v.version||v.build)):'✅ Você já está na versão mais recente.');if('serviceWorker' in navigator){try{const r=await navigator.serviceWorker.getRegistration();if(r)r.update()}catch(e){}}});
  d.querySelector('#cfg-logout').addEventListener('click',()=>{saveHero();S.token=null;localStorage.removeItem('torre_token');if(S.socket)S.socket.disconnect();closePanel();showScreen('login')});
}
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();window._beforeInstall=e});

/* ---------------- Atualizações ---------------- */
function openUpdates(){
  const html=panelHead('📰 Atualizações')+'<div class="panel-body">'
    +UPDATES.map(([v,txt])=>'<div class="upd-item"><b>'+v+'</b> — '+txt+'</div>').join('')
    +'</div>';
  openPanel(html);
}
$('#btn-updates').addEventListener('click',openUpdates);
$$('[data-open-updates]').forEach(b=>b.addEventListener('click',openUpdates));

/* ---------------- Herói (status) ---------------- */
function openHero(){
  const h=S.hero;
  const at=h.attrs||{};
  const html=panelHead('🧍 '+esc(heroName(h)))+'<div class="panel-body">'
    +'<div style="display:flex;gap:12px;align-items:center"><canvas id="hero-big" width="140" height="170" style="background:radial-gradient(circle at 50% 60%,#2a2f63,#10142e);border-radius:12px"></canvas>'
    +'<div><b>'+esc(h.className||'')+'</b><br>Level '+(h.level||1)+' · Ascensão ✦ '+(h.ascensions||0)+'<br>Andar '+(h.floor||1)+'<br>Poder total: <b style="color:#f5c542">'+fmtNum(totalPower(h))+'</b><br>Guilda: '+(h.guild||'—')+'<br>Título: '+(equippedTitle(h)||'—')+'</div></div>'
    +'<div class="hr"></div>'
    +Object.entries(at).map(([k,v])=>'<div class="row" style="margin-bottom:4px"><span>'+k+'</span><b style="text-align:right">'+v+'</b></div>').join('')
    +'<p class="muted">Espírito foi removido da barra de status. Só Força, Agilidade, Defesa, Energia e Velocidade.</p></div>';
  const d=openPanel(html);
  const c=d.querySelector('#hero-big');const x=c.getContext('2d');
  x.save();x.translate(70,95);x.scale(1.5,1.5);
  drawHeroFigure(x,0,0,{className:h.className,dir:'down',scale:1.1,wing:h.wing,equip:h.equipment,aura:auraRarity(h),pet:h.pet});
  x.restore();
}

/* ---------------- Inventário ---------------- */
const SLOT_LEFT=['Elmo','Peitoral','Calca','Bota','Luva'];
const SLOT_RIGHT=['Arma','Escudo','Colar','Anel','Anel2'];
function openInventory(){
  const h=S.hero;
  const slotHtml=(slot)=>{
    const it=h.equipment[slot];
    const ghost=slotGhost(slot);
    return '<div class="slot" data-slot="'+slot+'" title="'+slot+'">'+(it?'<canvas data-item="'+it.id+'"></canvas><span class="plus">+'+(it.plus||0)+'</span>':'<span class="ghost" style="font-size:26px">'+ghost+'</span>')+'</div>';
  };
  const html=panelHead('✦ INVENTORY ✦')+'<div class="panel-body">'
    +'<div class="inv-layout"><div class="inv-side">'+SLOT_LEFT.map(slotHtml).join('')+'</div>'
    +'<div class="inv-center"><canvas id="inv-hero" width="480" height="480"></canvas>'
    +'<div class="inv-under"><div class="slot" data-slot="pet" title="Pet">'+(h.pet?'<span style="font-size:26px">🐾</span>':'<span class="ghost" style="font-size:26px">🐾</span>')+'</div>'
    +'<div class="slot" data-slot="wing" title="Asa">'+(h.wing?'<canvas id="inv-wing"></canvas>':'<span class="ghost" style="font-size:26px">🪽</span>')+'</div></div>'
    +'<div class="inv-title">pet · asa</div></div>'
    +'<div class="inv-side">'+SLOT_RIGHT.map(slotHtml).join('')+'</div></div>'
    +'<div class="hr"></div><div class="grid" id="inv-grid">'
    +Array.from({length:40},(_,i)=>{
        const it=h.inventory[i];
        return '<div class="slot" data-inv="'+i+'">'+(it?'<canvas data-item="'+it.id+'"></canvas><span class="plus">+'+(it.plus||0)+'</span>':'')+'</div>';
      }).join('')
    +'</div>'
    +'<p class="muted">Toque num item para ver a comparação. Toque num slot equipado para desequipar.</p></div>';
  const d=openPanel(html,true);
  drawInvHero(d);
  d.querySelectorAll('canvas[data-item]').forEach(cv2=>{
    const it=h.inventory.find(i=>i.id===cv2.dataset.item)||Object.values(h.equipment).find(i=>i&&i.id===cv2.dataset.item);
    if(it)drawItemIcon(cv2,it);
  });
  const wingCv=d.querySelector('#inv-wing');
  if(wingCv&&h.wing){const x=wingCv.getContext('2d');wingCv.width=64;wingCv.height=64;x.save();x.translate(32,34);x.scale(0.8,0.8);drawWing(x,0,0,1,'down',h.wing,0.4,0);x.restore()}
  d.querySelectorAll('[data-inv]').forEach(s=>s.addEventListener('click',()=>{
    const it=h.inventory[+s.dataset.inv];if(!it)return;
    showItemCompare(it,+s.dataset.inv);
  }));
  d.querySelectorAll('[data-slot]').forEach(s=>s.addEventListener('click',()=>{
    const slot=s.dataset.slot;
    if(slot==='pet'){openPet();return}
    if(slot==='wing'){openWings();return}
    const it=h.equipment[slot];
    if(it){h.equipment[slot]=null;h.inventory.push(it);toast('Desequipado: '+it.name);closePanel();openInventory();saveHero()}
  }));
}
function slotGhost(slot){
  return {Elmo:'🪖',Peitoral:'👕',Calca:'👖',Bota:'🥾',Luva:'🧤',Arma:'⚔️',Escudo:'🛡️',Colar:'📿',Anel:'💍',Anel2:'💍'}[slot]||'📦';
}
function drawInvHero(d){
  const c=d.querySelector('#inv-hero');if(!c)return;
  const x=c.getContext('2d');
  x.clearRect(0,0,480,480);
  // plataforma dourada
  const g=x.createRadialGradient(240,380,20,240,380,190);
  g.addColorStop(0,'#ffe98a');g.addColorStop(0.6,'#d4a017');g.addColorStop(1,'#8a6d1f');
  x.fillStyle=g;x.beginPath();x.ellipse(240,380,190,42,0,0,Math.PI*2);x.fill();
  x.strokeStyle='#fff3b0';x.lineWidth=3;x.beginPath();x.ellipse(240,380,190,42,0,0,Math.PI*2);x.stroke();
  x.strokeStyle='rgba(255,255,255,.5)';x.beginPath();x.ellipse(240,380,150,30,0,0,Math.PI*2);x.stroke();
  // círculo de fundo
  x.strokeStyle='rgba(255,255,255,.12)';x.lineWidth=2;
  x.beginPath();x.arc(240,220,150,0,Math.PI*2);x.stroke();
  const h=S.hero;
  x.save();x.translate(240,300);x.scale(4.4,4.4);
  drawHeroFigure(x,0,0,{className:h.className,dir:'down',scale:1.1,wing:h.wing,wingPhase:0.4,equip:h.equipment,aura:auraRarity(h),pet:h.pet});
  x.restore();
}
function drawItemIcon(cv2,it){
  const x=cv2.getContext('2d');
  const w=cv2.width=cv2.clientWidth||64,h=cv2.height=cv2.clientHeight||64;
  x.clearRect(0,0,w,h);
  const col=RARITY_COLOR[it.rarity||0];
  // brilho da raridade (Raro a Mítico)
  if((it.rarity||0)>=2){
    x.save();x.globalAlpha=0.5+Math.sin(Date.now()/400)*0.15;
    x.strokeStyle=col;x.lineWidth=3;x.strokeRect(3,3,w-6,h-6);x.restore();
    x.fillStyle=col;x.globalAlpha=0.14;x.fillRect(0,0,w,h);x.globalAlpha=1;
  }
  x.save();x.translate(w/2,h/2);x.scale(w/64,h/64);
  x.font='30px sans-serif';x.textAlign='center';x.textBaseline='middle';
  x.fillText(itemEmoji(it),0,2);
  x.restore();
  if((it.rarity||0)>=2){x.fillStyle=col;x.font='bold 10px sans-serif';x.textAlign='left';x.fillText(RARITY[it.rarity],4,h-5)}
}
function showItemCompare(it,invIdx){
  const h=S.hero;
  const html=panelHead(esc(it.name))+'<div class="panel-body">'
    +'<div style="text-align:center;font-size:44px">'+itemEmoji(it)+'</div>'
    +'<p style="text-align:center"><b style="color:'+RARITY_COLOR[it.rarity||0]+'">'+RARITY[it.rarity||0]+'</b> · Poder '+(it.power||0)+' · +'+(it.plus||0)+'</p>'
    +'<p style="text-align:center">'+compareText(it)+'</p>'
    +(it.slots?'<p style="text-align:center">💠 '+it.slots+' slot(s) de joia</p>':'')
    +'<div class="btn-row"><button class="btn-gold" id="cmp-equip">Equipar</button><button class="btn-dark" id="cmp-sell">Vender ('+fmtGold(Math.max(10,(it.power||1)*5))+' ouro)</button></div>'
    +'<div class="btn-row"><button class="btn-dark" id="cmp-store">Guardar no baú</button><button class="btn-dark" data-close>Fechar</button></div></div>';
  const d=openPanel(html);
  d.querySelector('#cmp-equip').addEventListener('click',()=>{
    if(it.className&&it.className!==h.className){toast('⚠️ Este item é de outra classe ('+it.className+'). Não pode equipar.');return}
    const old=h.equipment[it.slot];
    h.equipment[it.slot]=it;
    h.inventory.splice(invIdx,1);
    if(old)h.inventory.push(old);
    toast('✅ Equipado: '+it.name);closePanel();openInventory();saveHero();
  });
  d.querySelector('#cmp-sell').addEventListener('click',()=>{
    const v=Math.max(10,(it.power||1)*5);
    h.gold=(h.gold||0)+v;h.inventory.splice(invIdx,1);
    toast('💰 Vendido por '+fmtGold(v)+' ouro');closePanel();openInventory();updateHUD();saveHero();
  });
  d.querySelector('#cmp-store').addEventListener('click',async()=>{
    const city=S.location==='luar'?'luar':'central';
    const st=h.storage[city]=h.storage[city]||[];
    if(st.length>=30){toast('⚠️ Baú cheio (30 espaços).');return}
    st.push(it);h.inventory.splice(invIdx,1);
    apiSafe('/api/storage/deposit',{method:'POST',body:{itemId:it.id,city}});
    toast('📦 Guardado no baú da '+(city==='luar'?'Cidade Luar':'Cidade Central'));closePanel();openInventory();saveHero();
  });
}

/* ---------------- Asas ---------------- */
function openWings(){
  const h=S.hero;
  const locked=(h.ascensions||0)<7&&!h.wing;
  let html=panelHead('🪽 Asas')+'<div class="panel-body">';
  if(locked)html+='<p class="muted">🔒 As asas desbloqueiam com 7 ascensões. Fale com Luna na 🌙 Cidade Luar para criar.</p>';
  html+=WINGS.map(w=>{
    const owned=(h.wingLevels&&h.wingLevels[w.key])||h.wing===w.key;
    const equipped=h.wing===w.key;
    const mats=Object.entries(w.mats||{}).map(([k,need])=>{
      const have=(h.materials&&h.materials[k])||0;
      return '<span class="'+(have>=need?'have':'lack')+'">'+matName(k)+' '+have+'/'+need+'</span>';
    }).join(' · ');
    const lvl=(h.wingLevels&&h.wingLevels[w.key])||0;
    return '<div class="wing-card"><canvas data-wing="'+w.key+'"></canvas><div class="info">'
      +'<div class="wname" style="color:'+RARITY_COLOR[w.rarity]+'">'+w.name+(equipped?' ✅':'')+'</div>'
      +'<div class="wstats">Nível '+(lvl||1)+'+ · sucesso '+w.chance+'%<br>Dano '+w.stats.dano+' · Vida '+w.stats.vida+' · Mana '+w.stats.mana+'<br>Defesa '+w.stats.def+' · Vel. '+w.stats.vel+'</div>'
      +(mats?'<div class="wmats">'+mats+'</div>':'<div class="wmats">Comprada com 💎</div>')
      +'</div><div class="side">'
      +(equipped?'<button class="btn-dark" disabled>Equipada</button>'
        :owned?'<button class="btn-gold" data-equip="'+w.key+'">Equipar</button>'
        :w.buy?'<button class="btn-gold" data-buy="'+w.key+'">Comprar '+fmtNum(w.buy)+' 💎</button>'
        :'<button class="btn-gold" data-create="'+w.key+'">Criar Asa…</button>')
      +(owned?'<button class="btn-dark" data-upwing="'+w.key+'" style="margin-top:4px">⬆️ Melhorar</button>':'')
      +'</div></div>';
  }).join('')+'</div>';
  const d=openPanel(html,true);
  d.querySelectorAll('canvas[data-wing]').forEach(cv2=>{
    const x=cv2.getContext('2d');cv2.width=86;cv2.height=86;
    x.save();x.translate(43,46);x.scale(0.9,0.9);drawWing(x,0,0,1,'down',cv2.dataset.wing,0.5,0);x.restore();
  });
  d.querySelectorAll('[data-upwing]').forEach(b=>b.addEventListener('click',async()=>{
    const key=b.dataset.upwing;
    const cost=Math.floor(500*Math.pow(1.5,(S.hero.wingLevels[key]||1)));
    if((S.hero.gold||0)<cost){toast('⚠️ Melhorar a asa custa '+fmtGold(cost)+' ouro.');return}
    emit('upgradeWing',{key});
    S.hero.gold-=cost;S.hero.wingLevels[key]=(S.hero.wingLevels[key]||1)+1;
    toast('🪽 Asa melhorada para Nv '+S.hero.wingLevels[key]+'!');closePanel();openWings();updateHUD();saveHero();
  }));
  d.querySelectorAll('[data-equip]').forEach(b=>b.addEventListener('click',async()=>{
    const key=b.dataset.key;S.hero.wing=key;
    apiSafe('/api/wings/equip',{method:'POST',body:{key}});
    emit('equipWing',{key});
    toast('🪽 Asa equipada: '+(WINGS.find(w=>w.key===key)||{}).name);
    closePanel();openWings();updateHUD();saveHero();
  }));
  d.querySelectorAll('[data-buy]').forEach(b=>b.addEventListener('click',async()=>{
    const w=WINGS.find(w=>w.key===b.dataset.buy);
    if((S.hero.diamonds||0)<w.buy){toast('⚠️ Faltam 💎. Compre na Loja de Diamante.');return}
    const r=await apiSafe('/api/wings/buy',{method:'POST',body:{key:w.key}});
    S.hero.diamonds-=w.buy;S.hero.wingLevels=S.hero.wingLevels||{};S.hero.wingLevels[w.key]=1;S.hero.wing=w.key;
    toast('✅ '+w.name+' comprada e equipada!');closePanel();openWings();updateHUD();saveHero();
  }));
  d.querySelectorAll('[data-create]').forEach(b=>b.addEventListener('click',async()=>{
    const w=WINGS.find(w=>w.key===b.dataset.create);
    const missing=Object.entries(w.mats).filter(([k,need])=>((S.hero.materials||{})[k]||0)<need);
    if(missing.length){toast('⚠️ Faltam materiais: '+missing.map(([k,need])=>matName(k)+' ('+((S.hero.materials||{})[k]||0)+'/'+need+')').join(', '));return}
    if(Math.random()*100>w.chance){toast('💥 A criação falhou... tente de novo.');return}
    const r=await apiSafe('/api/wings/create',{method:'POST',body:{key:w.key}});
    Object.entries(w.mats).forEach(([k,need])=>{S.hero.materials[k]-=need});
    S.hero.wingLevels=S.hero.wingLevels||{};S.hero.wingLevels[w.key]=1;S.hero.wing=w.key;
    emit('createWing',{key:w.key});
    toast('✨ '+w.name+' criada e equipada!');closePanel();openWings();updateHUD();saveHero();
  }));
}
function matName(k){return {pena:'Pena',nucleo:'Núcleo',chaos:'Chaos',essencia:'Essência',joia:'Joia',artefato:'Artefato'}[k]||k}

/* ---------------- Loja de Diamante ---------------- */
function openShop(){
  const h=S.hero;
  let html=panelHead('Loja de Diamante')+'<div class="panel-body">'
    +'<p style="text-align:center">💎 Seus diamantes: <b style="color:#9fd4ff">'+fmtNum(h.diamonds||0)+'</b></p>'
    +'<h4 style="color:#f5c542;margin:8px 0">💎 Pacotes por ouro</h4>'
    +GOLD_PACKS.map(p=>'<div class="shop-pack"><span class="dia">💎</span><div><b>'+p.dia+' 💎</b><div class="sub">por 🪙 '+fmtGold(p.gold)+' ouro</div></div><button class="btn-gold" data-goldpack="'+p.id+'">Comprar</button></div>').join('')
    +'<h4 style="color:#f5c542;margin:12px 0 8px">👑 VIP</h4>'
    +VIP_TIERS.map(v=>'<div class="shop-pack"><span class="dia">'+(v.tier==='esmeralda'?'💚':'👑')+'</span><div><b>'+v.name+' · '+v.days+' dias</b><div class="sub">+'+v.bonus.gold+'% ouro · +'+v.bonus.xp+'% XP · +'+v.bonus.drop+'% drop</div></div><button class="btn-gold" data-vip="'+v.tier+'">'+v.price+' 💎</button></div>').join('')
    +'<h4 style="color:#f5c542;margin:12px 0 8px">🪓 Ferramentas</h4>'
    +'<div class="shop-pack"><span class="dia">🪓</span><div><b>Machado Comum</b><div class="sub">Para a Torre dos Recursos — Corte</div></div><button class="btn-gold" data-tool="machado">10 💎</button></div>'
    +'<div class="shop-pack"><span class="dia">⛏️</span><div><b>Picareta Comum</b><div class="sub">Para a Torre dos Recursos — Mineração</div></div><button class="btn-gold" data-tool="picareta">10 💎</button></div>'
    +'<h4 style="color:#f5c542;margin:12px 0 8px">💳 Pacotes Pix (R$)</h4>'
    +PIX_PACKS.map(p=>'<div class="shop-pack"><span class="dia">💎</span><div><b>'+p.dia+' 💎</b><div class="sub">R$ '+p.brl+(p.tag?' · '+p.tag:'')+'</div></div><button class="btn-gold" data-pix="'+p.id+'">Comprar</button></div>').join('')
    +'</div>';
  const d=openPanel(html);
  d.querySelectorAll('[data-goldpack]').forEach(b=>b.addEventListener('click',async()=>{
    const p=GOLD_PACKS.find(x=>x.id===b.dataset.goldpack);
    if((S.hero.gold||0)<p.gold){toast('⚠️ Ouro insuficiente.');return}
    await apiSafe('/api/shop/buy-diamonds',{method:'POST',body:{packId:p.id}});
    S.hero.gold-=p.gold;S.hero.diamonds=(S.hero.diamonds||0)+p.dia;
    toast('✅ +'+p.dia+' 💎');closePanel();openShop();updateHUD();saveHero();
  }));
  d.querySelectorAll('[data-vip]').forEach(b=>b.addEventListener('click',async()=>{
    const v=VIP_TIERS.find(x=>x.tier===b.dataset.vip);
    if((S.hero.diamonds||0)<v.price){toast('⚠️ Faltam 💎 para o '+v.name+'.');return}
    await apiSafe('/api/shop/buy-vip',{method:'POST',body:{tier:v.tier}});
    S.hero.diamonds-=v.price;
    const now=Date.now();
    const cur=S.hero.vip&&S.hero.vip.tier===v.tier?S.hero.vip.expiresAt:now;
    S.hero.vip={tier:v.tier,expiresAt:Math.max(now,cur||0)+v.days*86400000};
    toast('👑 '+v.name+' ativado por '+v.days+' dias!');closePanel();openVip();updateHUD();saveHero();
  }));
  d.querySelectorAll('[data-tool]').forEach(b=>b.addEventListener('click',async()=>{
    const tool=b.dataset.tool;
    if((S.hero.diamonds||0)<10){toast('⚠️ Faltam 💎.');return}
    const t=S.hero.tools[tool];
    if(t&&t.rarity){toast('Você já tem o '+(tool==='machado'?'Machado':'Picareta')+' Comum.');return}
    await apiSafe('/api/shop/buy-tool',{method:'POST',body:{tool}});
    S.hero.diamonds-=10;S.hero.tools[tool]={level:1,xp:0,rarity:1};
    toast('✅ '+(tool==='machado'?'🪓 Machado':'⛏️ Picareta')+' Comum comprado!');closePanel();openShop();updateHUD();saveHero();
  }));
  d.querySelectorAll('[data-pix]').forEach(b=>b.addEventListener('click',()=>openPixPanel(b.dataset.pix)));
}
function openPixPanel(packId){
  const p=PIX_PACKS.find(x=>x.id===packId);if(!p)return;
  const html=panelHead('💳 Pagamento Pix')+'<div class="panel-body">'
    +'<p style="text-align:center"><b>'+p.dia+' 💎</b> — R$ '+p.brl+'</p>'
    +'<div class="qr-box"><div class="qr">📷</div><p>QR Code Pix do ADM</p><p style="font-size:11px">Escaneie o QR ou copie o código abaixo e pague o valor exato.</p><p id="pix-code" style="font-size:12px">00020126580014BR.GOV.BCB.PIX0136'+'torre-dos-mil-andares-pix'+'520400005303986540'+p.brl.replace(',','.')+'5802BR5913A TORRE DOS MIL6008BRASILIA62070503***6304</p>'
    +'<button class="btn-dark" id="pix-copy">📋 Copiar código Pix</button></div>'
    +'<div class="btn-row"><button class="btn-gold" id="pix-paid">Já paguei — avisar o ADM no chat</button></div>'
    +'<p class="muted" style="text-align:center">O ADM confere o pagamento e entrega os 💎 manualmente.</p></div>';
  const d=openPanel(html);
  d.querySelector('#pix-copy').addEventListener('click',()=>{
    const code=d.querySelector('#pix-code').textContent;
    if(navigator.clipboard)navigator.clipboard.writeText(code).then(()=>toast('📋 Código Pix copiado!')).catch(()=>toast('Copie o código manualmente.'));
    else toast('Copie o código manualmente.');
  });
  d.querySelector('#pix-paid').addEventListener('click',async()=>{
    const st=await apiSafe('/api/pix/status');
    if(st&&st.configured){await apiSafe('/api/pix/create',{method:'POST',body:{packId}})}
    await apiSafe('/api/pix/paid-notify',{method:'POST',body:{id:packId}});
    sendChat('global','💳 Já paguei o Pix de '+p.dia+' 💎 (R$ '+p.brl+') — ADM, confere aí! 🙏');
    toast('✅ ADM avisado no chat! Aguarde a entrega dos 💎.');
    closePanel();
  });
}

/* ---------------- Meu VIP ---------------- */
function openVip(){
  const h=S.hero;const vip=h.vip;
  const left=vip?fmtTime(vip.expiresAt-Date.now()):null;
  const tier=vip?VIP_TIERS.find(v=>v.tier===vip.tier):null;
  const html=panelHead('👑 Meu VIP')+'<div class="panel-body" style="text-align:center">'
    +(vip?'<div style="font-size:52px">'+(vip.tier==='esmeralda'?'💚':'👑')+'</div>'
      +'<h3 style="color:'+(tier?tier.color:'#ffd700')+';margin:4px 0">'+tier.name+'</h3>'
      +'<p>Tempo restante: <b>'+left+'</b></p>'
      +'<p class="muted">Expira em: '+new Date(vip.expiresAt).toLocaleDateString('pt-BR')+'</p>'
      +'<p>✅ +'+tier.bonus.gold+'% ouro · +'+tier.bonus.xp+'% XP · +'+tier.bonus.drop+'% drop</p>'
      +'<p class="muted">VIP não aumenta dano.</p>'
      +'<button class="btn-purple" id="vip-renew">Ativar VIP no Shopping</button>'
    :'<div style="font-size:52px">👑</div><h3 style="color:#9aa3c7">Sem VIP ativo</h3><p class="muted">VIP dá mais ouro, XP e drop — sem aumentar dano.</p><button class="btn-purple" id="vip-renew">Ativar VIP no Shopping</button>')
    +'</div>';
  const d=openPanel(html);
  d.querySelector('#vip-renew').addEventListener('click',()=>{closePanel();openShop()});
}

/* ---------------- Ranking ---------------- */
async function openRanking(tab){
  tab=tab||'poder';
  const tabs=[['poder','⚡ Poder'],['andar','🏯 Andar'],['guilda','🏰 Guilda'],['ascensao','✦ Ascensão']];
  let rows=[];
  const d=await apiSafe('/api/ranking?tab='+tab);
  if(d)rows=d.rows||d.ranking||d||[];
  if(!Array.isArray(rows))rows=[];
  if(!rows.length&&tab==='poder'&&S.hero)rows=[{name:heroName(S.hero),power:totalPower(S.hero),vip:S.hero.vip,floor:S.hero.floor,ascensions:S.hero.ascensions,me:true}];
  const html=panelHead('🏆 Ranking')+'<div class="panel-body">'
    +'<div class="tabs">'+tabs.map(([k,l])=>'<button data-tab="'+k+'" class="'+(k===tab?'sel':'')+'">'+l+'</button>').join('')+'</div>'
    +(rows.length?rows.slice(0,50).map((r,i)=>{
      const vip=r.vip;
      return '<div class="rank-row'+(r.me||r.name===heroName(S.hero)?' me':'')+'"><span class="pos">'+(i+1)+'º</span>'
        +(vip?'<span class="vip-badge-ico">'+(vip.tier==='esmeralda'?'💚':'👑')+'</span>':'')
        +'<span class="nm" style="'+(vip?'color:'+(vip.tier==='esmeralda'?'#2ecc71':'#ffd700')+';text-shadow:0 0 8px '+(vip.tier==='esmeralda'?'#2ecc71':'#ffd700')+';':'')+'">'+esc(r.name||r.guild||'?')+'</span>'
        +'<span class="right muted">'+(tab==='andar'?'Andar '+(r.floor||r.value||'—'):tab==='ascensao'?'✦ '+(r.ascensions||r.value||0):tab==='guilda'?'Poder '+fmtNum(r.power||r.value||0):'Poder '+fmtNum(r.power||r.value||0))+'</span></div>';
    }).join(''):'<p class="muted">Ninguém no ranking ainda.</p>')
    +'</div>';
  const p=openPanel(html);
  p.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>{closePanel();openRanking(b.dataset.tab)}));
}

/* ---------------- Guilda ---------------- */
async function openGuild(){
  const h=S.hero;
  let guilds=[];
  const d=await apiSafe('/api/guild/list');
  if(d)guilds=d.guilds||d||[];
  if(!Array.isArray(guilds))guilds=[];
  const html=panelHead('🏰 Guilda')+'<div class="panel-body">'
    +(h.guild?'<p>Você está na guilda <b style="color:#f5c542">'+esc(h.guild)+'</b></p><div class="btn-row"><button class="btn-dark" id="guild-leave">Sair da guilda</button></div>'
      +'<div class="hr"></div><label class="field-label">LEMA DA GUILDA</label><div class="row"><input id="guild-motto" class="field" style="flex:1;padding:11px" placeholder="Lema da guilda"><button class="btn-gold" id="guild-motto-btn" style="width:110px">Salvar</button></div>'
      +'<label class="field-label" style="margin-top:8px">EXPULSAR MEMBRO (líder)</label><div class="row"><input id="guild-kick" class="field" style="flex:1;padding:11px" placeholder="Nome do herói"><button class="btn-red" id="guild-kick-btn" style="width:110px">Expulsar</button></div>'
      +'<label class="field-label" style="margin-top:8px">TROCAR COM OUTRO JOGADOR</label><div class="row"><input id="trade-to" class="field" style="flex:1;padding:11px" placeholder="Nome do herói"><button class="btn-gold" id="trade-btn" style="width:110px">🤝 Trocar</button></div><div class="hr"></div>'
      :'<p class="muted">Criar guilda: Level 50 e 300k ouro (descontado). Entrar é grátis.</p><div class="row"><input id="guild-name" class="field" style="flex:1;padding:11px" placeholder="Nome da guilda"><button class="btn-gold" id="guild-create" style="width:130px">Criar</button></div><div class="hr"></div>')
    +(guilds.length?guilds.map(g=>'<div class="list-item"><span style="font-size:24px">🏰</span><div><b>'+esc(g.name||g)+'</b><div class="sub">'+(g.members||0)+' membros · Poder '+fmtNum(g.power||0)+'</div></div><button class="btn-gold right" data-join="'+esc(g.name||g)+'" style="margin-left:auto;padding:8px 12px">Entrar</button></div>').join(''):'<p class="muted">Nenhuma guilda criada ainda no servidor.</p>')
    +'</div>';
  const p=openPanel(html);
  const create=p.querySelector('#guild-create');
  if(create)create.addEventListener('click',async()=>{
    const name=p.querySelector('#guild-name').value.trim();
    if(!name){toast('Digite o nome da guilda.');return}
    if((h.level||1)<50){toast('⚠️ Criar guilda precisa de Level 50.');return}
    if((h.gold||0)<300000){toast('⚠️ Criar guilda custa 300k ouro.');return}
    const r=await apiSafe('/api/guild/create',{method:'POST',body:{name}});
    h.gold-=300000;h.guild=name;
    toast('🏰 Guilda "'+name+'" criada!');closePanel();openGuild();updateHUD();saveHero();
  });
  const leave=p.querySelector('#guild-leave');
  if(leave)leave.addEventListener('click',async()=>{await apiSafe('/api/guild/leave',{method:'POST',body:{}});h.guild=null;toast('Você saiu da guilda.');closePanel();openGuild();saveHero()});
  const mottoBtn=p.querySelector('#guild-motto-btn');
  if(mottoBtn)mottoBtn.addEventListener('click',async()=>{
    const motto=p.querySelector('#guild-motto').value.trim();
    await apiSafe('/api/guild/motto',{method:'POST',body:{motto}});
    toast('🏰 Lema da guilda salvo!');
  });
  const kickBtn=p.querySelector('#guild-kick-btn');
  if(kickBtn)kickBtn.addEventListener('click',async()=>{
    const member=p.querySelector('#guild-kick').value.trim();if(!member)return;
    await apiSafe('/api/guild/kick',{method:'POST',body:{member}});
    toast('🏰 '+member+' foi expulso da guilda.');
  });
  const tradeBtn=p.querySelector('#trade-btn');
  if(tradeBtn)tradeBtn.addEventListener('click',()=>requestTrade(p.querySelector('#trade-to').value.trim()));
  p.querySelectorAll('[data-join]').forEach(b=>b.addEventListener('click',async()=>{
    await apiSafe('/api/guild/join',{method:'POST',body:{name:b.dataset.join}});
    h.guild=b.dataset.join;toast('🏰 Você entrou na guilda '+b.dataset.join+'!');closePanel();openGuild();saveHero();
  }));
}

/* ---------------- Títulos ---------------- */
function openTitles(){
  const h=S.hero;
  const cur=equippedTitle(h);
  const html=panelHead('🏅 Títulos')+'<div class="panel-body">'
    +'<div class="tabs"><button data-t="auto" class="'+(h.titleChoice==='auto'?'sel':'')+'">Automático (maior)</button><button data-t="none" class="'+(h.titleChoice==='none'?'sel':'')+'">Sem título</button></div>'
    +TITLES.map((ti,i)=>{
      const unlocked=(h.floor||1)>=(i+1)*25||(h.titles||[]).includes(ti);
      const floorNeed=(i+1)*25;
      return '<div class="title-row'+(unlocked?'':' locked')+'"><span style="font-size:18px">'+(unlocked?'🏅':'🔒')+'</span><div><b style="color:'+(unlocked?'#ffd700':'#9aa3c7')+'">'+ti+'</b><div class="sub">'+(unlocked?'Desbloqueado':'Falta o andar '+floorNeed)+'</div></div>'
        +(unlocked?'<button class="btn-gold right" data-equip-title="'+esc(ti)+'" style="margin-left:auto;padding:7px 12px">'+(cur===ti?'Equipado':'Equipar')+'</button>':'')+'</div>';
    }).join('')+'</div>';
  const p=openPanel(html);
  p.querySelectorAll('[data-t]').forEach(b=>b.addEventListener('click',async()=>{
    h.titleChoice=b.dataset.t;
    await apiSafe('/api/titles/equip',{method:'POST',body:{title:b.dataset.t==='none'?null:b.dataset.t}});
    toast(b.dataset.t==='auto'?'Título automático ativado.':'Título removido.');closePanel();openTitles();saveHero();
  }));
  p.querySelectorAll('[data-equip-title]').forEach(b=>b.addEventListener('click',async()=>{
    h.titleChoice=b.dataset.equipTitle;
    await apiSafe('/api/titles/equip',{method:'POST',body:{title:b.dataset.equipTitle}});
    toast('🏅 Título equipado: '+b.dataset.equipTitle);closePanel();openTitles();saveHero();
  }));
}

/* ---------------- Missões ---------------- */
function openQuests(){
  const h=S.hero;
  const quests=[
    {name:'Primeiros passos',desc:'Chegue ao andar 5',done:(h.floor||1)>=5},
    {name:'Caçador de boss',desc:'Derrote o boss do andar 5',done:(h.floor||1)>=6},
    {name:'Explorador',desc:'Chegue ao andar 25',done:(h.floor||1)>=25},
    {name:'Forjador',desc:'Alcance o andar 55 e desbloqueie a Forja',done:(h.floor||1)>=55},
    {name:'Cidade Luar',desc:'Alcance o andar 100',done:(h.floor||1)>=100},
    {name:'Ascensão',desc:'Alcance o level 200 e fale com Seraphina',done:(h.ascensions||0)>=1},
    {name:'Mestre da Torre',desc:'Chegue ao andar 500',done:(h.floor||1)>=500},
    {name:'Deus da Torre',desc:'Chegue ao andar 1000',done:(h.floor||1)>=1000}
  ];
  const html=panelHead('📜 Missões')+'<div class="panel-body">'
    +'<p class="muted">Fale com a Sábia Elenor na cidade para novas missões. O "!" só aparece nela.</p>'
    +quests.map(q=>'<div class="list-item"><span style="font-size:22px">'+(q.done?'✅':'📜')+'</span><div><b>'+q.name+'</b><div class="sub">'+q.desc+'</div></div><span class="right">'+(q.done?'Feita':'Em aberto')+'</span></div>').join('')
    +'</div>';
  openPanel(html);
}

/* ---------------- Runas / Pet / Forja / Zodíaco ---------------- */
function openRunes(){
  const h=S.hero;
  if((h.ascensions||0)<2){toast('🔒 Runas desbloqueiam com 2 ascensões.');return}
  const html=panelHead('💠 Runas',true)+'<div class="panel-body"><p class="muted">Forje e melhore runas com ouro e pedras. Até 3 equipadas. Bosses têm 0,8% de chance de dropar uma runa.</p>'
    +RUNE_NAMES.map(r=>{
      const lvl=(h.runes&&h.runes[r])||0;
      const cost=Math.floor(500*Math.pow(1.5,lvl));
      return '<div class="skill-row"><span class="ic">💠</span><div class="nm"><b>Runa de '+r+'</b><small>Nível '+lvl+' · forjar/melhorar com ouro</small></div><span class="cost">🪙 '+fmtGold(cost)+'</span><button class="upgrade-btn" data-rune="'+r+'">Melhorar</button></div>';
    }).join('')+'</div>';
  const d=openPanel(html);
  d.querySelectorAll('[data-rune]').forEach(b=>b.addEventListener('click',()=>{
    const r=b.dataset.rune;const lvl=(S.hero.runes[r]||0);
    const cost=Math.floor(500*Math.pow(1.5,lvl));
    if((S.hero.gold||0)<cost){toast('⚠️ Ouro insuficiente.');return}
    S.hero.gold-=cost;S.hero.runes[r]=lvl+1;
    toast('💠 Runa de '+r+' Nv '+(lvl+1));closePanel();openRunes();updateHUD();saveHero();
  }));
}
function openPet(){
  const h=S.hero;
  if((h.ascensions||0)<4){toast('🔒 Pet desbloqueia com 4 ascensões.');return}
  const html=panelHead('🐾 Pets')+'<div class="panel-body">'
    +'<p class="muted">Pets comprados bebês, sobem até Nv 10 e evoluem com o Mestre das Feras na Cidade Luar (Dragão Bebê vira Dragão, maior, com aura e +60% força, até Nv 20).</p>'
    +(h.pet?'<p>Seu pet: <b>'+esc(h.pet)+'</b></p>':'<p class="muted">Você não tem pet ainda.</p>')
    +PETS.map(p=>'<div class="shop-pack"><span class="dia">🐾</span><div><b>'+p+'</b><div class="sub">Bebê · evolui até Nv 20</div></div><button class="btn-gold" data-pet="'+p+'">Adotar</button></div>').join('')
    +'<h4 style="color:#f5c542;margin:12px 0 8px">🪓 Pets de recurso (só ajudam na coleta)</h4>'
    +RES_PETS.map(p=>'<div class="shop-pack"><span class="dia">🐾</span><div><b>'+p.name+'</b><div class="sub">+'+p.bonus+'% XP da ferramenta</div></div><button class="btn-gold" data-respet="'+p.rarity+'">'+fmtNum(p.price)+' 💎</button></div>').join('')
    +'</div>';
  const d=openPanel(html);
  d.querySelectorAll('[data-pet]').forEach(b=>b.addEventListener('click',()=>{
    S.hero.pet=b.dataset.pet;toast('🐾 Você adotou '+b.dataset.pet+'!');closePanel();openPet();saveHero();
  }));
  d.querySelectorAll('[data-respet]').forEach(b=>b.addEventListener('click',async()=>{
    const p=RES_PETS.find(x=>x.rarity===+b.dataset.respet);
    if((S.hero.diamonds||0)<p.price){toast('⚠️ Faltam 💎.');return}
    await apiSafe('/api/resource/adopt-pet',{method:'POST',body:{path:'corte',rarity:p.rarity}});
    S.hero.diamonds-=p.price;toast('🐾 Pet de recurso adotado: '+p.name);closePanel();openPet();updateHUD();saveHero();
  }));
}
function openForge(){
  const h=S.hero;
  const html=panelHead('🔨 Forja',true)+'<div class="panel-body">'
    +((h.floor||1)<55?'<p class="muted">🔒 A forja de equipamentos desbloqueia no andar 55. A Forja de Ferramentas já funciona.</p>':'<p>🔨 Forja de equipamentos (Heitor) — cria itens a partir de Raro.</p>')
    +'<h4 style="color:#f5c542">🔧 Forja de Ferramentas</h4>'
    +['machado','picareta'].map(tool=>{
      const t=h.tools[tool]||{level:1,xp:0,rarity:1};
      const next=Math.min(6,(t.rarity||1)+1);
      const costs={2:{res:30,gold:1000},3:{res:40,gold:5000},4:{res:40,gold:15000},5:{res:40,gold:50000},6:{res:40,gold:150000}};
      const c=costs[next];
      return '<div class="skill-row"><span class="ic">'+(tool==='machado'?'🪓':'⛏️')+'</span><div class="nm"><b>'+(tool==='machado'?'Machado':'Picareta')+' '+RARITY[t.rarity||1]+'</b><small>Nv '+(t.level||1)+' · XP '+(t.xp||0)+'/'+((t.level||1)*10)+'</small></div>'
        +(next<=6&&c?'<button class="upgrade-btn" data-uptool="'+tool+'">↑ '+RARITY[next]+' · 🪙 '+fmtGold(c.gold)+'</button>':'<span class="muted">Mítico máx.</span>')+'</div>';
    }).join('')
    +'<p class="muted">Ferramenta mais rara coleta mais rápido e tem chance de +1 recurso (10% a 75%).</p>'
    +'<h4 style="color:#f5c542">✨ Fortalecimento (andar 30+)</h4>'
    +((h.floor||1)<30?'<p class="muted">🔒 Fortalecer itens até +15 desbloqueia no andar 30.</p>'
      :Object.entries(h.equipment).filter(([,it])=>it).map(([slot,it])=>{
        const cost=Math.floor(200*Math.pow(1.6,it.plus||0));
        return '<div class="skill-row"><span class="ic">'+itemEmoji(it)+'</span><div class="nm"><b>'+esc(it.name)+'</b><small>+'+(it.plus||0)+' / 15</small></div><span class="cost">🪙 '+fmtGold(cost)+'</span><button class="upgrade-btn" data-fort="'+slot+'">+1</button></div>';
      }).join('')||'<p class="muted">Nenhum item equipado.</p>')
    +'</div>';
  const d=openPanel(html);
  d.querySelectorAll('[data-uptool]').forEach(b=>b.addEventListener('click',async()=>{
    const tool=b.dataset.uptool;const t=S.hero.tools[tool];
    const next=(t.rarity||1)+1;
    const costs={2:{res:30,gold:1000},3:{res:40,gold:5000},4:{res:40,gold:15000},5:{res:40,gold:50000},6:{res:40,gold:150000}};
    const c=costs[next];
    if((S.hero.gold||0)<c.gold){toast('⚠️ Ouro insuficiente.');return}
    await apiSafe('/api/resource/upgrade-tool',{method:'POST',body:{tool}});
    S.hero.gold-=c.gold;t.rarity=next;
    toast('🔧 Ferramenta virou '+RARITY[next]+'!');closePanel();openForge();updateHUD();saveHero();
  }));
  d.querySelectorAll('[data-fort]').forEach(b=>b.addEventListener('click',()=>{
    const slot=b.dataset.fort;const it=S.hero.equipment[slot];
    if(!it||(it.plus||0)>=15)return;
    const cost=Math.floor(200*Math.pow(1.6,it.plus||0));
    if((S.hero.gold||0)<cost){toast('⚠️ Ouro insuficiente.');return}
    S.hero.gold-=cost;it.plus=(it.plus||0)+1;
    toast('✨ '+it.name+' agora +'+it.plus);closePanel();openForge();updateHUD();saveHero();
  }));
}
function openZodiac(){
  const h=S.hero;
  if((h.ascensions||0)<6){toast('🔒 Zodíaco desbloqueia com 6 ascensões. 1 ponto por ascensão depois disso.');return}
  const pts=Object.values(h.zodiac||{}).reduce((a,b)=>a+b,0);
  const total=Math.max(0,(h.ascensions||0)-5);
  const left=total-pts;
  const html=panelHead('✦ Zodíaco')+'<div class="panel-body"><p>Pontos disponíveis: <b style="color:#f5c542">'+left+'</b> (1 por ascensão após desbloquear)</p><div class="zod-grid">'
    +ZODIAC.map(z=>{
      const p=(h.zodiac&&h.zodiac[z])||0;
      return '<div class="zod-card"><b>✦ '+z+'</b><small>Bônus de poder</small><div class="pts">'+p+' pts</div><button class="btn-gold" data-zod="'+z+'" style="margin-top:6px;padding:7px">+1 ponto</button></div>';
    }).join('')+'</div></div>';
  const d=openPanel(html);
  d.querySelectorAll('[data-zod]').forEach(b=>b.addEventListener('click',()=>{
    const z=b.dataset.zod;
    const pts2=Object.values(S.hero.zodiac||{}).reduce((a,b)=>a+b,0);
    const total2=Math.max(0,(S.hero.ascensions||0)-5);
    if(pts2>=total2){toast('⚠️ Sem pontos de zodíaco. Ascenda para ganhar mais.');return}
    S.hero.zodiac[z]=(S.hero.zodiac[z]||0)+1;
    toast('✦ +1 ponto em '+z);closePanel();openZodiac();saveHero();
  }));
}

/* ---------------- Torre dos Recursos ---------------- */
function openRecursos(){
  const h=S.hero;
  const toolRow=(path)=>{
    const t=path==='corte'?h.tools.machado:h.tools.picareta;
    const name=path==='corte'?'🪓 Machado':'⛏️ Picareta';
    return '<div class="skill-row"><span class="ic">'+(path==='corte'?'🪓':'⛏️')+'</span><div class="nm"><b>'+name+' '+(t&&t.rarity?RARITY[t.rarity]:'—')+'</b><small>Nv '+(t?t.level:1)+' · XP '+(t?t.xp:0)+'/'+((t?t.level:1)*10)+'</small></div></div>';
  };
  const floors=(path)=>{
    const t=path==='corte'?h.tools.machado:h.tools.picareta;
    const lvl=t?t.level:1;
    return '<div class="floors-grid">'+[1,2,3,4,5,6].map(f=>{
      const need=TOOL_FLOORS[f-1].lvl;
      const ok=lvl>=need&&(t&&t.rarity);
      return '<button class="floor-btn'+(ok?'':' locked')+'" data-resfloor="'+path+':'+f+'">'+RARITY[f-1]+'<br><small>Nv '+need+'</small></button>';
    }).join('')+'</div>';
  };
  const resList=Object.entries(h.resources||{}).map(([k,v])=>'<div class="list-item"><span style="font-size:20px">📦</span><div><b>'+esc(k)+'</b></div><span class="right">x'+v+'</span></div>').join('')||'<p class="muted">Nenhum recurso coletado ainda.</p>';
  const html=panelHead('🪓⛏️ Torre dos Recursos')+'<div class="panel-body">'
    +'<div class="tabs"><button data-restab="corte" class="sel">🪓 Corte</button><button data-restab="mineracao">⛏️ Mineração</button></div>'
    +'<div id="res-path-corte">'+toolRow('corte')+floors('corte')+'</div>'
    +'<div id="res-path-mineracao" class="hidden">'+toolRow('mineracao')+floors('mineracao')+'</div>'
    +'<div class="hr"></div><h4 style="color:#f5c542">📦 Recursos</h4>'+resList
    +'<div class="hr"></div><p class="muted">🎣 Pesca · Em breve</p></div>';
  const d=openPanel(html);
  d.querySelectorAll('[data-restab]').forEach(b=>b.addEventListener('click',()=>{
    d.querySelectorAll('[data-restab]').forEach(x=>x.classList.remove('sel'));b.classList.add('sel');
    d.querySelector('#res-path-corte').classList.toggle('hidden',b.dataset.restab!=='corte');
    d.querySelector('#res-path-mineracao').classList.toggle('hidden',b.dataset.restab!=='mineracao');
  }));
  d.querySelectorAll('[data-resfloor]').forEach(b=>b.addEventListener('click',()=>{
    if(b.classList.contains('locked')){toast('🔒 Porta trancada — suba o nível da ferramenta.');return}
    const [path,f]=b.dataset.resfloor.split(':');
    closePanel();enterRecurso(path,+f);
    toast('Entrando na Torre dos Recursos — '+(path==='corte'?'🪓 Corte':'⛏️ Mineração')+' andar '+f);
  }));
}

/* ---------------- Baú da cidade ---------------- */
function openStorage(city){
  const h=S.hero;city=city||'central';
  const st=(h.storage&&h.storage[city])||[];
  const html=panelHead('📦 Baú da '+(city==='luar'?'Cidade Luar':'Cidade Central')+' ('+st.length+'/30)')+'<div class="panel-body"><div class="grid">'
    +Array.from({length:30},(_,i)=>{
      const it=st[i];
      return '<div class="slot" data-store="'+i+'">'+(it?'<canvas data-item="'+it.id+'"></canvas>':'')+'</div>';
    }).join('')
    +'</div><p class="muted">Toque num item para retirar. Itens guardados ficam salvos no servidor.</p></div>';
  const d=openPanel(html);
  d.querySelectorAll('canvas[data-item]').forEach(cv2=>{
    const it=st.find(i=>i.id===cv2.dataset.item);if(it)drawItemIcon(cv2,it);
  });
  d.querySelectorAll('[data-store]').forEach(s=>s.addEventListener('click',async()=>{
    const it=st[+s.dataset.store];if(!it)return;
    st.splice(+s.dataset.store,1);
    h.inventory.push(it);
    await apiSafe('/api/storage/withdraw',{method:'POST',body:{itemId:it.id,city}});
    toast('📦 Retirado: '+it.name);closePanel();openStorage(city);saveHero();
  }));
}

/* ---------------- ADM ---------------- */
function openAdm(){
  if(!isAdmin()){toast('⛔ Só o ADM pode abrir este painel.');return}
  const h=S.hero;
  let tab=S.panelData.admTab||'dar';
  const html=panelHead('👑 ADM')+'<div class="panel-body">'
    +'<div class="adm-tabs">'
    +'<button data-admtab="dar" class="'+(tab==='dar'?'sel':'')+'">🎁 Dar para outros</button>'
    +'<button data-admtab="mim" class="'+(tab==='mim'?'sel':'')+'">👑 Para mim</button>'
    +'<button data-admtab="criar" class="'+(tab==='criar'?'sel':'')+'">🛠️ Criar</button>'
    +'<button data-admtab="andar" class="'+(tab==='andar'?'sel':'')+'">🗼 Andar</button></div>'
    +'<div id="adm-body"></div></div>';
  const d=openPanel(html);
  d.querySelectorAll('[data-admtab]').forEach(b=>b.addEventListener('click',()=>{S.panelData.admTab=b.dataset.admtab;closePanel();openAdm()}));
  const body=d.querySelector('#adm-body');
  const targetInput='<label class="field-label">HERÓI (alvo)</label><div class="field"><span class="field-ico">🧍</span><input id="adm-target" placeholder="nome do herói"></div>';
  const amountInput='<label class="field-label">QUANTIDADE</label><div class="field"><span class="field-ico">#️⃣</span><input id="adm-amount" type="number" value="1000"></div>';
  const cmd=(command,args)=>{
    emit('admin',Object.assign({command},args||{}));
    apiSafe('/api/admin/command',{method:'POST',body:Object.assign({command},args||{})});
  };
  const applyLocal=(command,args)=>{
    // aplica no herói local quando o alvo sou eu (ou sem alvo)
    const target=(args&&args.target)||'';
    const me=!target||target.toLowerCase()===heroName(S.hero).toLowerCase();
    if(!me)return;
    const amt=+(args&&args.amount)||0;
    if(command==='giveGold')S.hero.gold=(S.hero.gold||0)+amt;
    if(command==='giveDiamonds')S.hero.diamonds=(S.hero.diamonds||0)+amt;
    if(command==='giveXp'){S.hero.xp=(S.hero.xp||0)+amt}
    if(command==='giveLevel'){S.hero.level=(S.hero.level||1)+amt}
    if(command==='giveAscension')S.hero.ascensions=(S.hero.ascensions||0)+amt;
    if(command==='giveVip'){S.hero.vip={tier:args.tier||'ouro',expiresAt:Date.now()+15*86400000}}
    if(command==='giveWing'){S.hero.wingLevels=S.hero.wingLevels||{};S.hero.wingLevels[args.key]=1;S.hero.wing=args.key}
    if(command==='giveMaterial'){S.hero.materials[args.mat]=(S.hero.materials[args.mat]||0)+amt}
    if(command==='unlockFloors'){S.hero.floor=Math.max(S.hero.floor||1,amt)}
    updateHUD();
  };
  if(tab==='dar'){
    body.innerHTML=targetInput+amountInput
      +'<div class="adm-grid" style="margin-top:10px">'
      +'<button class="btn-dark" data-c="giveGold">🪙 Dar ouro</button><button class="btn-dark" data-c="giveDiamonds">💎 Dar diamantes</button>'
      +'<button class="btn-dark" data-c="giveXp">✨ Dar XP</button><button class="btn-dark" data-c="giveLevel">⬆️ Dar levels</button>'
      +'<button class="btn-dark" data-c="giveAscension">✦ Dar ascensões</button><button class="btn-dark" data-c="giveVip">👑 Dar VIP Ouro</button>'
      +'<button class="btn-dark" data-c="removeGold">🪙 Remover ouro</button><button class="btn-dark" data-c="removeDiamonds">💎 Remover diamantes</button>'
      +'</div><div class="hr"></div><label class="field-label">BANIR CONTA</label><div class="row"><input id="adm-ban" class="field" style="flex:1;padding:11px" placeholder="login da conta"><button class="btn-red" id="adm-ban-btn" style="width:120px">Banir</button></div>';
    body.querySelectorAll('[data-c]').forEach(b=>b.addEventListener('click',()=>{
      const target=body.querySelector('#adm-target').value.trim();
      const amt=+body.querySelector('#adm-amount').value||0;
      if(!target){toast('Digite o herói alvo.');return}
      cmd(b.dataset.c,{target,amount:amt});applyLocal(b.dataset.c,{target,amount:amt});
      toast('👑 ADM: '+b.dataset.c+' → '+target);
    }));
    body.querySelector('#adm-ban-btn').addEventListener('click',()=>{
      const login=body.querySelector('#adm-ban').value.trim();if(!login)return;
      cmd('banAccount',{login});toast('⛔ Conta '+login+' banida.');
    });
  }else if(tab==='mim'){
    body.innerHTML=amountInput
      +'<div class="adm-grid" style="margin-top:10px">'
      +'<button class="btn-dark" data-c="giveGold">🪙 Ouro p/ mim</button><button class="btn-dark" data-c="giveDiamonds">💎 Diamantes p/ mim</button>'
      +'<button class="btn-dark" data-c="giveXp">✨ XP p/ mim</button><button class="btn-dark" data-c="giveLevel">⬆️ Levels p/ mim</button>'
      +'<button class="btn-dark" data-c="giveAscension">✦ Ascensões p/ mim</button><button class="btn-dark" data-c="giveVip">👑 VIP Ouro p/ mim</button>'
      +'<button class="btn-dark" data-c="giveMaterial" data-mat="pena">🪶 Penas</button><button class="btn-dark" data-c="giveMaterial" data-mat="essencia">✨ Essências</button>'
      +'<button class="btn-dark" data-c="giveMaterial" data-mat="nucleo">🔮 Núcleos</button><button class="btn-dark" data-c="giveMaterial" data-mat="chaos">🔥 Chaos</button>'
      +'<button class="btn-dark" data-c="giveMaterial" data-mat="artefato">🏺 Artefatos</button><button class="btn-dark" data-c="giveMaterial" data-mat="joia">💎 Joias</button>'
      +'</div><div class="hr"></div><div class="row"><input id="adm-rename" class="field" style="flex:1;padding:11px" placeholder="Novo nome do herói"><button class="btn-gold" id="adm-rename-btn" style="width:130px">Renomear</button></div>'
      +'<div class="row" style="margin-top:8px"><select id="adm-class" class="field" style="flex:1;padding:11px">'+CLASS_ORDER.map(c=>'<option>'+c+'</option>').join('')+'</select><button class="btn-gold" id="adm-class-btn" style="width:130px">Trocar classe</button></div>';
    body.querySelectorAll('[data-c]').forEach(b=>b.addEventListener('click',()=>{
      const amt=+body.querySelector('#adm-amount').value||0;
      const args={target:heroName(S.hero),amount:amt};
      if(b.dataset.mat)args.mat=b.dataset.mat;
      cmd(b.dataset.c,args);applyLocal(b.dataset.c,args);
      toast('👑 ADM aplicado em você.');
    }));
    body.querySelector('#adm-rename-btn').addEventListener('click',()=>{
      const n=body.querySelector('#adm-rename').value.trim();if(n.length<5){toast('Nome precisa de 5 letras.');return}
      cmd('renameHero',{target:heroName(S.hero),name:n});S.hero.heroName=n;S.hero.name=n;toast('👑 Herói renomeado para '+n);updateHUD();saveHero();
    });
    body.querySelector('#adm-class-btn').addEventListener('click',()=>{
      const c=body.querySelector('#adm-class').value;
      cmd('changeClass',{target:heroName(S.hero),className:c});S.hero.className=c;toast('👑 Classe trocada para '+c);updateHUD();saveHero();
    });
  }else if(tab==='criar'){
    body.innerHTML='<label class="field-label">ASA</label><div class="row"><select id="adm-wing" class="field" style="flex:1;padding:11px">'+WINGS.map(w=>'<option value="'+w.key+'">'+w.name+'</option>').join('')+'</select><button class="btn-gold" id="adm-wing-btn" style="width:130px">Dar asa</button></div>'
      +'<div class="hr"></div><label class="field-label">EQUIPAMENTO (classe)</label><div class="row"><select id="adm-eqclass" class="field" style="flex:1;padding:11px">'+CLASS_ORDER.map(c=>'<option>'+c+'</option>').join('')+'</select><select id="adm-eqslot" class="field" style="flex:1;padding:11px">'+['Elmo','Peitoral','Calca','Bota','Luva','Arma','Escudo','Colar','Anel','Anel2'].map(s=>'<option>'+s+'</option>').join('')+'</select><select id="adm-eqrar" class="field" style="flex:1;padding:11px">'+RARITY.map((r,i)=>'<option value="'+i+'">'+r+'</option>').join('')+'</select></div>'
      +'<div class="btn-row"><button class="btn-gold" id="adm-eq-btn">Criar equipamento p/ mim</button></div>'
      +'<div class="hr"></div><button class="btn-red" id="adm-reset">🛠️ Resetar servidor</button>';
    body.querySelector('#adm-wing-btn').addEventListener('click',()=>{
      const key=body.querySelector('#adm-wing').value;
      cmd('giveWing',{target:heroName(S.hero),key});applyLocal('giveWing',{target:heroName(S.hero),key});
      toast('👑 Asa entregue: '+(WINGS.find(w=>w.key===key)||{}).name);
    });
    body.querySelector('#adm-eq-btn').addEventListener('click',()=>{
      const slot=body.querySelector('#adm-eqslot').value,rar=+body.querySelector('#adm-eqrar').value,cn=body.querySelector('#adm-eqclass').value;
      const it={id:'adm'+Date.now(),name:RARITY[rar]+' '+slot+' ADM',slot,rarity:rar,power:100+rar*50,plus:0,slots:0,className:cn};
      S.hero.inventory.push(it);
      cmd('createItem',{item:it,target:heroName(S.hero)});
      toast('🛠️ Item criado na mochila: '+it.name);
    });
    body.querySelector('#adm-reset').addEventListener('click',()=>{
      if(confirm('Resetar o servidor? Todos os heróis voltam do zero.')){cmd('resetServer',{});toast('🛠️ Servidor resetado.')}
    });
  }else{
    body.innerHTML='<label class="field-label">DESBLOQUEAR ANDARES (torre normal)</label><div class="field"><span class="field-ico">🗼</span><input id="adm-floor" type="number" value="100"></div>'
      +'<div class="btn-row"><button class="btn-gold" id="adm-floor-btn">Ir para o andar</button></div>'
      +'<p class="muted">Só o ADM pode pular andares. Um jogador normal sobe andar por andar.</p>';
    body.querySelector('#adm-floor-btn').addEventListener('click',()=>{
      const f=+body.querySelector('#adm-floor').value||1;
      cmd('jumpFloor',{floor:f});closePanel();enterTower(f,'normal');
    });
  }
}

/* ---------------- Andares liberados ---------------- */
async function openFloors(){
  const h=S.hero;
  let unlocked=null;
  const fd=await apiSafe('/api/tower/floors');
  if(fd)unlocked=fd.floors||fd.unlocked||fd;
  if(Array.isArray(unlocked))unlocked=unlocked.length?Math.max.apply(null,unlocked.map(f=>typeof f==='number'?f:(f.floor||1))):null;
  else if(unlocked&&typeof unlocked==='object')unlocked=unlocked.max||unlocked.highest||null;
  const maxUnlocked=Math.max(1,unlocked||(h.floor||1));
  const html=panelHead('🗼 Andares Liberados')+'<div class="panel-body"><p class="muted">A torre desbloqueia andar por andar. Toque num andar para entrar.</p><div class="floors-grid">'
    +Array.from({length:Math.min(100,maxUnlocked)},(_,i)=>{
      const f=i+1;
      return '<button class="floor-btn'+(f===S.floor?' sel':'')+'" data-floor="'+f+'">'+f+'</button>';
    }).join('')+'</div>'
    +(maxUnlocked>100?'<p class="muted">... até o andar '+maxUnlocked+' liberado.</p>':'')
    +'<div class="hr"></div><div class="btn-row"><button class="btn-dark" id="fl-mestres">🏯 Torre dos Mestres (Cidade Luar)</button></div></div>';
  const d=openPanel(html);
  d.querySelectorAll('[data-floor]').forEach(b=>b.addEventListener('click',()=>{
    const f=+b.dataset.floor;closePanel();enterTower(f,'normal');
  }));
  d.querySelector('#fl-mestres').addEventListener('click',()=>{
    if(S.location!=='luar'){toast('🏯 A Torre dos Mestres só abre pela Cidade Luar (andar 100).');return}
    closePanel();enterTower(1,'mestres');
  });
}

/* ---------------- NPCs ---------------- */
function interactNpc(npc){
  if(npc.id==='torre'){openFloors();return}
  if(npc.id==='recurso'){openRecursos();return}
  if(npc.id==='bau'||npc.id==='bau_luar'){openStorage(npc.id==='bau_luar'?'luar':'central');return}
  if(npc.id==='portal_down'){emit('luarPortal',{dir:'down'});closePanel();enterTower(99,'normal');return}
  if(npc.id==='portal_up'){
    const last=Math.max(101,S.hero&&S.hero.floor>100?S.hero.floor:101);
    emit('luarPortal',{dir:'up'});closePanel();enterTower(last,'normal');return;
  }
  const h=S.hero;
  const texts={
    seraphina:'Eu sou Seraphina, Guardiã da Ascensão ✦. Chegue ao level 200 e volte aqui para ascender — sua jornada recomeça mais forte.',
    marta:'Bem-vindo à minha loja! Itens de todas as classes, com venda em massa por raridade.',
    elenor:'As missões da torre esperam por você, herói. Complete-as e fique mais forte!',
    ferreiro:'A Forja abre no andar 55. Traga materiais e ouro que eu forjo sua arma!',
    safira_c:'Joias para seus equipamentos — 3 💎 cada. Encaixe e brilhe!',
    luna:'Eu crio asas! Traga penas, essências, núcleos e chaos — ou compre as Míticas com 💎.',
    heitor:'Minha forja mítica cria itens a partir de Raro. E vendo itens Divinos — só com 💎.',
    safira:'Joias para seus equipamentos — 3 💎 cada. Encaixe e brilhe!',
    feras:'Seu pet bebê pode evoluir aqui! Dragão Bebê vira Dragão, maior, com aura e +60% de força.',
    torres:'A Torre dos Mestres tem 100 andares. Monstros do level 200 ao 400+. Só os fortes entram.'
  };
  let btns='';
  if(npc.id==='seraphina')btns='<button class="btn-gold" id="npc-ascend">✦ Ascender (Level 200+)</button><button class="btn-dark" id="npc-zodiac">✦ Árvore do Zodíaco</button>';
  if(npc.id==='marta')btns='<button class="btn-gold" id="npc-shop">🛍️ Abrir loja de itens</button>';
  if(npc.id==='elenor')btns='<button class="btn-gold" id="npc-quests">📜 Ver missões</button>';
  if(npc.id==='ferreiro')btns='<button class="btn-gold" id="npc-forge">🔨 Abrir Forja</button>';
  if(npc.id==='safira_c'||npc.id==='safira')btns='<button class="btn-gold" id="npc-jewel">💎 Comprar joia (3 💎)</button>';
  if(npc.id==='luna')btns='<button class="btn-gold" id="npc-wings">🪽 Criar asas</button>';
  if(npc.id==='heitor')btns='<button class="btn-gold" id="npc-divino">✨ Itens Divinos (💎)</button><button class="btn-dark" id="npc-forge">🔨 Forja Mítica</button>';
  if(npc.id==='feras')btns='<button class="btn-gold" id="npc-evolve">🐾 Evoluir pet</button>';
  if(npc.id==='torres')btns='<button class="btn-gold" id="npc-mestres">🏯 Entrar na Torre dos Mestres</button>';
  const html=panelHead(npc.name)+'<div class="panel-body"><div class="npc-face">'+(npc.face||'🧍')+'</div><div class="npc-name">'+esc(npc.name)+'</div><div class="npc-text">'+(texts[npc.id]||'Olá, herói!')+'</div>'
    +(btns?'<div class="btn-row" style="flex-direction:column">'+btns+'</div>':'')
    +'<div class="btn-row"><button class="btn-dark" data-close>Fechar</button></div></div>';
  const d=openPanel(html);
  const q=s=>d.querySelector(s);
  if(q('#npc-ascend'))q('#npc-ascend').addEventListener('click',()=>{
    if((h.level||1)<200){toast('⚠️ Ascensão precisa de Level 200. Você está no '+(h.level||1)+'.');return}
    emit('ascend',{});
    h.ascensions=(h.ascensions||0)+1;h.level=1;h.xp=0;h.xpNext=100;
    toast('✦ Você ascendeu! Ascensão '+(h.ascensions)+'!');closePanel();updateHUD();saveHero();
  });
  if(q('#npc-zodiac'))q('#npc-zodiac').addEventListener('click',()=>{closePanel();openZodiac()});
  if(q('#npc-shop'))q('#npc-shop').addEventListener('click',()=>{closePanel();openMartaShop()});
  if(q('#npc-quests'))q('#npc-quests').addEventListener('click',()=>{closePanel();openQuests()});
  if(q('#npc-forge'))q('#npc-forge').addEventListener('click',()=>{closePanel();openForge()});
  if(q('#npc-jewel'))q('#npc-jewel').addEventListener('click',()=>{
    if((h.diamonds||0)<3){toast('⚠️ Uma joia custa 3 💎.');return}
    h.diamonds-=3;h.materials.joia=(h.materials.joia||0)+1;
    toast('💎 Joia comprada! (+1 joia na mochila)');closePanel();updateHUD();saveHero();
  });
  if(q('#npc-wings'))q('#npc-wings').addEventListener('click',()=>{closePanel();openWings()});
  if(q('#npc-forge'))q('#npc-forge').addEventListener('click',()=>{closePanel();openForge()});
  if(q('#npc-divino'))q('#npc-divino').addEventListener('click',()=>{closePanel();openDivino()});
  if(q('#npc-evolve'))q('#npc-evolve').addEventListener('click',()=>{
    if(!h.pet){toast('Você não tem pet para evoluir.');return}
    if(!h.pet.includes('Bebê')){toast('Seu pet já é adulto.');return}
    const mats=h.materials||{};
    if((mats.essencia||0)<5){toast('⚠️ Evoluir precisa de 5 Essências Selvagens.');return}
    h.materials.essencia-=5;
    h.pet=h.pet.replace(' Bebê','');
    toast('🐾 '+h.pet+' evoluiu! Maior, com aura e +60% de força!');closePanel();saveHero();
  });
  if(q('#npc-mestres'))q('#npc-mestres').addEventListener('click',()=>{
    emit('enterMestres',{floor:1});closePanel();enterTower(1,'mestres');
  });
}
function openMartaShop(){
  const h=S.hero;
  const stock=[
    {name:'Espada de Aço',slot:'Arma',rarity:1,power:25,price:500,className:'Guerreiro'},
    {name:'Arco de Carvalho',slot:'Arma',rarity:1,power:25,price:500,className:'Arqueiro'},
    {name:'Cajado de Carvalho',slot:'Arma',rarity:1,power:25,price:500,className:'Mago'},
    {name:'Adagas de Aço',slot:'Arma',rarity:1,power:25,price:500,className:'Assassino'},
    {name:'Maça de Pedra',slot:'Arma',rarity:1,power:25,price:500,className:'Guardião'},
    {name:'Elmo de Couro',slot:'Elmo',rarity:1,power:12,price:300,className:h.className},
    {name:'Peitoral de Couro',slot:'Peitoral',rarity:1,power:15,price:350,className:h.className},
    {name:'Anel de Prata',slot:'Anel',rarity:2,power:20,price:1200,className:h.className}
  ];
  const html=panelHead('🛍️ Loja da Marta',true)+'<div class="panel-body">'
    +stock.map((it,i)=>'<div class="shop-pack"><span class="dia">'+itemEmoji(it)+'</span><div><b style="color:'+RARITY_COLOR[it.rarity]+'">'+it.name+'</b><div class="sub">'+RARITY[it.rarity]+' · Poder '+it.power+' · '+it.className+'</div></div><button class="btn-gold" data-buy="'+i+'">🪙 '+fmtGold(it.price)+'</button></div>').join('')
    +'<div class="hr"></div><h4 style="color:#f5c542">💰 Venda em massa por raridade</h4>'
    +RARITY.map((r,i)=>'<div class="shop-pack"><span class="dia">🏷️</span><div><b>'+r+'</b><div class="sub">'+h.inventory.filter(x=>x.rarity===i).length+' itens na mochila</div></div><button class="btn-gold" data-sellrar="'+i+'">Vender tudo</button></div>').join('')
    +'</div>';
  const d=openPanel(html);
  d.querySelectorAll('[data-buy]').forEach(b=>b.addEventListener('click',async()=>{
    const it=stock[+b.dataset.buy];
    if((S.hero.gold||0)<it.price){toast('⚠️ Ouro insuficiente.');return}
    await apiSafe('/api/shop/buy',{method:'POST',body:{itemId:it.name}});
    emit('buyShop',{itemId:it.name});
    S.hero.gold-=it.price;
    S.hero.inventory.push(Object.assign({id:'shop'+Date.now()+Math.random()},it));
    toast('✅ Comprado: '+it.name);closePanel();openMartaShop();updateHUD();saveHero();
  }));
  d.querySelectorAll('[data-sellrar]').forEach(b=>b.addEventListener('click',()=>{
    const r=+b.dataset.sellrar;
    const items=S.hero.inventory.filter(x=>x.rarity===r&&!Object.values(S.hero.equipment).includes(x));
    if(!items.length){toast('Nada para vender nessa raridade.');return}
    const total=items.reduce((a,x)=>a+Math.max(10,(x.power||1)*5),0);
    S.hero.inventory=S.hero.inventory.filter(x=>x.rarity!==r);
    S.hero.gold=(S.hero.gold||0)+total;
    toast('💰 Vendidos '+items.length+' itens '+RARITY[r]+' por '+fmtGold(total)+' ouro');closePanel();openMartaShop();updateHUD();saveHero();
  }));
}
function openDivino(){
  const h=S.hero;
  const prices={Arma:1500,Anel:500,Anel2:500,Colar:500,Elmo:1000,Peitoral:1000,Calca:1000,Bota:1000,Luva:1000,Escudo:1000};
  const html=panelHead('✨ Itens Divinos — Heitor',true)+'<div class="panel-body"><p class="muted">Divino nunca cai de monstro ou baú — só aqui, com 💎.</p>'
    +Object.entries(prices).map(([slot,price])=>'<div class="shop-pack"><span class="dia">'+slotGhost(slot)+'</span><div><b style="color:#ffd700">Divino '+slot+'</b><div class="sub">Poder '+(slot==='Arma'?300:150)+' · só com 💎</div></div><button class="btn-gold" data-divino="'+slot+'">'+price+' 💎</button></div>').join('')+'</div>';
  const d=openPanel(html);
  d.querySelectorAll('[data-divino]').forEach(b=>b.addEventListener('click',async()=>{
    const slot=b.dataset.divino;const price=prices[slot];
    if((S.hero.diamonds||0)<price){toast('⚠️ Faltam 💎.');return}
    await apiSafe('/api/shop/buy-divino',{method:'POST',body:{slot}});
    S.hero.diamonds-=price;
    S.hero.inventory.push({id:'div'+Date.now(),name:'Divino '+slot,slot,rarity:6,power:slot==='Arma'?300:150,plus:0,slots:0,className:S.hero.className});
    toast('✨ Item Divino comprado: '+slot+'!');closePanel();openDivino();updateHUD();saveHero();
  }));
}

/* ---------------- Upgrades: Ataques / Magias / Passivas ---------------- */
function openUpgrades(kind){
  const h=S.hero;
  const title=kind==='ataques'?'⚔️ Ataques':kind==='magias'?'✨ Magias':'🛡️ Passivas';
  let rows=[];
  if(kind==='ataques')rows=ATTACKS.map(n=>({name:n,icon:'⚔️',lvl:(h.attrs&&h.attrs[n])||1,desc:'Atributo '+n}));
  if(kind==='magias'){const cls=CLASSES[h.className]||CLASSES.Guerreiro;rows=cls.skills.map(n=>({name:n,icon:'✨',lvl:(h.magics&&h.magics[n])||0,desc:'Magia de '+h.className}))}
  if(kind==='passivas')rows=PASSIVES.map(n=>({name:n,icon:'🛡️',lvl:(h.passives&&h.passives[n])||0,desc:'Bônus passivo'}));
  const html=panelHead(title,true)+'<div class="panel-body"><p class="muted">Melhore com ouro. Sem pontos de atributo ao subir de level — tudo com ouro.</p>'
    +rows.map(r=>{
      const cost=upgradeCost(kind,r.name);
      return '<div class="skill-row"><span class="ic">'+r.icon+'</span><div class="nm"><b>'+r.name+'</b><small>'+r.desc+' · Nível '+r.lvl+'</small></div><span class="cost">🪙 '+fmtGold(cost)+'</span><button class="upgrade-btn" data-up="'+esc(r.name)+'">Melhorar</button></div>';
    }).join('')+'</div>';
  const d=openPanel(html);
  d.querySelectorAll('[data-up]').forEach(b=>b.addEventListener('click',async()=>{
    const name=b.dataset.up;const cost=upgradeCost(kind,name);
    if((S.hero.gold||0)<cost){toast('⚠️ Ouro insuficiente ('+fmtGold(cost)+').');return}
    await apiSafe('/api/upgrade',{method:'POST',body:{kind,name}});
    emit('buyUpgrade',{kind,name});
    S.hero.gold-=cost;
    if(kind==='ataques')S.hero.attrs[name]=(S.hero.attrs[name]||1)+1;
    if(kind==='magias')S.hero.magics[name]=(S.hero.magics[name]||0)+1;
    if(kind==='passivas')S.hero.passives[name]=(S.hero.passives[name]||0)+1;
    toast('⬆️ '+name+' melhorado!');closePanel();openUpgrades(kind);updateHUD();saveHero();
  }));
}

/* ---------------- Troca ---------------- */
function showTradeRequest(from){
  const html=panelHead('🤝 Pedido de troca')+'<div class="panel-body"><p style="text-align:center"><b>'+esc(from)+'</b> quer trocar itens, ouro e diamantes com você.</p><p class="muted" style="text-align:center">A troca precisa da confirmação dos dois lados.</p><div class="btn-row"><button class="btn-gold" id="trade-yes">Aceitar</button><button class="btn-dark" id="trade-no">Recusar</button></div></div>';
  const d=openPanel(html);
  d.querySelector('#trade-yes').addEventListener('click',()=>{emit('tradeAccept',{to:from});toast('🤝 Troca aceita!');closePanel()});
  d.querySelector('#trade-no').addEventListener('click',()=>{emit('tradeDecline',{to:from});closePanel()});
}
function requestTrade(to){
  if(!to){toast('Digite o nome do herói.');return}
  emit('trade',{to});
  toast('🤝 Pedido de troca enviado para '+to+'. Aguardando confirmação...');
}

/* ---------------- Chat ---------------- */
function chatChannelLabel(ch){return {local:'Local',global:'Global',guilda:'Guilda',privado:'Privado'}[ch]||ch}
function sendChat(channel,text){
  text=(text||'').trim();if(!text)return;
  const h=S.hero;
  const msg={who:heroName(h),text,channel,adm:isAdmin(),vip:h.vip?h.vip.tier:null,time:Date.now()};
  S.chat.msgs[channel]=S.chat.msgs[channel]||[];
  S.chat.msgs[channel].push(msg);
  emit('chat',{channel,text});
  apiSafe('/api/chat/send',{method:'POST',body:{channel,text}});
  renderChat();
}
function renderChat(){
  const box=$('#chat-msgs');if(!box)return;
  const msgs=S.chat.msgs[S.chat.channel]||[];
  box.innerHTML=msgs.slice(-50).map(m=>{
    const cls=m.adm?'adm':m.vip==='ouro'?'ouro':m.vip==='esmeralda'?'esmeralda':'';
    const badge=m.adm?'👑 ADM ':m.vip==='ouro'?'👑 ':m.vip==='esmeralda'?'💚 ':'';
    return '<div class="m '+cls+'"><span class="who">'+badge+esc(m.who)+':</span> '+esc(m.text)+'</div>';
  }).join('')||'<div class="m sys">Nenhuma mensagem ainda. Diga oi!</div>';
  box.scrollTop=box.scrollHeight;
  $$('#chat-tabs button').forEach(b=>b.classList.toggle('active',b.dataset.ch===S.chat.channel));
}
function updateChatBadge(){
  const b=$('#chat-badge');
  if(S.chat.unread>0){b.textContent=S.chat.unread;b.classList.remove('hidden')}
  else b.classList.add('hidden');
}
$$('#chat-tabs button').forEach(b=>b.addEventListener('click',()=>{S.chat.channel=b.dataset.ch;S.chat.unread=0;updateChatBadge();renderChat()}));
function doSendChat(){
  const inp=$('#chat-input');
  sendChat(S.chat.channel,inp.value);inp.value='';
}
$('#btn-send-chat').addEventListener('click',doSendChat);
$('#chat-input').addEventListener('keydown',e=>{if(e.key==='Enter')doSendChat()});
async function loadChatHistory(){
  const d=await apiSafe('/api/chat/history?channel='+S.chat.channel);
  if(d&&Array.isArray(d.messages)){
    S.chat.msgs[S.chat.channel]=d.messages.map(m=>({who:m.who||m.name||'?',text:m.text||'',adm:!!m.adm,vip:m.vip||null}));
    renderChat();
  }
  // limpa chat se ficou fora mais de 1 minuto
  const awayFor2=Date.now()-(+localStorage.getItem('torre_last_left')||Date.now());
  if(awayFor2>60000){Object.keys(S.chat.msgs).forEach(k=>S.chat.msgs[k]=[]);renderChat()}
}
setInterval(()=>{if(S.screen==='game'&&!S.chat.open&&Math.random()<0.3)loadChatHistory()},15000);

/* ---------------- init ---------------- */
async function init(){
  buildLangList();applyI18n();resizeCanvas();
  const savedU=localStorage.getItem('torre_login'),savedP=localStorage.getItem('torre_pass');
  if(savedU){$('#login-user').value=savedU;$('#login-pass').value=savedP||''}
  // pássaros
  for(let i=0;i<4;i++)S.birds.push({x:rand(0,800),y:rand(30,140),s:rand(0.5,1.5)});
  // versão
  const v=await apiSafe('/api/version');
  if(v&&v.version){S.version=v.version;$('#login-version').textContent='versão '+v.version}
  else if(v&&v.build){$('#login-version').textContent='build '+v.build}
  // saúde do servidor
  const h=await apiSafe('/api/health');
  S.offline=!h;
  if(S.token){connectSocket()}
  showScreen('login');
}
init();
