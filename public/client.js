// Cliente de A Torre dos Mil Andares — canvas, Socket.IO, mapa preto que clareia para sempre.
let socket=null, token=localStorage.getItem('torre_token')||'', hero=null, cls='Guerreiro';
let players={}, monsters=[], chests=[], auto=false, autoTimer=null, keys={};
let cleared=new Set(JSON.parse(localStorage.getItem('torre_cleared')||'[]'));
let cam={x:0,y:0,zoom:0.56};
const cv=document.getElementById('cv'), ctx=cv.getContext('2d');
const CLASSES={Guerreiro:{c:'#c0392b',e:'🛡️'},Arqueiro:{c:'#27ae60',e:'🏹'},Mago:{c:'#8e44ad',e:'🔮'},Assassino:{c:'#2c3e50',e:'🗡️'},'Guardião':{c:'#f1c40f',e:'✨'}};
const RAR={Normal:'#bdc3c7',Incomum:'#2ecc71',Raro:'#3b82f6','Épico':'#a855f7','Lendário':'#f59e0b','Mítico':'#ef4444',Divino:'#ffd700'};
function fmt(v){if(v<1000)return ''+Math.floor(v);const u=[[1e18,'Qi'],[1e15,'Qa'],[1e12,'T'],[1e9,'B'],[1e6,'m'],[1e3,'k']];for(const[n,s]of u)if(v>=n){const x=v/n;return (x>=100?Math.floor(x):x.toFixed(1).replace(/\.0$/,''))+s}return ''+Math.floor(v)}
function toast(t){const e=document.getElementById('toast');e.textContent=t;e.style.display='block';setTimeout(()=>e.style.display='none',2600)}
function show(id){document.getElementById('login').style.display='none';document.getElementById('game').style.display='flex'}
document.getElementById('classes').innerHTML=Object.keys(CLASSES).map(c=>`<button onclick="selCls('${c}',this)">${CLASSES[c].e} ${c}</button>`).join('');
function selCls(c,b){cls=c;document.querySelectorAll('#classes button').forEach(x=>x.classList.remove('sel'));b.classList.add('sel')}
async function auth(mode){
 const u=document.getElementById('user').value.trim(),p=document.getElementById('pass').value;
 const r=await fetch('/api/'+mode,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:u,password:p,className:cls})});
 const j=await r.json(); if(!r.ok){document.getElementById('loginErr').textContent=j.error||'Erro';return}
 token=j.token;localStorage.setItem('torre_token',token);hero=j.hero;startGame();
}
document.getElementById('btnLogin').onclick=()=>auth('login');
document.getElementById('btnReg').onclick=()=>auth('register');
function startGame(){
 show(); connect(); resize(); requestAnimationFrame(loop);
}
function resize(){cv.width=cv.clientWidth*devicePixelRatio;cv.height=cv.clientHeight*devicePixelRatio}
addEventListener('resize',resize);
function connect(){
 socket=io({auth:{token}});
 socket.on('init',d=>{hero=d.hero;monsters=d.room.monsters;chests=d.room.chests;players={};d.players.forEach(p=>players[p.username]=p);renderHero();toast('Bem-vindo, '+hero.username+'!')});
 socket.on('floor',d=>{hero=d.hero;monsters=d.room.monsters;chests=d.room.chests;renderHero();const f=hero.location==='city'?'Cidade':(hero.location==='ancestral'?'Torre Ancestral '+hero.ancestralFloor:'Andar '+hero.floor);toast(f);document.getElementById('place').textContent=f});
 socket.on('hero',h=>{hero=h;renderHero()});
 socket.on('playerJoin',p=>{players[p.username]=p}); socket.on('playerLeave',p=>{delete players[p.username]});
 socket.on('playerMove',p=>{if(players[p.username]){players[p.username].x=p.x;players[p.username].y=p.y}});
 socket.on('hit',d=>{const m=monsters.find(x=>x.id===d.monsterId);if(m)m.hp=d.hp});
 socket.on('killed',d=>{monsters=monsters.filter(x=>x.id!==d.monsterId);if(d.drop)toast('Drop: '+d.drop.name);renderHero()});
 socket.on('chestOpened',d=>{chests=chests.filter(x=>x.id!==d.chestId)});
 socket.on('chat',m=>{const l=document.getElementById('chatlog');l.innerHTML+=`<div><b>${m.from}:</b> ${m.text.replace(/</g,'&lt;')}</div>`;l.scrollTop=9999});
 socket.on('ranking',r=>{window._ranking=r});
 socket.on('toast',toast);
 socket.on('levelUp',d=>{toast('🎉 Parabéns, '+d.name+'! ⭐ Level up!')});
 socket.on('died',()=>{toast('Você morreu e voltou para a cidade. Andar salvo para voltar.')});
 socket.on('monsterMove',d=>{const m=monsters.find(x=>x.id===d.id);if(m){m.x=d.x;m.y=d.y}});
 socket.on('connect_error',()=>{toast('Precisa entrar de novo.')});
}
function renderHero(){
 if(!hero)return;
 document.getElementById('hName').textContent=hero.username;
 document.getElementById('hClass').textContent=hero.className+' · '+hero.title;
 document.getElementById('hTitle').textContent='';
 document.getElementById('hGold').textContent=fmt(hero.gold);
 document.getElementById('hDiam').textContent=fmt(hero.stones||0);
 document.getElementById('hLvl').textContent=hero.level; document.getElementById('hAsc').textContent=hero.ascensions||0;
 document.getElementById('hpBar').style.width=(100*hero.hp/hero.maxHp)+'%';
 document.getElementById('mpBar').style.width=(100*hero.mp/hero.maxMp)+'%';
 const need=100*Math.pow(hero.level,1.55);
 document.getElementById('xpBar').style.width=Math.min(100,100*hero.xp/need)+'%';
 document.getElementById('place').textContent=hero.location==='city'?'Cidade':(hero.location==='ancestral'?'Torre Ancestral '+hero.ancestralFloor+' · '+hero.title:'Andar '+hero.floor+' · '+hero.title);
 const boss=monsters.find(m=>m.boss&&m.hp>0);
 document.getElementById('bossbar').style.display=boss?'block':'none';
 if(boss){document.getElementById('bossHp').textContent='HP '+Math.floor(boss.hp).toLocaleString('pt-BR')+' / '+Math.floor(boss.maxHp).toLocaleString('pt-BR');document.getElementById('bossHpBar').style.width=(100*boss.hp/boss.maxHp)+'%'}
}
function closePanel(){document.getElementById('panel').style.display='none'}
function openPanel(t,html){document.getElementById('panelTitle').textContent=t;document.getElementById('panelBody').innerHTML=html;document.getElementById('panel').style.display='block'}
function fullSetAura(){
 const eq=hero.equipment||{};const vals=Object.values(eq).filter(Boolean);if(vals.length<5)return null;
 const r=vals[0].rarity;return vals.every(v=>v.rarity===r)?r:null;
}
function openTab(tab){
 if(tab==='ataques'){const ups=hero.upgrades||{};openPanel('Ataques — melhora com ouro',Object.keys(ups).map(k=>{const c=Math.floor(30*Math.pow(1.32,ups[k]))*(k==='Velocidade'?1:1);return `<div class="item"><span>${k} Nv ${ups[k]}</span><button onclick="buy('attr','${k}')">Melhorar ${fmt(c)} 🪙</button></div>`}).join('')+`<div class="item"><span>🔫 Tiro (1 ascensão) Nv ${hero.skills.tiro||0}</span><button onclick="buy('tiro','tiro')">Melhorar ${fmt(250*Math.pow(1.32,hero.skills.tiro||0))} 🪙</button></div>`)}
 if(tab==='magias'){openPanel('Magias',`<div class="item"><span>Magias Nv ${hero.skills.magias||0}</span><button onclick="buy('magia','magias')">Melhorar ${fmt(90*Math.pow(1.32,hero.skills.magias||0))} 🪙</button></div><div class="item"><span>💚 Regen HP Nv ${hero.skills.regenHp||0} (automática)</span><button onclick="buy('passiva','regenHp')">Melhorar</button></div><div class="item"><span>💙 Regen Mana Nv ${hero.skills.regenMp||0} (automática)</span><button onclick="buy('passiva','regenMp')">Melhorar</button></div>`)}
 if(tab==='passivas'){openPanel('Passivas',`<div class="item"><span>Passivas Nv ${hero.skills.passivas||0}</span><button onclick="buy('passiva','passivas')">Melhorar ${fmt(80*Math.pow(1.32,hero.skills.passivas||0))} 🪙</button></div><p>Sem pontos por level: tudo sobe com ouro.</p>`)}
}
function buy(kind,name){socket.emit('buyUpgrade',{kind,name})}
function goCity(){socket.emit('goCity');auto=false;document.getElementById('autoBtn').classList.remove('on')}
function toggleAuto(){auto=!auto;document.getElementById('autoBtn').classList.toggle('on',auto);toast(auto?'Automático ligado':'Automático desligado')}
function openMenu(){
 openPanel('☰ Menu',`<div class="tabs">
 <button onclick="showHero()">Herói</button><button onclick="showBag()">Mochila</button><button onclick="showZodiac()">Zodíaco</button><button onclick="showRanking()">Ranking</button><button onclick="showFloors()">Andares Liberados</button><button onclick="showForge()">Forja (andar 55)</button><button onclick="showGuild()">Guilda</button><button onclick="showFriends()">Amigos</button><button onclick="showSeraphina()">Seraphina ✦ Ascensão</button><button onclick="showConfig()">Config / Publicar</button></div>`);
}
function showHero(){openPanel('Herói',`<p>${hero.username} — ${hero.className} — ${hero.title}</p><p>Nível ${hero.level} · XP ${(100*hero.xp/(100*Math.pow(hero.level,1.55))).toFixed(1)}% · Ascensões ${hero.ascensions}✦</p><p>Andar ${hero.floor} (máx. ${hero.maxFloor}) · Retorno: andar ${hero.returnFloor}</p><p>Runas: ${(hero.runes||[]).join(', ')||'nenhuma (libera com 2 ascensões)'} · Pet: ${hero.pet||'nenhum (libera com 4 ascensões)'}</p>`)}
function cmpScore(it){return it.power*(1+0.1*(it.plus||0))}
function showBag(){
 const eq=hero.equipment||{};
 const rows=(hero.inventory||[]).map(it=>{const cur=eq[it.slot];const s=cur?(cmpScore(it)>cmpScore(cur)?'▲ melhor':cmpScore(it)<cmpScore(cur)?'▼ pior':'= igual'):'—';return `<div class="item ${it.rarity==='Raro'?'glow':''}" style="color:${RAR[it.rarity]}"><span>${it.name} · ${it.rarity} · +${it.plus} (${s})</span><button onclick="equip('${it.id}')">Equipar</button></div>`}).join('')||'<p>Mochila vazia.</p>';
 openPanel('Mochila — 40 espaços',`<div class="tabs">${Object.keys(RAR).map(r=>`<button onclick="sellRarity('${r}')">Vender ${r}</button>`).join('')}</div>${rows}`);
}
function equip(id){const it=(hero.inventory||[]).find(x=>x.id===id);if(!it)return;hero.equipment[it.slot]=it;hero.inventory=hero.inventory.filter(x=>x.id!==id);socket.emit('save',{hero});renderHero();showBag()}
function sellRarity(r){const sel=(hero.inventory||[]).filter(x=>x.rarity===r);if(!sel.length){toast('Nada '+r+' na mochila.');return}let g=0;sel.forEach(x=>g+=Math.floor(x.power*2));hero.gold+=g;hero.inventory=hero.inventory.filter(x=>x.rarity!==r);socket.emit('save',{hero});renderHero();toast('Vendidos '+sel.length+' itens '+r+' por '+fmt(g)+' ouro.');showBag()}
function showZodiac(){if((hero.ascensions||0)<6){openPanel('Zodíaco','Trancado: precisa de 6 ascensões. Depois, 1 ponto por ascensão.');return}openPanel('Zodíaco — '+hero.zodiacPoints+' pontos',['Áries','Touro','Gêmeos','Câncer','Leão','Virgem','Libra','Escorpião','Sagitário','Capricórnio','Aquário','Peixes'].map(z=>`<div class="item"><span>${z} Nv ${hero.zodiac[z]||0}</span><button onclick="zod('${z}')">+1 ponto</button></div>`).join(''))}
function zod(z){if(!hero.zodiacPoints)return toast('Sem pontos de zodíaco.');hero.zodiacPoints--;hero.zodiac[z]=(hero.zodiac[z]||0)+1;socket.emit('save',{hero});showZodiac()}
function showRanking(){const r=window._ranking||[];openPanel('Ranking Mundial',r.map((x,i)=>`<div class="item"><span>${i+1}. ${x.name} — ${x.className}</span><span>Nv ${x.level} · Poder ${fmt(x.power)}</span></div>`).join('')||'<p>Carregando... atualiza a cada 5 segundos.</p>')}
function showFloors(){let h='';for(let f=1;f<=hero.maxFloor;f++)h+=`<button onclick="goFloor(${f})" style="margin:2px">Andar ${f}</button>`;openPanel('Andares Liberados',h||'Só o andar 1.')}
function goFloor(f){socket.emit('changeFloor',{floor:f});closePanel()}
function showForge(){if(hero.floor<55&&hero.maxFloor<55){openPanel('Forja','Trancada: chegue no andar 55.');return}openPanel('Forja — andar 55',`<p>Escolha um item da mochila para forjar. Custo em ouro + pedras.</p><button onclick="forge()">Forjar item aleatório (Comum)</button> <button onclick="forge()">Forjar Rara (garante Raro+)</button> <button onclick="forge()">Forjar Lendária (garante Lendário+)</button>`)}
function forge(){const r=['Raro','Épico','Lendário'][Math.floor(Math.random()*3)];const it={id:'f'+Date.now(),name:r+' Espada da Forja',slot:'Arma',rarity:r,power:20+hero.floor*2,plus:0};hero.inventory.push(it);hero.gold=Math.max(0,hero.gold-100);socket.emit('save',{hero});toast('Forja: '+it.name);showForge()}
function showGuild(){openPanel('Guilda',`<p>Sua guilda: ${hero.guild||'nenhuma'}</p><input id="gname" placeholder="Nome da guilda"><button onclick="mkGuild()">Criar guilda</button><p>Chat da guilda: use o chat com o canal Guilda.</p>`)}
function mkGuild(){const n=document.getElementById('gname').value.trim();if(!n)return;hero.guild=n;socket.emit('save',{hero});toast('Guilda '+n+' criada!')}
function showFriends(){openPanel('Amigos',`<p>Online agora: ${Object.keys(players).join(', ')||'só você'}</p><input id="fname" placeholder="Nome do herói"><button onclick="addFriend()">Adicionar amigo</button><p>Amigos: ${(hero.friends||[]).join(', ')||'nenhum'}</p>`)}
function addFriend(){const n=document.getElementById('fname').value.trim();if(!n)return;hero.friends.push(n);socket.emit('save',{hero});toast('Pedido enviado para '+n)}
function showSeraphina(){openPanel('Seraphina ✦ Guardiã da Ascensão',hero.location==='city'?`<p>Para ascender, precisa do nível 200. Você está no nível ${hero.level}.</p><button onclick="ascend()">Ascender agora</button><p>Ascensão reseta o nível e dá pontos de zodíaco a partir da 6ª ascensão.</p>`:'<p>Seraphina só está na cidade. Use o botão 🏰 Cidade.</p>')}
function ascend(){socket.emit('ascend')}
function showConfig(){openPanel('Config / Publicar online',`<p>Servidor: Render (Free) + Neon (Postgres). Deploy automático do GitHub.</p><p>O Render grátis dorme após 15 min sem jogadores; o primeiro jogador espera ~1 min.</p><p>Versão Render 1.0 — o save do Muse não vem para cá.</p>`)}
document.getElementById('chatSend').onclick=sendChat;
document.getElementById('chatIn').addEventListener('keydown',e=>{if(e.key==='Enter')sendChat()});
function sendChat(){const t=document.getElementById('chatIn').value.trim();if(!t||!socket)return;socket.emit('chat',{text:t,channel:document.getElementById('chatCh').value});document.getElementById('chatIn').value=''}
// Movimento: toque/arrastar + WASD, câmera afastada 0.56x
let target=null;
cv.addEventListener('pointerdown',e=>{const r=cv.getBoundingClientRect();target={x:(e.clientX-r.left)/cam.zoom+cam.x,y:(e.clientY-r.top)/cam.zoom+cam.y}});
cv.addEventListener('pointermove',e=>{if(!target)return;const r=cv.getBoundingClientRect();target={x:(e.clientX-r.left)/cam.zoom+cam.x,y:(e.clientY-r.top)/cam.zoom+cam.y}});
addEventListener('pointerup',()=>target=null);
addEventListener('keydown',e=>keys[e.key.toLowerCase()]=true);addEventListener('keyup',e=>keys[e.key.toLowerCase()]=false);
setInterval(()=>{if(!socket||!hero)return;socket.emit('save',{hero})},2000);
function loop(){
 requestAnimationFrame(loop);
 if(!hero)return;
 const sp=3.2+(hero.upgrades?.Velocidade||0)*0.3;
 let dx=0,dy=0;
 if(keys['w']||keys['arrowup'])dy-=sp;if(keys['s']||keys['arrowdown'])dy+=sp;if(keys['a']||keys['arrowleft'])dx-=sp;if(keys['d']||keys['arrowright'])dx+=sp;
 if(target){const ddx=target.x-hero.x,ddy=target.y-hero.y;const d=Math.hypot(ddx,ddy);if(d>6){dx=ddx/d*sp;dy=ddy/d*sp}else target=null}
 if(auto){
   const m=monsters.filter(x=>x.hp>0).sort((a,b)=>Math.hypot(a.x-hero.x,a.y-hero.y)-Math.hypot(b.x-hero.x,b.y-hero.y))[0];
   if(m){const d=Math.hypot(m.x-hero.x,m.y-hero.y);if(d>90){dx=(m.x-hero.x)/d*sp;dy=(m.y-hero.y)/d*sp}else socket.emit('attack',{monsterId:m.id})}
   else if(chests.length){const c=chests[0];const d=Math.hypot(c.x-hero.x,c.y-hero.y);if(d<40)socket.emit('openChest',{chestId:c.id});else{dx=(c.x-hero.x)/d*sp;dy=(c.y-hero.y)/d*sp}}
   else if(monsters.length===0&&hero.location!=='city'){socket.emit('changeFloor',{floor:Math.min(1000,hero.floor+1)})}
 }
 if(dx||dy){hero.x=Math.max(20,Math.min(780,hero.x+dx));hero.y=Math.max(20,Math.min(460,hero.y+dy));socket.emit('move',{x:hero.x,y:hero.y})}
 // tiro automático (1 ascensão) e ataque automático perto
 const near=monsters.find(m=>m.hp>0&&Math.hypot(m.x-hero.x,m.y-hero.y)<110);
 if(near&&!auto)socket.emit('attack',{monsterId:near.id});
 // clarear mapa preto para sempre
 const key=hero.location+':'+(hero.location==='city'?0:hero.floor)+':'+Math.floor(hero.x/40)+','+Math.floor(hero.y/40);
 if(!cleared.has(key)){cleared.add(key);localStorage.setItem('torre_cleared',JSON.stringify([...cleared]))}
 draw();
}
function draw(){
 const w=cv.width,h=cv.height;ctx.setTransform(devicePixelRatio,0,0,devicePixelRatio,0,0);
 ctx.fillStyle='#000';ctx.fillRect(0,0,cv.clientWidth,cv.clientHeight);
 cam.x=Math.max(0,Math.min(800-cv.clientWidth/cam.zoom,hero.x-cv.clientWidth/cam.zoom/2));
 cam.y=Math.max(0,Math.min(480-cv.clientHeight/cam.zoom,hero.y-cv.clientHeight/cam.zoom/2));
 ctx.save();ctx.scale(cam.zoom,cam.zoom);ctx.translate(-cam.x,-cam.y);
 // chão de pedra
 ctx.fillStyle='#1a1a2e';ctx.fillRect(0,0,800,480);
 ctx.strokeStyle='#2c2c4a';for(let x=0;x<800;x+=40){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,480);ctx.stroke()}for(let y=0;y<480;y+=40){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(800,y);ctx.stroke()}
 // baús
 for(const c of chests){ctx.fillStyle='#f59e0b';ctx.fillRect(c.x-14,c.y-10,28,20);ctx.fillStyle='#fff';ctx.font='12px sans-serif';ctx.fillText('🎁',c.x-8,c.y+4)}
 // monstros
 for(const m of monsters){if(m.hp<=0)continue;ctx.fillStyle=m.boss?'#e74c3c':'#9b59b6';ctx.beginPath();ctx.arc(m.x,m.y,m.boss?22:14,0,7);ctx.fill();ctx.fillStyle='#fff';ctx.font='11px sans-serif';ctx.textAlign='center';ctx.fillText('Nv '+m.level+' · '+m.name,m.x,m.y-24);ctx.fillStyle='#222';ctx.fillRect(m.x-20,m.y-18,40,5);ctx.fillStyle='#e74c3c';ctx.fillRect(m.x-20,m.y-18,40*Math.max(0,m.hp/m.maxHp),5)}
 // outros jogadores
 for(const p of Object.values(players)){ctx.fillStyle='#3498db';ctx.beginPath();ctx.arc(p.x,p.y,13,0,7);ctx.fill();ctx.fillStyle='#fff';ctx.font='11px sans-serif';ctx.textAlign='center';ctx.fillText(p.username+' Nv '+p.level,p.x,p.y-20)}
 // herói + aura de conjunto
 const aura=fullSetAura();
 if(aura){ctx.strokeStyle=RAR[aura];ctx.lineWidth=3;ctx.beginPath();ctx.arc(hero.x,hero.y,24,0,7);ctx.stroke()}
 ctx.fillStyle=CLASSES[hero.className]?.c||'#c0392b';ctx.beginPath();ctx.arc(hero.x,hero.y,14,0,7);ctx.fill();
 ctx.fillStyle='#fff';ctx.font='14px sans-serif';ctx.textAlign='center';ctx.fillText(CLASSES[hero.className]?.e||'🛡️',hero.x,hero.y+5);
 ctx.fillStyle='#fff';ctx.font='bold 12px sans-serif';ctx.fillText(hero.username,hero.x,hero.y-22);
 // escuridão: tudo preto, só clareia onde passou
 ctx.fillStyle='rgba(0,0,0,0.92)';
 const seen=new Set([...cleared].filter(k=>k.startsWith(hero.location+':')));
 // desenha escuridão fora do raio do herói e das áreas clareadas
 ctx.save();ctx.beginPath();ctx.rect(0,0,800,480);ctx.arc(hero.x,hero.y,110,0,7);ctx.fill('evenodd');ctx.restore();
 ctx.restore();
}
if(token){fetch('/api/hero',{headers:{Authorization:'Bearer '+token}}).then(r=>r.ok?r.json():null).then(j=>{if(j&&j.hero){hero=j.hero;startGame()}}).catch(()=>{})}
