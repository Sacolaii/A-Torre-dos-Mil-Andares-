// Cliente de A Torre dos Mil Andares — canvas, Socket.IO, mapa preto que clareia para sempre.
let socket=null, token=localStorage.getItem('torre_token')||'', hero=null, cls='Guerreiro';
let players={}, monsters=[], chests=[], autoTimer=null, keys={};
// AUTOMÁTICO LIGADO POR PADRÃO (e lembrado): o Magno quer o jogo automático —
// o herói caça os monstros sozinho ao entrar. Antes o Automático nascia
// DESLIGADO a cada login, e o herói ficava parado na entrada do andar,
// "travado no cantinho, sem andar atrás dos monstros". A preferência fica
// salva no aparelho ('torre_auto'): '0' = ele desligou de propósito.
// autoManualOff = ele desligou o Automático com o botão NESTA sessão —
// nesse caso entrar num andar não liga de novo (respeita a escolha dele).
let auto=localStorage.getItem('torre_auto')!=='0', autoManualOff=false;
let cleared=new Set(JSON.parse(localStorage.getItem('torre_cleared')||'[]'));
let floaters=[];
function addFloater(x,y,text,color){floaters.push({x,y,text,color,life:1.6})}
// Sangue do herói quando o monstro bate: partículas vermelhas que caem e somem.
let blood=[]; let heroHitFlash=0;
function addBlood(x,y,n){for(let i=0;i<(n||8);i++)blood.push({x:x+(Math.random()*16-8),y:y+(Math.random()*10-8),vx:Math.random()*2-1,vy:Math.random()*1.5-0.5,life:1})}
let cam={x:0,y:0,zoom:0.56};
// ===== IDIOMA (v53): 5 línguas — Português, English, Español, Français, 日本語 =====
// O seletor 🇧🇷 PT lá em cima troca o jogo TODO: login, botões, painéis e
// menus mudam de idioma na hora e a escolha fica salva no aparelho.
const I18N={
pt:{appSub:'🏰 MMORPG em tempo real',loginTitle:'ACESSO DO HERÓI',login:'LOGIN',password:'SENHA',showPass:'mostrar senha',saveLogin:'Salvar login e senha',enter:'ENTRAR NO JOGO',forgotQ:'Recuperar conta?',forgotLink:'Clique aqui',newHere:'Novo por aqui?',createAcc:'Criar conta',regTitle:'CRIAÇÃO DE CONTA',regUser:'USUÁRIO (LOGIN)',regEmail:'EMAIL',regPass:'SENHA',regPass2:'CONFIRMAR SENHA',createBtn:'CRIAR CONTA',haveAcc:'Já possui uma conta?',loginLink:'Clique aqui para fazer Login',charTitle:'✦ Escolha seu personagem ✦',heroNamePh:'Nome do herói (5 a 16 letras)',createEnter:'Criar e entrar',back:'← Voltar',updates:'Atualizações',updatesSub:'o que mudou no jogo',close:'Fechar',level:'Level',ascension:'Ascensão',attacks:'Ataques',attacksSub:'atributos c/ ouro',magics:'Magias',magicsSub:'habilidades c/ ouro',passives:'Passivas',passivesSub:'bônus c/ ouro',auto:'Automático',autoOn:'LIGADO · caçando',autoOff:'DESLIGADO',autoOnToast:'Automático ligado',autoOffToast:'Automático desligado',city:'Cidade',menu:'Menu',backToCity:'Voltar à Cidade',backToCitySub:'voltar p/ cidade',menuHero:'Herói',menuBackpack:'Mochila',menuMissions:'Missões',menuRanking:'Ranking',menuRunes:'Runas',menuPet:'Pet',menuWings:'Asas',menuForge:'Forja',menuConfig:'Config',language:'Idioma',configTitle:'⚙️ Configurações',cfgIntro:'Ajustes do jogo.',fullscreen:'⛶ Tela cheia',install:'📲 Instalar o jogo',checkUpdate:'↻ Verificar atualização',logout:'🚪 Sair da conta',cfgLogoutNote:'Sair salva o herói e volta para a tela de login. A conta e o herói continuam salvos — é só entrar de novo.',died:'☠️ Você morreu',backCityMsg:'Voltando para a cidade…',tabAttacks:'⚔️ Ataques — atributos com ouro',tabMagics:'✨ Magias — habilidades com ouro',tabPassives:'🛡️ Passivas — bônus com ouro',forgotToast:'Recuperar conta: ainda não há recuperação por email — fale com o ADM (sacola) no jogo.',lockRunes:'Runas liberam com 2 ascensões.',lockPet:'Pet libera com 4 ascensões.',lockWings:'Asas liberam com 7 ascensões.',lockForge:'Forja libera no andar 55.'},
en:{appSub:'🏰 Real-time MMORPG',loginTitle:'HERO LOGIN',login:'LOGIN',password:'PASSWORD',showPass:'show password',saveLogin:'Save login and password',enter:'ENTER THE GAME',forgotQ:'Recover account?',forgotLink:'Click here',newHere:'New here?',createAcc:'Create account',regTitle:'CREATE ACCOUNT',regUser:'USERNAME (LOGIN)',regEmail:'EMAIL',regPass:'PASSWORD',regPass2:'CONFIRM PASSWORD',createBtn:'CREATE ACCOUNT',haveAcc:'Already have an account?',loginLink:'Click here to log in',charTitle:'✦ Choose your character ✦',heroNamePh:'Hero name (5 to 16 letters)',createEnter:'Create and enter',back:'← Back',updates:'Updates',updatesSub:'what changed in the game',close:'Close',level:'Level',ascension:'Ascension',attacks:'Attacks',attacksSub:'attributes with gold',magics:'Spells',magicsSub:'skills with gold',passives:'Passives',passivesSub:'bonus with gold',auto:'Automatic',autoOn:'ON · hunting',autoOff:'OFF',autoOnToast:'Automatic on',autoOffToast:'Automatic off',city:'City',menu:'Menu',backToCity:'Back to City',backToCitySub:'back to town',menuHero:'Hero',menuBackpack:'Backpack',menuMissions:'Missions',menuRanking:'Ranking',menuRunes:'Runes',menuPet:'Pet',menuWings:'Wings',menuForge:'Forge',menuConfig:'Settings',language:'Language',configTitle:'⚙️ Settings',cfgIntro:'Game settings.',fullscreen:'⛶ Full screen',install:'📲 Install the game',checkUpdate:'↻ Check for update',logout:'🚪 Log out',cfgLogoutNote:'Logging out saves your hero and returns to the login screen. Your account and hero stay saved — just log in again.',died:'💀 You died',backCityMsg:'Returning to the city…',tabAttacks:'⚔️ Attacks — attributes with gold',tabMagics:'✨ Spells — skills with gold',tabPassives:'🛡️ Passives — bonus with gold',forgotToast:'Account recovery: there is no email recovery yet — talk to the ADM (sacola) in the game.',lockRunes:'Runes unlock with 2 ascensions.',lockPet:'Pet unlocks with 4 ascensions.',lockWings:'Wings unlock with 7 ascensions.',lockForge:'Forge unlocks on floor 55.'},
es:{appSub:'🏰 MMORPG en tiempo real',loginTitle:'ACCESO DEL HÉROE',login:'LOGIN',password:'CONTRASEÑA',showPass:'mostrar contraseña',saveLogin:'Guardar usuario y contraseña',enter:'ENTRAR AL JUEGO',forgotQ:'¿Recuperar cuenta?',forgotLink:'Haz clic aquí',newHere:'¿Nuevo por aquí?',createAcc:'Crear cuenta',regTitle:'CREACIÓN DE CUENTA',regUser:'USUARIO (LOGIN)',regEmail:'EMAIL',regPass:'CONTRASEÑA',regPass2:'CONFIRMAR CONTRASEÑA',createBtn:'CREAR CUENTA',haveAcc:'¿Ya tienes una cuenta?',loginLink:'Haz clic aquí para entrar',charTitle:'✦ Elige tu personaje ✦',heroNamePh:'Nombre del héroe (5 a 16 letras)',createEnter:'Crear y entrar',back:'← Volver',updates:'Actualizaciones',updatesSub:'qué cambió en el juego',close:'Cerrar',level:'Level',ascension:'Ascensión',attacks:'Ataques',attacksSub:'atributos con oro',magics:'Magias',magicsSub:'habilidades con oro',passives:'Pasivas',passivesSub:'bonos con oro',auto:'Automático',autoOn:'ACTIVADO · cazando',autoOff:'DESACTIVADO',autoOnToast:'Automático activado',autoOffToast:'Automático desactivado',city:'Ciudad',menu:'Menú',backToCity:'Volver a la Ciudad',backToCitySub:'volver a la ciudad',menuHero:'Héroe',menuBackpack:'Mochila',menuMissions:'Misiones',menuRanking:'Ranking',menuRunes:'Runas',menuPet:'Mascota',menuWings:'Alas',menuForge:'Forja',menuConfig:'Ajustes',language:'Idioma',configTitle:'⚙️ Ajustes',cfgIntro:'Ajustes del juego.',fullscreen:'⛶ Pantalla completa',install:'📲 Instalar el juego',checkUpdate:'↻ Buscar actualización',logout:'🚪 Cerrar sesión',cfgLogoutNote:'Salir guarda al héroe y vuelve a la pantalla de login. La cuenta y el héroe quedan guardados — solo entra de nuevo.',died:'💀 Has muerto',backCityMsg:'Volviendo a la ciudad…',tabAttacks:'⚔️ Ataques — atributos con oro',tabMagics:'✨ Magias — habilidades con oro',tabPassives:'🛡️ Pasivas — bonos con oro',forgotToast:'Recuperar cuenta: aún no hay recuperación por email — habla con el ADM (sacola) en el juego.',lockRunes:'Las runas se liberan con 2 ascensiones.',lockPet:'La mascota se libera con 4 ascensiones.',lockWings:'Las alas se liberan con 7 ascensiones.',lockForge:'La forja se libera en el piso 55.'},
fr:{appSub:'🏰 MMORPG en temps réel',loginTitle:'ACCÈS DU HÉROS',login:'LOGIN',password:'MOT DE PASSE',showPass:'afficher le mot de passe',saveLogin:'Enregistrer identifiant et mot de passe',enter:'ENTRER DANS LE JEU',forgotQ:'Récupérer le compte ?',forgotLink:'Cliquez ici',newHere:'Nouveau ici ?',createAcc:'Créer un compte',regTitle:'CRÉATION DE COMPTE',regUser:'UTILISATEUR (LOGIN)',regEmail:'EMAIL',regPass:'MOT DE PASSE',regPass2:'CONFIRMER LE MOT DE PASSE',createBtn:'CRÉER UN COMPTE',haveAcc:'Vous avez déjà un compte ?',loginLink:'Cliquez ici pour vous connecter',charTitle:'✦ Choisissez votre personnage ✦',heroNamePh:'Nom du héros (5 à 16 lettres)',createEnter:'Créer et entrer',back:'← Retour',updates:'Mises à jour',updatesSub:'ce qui a changé dans le jeu',close:'Fermer',level:'Level',ascension:'Ascension',attacks:'Attaques',attacksSub:'attributs avec or',magics:'Magies',magicsSub:'compétences avec or',passives:'Passifs',passivesSub:'bonus avec or',auto:'Automatique',autoOn:'ACTIVÉ · chasse',autoOff:'DÉSACTIVÉ',autoOnToast:'Automatique activé',autoOffToast:'Automatique désactivé',city:'Ville',menu:'Menu',backToCity:'Retour à la ville',backToCitySub:'retour en ville',menuHero:'Héros',menuBackpack:'Sac',menuMissions:'Missions',menuRanking:'Classement',menuRunes:'Runes',menuPet:'Familier',menuWings:'Ailes',menuForge:'Forge',menuConfig:'Réglages',language:'Langue',configTitle:'⚙️ Réglages',cfgIntro:'Réglages du jeu.',fullscreen:'⛶ Plein écran',install:'📲 Installer le jeu',checkUpdate:'↻ Vérifier la mise à jour',logout:'🚪 Se déconnecter',cfgLogoutNote:'Se déconnecter sauvegarde le héros et revient à l’écran de connexion. Le compte et le héros restent sauvegardés — reconnectez-vous.',died:'💀 Vous êtes mort',backCityMsg:'Retour à la ville…',tabAttacks:'⚔️ Attaques — attributs avec or',tabMagics:'✨ Magies — compétences avec or',tabPassives:'🛡️ Passifs — bonus avec or',forgotToast:'Récupération du compte : pas encore de récupération par email — parlez à l’ADM (sacola) dans le jeu.',lockRunes:'Les runes se débloquent avec 2 ascensions.',lockPet:'Le familier se débloque avec 4 ascensions.',lockWings:'Les ailes se débloquent avec 7 ascensions.',lockForge:'La forge se débloque à l’étage 55.'},
ja:{appSub:'🏰 リアルタイムMMORPG',loginTitle:'ヒーローログイン',login:'ログイン',password:'パスワード',showPass:'パスワードを表示',saveLogin:'ログインとパスワードを保存',enter:'ゲームに入る',forgotQ:'アカウントを復旧しますか？',forgotLink:'ここをクリック',newHere:'初めてですか？',createAcc:'アカウント作成',regTitle:'アカウント作成',regUser:'ユーザー名（ログイン）',regEmail:'メール',regPass:'パスワード',regPass2:'パスワード確認',createBtn:'アカウントを作成',haveAcc:'すでにアカウントがありますか？',loginLink:'ここをクリックしてログイン',charTitle:'✦ キャラクターを選んでください ✦',heroNamePh:'ヒーロー名（5〜16文字）',createEnter:'作成して入る',back:'← 戻る',updates:'アップデート',updatesSub:'ゲームの変更点',close:'閉じる',level:'レベル',ascension:'アセンション',attacks:'攻撃',attacksSub:'ゴールドで属性',magics:'魔法',magicsSub:'ゴールドでスキル',passives:'パッシブ',passivesSub:'ゴールドでボーナス',auto:'オート',autoOn:'オン・狩猟中',autoOff:'オフ',autoOnToast:'オートをオンにしました',autoOffToast:'オートをオフにしました',city:'街',menu:'メニュー',backToCity:'街に戻る',backToCitySub:'街へ戻る',menuHero:'ヒーロー',menuBackpack:'リュック',menuMissions:'ミッション',menuRanking:'ランキング',menuRunes:'ルーン',menuPet:'ペット',menuWings:'翼',menuForge:'鍛冶',menuConfig:'設定',language:'言語',configTitle:'⚙️ 設定',cfgIntro:'ゲーム設定。',fullscreen:'⛶ フルスクリーン',install:'📲 ゲームをインストール',checkUpdate:'↻ アップデートを確認',logout:'🚪 ログアウト',cfgLogoutNote:'ログアウトするとヒーローが保存され、ログイン画面に戻ります。アカウントとヒーローは保存されたままです。',died:'💀 死にました',backCityMsg:'街に戻っています…',tabAttacks:'⚔️ 攻撃 — ゴールドで属性',tabMagics:'✨ 魔法 — ゴールドでスキル',tabPassives:'🛡️ パッシブ — ゴールドでボーナス',forgotToast:'アカウント復旧：メールでの復旧はまだありません。ゲーム内でADM（sacola）に話しかけてください。',lockRunes:'ルーンはアセンション2回で解放。',lockPet:'ペットはアセンション4回で解放。',lockWings:'翼はアセンション7回で解放。',lockForge:'鍛冶は55階で解放。'}
};
let lang=localStorage.getItem('torre_lang')||'pt';
if(!I18N[lang])lang='pt';
function T(k){const d=I18N[lang]||I18N.pt;return d[k]||I18N.pt[k]||k}
function setLang(l){if(!I18N[l])return;lang=l;try{localStorage.setItem('torre_lang',lang)}catch(e){}const s=document.getElementById('langSel');if(s)s.value=lang;const c=document.getElementById('langSelCfg');if(c)c.value=lang;applyLang()}
function applyLang(){
 document.querySelectorAll('[data-i18n]').forEach(el=>{el.textContent=T(el.dataset.i18n)});
 document.querySelectorAll('[data-i18n-ph]').forEach(el=>{el.placeholder=T(el.dataset.i18nPh)});
 updateAutoBtn();
 const mp=document.getElementById('menuPanel');if(mp&&mp.style.display==='block')renderMenu();
 const up=document.getElementById('updatesPanel');if(up&&up.classList.contains('open'))renderUpdates();
 if(hero)renderHero();
}
// ===== Grade de Atualizações (v53): a lista é montada sozinha a partir daqui, no idioma atual =====
const UPDATES=[
{v:'v57',pt:'Versão antiga: login sempre ao voltar, até 2 heróis por conta, Loja de Diamante com Pix manual, VIP com painel \'Meu VIP\', ranking em 4 abas, guildas, títulos, Torre dos Recursos e Cidade Luar no andar 100.',en:'Old version: always log in on return, up to 2 heroes per account, Diamond Shop with manual Pix, VIP with \'My VIP\' panel, 4-tab ranking, guilds, titles, Resource Tower and Moon City on floor 100.',es:'Versión antigua: login siempre al volver, hasta 2 héroes por cuenta, Tienda de Diamantes con Pix manual, VIP con panel \'Mi VIP\', ranking en 4 pestañas, gremios, títulos, Torre de Recursos y Ciudad Lunar en el piso 100.',fr:'Ancienne version : connexion à chaque retour, jusqu’à 2 héros par compte, Boutique de Diamants avec Pix manuel, VIP avec panneau « Mon VIP », classement en 4 onglets, guildes, titres, Tour des Ressources et Cité Lunaire à l’étage 100.',ja:'旧バージョン：戻るたびにログイン、1アカウント最大2ヒーロー、手動Pixのダイヤモンドショップ、VIP「マイビップ」パネル、4タブのランキング、ギルド、称号、資源の塔と100階の月の街。'},
{v:'v56',pt:'Loja do Chaos: painel de Asas refeito igual à foto — um cartão por asa, com o botão Criar na lateral, stats e materiais com o que você tem / o que falta.',en:'Chaos Shop: Wings panel rebuilt like the photo — one card per wing, with the Create button on the side, stats and materials with what you have / what you need.',es:'Tienda del Chaos: panel de Alas rehecho como en la foto — una tarjeta por ala, con el botón Crear al lado, estadísticas y materiales con lo que tienes / lo que falta.',fr:'Boutique du Chaos : panneau des Ailes refait comme sur la photo — une carte par aile, avec le bouton Créer sur le côté, stats et matériaux avec ce que vous avez / ce qu’il manque.',ja:'カオスショップ：翼パネルを写真と同じに作り直し。翼ごとに1枚のカード、横に作成ボタン、ステータスと素材（所持数／必要数）付き。'},
{v:'v55',pt:'Idioma e bolinha do servidor só na tela de login, somem dentro do jogo. Arqueiro sem pulo: parado usa o frame 1 e o andar só usa frames com a cabeça na mesma altura.',en:'Language and server dot only on the login screen, gone in-game. Archer without jumping: idle uses frame 1 and walking uses only frames with the head at the same height.',es:'Idioma y bolita del servidor solo en el login, fuera del juego. Arquero sin saltar: quieto usa el frame 1 y caminar solo usa frames con la cabeza a la misma altura.',fr:'Langue et point serveur seulement sur l’écran de connexion, absents en jeu. Archer sans sauter : immobile sur la frame 1, marche avec la tête à la même hauteur.',ja:'言語とサーバーの点はログイン画面のみ、ゲーム内では消えます。アーチャーのジャンプなし：静止はフレーム1、歩行は頭の高さが同じフレームのみ。'},
{v:'v54',pt:'Seletor de idioma saiu de cima da HUD: agora só na tela de login, e dentro do jogo em Configurações.',en:'Language selector off the HUD: now only on the login screen, and in-game inside Settings.',es:'Selector de idioma fuera de la HUD: ahora solo en la pantalla de login, y dentro del juego en Ajustes.',fr:'Sélecteur de langue retiré de la HUD : seulement sur l’écran de connexion, et en jeu dans Réglages.',ja:'言語セレクターをHUDから外しました。ログイン画面のみ、ゲーム内では設定から変更できます。'},
{v:'v53',pt:'Login limpo: idioma em 5 línguas, card grande de Atualizações embaixo, X vermelho fixo em todos os painéis, sem botão "Fechar" no fim. Config sem texto de servidor, botões maiores.',en:'Clean login: language in 5 languages, big Updates card below, fixed red X on all panels, no "Close" button at the end. Config without server text, bigger buttons.',es:'Login limpio: idioma en 5 idiomas, tarjeta grande de Actualizaciones abajo, X roja fija en todos los paneles, sin botón "Cerrar" al final. Ajustes sin texto del servidor, botones más grandes.',fr:'Connexion épurée : langue en 5 langues, grande carte Mises à jour en bas, X rouge fixe sur tous les panneaux, plus de bouton « Fermer » à la fin. Réglages sans texte serveur, boutons plus grands.',ja:'ログインを整理：5言語対応、下に大きなアップデートカード、全パネルに固定の赤いX、最後の「閉じる」ボタンなし。設定にサーバー情報なし、ボタンを大きく。'},
{v:'v52',pt:'Andar no chão, sem pulo, e nome fixo na cabeça. Ao morrer: "Você morreu", espera 3 segundos e volta à cidade com o Automático DESLIGADO.',en:'Walking on the ground, no jumping, name fixed above the head. On death: "You died", 3 second wait, back to the city with Automatic OFF.',es:'Caminar por el suelo, sin saltar, y nombre fijo sobre la cabeza. Al morir: "Has muerto", espera 3 segundos y vuelve a la ciudad con el Automático DESACTIVADO.',fr:'Marcher au sol, sans sauter, nom fixé au-dessus de la tête. À la mort : « Vous êtes mort », 3 secondes d’attente, retour en ville avec Automatique DÉSACTIVÉ.',ja:'地面を歩く、ジャンプなし、名前は頭の上に固定。死亡時：「死にました」、3秒待ってオート・オフで街に戻る。'},
{v:'v51',pt:'Parado sem pular, só respirando.',en:'Standing still without jumping, only breathing.',es:'Quieto sin saltar, solo respirando.',fr:'Immobile sans sauter, juste en respirant.',ja:'止まっているときはジャンプせず、呼吸だけ。'},
{v:'v50',pt:'Arqueiro refeito do zero e herói ainda menor (0,88x).',en:'Archer rebuilt from scratch and hero even smaller (0.88x).',es:'Arquero rehecho desde cero y héroe aún más pequeño (0,88x).',fr:'Archer refait de zéro et héros encore plus petit (0,88x).',ja:'アーチャーをゼロから作り直し、ヒーローをさらに小さく（0.88倍）。'},
{v:'v49',pt:'Herói menor e dano em tempo real: HP cai golpe a golpe, sangue, MP cai na skill.',en:'Smaller hero and real-time damage: HP drops hit by hit, blood, MP drops on skills.',es:'Héroe más pequeño y daño en tiempo real: el HP baja golpe a golpe, sangre, el MP baja con la habilidad.',fr:'Héros plus petit et dégâts en temps réel : les PV baissent coup par coup, sang, PM qui baisse avec les compétences.',ja:'ヒーローを小さくし、リアルタイムダメージ：HPが一撃ずつ減る、血、スキルでMP減少。'},
{v:'v47',pt:'Dano dos monstros menor (-35%).',en:'Monster damage lower (-35%).',es:'Daño de los monstruos menor (-35%).',fr:'Dégâts des monstres réduits (-35%).',ja:'モンスターのダメージを下げる（-35%）。'},
{v:'v46',pt:'Design melhorado: monstros, heróis, NPCs e asas.',en:'Improved design: monsters, heroes, NPCs and wings.',es:'Diseño mejorado: monstruos, héroes, NPCs y alas.',fr:'Design amélioré : monstres, héros, PNJ et ailes.',ja:'デザイン改善：モンスター、ヒーロー、NPC、翼。'},
{v:'v45',pt:'Armas por classe (espada, arco, cajado...) e dano na comparação de itens.',en:'Weapons per class (sword, bow, staff...) and damage in item comparison.',es:'Armas por clase (espada, arco, bastón...) y daño en la comparación de objetos.',fr:'Armes par classe (épée, arc, bâton...) et dégâts dans la comparaison d’objets.',ja:'クラス別武器（剣、弓、杖…）とアイテム比較にダメージ表示。'},
{v:'v44',pt:'Monstros com velocidade normal.',en:'Monsters at normal speed.',es:'Monstruos con velocidad normal.',fr:'Monstres à vitesse normale.',ja:'モンスターの速度は通常。'},
{v:'v43',pt:'HUD do tamanho da foto, igual na cidade e na torre.',en:'HUD the size of the photo, same in city and tower.',es:'HUD del tamaño de la foto, igual en la ciudad y en la torre.',fr:'HUD de la taille de la photo, pareil en ville et dans la tour.',ja:'HUDは写真と同じサイズ、街も塔も同じ。'},
{v:'v39',pt:'Chão sem grade, todo verde, fonte do centro removida.',en:'Floor without grid lines, all green, center fountain removed.',es:'Suelo sin rejilla, todo verde, fuente del centro eliminada.',fr:'Sol sans grille, tout vert, fontaine du centre retirée.',ja:'床のグリッド線なし、すべて緑、中央の噴水を撤去。'},
{v:'v38',pt:'Herói, monstros e NPCs maiores, todos do mesmo tamanho; Boss maior que todos.',en:'Hero, monsters and NPCs bigger, all the same size; Boss bigger than all.',es:'Héroe, monstruos y NPCs más grandes, todos del mismo tamaño; el Jefe más grande que todos.',fr:'Héros, monstres et PNJ plus grands, tous de la même taille ; le Boss plus grand que tous.',ja:'ヒーロー、モンスター、NPCを大きく、全員同じサイズ。ボスは全員より大きい。'},
{v:'v37',pt:'HP e dano dos monstros de volta ao normal; XP 3x mantido.',en:'Monster HP and damage back to normal; XP 3x kept.',es:'HP y daño de los monstruos de vuelta a lo normal; XP 3x mantenido.',fr:'PV et dégâts des monstres revenus à la normale ; XP x3 conservée.',ja:'モンスターのHPとダメージを元に戻す。XPは3倍のまま。'},
{v:'v34',pt:'Cidade bem maior, XP 3x, comparação no baú, velocidade fraca no começo.',en:'Much bigger city, XP 3x, chest comparison, slow speed at the start.',es:'Ciudad mucho más grande, XP 3x, comparación en el cofre, velocidad baja al principio.',fr:'Ville bien plus grande, XP x3, comparaison dans le coffre, vitesse faible au début.',ja:'街を大きく、XP3倍、宝箱で比較、最初は速度が遅い。'},
{v:'v32',pt:'Asas com o desenho de cada modelo, no painel e nas costas do herói.',en:'Wings with each model’s own drawing, in the panel and on the hero’s back.',es:'Alas con el dibujo de cada modelo, en el panel y en la espalda del héroe.',fr:'Ailes avec le dessin de chaque modèle, dans le panneau et dans le dos du héros.',ja:'各モデルの絵の翼、パネルとヒーローの背中に。'},
{v:'v24',pt:'Login ADM corrigido, sem combate através da parede, corredores mais largos.',en:'ADM login fixed, no combat through walls, wider corridors.',es:'Login ADM corregido, sin combate a través de la pared, pasillos más anchos.',fr:'Connexion ADM corrigée, plus de combat à travers les murs, couloirs plus larges.',ja:'ADMログイン修正、壁越しの戦闘なし、通路を広く。'},
{v:'v19',pt:'Andar nas 4 direções, baús, grade de loot, asas.',en:'Walking in 4 directions, chests, loot grid, wings.',es:'Caminar en 4 direcciones, cofres, rejilla de botín, alas.',fr:'Marche dans 4 directions, coffres, grille de butin, ailes.',ja:'4方向に歩く、宝箱、戦利品グリッド、翼。'},
{v:'v16',pt:'Labirinto por andar, nomes dos andares, névoa salva para sempre.',en:'Maze per floor, floor names, fog saved forever.',es:'Laberinto por piso, nombres de los pisos, niebla guardada para siempre.',fr:'Labyrinthe par étage, noms des étages, brouillard sauvegardé pour toujours.',ja:'階ごとの迷路、階の名前、霧は永久に保存。'}
];
function renderUpdates(){const ul=document.getElementById('updatesList');if(!ul)return;ul.innerHTML=UPDATES.map(u=>`<li><b>${u.v} — </b>${u[lang]||u.pt}</li>`).join('')}
function toggleUpdates(){const p=document.getElementById('updatesPanel');if(!p)return;const open=p.classList.toggle('open');p.style.display=open?'flex':'none';if(open)renderUpdates()}

// ---- Labirinto: um por andar, igual ao do servidor (src/game.js) ----
// Mesma seed, mesmo DFS, mesma grade 20x12 — cliente e servidor desenham
// e validam o MESMO labirinto. 1 = parede, 0 = chão. Entrada: laje (11,11).
const FLOOR_NAMES=['Andar da Lua','Andar Noturno','Andar das Sombras','Andar do Fogo','Andar do Gelo','Andar da Floresta','Andar do Vento','Andar da Tempestade','Andar do Cristal','Andar do Abismo','Andar da Luz','Andar do Trovão','Andar da Névoa','Andar do Deserto','Andar do Mar','Andar da Montanha','Andar do Espelho','Andar do Silêncio','Andar do Caos','Andar da Aurora'];
function floorName(floor){return FLOOR_NAMES[((floor-1)%FLOOR_NAMES.length+FLOOR_NAMES.length)%FLOOR_NAMES.length]}
function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const MAZE_SPAWN={x:460,y:460};
const CITY_W=1200, CITY_H=720; // CIDADE GRANDE: 30x18 lajes (era 800x480, 20x12) — o Magno pediu a cidade bem maior, com tudo espalhado, não amontoado. A torre continua 800x480 (labirinto 20x12).
const _mazeCache=new Map();
function mazeForFloor(floor,ancestral){
  const key=(ancestral?'a':'t')+floor;
  if(_mazeCache.has(key))return _mazeCache.get(key);
  const rng=mulberry32(((ancestral?100000+floor:floor)*2654435761)>>>0);
  const walls=[];for(let y=0;y<12;y++)walls.push(new Array(20).fill(1));
  const visited=[];for(let y=0;y<6;y++)visited.push(new Array(10).fill(false));
  const stack=[[5,5]];visited[5][5]=true;walls[11][11]=0;
  while(stack.length){
    const cur=stack[stack.length-1],cx=cur[0],cy=cur[1],nb=[];
    if(cx>0&&!visited[cy][cx-1])nb.push([cx-1,cy]);
    if(cx<9&&!visited[cy][cx+1])nb.push([cx+1,cy]);
    if(cy>0&&!visited[cy-1][cx])nb.push([cx,cy-1]);
    if(cy<5&&!visited[cy+1][cx])nb.push([cx,cy+1]);
    if(!nb.length){stack.pop();continue}
    const n=nb[Math.floor(rng()*nb.length)],nx=n[0],ny=n[1];
    walls[cy+ny+1][cx+nx+1]=0;walls[2*ny+1][2*nx+1]=0;visited[ny][nx]=true;stack.push([nx,ny]);
  }
  // Corredores mais LARGOS — igual ao servidor (src/game.js): derruba
  // ~40% das paredes com chão dos dois lados. Mesmo RNG, mesmo resultado.
  for(let y=1;y<11;y++)for(let x=1;x<19;x++){
    if(walls[y][x]){
      const horiz=!walls[y][x-1]&&!walls[y][x+1];
      const vert=!walls[y-1][x]&&!walls[y+1][x];
      if((horiz||vert)&&rng()<0.4)walls[y][x]=0;
    }
  }
  _mazeCache.set(key,walls);return walls;
}
// Parede é barreira — igual ao servidor: sem linha de visão, não há ataque.
function mazeHasLineOfSight(walls,x0,y0,x1,y1){
  const dist=Math.hypot(x1-x0,y1-y0);
  const steps=Math.max(1,Math.ceil(dist/8));
  for(let i=1;i<steps;i++){
    const t=i/steps;
    const tx=Math.floor((x0+(x1-x0)*t)/40),ty=Math.floor((y0+(y1-y0)*t)/40);
    if(tx<0||tx>=20||ty<0||ty>=12)return false;
    if(walls[ty][tx])return false;
  }
  return true;
}
function hasLOS(x0,y0,x1,y1){
  if(!hero||hero.location==='city'||hero.location==='luar')return true; // cidade e Luar são abertos, sem paredes
  const fl=isMestres()?mestresFloor():hero.floor;
  return mazeHasLineOfSight(mazeForFloor(fl,isMestres()),x0,y0,x1,y1);
}
function mazeHitsWall(walls,x,y,r){
  const pts=[[x-r,y-r],[x+r,y-r],[x-r,y+r],[x+r,y+r]];
  for(const p of pts){const tx=Math.floor(p[0]/40),ty=Math.floor(p[1]/40);if(tx<0||tx>=20||ty<0||ty>=12)return true;if(walls[ty][tx])return true}
  return false;
}
function mazeWallAt(tx,ty){
  if(!hero||hero.location==='city'||hero.location==='luar')return false;
  const fl=isMestres()?mestresFloor():hero.floor;
  return !!mazeForFloor(fl,isMestres())[ty][tx];
}
// ---- Asas — mesmo conteúdo de src/game.js ----
// 10 tipos; liberam com 7 ascensões. Cada asa: nível mínimo, % de sucesso,
// bônus e materiais (Pena, Núcleo, Chaos, Essência, Zen = ouro).
const WINGS=[ 
 { key: 'asaCeu', shape: 'feather', color2: '#facc15', name: 'Asa do Céu', icon: '🪽', rarity: 'Comum', level: 10, chance: 0.80, dmgPct: 0.20, hp: 50, mp: 30, def: 12, spdPct: 0.10, cost: { pena: 5, nucleo: 1, chaos: 1, essencia: 0, joia: 0, artefato: 0, zen: 500 }, color: '#f8fafc' }, 
 { key: 'asaAlma', shape: 'butterfly', color2: '#dbeafe', name: 'Asa da Alma', icon: '🪽', rarity: 'Incomum', level: 16, chance: 0.65, dmgPct: 0.38, hp: 90, mp: 60, def: 22, spdPct: 0.14, cost: { pena: 10, nucleo: 2, chaos: 2, essencia: 0, joia: 0, artefato: 0, zen: 1500 }, color: '#67e8f9' }, 
 { key: 'asaChaos', shape: 'spiky', color2: '#7f1d1d', name: 'Asa do Chaos', icon: '🪽', rarity: 'Raro', level: 22, chance: 0.50, dmgPct: 0.65, hp: 140, mp: 100, def: 36, spdPct: 0.18, cost: { pena: 16, nucleo: 6, chaos: 3, essencia: 5, joia: 0, artefato: 0, zen: 3000 }, color: '#ef4444' }, 
 { key: 'asaFenix', shape: 'flame', color2: '#dc2626', name: 'Asa da Fênix', icon: '🔥', rarity: 'Épico', level: 40, chance: 0.45, dmgPct: 0.85, hp: 200, mp: 140, def: 50, spdPct: 0.22, cost: { pena: 25, nucleo: 10, chaos: 5, essencia: 10, joia: 2, artefato: 0, zen: 6000 }, color: '#f97316' }, 
 { key: 'asaDragao', shape: 'dragon', color2: '#166534', name: 'Asa do Dragão', icon: '🐉', rarity: 'Lendário', level: 60, chance: 0.40, dmgPct: 1.10, hp: 280, mp: 190, def: 68, spdPct: 0.26, cost: { pena: 40, nucleo: 16, chaos: 8, essencia: 20, joia: 5, artefato: 1, zen: 10000 }, color: '#22c55e' }, 
 { key: 'asaCelestial', shape: 'celestial', color2: '#fff7cc', name: 'Asa Celestial', icon: '✨', rarity: 'Lendário', level: 80, chance: 0.35, dmgPct: 1.40, hp: 380, mp: 260, def: 90, spdPct: 0.30, cost: { pena: 60, nucleo: 25, chaos: 12, essencia: 35, joia: 10, artefato: 3, zen: 16000 }, color: '#facc15' }, 
 { key: 'asaAbismo', shape: 'shadow', color2: '#4c1d95', name: 'Asa do Abismo', icon: '🌑', rarity: 'Mítico', level: 110, chance: 1.00, dmgPct: 1.75, hp: 500, mp: 350, def: 115, spdPct: 0.34, diamondPrice: 80, cost: { pena: 0, nucleo: 0, chaos: 0, essencia: 0, joia: 0, artefato: 0, zen: 0 }, color: '#a855f7' }, 
 { key: 'asaDivinaTorre', shape: 'angel', color2: '#fffbeb', name: 'Asa Divina da Torre', icon: '👼', rarity: 'Mítico', level: 200, chance: 1.00, dmgPct: 3.00, hp: 1100, mp: 800, def: 220, spdPct: 0.50, diamondPrice: 300, cost: { pena: 0, nucleo: 0, chaos: 0, essencia: 0, joia: 0, artefato: 0, zen: 0 }, color: '#ffd700' }, 
 { key: 'asaFirmamento', shape: 'celestial', color2: '#0ea5e9', name: 'Asa do Firmamento', icon: '✨', rarity: 'Mítico', level: 150, chance: 1.00, dmgPct: 2.20, hp: 700, mp: 500, def: 150, spdPct: 0.40, diamondPrice: 120, cost: { pena: 0, nucleo: 0, chaos: 0, essencia: 0, joia: 0, artefato: 0, zen: 0 }, color: '#38bdf8' }, 
 { key: 'asaEterna', shape: 'eternal', color2: '#c026d3', name: 'Asa Eterna', icon: '👑', rarity: 'Mítico', level: 180, chance: 1.00, dmgPct: 2.60, hp: 900, mp: 650, def: 190, spdPct: 0.45, diamondPrice: 200, cost: { pena: 0, nucleo: 0, chaos: 0, essencia: 0, joia: 0, artefato: 0, zen: 0 }, color: '#f0abfc' },
];
const WING_MATS=[['pena','Pena 🪶'],['nucleo','Núcleo 💠'],['chaos','Chaos 🔮'],['essencia','Essência ✨'],['joia','Joia 🔷'],['artefato','Artefato 🏺'],['zen','Zen 🪙']];
function wingBonusClient(h){const o={dmgPct:0,hp:0,mp:0,def:0,spdPct:0};if(!h||!h.wing)return o;const w=WINGS.find(x=>x.key===h.wing);if(!w)return o;const lvl=(h.wingLevels&&h.wingLevels[h.wing])||1;const m=1+0.05*(lvl-1);o.dmgPct=w.dmgPct*m;o.hp=Math.floor(w.hp*m);o.mp=Math.floor(w.mp*m);o.def=Math.floor(w.def*m);o.spdPct=w.spdPct*m;return o}
function wingUpCost(lvl){return Math.floor(1000*Math.pow(1.5,(lvl||1)-1))}

// ===== Desenho de cada asa (modelo do print do Magno) =====
// Cada asa tem o SEU desenho, não um formato genérico: Céu = penas
// douradas, Alma = borboleta azul clara, Chaos = espinhos vermelhos,
// Fênix = chamas, Dragão = morcego verde, Celestial = penas radiantes,
// Sombria = morcego roxo, Divina = anjo branco/dourado, Trovão =
// raios azuis, Eterna = penas rosa/roxas. O mesmo desenho aparece no
// painel (SVG) e nas costas do herói (canvas, drawWingShapes).
function wingSVG(w){
  // Desenho de cada asa no painel: penas/veias/brilhos separados, borda
  // luminosa e orb central — cada modelo tem formato e cores próprios.
  const c=w.color||'#fff', c2=w.color2||'#888';
  // Mais bonita e chamativa: halo em gradiente na cor da asa, faíscas
  // brilhantes (✦) com animação de piscar e orbe central com brilho.
  // O id do gradiente usa a chave da asa (antes era "wg" repetido nos 10
  // SVGs da mesma página, e só o primeiro valia).
  const gid='wg-'+(w.key||'asa');
  const open=`<svg viewBox="0 0 120 84" width="84" height="59" xmlns="http://www.w3.org/2000/svg"><defs><radialGradient id="${gid}" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="${c}" stop-opacity=".65"/><stop offset="55%" stop-color="${c}" stop-opacity=".22"/><stop offset="100%" stop-color="${c}" stop-opacity="0"/></radialGradient><linearGradient id="${gid}l" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fff" stop-opacity=".9"/><stop offset="100%" stop-color="${c2}" stop-opacity=".9"/></linearGradient></defs><ellipse cx="60" cy="44" rx="54" ry="38" fill="url(#${gid})"/><ellipse cx="60" cy="44" rx="52" ry="36" fill="#fff" opacity=".12"/>`;
  const orb=`<circle cx="60" cy="46" r="9" fill="${c}" stroke="#fff" stroke-width="1.5"/><circle cx="60" cy="46" r="4" fill="#fff"/><circle cx="58" cy="44" r="1.4" fill="#fff"/><path class="wing-spark" d="M24 14 l1.6 4 4 1.6 -4 1.6 -1.6 4 -1.6 -4 -4 -1.6 4 -1.6 Z" fill="#fff"/><path class="wing-spark" d="M96 10 l1.3 3.2 3.2 1.3 -3.2 1.3 -1.3 3.2 -1.3 -3.2 -3.2 -1.3 3.2 -1.3 Z" fill="#fff"/><circle class="wing-spark" cx="90" cy="66" r="1.8" fill="#fff"/><circle class="wing-spark" cx="30" cy="68" r="1.4" fill="#fff"/><path class="wing-spark" d="M58 4 l1.2 3 3 1.2 -3 1.2 -1.2 3 -1.2 -3 -3 -1.2 3 -1.2 Z" fill="#fff"/><circle class="wing-spark" cx="14" cy="46" r="1.5" fill="#fff"/><circle class="wing-spark" cx="106" cy="44" r="1.5" fill="#fff"/><ellipse cx="60" cy="44" rx="56" ry="40" fill="none" stroke="${c}" stroke-width="1" opacity=".45"/>`;
  let one='';
  switch(w.shape||'feather'){
    case 'butterfly': // borboleta azul clara: 2 lóbulos + veias + manchas
      one=`<ellipse cx="38" cy="24" rx="21" ry="17" fill="${c}" opacity=".92" stroke="#7dd3fc" stroke-width="1.5"/><ellipse cx="40" cy="57" rx="15" ry="12" fill="${c}" opacity=".8" stroke="#7dd3fc" stroke-width="1.5"/><ellipse cx="36" cy="22" rx="10" ry="8" fill="#fff" opacity=".5"/><ellipse cx="38" cy="24" rx="5" ry="4" fill="#0ea5e9" opacity=".55"/><path d="M58 32 L38 26 M58 46 L40 50 M58 58 L42 56" stroke="#0284c7" stroke-width="1.2" fill="none"/><circle cx="30" cy="30" r="1.6" fill="#fff"/><circle cx="44" cy="20" r="1.2" fill="#fff"/>`;
      break;
    case 'spiky': // espinhos vermelhos / demoníacos: 5 pontas + nervuras
      one=`<path d="M58 48 L20 8 L32 32 L12 26 L28 46 L8 50 L32 58 L22 74 L42 60 L50 76 L58 56 Z" fill="${c}" stroke="${c2}" stroke-width="2" stroke-linejoin="round"/><path d="M58 48 L28 22 L40 44 M58 48 L20 44" stroke="${c2}" stroke-width="1.4" fill="none"/><path d="M58 48 L46 30" stroke="#fca5a5" stroke-width="1" fill="none"/><circle cx="26" cy="20" r="1.5" fill="#fff" opacity=".7"/>`;
      break;
    case 'flame': // chamas: 3 línguas de fogo em camadas
      one=`<path d="M56 54 C28 46 18 26 32 10 C37 22 43 24 43 12 C54 24 60 34 60 54 Z" fill="${c}" stroke="${c2}" stroke-width="1.5"/><path d="M56 54 C38 48 32 32 42 22 C47 32 52 40 56 54 Z" fill="#fde68a"/><path d="M56 54 C46 50 44 40 50 34 C53 42 55 48 56 54 Z" fill="#fff"/><circle cx="38" cy="20" r="1.5" fill="#fdba74"/>`;
      break;
    case 'dragon': // dragão: membrana de morcego larga + dedos + garras
      one=`<path d="M58 50 L18 14 L32 34 L24 52 L40 46 L44 64 L56 54 Z" fill="${c}" stroke="${c2}" stroke-width="2" stroke-linejoin="round"/><path d="M58 50 L34 32 M58 50 L44 48 M58 50 L28 46" stroke="${c2}" stroke-width="1.2"/><path d="M18 14 L14 10 M24 52 L20 56" stroke="${c2}" stroke-width="1.6"/><ellipse cx="40" cy="38" rx="6" ry="4" fill="#fff" opacity=".25"/>`;
      break;
    case 'shadow': // sombria: asa estreita e pontuda, varrida para trás
      one=`<path d="M58 52 L14 6 L28 32 L20 56 L38 44 L34 70 L48 52 L58 58 Z" fill="${c}" stroke="${c2}" stroke-width="2" stroke-linejoin="round"/><path d="M58 52 L30 28 M58 52 L40 48" stroke="${c2}" stroke-width="1.2"/><circle cx="24" cy="18" r="1.4" fill="#e9d5ff"/><path d="M58 52 L46 34" stroke="#d8b4fe" stroke-width="1" fill="none"/>`;
      break;
    case 'celestial': // penas radiantes longas, douradas/brancas
      one=`<ellipse cx="32" cy="28" rx="7" ry="26" fill="${c}" stroke="#fde68a" stroke-width="1" transform="rotate(30 32 28)"/><ellipse cx="43" cy="33" rx="6" ry="21" fill="${c2}" transform="rotate(15 43 33)"/><ellipse cx="52" cy="39" rx="5" ry="16" fill="#fff" opacity=".95"/><path d="M32 6 L34 46 M43 14 L44 50" stroke="#f59e0b" stroke-width="1"/><circle cx="60" cy="46" r="5" fill="#fde68a"/><circle cx="34" cy="14" r="1.4" fill="#fff"/>`;
      break;
    case 'angel': // anjo: penas brancas grandes com borda dourada
      one=`<ellipse cx="35" cy="28" rx="11" ry="24" fill="${c}" stroke="#facc15" stroke-width="1.5" transform="rotate(26 35 28)"/><ellipse cx="46" cy="35" rx="8" ry="18" fill="#fff" stroke="#facc15" transform="rotate(13 46 35)"/><ellipse cx="53" cy="41" rx="6" ry="13" fill="#fff" opacity=".95"/><path d="M35 8 L37 48 M46 18 L47 50" stroke="#facc15" stroke-width="1"/><circle cx="40" cy="16" r="1.5" fill="#fff"/>`;
      break;
    case 'storm': // raios azuis em zigue-zague
      one=`<path d="M58 52 L28 18 L42 20 L32 4 L56 30 L44 32 L58 52 Z" fill="${c}" stroke="#fff" stroke-width="1.2" stroke-linejoin="round"/><path d="M58 52 L42 28 L52 32" stroke="#e0f2fe" stroke-width="1.5" fill="none"/><circle cx="38" cy="12" r="1.6" fill="#fff"/><circle cx="48" cy="24" r="1.2" fill="#bae6fd"/>`;
      break;
    case 'eternal': // penas longas rosa/roxas em camadas + brilho
      one=`<ellipse cx="32" cy="28" rx="7" ry="26" fill="${c}" stroke="${c2}" stroke-width="1" transform="rotate(30 32 28)"/><ellipse cx="43" cy="33" rx="6" ry="21" fill="${c2}" transform="rotate(15 43 33)"/><ellipse cx="52" cy="39" rx="5" ry="16" fill="#f0abfc" opacity=".95"/><path d="M32 6 L34 46 M43 14 L44 50" stroke="${c2}" stroke-width="1"/><circle cx="60" cy="46" r="4" fill="#fdf4ff"/><circle cx="36" cy="12" r="1.4" fill="#fff"/>`;
      break;
    default: // feather: penas douradas em leque, como a Asa do Céu do print
      one=`<ellipse cx="34" cy="26" rx="9" ry="22" fill="${c}" stroke="#f59e0b" stroke-width="1" transform="rotate(32 34 26)"/><ellipse cx="45" cy="31" rx="8" ry="18" fill="${c}" stroke="#f59e0b" transform="rotate(15 45 31)"/><ellipse cx="53" cy="37" rx="6" ry="14" fill="#fff" opacity=".9"/><ellipse cx="26" cy="34" rx="5" ry="12" fill="${c}" opacity=".8" transform="rotate(48 26 34)"/><path d="M34 8 L36 44 M45 15 L46 46 M26 22 L28 42" stroke="#f59e0b" stroke-width="1"/><circle cx="38" cy="14" r="1.5" fill="#fff"/>`;
  }
  const other=`<g transform="translate(120,0) scale(-1,1)">${one}</g>`;
  return open+one+other+orb+'</svg>';
}

// ---- Skills por classe (aba Magias) — mesmo conteúdo de src/game.js ----
// 'dmg' = +% de dano por nível; 'def' = +defesa por nível; area = acerta
// monstros próximos (splash no servidor). O efeito vale em todo ataque,
// inclusive no Automático.
const CLASS_SKILLS={
 Guerreiro:[
  {key:'ataquePoderoso',name:'Ataque Poderoso',icon:'⚔️',effect:'dmg',per:0.25,area:false,desc:'Golpe pesado com a espada: +25% de dano por nível.'},
  {key:'defesaAbsoluta',name:'Defesa Absoluta',icon:'🛡️',effect:'def',per:8,area:false,desc:'Escudo impenetrável: +8 de defesa por nível, você aguenta muito mais.'},
  {key:'furiaGuerreiro',name:'Fúria do Guerreiro',icon:'🔥',effect:'dmg',per:0.12,area:false,desc:'Fúria em batalha: +12% de dano por nível e ataques mais rápidos.'},
 ],
 Arqueiro:[
  {key:'chuvaFlechas',name:'Chuva de Flechas',icon:'🌧️',effect:'dmg',per:0.20,area:true,desc:'Chuva de flechas cai sobre o alvo e monstros próximos: +20% de dano por nível.'},
  {key:'flechaRapida',name:'Flecha Rápida',icon:'🏹',effect:'dmg',per:0.15,area:false,desc:'Flechas mais rápidas: +15% de dano por nível.'},
  {key:'tiroCerteiro',name:'Tiro Certeiro',icon:'🎯',effect:'dmg',per:0.30,area:false,desc:'Tiro certeiro no ponto fraco: +30% de dano por nível.'},
 ],
 Mago:[
  {key:'bolaFogo',name:'Bola de Fogo',icon:'🔥',effect:'dmg',per:0.30,area:false,desc:'Bola de fogo que explode no alvo: +30% de dano por nível.'},
  {key:'meteoro',name:'Meteoro',icon:'☄️',effect:'dmg',per:0.25,area:true,desc:'Meteoro cai do céu e atinge o alvo e monstros próximos: +25% de dano por nível.'},
  {key:'explosaoArcana',name:'Explosão Arcana',icon:'💥',effect:'dmg',per:0.20,area:true,desc:'Explosão de magia arcana em área: +20% de dano por nível.'},
 ],
 Assassino:[
  {key:'ataqueFurtivo',name:'Ataque Furtivo',icon:'🗡️',effect:'dmg',per:0.25,area:false,desc:'Ataque pelas sombras: +25% de dano por nível.'},
  {key:'laminasSombrias',name:'Lâminas Sombrias',icon:'🌑',effect:'dmg',per:0.20,area:true,desc:'Lâminas sombrias cortam o alvo e monstros próximos: +20% de dano por nível.'},
  {key:'golpeFatal',name:'Golpe Fatal',icon:'💀',effect:'dmg',per:0.35,area:false,desc:'Golpe fatal: +35% de dano por nível, chance de acabar com o monstro.'},
 ],
 'Guardião':[
  {key:'muralhaSagrada',name:'Muralha Sagrada',icon:'🧱',effect:'def',per:10,area:false,desc:'Muralha sagrada: +10 de defesa por nível.'},
  {key:'protecaoDivina',name:'Proteção Divina',icon:'✨',effect:'def',per:6,area:false,desc:'Proteção divina: +6 de defesa por nível, você quase não sente os golpes.'},
  {key:'julgamentoSagrado',name:'Julgamento Sagrado',icon:'⚖️',effect:'dmg',per:0.20,area:false,desc:'Julgamento sagrado: +20% de dano por nível.'},
 ],
};
function classSkillEffectText(s,lvl){
  if(s.effect==='dmg')return '+'+Math.round(s.per*100*lvl)+'% de dano';
  return '+'+(s.per*lvl)+' de defesa';
}
// ---- Caminho pelo labirinto (BFS) para o Automático ----
// O Automático não anda em linha reta (ele travava nas paredes): ele calcula
// o caminho por lajes de chão do labirinto e segue os pontos, um por vez.
// Laje de saída / portal do andar: a laje de chão mais longe da entrada.
function tileOf(x,y){return [Math.floor(x/40),Math.floor(y/40)]}
function mazeExitTile(floor,ancestral){
  // ESCADA "Subir" — saída do andar, no topo do labirinto (como no print:
  // escada de pedra no canto superior direito, com "Subir ↑").
  // Mesma regra do servidor (src/game.js): laje de chão mais à direita
  // entre as lajes das 2 linhas de cima (a mais longe da entrada em empate).
  const walls=mazeForFloor(floor,ancestral);
  let best=[1,1],bd=-1;
  for(let ty=0;ty<=1;ty++)for(let tx=0;tx<20;tx++){
    if(walls[ty][tx])continue;
    const d=Math.abs(tx-11)+Math.abs(ty-11);
    if(tx>best[0]||(tx===best[0]&&d>bd)){bd=d;best=[tx,ty]}
  }
  if(bd<0){for(let ty=0;ty<12;ty++)for(let tx=0;tx<20;tx++){if(walls[ty][tx])continue;const d=Math.abs(tx-11)+Math.abs(ty-11);if(d>bd){bd=d;best=[tx,ty]}}}
  return best;
}
function stairsPos(){
  if(!hero||hero.location==='city')return null;
  const fl=isMestres()?mestresFloor():hero.floor;
  const [tx,ty]=mazeExitTile(fl,isMestres());
  return {x:tx*40+20,y:ty*40+20,tx,ty};
}
function bfsPathTo(tx,ty){
  if(!hero||hero.location==='city')return null;
  const fl=isMestres()?mestresFloor():hero.floor;
  const walls=mazeForFloor(fl,isMestres());
  const [sx,sy]=tileOf(hero.x,hero.y);
  if(sx===tx&&sy===ty)return [];
  const key=(x,y)=>x+','+y;
  const prev=new Map(), seen=new Set([key(sx,sy)]);
  const q=[[sx,sy]];
  while(q.length){
    const [cx,cy]=q.shift();
    if(cx===tx&&cy===ty){
      const path=[];let cur=key(tx,ty);
      while(cur!==key(sx,sy)){const [px,py]=cur.split(',').map(Number);path.unshift({x:px*40+20,y:py*40+20});cur=prev.get(cur)}
      return path;
    }
    for(const [nx,ny] of [[cx+1,cy],[cx-1,cy],[cx,cy+1],[cx,cy-1]]){
      if(nx<0||nx>=20||ny<0||ny>=12||walls[ny][nx]||seen.has(key(nx,ny)))continue;
      seen.add(key(nx,ny));prev.set(key(nx,ny),key(cx,cy));q.push([nx,ny]);
    }
  }
  return null;
}
// Estado do caminho do Automático: lista de pontos e o destino atual.
let autoPath=[], autoPathKey='', autoPathAt=0, autoPortalSent=false, portalSentAt=0, stairsSent=false, lastSkillFx=0;
function resetAutoPath(){autoPath=[];autoPathKey='';autoPortalSent=false;portalSentAt=0}
function followAutoPath(destTx,destTy,sp){
  // Recalcula o caminho se o destino mudou ou se o caminho acabou.
  const key=destTx+','+destTy;
  if(key!==autoPathKey||(!autoPath.length&&Date.now()-autoPathAt>800)){
    const p=bfsPathTo(destTx,destTy);
    autoPath=p||[];autoPathKey=key;autoPathAt=Date.now();
  }
  if(!autoPath.length)return {dx:0,dy:0};
  const wp=autoPath[0];
  const d=Math.hypot(wp.x-hero.x,wp.y-hero.y);
  if(d<10){autoPath.shift();return {dx:0,dy:0}}
  return {dx:(wp.x-hero.x)/d*sp,dy:(wp.y-hero.y)/d*sp};
}
// Se o herói salvo estiver dentro de uma parede (ex.: save antigo em (400,420),
// que no labirinto novo é parede), volta para a entrada do labirinto.
function snapHeroToMaze(){
  if(!hero||hero.location==='city'||hero.location==='luar')return;
  const fl=isMestres()?mestresFloor():hero.floor;
  if(mazeHitsWall(mazeForFloor(fl,isMestres()),hero.x,hero.y,10)){hero.x=MAZE_SPAWN.x;hero.y=MAZE_SPAWN.y}
}
// Névoa salva no SERVIDOR (hero.cleared, por andar) + no aparelho.
// Ao entrar, junta o que o servidor tem com o que o aparelho tem — por isso
// um andar já aberto continua aberto para sempre, mesmo trocando de aparelho
// ou apagando o save local: o servidor devolve as lajes clareadas.
function mergeClearedFromHero(){
  if(!hero||!hero.cleared)return;
  let changed=false;
  for(const fk of Object.keys(hero.cleared)){
    for(const tile of (hero.cleared[fk]||[])){const k=fk+':'+tile;if(!cleared.has(k)){cleared.add(k);changed=true}}
  }
  if(changed)localStorage.setItem('torre_cleared',JSON.stringify([...cleared]));
}
// Zoom da câmera: FIXO 0.56x em TODOS os lugares (cidade, torre, Ancestral).
// A rua/laje tem o mesmo tamanho em todo lugar — do jeito que é no andar da
// torre, é na cidade também. Não muda de um lugar para o outro.
const cv=document.getElementById('cv');
let ctx=cv.getContext('2d');
const CLASSES={Guerreiro:{c:'#c0392b',e:'🛡️'},Arqueiro:{c:'#27ae60',e:'🏹'},Mago:{c:'#8e44ad',e:'🔮'},Assassino:{c:'#2c3e50',e:'🗡️'},'Guardião':{c:'#f1c40f',e:'✨'}};
// ADM é a CONTA 'sacola', não o nome do herói: o herói do Magno se
// chama "SacoLa", mas se o nome do herói mudar, o ADM não pode sumir.
// Checa o login da conta (hero.account ou o token) — o servidor checa
// do mesmo jeito, pelo login.
function isAdmin(){const acc=(hero&&hero.account)||tokenUser()||'';return String(acc).toLowerCase()==='sacola'}
// ===== Sprite do Guerreiro do Magno (folha enviada por ele, 7x13, grade medida) =====
// public/sprites.js (carregado antes deste arquivo) define window.GUERREIRO_SPRITE
// (data URL PNG com fundo preto removido) e window.GUERREIRO_ATLAS.
// Andar: cima=linha 0, baixo=1, direita=3, esquerda=4 (linha 2 = direita parado).
// Ataque: cima=5, baixo=6, direita=7, esquerda=8. Morte: cima=9, baixo=10, direita=11, esquerda=12.
// Se a imagem falhar, o herói volta para o desenho em canvas de antes.
const guerreiroImg=new Image(); let guerreiroReady=false;
if(window.GUERREIRO_SPRITE){guerreiroImg.onload=()=>{guerreiroReady=true};guerreiroImg.onerror=()=>{guerreiroReady=false};guerreiroImg.src=window.GUERREIRO_SPRITE}
const G_ATLAS=window.GUERREIRO_ATLAS||{cols:7,rows:13,cellW:68,cellH:56,walk:{up:0,down:1,right:3,left:4},idleRight:2,attack:{up:5,down:6,right:7,left:8},death:{up:9,down:10,right:11,left:12}};
// ===== Sprite do Arqueiro do Magno (folha enviada por ele, 11x8, grade medida) =====
// public/sprites.js define window.ARQUEIRO_SPRITE (data URL PNG com fundo preto
// removido por flood-fill, igual ao Guerreiro) e window.ARQUEIRO_ATLAS.
// Andar: cima=linha 0, baixo=1, direita=2, esquerda=3 (11 frames cada).
// Ataque: cima=4, baixo=5, direita=6, esquerda=7 (cima/baixo usam os 7
// primeiros frames; as colunas 7-10 dessas linhas sao a morte da folha).
// Morte: linha 8, frames 0-3 (baixo/direita) e 4-7 (cima/esquerda).
// PARADO: sem animacao de pernas — fica no frame 0 e so respira
// (sobe/desce ~1px, devagar). Antes ciclavam os frames 0,1,2,1 do
// andar e ele ficava pulando de lado e de costas quando parado.
// Se a imagem falhar, o heroi volta para o desenho em canvas de antes.
const arqueiroImg=new Image(); let arqueiroReady=false;
if(window.ARQUEIRO_SPRITE){arqueiroImg.onload=()=>{arqueiroReady=true};arqueiroImg.onerror=()=>{arqueiroReady=false};arqueiroImg.src=window.ARQUEIRO_SPRITE}
const A_ATLAS=window.ARQUEIRO_ATLAS||{cols:11,rows:9,cellW:68,cellH:72,walk:{up:0,down:1,right:2,left:3},attack:{up:4,down:5,right:6,left:7},death:{up:8,down:8,right:8,left:8},deathFrames:{up:[4,5,6,7],down:[0,1,2,3],right:[0,1,2,3],left:[4,5,6,7]}};
let heroDir='down', heroMoving=false, heroAtkStart=0, heroDeadStart=0;
function doAttack(monsterId){heroAtkStart=Date.now();socket.emit('attack',{monsterId})}
// Abrir baú com trava anti-spam (o servidor também só abre 1 vez por baú).
let _lastChestOpen=0;
function tryOpenChest(chestId){if(!socket)return;if(Date.now()-_lastChestOpen<800)return;_lastChestOpen=Date.now();socket.emit('openChest',{chestId})}
// ===== Loot do baú em grade: imagem, cor, raridade, slot e status do item =====
// O servidor manda 'chestLoot' só para quem abriu o baú, com o ouro e o item.
// Cada carta mostra o emoji do slot (a "imagem" do item), a cor da raridade,
// a qualidade/raridade, o slot onde equipa e os status (poder, +).
const SLOT_ICON={Elmo:'🪖',Peito:'👕','Calça':'👖',Botas:'👢',Luvas:'🧤',Arma:'⚔️',Escudo:'🛡️',Colar:'📿',Anel:'💍',Anel2:'💍'};
// ===== Armas específicas por classe (igual ao servidor, src/game.js) =====
// Guerreiro = Espada ⚔️, Arqueiro = Arco 🏹, Mago = Cajado 🪄,
// Assassino = Adagas 🗡️, Guardião = Maça Sagrada 🔨. Cada herói só usa
// a arma da sua classe — o drop, o baú, a loja, a forja e o ADM já criam
// a arma certa; aqui é só o desenho / ícone e a comparação.
const WEAPON_BY_CLASS={Guerreiro:{type:'Espada',icon:'⚔️'},Arqueiro:{type:'Arco',icon:'🏹'},Mago:{type:'Cajado',icon:'🪄'},Assassino:{type:'Adagas',icon:'🗡️'},'Guardião':{type:'Maça Sagrada',icon:'🔨'}};
function weaponOf(it){if(!it||it.slot!=='Arma')return null;return WEAPON_BY_CLASS[it.weaponClass||(hero&&hero.className)]||WEAPON_BY_CLASS.Guerreiro}
// Ícone do item: a arma mostra o ícone DA ARMA da classe (arco, cajado...),
// não o ⚔️ genérico; os outros slots usam o emoji do slot.
function itemIcon(it){const w=weaponOf(it);return w?w.icon:(SLOT_ICON[it.slot]||'📦')}
// Dano da arma: 15% da pontuação do item (poder com fortalecimento) —
// o MESMO número que o servidor soma no dano por golpe. Armadura e os
// outros slots não dão dano (dão Poder) — devolve 0 para eles.
function itemDmg(it){if(!it||it.slot!=='Arma')return 0;return Math.floor((it.power||0)*(1+0.1*(it.plus||0))*0.15)}
// Diferença de dano ao trocar a arma equipada por esta (novo − equipado).
function dmgDiff(it){const cur=(hero.equipment||{})[it.slot];if(!cur)return itemDmg(it);return itemDmg(it)-itemDmg(cur)}
function showChestLoot(d){
  if(!d)return;
  window._lastChestLoot=d; // guarda o loot para a comparação detalhada
  const it=d.item;
  const goldCard=`<div class="loot-card" style="border-color:#f5c542"><div class="loot-img">🪙</div><div class="loot-name" style="color:#f5c542">Ouro</div><div class="loot-rar">Moeda</div><div class="loot-stat">+${fmt(d.gold||0)} de ouro</div></div>`;
  let itemCard='';
  if(it){
    const col=RAR[it.rarity]||'#fff';
    const cur=(hero.equipment||{})[it.slot];
    const cmp=cmpText(it);
    // Toque no item = comparação completa: mostra se é bom ou não, com a
    // diferença em vermelho (pior) ou verde (melhor), igual ao inventário.
    itemCard=`<div class="loot-card ${glowCls(it.rarity)}" style="border-color:${col};color:${col};cursor:pointer" onclick="showChestCompare()"><div class="loot-img">${itemIcon(it)}</div><div class="loot-name">${it.name}</div><div class="loot-rar">${it.rarity}${it.slot==='Arma'&&weaponOf(it)?' · '+weaponOf(it).type+' ('+(it.weaponClass||hero.className)+')':''}</div><div class="loot-slot">Slot: ${it.slot} ${itemIcon(it)}</div><div class="loot-stat">Poder: ${it.power} · +${it.plus||0}${it.slot==='Arma'?` · ⚔️ Dano: ${itemDmg(it)}`:''}</div><div class="loot-stat" style="color:#e6e0f5">${cmp}</div><div class="loot-stat" style="color:#facc15;font-weight:700">👆 Toque no item para ver a comparação completa</div><button onclick="event.stopPropagation();equip('${it.id}');closePanel()" style="margin-top:6px">Equipar</button></div>`;
  } else if(d.full){
    itemCard=`<div class="loot-card"><div class="loot-img">🎒</div><div class="loot-name">Mochila cheia!</div><div class="loot-stat">O item do baú não coube (40). Venda ou equipe algo para abrir espaço.</div></div>`;
  }
  openPanel('🎁 Baú aberto!',`<p class="panel-intro">Você ganhou:</p><div class="loot-grid">${goldCard}${itemCard}</div>`);
}
// Comparação completa do item do baú com o equipado do mesmo slot:
// mostra se o item é bom ou não, a diferença em vermelho (▼ pior) ou
// verde (▲ melhor), com os status dos dois lado a lado.
function showChestCompare(){
  const d=window._lastChestLoot, it=d&&d.item;
  if(!it)return;
  const col=RAR[it.rarity]||'#fff';
  const cur=(hero.equipment||{})[it.slot];
  const a=cmpScore(it), b=cur?cmpScore(cur):0, diff=a-b;
  const verdict=!cur
    ?{t:'✨ SLOT LIVRE — sem item equipado, equipa direto!',c:'#22c55e'}
    :diff>0?{t:'▲ MELHOR — vale a pena equipar!',c:'#22c55e'}
    :diff<0?{t:'▼ PIOR — não vale trocar pelo equipado',c:'#ef4444'}
    :{t:'= IGUAL ao equipado',c:'#9ca3af'};
  const diffTxt=!cur?'—':(diff>0?'+'+diff.toFixed(1):diff.toFixed(1));
  const diffCol=!cur?'#e6e0f5':diff>0?'#22c55e':diff<0?'#ef4444':'#9ca3af';
  // Dano da arma, número por número: o equipado dá X de dano, o novo dá
  // Y, e a diferença mostra quanto o dano SOBE (▲ verde) ou DESCE
  // (▼ vermelho) por golpe ao trocar. É o dano de verdade: o servidor
  // soma esse número no ataque. Armadura não dá dano — só Poder.
  const isW=it.slot==='Arma', nd=isW?itemDmg(it):0, od=isW&&cur?itemDmg(cur):0, dd=isW?(cur?nd-od:nd):0;
  const dmgLine=!isW?'':!cur?`<div class="loot-stat" style="color:#22c55e;font-weight:700">⚔️ Dano da arma: ${nd} por golpe (sem arma equipada)</div>`
    :dd>0?`<div class="loot-stat" style="color:#22c55e;font-weight:700">▲ +${dd} de dano por golpe — o equipado dá ${od}, este dá ${nd}</div>`
    :dd<0?`<div class="loot-stat" style="color:#ef4444;font-weight:700">▼ ${dd} de dano por golpe — o equipado dá ${od}, este dá ${nd}</div>`
    :`<div class="loot-stat" style="color:#9ca3af;font-weight:700">= Mesmo dano por golpe (${nd})</div>`;
  openPanel('🎁 Comparar item do baú',`
  <div class="inv-detail" style="border-color:${col}">
   <div class="loot-img">${itemIcon(it)}</div>
   <div class="loot-name" style="color:${col}">${it.name}${it.plus?` +${it.plus}`:''}</div>
   <div class="loot-rar" style="color:${col}">${it.rarity} · Slot: ${it.slot} ${itemIcon(it)}${isW&&weaponOf(it)?` · ${weaponOf(it).type} — só ${it.weaponClass||hero.className}`:''}</div>
   <div class="cmp-verdict" style="color:${verdict.c}">${verdict.t}</div>
   ${dmgLine}
   <div class="cmp-table">
    <div class="cmp-row cmp-head"><span></span><span>Novo item</span><span>Equipado</span></div>
    <div class="cmp-row"><span>Poder</span><b>${it.power}</b><b>${cur?cur.power:'—'}</b></div>
    ${isW?`<div class="cmp-row"><span>⚔️ Dano</span><b>${nd}</b><b>${cur?od:'—'}</b></div>`:''}
    <div class="cmp-row"><span>Fortalecimento</span><b>+${it.plus||0}</b><b>${cur?'+'+(cur.plus||0):'—'}</b></div>
    <div class="cmp-row"><span>Pontuação</span><b>${a.toFixed(1)}</b><b>${cur?b.toFixed(1):'—'}</b></div>
    <div class="cmp-row"><span>Diferença</span><b style="color:${diffCol}">${diffTxt}</b><b>${cur?cur.name:'—'}</b></div>
   </div>
   <div class="loot-stat">Vale 🪙 ${fmtBR(itemValue(it))} de ouro</div>
   <div class="tabs" style="justify-content:center">
    <button onclick="equip('${it.id}');closePanel()">Equipar</button>
    <button onclick="showChestLoot(window._lastChestLoot)">← Voltar ao baú</button>
   </div>
  </div>`);
}
function drawGuerreiroSprite(x,y,scale,glow,st){
  if(!guerreiroReady)return false;
  const A=G_ATLAS, now=Date.now();
  let row, frame;
  // CORREÇÃO: usar ?? (não ||) — walk.up é 0 e 0||x cai para a linha de baixo.
  // Era esse o bug do Magno: andar para trás (cima, linha 0) mostrava a linha 1 (frente).
  if(st.deadStart){row=(A.death[st.dir]??A.death.down);frame=Math.min(6,Math.floor((now-st.deadStart)/120));}
  else if(st.atkStart&&now<st.atkStart+490){row=(A.attack[st.dir]??A.attack.down);frame=Math.min(6,Math.floor((now-st.atkStart)/70));}
  // ANDAR NO CHÃO, SEM PULO: só os frames 0-3 do andar (topo medido no
  // atlas: variação de no máximo 1px entre eles); os frames 4-6 sobem
  // até 2px e somavam ao pulo. As pernas mexem, o corpo fica no chão.
  else if(st.moving){row=(A.walk[st.dir]??A.walk.down);frame=Math.floor(now/120)%4;}
  else if(st.dir==='right'){row=A.idleRight;frame=0;}
  else{row=(A.walk[st.dir]??A.walk.down);frame=0;}
  const cw=A.cellW, ch=A.cellH, dw=68*scale, dh=56*scale;
  // Respiracao quando parado: sobe/desce ~1px, devagar (ciclo ~5,6s).
  // So quando parado — andando, atacando ou morto nao respira.
  const br=(!st.moving&&!st.deadStart&&!(st.atkStart&&now<st.atkStart+490))?Math.sin(now/900)*0.8*scale:0;
  ctx.save();
  // Nítido: sem suavização ao desenhar o sprite (a suavização borrava as
  // bordas e deixava o herói parecendo transparente/furado).
  ctx.imageSmoothingEnabled=false;
  ctx.fillStyle='rgba(0,0,0,.45)';ctx.beginPath();ctx.ellipse(x,y+13*scale,13*scale,4.5*scale,0,0,7);ctx.fill();
  // Asas nas costas do Guerreiro (atrás do sprite da folha).
  if(st.wing){const _w=WINGS.find(v=>v.key===st.wing);if(_w){ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);drawWingShapes(_w,st.dir||'down');ctx.restore()}}
  const aura=(hero&&glow!==false)?fullSetAura():null;
  if(aura){ctx.save();ctx.strokeStyle=RAR[aura];ctx.globalAlpha=.85;ctx.lineWidth=2.5;ctx.shadowColor=RAR[aura];ctx.shadowBlur=12;ctx.beginPath();ctx.ellipse(x,y+13*scale,18*scale,6*scale,0,0,7);ctx.stroke();ctx.restore()}
  ctx.drawImage(guerreiroImg, frame*cw, row*ch, cw, ch, x-dw/2, y+13*scale-dh+br, dw, dh);
  ctx.restore();
  return true;
}
function drawArqueiroSprite(x,y,scale,glow,st){
  if(!arqueiroReady)return false;
  const A=A_ATLAS, now=Date.now();
  let row, frame;
  // Usar ?? (nao ||) — walk.up e 0 e 0||x cairia para a linha de baixo.
  if(st.deadStart){row=A.death[st.dir]??A.death.down;const df=(A.deathFrames&&A.deathFrames[st.dir])||[0,1,2,3];frame=df[Math.min(3,Math.floor((now-st.deadStart)/180))];}
  else if(st.atkStart&&now<st.atkStart+490){row=(A.attack[st.dir]??A.attack.down);frame=Math.min(6,Math.floor((now-st.atkStart)/70));}
  // ANDAR NO CHÃO, SEM PULO: os frames 0 e 4 do andar do Arqueiro têm o
  // arco/cabeça até 10px mais alto que os outros (medido no atlas: topo
  // 2-3px contra 10-15px nos demais) — ciclar todos os 11 frames fazia a
  // cabeça subir e descer 10px a cada passo, parecendo um pulo, e batendo
  // no nome. Andando, só os frames estáveis 1,2,3,5,6,7,8,9 (topo 10-15px,
  // variação de no máximo 3px): as pernas mexem, o corpo fica no chão.
  // ANDAR NO CHAO, SEM PULO (v55): o frame 0 NAO e o parado nem do andar.
  // Medido no atlas: o frame 0 tem o topo 6-10px mais alto (cima 7, direita 2,
  // esquerda 7, contra 10-15px nos frames de andar). Como heroMoving liga/desliga
  // a cada quadro parado num waypoint, parar no frame 0 fazia a cabeca dar um
  // pulo de ~8px no meio do andar. Parado usa o frame 1 (topo igual ao andar:
  // cima 14, baixo 15, direita 12, esquerda 13) e o andar usa so frames com o
  // topo variando no maximo 1px por direcao — pernas mexem, cabeca nao sobe.
  else if(st.moving){row=(A.walk[st.dir]??A.walk.down);const _wf=(st.dir==='right')?[1,2,3,5,8]:(st.dir==='left')?[1,2,5,6,7,8,9]:[1,2,3,5,6,7,8,9];frame=_wf[Math.floor(now/110)%_wf.length];}
  else{row=(A.walk[st.dir]??A.walk.down);frame=1;} // PARADO: frame 1, cabeca na mesma altura do andar, sem pulo.
  const cw=A.cellW, ch=A.cellH, dw=68*scale, dh=72*scale;
  // Respiracao quando parado: sobe/desce ~1px, devagar (ciclo ~5,6s).
  // So quando parado — andando, atacando ou morto nao respira.
  const br=(!st.moving&&!st.deadStart&&!(st.atkStart&&now<st.atkStart+490))?Math.sin(now/900)*0.8*scale:0;
  ctx.save();
  ctx.imageSmoothingEnabled=false;
  ctx.fillStyle='rgba(0,0,0,.45)';ctx.beginPath();ctx.ellipse(x,y+13*scale,13*scale,4.5*scale,0,0,7);ctx.fill();
  // Asas nas costas do Arqueiro (atras do sprite da folha).
  if(st.wing){const _w=WINGS.find(v=>v.key===st.wing);if(_w){ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);drawWingShapes(_w,st.dir||'down');ctx.restore()}}
  const aura=(hero&&glow!==false)?fullSetAura():null;
  if(aura){ctx.save();ctx.strokeStyle=RAR[aura];ctx.globalAlpha=.85;ctx.lineWidth=2.5;ctx.shadowColor=RAR[aura];ctx.shadowBlur=12;ctx.beginPath();ctx.ellipse(x,y+13*scale,18*scale,6*scale,0,0,7);ctx.stroke();ctx.restore()}
  ctx.drawImage(arqueiroImg, frame*cw, row*ch, cw, ch, x-dw/2, y+13*scale-dh+br, dw, dh);
  ctx.restore();
  return true;
}
const RAR={Normal:'#bdc3c7',Incomum:'#2ecc71',Raro:'#3b82f6','Épico':'#a855f7','Lendário':'#f59e0b','Mítico':'#ef4444',Divino:'#ffd700'};
// ===== Tiles do Magno (3 folhas: grama, água, árvores) — public/tiles.js =====
// Grama: chão verde + estradas de terra. Água: lago + cachoeira animados.
// Árvores: linha 0 = folhas caindo, linha 1 = pássaro azul voando.
// Se algum atlas falhar, o jogo volta para o desenho em canvas de antes.
const tileImgs={};
function loadTiles(key,src){if(!src)return;const im=new Image();im.onload=()=>{tileImgs[key]=im};im.onerror=()=>{delete tileImgs[key]};im.src=src}
loadTiles('ground',window.TILES_GROUND);loadTiles('water',window.TILES_WATER);
loadTiles('waterfall',window.TILES_WATERFALL);loadTiles('objects',window.TILES_OBJECTS);
loadTiles('trees',window.TILES_TREES);
loadTiles('natureGrass',window.NATURE_GRASS);loadTiles('natureFence',window.NATURE_FENCE);
const TILES_META=window.TILES_META||{ground:{names:[],cols:8},water:{names:[],cols:11},waterfall:{names:[],cols:4},objects:{names:[],cols:4},trees:{names:[],cols:6}};
function drawGroundTile(name,tx,ty){const im=tileImgs.ground;if(!im)return false;const i=TILES_META.ground.names.indexOf(name);if(i<0)return false;ctx.drawImage(im,(i%8)*40,Math.floor(i/8)*40,40,40,tx*40,ty*40,40,40);return true}
function drawWaterTile(frame,tx,ty){const im=tileImgs.water;if(!im)return false;ctx.drawImage(im,(frame%11)*40,0,40,40,tx*40,ty*40,40,40);return true}
function drawObj(name,x,y,size){const im=tileImgs.objects;if(!im)return;const i=TILES_META.objects.names.indexOf(name);if(i<0)return;ctx.drawImage(im,(i%4)*80,Math.floor(i/4)*80,80,80,x-size/2,y-size,size,size)}
function drawTreeSprite(row,frame,x,y){const im=tileImgs.trees;if(!im)return false;ctx.drawImage(im,frame*56,row*84,56,84,x-28,y-84,56,84);return true}
// Natureza da folha nova do Magno: SO grama lisa + cerca de madeira.
// Grama = 1o tile da 3a linha; cerca = cerca de madeira da 4a linha.
// Chão SEM grade: o tile 48x48 tem uma borda escura embutida na imagem —
// corta 3px de cada lado para o chão ficar todo verde e liso, sem
// quadrados nem linhas. O tile continua o mesmo que o Magno mandou.
function drawNatureGrass(tx,ty){const im=tileImgs.natureGrass;if(!im)return false;ctx.drawImage(im,3,3,42,42,tx*40,ty*40,40,40);return true}
function drawNatureFence(x,y,w){const im=tileImgs.natureFence;if(!im)return false;const h=w*37/96;ctx.drawImage(im,x-w/2,y-h/2,w,h);return true}
// (O lago e a cachoeira foram removidos da cidade a pedido do Magno.)
function fmt(v){if(v<1000)return ''+Math.floor(v);const u=[[1e18,'Qi'],[1e15,'Qa'],[1e12,'T'],[1e9,'B'],[1e6,'m'],[1e3,'k']];for(const[n,s]of u)if(v>=n){const x=v/n;return (x>=100?Math.floor(x):x.toFixed(1).replace(/\.0$/,''))+s}return ''+Math.floor(v)}
// Ouro compacto no estilo dos prints (2,28k — vírgula, como em pt-BR).
function fmtBR(v){return fmt(v).replace('.',',')}
function toast(t){const e=document.getElementById('toast');e.textContent=t;e.style.display='block';setTimeout(()=>e.style.display='none',2600)}
function show(){const aw=document.getElementById('authWrap');if(aw)aw.style.display='none';const bg=document.getElementById('authBg');if(bg)bg.style.display='none';document.getElementById('game').style.display='flex'}
// ===== Telas de acesso: login / criar conta / escolher personagem =====
// Estilo das referências do Magno: castelo noturno, painel dourado.
// Fluxo: login entra direto (herói já existe) · criar conta vai para a
// seleção de personagem, onde escolhe a classe e o nome do herói.
const CLASS_STATS={
 Guerreiro:{weapons:'Espada · Machado · Escudo · corpo a corpo',atk:58,def:99,vida:92,mana:28,vel:52,alc:22,basic:'Golpe Pesado',basicDesc:'Golpe · Recarga 0.6s'},
 Arqueiro:{weapons:'Arco · Flecha · longo alcance',atk:84,def:42,vida:58,mana:48,vel:78,alc:92,basic:'Flecha Dupla',basicDesc:'Flecha · Recarga 0.5s'},
 Mago:{weapons:'Cajado · Grimório · magia',atk:95,def:28,vida:48,mana:96,vel:45,alc:85,basic:'Bola de Fogo',basicDesc:'Magia · Recarga 0.8s'},
 Assassino:{weapons:'Adagas · corpo a corpo · furtivo',atk:88,def:34,vida:55,mana:55,vel:96,alc:30,basic:'Apunhalada',basicDesc:'Golpe · Recarga 0.4s'},
 'Guardião':{weapons:'Relíquia · Escudo Sagrado · defesa',atk:58,def:98,vida:95,mana:62,vel:42,alc:35,basic:'Proteção Divina',basicDesc:'Escudo · Recarga 1.0s'},
};
let selClass='Guerreiro', regPending=null, pendingHero=null;
function showAuthView(v){
 const aw=document.getElementById('authWrap');if(aw)aw.style.display='flex';
 const bg=document.getElementById('authBg');if(bg)bg.style.display='block';
 document.getElementById('game').style.display='none';
 for(const id of ['login','register','charselect'])document.getElementById(id).style.display=id===v?'block':'none';
 if(v==='charselect')renderCharSelect();
}
function togglePass(id,btn){
 const i=document.getElementById(id);if(!i)return;
 i.type=i.type==='password'?'text':'password';
 if(btn)btn.textContent=i.type==='password'?'👁️':'🙈';
}
function forgotPass(){toast(T('forgotToast'))}
function loadSavedLogin(){
 try{const s=JSON.parse(localStorage.getItem('torre_saved_login')||'null');
  if(s&&s.user){document.getElementById('user').value=s.user;document.getElementById('pass').value=s.pass||'';document.getElementById('saveLogin').checked=true}
 }catch(e){}
}
loadSavedLogin();setLang(lang);
function saveLoginPref(u,p){
 try{
  if(document.getElementById('saveLogin').checked)localStorage.setItem('torre_saved_login',JSON.stringify({user:u,pass:p}));
  else localStorage.removeItem('torre_saved_login');
 }catch(e){}
}
async function authLogin(){
 // Login em minúsculas: o teclado do celular capitaliza a primeira
 // letra ("Sacola") e o servidor não diferenciava — caía em "Usuário
 // ou senha errados" mesmo com a senha certa. O servidor também aceita
 // qualquer capitalização, isto aqui é só uma segunda proteção.
 const u=document.getElementById('user').value.trim().toLowerCase(),p=document.getElementById('pass').value;
 const err=document.getElementById('loginErr');err.textContent='';
 if(!u||!p){err.textContent='Digite login e senha.';return}
 // Antes: se a rede falhasse (ex.: o Render grátis estava dormindo e
 // acordando), o fetch estourava sem try/catch — o botão parecia morto,
 // sem mensagem nenhuma, e o Magno não sabia o que tinha acontecido.
 const btn=document.getElementById('btnLogin');btn.disabled=true;
 err.textContent='Conectando ao servidor...';
 try{
  const r=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:u,password:p})});
  let j={}; try{j=await r.json()}catch(e){j={}}
  if(!r.ok){err.textContent=j.error||'Erro ao entrar. Toque de novo.';return}
  saveLoginPref(u,p);
  token=j.token;localStorage.setItem('torre_token',token);
  // Conta nova: ainda não tem herói -> vai para a seleção de personagem
  // (escolher classe + digitar o NOME DO HERÓI, separado do login).
  // Versão antiga: até 2 heróis por conta — busca a lista de personagens
  // (GET /api/characters). Se o backend ainda não tem essa rota, cai no
  // fluxo antigo (um herói por conta, vindo do login).
  const hasChars=await loadCharacters();
  if(hasChars){document.getElementById('heroName').value='';showAuthView('charselect');return}
  if(j.needsCharacter||!j.hero){pendingHero={username:u,password:p};document.getElementById('heroName').value='';showAuthView('charselect');return}
  hero=j.hero;startGame();
 }catch(e){
  err.textContent='Sem conexão com o servidor. O servidor pode estar acordando — aguarde uns segundos e toque em ENTRAR NO JOGO de novo.';
 }finally{btn.disabled=false}
}
document.getElementById('btnLogin').onclick=authLogin;
document.getElementById('pass').addEventListener('keydown',e=>{if(e.key==='Enter')authLogin()});
// Criar conta: pede LOGIN + SENHA + EMAIL. Depois de criar, volta
// AUTOMATICAMENTE para a tela de login — o herói só é criado depois,
// na seleção de personagem (após entrar com login e senha).
document.getElementById('btnToChar').onclick=async()=>{
 const u=document.getElementById('regUser').value.trim().toLowerCase(),
       em=document.getElementById('regEmail').value.trim().toLowerCase(),
       p=document.getElementById('regPass').value,
       p2=document.getElementById('regPass2').value;
 const err=document.getElementById('regErr');err.textContent='';
 if(!u){err.textContent='Escolha um login.';return}
 if(!em||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)){err.textContent='Digite um email válido.';return}
 if(p.length<8){err.textContent='A senha precisa de no mínimo 8 caracteres.';return}
 if(p!==p2){err.textContent='As senhas não são iguais.';return}
 let r,j;
 try{
  r=await fetch('/api/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:u,password:p,email:em})});
  j=await r.json();
 }catch(e){err.textContent='Sem conexão com o servidor. Aguarde e toque de novo.';return}
 if(!r.ok){err.textContent=j.error||'Erro ao criar a conta.';return}
 // Conta criada: volta sozinha para o login.
 document.getElementById('user').value=u;
 document.getElementById('pass').value='';
 document.getElementById('loginErr').textContent='';
 showAuthView('login');
 toast('Conta criada! Agora entre com login e senha.');
};
let _myChars=[];
function renderCharSelect(){
 const ex=document.getElementById('charExisting');
 if(ex){
  if(_myChars.length){
   ex.innerHTML=`<div class="char-exist-title">Seus heróis (${_myChars.length}/2) — toque para entrar:</div>`+_myChars.map((c,i)=>{const nm=c.name||c.username||('Herói '+(i+1));return `<button class="char-exist" onclick="selectCharacter(${i})"><span class="ci">${(CLASSES[c.className]||{}).e||'🛡️'}</span><span><b>${nm}</b><small>${c.className||''}${c.level?(' · Nv '+c.level):''}</small></span></button>`}).join('')+(_myChars.length>=2?'<p class="char-exist-note">Você já tem 2 heróis — o máximo por conta.</p>':'');
  } else ex.innerHTML='';
 }
 const bottom=document.querySelector('.char-bottom');
 if(bottom)bottom.style.display=_myChars.length>=2?'none':'flex';
 const list=document.getElementById('charList');
 list.innerHTML=Object.keys(CLASSES).map(c=>`<button class="char-item${c===selClass?' sel':''}" onclick="selCharClass('${c}')"><span class="ci">${CLASSES[c].e}</span><span><b>${c}</b><small>Novo personagem</small></span></button>`).join('');
 const st=CLASS_STATS[selClass];
 document.getElementById('charStats').innerHTML=`
  <h3><span class="cls-ic">✦</span> ${selClass}</h3>
  <div class="char-weapons">${st.weapons}</div>
  ${[['⚔️ Ataque',st.atk,'#f97316'],['🛡️ Defesa',st.def,'#38bdf8'],['❤️ Vida',st.vida,'#ef4444'],['💧 Mana',st.mana,'#3b82f6'],['⚡ Velocidade',st.vel,'#a855f7'],['⭐ Alcance',st.alc,'#facc15']].map(([n,v,c])=>`<div class="stat-row"><span>${n}</span><span class="st-bar"><i style="width:${v}%;background:${c}"></i></span></div>`).join('')}
  <div class="char-atk"><h4>Ataque básico</h4><div class="atk-line"><span class="atk-ic">🗡️</span><span><b>${st.basic}</b><small>${st.basicDesc}</small></span></div></div>`;
 drawCharPreview();
 const hn=document.getElementById('heroName');
 if(hn&&!hn._bound){hn._bound=true;hn.addEventListener('input',checkHeroNameLive)}
}
async function loadCharacters(){
 try{const j=await apiCall('/api/characters');_myChars=j.characters||j.heroes||j.list||[];return true}
 catch(e){_myChars=[];return false}
}
async function selectCharacter(i){
 const c=_myChars[i];if(!c)return;
 const err=document.getElementById('charErr');err.textContent='Entrando...';
 try{
  const j=await apiCall('/api/select-character',{characterId:c.id||c.name||c.username,heroName:c.name||c.username});
  if(j.hero){hero=j.hero;startGame();return}
  err.textContent='Não foi possível entrar com esse herói.';
 }catch(e){err.textContent=e.message||'Não foi possível entrar com esse herói.'}
}
function checkHeroNameLive(){
 const hn=document.getElementById('heroName');const err=document.getElementById('charErr');if(!hn||!err)return;
 const n=hn.value.trim();
 if(n.length>=5&&_myChars.some(c=>String(c.name||c.username||'').toLowerCase()===n.toLowerCase()))err.textContent='Esse nome já existe — é um dos seus heróis.';
 else if(err.textContent.indexOf('Esse nome já existe')===0)err.textContent='';
}
async function switchCharacter(){
 closeMenu();closePanel();
 if(chatOpen)toggleChat();
 auto=false;updateAutoBtn();
 if(socket){try{socket.disconnect()}catch(e){}socket=null}
 hero=null;players={};monsters=[];chests=[];
 await loadCharacters();
 showAuthView('charselect');
}
function selCharClass(c){selClass=c;renderCharSelect()}
function drawCharPreview(){
 const cvs=document.getElementById('charCanvas');if(!cvs)return;
 const c2=cvs.getContext('2d');c2.clearRect(0,0,cvs.width,cvs.height);
 const cx=cvs.width/2, cy=cvs.height/2+40;
 // plataforma de luz azul
 c2.save();c2.strokeStyle='rgba(125,180,255,.9)';c2.lineWidth=5;c2.shadowColor='#508cff';c2.shadowBlur=24;
 c2.beginPath();c2.ellipse(cx,cy+86,120,22,0,0,7);c2.stroke();c2.restore();
 if(selClass==='Guerreiro'&&guerreiroReady){
   // frame parado da folha do Magno (linha 2 = direita parado, coluna 0)
   c2.imageSmoothingEnabled=false;
   c2.drawImage(guerreiroImg,0,2*G_ATLAS.cellH,G_ATLAS.cellW,G_ATLAS.cellH,cx-85,cy-150,170,140);
   return;
 }
 if(selClass==='Arqueiro'&&arqueiroReady){
   // frame parado da folha do Magno (linha 1 = frente, coluna 0)
   c2.imageSmoothingEnabled=false;
   c2.drawImage(arqueiroImg,0,1*A_ATLAS.cellH,A_ATLAS.cellW,A_ATLAS.cellH,cx-75,cy-155,150,158);
   return;
 }
 // outras classes: figura em canvas ampliada, mesma cara do jogo
 const s=3.4, C=CLASSES[selClass];
 c2.save();c2.translate(cx,cy);c2.scale(s,s);
 c2.fillStyle='rgba(0,0,0,.45)';c2.beginPath();c2.ellipse(0,15,14,4.5,0,0,7);c2.fill();
 const cape={Guerreiro:'#7f1d1d',Arqueiro:'#14532d',Mago:'#4c1d95',Assassino:'#111827','Guardião':'#a16207'}[selClass]||'#7f1d1d';
 c2.fillStyle=cape;c2.beginPath();c2.moveTo(-8,-8);c2.lineTo(8,-8);c2.lineTo(11,10);c2.lineTo(-11,10);c2.closePath();c2.fill();
 c2.fillStyle=C.c;rr2(c2,-9,-10,18,20,6);c2.fill();
 c2.fillStyle='#ffd700';c2.beginPath();c2.arc(0,-1,3.2,0,7);c2.fill();
 c2.fillStyle='#f2c89b';c2.beginPath();c2.arc(0,-16,8,0,7);c2.fill();
 if(selClass==='Arqueiro'){c2.fillStyle='#166534';c2.beginPath();c2.moveTo(-9,-18);c2.lineTo(0,-30);c2.lineTo(9,-18);c2.closePath();c2.fill()}
 else if(selClass==='Mago'){c2.fillStyle='#6d28d9';c2.beginPath();c2.moveTo(-10,-18);c2.lineTo(0,-34);c2.lineTo(10,-18);c2.closePath();c2.fill();c2.strokeStyle='#78350f';c2.lineWidth=3;c2.beginPath();c2.moveTo(-13,10);c2.lineTo(-18,-18);c2.stroke();c2.fillStyle='#a855f7';c2.beginPath();c2.arc(-18,-20,4.5,0,7);c2.fill()}
 else if(selClass==='Assassino'){c2.fillStyle='#1f2937';c2.fillRect(-8,-24,16,7);c2.strokeStyle='#d1d5db';c2.lineWidth=2.5;c2.beginPath();c2.moveTo(13,2);c2.lineTo(20,-10);c2.stroke()}
 else if(selClass==='Guardião'){c2.fillStyle='#facc15';c2.beginPath();c2.arc(0,-17,8.5,Math.PI,0);c2.fill();c2.fillStyle='#fff';c2.beginPath();c2.arc(0,-26,2.5,0,7);c2.fill()}
 else{c2.fillStyle='#9ca3af';c2.beginPath();c2.arc(0,-17,8.5,Math.PI,0);c2.fill()}
 if(selClass==='Arqueiro'){c2.strokeStyle='#92400e';c2.lineWidth=2.5;c2.beginPath();c2.arc(14,-6,10,-1.2,1.2);c2.stroke()}
 if(selClass==='Guardião'){c2.fillStyle='#facc15';c2.beginPath();c2.arc(14,-2,5,0,7);c2.fill()}
 c2.restore();
}
function rr2(c2,x,y,w,h,r){c2.beginPath();c2.moveTo(x+r,y);c2.arcTo(x+w,y,x+w,y+h,r);c2.arcTo(x+w,y+h,x,y+h,r);c2.arcTo(x,y+h,x,y,r);c2.arcTo(x,y,x+w,y,r);c2.closePath()}
// Criar o herói: o NOME é digitado pelo jogador e é SEPARADO do login.
// Mínimo 5 letras, máximo 16. Se o nome já existir, o servidor recusa.
document.getElementById('btnCreateHero').onclick=async()=>{
 if(!token){showAuthView('login');return}
 const name=document.getElementById('heroName').value.trim();
 const err=document.getElementById('charErr');err.textContent='';
 if(name.length<5||name.length>16){err.textContent='O nome do herói precisa ter de 5 a 16 letras.';return}
 let j=null;
 try{
  j=await apiCall('/api/create-character',{className:selClass,heroName:name});
 }catch(e){
  if(e.status===404){
   try{j=await apiCall('/api/create-hero',{className:selClass,heroName:name})}
   catch(e2){err.textContent=e2.message||'Erro ao criar o herói.';return}
  }else{err.textContent=e.message||'Erro ao criar o herói.';return}
 }
 if(!j||!j.hero){err.textContent=(j&&j.error)||'Erro ao criar o herói.';return}
 pendingHero=null;
 if(j.token){token=j.token;localStorage.setItem('torre_token',token)}
 hero=j.hero;startGame();
};
function startGame(){
 // Nunca entrar no jogo sem herói: se não há herói, a conta cai na
 // seleção de personagem — e o servidor também não cria herói sozinho.
 if(!hero||!hero.username){const u=tokenUser();if(u)pendingHero={username:u};showAuthView('charselect');return}
 show(); connect(); resize();
 // O loop já roda para sempre (requestAnimationFrame dentro de loop());
 // sem esse guarda, entrar de novo depois de sair criaria um segundo loop.
 if(!window._loopStarted){window._loopStarted=true;requestAnimationFrame(loop)}
}
// ===== Sair / Logout =====
// Salva o herói primeiro, desconecta o Socket.IO, apaga o token salvo e
// volta para a tela inicial de login (Entrar / Criar conta). A conta e o
// herói NÃO são apagados — entrar de novo restaura o mesmo herói.
function logout(){
 closeMenu(); closePanel();
 if(chatOpen)toggleChat();
 auto=false; updateAutoBtn();
 const done=()=>{
   if(socket){try{socket.disconnect()}catch(e){}socket=null}
   token=''; localStorage.removeItem('torre_token');
   hero=null; players={}; monsters=[]; chests=[]; unread=0; updateChatBadge();
   const p=document.getElementById('pass'); if(p)p.value='';
   const e=document.getElementById('loginErr'); if(e)e.textContent='';
   showAuthView('login');
 };
 if(socket&&hero){try{socket.emit('save',{hero})}catch(e){}}
 // Dá um tempinho para o save chegar ao servidor antes de desconectar.
 setTimeout(done,350);
}
function resize(){const s=gfxScale();cv.width=cv.clientWidth*s;cv.height=cv.clientHeight*s}
addEventListener('resize',resize);
function connect(){
 socket=io({auth:{token}});
 socket.on('init',d=>{hideDeathMsg();hero=d.hero;mergeClearedFromHero();snapHeroToMaze();monsters=d.room.monsters;chests=(d.room.chests||[]).filter(c=>!c.opened);players={};d.players.forEach(p=>players[p.username]=p);resetAutoPath();stairsSent=false;applyAutoPref();renderHero();toast('Bem-vindo, '+hero.username+'!')});
 socket.on('floor',d=>{hideDeathMsg();hero=d.hero;mergeClearedFromHero();snapHeroToMaze();monsters=d.room.monsters;chests=(d.room.chests||[]).filter(c=>!c.opened);resetAutoPath();stairsSent=false;applyAutoPref();renderHero();const f=hero.location==='city'?'Cidade':hero.location==='luar'?'🌙 Cidade Luar':(isMestres()?('Torre dos Mestres '+mestresFloor()+' – '+floorName(mestresFloor())):('Andar '+hero.floor+' – '+floorName(hero.floor)));toast(f)});
 socket.on('hero',h=>{
   // MP gasto na skill em tempo real: se o MP caiu, mostra "-3 MP" azul no herói.
   if(hero&&h&&typeof h.mp==='number'&&typeof hero.mp==='number'&&h.mp<hero.mp&&hero.location!=='city')addFloater(hero.x,hero.y-34,'-'+(hero.mp-h.mp)+' MP','#60a5fa');
   hero=h;renderHero();if(window._upTab&&document.getElementById('panel').style.display==='block')openTab(window._upTab)});
 socket.on('playerJoin',p=>{players[p.username]=p}); socket.on('playerLeave',p=>{delete players[p.username]});
 socket.on('playerMove',p=>{const q=players[p.username];if(q){const dx=p.x-q.x,dy=p.y-q.y;if(dx||dy){q._dir=Math.abs(dx)>Math.abs(dy)?(dx>0?'right':'left'):(dy>0?'down':'up');q._moving=true;q._lastMove=Date.now()}q.x=p.x;q.y=p.y}});
 socket.on('hit',d=>{const m=monsters.find(x=>x.id===d.monsterId);if(m){m.hp=d.hp;addFloater(m.x,m.y-28,'-'+d.dmg,'#ff8080')}});
 // GOLPE NO HERÓI EM TEMPO REAL: o servidor avisa cada golpe do monstro na
 // hora — número do dano flutuando no herói, sangue, flash vermelho e a
 // barra de HP caindo (renderHero). Antes o golpe não chegava no cliente.
 socket.on('heroHit',d=>{
   if(!hero)return;
   hero.hp=d.hp; hero.maxHp=d.maxHp||hero.maxHp; hero.mp=d.mp; hero.maxMp=d.maxMp||hero.maxMp;
   renderHero();
   addFloater(hero.x,hero.y-30,'-'+d.dmg,'#ff4d4d');
   addBlood(hero.x,hero.y,10); heroHitFlash=Date.now();
   const m=monsters.find(x=>x.id===d.monsterId);
   if(m){m._atkAt=Date.now();m._atkTx=hero.x;m._atkTy=hero.y}
   if(d.dying){heroDeadStart=Date.now();showDeathMsg();autoOffAfterDeath()} // animação de morte + "Você morreu" começam já; o Automático desliga na hora para não entrar na torre sozinho depois
 });
 socket.on('killed',d=>{const m=monsters.find(x=>x.id===d.monsterId);if(m&&d.gold)addFloater(m.x,m.y-30,'+'+fmt(d.gold)+' Ouro','#f5c542');monsters=monsters.filter(x=>x.id!==d.monsterId);if(d.drop)toast('Drop: '+d.drop.name);renderHero()});
 socket.on('chestOpened',d=>{chests=chests.filter(x=>x.id!==d.chestId)});
 socket.on('chestLoot',d=>showChestLoot(d));
 socket.on('chat',m=>{const l=document.getElementById('chatlog');if(!l)return;l.innerHTML+=`<div>${chatNameHtml(m)}: ${escHtml(m.text||'')}</div>`;l.scrollTop=9999;if(!chatOpen){unread++;updateChatBadge()}});
 socket.on('adminResult',d=>{toast(d.msg||'Feito.');if(d.msg)renderHero()});
 socket.on('adminHero',d=>{showAdminItems(d.target,d.hero)});
 socket.on('ranking',r=>{window._ranking=r});
 socket.on('toast',toast);
 socket.on('levelUp',d=>{toast('🎉 Parabéns, '+d.name+'! ⭐ Level up!')});
 socket.on('died',()=>{hideDeathMsg();autoOffAfterDeath();toast('Você renasceu')});
 socket.on('monsterMove',d=>{const m=monsters.find(x=>x.id===d.id);if(m){const dx=d.x-m.x,dy=d.y-m.y;if(dx||dy){m._dir=Math.abs(dx)>Math.abs(dy)?(dx>0?'right':'left'):(dy>0?'down':'up');m._moving=true;m._lastMove=Date.now()}m.x=d.x;m.y=d.y}});
 socket.on('disconnect',()=>{window._lastDisc=Date.now()});
 socket.on('connect',()=>{if(window._lastDisc&&Date.now()-window._lastDisc>60000){const l=document.getElementById('chatlog');if(l)l.innerHTML='';window._lastDisc=0}});
 socket.on('connect_error',(e)=>{if(e&&e.message==='no-hero'){const u=tokenUser();if(u)pendingHero={username:u};showAuthView('charselect');toast('Essa conta ainda não tem personagem. Escolha o seu.')}else toast('Precisa entrar de novo.')});
 socket.on('needCharacter',()=>{try{socket.disconnect()}catch(err){}socket=null;const u=tokenUser();if(u)pendingHero={username:u};showAuthView('charselect');toast('Essa conta ainda não tem personagem. Escolha o seu.')});
}
function renderHero(){
 if(!hero)return;
 document.getElementById('hName').textContent=hero.username;
 document.getElementById('hClass').textContent=hero.className;
 document.getElementById('hClassIcon').textContent=(CLASSES[hero.className]||{}).e||'🛡️';
 document.getElementById('hGold').textContent=fmt(hero.gold);
 document.getElementById('hDiam').textContent=fmt(hero.diamonds||0); // 💎 = diamantes de verdade (as 4 asas Míticas são compradas com eles; pedras de fortalecimento continuam na Mochila)
 document.getElementById('hLvl').textContent=hero.level; document.getElementById('hAsc').textContent=hero.ascensions||0;
 document.getElementById('hpBar').style.width=(100*hero.hp/hero.maxHp)+'%';
 document.getElementById('mpBar').style.width=(100*hero.mp/hero.maxMp)+'%';
 const need=100*Math.pow(hero.level,1.55);
 const xpPct=Math.min(100,100*hero.xp/need);
 document.getElementById('xpBar').style.width=xpPct+'%';
 document.getElementById('hpText').textContent='HP '+Math.floor(hero.hp).toLocaleString('pt-BR')+' / '+Math.floor(hero.maxHp).toLocaleString('pt-BR');
 document.getElementById('mpText').textContent='MP '+Math.floor(hero.mp).toLocaleString('pt-BR')+' / '+Math.floor(hero.maxMp).toLocaleString('pt-BR');
 document.getElementById('xpText').textContent='XP '+xpPct.toFixed(1).replace('.',',')+'%';
 document.getElementById('place').textContent=(hero.location==='city'?T('city'):hero.location==='luar'?'🌙 Cidade Luar':(isMestres()?('Torre dos Mestres '+mestresFloor()+' – '+floorName(mestresFloor())):('Andar '+hero.floor+' – '+floorName(hero.floor))))+' ▾';
 // Barra do Boss: NÃO fica no HUD — fica no meio da tela do mapa, um pouco
 // para cima, menor. Só aparece na sala do Boss (torre, nunca na cidade).
 const boss=monsters.find(m=>m.boss&&m.hp>0);
 const bb=document.getElementById('bossbar');
 if(bb)bb.style.display=(boss&&hero.location!=='city')?'block':'none';
 if(boss){const bn=document.getElementById('bossName');if(bn)bn.textContent=boss.name||'Boss';document.getElementById('bossHp').textContent='HP '+Math.floor(boss.hp).toLocaleString('pt-BR')+' / '+Math.floor(boss.maxHp).toLocaleString('pt-BR');document.getElementById('bossHpBar').style.width=(100*boss.hp/boss.maxHp)+'%'}
 renderVipBadge();
 updateAutoBtn(); refreshUpBtns();
}
function updateAutoBtn(){const b=document.getElementById('autoBtn');if(!b)return;b.classList.toggle('on',auto);const s=document.getElementById('autoState');if(s)s.textContent=auto?T('autoOn'):T('autoOff')}
// Na torre o Automático volta a caçar sozinho se a preferência salva é
// LIGADO e o jogador não desligou o botão nesta sessão: entrar no andar
// (ou voltar do portal depois de morrer) não pode deixar o herói parado.
// Na cidade não liga sozinho — lá ele anda até o portal se já estava ligado.
function applyAutoPref(){if(hero&&hero.location!=='city'&&localStorage.getItem('torre_auto')!=='0'&&!autoManualOff){auto=true;updateAutoBtn()}}
function closePanel(){window._upTab=null;document.getElementById('panel').style.display='none'}
function openPanel(t,html,opts){document.getElementById('panelTitle').textContent=t;const g=document.getElementById('panelGold');if(g){if(opts&&opts.hideGold){g.style.display='none'}else{g.style.display='';g.textContent=hero?('🪙 '+fmt(hero.gold)):''}}document.getElementById('panelBody').innerHTML=html;document.getElementById('panel').style.display='block'}
function fullSetAura(){
 const eq=hero.equipment||{};const vals=Object.values(eq).filter(Boolean);if(vals.length<5)return null;
 const r=vals[0].rarity;return vals.every(v=>v.rarity===r)?r:null;
}
// Custo igual ao do servidor (src/game.js upgradeCost): base attr 30, magia 90, passiva 80, tiro 250; Velocidade 30*1.35^n.
function upCost(kind,name,level){const base={attr:30,magia:90,passiva:80,tiro:250}[kind]||30;if(name==='Velocidade')return Math.floor(30*Math.pow(1.35,level));return Math.floor(base*Math.pow(1.32,level))}
// Botão de upgrade dourado (como no print): custo em cima, "melhorar" embaixo.
// Aceso e clicável com ouro suficiente; apagado e travado sem ouro.
function upBtn(kind,name,level){const c=upCost(kind,name,level);const ok=hero.gold>=c;return `<button class="upBtn ${ok?'on':'off'}" data-cost="${c}" ${ok?'':'disabled'} onclick="buy('${kind}','${name}')"><span class="up-cost">🪙 ${fmt(c)}</span><small>melhorar</small></button>`}
function refreshUpBtns(){document.querySelectorAll('#panel .upBtn').forEach(b=>{const c=+b.dataset.cost||0;const ok=hero&&hero.gold>=c;b.disabled=!ok;b.classList.toggle('on',ok);b.classList.toggle('off',!ok)});const g=document.getElementById('panelGold');if(g&&hero&&document.getElementById('panel').style.display==='block')g.textContent='🪙 '+fmt(hero.gold)}
// ---- Painéis de melhoria no estilo do print da versão antiga ----
// Cada linha mostra: ícone, nome + nível, valor atual e a descrição clara do
// que a compra faz, mais o botão dourado com o custo. Os valores são SEMPRE
// os do herói do jogador (nunca os do print — aqueles eram do SacoLa no Muse).
// "Atual" dos atributos = 10 + 2 por nível (cada compra soma +2 no atributo).
const ATTR_INFO=[
 {key:'Força',ic:'💪',desc:'+2 de dano físico por compra'},
 {key:'Agilidade',ic:'🎯',desc:'+2 de precisão, crítico e esquiva'},
 {key:'Defesa',ic:'🛡️',desc:'+2 de defesa e vida'},
 {key:'Energia',ic:'🔮',desc:'+2 de poder mágico e mana'},
 {key:'Velocidade',ic:'👟',desc:'+2 de velocidade de ataque e movimento'},
];
function upRow(ic,title,level,curHtml,desc,kind,name){return `<div class="up-row"><span class="up-ic">${ic}</span><div class="up-info"><b>${title} Nv ${level}</b><div class="up-cur">Atual: <b>${curHtml}</b> · ${desc}</div></div>${upBtn(kind,name,level)}</div>`}
function openTab(tab){
 window._upTab=tab;
 if(tab==='asas'){showWings();return}
 if(tab==='ataques'){
  const ups=hero.upgrades||{};
  openPanel(T('tabAttacks'),
   `<p class="panel-intro">Subir de nível <b>não dá pontos</b>. Cada compra soma <b>+2</b> no atributo. ⚠ Upar ficou mais difícil: cada melhoria consome <b>bem mais ouro</b> que antes (inclusive Velocidade 👟) e o custo sobe mais rápido a cada nível.</p>`
   +ATTR_INFO.map(a=>upRow(a.ic,a.key,ups[a.key]||0,10+2*(ups[a.key]||0),a.desc,'attr',a.key)).join(''));
 }
 if(tab==='magias'){
  // Skills da CLASSE do herói (não uma magia genérica): cada uma com nome,
  // nível, efeito atual e descrição clara do que ela faz. Compradas com ouro.
  const s=hero.skills||{};
  const list=CLASS_SKILLS[hero.className]||[];
  openPanel(T('tabMagics'),
   `<p class="panel-intro">Skills da sua classe. Sobem com <b>ouro</b>, não com pontos de nível. Cada compra deixa a skill mais forte — e ela já vale em todo ataque, inclusive no <b>Automático</b>.</p>`
   +list.map(sk=>upRow(sk.icon,sk.name,s[sk.key]||0,classSkillEffectText(sk,s[sk.key]||0),sk.desc,'magia',sk.key)).join('')
   +`<p class="panel-intro">Bônus antigo: +${12*(s.magias||0)}% de dano (Magias genéricas, Nv ${s.magias||0}).</p>`);
 }
 if(tab==='passivas'){
  const s=hero.skills||{};
  openPanel(T('tabPassives'),
   `<p class="panel-intro">Passivas são bônus que funcionam <b>sozinhos</b>, sem precisar apertar nada. Sem pontos por level: tudo sobe com ouro.</p>`
   +upRow('🛡️','Passivas',s.passivas||0,'+'+(2*(s.passivas||0))+' de bônus','Cada compra soma +2 de bônus passivo: mais vida, mais defesa e mais poder total','passiva','passivas')
   +upRow('🔫','Tiro automático',s.tiro||0,'Nv '+(s.tiro||0),'Dispara sozinho nos monstros próximos, sem precisar atacar. Cada compra aumenta o dano do tiro','tiro','tiro')
   +upRow('💚','Regen HP',s.regenHp||0,'+'+(1+(s.regenHp||0))+' HP/s','Regenera HP sozinha, automaticamente, quando o HP cai. Cada compra soma +1 de HP por segundo','passiva','regenHp')
   +upRow('💙','Regen Mana',s.regenMp||0,'+'+(3+(s.regenMp||0))+' MP/s','Regenera mana sozinha, automaticamente. Cada compra soma +1 de MP por segundo','passiva','regenMp'));
 }
 refreshUpBtns();
}
function buy(kind,name){socket.emit('buyUpgrade',{kind,name})}
function goCity(){closeMenu();socket.emit('goCity');auto=false;resetAutoPath();updateAutoBtn()}
function toggleAuto(){auto=!auto;if(auto){autoManualOff=false;localStorage.setItem('torre_auto','1')}else{autoManualOff=true;localStorage.setItem('torre_auto','0');resetAutoPath()}updateAutoBtn();toast(auto?T('autoOnToast'):T('autoOffToast'))}
// MENSAGEM DE MORTE: "💀 Você morreu" grande no meio do mapa, do golpe
// fatal até voltar para a cidade (3 s). Some ao voltar (evento 'floor'
// da cidade ou 'died'); esconder é seguro em qualquer lugar.
let _deathTimer=null;
function showDeathMsg(){const d=document.getElementById('deathMsg');if(!d)return;d.style.display='flex';let n=4;const sub=document.getElementById('deathCount');if(sub)sub.textContent=n;clearInterval(_deathTimer);_deathTimer=setInterval(()=>{n--;if(n<=0){clearInterval(_deathTimer);hideDeathMsg()}else if(sub)sub.textContent=n},1000)}
function hideDeathMsg(){const d=document.getElementById('deathMsg');if(d)d.style.display='none';if(_deathTimer){clearInterval(_deathTimer);_deathTimer=null}}
// AUTOMÁTICO DESLIGADO AO MORRER: morrer → cidade com Automático LIGADO
// faria ele andar sozinho até o portal, entrar na torre, morrer de novo
// e voltar — loop sem fim. Ao morrer, o Automático desliga de verdade
// (botão, sessão E preferência salva): na cidade ele fica parado, e só
// volta a caçar se o jogador ligar o botão de novo.
function autoOffAfterDeath(){auto=false;autoManualOff=true;localStorage.setItem('torre_auto','0');resetAutoPath();updateAutoBtn()}
// ===== Menu rápido — painel PEQUENO no topo à direita, igual ao print da versão antiga =====
// Fechado, só aparece o botão ☰ Menu. Aberto, mostra só o painelzinho compacto:
// "Voltar à Cidade" em cima e a grade de ícones pequenos com nomezinho embaixo.
// NÃO usa o .panel grande de tela cheia.
let menuSel='ranking';
function closeMenu(){const m=document.getElementById('menuPanel');if(m)m.style.display='none'}
function toggleMenu(){const m=document.getElementById('menuPanel');if(!m)return;if(m.style.display==='block'){closeMenu();return}renderMenu();m.style.display='block'}
function openMenu(){toggleMenu()}
function menuItems(){
 const asc=hero.ascensions||0, lockedForge=(hero.floor<55&&hero.maxFloor<55);
 return [
  {k:'heroi',ic:'🧑',lb:T('menuHero')},
  {k:'mochila',ic:'🎒',lb:T('menuBackpack')},
  {k:'missoes',ic:'📜',lb:T('menuMissions')},
  {k:'ranking',ic:'🏆',lb:T('menuRanking')},
  {k:'guilda',ic:'🏰',lb:'Guilda'},
  {k:'titulos',ic:'🏅',lb:'Títulos'},
  {k:'recursos',ic:'🪓',lb:'Recursos'},
  {k:'runas',ic:'◆',lb:T('menuRunes'),rune:true,lock:asc<2?2:null,lockIcon:'⭐',lockMsg:T('lockRunes')},
  {k:'pet',ic:'🐾',lb:T('menuPet'),lock:asc<4?4:null,lockIcon:'⭐',lockMsg:T('lockPet')},
  {k:'asas',ic:'🪽',lb:T('menuWings'),lock:asc<7?7:null,lockIcon:'⭐',lockMsg:T('lockWings')},
  {k:'forja',ic:'🔨',lb:T('menuForge'),lock:lockedForge?55:null,lockIcon:'🔒',lockMsg:T('lockForge')},
  {k:'config',ic:'⚙️',lb:T('menuConfig')},
  {k:'trocar',ic:'🔄',lb:'Trocar'},
  ...(isAdmin()?[{k:'adm',ic:'👑',lb:'ADM'}]:[]),
 ];
}
function renderMenu(){
 const m=document.getElementById('menuPanel');if(!m)return;
 m.innerHTML=`<button class="menu-city" onclick="goCity()"><span class="ic">🏰</span><span class="tt"><b>${T('backToCity')}</b><small>${T('backToCitySub')}</small></span></button>
 <div class="menu-grid">${menuItems().map(it=>`<button class="menu-item${menuSel===it.k?' sel':''}${it.lock?' locked':''}" onclick="menuItem('${it.k}')"><span class="${it.rune?'rune-ic':'ic'}">${it.ic}</span><span class="lb">${it.lb}</span>${it.lock?`<span class="lk">${it.lockIcon||'🔒'} ${it.lock}</span>`:''}</button>`).join('')}</div>`;
}
function menuItem(k){
 const it=menuItems().find(x=>x.k===k);if(!it)return;
 menuSel=k;renderMenu();closeMenu();
 if(it.lock){toast(it.lockMsg);if(k==='runas')showRunes();else if(k==='pet')showPet();else if(k==='asas')showWings();else if(k==='forja')showForge();return}
 if(k==='heroi')showHero();
 else if(k==='mochila')showBag();
 else if(k==='missoes')showMissions();
 else if(k==='ranking')showRanking();
 else if(k==='guilda')showGuild();
 else if(k==='titulos')showTitles();
 else if(k==='recursos')showResources();
 else if(k==='trocar')switchCharacter();
 else if(k==='runas')showRunes();
 else if(k==='pet')showPet();
 else if(k==='asas')showWings();
 else if(k==='forja')showForge();
 else if(k==='config')showConfig();
 else if(k==='adm')showAdmin();
}
function showMissions(){
 const ms=[
  {n:'Chegue ao andar 10',ok:(hero.maxFloor||1)>=10},
  {n:'Alcance o nível 20',ok:hero.level>=20},
  {n:'Passe do Boss do andar 5',ok:(hero.maxFloor||1)>5},
  {n:'Chegue ao andar 55 e libere a Forja',ok:(hero.maxFloor||1)>=55},
  {n:'Alcance o nível 200 e ascenda 1 vez',ok:(hero.ascensions||0)>=1},
  {n:'Libere as Runas (2 ascensões)',ok:(hero.ascensions||0)>=2},
  {n:'Libere o Pet (4 ascensões)',ok:(hero.ascensions||0)>=4},
  {n:'Libere as Asas (7 ascensões)',ok:(hero.ascensions||0)>=7},
 ];
 openPanel('Missões',ms.map(x=>`<div class="item"><span>${x.ok?'✅':'○'} ${x.n}</span><span>${x.ok?'Feita':'Em aberto'}</span></div>`).join(''),{hideGold:true});
}
const RUNES_LIST=['Runa de Fogo','Runa de Gelo','Runa de Raio','Runa de Terra','Runa de Vento','Runa de Luz','Runa de Sombra','Runa de Vida'];
function showRunes(){
 if((hero.ascensions||0)<2){openPanel('Runas','Trancado: Runas liberam com 2 ascensões.');return}
 const owned=hero.runes||[];
 openPanel('Runas — 2 ascensões',RUNES_LIST.map(r=>`<div class="item"><span>${owned.includes(r)?'✅ ':''}${r}</span><button onclick="equipRune('${r}')">${owned.includes(r)?'Equipada':'Equipar'}</button></div>`).join('')||'<p>Sem runas.</p>');
}
function equipRune(r){if(!(hero.runes||[]).includes(r)){hero.runes.push(r);socket.emit('save',{hero});toast('Runa equipada: '+r)}showRunes()}
const PETS_LIST=['Lobo','Dragãozinho','Fada','Golem','Coruja','Gato'];
const RESOURCE_PETS=[
 {kind:'corte',rarity:'Comum',price:50,bonus:2},{kind:'corte',rarity:'Incomum',price:150,bonus:5},{kind:'corte',rarity:'Raro',price:400,bonus:15},{kind:'corte',rarity:'Épico',price:1000,bonus:30},{kind:'corte',rarity:'Lendário',price:2500,bonus:50},{kind:'corte',rarity:'Mítico',price:6000,bonus:80},
 {kind:'mineracao',rarity:'Comum',price:50,bonus:2},{kind:'mineracao',rarity:'Incomum',price:150,bonus:5},{kind:'mineracao',rarity:'Raro',price:400,bonus:15},{kind:'mineracao',rarity:'Épico',price:1000,bonus:30},{kind:'mineracao',rarity:'Lendário',price:2500,bonus:50},{kind:'mineracao',rarity:'Mítico',price:6000,bonus:80},
];
function showPet(){
 if((hero.ascensions||0)<4){openPanel('Pet','Trancado: Pet libera com 4 ascensões.');return}
 const resPets=RESOURCE_PETS.map(rp=>{
  const owned=(hero.resourcePets||[]).some(x=>x.kind===rp.kind&&x.rarity===rp.rarity);
  return `<div class="item"><span>${rp.kind==='corte'?'🪓':'⛏️'} Pet de ${rp.kind==='corte'?'Corte':'Mineração'} ${rp.rarity} · +${rp.bonus}% XP da ferramenta</span>${owned?'<span>✅ Adotado</span>':`<button onclick="adoptResourcePet('${rp.kind}','${rp.rarity}')">Adotar — ${fmt(rp.price)} 💎</button>`}</div>`;
 }).join('');
 openPanel('Pet — 4 ascensões',PETS_LIST.map(p=>`<div class="item"><span>${hero.pet===p?'✅ ':''}${p}</span><button onclick="choosePet('${p}')">Escolher</button></div>`).join('')+`<h3 class="inv-sec">🐾 Pets de recurso (só com 💎)</h3><p class="panel-intro">Pet de corte só ajuda no corte, pet de mineração só na mineração. Um recurso por pet.</p>`+resPets);
}
async function adoptResourcePet(kind,rarity){
 try{const j=await apiCall('/api/resource/adopt-pet',{path:kind,rarity});if(j.hero)hero=j.hero;renderHero();toast('Pet de recurso adotado!');showPet();}
 catch(e){toast(e.message||'Não foi possível adotar o pet.')}
}
function choosePet(p){hero.pet=p;socket.emit('save',{hero});toast('Pet: '+p);showPet()}
// ===== Asas (10 tipos, liberam com 7 ascensões) =====
// (v56) Loja do Chaos igual ao print do Magno: um cartão por asa, com o
// botão "Criar Asa..." na LATERAL do cartão (texto na vertical), nome na
// cor da raridade, desenho da asa, "Nível X+ · sucesso Y%", caixa de
// status, materiais (só os que a asa precisa, tem/precisa) e "Falta: ...".
// Regras NÃO mudam: aba libera com 7 ascensões; cada asa exige seu nível
// mínimo (Céu 10, Alma 16, Chaos 22, Fênix 40, Dragão 60, Celestial 80,
// Míticas 110/150/180/200, compradas com diamantes).
// Criar gasta os materiais e rola a % de sucesso; se falhar, perde os
// materiais. A asa criada já vem equipada e aparece nas costas do herói.
// Melhorar a asa equipada (com ouro) soma +5% dos bônus por nível.
function showWings(){
 const locked=(hero.ascensions||0)<7;
 window._upTab='asas';
 const mats=hero.materials||{pena:0,nucleo:0,chaos:0,essencia:0,joia:0,artefato:0};
 const owned=hero.wings||[];
 const equipped=hero.wing?WINGS.find(w=>w.key===hero.wing):null;
 const eqLvl=equipped?((hero.wingLevels||{})[equipped.key]||1):0;
 const eqBonus=equipped?wingBonusClient(hero):null;
 const lockLine=locked?`<p class="panel-intro">🔒 <b>Trancado: Asas liberam com 7 ascensões.</b> Fale com Seraphina na cidade para ascender. (Você tem ${hero.ascensions||0}/7 ascensões) — abaixo estão as 10 asas para você ver o que vai liberar.</p>`:'';
 const matLine=`<p class="panel-intro">Seus materiais: 🪶 Pena <b>${mats.pena||0}</b> · 💠 Núcleo <b>${mats.nucleo||0}</b> · 🔮 Chaos <b>${mats.chaos||0}</b> · ✨ Essência <b>${mats.essencia||0}</b> · 🔷 Joia <b>${mats.joia||0}</b> · 🏺 Artefato <b>${mats.artefato||0}</b> · 🪙 Zen (ouro) <b>${fmt(hero.gold)}</b> · 💎 Diamantes <b>${fmt(hero.diamonds||0)}</b><br>Materiais caem no jogo: Pena de monstro, Núcleo do Boss, Chaos e Essência de baú. Joia cai de monstros e Boss a partir do andar 70, Artefato a partir do andar 80 (mais no 100+). Diamantes 💎 caem de Boss (3) e de baús do andar 70+.</p><p class="panel-intro">Escolha a raridade da asa que você quer criar — quanto maior a raridade, mais difíceis os materiais:</p><div class="tabs">${['Todas','Comum','Incomum','Raro','Épico','Lendário','Mítico'].map(r=>`<button onclick="window._wingRar='${r}';showWings()" style="${(window._wingRar||'Todas')===r?'background:#7c3aed;color:#fff':''}">${r}</button>`).join('')}</div>`;
 const curLine=locked?`<p class="panel-intro">Nenhuma asa equipada — libere com 7 ascensões para criar a sua.</p>`:equipped?`<p class="panel-intro">Asa equipada: <b style="color:${equipped.color}">${equipped.icon} ${equipped.name} Nv ${eqLvl}</b> — Dano +${Math.round(eqBonus.dmgPct*100)}% · Vida +${eqBonus.hp} · Mana +${eqBonus.mp} · Defesa +${eqBonus.def} · Vel +${Math.round(eqBonus.spdPct*100)}%<br><button onclick="socket.emit('upgradeWing')" ${hero.gold<wingUpCost(eqLvl)?'disabled':''}>⬆️ Melhorar asa — 🪙 ${fmt(wingUpCost(eqLvl))} (+5% dos bônus)</button></p>`:`<p class="panel-intro">Nenhuma asa equipada. Crie uma asa abaixo — ela aparece nas costas do herói.</p>`;
 const _rarFilter=window._wingRar||'Todas';
 const cards=WINGS.filter(w=>_rarFilter==='Todas'||w.rarity===_rarFilter).map(w=>{
  const isOwned=owned.includes(w.key), isEq=hero.wing===w.key;
  const isMythic=w.rarity==='Mítico';
  const lvlLocked=hero.level<w.level;
  // Materiais: só os que a asa precisa, como no print (tem/precisa).
  const matCells=isMythic
    ?`<div class="wing-mat"><span>💎 Diamantes</span><b style="color:${(hero.diamonds||0)>=(w.diamondPrice||0)?'#4ade80':'#f87171'}">${fmt(hero.diamonds||0)}/${w.diamondPrice||0}</b></div><div class="wing-mat"><span>💎 Preço</span><b>sem materiais</b></div>`
    :WING_MATS.filter(([mk])=>(w.cost[mk]||0)>0).map(([mk,label])=>{const need=w.cost[mk]||0;const have=mk==='zen'?hero.gold:(mats[mk]||0);return `<div class="wing-mat"><span>${label}</span><b style="color:${have>=need?'#4ade80':'#f87171'}">${fmt(have)}/${fmt(need)}${need?'x':''}</b></div>`}).join('');
  // O que falta para criar (linha "Falta: ..." do print).
  const missing=[];
  if(hero.level<w.level)missing.push('Nv '+w.level);
  if(!isMythic)WING_MATS.forEach(([mk,label])=>{const need=w.cost[mk]||0;const have=mk==='zen'?hero.gold:(mats[mk]||0);if(have<need)missing.push(label.replace(/ [^ ]+$/,'')+' x'+need)});
  if(isMythic&&(hero.diamonds||0)<(w.diamondPrice||0))missing.push('💎 '+(w.diamondPrice||0));
  if(locked)missing.unshift('7 ascensões');
  // Botão na LATERAL do cartão (texto na vertical, como no print).
  // Trancado por level fica cinza/desabilitado, como no print.
  const btn=locked?`<button class="wing-btn" disabled>🔒 Trancada</button>`:isEq?`<button class="wing-btn" disabled>✅ Equipada</button>`:isOwned?`<button class="wing-btn" onclick="equipWingRest('${w.key}')">Equipar ${w.name}</button>`:isMythic?`<button class="wing-btn" ${lvlLocked?'disabled':''} onclick="createWingRest('${w.key}',true)">💎 Comprar ${w.name}</button>`:`<button class="wing-btn" ${lvlLocked?'disabled':''} onclick="createWingRest('${w.key}',false)">Criar ${w.name}</button>`;
  const rarCol=RAR[w.rarity]||'#fff';
  return `<div class="wing-card${locked?' wing-locked':''} ${isMythic?'glow glow-mitico':''}" style="border-color:${w.color}">
    ${btn}
    <div class="wing-body">
    <div class="wing-head"><div><div class="wing-name" style="color:${w.color}">${w.name.toUpperCase()}</div><div class="wing-rar" style="color:${rarCol}">✦ ${w.rarity}</div></div><div class="wing-art">${wingSVG(w)}</div></div>
    <div class="wing-lvl">${lvlLocked?'🔒 ':''}Nível ${w.level}+ · sucesso ${Math.round(w.chance*100)}%</div>
    <div class="wing-stats">
      <span>🔮 Dano +${Math.round(w.dmgPct*100)}%</span><span>🛡️ Defesa +${w.def}</span>
      <span>❤️ Vida +${w.hp}</span><span>💧 Mana +${w.mp}</span>
      <span>🥾 Vel. +${Math.round(w.spdPct*100)}%</span><span>${isEq?'✅ Equipada':isOwned?'🎒 Criada':locked?'🔒 Trancada':lvlLocked?'🔒 Nível '+w.level+'+':'✅ Disponível'}</span>
    </div>
    <div class="wing-mats">${matCells}</div>
    ${missing.length?`<div class="wing-missing">Falta: ${missing.join(' · ')}</div>`:''}
    </div>
  </div>`;
 }).join('')||'<p class="panel-intro">Nenhuma asa dessa raridade.</p>';
 const cardsHtml=`<div class="wing-grid">${cards}</div>`;
 openPanel('🪽 Asas',lockLine+matLine+curLine+cardsHtml,{hideGold:true});
}
function showSocial(){
 openPanel('Social',`<p>Sua guilda: ${hero.guild||'nenhuma'}</p><p>Amigos: ${(hero.friends||[]).join(', ')||'nenhum'}</p><p>Online agora: ${Object.keys(players).join(', ')||'só você'}</p><div class="tabs"><button onclick="showGuild()">Guilda</button><button onclick="showFriends()">Amigos</button></div><p>Chat: toque no ícone 💬 no canto da tela (Global / Guilda / Privado).</p>`);
}
// ===== Tela cheia + instalar (PWA) =====
// ===== Tela cheia + instalar (PWA) + ATUALIZAÇÃO AUTOMÁTICA =====
// O app instalado antes ficava na versão velha porque o service worker antigo
// servia o cache. Agora: ao abrir, o cliente checa /api/version (no-store) e,
// se a versão do servidor mudou, mostra "Nova versão disponível" e recarrega
// sozinho. O service worker novo também assume na hora (skipWaiting).
let deferredPrompt=null;
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredPrompt=e});
let _swReloading=false;
if('serviceWorker' in navigator){
  window.addEventListener('load',()=>{
    navigator.serviceWorker.register('/sw.js').then(reg=>{
      reg.update();
      setInterval(()=>reg.update(),60000);
      reg.addEventListener('updatefound',()=>{
        const nw=reg.installing; if(!nw) return;
        nw.addEventListener('statechange',()=>{
          if(nw.state==='installed' && navigator.serviceWorker.controller){
            toast('Nova versão disponível – atualizando...');
            setTimeout(()=>nw.postMessage({type:'SKIP_WAITING'}),400);
          }
        });
      });
    }).catch(()=>{});
  });
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(_swReloading)return;_swReloading=true;location.reload()});
}
let _seenVersion=localStorage.getItem('torre_seen_version')||'';
async function checkAppVersion(){
  try{
    const r=await fetch('/api/version',{cache:'no-store'});
    const j=await r.json(); if(!j.version) return;
    const av=document.getElementById('authVer'); if(av) av.textContent='versão '+j.version;
    if(!_seenVersion){_seenVersion=j.version;localStorage.setItem('torre_seen_version',j.version);return}
    if(j.version!==_seenVersion){
      _seenVersion=j.version;localStorage.setItem('torre_seen_version',j.version);
      toast('Nova versão disponível – atualizando...');
      setTimeout(()=>location.reload(),1200);
    }
  }catch(e){}
}
checkAppVersion();
setInterval(checkAppVersion,60000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkAppVersion()});
window.addEventListener('focus',checkAppVersion);
function toggleFullscreen(){
 const el=document.documentElement;
 if(document.fullscreenElement){document.exitFullscreen().catch(()=>{});return}
 const req=el.requestFullscreen||el.webkitRequestFullscreen;
 if(req){req.call(el).catch(()=>toast('Tela cheia não liberada neste navegador.'))}
 else toast('Neste aparelho, use "Instalar" no Menu para abrir sem as barras do navegador.');
}
function installApp(){
 if(deferredPrompt){deferredPrompt.prompt();deferredPrompt=null;return}
 openPanel('Instalar o jogo',`<p>Para deixar o jogo na tela inicial e abrir em tela cheia:</p><p><b>Android (Chrome):</b> toque nos ⋮ do navegador → <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.</p><p><b>iPhone (Safari):</b> toque em Compartilhar → <b>Adicionar à Tela de Início</b>.</p><p>Depois é só abrir o ícone da Torre: ele já abre em tela cheia, sem as barras do navegador.</p><button onclick="toggleFullscreen()">Abrir em tela cheia agora</button>`);
}
// ===== Música, volume e gráficos (Config) — sem arquivos externos =====
// Música de fundo simples em WebAudio: um loop suave de notas (escala
// menor) com oscilador. Começa SÓ quando o jogador liga em Config — nada
// toca sozinho ao abrir, porque o navegador bloqueia som sem toque.
// Volume (0–100) controla o ganho da música; Gráficos controla a
// resolução do canvas: Alto = total, Médio = até 1.5x, Baixo = 1x.
let _ac=null,_mgain=null,_musicTimer=null,_musicNote=0;
const _MUSIC_NOTES=[220,261.6,329.6,392,329.6,261.6,196,246.9];
function musicOn(){try{return localStorage.getItem('torre_music')==='1'}catch(e){return false}}
function setVolume(v){v=Math.max(0,Math.min(100,+v||0));try{localStorage.setItem('torre_volume',String(v))}catch(e){}const e=document.getElementById('volVal');if(e)e.textContent=' '+v+'%';if(_mgain)_mgain.gain.value=v/100*0.12}
function startMusic(){
 if(!musicOn()||_musicTimer)return;
 try{
  if(!_ac){_ac=new (window.AudioContext||window.webkitAudioContext)();_mgain=_ac.createGain();_mgain.gain.value=(+(localStorage.getItem('torre_volume')||70))/100*0.12;_mgain.connect(_ac.destination)}
  if(_ac.state==='suspended')_ac.resume();
  _musicTimer=setInterval(()=>{
   const o=_ac.createOscillator(),g=_ac.createGain();
   o.type='sine';o.frequency.value=_MUSIC_NOTES[_musicNote%_MUSIC_NOTES.length];_musicNote++;
   g.gain.setValueAtTime(0.0001,_ac.currentTime);g.gain.exponentialRampToValueAtTime(0.5,_ac.currentTime+0.05);g.gain.exponentialRampToValueAtTime(0.0001,_ac.currentTime+0.9);
   o.connect(g);g.connect(_mgain);o.start();o.stop(_ac.currentTime+1);
  },450);
 }catch(e){/* sem áudio neste navegador */}
}
function stopMusic(){if(_musicTimer){clearInterval(_musicTimer);_musicTimer=null}}
function toggleMusic(btn){
 const on=!musicOn();try{localStorage.setItem('torre_music',on?'1':'0')}catch(e){}
 if(on)startMusic();else stopMusic();
 if(btn)btn.textContent=on?'✅ Ligada':'○ Desligada';
 toast(on?'Música ligada':'Música desligada');
}
// Se a música estava ligada, retoma no primeiro toque do jogador.
addEventListener('pointerdown',()=>{if(musicOn())startMusic()});
function gfxScale(){let g='alto';try{g=localStorage.getItem('torre_graphics')||'alto'}catch(e){}return g==='baixo'?1:g==='medio'?Math.min(devicePixelRatio||1,1.5):(devicePixelRatio||1)}
function setGraphics(g){try{localStorage.setItem('torre_graphics',g)}catch(e){}resize();showConfig();toast('Gráficos: '+g)}
function showHero(){openPanel('Herói',`<p>${hero.username} — ${hero.className} — ${hero.title}</p><p>Nível ${hero.level} · XP ${(100*hero.xp/(100*Math.pow(hero.level,1.55))).toFixed(1)}% · Ascensões ${hero.ascensions}✦</p><p>Andar ${hero.floor} — ${floorName(hero.floor)} (máx. ${hero.maxFloor}) · Retorno: andar ${hero.returnFloor}</p><p>Título: ${equippedTitleName()||'nenhum'}</p><p>Runas: ${(hero.runes||[]).join(', ')||'nenhuma (libera com 2 ascensões)'} · Pet: ${hero.pet||'nenhum (libera com 4 ascensões)'} · Asas: ${hero.wing?(WINGS.find(w=>w.key===hero.wing)?.name||hero.wing)+' Nv '+((hero.wingLevels||{})[hero.wing]||1):'nenhuma (libera com 7 ascensões)'}</p>`,{hideGold:true})}
function cmpScore(it){return it.power*(1+0.1*(it.plus||0))}
// ===== Inventário em 3 PARTES, igual aos prints do Magno =====
// Parte 1 — Equipado: grade de 5 colunas com os 9 slots, ícone, nome,
//   borda na cor da raridade, brilho (Raro em diante) e +N do fortalecimento.
// Parte 2 — Mochila (N/40) · 💎 pedras de fortalecimento: texto de
//   comparação e a grade de 5 colunas com ▼/▲/=, borda na cor da raridade,
//   e os slots vazios como pontinhos.
// Parte 3 — Venda em massa: caixa dourada — toca numa raridade e todos os
//   itens dela na mochila ficam selecionados (✓); o botão "Vender
//   selecionados" vende tudo de uma vez. Itens equipados não entram.
// Ordem das seções no painel (igual aos prints): Equipado, Mochila com o
// texto de comparação, Venda em massa, e a grade da mochila embaixo.
const INV_SLOTS=['Elmo','Peito','Calça','Botas','Luvas','Arma','Escudo','Colar','Anel','Anel2'];
let _sellSel=new Set();
function itemValue(it){return Math.floor((it.power||0)*2)}
function cmpMark(it){const cur=(hero.equipment||{})[it.slot];if(!cur)return '';const a=cmpScore(it),b=cmpScore(cur);return a>b?'▲':a<b?'▼':'='}
function cmpText(it){const cur=(hero.equipment||{})[it.slot];if(!cur)return '— sem item equipado nesse slot';const a=cmpScore(it),b=cmpScore(cur);const base=a>b?'▲ melhor que o equipado':a<b?'▼ pior que o equipado':'= igual ao equipado';if(it.slot==='Arma'){const d=itemDmg(it)-itemDmg(cur);return base+(d>0?` — ▲ +${d} de dano`:d<0?` — ▼ ${d} de dano`:' — mesmo dano')}return base}
function cmpCls(m){return m==='▲'?'cmp-better':m==='▼'?'cmp-worse':'cmp-equal'}
function shortItemName(it){return String(it.name||'').replace(/^(Normal|Incomum|Raro|Épico|Lendário|Mítico|Divino)\s+/,'').replace(/\s+da Torre$/,'').replace(/\s+da Loja$/,'').replace(/\s+ADM$/,'')}
function rarityGlow(it){return it.rarity!=='Normal'&&it.rarity!=='Incomum'}
function glowCls(r){return {Raro:'glow glow-raro','Épico':'glow glow-epico','Lendário':'glow glow-lendario','Mítico':'glow glow-mitico',Divino:'glow glow-divino'}[r]||''}
function showBag(){
 // Inventário como na foto: personagem INTEIRO no centro num canvas quadrado
 // sobre plataforma dourada (cabeça, pés, arma e asas visíveis); equipamentos
 // nas laterais (5 de cada lado: elmo, peitoral, calça, bota, luva / arma,
 // escudo da classe, colar e DOIS anéis); grids vazios com o desenho desbotado
 // do equipamento do slot; abaixo do personagem só 2 grids: pet e asa; a
 // mochila fica abaixo. SEM venda em massa aqui (só na loja da Marta), SEM
 // descrições, SEM ouro e SEM texto dentro dos grids.
 const eq=hero.equipment||{};const inv=hero.inventory||[];
 const leftSlots=['Elmo','Peito','Calça','Botas','Luvas'];
 const rightSlots=['Arma','Escudo','Colar','Anel','Anel2'];
 function slotCell(slot){
  const it=eq[slot];
  if(!it)return `<div class="inv-cell empty"><span class="ic faded">${SLOT_ICON[slot]||'📦'}</span></div>`;
  const col=RAR[it.rarity]||'#fff';
  return `<button class="inv-cell ${rarityGlow(it)?glowCls(it.rarity):''}" style="border-color:${col};color:${col}" onclick="showItemDetail('${it.id}',true)"><span class="ic">${itemIcon(it)}</span>${it.plus?`<span class="plus">+${it.plus}</span>`:''}</button>`;
 }
 const petCell=hero.pet?`<button class="inv-cell" onclick="showPet()"><span class="ic">🐾</span></button>`:`<div class="inv-cell empty"><span class="ic faded">🐾</span></div>`;
 const wingCell=hero.wing?`<button class="inv-cell" onclick="showWings()"><span class="ic">🪽</span></button>`:`<div class="inv-cell empty"><span class="ic faded">🪽</span></div>`;
 const bagCells=inv.map(it=>{
  const col=RAR[it.rarity]||'#fff';const m=cmpMark(it);
  return `<button class="inv-cell ${rarityGlow(it)?glowCls(it.rarity):''}" style="border-color:${col};color:${col}" onclick="showItemDetail('${it.id}')">${m?`<span class="cmp ${cmpCls(m)}">${m}</span>`:''}<span class="ic">${itemIcon(it)}</span>${it.plus?`<span class="plus">+${it.plus}</span>`:''}</button>`;
 }).join('');
 const emptyCells=Array.from({length:Math.max(0,40-inv.length)},()=>`<div class="inv-cell empty"><span class="dot">•</span></div>`).join('');
 openPanel('🎒 Inventário',
  `<div class="inv-hero-wrap">
     <div class="inv-side">${leftSlots.map(slotCell).join('')}</div>
     <div class="inv-center"><canvas id="invHeroCanvas" width="480" height="480"></canvas></div>
     <div class="inv-side">${rightSlots.map(slotCell).join('')}</div>
   </div>
   <div class="inv-under">${petCell}${wingCell}</div>
   <h3 class="inv-sec">Mochila (${inv.length}/40)</h3>
   <div class="inv-grid">${bagCells}${emptyCells}</div>`,{hideGold:true});
 drawInvHero();
}
// Comparação completa de um item (da mochila ou equipado), antes de equipar.
function showItemDetail(id,equipped){
 let it=null;
 if(equipped){for(const s of Object.keys(hero.equipment||{})){if((hero.equipment[s]||{}).id===id){it=hero.equipment[s];break}}}
 else it=(hero.inventory||[]).find(x=>x.id===id);
 if(!it)return;
 const col=RAR[it.rarity]||'#fff';
 const cur=equipped?null:(hero.equipment||{})[it.slot];
 // Dano da arma, número por número: o equipado dá X, este dá Y, e a
 // diferença mostra quanto o dano sobe (▲ verde) ou desce (▼ vermelho).
 const isW=it.slot==='Arma', nd=isW?itemDmg(it):0, od=isW&&cur?itemDmg(cur):0, dd=isW?(cur?nd-od:nd):0;
 const dmgLine=!isW?'':equipped?`<div class="loot-stat" style="color:#22c55e;font-weight:700">⚔️ Dano da arma: ${nd} por golpe — item equipado</div>`
  :!cur?`<div class="loot-stat" style="color:#22c55e;font-weight:700">⚔️ Dano da arma: ${nd} por golpe (sem arma equipada)</div>`
  :dd>0?`<div class="loot-stat" style="color:#22c55e;font-weight:700">▲ +${dd} de dano por golpe — o equipado dá ${od}, este dá ${nd}</div>`
  :dd<0?`<div class="loot-stat" style="color:#ef4444;font-weight:700">▼ ${dd} de dano por golpe — o equipado dá ${od}, este dá ${nd}</div>`
  :`<div class="loot-stat" style="color:#9ca3af;font-weight:700">= Mesmo dano por golpe (${nd})</div>`;
 openPanel('🎒 Inventário e Equipamentos',`
 <button class="ghost" onclick="showBag()">← Voltar ao inventário</button>
 <div class="inv-detail" style="border-color:${col}">
  <div class="loot-img">${itemIcon(it)}</div>
  <div class="loot-name" style="color:${col}">${it.name}${it.plus?` +${it.plus}`:''}</div>
  <div class="loot-rar" style="color:${col}">${it.rarity}${isW&&weaponOf(it)?` · ${weaponOf(it).type} — só ${it.weaponClass||hero.className}`:''}</div>
  <div class="loot-slot">Slot: ${it.slot} ${itemIcon(it)}</div>
  <div class="loot-stat">Poder: ${it.power} · Fortalecimento: +${it.plus||0}</div>
  ${dmgLine}
  <div class="loot-stat">Vale 🪙 ${fmtBR(itemValue(it))} de ouro</div>
  <div class="loot-stat">${equipped?'✅ Item equipado':cmpText(it)}</div>
  ${cur?`<div class="loot-stat">Equipado agora: ${cur.name} (Poder ${cur.power} · +${cur.plus||0}${isW?` · ⚔️ Dano ${od}`:''})</div>`:''}
  <div class="tabs" style="justify-content:center">
   ${equipped?`<button onclick="unequip('${it.slot}')">Desequipar</button>`:`<button onclick="equip('${it.id}')">Equipar</button>`}
   ${equipped?'':`<button onclick="sellOne('${it.id}')">Vender (🪙 ${fmtBR(itemValue(it))})</button>`}
  </div>
 </div>`,{hideGold:true});
}
function equip(id){const it=(hero.inventory||[]).find(x=>x.id===id);if(!it)return;
 // Arma de outra classe não equipa: um Arco é só de Arqueiro, uma
 // Espada é só de Guerreiro, e por aí vai.
 if(it.slot==='Arma'&&it.weaponClass&&it.weaponClass!==hero.className){const w=WEAPON_BY_CLASS[it.weaponClass]||WEAPON_BY_CLASS.Guerreiro;toast(`Essa ${w.type} é de ${it.weaponClass} — você é ${hero.className}.`);return}
 const old=(hero.equipment||{})[it.slot];hero.equipment[it.slot]=it;hero.inventory=hero.inventory.filter(x=>x.id!==id);if(old)hero.inventory.push(old);socket.emit('save',{hero});renderHero();showBag()}
function unequip(slot){const it=(hero.equipment||{})[slot];if(!it)return;if((hero.inventory||[]).length>=40){toast('Mochila cheia (40). Venda algo primeiro.');return}delete hero.equipment[slot];hero.inventory.push(it);socket.emit('save',{hero});renderHero();showBag()}
function sellOne(id){const it=(hero.inventory||[]).find(x=>x.id===id);if(!it)return;const g=itemValue(it);hero.gold+=g;hero.inventory=hero.inventory.filter(x=>x.id!==id);socket.emit('save',{hero});renderHero();toast('Vendido '+it.name+' por '+fmt(g)+' ouro.');showBag()}
function toggleSellRarity(r){const n=(hero.inventory||[]).filter(x=>x.rarity===r).length;if(!n){toast('Nada '+r+' na mochila.');return}if(_sellSel.has(r))_sellSel.delete(r);else _sellSel.add(r);showShop()}
function sellSelected(){const sel=(hero.inventory||[]).filter(x=>_sellSel.has(x.rarity));if(!sel.length){toast('Nenhum item selecionado.');return}let g=0;sel.forEach(x=>g+=itemValue(x));hero.gold+=g;hero.inventory=hero.inventory.filter(x=>!_sellSel.has(x.rarity));_sellSel=new Set();socket.emit('save',{hero});renderHero();toast('Vendidos '+sel.length+' itens por '+fmt(g)+' ouro.');showShop()}
function selectNormalIncomum(){const inv=hero.inventory||[];const has=r=>inv.some(x=>x.rarity===r);_sellSel=new Set(['Normal','Incomum'].filter(has));if(!_sellSel.size){toast('Nada Normal ou Incomum na mochila.');return}showShop()}
function showZodiac(){if((hero.ascensions||0)<6){openPanel('Zodíaco','Trancado: precisa de 6 ascensões. Depois, 1 ponto por ascensão.');return}openPanel('Zodíaco — '+hero.zodiacPoints+' pontos',['Áries','Touro','Gêmeos','Câncer','Leão','Virgem','Libra','Escorpião','Sagitário','Capricórnio','Aquário','Peixes'].map(z=>`<div class="item"><span>${z} Nv ${hero.zodiac[z]||0}</span><button onclick="zod('${z}')">+1 ponto</button></div>`).join(''))}
function zod(z){if(!hero.zodiacPoints)return toast('Sem pontos de zodíaco.');hero.zodiacPoints--;hero.zodiac[z]=(hero.zodiac[z]||0)+1;socket.emit('save',{hero});showZodiac()}
let _rankTab='poder';
const RANK_TABS=[['poder','⚡ Poder'],['andar','🏯 Andar'],['guilda','🏰 Guilda'],['ascensao','✦ Ascensão']];
async function showRanking(tab){
 _rankTab=tab||_rankTab;
 openPanel('🏆 Ranking',`<div class="tabs">${RANK_TABS.map(([k,l])=>`<button onclick="showRanking('${k}')" style="${_rankTab===k?'background:#7c3aed;color:#fff':''}">${l}</button>`).join('')}</div><div id="rankList"><p>Carregando...</p></div>`,{hideGold:true});
 try{
  const j=await apiCall('/api/ranking?tab='+_rankTab);
  renderRankList(j.ranking||j.guilds||j.list||[]);
 }catch(e){
  // Fallback: ranking por socket (só Poder).
  const r=window._ranking||[];
  renderRankList(r.map(x=>({name:x.name,power:x.power,vipTier:x.vipTier||x.vip})));
 }
}
function renderRankList(list){
 const el=document.getElementById('rankList');if(!el)return;
 if(!list||!list.length){el.innerHTML='<p>Ninguém por aqui ainda.</p>';return}
 el.innerHTML=list.map((x,i)=>{
  const name=x.name||x.username||x.guild||'?';
  const tier=x.vipTier||null;
  const isVip=x.vip===true||!!tier;
  const isEsm=tier==='esmeralda'||tier==='Esmeralda';
  const vipIc=isVip?('<span class="vip-ic '+(isEsm?'esm':'ouro')+'">◆</span>'):'';
  const val=_rankTab==='andar'?('Andar '+(x.floor||x.maxFloor||x.value||'—'))
    :_rankTab==='ascensao'?(((x.ascensions??x.value??'—'))+' ✦')
    :('⚡ '+fmt(x.power||x.value||0));
  const cls=isVip?(isEsm?'vip-name-esmeralda':'vip-name-ouro'):'';
  return `<div class="item"><span>${i+1}. <span class="${cls}">${vipIc}${name}</span></span><span>${val}</span></div>`;
 }).join('');
}
async function showFloors(){
 let floors=null;
 try{const j=await apiCall('/api/tower/floors');floors=j.floors||j.list||null;}catch(e){}
 let h='';
 if(floors&&floors.length){h=floors.map(f=>{const n=typeof f==='object'?(f.floor||f.number):f;return `<button onclick="goFloor(${n})" style="margin:2px">Andar ${n} – ${floorName(n)}</button>`}).join('')}
 else{for(let f=1;f<=(hero.maxFloor||1);f++)h+=`<button onclick="goFloor(${f})" style="margin:2px">Andar ${f} – ${floorName(f)}</button>`}
 openPanel('Andares Liberados',h||'Só o andar 1.');
}
function goFloor(f){closePanel();towerEnter(f)}
async function towerEnter(f){
 // Entra no andar pela API nova; se o backend ainda não tem a rota, cai
 // para o socket (que já funciona). Sem andar, o servidor leva ao 100
 // primeiro (Cidade Luar) quando liberado, senão ao andar atual.
 try{
  const j=await apiCall('/api/tower/enter',f?{floor:f}:{});
  if(j&&j.hero){hero=j.hero;renderHero()}
  setTimeout(()=>{if(hero&&hero.location==='city'){if(f)socket.emit('changeFloor',{floor:f});else socket.emit('enterTower',{})}},1500);
 }catch(e){if(f)socket.emit('changeFloor',{floor:f});else socket.emit('enterTower',{})}
}
function showForge(){
 if(hero.floor<55&&hero.maxFloor<55){openPanel('Forja','Trancada: chegue no andar 55.');return}
 const order=['Comum','Incomum','Raro','Épico','Lendário','Mítico'];
 const toolRows=['machado','picareta'].map(tool=>{
  const t=toolInfo(tool);const idx=t.rarityIdx||0;const cur=order[idx]||'Comum';const next=order[idx+1];
  return `<div class="item"><span>${tool==='machado'?'🪓 Machado':'⛏️ Picareta'} — ${cur} · Nv ${t.level}</span>${next?`<span style="text-align:right"><small>${TOOL_UPGRADE_COSTS[next]}</small><br><button onclick="upgradeTool('${tool}')">Melhorar p/ ${next}</button></span>`:'<span>★ Máximo</span>'}</div>`;
 }).join('');
 openPanel('Forja — andar 55',`<p>Escolha um item da mochila para forjar. Custo em ouro + pedras. Itens Raro em diante brilham na cor da raridade.</p><button onclick="forge()">Forjar item aleatório (Comum)</button> <button class="glow glow-raro" onclick="forge()">Forjar Rara (garante Raro+)</button> <button class="glow glow-lendario" onclick="forge()">Forjar Lendária (garante Lendário+)</button><h3 class="inv-sec">🔨 Forja de Ferramentas</h3><p class="panel-intro">Melhora o machado e a picareta: Comum → Incomum → Raro → Épico → Lendário → Mítico. Ferramenta mais rara colhe mais rápido e pode dar +1 recurso extra.</p>${toolRows}`);
}
async function upgradeTool(tool){
 try{const j=await apiCall('/api/resource/upgrade-tool',{tool});if(j.hero)hero=j.hero;renderHero();toast('Ferramenta melhorada!');showForge();}
 catch(e){toast(e.message||'Não foi possível melhorar a ferramenta.')}
}
function forge(){const r=['Raro','Épico','Lendário'][Math.floor(Math.random()*3)];const w=WEAPON_BY_CLASS[hero.className]||WEAPON_BY_CLASS.Guerreiro;const it={id:'f'+Date.now(),name:r+' '+w.type+' da Forja',slot:'Arma',rarity:r,power:20+hero.floor*2,plus:0,weapon:w.type,weaponClass:hero.className};hero.inventory.push(it);hero.gold=Math.max(0,hero.gold-100);socket.emit('save',{hero});toast('Forja: '+it.name);showForge()}
async function showGuild(){
 openPanel('🏰 Guilda','<div id="guildBody"><p>Carregando guildas...</p></div>',{hideGold:true});
 let guilds=[];
 try{const j=await apiCall('/api/ranking?tab=guilda');guilds=j.ranking||j.guilds||j.list||[];}catch(e){}
 const my=hero.guild||null;
 const body=document.getElementById('guildBody');if(!body)return;
 body.innerHTML=`
  <p class="panel-intro">Sua guilda: <b>${my||'nenhuma'}</b>${my?` <button onclick="guildLeave()">Sair</button>`:''}</p>
  ${my?`<p class="panel-intro">Lema: <input id="guildMotto" placeholder="Lema da guilda" value="${(hero.guildMotto||'').replace(/"/g,'&quot;')}"> <button onclick="guildMotto()">Salvar lema</button></p><p class="panel-intro">Expulsar membro: <input id="guildKick" placeholder="Nome do herói"> <button onclick="guildKick()">Expulsar</button></p>`:''}
  <h3 class="inv-sec">Criar guilda</h3>
  <p class="panel-intro">Precisa de level 50 e 300 mil de ouro (descontado na hora). Entrar numa guilda é de graça.</p>
  <div style="display:flex;gap:6px"><input id="gname" placeholder="Nome da guilda"><button onclick="guildCreate()">Criar guilda</button></div>
  <h3 class="inv-sec">Guildas do servidor</h3>
  ${guilds.length?guilds.map(g=>{const n=g.name||g.guild||'?';const members=Array.isArray(g.members)?g.members.length:(g.members||'');return `<div class="item"><span>🏰 ${n}${members!==''?` · ${members} membros`:''}</span><span>⚡ ${fmt(g.power||g.value||0)}</span>${!my?`<button onclick="guildJoin('${String(n).replace(/'/g,"\\'")}')">Entrar</button>`:''}</div>`}).join(''):'<p class="panel-intro">Nenhuma guilda criada ainda. Seja a primeira!</p>'}`;
}
async function refreshHeroFromServer(){
 try{const j=await apiCall('/api/hero');if(j&&j.hero){hero=j.hero;renderHero();return true}}catch(e){}
 return false;
}
async function guildCreate(){
 const n=(document.getElementById('gname')||{}).value||'';
 if(!n.trim()){toast('Digite o nome da guilda.');return}
 try{await apiCall('/api/guild/create',{name:n.trim()});await refreshHeroFromServer();toast('Guilda '+n.trim()+' criada!');showGuild();}
 catch(e){toast(e.message||'Não foi possível criar a guilda.')}
}
async function guildJoin(name){
 try{await apiCall('/api/guild/join',{name});await refreshHeroFromServer();toast('Você entrou na guilda '+name+'!');showGuild();}
 catch(e){toast(e.message||'Não foi possível entrar na guilda.')}
}
async function guildLeave(){
 try{await apiCall('/api/guild/leave',{});await refreshHeroFromServer();toast('Você saiu da guilda.');showGuild();}
 catch(e){toast(e.message||'Não foi possível sair da guilda.')}
}
async function guildKick(){
 const m=(document.getElementById('guildKick')||{}).value||'';
 if(!m.trim()){toast('Digite o nome do herói.');return}
 try{await apiCall('/api/guild/kick',{member:m.trim()});toast(m.trim()+' expulso da guilda.');showGuild();}
 catch(e){toast(e.message||'Não foi possível expulsar.')}
}
async function guildMotto(){
 const m=(document.getElementById('guildMotto')||{}).value||'';
 try{await apiCall('/api/guild/motto',{motto:m});hero.guildMotto=m;toast('Lema salvo!');}
 catch(e){toast(e.message||'Não foi possível salvar o lema.')}
}
function showFriends(){openPanel('Amigos',`<p>Online agora: ${Object.keys(players).join(', ')||'só você'}</p><input id="fname" placeholder="Nome do herói"><button onclick="addFriend()">Adicionar amigo</button><p>Amigos: ${(hero.friends||[]).join(', ')||'nenhum'}</p>`)}
function addFriend(){const n=document.getElementById('fname').value.trim();if(!n)return;hero.friends.push(n);socket.emit('save',{hero});toast('Pedido enviado para '+n)}
function showSeraphina(){openPanel('Seraphina ✦ Guardiã da Ascensão',hero.location==='city'?`<p>Para ascender, precisa do nível 200. Você está no nível ${hero.level}.</p><button onclick="ascend()">Ascender agora</button><p>Ascensão reseta o nível e dá pontos de zodíaco a partir da 6ª ascensão.</p>`:'<p>Seraphina só está na cidade. Use o botão 🏰 Cidade.</p>')}
function ascend(){socket.emit('ascend')}

const ADM_SLOTS=['Elmo','Peito','Calça','Botas','Luvas','Arma','Escudo','Colar','Anel','Anel2'];
function admVal(id){const e=document.getElementById(id);return e?e.value.trim():''}
function showAdmin(){
 if(!isAdmin()){toast('Só o ADM (sacola) entra aqui.');return}
 openPanel('👑 ADM — SacoLa',`
 <p style="color:#f5c542">Só a conta <b>sacola</b> vê este painel. Todos os comandos são checados no servidor.</p>
 <div class="adm-sec"><h3>🗡️ Criar item e dar para um jogador</h3>
 <input id="admTarget1" placeholder="Jogador (vazio = você)" value="${hero.username}">
 <select id="admRarity">${Object.keys(RAR).map(r=>`<option>${r}</option>`).join('')}</select>
 <select id="admSlot">${ADM_SLOTS.map(s=>`<option>${s}</option>`).join('')}</select>
 <input id="admPower" type="number" value="100" min="1" max="100000" placeholder="Poder">
 <button onclick="admCreate()">Criar item e dar</button></div>
 <div class="adm-sec"><h3>🔄 Trocar de classe</h3>
 <p style="font-size:12px;color:#aaa">Troca a classe na hora: sprite, ataque, defesa, HP/MP e as skills (Magias) passam a ser da nova classe. As skills da classe antiga são zeradas.</p>
 <input id="admTarget6" placeholder="Jogador (vazio = você)" value="${hero.username}">
 <select id="admClass">${Object.keys(CLASSES).map(c=>`<option ${c===hero.className?'selected':''}>${c}</option>`).join('')}</select>
 <button onclick="admChangeClass()">Trocar de classe</button></div>
 <div class="adm-sec"><h3>✏️ Renomear personagem</h3>
 <p style="font-size:12px;color:#aaa">Muda o nome do herói na hora: HUD, ranking, chat e lista de jogadores. Nome de 5 a 16 letras, único — se o nome já existir em outra conta, é recusado.</p>
 <input id="admTarget8" placeholder="Jogador (vazio = você)" value="${hero.username}">
 <input id="admNewName" placeholder="Novo nome (5 a 16 letras)" maxlength="16">
 <button onclick="admRename()">Renomear personagem</button></div>
 <div class="adm-sec"><h3>📈 Dar / tirar level</h3>
 <p style="font-size:12px;color:#aaa">Para você ou outro jogador (digite o nome do herói). Level 1 a 200, nunca abaixo de 1. Atualiza XP, HP/MP e poder.</p>
 <input id="admTarget7" placeholder="Jogador (vazio = você)" value="${hero.username}">
 <input id="admLevelAmt" type="number" value="1" min="1" max="199" placeholder="Quantos levels">
 <button onclick="admLevel(1)">+ Dar level</button> <button onclick="admLevel(-1)">− Tirar level</button>
 <p style="font-size:12px;color:#aaa;margin-top:6px">Ou definir o level exato:</p>
 <input id="admLevelSet" type="number" value="50" min="1" max="200" placeholder="Level exato">
 <button onclick="admSetLevel()">Definir level</button></div>
 <div class="adm-sec"><h3>🪙 Dar ouro</h3>
 <input id="admTarget2" placeholder="Jogador"><input id="admGold" type="number" value="10000" min="1" placeholder="Quantidade">
 <button onclick="admGive('giveGold','admTarget2','admGold')">Dar ouro</button></div>
 <div class="adm-sec"><h3>💎 Dar diamantes</h3>
 <input id="admTarget3" placeholder="Jogador"><input id="admGems" type="number" value="100" min="1" placeholder="Quantidade">
 <button onclick="admGive('giveGems','admTarget3','admGems')">Dar diamantes</button></div>
 <div class="adm-sec"><h3>🗑️ Remover item de um jogador</h3>
 <input id="admTarget4" placeholder="Jogador"><button onclick="admLoadItems()">Carregar itens dele</button>
 <div id="admItems"><p>Carregue os itens para ver a mochila dele.</p></div></div>
 <div class="adm-sec adm-danger"><h3>⛔ Banir conta</h3>
 <input id="admTarget5" placeholder="Jogador a banir"><button onclick="admBan()">Banir conta</button>
 <p style="font-size:12px;color:#aaa">Bane a conta: não entra mais e, se estiver online, é expulso na hora.</p></div>
 <div class="adm-sec adm-danger"><h3>🔄 Resetar o servidor</h3>
 <p style="font-size:12px">Volta todos os heróis online para a cidade (andar 1) e limpa as salas. O banco NÃO é apagado.</p>
 <button id="admResetBtn" onclick="admReset()">Resetar servidor</button></div>`);
}
function showAdminItems(target,h){
 const el=document.getElementById('admItems');if(!el)return;
 el.innerHTML=(h.inventory||[]).map(it=>`<div class="item"><span>${it.name} · ${it.rarity} · poder ${it.power}</span><button onclick="admRemove('${target}','${it.id}')">Remover</button></div>`).join('')||'<p>Mochila vazia.</p>';
}
function admCreate(){socket.emit('admin',{cmd:'createItem',target:admVal('admTarget1')||hero.username,rarity:admVal('admRarity'),slot:admVal('admSlot'),power:admVal('admPower')})}
function admChangeClass(){const t=admVal('admTarget6')||hero.username;const c=admVal('admClass');if(!c){toast('Escolha uma classe.');return}socket.emit('admin',{cmd:'changeClass',target:t,className:c})}
function admRename(){const t=admVal('admTarget8')||hero.username;const n=admVal('admNewName');if(!n){toast('Digite o novo nome.');return}if(n.length<5||n.length>16){toast('O novo nome precisa ter de 5 a 16 letras.');return}socket.emit('admin',{cmd:'renameHero',target:t,newName:n})}
function admLevel(sign){const t=admVal('admTarget7')||hero.username;const amt=Math.max(1,Math.min(199,parseInt(admVal('admLevelAmt'),10)||1));socket.emit('admin',{cmd:'setLevel',target:t,delta:sign*amt})}
function admSetLevel(){const t=admVal('admTarget7')||hero.username;const lvl=Math.max(1,Math.min(200,parseInt(admVal('admLevelSet'),10)||1));socket.emit('admin',{cmd:'setLevel',target:t,level:lvl})}
function admGive(cmd,tid,aid){const t=admVal(tid);if(!t){toast('Digite o jogador.');return}socket.emit('admin',{cmd,target:t,amount:admVal(aid)})}
function admLoadItems(){const t=admVal('admTarget4');if(!t){toast('Digite o jogador.');return}socket.emit('admin',{cmd:'getHero',target:t})}
function admRemove(target,itemId){socket.emit('admin',{cmd:'removeItem',target,itemId});setTimeout(admLoadItems,600)}
let admBanArmed=false;
function admBan(){const t=admVal('admTarget5');if(!t){toast('Digite o jogador.');return}if(!admBanArmed){admBanArmed=true;toast('Toque de novo para CONFIRMAR o ban de '+t);setTimeout(()=>admBanArmed=false,5000);return}admBanArmed=false;socket.emit('admin',{cmd:'ban',target:t})}
let admResetArmed=false;
function admReset(){if(!admResetArmed){admResetArmed=true;const b=document.getElementById('admResetBtn');if(b)b.textContent='CONFIRMAR RESET — todos voltam ao andar 1';toast('Toque de novo para CONFIRMAR o reset.');setTimeout(()=>{admResetArmed=false;const b2=document.getElementById('admResetBtn');if(b2)b2.textContent='Resetar servidor'},5000);return}admResetArmed=false;socket.emit('admin',{cmd:'resetServer',confirm:true});closePanel()}

function showConfig(){
 const vol=+(localStorage.getItem('torre_volume')||70);
 const mus=musicOn();
 const gfx=localStorage.getItem('torre_graphics')||'alto';
 openPanel(T('configTitle'),`<p class="panel-intro">${T('cfgIntro')}</p>
 <div class="item"><span>🌐 ${T('language')}</span><select id="langSelCfg" class="cfg-lang" onchange="setLang(this.value)"><option value="pt" ${lang==='pt'?'selected':''}>🇧🇷 Português</option><option value="en" ${lang==='en'?'selected':''}>🇺🇸 English</option><option value="es" ${lang==='es'?'selected':''}>🇪🇸 Español</option><option value="fr" ${lang==='fr'?'selected':''}>🇫🇷 Français</option><option value="ja" ${lang==='ja'?'selected':''}>🇯🇵 日本語</option></select></div>
 <div class="item"><span>🔊 Volume</span><span><input type="range" min="0" max="100" value="${vol}" style="width:130px;vertical-align:middle" oninput="setVolume(this.value)"><b id="volVal"> ${vol}%</b></span></div>
 <div class="item"><span>🎵 Música</span><button onclick="toggleMusic(this)">${mus?'✅ Ligada':'○ Desligada'}</button></div>
 <div class="item"><span>🎨 Gráficos</span><span><button class="${gfx==='baixo'?'':'ghost'}" onclick="setGraphics('baixo')">Baixo</button> <button class="${gfx==='medio'?'':'ghost'}" onclick="setGraphics('medio')">Médio</button> <button class="${gfx==='alto'?'':'ghost'}" onclick="setGraphics('alto')">Alto</button></span></div>
 <div class="cfg-btns"><button onclick="toggleFullscreen()">${T('fullscreen')}</button><button onclick="installApp()">${T('install')}</button><button onclick="checkAppVersion();toast(T('checkUpdate'))">${T('checkUpdate')}</button><button onclick="switchCharacter()">🔄 Trocar personagem</button><button onclick="logout()" class="sair">${T('logout')}</button></div>
 <p style="font-size:12px;color:#aaa">${T('cfgLogoutNote')}</p>`,{hideGold:true})}
document.getElementById('chatSend').onclick=sendChat;
document.getElementById('chatIn').addEventListener('keydown',e=>{if(e.key==='Enter')sendChat()});
// ===== Chat: só o ícone 💬 na tela. Tocar abre o painel; mensagem nova com ele fechado soma no selo. =====
let chatOpen=false, unread=0;
function updateChatBadge(){const b=document.getElementById('chatBadge');if(!b)return;b.style.display=unread>0?'flex':'none';b.textContent=unread>99?'99+':String(unread)}
function toggleChat(){chatOpen=!chatOpen;document.getElementById('chatbox').style.display=chatOpen?'block':'none';if(chatOpen){unread=0;updateChatBadge();const l=document.getElementById('chatlog');l.scrollTop=9999;document.getElementById('chatIn').focus()}}
function sendChat(){const t=document.getElementById('chatIn').value.trim();if(!t||!socket)return;let to=null;if(chatChannel==='privado'){to=prompt('Mensagem privada para quem? (nome do herói)');if(!to||!to.trim()){toast('Digite o nome do herói para mandar privado.');return}to=to.trim()}socket.emit('chat',{text:t,channel:chatChannel,to});document.getElementById('chatIn').value=''}
// ===== Interagir: portal da torre e NPCs =====
// Quando o herói encosta no portal ou num NPC, aparece o botão de interagir
// (não precisa adivinhar: o botão diz o que vai acontecer).
let nearInteract=null, _interactLabel='';
function setInteract(item){
  const b=document.getElementById('interactBtn'); if(!b)return;
  if(!item){ if(_interactLabel!==''){_interactLabel='';b.style.display='none'} return }
  if(_interactLabel!==item.label){_interactLabel=item.label;b.textContent=item.label}
  b.style.display='block';
}
function updateInteract(){
  if(!hero||!socket){nearInteract=null;setInteract(null);return}
  // 🌙 Cidade Luar: portais Descer/Subir + NPCs do Luar.
  if(hero.location==='luar'){
    if(Math.hypot(300-hero.x,640-hero.y)<70){nearInteract={type:'luar-down',label:'⬇ Descer andar'};setInteract(nearInteract);return}
    if(Math.hypot(900-hero.x,640-hero.y)<70){nearInteract={type:'luar-up',label:'⬆ Subir andar'};setInteract(nearInteract);return}
    let best=null,bd=75;
    for(const n of LUAR_NPCS){const d=Math.hypot(hero.x-n.x,hero.y-n.y);if(d<bd){bd=d;best=n}}
    if(best){nearInteract={type:'npc',npc:best,label:'💬 Falar com '+best.name};setInteract(nearInteract)}
    else{nearInteract=null;setInteract(null)}
    return;
  }
  // Na torre: a ESCADA "Subir" no topo do labirinto é a saída do andar.
  // Perto dela aparece o botão Subir (só funciona com o andar limpo).
  if(hero.location!=='city'){
    const st=stairsPos();
    if(st&&Math.hypot(st.x-hero.x,st.y-hero.y)<70){
      const alive=monsters.filter(m=>m.hp>0).length;
      const nf=isMestres()?mestresFloor()+1:hero.floor+1;
      nearInteract={type:'stairs',label:alive===0?('⬆️ Subir — Andar '+nf):('🔒 Subir — faltam '+alive+' monstros')};
      setInteract(nearInteract);return;
    }
    nearInteract=null;setInteract(null);return;
  }
  const px=hero.x, py=hero.y;
  // Torre dos Mil Andares no centro da cidade.
  if(Math.hypot(px-600,py-300)<95){nearInteract={type:'portal',label:'🗼 Entrar na Torre'};setInteract(nearInteract);return}
  // Torre dos Recursos no oeste da praça.
  if(Math.hypot(px-300,py-360)<70){nearInteract={type:'recurso',label:'🪓⛏️ Torre dos Recursos'};setInteract(nearInteract);return}
  // Baú da cidade na praça.
  if(Math.hypot(px-600,py-500)<60){nearInteract={type:'bau',label:'📦 Baú da Cidade'};setInteract(nearInteract);return}
  let best=null,bd=75;
  const all=[...NPCS.map(n=>({x:n.x,y:n.y,name:n.name,role:n.role,kind:'npc'})),...CITIZENS.map(c=>({x:c.x,y:c.y,name:c.name,role:c.kind,kind:'citizen'}))];
  for(const n of all){const d=Math.hypot(px-n.x,py-n.y);if(d<bd){bd=d;best=n}}
  if(best){nearInteract={type:'npc',npc:best,label:'💬 Falar com '+best.name};setInteract(nearInteract)}
  else{nearInteract=null;setInteract(null)}
}
function isMestres(){return hero&&(hero.location==='mestres'||hero.location==='ancestral')}
function mestresFloor(){return Math.max(1,Math.min(100,hero.mestresFloor||hero.ancestralFloor||1))}
async function advanceMestres(){const f=Math.min(100,mestresFloor()+1);try{const j=await apiCall('/api/tower/enter',{tower:'mestres',floor:f});if(j&&j.hero){hero=j.hero;renderHero()}}catch(e){if(socket)socket.emit('enterMestres',{floor:f})}}
function doInteract(){
  if(!nearInteract)return;
  if(nearInteract.type==='portal'){enterTower();return}
  if(nearInteract.type==='recurso'){showResources();return}
  if(nearInteract.type==='bau'){showStorage();return}
  if(nearInteract.type==='luar-down'){socket.emit('luarPortal',{dir:'down'});return}
  if(nearInteract.type==='luar-up'){socket.emit('luarPortal',{dir:'up'});return}
  if(nearInteract.type==='stairs'){
    const alive=monsters.filter(m=>m.hp>0).length;
    if(alive>0){toast('Derrote todos os monstros deste andar para subir — ainda faltam '+alive+'.');return}
    if(isMestres())advanceMestres();
    else socket.emit('changeFloor',{floor:Math.min(1000,hero.floor+1)});
    return;
  }
  const n=nearInteract.npc;
  if(n.name.startsWith('Seraphina'))showSeraphina();
  else if(n.name==='Mestre das Feras')showPet();
  else if(n.name.startsWith('Mestre'))showMaster();
  else if(n.name==='Marta')showShop();
  else if(n.name==='Borin')showForge();
  else if(n.name==='Luna')showWings();
  else if(n.name==='Heitor')showForge();
  else if(n.name==='Safira')showSafira();
  else showTalk(n);
}
function enterTower(){
  // Entrar na torre pela cidade: sempre vai primeiro ao andar 100
  // (Cidade Luar) quando liberado — de lá o jogador escolhe o andar.
  closePanel(); towerEnter();
}
async function enterAncestral(){
  // Torre dos Mestres: só se entra pela 🌙 Cidade Luar, sem exigir ascensão.
  const f=Math.max(1,Math.min(100,hero.mestresFloor||1));
  closePanel();
  try{const j=await apiCall('/api/tower/enter',{tower:'mestres',floor:f});if(j&&j.hero){hero=j.hero;renderHero()}}
  catch(e){if(socket)socket.emit('enterMestres',{floor:f})}
}
function showMaster(){
  openPanel('Mestre das Torres',`<p>A Torre tem 1000 andares. Você está no andar ${hero.floor} — ${floorName(hero.floor)} (máx. ${hero.maxFloor}).</p><button onclick="enterTower()">⛩ Entrar na Torre</button><p style="margin-top:10px">Torre dos Mestres: 100 andares, monstros muito mais fortes (nível 200+). Só se entra por aqui, na 🌙 Cidade Luar.</p><button onclick="enterAncestral()">Torre dos Mestres</button>`);
}
const SHOP_ITEMS=[['Normal',100],['Incomum',300],['Raro',800],['Épico',2500],['Lendário',8000],['Mítico',20000],['Divino',50000]];
function showShop(){
 // Loja da Marta: comprar itens + VENDA EM MASSA (só aqui — saiu do inventário).
 const inv=hero.inventory||[];
 const rarBtns=Object.keys(RAR).map(r=>{
  const items=inv.filter(x=>x.rarity===r);const n=items.length;
  const g=items.reduce((s,x)=>s+itemValue(x),0);const sel=_sellSel.has(r);
  return `<button class="inv-rar ${sel?'sel':''} ${n===0?'dim':''}" onclick="toggleSellRarity('${r}')"><span class="rr-top"><span class="rr-dot" style="background:${RAR[r]}"></span><span style="color:${RAR[r]}">${sel?'✓ ':''}${r}</span>&nbsp;<span style="color:#fff">×${n}</span></span><span class="rr-gold">🪙 ${fmtBR(g)}</span></button>`;
 }).join('');
 const selItems=inv.filter(x=>_sellSel.has(x.rarity));
 const selGold=selItems.reduce((s,x)=>s+itemValue(x),0);
 const sellStatus=selItems.length?`${selItems.length} ${selItems.length===1?'item selecionado':'itens selecionados'} — 🪙 ${fmtBR(selGold)}`:'Nenhum item selecionado — toque numa raridade acima.';
 const sellBox=`<div class="inv-sell"><h3>💰 Venda em massa — selecione a raridade</h3><p class="inv-note">Toque numa raridade e <b>todos os itens dela</b> na mochila ficam selecionados (✓). Depois é só tocar em <b>Vender selecionados</b> e vende tudo de uma vez. Itens equipados não entram.</p><div class="inv-rar-grid">${rarBtns}</div><p class="inv-status">${sellStatus}</p><button class="inv-sell-btn ${selItems.length?'':'off'}" ${selItems.length?'':'disabled'} onclick="sellSelected()">💰 Vender selecionados (${selItems.length}) · 🪙 ${fmtBR(selGold)}</button><button class="inv-sell-btn2" onclick="selectNormalIncomum()">Selecionar Normais + Incomuns</button></div>`;
 openPanel('Loja da Marta',SHOP_ITEMS.map(([r,c])=>`<div class="item ${glowCls(r)}" style="border-color:${RAR[r]}"><span style="color:${RAR[r]}">${r} — ${fmt(c)} 🪙</span><button onclick="buyShop('${r}')">Comprar</button></div>`).join('')+`<p>Você tem ${fmt(hero.gold)} de ouro.</p>`+sellBox);
}
function buyShop(rarity){socket.emit('buyShop',{rarity})}
const NPC_TALK={
  Guarda:'A cidade está segura... por enquanto. A Torre não perdoa os despreparados.',
  Mercador:'Tenho bugigangas e mapas! Quer ver a loja da Marta? É a melhor da cidade.',
  Ana:'Você viu o portal? Dizem que no andar 1000 mora um deus...',
  Lia:'Quando eu crescer quero ser Arqueira igual você!',
  'Ancião':'Jovem, a Torre testa a paciência. Suba um andar de cada vez.'
};
function showTalk(n){
  openPanel(n.name,`<p>${NPC_TALK[n.name]||('Olá, '+hero.username+'!')}</p>${n.name==='Mercador'?'<button onclick="showShop()">Ver a Loja da Marta</button>':''}`);
}
// Movimento: toque/arrastar + WASD, zoom fixo 0.56x em todo lugar
let target=null;
cv.addEventListener('pointerdown',e=>{closeMenu();const r=cv.getBoundingClientRect();target={x:(e.clientX-r.left)/cam.zoom+cam.x,y:(e.clientY-r.top)/cam.zoom+cam.y}});
cv.addEventListener('pointermove',e=>{if(!target)return;const r=cv.getBoundingClientRect();target={x:(e.clientX-r.left)/cam.zoom+cam.x,y:(e.clientY-r.top)/cam.zoom+cam.y}});
addEventListener('pointerup',()=>target=null);
addEventListener('keydown',e=>keys[e.key.toLowerCase()]=true);addEventListener('keyup',e=>keys[e.key.toLowerCase()]=false);
setInterval(()=>{if(!socket||!hero)return;socket.emit('save',{hero})},2000);
function loop(){
 requestAnimationFrame(loop);
 if(!hero)return;
 const sp=(1.6+(hero.upgrades?.Velocidade||0)*0.35)*(1+wingBonusClient(hero).spdPct); // VELOCIDADE FRACA NO COMEÇO: herói novo anda devagarzinho (1,6 px/quadro); cada nível de Velocidade (+2 no atributo, comprado com ouro em Ataques) deixa ele bem mais rápido — a velocidade cresce com o upgrade, como o Magno pediu. A asa equipada também aumenta a velocidade.
 let dx=0,dy=0;
 if(keys['w']||keys['arrowup'])dy-=sp;if(keys['s']||keys['arrowdown'])dy+=sp;if(keys['a']||keys['arrowleft'])dx-=sp;if(keys['d']||keys['arrowright'])dx+=sp;
 if(target){const ddx=target.x-hero.x,ddy=target.y-hero.y;const d=Math.hypot(ddx,ddy);if(d>6){dx=ddx/d*sp;dy=ddy/d*sp}else target=null}
 if(auto){
   // AUTOMÁTICO: caça TODOS os monstros do andar, depois anda até o portal
   // de saída e vai para o próximo andar — e repete, andar após andar.
   // O caminho é pelo labirinto (BFS por lajes de chão): ele nunca anda em
   // linha reta através das paredes e nunca trava num beco sem saída.
   if(hero.location==='city'){
     // Na cidade não há monstros: anda até o portal e entra na torre.
     // Só manda entrar UMA vez por chegada (autoPortalSent): antes mandava
     // o pedido a cada quadro até o servidor responder.
     const d=Math.hypot(600-hero.x,340-hero.y);
     if(d<70){if(!autoPortalSent){autoPortalSent=true;portalSentAt=Date.now();enterTower()}else if(Date.now()-portalSentAt>3000){autoPortalSent=false}}
     else{dx=(600-hero.x)/d*sp;dy=(340-hero.y)/d*sp}
   } else if(hero.location==='luar'){
     // Na Cidade Luar não há monstros: anda até o portal Subir e volta
     // para o último andar aberto acima de 100.
     const d=Math.hypot(900-hero.x,640-hero.y);
     if(d<70){if(!autoPortalSent){autoPortalSent=true;portalSentAt=Date.now();socket.emit('luarPortal',{dir:'up'})}else if(Date.now()-portalSentAt>3000){autoPortalSent=false}}
     else{dx=(900-hero.x)/d*sp;dy=(640-hero.y)/d*sp}
   } else {
     const alive=monsters.filter(x=>x.hp>0);
     const m=alive.sort((a,b)=>Math.hypot(a.x-hero.x,a.y-hero.y)-Math.hypot(b.x-hero.x,b.y-hero.y))[0];
     if(m){
       const d=Math.hypot(m.x-hero.x,m.y-hero.y);
       // Só ataca com linha de visão: se há parede entre ele e o monstro,
       // anda pelo labirinto (BFS) até o mesmo corredor — não ataca através
       // da parede. O servidor bloqueia do mesmo jeito, isto evita o
       // Automático ficar parado batendo no muro.
       if(d>90||!hasLOS(hero.x,hero.y,m.x,m.y)){
         const [tx,ty]=tileOf(m.x,m.y);
         const mv=followAutoPath(tx,ty,sp);dx=mv.dx;dy=mv.dy;
       } else {
         // Parado atacando: vira o rosto para o monstro (não fica de frente fixo).
         heroDir=Math.abs(m.x-hero.x)>Math.abs(m.y-hero.y)?(m.x>hero.x?'right':'left'):(m.y>hero.y?'down':'up');
         doAttack(m.id);
         // Efeito da skill da classe: de vez em quando mostra o nome da skill.
         const list=CLASS_SKILLS[hero.className]||[];
         const top=list.find(s=>(hero.skills&&hero.skills[s.key])>0);
         if(top&&Date.now()-lastSkillFx>4000){lastSkillFx=Date.now();addFloater(m.x,m.y-34,top.name,'#facc15')}
       }
     }
     else if(chests.filter(c=>!c.opened).length){
       // Vai ao baú MAIS PRÓXIMO que ainda está FECHADO: um baú já aberto
       // não pode segurar o Automático (antes ele andava até o baú aberto e
       // ficava parado lá para sempre, sem nunca ir para a escada).
       const open=chests.filter(c=>!c.opened);
       const c=open.slice().sort((a,b)=>Math.hypot(a.x-hero.x,a.y-hero.y)-Math.hypot(b.x-hero.x,b.y-hero.y))[0];const d=Math.hypot(c.x-hero.x,c.y-hero.y);
       if(d<40)tryOpenChest(c.id);
       else{const [tx,ty]=tileOf(c.x,c.y);const mv=followAutoPath(tx,ty,sp);dx=mv.dx;dy=mv.dy}
     }
     else if(!autoPortalSent){
       // Andar limpo: anda até o portal de saída (laje mais longe da entrada)
       // e só então troca de andar. Sem teleporte direto.
       const fl=isMestres()?mestresFloor():hero.floor;
       const [ex,ey]=mazeExitTile(fl,isMestres());
       const px=ex*40+20, py=ey*40+20;
       const d=Math.hypot(px-hero.x,py-hero.y);
       if(d<30){
         autoPortalSent=true; stairsSent=true; resetAutoPath();
         if(isMestres())advanceMestres();
         else socket.emit('changeFloor',{floor:Math.min(1000,hero.floor+1)});
       } else {
         const mv=followAutoPath(ex,ey,sp);dx=mv.dx;dy=mv.dy;
       }
     }
   }
 }
 // MORTO: não anda — nem tecla, nem toque, nem Automático. O corpo fica
 // parado no chão durante os 3 s da animação de morte, até voltar à cidade.
 // (O servidor já bloqueia ataque de herói morto; aqui trava o movimento.)
 if(hero.hp<=0||heroDeadStart){dx=0;dy=0;target=null}
 if(dx||dy){heroMoving=true;heroDir=Math.abs(dx)>Math.abs(dy)?(dx>0?'right':'left'):(dy>0?'down':'up')}else heroMoving=false;
 if(hero.hp<=0){if(!heroDeadStart)heroDeadStart=Date.now()}else heroDeadStart=0;
 if(dx||dy){
   // Colisão com as paredes do labirinto (só na torre; a cidade é aberta).
   // Eixo X e depois eixo Y, para o herói deslizar ao longo da parede em vez
   // de travar. O servidor valida o mesmo labirinto — não dá para atravessar
   // parede nem com teleporte.
   const ox=hero.x, oy=hero.y;
   if(hero.location==='city'){hero.x=Math.max(20,Math.min(CITY_W-20,hero.x+dx));hero.y=Math.max(20,Math.min(CITY_H-20,hero.y+dy))}
   else{
     const mz=mazeForFloor(isMestres()?mestresFloor():hero.floor,isMestres());
     const nx=Math.max(20,Math.min(780,hero.x+dx));
     // Raio de colisão 10 (antes 13): corredor mais largo para andar.
     if(!mazeHitsWall(mz,nx,hero.y,10))hero.x=nx;
     const ny=Math.max(20,Math.min(460,hero.y+dy));
     if(!mazeHitsWall(mz,hero.x,ny,10))hero.y=ny;
   }
   if(hero.x!==ox||hero.y!==oy)socket.emit('move',{x:hero.x,y:hero.y});
 }
 updateInteract();
 // Andar na escada "Subir" (modo manual): com o andar limpo, subir de andar
 // é só encostar na escada. O servidor bloqueia se ainda houver monstros.
 if(!auto&&hero.hp>0&&!heroDeadStart&&hero.location!=='city'&&hero.location!=='luar'){
   const st=stairsPos();
   if(st){
     const sd=Math.hypot(st.x-hero.x,st.y-hero.y);
     if(sd>70)stairsSent=false;
     else if(sd<32&&!stairsSent&&monsters.filter(m=>m.hp>0).length===0){
       stairsSent=true;
       if(isMestres())advanceMestres();
       else socket.emit('changeFloor',{floor:Math.min(1000,hero.floor+1)});
     }
   }
 }
 // tiro automático (1 ascensão) e ataque automático perto — só com linha
 // de visão: sem parede entre o herói e o monstro.
 const near=monsters.find(m=>m.hp>0&&Math.hypot(m.x-hero.x,m.y-hero.y)<110&&hasLOS(hero.x,hero.y,m.x,m.y));
 if(near&&!auto&&hero.hp>0&&!heroDeadStart){heroDir=Math.abs(near.x-hero.x)>Math.abs(near.y-hero.y)?(near.x>hero.x?'right':'left'):(near.y>hero.y?'down':'up');doAttack(near.id)}
 // Baú no modo manual: encostar no baú abre ele (antes só o Automático
 // abria baú — o jogador manual nunca ganhava o loot). Só baú fechado.
 if(!auto&&hero.hp>0&&!heroDeadStart&&chests.filter(c=>!c.opened).length){
   const c=chests.filter(c=>!c.opened).slice().sort((a,b)=>Math.hypot(a.x-hero.x,a.y-hero.y)-Math.hypot(b.x-hero.x,b.y-hero.y))[0];
   if(Math.hypot(c.x-hero.x,c.y-hero.y)<44)tryOpenChest(c.id);
 }
 // clarear mapa para sempre (só na torre — a cidade nunca tem névoa).
 // Marca TODAS as lajes num raio de ~120px do herói, não só a laje onde ele está,
 // para o mapa ir clareando aos poucos enquanto ele anda. A chave é por andar
 // (tower:N ou mestres:N), então sair do andar, voltar à cidade ou recarregar
 // a página nunca apaga o que já foi clareado.
 if(hero.location!=='city'&&hero.location!=='luar'){
   const floorKey=hero.location+':'+(isMestres()?mestresFloor():hero.floor)+':';
   let changed=false;
   const tx0=Math.max(0,Math.floor((hero.x-120)/40)),tx1=Math.min(19,Math.floor((hero.x+120)/40));
   const ty0=Math.max(0,Math.floor((hero.y-120)/40)),ty1=Math.min(11,Math.floor((hero.y+120)/40));
   for(let ty=ty0;ty<=ty1;ty++)for(let tx=tx0;tx<=tx1;tx++){
     if(Math.hypot(tx*40+20-hero.x,ty*40+20-hero.y)>120)continue;
     const key=floorKey+tx+','+ty;
     if(!cleared.has(key)){cleared.add(key);changed=true}
   }
   if(changed){
     localStorage.setItem('torre_cleared',JSON.stringify([...cleared]));
     // Salva as lajes clareadas NO SERVIDOR, junto com o herói (o auto-save
     // de 2s manda o hero inteiro): por andar, para sempre. Assim o andar
     // aberto nunca fecha de novo — nem saindo e voltando, nem em outro
     // aparelho, nem apagando o save local.
     if(!hero.cleared)hero.cleared={};
     const fk=hero.location+':'+(isMestres()?mestresFloor():hero.floor);
     hero.cleared[fk]=[...cleared].filter(k=>k.startsWith(fk+':')).map(k=>k.slice(fk.length+1));
   }
 }
 draw();
}
// ===== Sprites detalhados desenhados em canvas (sem arquivos externos) =====
function rr(x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath()}
function hash2(a,b){let h=(a*374761393+b*668265263)^(a*2246822519);h=(h^(h>>13))*1274126177;return ((h^(h>>16))>>>0)/4294967295}
function tileShade(tx,ty,fl){const h=hash2(tx*7+fl*13,ty*11+fl*3);return h}
const NPCS=[
 {x:720,y:300,name:'Seraphina ✦',role:'Guardiã da Ascensão',robe:'#f8f4ff',trim:'#ffd700',hair:'#fff7cc'},
 {x:170,y:520,name:'Marta',role:'Loja',robe:'#7c2d12',trim:'#f59e0b',hair:'#78350f'},
 {x:1030,y:520,name:'Borin',role:'Ferreiro · Forja',robe:'#3f3f46',trim:'#f97316',hair:'#111827'},
];
// NPCs da 🌙 Cidade Luar (andar 100): Luna, Heitor, Safira, Mestre das Feras e Mestre das Torres.
const LUAR_NPCS=[
 {x:420,y:300,name:'Luna',role:'Criação de Asas',robe:'#e0e7ff',trim:'#a855f7',hair:'#f5f3ff'},
 {x:600,y:200,name:'Heitor',role:'Forja Mítica',robe:'#3f3f46',trim:'#f97316',hair:'#111827'},
 {x:780,y:300,name:'Safira',role:'Engaste de Joias',robe:'#0e7490',trim:'#22d3ee',hair:'#164e63'},
 {x:420,y:480,name:'Mestre das Feras',role:'Evolução de Pets',robe:'#14532d',trim:'#4ade80',hair:'#78350f'},
 {x:780,y:480,name:'Mestre das Torres',role:'Torre dos Mestres',robe:'#1e3a8a',trim:'#60a5fa',hair:'#e5e7eb'},
];
function weaponGlowColor(){
  const w=hero&&hero.equipment&&hero.equipment.Arma;
  return w&&RAR[w.rarity]?RAR[w.rarity]:null;
}
// ===== Tamanho padrão dos personagens =====
// Herói, monstros e NPCs têm TODOS o mesmo tamanho padrão (CHAR_SCALE),
// maior que antes, para ninguém ficar maior que o outro. Só o Boss é
// maior que todos (BOSS_SCALE). O zoom fixo 0.56x não muda.
const CHAR_SCALE=1.15, BOSS_SCALE=1.85, HERO_SCALE=0.88; // herói SÓ ele ainda menor (1,05x → 0,88x); monstros, NPCs e Boss não mudam
// ===== Nome fixo acima da cabeça =====
// O nome NÃO pode ficar em cima da cabeça: o topo do sprite (célula
// inteira, 13*scale - altura da célula) é o ponto mais alto que o herói
// alcança em qualquer frame — Arqueiro: 13-72=-59*scale; Guerreiro:
// 13-56=-43*scale; classes em canvas: chapéu até -34*scale. A linha de
// base do nome fica 14px acima desse topo (a fonte de 12px ocupa ~9px
// acima da linha de base + respiração de ~1px), então nem andando, nem
// respirando, nem no frame mais alto a cabeça toca no nome. O nome é
// desenhado SEMPRE nessa altura fixa, não segue o balanço do herói.
function heroLabelOffsetY(className,scale){
  const top=className==='Arqueiro'?-59*scale:className==='Guerreiro'?-43*scale:-34*scale;
  return top-14;
}
// ===== Herói de costas e de perfil (classes desenhadas em canvas) =====
// Cima = de costas (nuca/capuz, sem rosto, arma nas costas).
// Esquerda/direita = de perfil, desenhado olhando para a direita e
// espelhado quando é para a esquerda. Baixo = de frente (o desenho de antes).
function drawHeroBackOrSide(className,C,dir){
  const cape={Guerreiro:'#7f1d1d',Arqueiro:'#14532d',Mago:'#4c1d95',Assassino:'#111827','Guardião':'#a16207'}[className]||'#7f1d1d';
  if(dir==='up'){
    // capa grande cobrindo as costas
    ctx.fillStyle=cape;ctx.beginPath();ctx.moveTo(-10,-8);ctx.lineTo(10,-8);ctx.lineTo(12,11);ctx.lineTo(-12,11);ctx.closePath();ctx.fill();
    ctx.strokeStyle='rgba(255,255,255,.15)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(0,-8);ctx.lineTo(0,10);ctx.stroke();
    // corpo / armadura (de costas, sem emblema no peito)
    ctx.fillStyle=C.c;rr(-9,-10,18,20,6);ctx.fill();
    ctx.fillStyle='rgba(0,0,0,.25)';rr(-9,2,18,8,6);ctx.fill();
    // braços ao lado do corpo
    ctx.fillStyle=C.c;rr(-13,-8,5,12,2);ctx.fill();rr(8,-8,5,12,2);ctx.fill();
    ctx.fillStyle='#8b5a2b';rr(-13,2,5,4,2);ctx.fill();rr(8,2,5,4,2);ctx.fill();
    // ombreiras, cinto e botas
    ctx.fillStyle='rgba(255,255,255,.28)';ctx.beginPath();ctx.arc(-10,-8,4,0,7);ctx.arc(10,-8,4,0,7);ctx.fill();
    ctx.fillStyle='#b45309';ctx.fillRect(-9,3,18,3);ctx.fillStyle='#facc15';ctx.fillRect(-2,3,4,3);
    ctx.fillStyle='#1f2937';rr(-8,10,6,4,2);ctx.fill();rr(2,10,6,4,2);ctx.fill();
    // nuca (sem rosto)
    ctx.fillStyle='#f2c89b';ctx.beginPath();ctx.arc(0,-16,8,0,7);ctx.fill();
    // cabelo/capuz por classe, cobrindo a cabeça por trás
    if(className==='Arqueiro'){ctx.fillStyle='#166534';ctx.beginPath();ctx.moveTo(-9,-18);ctx.lineTo(0,-31);ctx.lineTo(9,-18);ctx.closePath();ctx.fill();ctx.fillStyle='#22c55e';ctx.beginPath();ctx.arc(0,-31,2,0,7);ctx.fill()}
    else if(className==='Mago'){ctx.fillStyle='#6d28d9';ctx.beginPath();ctx.moveTo(-10,-18);ctx.lineTo(0,-35);ctx.lineTo(10,-18);ctx.closePath();ctx.fill();ctx.fillStyle='#c084fc';ctx.beginPath();ctx.arc(0,-35,2.4,0,7);ctx.fill()}
    else if(className==='Assassino'){ctx.fillStyle='#1f2937';ctx.beginPath();ctx.arc(0,-17,8.5,Math.PI,0);ctx.fill();ctx.fillRect(-8,-24,16,6);ctx.fillStyle='#ef4444';ctx.fillRect(-8,-19,16,1.6)}
    else if(className==='Guardião'){ctx.fillStyle='#facc15';ctx.beginPath();ctx.arc(0,-17,8.5,Math.PI,0);ctx.fill();ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(0,-26,2.5,0,7);ctx.fill()}
    else{ctx.fillStyle='#9ca3af';ctx.beginPath();ctx.arc(0,-17,8.5,Math.PI,0);ctx.fill();ctx.fillRect(-2,-26,4,8);ctx.fillStyle='#ef4444';ctx.fillRect(-1,-30,2,5)}
    // arma nas costas (com brilho da raridade da arma equipada)
    ctx.save();ctx.lineWidth=3;{const _wc=weaponGlowColor();if(_wc){ctx.shadowColor=_wc;ctx.shadowBlur=7}}
    if(className==='Arqueiro'){ctx.fillStyle='#92400e';rr(-4,-20,8,16,2);ctx.fill();ctx.fillStyle='#f5f5f4';ctx.fillRect(-3,-24,1.6,6);ctx.fillRect(0,-23,1.6,6);ctx.fillRect(3,-24,1.6,6);ctx.fillStyle='#dc2626';ctx.beginPath();ctx.moveTo(-3,-24);ctx.lineTo(-2,-27);ctx.lineTo(-1,-24);ctx.fill()}
    else if(className==='Mago'){ctx.strokeStyle='#78350f';ctx.beginPath();ctx.moveTo(-12,8);ctx.lineTo(10,-22);ctx.stroke();ctx.fillStyle='#a855f7';ctx.beginPath();ctx.arc(11,-23,4,0,7);ctx.fill()}
    else if(className==='Assassino'){ctx.strokeStyle='#d1d5db';ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(-10,6);ctx.lineTo(8,-16);ctx.moveTo(10,6);ctx.lineTo(-8,-16);ctx.stroke()}
    else if(className==='Guardião'){ctx.fillStyle='#facc15';ctx.beginPath();ctx.arc(0,-2,7,0,7);ctx.fill();ctx.fillStyle='#fff7cc';ctx.beginPath();ctx.arc(0,-2,3,0,7);ctx.fill()}
    else{ctx.strokeStyle='#e5e7eb';ctx.beginPath();ctx.moveTo(-11,8);ctx.lineTo(9,-18);ctx.stroke();ctx.fillStyle='#facc15';ctx.fillRect(-13,6,5,3)}
    ctx.restore();
    // emblema da classe nas costas da capa (medalhão dourado com a cor da classe)
    ctx.fillStyle='#facc15';ctx.beginPath();ctx.arc(0,2,4.5,0,7);ctx.fill();
    ctx.fillStyle=C.c;ctx.beginPath();ctx.arc(0,2,2.6,0,7);ctx.fill();
    ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(0,2,1,0,7);ctx.fill();
    return;
  }
  // ---- de perfil (olhando para a direita; espelhado para a esquerda) ----
  // capa atrás (do lado de trás do corpo)
  ctx.fillStyle=cape;ctx.beginPath();ctx.moveTo(-8,-8);ctx.lineTo(2,-8);ctx.lineTo(0,10);ctx.lineTo(-13,10);ctx.closePath();ctx.fill();
  // corpo / armadura, mais estreito de perfil
  ctx.fillStyle=C.c;rr(-6,-10,13,20,5);ctx.fill();
  ctx.fillStyle='rgba(255,255,255,.25)';rr(-6,-10,13,6,5);ctx.fill();
  // cinto e botas (uma para frente, uma para trás)
  ctx.fillStyle='#b45309';ctx.fillRect(-6,3,13,3);ctx.fillStyle='#facc15';ctx.fillRect(1,3,3,3);
  ctx.fillStyle='#1f2937';rr(-8,10,6,4,2);ctx.fill();rr(2,10,6,4,2);ctx.fill();
  // cabeça de perfil: rosto, nariz e um olho só
  ctx.fillStyle='#f2c89b';ctx.beginPath();ctx.arc(0,-16,7.5,0,7);ctx.fill();
  // orelha de perfil + luz de cima no cabelo
  ctx.fillStyle='#eab676';ctx.beginPath();ctx.arc(-4,-16,2,0,7);ctx.fill();
  ctx.fillStyle='rgba(255,255,255,.35)';ctx.beginPath();ctx.ellipse(-1,-22,4,1.6,0,0,7);ctx.fill();
  ctx.beginPath();ctx.moveTo(6,-17);ctx.lineTo(10,-14);ctx.lineTo(6,-13);ctx.closePath();ctx.fill();
  ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(2.5,-17,1.9,0,7);ctx.fill();
  ctx.fillStyle='#1f2937';ctx.beginPath();ctx.arc(3,-17,1,0,7);ctx.fill();
  ctx.strokeStyle='#b45309';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(2,-12);ctx.lineTo(5,-12);ctx.stroke();
  // cabelo/capuz por classe, de perfil
  if(className==='Arqueiro'){ctx.fillStyle='#166534';ctx.beginPath();ctx.moveTo(-7,-18);ctx.lineTo(-2,-30);ctx.lineTo(6,-18);ctx.closePath();ctx.fill();ctx.fillStyle='#22c55e';ctx.beginPath();ctx.arc(-2,-30,2,0,7);ctx.fill();ctx.fillStyle='#92400e';rr(-10,-14,4,12,2);ctx.fill();ctx.fillStyle='#f5f5f4';ctx.fillRect(-9,-17,1.6,6);ctx.fillRect(-7,-16,1.6,6)}
  else if(className==='Mago'){ctx.fillStyle='#6d28d9';ctx.beginPath();ctx.moveTo(-8,-18);ctx.lineTo(2,-34);ctx.lineTo(8,-18);ctx.closePath();ctx.fill();ctx.fillStyle='#c084fc';ctx.beginPath();ctx.arc(2,-34,2.4,0,7);ctx.fill()}
  else if(className==='Assassino'){ctx.fillStyle='#1f2937';ctx.beginPath();ctx.arc(0,-17,8,Math.PI,0);ctx.fill();ctx.fillRect(-8,-24,15,6);ctx.fillStyle='#ef4444';ctx.fillRect(-8,-19,15,1.6)}
  else if(className==='Guardião'){ctx.fillStyle='#facc15';ctx.beginPath();ctx.arc(0,-17,8,Math.PI,0);ctx.fill();ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(-1,-26,2.5,0,7);ctx.fill()}
  else{ctx.fillStyle='#9ca3af';ctx.beginPath();ctx.arc(0,-17,8,Math.PI,0);ctx.fill();ctx.fillRect(-3,-26,4,8);ctx.fillStyle='#ef4444';ctx.fillRect(-2,-30,2,5)}
  // braço da frente e arma na mão
  ctx.fillStyle=C.c;rr(3,-8,5,12,2);ctx.fill();
  ctx.fillStyle='#8b5a2b';rr(3,2,5,4,2);ctx.fill();
  ctx.save();{const _wc=weaponGlowColor();if(_wc){ctx.shadowColor=_wc;ctx.shadowBlur=7}}
  if(className==='Arqueiro'){ctx.strokeStyle='#92400e';ctx.lineWidth=2.5;ctx.beginPath();ctx.arc(12,-6,10,-1.2,1.2);ctx.stroke();ctx.strokeStyle='#fff';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(12,-16);ctx.lineTo(12,4);ctx.stroke()}
  else if(className==='Mago'){ctx.strokeStyle='#78350f';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(6,10);ctx.lineTo(10,-18);ctx.stroke();ctx.fillStyle='#a855f7';ctx.beginPath();ctx.arc(10,-20,4.5,0,7);ctx.fill();ctx.fillStyle='#e9d5ff';ctx.beginPath();ctx.arc(10,-20,2,0,7);ctx.fill()}
  else if(className==='Assassino'){ctx.strokeStyle='#d1d5db';ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(7,2);ctx.lineTo(16,-8);ctx.stroke()}
  else if(className==='Guardião'){ctx.fillStyle='#facc15';ctx.beginPath();ctx.arc(11,-2,6,0,7);ctx.fill();ctx.fillStyle='#fff7cc';ctx.beginPath();ctx.arc(11,-2,2.5,0,7);ctx.fill()}
  else{ctx.strokeStyle='#e5e7eb';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(7,-2);ctx.lineTo(18,-14);ctx.stroke();ctx.fillStyle='#facc15';ctx.fillRect(5,-4,5,3)}
  ctx.restore();
}
// ===== Asas no herói  — desenhadas nas costas do personagem =====
// Desenha nas coordenadas locais do herói (origem no centro, escala já aplicada).
// Bate as asas devagar; de costas elas abrem mais (spread maior).
// Desenha a asa EQUIPADA nas costas do herói — o MESMO desenho do painel
// (wingSVG), só que em canvas: cada asa tem o seu formato e as suas cores.
// w = objeto da asa (WINGS); aceita também só a cor, por compatibilidade.
function drawWingShapes(w,dir){
  // Asa EQUIPADA nas costas do herói — o MESMO desenho do painel (wingSVG),
  // só que em canvas: cada asa tem o seu formato e as suas cores, com penas
  // separadas, veias, brilho na borda e luz vindo de cima (top-down).
  const wing=(typeof w==='object'&&w)?w:{color:w||'#fff',color2:'#888',shape:'feather'};
  const color=wing.color, c2=wing.color2||'#888', shape=wing.shape||'feather';
  // Mais bonita e chamativa: brilho forte na cor da asa, halo dourado/branco
  // por cima e faíscas que piscam nas pontas — a asa tem que aparecer no
  // personagem, não só no painel.
  ctx.save();ctx.shadowColor=color;ctx.shadowBlur=18+Math.sin(Date.now()/250)*7;
  const flap=Math.sin(Date.now()/220)*2.5;
  const spread=dir==='up'?1.2:1;
  function oneSide(sgn){
    ctx.save();ctx.translate(sgn*9,-8);ctx.rotate(sgn*0.45+sgn*flap*0.02);
    ctx.fillStyle=color;ctx.strokeStyle=c2;ctx.lineWidth=1.2;
    if(shape==='butterfly'){ // borboleta: lóbulos + veias + manchas claras
      ctx.globalAlpha=.92;ctx.beginPath();ctx.ellipse(-sgn*4,-9,13,10,sgn*0.3,0,7);ctx.fill();ctx.stroke();
      ctx.beginPath();ctx.ellipse(-sgn*3,3,9,7,sgn*0.2,0,7);ctx.fill();ctx.stroke();
      ctx.globalAlpha=.55;ctx.fillStyle='#fff';ctx.beginPath();ctx.ellipse(-sgn*4,-9,6,4,sgn*0.3,0,7);ctx.fill();
      ctx.globalAlpha=.8;ctx.fillStyle='#0ea5e9';ctx.beginPath();ctx.ellipse(-sgn*5,-9,3,2.5,sgn*0.3,0,7);ctx.fill();
      ctx.globalAlpha=.8;ctx.strokeStyle='#0284c7';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(-sgn*1,-6);ctx.lineTo(-sgn*10,-10);ctx.moveTo(-sgn*1,0);ctx.lineTo(-sgn*9,4);ctx.stroke();
    }else if(shape==='spiky'){ // espinhos: 5 pontas + nervuras + ponta clara
      ctx.globalAlpha=.95;ctx.beginPath();
      ctx.moveTo(0,6);ctx.lineTo(-sgn*16,-14);ctx.lineTo(-sgn*8,-2);ctx.lineTo(-sgn*18,-4);ctx.lineTo(-sgn*8,2);ctx.lineTo(-sgn*12,10);ctx.lineTo(-sgn*2,6);ctx.closePath();ctx.fill();ctx.stroke();
      ctx.globalAlpha=.7;ctx.strokeStyle='#fca5a5';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(-sgn*2,2);ctx.lineTo(-sgn*10,-8);ctx.stroke();
      ctx.globalAlpha=.9;ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(-sgn*13,-10,1.2,0,7);ctx.fill();
    }else if(shape==='flame'){ // chamas: 3 línguas em camadas
      ctx.globalAlpha=.95;ctx.beginPath();ctx.moveTo(0,6);
      ctx.bezierCurveTo(-sgn*14,0,-sgn*12,-14,-sgn*6,-10);ctx.bezierCurveTo(-sgn*8,-4,-sgn*4,-2,0,-8);
      ctx.bezierCurveTo(-sgn*2,-2,0,0,0,6);ctx.closePath();ctx.fill();ctx.stroke();
      ctx.globalAlpha=.85;ctx.fillStyle='#fde68a';ctx.beginPath();ctx.ellipse(-sgn*4,0,4,6,sgn*0.3,0,7);ctx.fill();
      ctx.globalAlpha=.9;ctx.fillStyle='#fff';ctx.beginPath();ctx.ellipse(-sgn*4,2,2,3,sgn*0.3,0,7);ctx.fill();
    }else if(shape==='dragon'){ // dragão: membrana larga + dedos + garra
      ctx.globalAlpha=.92;ctx.beginPath();
      ctx.moveTo(0,4);ctx.lineTo(-sgn*17,-10);ctx.lineTo(-sgn*10,0);ctx.lineTo(-sgn*14,6);ctx.lineTo(-sgn*6,4);ctx.lineTo(-sgn*8,12);ctx.lineTo(0,8);ctx.closePath();ctx.fill();ctx.stroke();
      ctx.globalAlpha=.5;ctx.strokeStyle=c2;ctx.beginPath();ctx.moveTo(-sgn*2,2);ctx.lineTo(-sgn*12,-6);ctx.moveTo(-sgn*2,4);ctx.lineTo(-sgn*10,4);ctx.moveTo(-sgn*2,6);ctx.lineTo(-sgn*7,10);ctx.stroke();
      ctx.globalAlpha=.8;ctx.fillStyle='#fff';ctx.beginPath();ctx.ellipse(-sgn*9,-2,4,2.5,sgn*0.2,0,7);ctx.fill();
    }else if(shape==='shadow'){ // sombria: estreita, pontuda, com brilho roxo
      ctx.globalAlpha=.92;ctx.beginPath();
      ctx.moveTo(0,6);ctx.lineTo(-sgn*18,-14);ctx.lineTo(-sgn*10,-2);ctx.lineTo(-sgn*14,8);ctx.lineTo(-sgn*6,4);ctx.lineTo(-sgn*8,14);ctx.lineTo(0,8);ctx.closePath();ctx.fill();ctx.stroke();
      ctx.globalAlpha=.8;ctx.strokeStyle='#d8b4fe';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(-sgn*2,2);ctx.lineTo(-sgn*12,-8);ctx.stroke();
      ctx.globalAlpha=.9;ctx.fillStyle='#e9d5ff';ctx.beginPath();ctx.arc(-sgn*14,-10,1.2,0,7);ctx.fill();
    }else if(shape==='storm'){ // raios: zigue-zague + clarão branco
      ctx.globalAlpha=.95;ctx.beginPath();
      ctx.moveTo(0,6);ctx.lineTo(-sgn*12,-12);ctx.lineTo(-sgn*6,-10);ctx.lineTo(-sgn*14,-20);ctx.lineTo(-sgn*2,-6);ctx.lineTo(-sgn*6,-2);ctx.closePath();ctx.fill();ctx.stroke();
      ctx.globalAlpha=.85;ctx.strokeStyle='#fff';ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(-sgn*4,-2);ctx.lineTo(-sgn*8,-10);ctx.lineTo(-sgn*6,-12);ctx.stroke();
      ctx.globalAlpha=.9;ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(-sgn*11,-15,1.4,0,7);ctx.fill();
    }else if(shape==='angel'){ // anjo: penas brancas grandes, borda dourada, veio
      ctx.globalAlpha=.95;ctx.fillStyle='#fff';ctx.strokeStyle='#facc15';
      ctx.beginPath();ctx.ellipse(-sgn*6,-6,7,13,sgn*0.5,0,7);ctx.fill();ctx.stroke();
      ctx.beginPath();ctx.ellipse(-sgn*3,0,6,10,sgn*0.3,0,7);ctx.fill();ctx.stroke();
      ctx.beginPath();ctx.ellipse(-sgn*1,5,4,7,0,0,7);ctx.fill();
      ctx.globalAlpha=.7;ctx.strokeStyle='#facc15';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(-sgn*8,-14);ctx.lineTo(-sgn*6,0);ctx.moveTo(-sgn*4,-12);ctx.lineTo(-sgn*3,2);ctx.stroke();
    }else{ // feather / celestial / eternal: penas em leque, 4 penas + veios
      ctx.globalAlpha=.92;
      ctx.beginPath();ctx.ellipse(-sgn*7,-6,6,12,sgn*0.5,0,7);ctx.fill();ctx.stroke();
      ctx.beginPath();ctx.ellipse(-sgn*4,0,5,10,sgn*0.3,0,7);ctx.fill();ctx.stroke();
      ctx.beginPath();ctx.ellipse(-sgn*1,5,4,7,0,0,7);ctx.fill();
      ctx.beginPath();ctx.ellipse(-sgn*10,-2,4,8,sgn*0.7,0,7);ctx.fill();ctx.stroke();
      ctx.globalAlpha=.65;ctx.strokeStyle='rgba(255,255,255,.9)';ctx.lineWidth=1;
      ctx.beginPath();ctx.moveTo(-sgn*8,-14);ctx.lineTo(-sgn*6,-2);ctx.moveTo(-sgn*4,-12);ctx.lineTo(-sgn*3,2);ctx.moveTo(-sgn*11,-8);ctx.lineTo(-sgn*9,2);ctx.stroke();
      ctx.globalAlpha=.8;ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(-sgn*8,-12,1.2,0,7);ctx.fill();
    }
    // luz de cima (top-down) na borda da asa
    ctx.globalAlpha=.35;ctx.fillStyle='#fff';ctx.beginPath();ctx.ellipse(-sgn*6,-10,5,2,sgn*0.4,0,7);ctx.fill();
    ctx.restore();
  }
  // Halo suave na cor da asa atrás das asas, para a asa aparecer nas costas do herói
  ctx.save();ctx.globalAlpha=.18;ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(0,-8,26,13,0,0,7);ctx.fill();ctx.restore();
  ctx.save();ctx.scale(spread,1);
  oneSide(-1);oneSide(1);
  ctx.restore();
  // Faíscas brilhantes nas pontas das asas (piscam com o tempo) + halo claro
  // por cima, para a asa chamar a atenção nas costas do herói.
  const tw=Date.now()/280;
  ctx.save();ctx.shadowColor='#fff';ctx.shadowBlur=8;
  for(const [sx,sy,ph] of [[-22,-16,0],[22,-18,1.3],[-16,8,2.1],[17,6,0.7]]){
    const a=0.45+0.55*Math.abs(Math.sin(tw+ph));
    ctx.globalAlpha=a;ctx.fillStyle='#fff';
    ctx.beginPath();ctx.arc(sx*spread,sy,1.6,0,7);ctx.fill();
    ctx.globalAlpha=a*0.7;ctx.fillStyle=color;
    ctx.beginPath();ctx.arc(sx*spread,sy,3,0,7);ctx.fill();
  }
  ctx.restore();
  // Extra por modelo nas costas do herói: brasas da Fênix, arco elétrico do Trovão, auréola da Divina/Celestial
  if(shape==='flame'){for(let i=0;i<3;i++){const _e=((Date.now()/350+i*0.33)%1);ctx.save();ctx.globalAlpha=1-_e;ctx.fillStyle='#fb923c';ctx.beginPath();ctx.arc((i-1)*8,-6-_e*16,1.6,0,7);ctx.fill();ctx.restore()}}
  if(shape==='storm'){ctx.save();ctx.strokeStyle='rgba(255,255,255,.85)';ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(-20,-14);ctx.lineTo(-12,-18+Math.sin(Date.now()/200)*2);ctx.lineTo(-4,-14);ctx.lineTo(4,-18+Math.cos(Date.now()/200)*2);ctx.lineTo(12,-14);ctx.lineTo(20,-16);ctx.stroke();ctx.restore()}
  if(shape==='angel'||shape==='celestial'){ctx.save();ctx.strokeStyle='#facc15';ctx.globalAlpha=.9;ctx.lineWidth=1.8;ctx.beginPath();ctx.ellipse(0,-28,9,2.5,0,0,7);ctx.stroke();ctx.restore()}
  ctx.restore();ctx.restore();
}
function drawHeroSprite(x,y,className,scale,glow,state){
  if(className==='Guerreiro'&&guerreiroReady){
    const st=state||{dir:'down',moving:false,atkStart:0,deadStart:0};
    if(drawGuerreiroSprite(x,y,scale||1,glow,st))return;
  }
  if(className==='Arqueiro'&&arqueiroReady){
    const st=state||{dir:'down',moving:false,atkStart:0,deadStart:0};
    if(drawArqueiroSprite(x,y,scale||1,glow,st))return;
  }
  const s=scale||1, C=CLASSES[className]||CLASSES.Guerreiro;
  ctx.save();ctx.translate(x,y);ctx.scale(s,s);
  // sombra
  ctx.fillStyle='rgba(0,0,0,.45)';ctx.beginPath();ctx.ellipse(0,13,13,4.5,0,0,7);ctx.fill();
  // aura de conjunto (brilho no chão)
  const aura=(hero&&glow!==false)?fullSetAura():null;
  if(aura){ctx.save();ctx.strokeStyle=RAR[aura];ctx.globalAlpha=.85;ctx.lineWidth=2.5;ctx.shadowColor=RAR[aura];ctx.shadowBlur=12;ctx.beginPath();ctx.ellipse(0,13,18,6,0,0,7);ctx.stroke();ctx.restore()}
  // Asas nas costas (atrás do corpo, antes do desenho da frente/costas/perfil).
  const _wk=(state&&state.wing)||(glow&&hero?hero.wing:null);
  if(_wk){const _w=WINGS.find(v=>v.key===_wk);if(_w)drawWingShapes(_w,(state&&state.dir)||'down')}
  // ===== Virar para os 4 lados =====
  // Era o bug do Magno: as classes desenhadas em canvas SEMPRE mostravam a
  // frente, mesmo andando para cima, para a direita ou para a esquerda — ele
  // nunca ficava de costas. Agora: cima = de costas, baixo = de frente,
  // esquerda/direita = de perfil (espelhado). O Guerreiro já virava certo
  // pela folha de sprites (linhas 0/1/3/4). O balanço é o passo andando.
  const _dir=(state&&state.dir)||'down';
  // SEM PULO AO ANDAR: antes, andando, o herói desenhado em canvas subia
  // e descia 1,2px a cada ~130ms (Math.sin) — parecia um pulo, e não tem
  // pulo no jogo. Andando, o corpo fica no chão; só as pernas/pose mudam.
  if(_dir==='up'||_dir==='left'||_dir==='right'){
    if(_dir==='left')ctx.scale(-1,1); // perfil desenhado para a direita
    drawHeroBackOrSide(className,C,_dir);
    ctx.restore();return;
  }
  // capa
  const cape={Guerreiro:'#7f1d1d',Arqueiro:'#14532d',Mago:'#4c1d95',Assassino:'#111827','Guardião':'#a16207'}[className]||'#7f1d1d';
  ctx.fillStyle=cape;ctx.beginPath();ctx.moveTo(-8,-8);ctx.lineTo(8,-8);ctx.lineTo(11,10);ctx.lineTo(-11,10);ctx.closePath();ctx.fill();
  // corpo / armadura
  ctx.fillStyle=C.c;rr(-9,-10,18,20,6);ctx.fill();
  ctx.fillStyle='rgba(255,255,255,.25)';rr(-9,-10,18,7,6);ctx.fill();
  // emblema no peito + acabamento da armadura por classe
  ctx.fillStyle='#ffd700';ctx.beginPath();ctx.arc(0,-1,3.2,0,7);ctx.fill();
  ctx.strokeStyle='rgba(255,255,255,.35)';ctx.lineWidth=1;ctx.beginPath();ctx.arc(0,-1,5,0,7);ctx.stroke();
  if(className==='Arqueiro'){ctx.strokeStyle='#14532d';ctx.beginPath();ctx.moveTo(-9,-6);ctx.lineTo(9,-6);ctx.stroke();ctx.fillStyle='#22c55e';ctx.beginPath();ctx.arc(-6,-1,1.2,0,7);ctx.arc(6,-1,1.2,0,7);ctx.fill()}
  if(className==='Mago'){ctx.fillStyle='#c084fc';ctx.font='7px sans-serif';ctx.textAlign='center';ctx.fillText('✦',-5,-5);ctx.fillText('✦',5,-5)}
  if(className==='Guardião'){ctx.strokeStyle='#facc15';ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(-9,-8);ctx.lineTo(9,-8);ctx.stroke()}
  if(className==='Assassino'){ctx.fillStyle='#7f1d1d';ctx.fillRect(-9,-4,18,2.5)}
  if(className==='Guerreiro'){ctx.strokeStyle='#7f1d1d';ctx.beginPath();ctx.moveTo(-9,-8);ctx.lineTo(9,-8);ctx.stroke()}
  // braços com luvas
  ctx.fillStyle=C.c;rr(-13,-8,5,12,2);ctx.fill();rr(8,-8,5,12,2);ctx.fill();
  ctx.fillStyle='#8b5a2b';rr(-13,2,5,4,2);ctx.fill();rr(8,2,5,4,2);ctx.fill();
  // capa com dobra e brilho na borda
  ctx.strokeStyle='rgba(255,255,255,.18)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(-4,-8);ctx.lineTo(-6,9);ctx.moveTo(4,-8);ctx.lineTo(6,9);ctx.stroke();
  // ombreiras, cinto e botas
  ctx.fillStyle='rgba(255,255,255,.28)';ctx.beginPath();ctx.arc(-10,-8,4,0,7);ctx.arc(10,-8,4,0,7);ctx.fill();
  ctx.fillStyle='#7c3aed';ctx.beginPath();ctx.arc(-10,-8,1.8,0,7);ctx.arc(10,-8,1.8,0,7);ctx.fill();
  ctx.fillStyle='#b45309';ctx.fillRect(-9,3,18,3);ctx.fillStyle='#facc15';ctx.fillRect(-2,3,4,3);
  ctx.fillStyle='#1f2937';rr(-8,10,6,4,2);ctx.fill();rr(2,10,6,4,2);ctx.fill();
  ctx.fillStyle='rgba(255,255,255,.25)';ctx.fillRect(-8,10,6,1.5);ctx.fillRect(2,10,6,1.5);
  ctx.strokeStyle='rgba(0,0,0,.35)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(-6,-6);ctx.lineTo(-8,9);ctx.moveTo(6,-6);ctx.lineTo(8,9);ctx.stroke();
  // cabeça
  ctx.fillStyle='#f2c89b';ctx.beginPath();ctx.arc(0,-16,8,0,7);ctx.fill();
  // olhos com brilho (antes o rosto não tinha olhos)
  ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(-3,-17,1.9,0,7);ctx.arc(3,-17,1.9,0,7);ctx.fill();
  ctx.fillStyle='#1f2937';ctx.beginPath();ctx.arc(-3,-17,1,0,7);ctx.arc(3,-17,1,0,7);ctx.fill();
  ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(-3.6,-17.6,0.6,0,7);ctx.arc(2.4,-17.6,0.6,0,7);ctx.fill();
  // sobrancelha e boca
  ctx.strokeStyle='rgba(0,0,0,.5)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(-4.5,-18.5);ctx.lineTo(-1.5,-18.5);ctx.moveTo(1.5,-18.5);ctx.lineTo(4.5,-18.5);ctx.stroke();
  ctx.strokeStyle='#b45309';ctx.beginPath();ctx.moveTo(-2,-12);ctx.lineTo(2,-12);ctx.stroke();
  // nariz, bochechas e luz de cima (top-down) no rosto
  ctx.strokeStyle='rgba(0,0,0,.35)';ctx.beginPath();ctx.moveTo(0,-16);ctx.lineTo(-1,-13);ctx.stroke();
  ctx.fillStyle='rgba(244,114,182,.45)';ctx.beginPath();ctx.arc(-5.5,-13.5,1.6,0,7);ctx.arc(5.5,-13.5,1.6,0,7);ctx.fill();
  ctx.fillStyle='rgba(255,255,255,.35)';ctx.beginPath();ctx.ellipse(0,-21,5,2,0,0,7);ctx.fill();
  // mechas de cabelo por classe na testa
  ctx.strokeStyle='rgba(0,0,0,.25)';ctx.lineWidth=1;
  if(className==='Arqueiro'){ctx.strokeStyle='#166534';ctx.beginPath();ctx.moveTo(-4,-22);ctx.lineTo(-5,-17);ctx.moveTo(3,-22);ctx.lineTo(4,-17);ctx.stroke()}
  else if(className==='Mago'){ctx.strokeStyle='#4c1d95';ctx.beginPath();ctx.moveTo(-3,-22);ctx.lineTo(-4,-16);ctx.moveTo(4,-22);ctx.lineTo(5,-16);ctx.stroke()}
  else if(className==='Assassino'){ctx.strokeStyle='#111827';ctx.beginPath();ctx.moveTo(-4,-20);ctx.lineTo(-5,-15);ctx.moveTo(4,-20);ctx.lineTo(5,-15);ctx.stroke()}
  else if(className==='Guardião'){ctx.strokeStyle='#d97706';ctx.beginPath();ctx.moveTo(-4,-22);ctx.lineTo(-5,-17);ctx.moveTo(3,-22);ctx.lineTo(4,-17);ctx.stroke()}
  // detalhe extra por classe no corpo
  if(className==='Arqueiro'){ctx.fillStyle='#92400e';rr(-12,-6,4,10,2);ctx.fill();ctx.fillStyle='#facc15';ctx.beginPath();ctx.arc(-10,-8,1.5,0,7);ctx.arc(-10,-4,1.5,0,7);ctx.fill()}
  if(className==='Mago'){ctx.strokeStyle='rgba(255,255,255,.3)';ctx.beginPath();ctx.moveTo(-5,-8);ctx.lineTo(-5,8);ctx.moveTo(5,-8);ctx.lineTo(5,8);ctx.stroke();ctx.fillStyle='#facc15';ctx.beginPath();ctx.arc(0,6,1.6,0,7);ctx.fill()}
  if(className==='Assassino'){ctx.fillStyle='#111827';ctx.fillRect(-7,-14,14,4);ctx.fillStyle='#ef4444';ctx.beginPath();ctx.arc(0,-12,1.4,0,7);ctx.fill()}
  if(className==='Guardião'){ctx.save();ctx.strokeStyle='#facc15';ctx.globalAlpha=.8;ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(0,-30,9,2.5,0,0,7);ctx.stroke();ctx.restore()}
  // capacete / chapéu por classe
  if(className==='Guerreiro'){ctx.fillStyle='#9ca3af';ctx.beginPath();ctx.arc(0,-17,8.5,Math.PI,0);ctx.fill();ctx.fillRect(-2,-26,4,8);ctx.fillStyle='#ef4444';ctx.fillRect(-1,-30,2,5)}
  else if(className==='Arqueiro'){ctx.fillStyle='#166534';ctx.beginPath();ctx.moveTo(-9,-18);ctx.lineTo(0,-30);ctx.lineTo(9,-18);ctx.closePath();ctx.fill();ctx.fillStyle='#22c55e';ctx.beginPath();ctx.arc(0,-30,2,0,7);ctx.fill()}
  else if(className==='Mago'){ctx.fillStyle='#6d28d9';ctx.beginPath();ctx.moveTo(-10,-18);ctx.lineTo(0,-34);ctx.lineTo(10,-18);ctx.closePath();ctx.fill();ctx.fillStyle='#c084fc';ctx.beginPath();ctx.arc(0,-34,2.4,0,7);ctx.fill();ctx.fillStyle='#facc15';ctx.fillRect(-6,-24,12,2)}
  else if(className==='Assassino'){ctx.fillStyle='#1f2937';ctx.fillRect(-8,-24,16,7);ctx.fillStyle='#ef4444';ctx.fillRect(-8,-19,16,1.6)}
  else{ctx.fillStyle='#facc15';ctx.beginPath();ctx.arc(0,-17,8.5,Math.PI,0);ctx.fill();ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(0,-26,2.5,0,7);ctx.fill()}
  // arma por classe (com brilho da raridade da arma equipada)
  // Cada arma tem o seu desenho: Espada com fio e guarda dourada,
  // Arco com flecha engatilhada, Cajado com orbe e faísca orbitando,
  // Adagas com punho e fio roxo, Maça Sagrada com espinhos na cabeça.
  const wc=weaponGlowColor();
  ctx.save();if(wc){ctx.shadowColor=wc;ctx.shadowBlur=8+Math.sin(Date.now()/280)*6} // brilho da arma pulsando na cor da raridade
  if(className==='Guerreiro'){ctx.strokeStyle='#e5e7eb';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(13,-2);ctx.lineTo(22,-16);ctx.stroke();ctx.strokeStyle='rgba(255,255,255,.9)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(14.5,-4);ctx.lineTo(21,-14);ctx.stroke();ctx.fillStyle='#facc15';ctx.fillRect(11,-4,5,3);ctx.beginPath();ctx.arc(13.5,0,1.6,0,7);ctx.fill();ctx.fillStyle='#3b82f6';rr(13,2,9,12,3);ctx.fill();ctx.strokeStyle='#93c5fd';ctx.lineWidth=1;ctx.stroke()}
  else if(className==='Arqueiro'){ctx.strokeStyle='#92400e';ctx.lineWidth=2.5;ctx.beginPath();ctx.arc(14,-6,10,-1.2,1.2);ctx.stroke();ctx.strokeStyle='#fff';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(14,-16);ctx.lineTo(14,4);ctx.stroke();ctx.strokeStyle='#78350f';ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(4,-6);ctx.lineTo(15,-6);ctx.stroke();ctx.fillStyle='#e5e7eb';ctx.beginPath();ctx.moveTo(15,-6);ctx.lineTo(18,-7.6);ctx.lineTo(18,-4.4);ctx.closePath();ctx.fill();ctx.fillStyle='#dc2626';ctx.beginPath();ctx.moveTo(4,-6);ctx.lineTo(1,-8);ctx.lineTo(1,-4);ctx.closePath();ctx.fill()}
  else if(className==='Mago'){ctx.strokeStyle='#78350f';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-13,10);ctx.lineTo(-18,-18);ctx.stroke();ctx.fillStyle='#a855f7';ctx.beginPath();ctx.arc(-18,-20,4.5,0,7);ctx.fill();ctx.fillStyle='#e9d5ff';ctx.beginPath();ctx.arc(-18,-20,2,0,7);ctx.fill();ctx.fillStyle='#facc15';ctx.beginPath();ctx.arc(-18+Math.cos(Date.now()/300)*7,-20+Math.sin(Date.now()/300)*7,1.3,0,7);ctx.fill();ctx.fillStyle='#c084fc';ctx.beginPath();ctx.arc(-13,4,1.2,0,7);ctx.fill()}
  else if(className==='Assassino'){ctx.strokeStyle='#d1d5db';ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(13,2);ctx.lineTo(20,-10);ctx.stroke();ctx.beginPath();ctx.moveTo(-13,2);ctx.lineTo(-20,-10);ctx.stroke();ctx.strokeStyle='#a855f7';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(14,0);ctx.lineTo(19,-8);ctx.moveTo(-14,0);ctx.lineTo(-19,-8);ctx.stroke();ctx.fillStyle='#78350f';ctx.fillRect(11,0,4,3);ctx.fillRect(-15,0,4,3)}
  else{ctx.strokeStyle='#92400e';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(14,12);ctx.lineTo(14,-6);ctx.stroke();ctx.fillStyle='#facc15';ctx.beginPath();ctx.arc(14,-8,5,0,7);ctx.fill();ctx.fillStyle='#78350f';for(const [sx,sy] of [[-4,-2],[4,-2],[0,-6],[-3,-9],[3,-9]]){ctx.beginPath();ctx.moveTo(14+sx*1.4,-8+sy*1.4);ctx.lineTo(14+sx*2,-8+sy*2);ctx.lineTo(14+sx*0.8,-8+sy*0.6);ctx.closePath();ctx.fill()}ctx.fillStyle='#fff7cc';ctx.beginPath();ctx.arc(14,-8,2,0,7);ctx.fill();ctx.fillStyle='#fef3c7';rr(11,4,8,10,2);ctx.fill()}
  ctx.restore();
  // detalhe extra por classe: armadura e arma com mais cara de cada classe
  // (sem balanço vertical: o translate de antes subia/descia essa camada
  // 0,6px sem parar, somando ao pulo do andar)
  ctx.save();
  if(className==='Guerreiro'){ctx.fillStyle='#ef4444';ctx.beginPath();ctx.arc(17.5,-4,2.2,0,7);ctx.fill();ctx.strokeStyle='rgba(255,255,255,.7)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(16,-13);ctx.lineTo(20,-15);ctx.stroke();ctx.fillStyle='#7f1d1d';ctx.fillRect(-9,-10,18,2);ctx.fillStyle='#facc15';ctx.beginPath();ctx.arc(13,8,1.6,0,7);ctx.arc(17,8,1.6,0,7);ctx.fill();ctx.strokeStyle='rgba(255,255,255,.85)';ctx.beginPath();ctx.moveTo(18,-15);ctx.lineTo(21,-10);ctx.stroke()}
  else if(className==='Arqueiro'){
    // aljava nas costas com 3 flechas + corda do arco com brilho
    ctx.fillStyle='#92400e';rr(-12,-14,4,12,2);ctx.fill();
    ctx.fillStyle='#f5f5f4';ctx.fillRect(-11.5,-17,1.6,6);ctx.fillRect(-9.5,-16,1.6,6);ctx.fillRect(-7.5,-17,1.6,6);
    ctx.fillStyle='#dc2626';ctx.beginPath();ctx.moveTo(-11.5,-17);ctx.lineTo(-10.7,-20);ctx.lineTo(-9.9,-17);ctx.fill();ctx.beginPath();ctx.moveTo(-7.5,-17);ctx.lineTo(-6.7,-20);ctx.lineTo(-5.9,-17);ctx.fill();
    ctx.strokeStyle='#22c55e';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(0,-30,2,0,7);ctx.stroke();
    ctx.strokeStyle='rgba(255,255,255,.8)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(14,-16);ctx.lineTo(14,4);ctx.stroke();
    ctx.fillStyle='#14532d';ctx.fillRect(-9,3,18,2);
  }
  else if(className==='Mago'){
    const pulse=2+Math.sin(Date.now()/250)*0.8;ctx.fillStyle='#e9d5ff';ctx.beginPath();ctx.arc(-18,-20,pulse,0,7);ctx.fill();
    ctx.save();ctx.shadowColor='#c084fc';ctx.shadowBlur=6;ctx.fillStyle='#facc15';ctx.beginPath();ctx.arc(-18,-20,1.4,0,7);ctx.fill();ctx.restore();
    ctx.fillStyle='#facc15';ctx.font='8px sans-serif';ctx.textAlign='center';ctx.fillText('✦',-5,4);ctx.fillText('✦',5,-6);ctx.fillText('✧',0,-8);
    ctx.fillStyle='#4c1d95';ctx.fillRect(-9,8,18,2);ctx.fillStyle='#facc15';ctx.beginPath();ctx.arc(0,9,1.5,0,7);ctx.fill();
  }
  else if(className==='Assassino'){
    // máscara escura no rosto + brilho nas adagas + bolsinho no cinto
    ctx.fillStyle='#111827';ctx.fillRect(-6,-14,12,3);ctx.fillStyle='#a855f7';ctx.beginPath();ctx.arc(0,-12.5,1.2,0,7);ctx.fill();
    ctx.fillStyle='#1f2937';ctx.fillRect(-7,-13,14,4);
    ctx.strokeStyle='rgba(255,255,255,.9)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(20,-10);ctx.lineTo(22,-13);ctx.stroke();ctx.beginPath();ctx.moveTo(-20,-10);ctx.lineTo(-22,-13);ctx.stroke();
    ctx.fillStyle='#78350f';ctx.fillRect(4,3,5,4);ctx.fillStyle='#facc15';ctx.fillRect(5,4,3,2);
  }
  else{
    // Guardião: escudo com sol dourado, orla dourada na capa e brilho na relíquia
    ctx.save();ctx.shadowColor='#facc15';ctx.shadowBlur=10;ctx.fillStyle='#fff7cc';ctx.beginPath();ctx.arc(14,-2,2.4,0,7);ctx.fill();ctx.restore();
    ctx.strokeStyle='#fde68a';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(-8,9);ctx.lineTo(8,9);ctx.stroke();
    ctx.fillStyle='#facc15';ctx.beginPath();ctx.arc(13,2,2,0,7);ctx.fill();ctx.fillStyle='#fff7cc';ctx.beginPath();ctx.arc(13,2,1,0,7);ctx.fill();
    ctx.strokeStyle='rgba(255,255,255,.6)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(9,-8);ctx.lineTo(17,-8);ctx.stroke();
  }
  // Brilho de batalha por classe (v36): contorno da armadura na cor da
  // classe + brilho pulsante nas ombreiras, para o herói se destacar mais
  // no mapa e cada classe ficar inconfundível de relance.
  ctx.save();ctx.strokeStyle=C.c;ctx.lineWidth=1.4;ctx.globalAlpha=.85;
  rr(-9,-10,18,20,6);ctx.stroke();ctx.restore();
  ctx.save();ctx.shadowColor=C.c;ctx.shadowBlur=8+Math.sin(Date.now()/300)*4;
  ctx.fillStyle=C.c;ctx.beginPath();ctx.arc(-10,-8,2,0,7);ctx.arc(10,-8,2,0,7);ctx.fill();ctx.restore();
  // Círculo de runa da classe no chão (pulsando na cor da classe) + arco do golpe ao atacar
  ctx.save();ctx.strokeStyle=C.c;ctx.globalAlpha=.6+0.3*Math.sin(Date.now()/300);ctx.lineWidth=1.5;ctx.beginPath();ctx.ellipse(0,13,16,5,0,0,7);ctx.stroke();ctx.restore();
  if(state&&state.atkStart&&Date.now()-state.atkStart<250){const _ap=(Date.now()-state.atkStart)/250;ctx.save();ctx.strokeStyle='rgba(255,255,255,'+(1-_ap)+')';ctx.lineWidth=3;ctx.beginPath();ctx.arc(10,-4,16+_ap*8,-1.2+_ap*1.2,0.4+_ap*1.2);ctx.stroke();ctx.restore()}
  ctx.restore();
  ctx.restore();
}
function drawPetSprite(x,y){
  const p=hero&&hero.pet;if(!p)return;
  ctx.save();ctx.translate(x,y);
  ctx.fillStyle='rgba(0,0,0,.4)';ctx.beginPath();ctx.ellipse(0,7,7,2.5,0,0,7);ctx.fill();
  if(p==='Lobo'){ctx.fillStyle='#6b7280';ctx.beginPath();ctx.arc(0,0,7,0,7);ctx.fill();ctx.beginPath();ctx.moveTo(-6,-5);ctx.lineTo(-4,-11);ctx.lineTo(-1,-5);ctx.moveTo(6,-5);ctx.lineTo(4,-11);ctx.lineTo(1,-5);ctx.fill();ctx.fillStyle='#111';ctx.beginPath();ctx.arc(-2.5,-1,1,0,7);ctx.arc(2.5,-1,1,0,7);ctx.fill()}
  else if(p==='Dragãozinho'){ctx.fillStyle='#16a34a';ctx.beginPath();ctx.arc(0,0,7,0,7);ctx.fill();ctx.fillStyle='#facc15';ctx.beginPath();ctx.arc(-2.5,-1,1,0,7);ctx.arc(2.5,-1,1,0,7);ctx.fill();ctx.fillStyle='#22c55e';ctx.beginPath();ctx.moveTo(-6,-4);ctx.lineTo(-9,-9);ctx.lineTo(-3,-6);ctx.fill()}
  else if(p==='Fada'){ctx.fillStyle='#f9a8d4';ctx.beginPath();ctx.arc(0,0,5,0,7);ctx.fill();ctx.fillStyle='rgba(255,255,255,.8)';ctx.beginPath();ctx.ellipse(-7,-2,4,2.5,-.5,0,7);ctx.ellipse(7,-2,4,2.5,.5,0,7);ctx.fill()}
  else{ctx.fillStyle='#f59e0b';ctx.beginPath();ctx.arc(0,0,6,0,7);ctx.fill();ctx.fillStyle='#111';ctx.beginPath();ctx.arc(-2,-1,1,0,7);ctx.arc(2,-1,1,0,7);ctx.fill()}
  ctx.restore();
}
function drawMonsterSprite(m){
  // Monstros com muito mais detalhe (como no print da versão antiga):
  // sombra, corpo com luz e sombra, olhos com brilho, arma com brilho,
  // armadura/roupa por tipo e anel vermelho quando o HP está baixo.
  // Monstros também viram para os 4 lados (a direção vem do 'monsterMove':
  // eles andam atrás do herói). Para a esquerda o desenho é espelhado;
  // para cima, o rosto é coberto no fim da função (costas).
  // Avanço do golpe: quando o monstro acerta o herói, ele dá um pulo de
  // 250 ms na direção do herói — o ataque aparece, não é só o número.
  let _lx=0,_ly=0;
  if(m._atkAt){const _e=Date.now()-m._atkAt;if(_e<250&&m._atkTx!==undefined){const _d=Math.hypot(m._atkTx-m.x,m._atkTy-m.y)||1;const _k=6*(1-_e/250);_lx=(m._atkTx-m.x)/_d*_k;_ly=(m._atkTy-m.y)/_d*_k}}
  ctx.save();ctx.translate(m.x+_lx,m.y+Math.sin(Date.now()/350+m.x*0.7)*1.5+_ly);
  if(m._dir==='left')ctx.scale(-1,1);
  ctx.fillStyle='rgba(0,0,0,.45)';ctx.beginPath();ctx.ellipse(0,m.boss?18:12, m.boss?20:12,4,0,0,7);ctx.fill();
  // Tamanho padrão: monstro normal = CHAR_SCALE (não cresce mais com o nível),
  // Boss = BOSS_SCALE, maior que todos.
  const R=m.boss?BOSS_SCALE:CHAR_SCALE;
  ctx.scale(R,R);
  // Vista de cima (top-down): anel no chão + luz vindo de cima na cabeça/costas.
  ctx.save();ctx.strokeStyle='rgba(0,0,0,.35)';ctx.lineWidth=1.5;ctx.beginPath();ctx.ellipse(0,12,14,4.5,0,0,7);ctx.stroke();ctx.restore();
  ctx.save();ctx.fillStyle='rgba(255,255,255,.38)';ctx.beginPath();ctx.ellipse(0,-13,8,3.5,0,0,7);ctx.fill();ctx.restore();
  // Luz de cima (top-down) mais forte: arco claro no topo do corpo, como
  // se o sol batesse de cima — o monstro fica mais nítido e volumoso.
  ctx.save();ctx.strokeStyle='rgba(255,255,255,.35)';ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,-2,12,Math.PI*1.15,Math.PI*1.85);ctx.stroke();ctx.restore();
  // Aura de perigo (v36): brilho vermelho/laranja pulsante atrás do monstro,
  // mais forte no Boss — o monstro tem que parecer ameaçador de longe.
  ctx.save();ctx.globalAlpha=m.boss?0.9:0.4+0.25*Math.abs(Math.sin(Date.now()/300+m.x));
  ctx.shadowColor=m.boss?'#f97316':'#dc2626';ctx.shadowBlur=m.boss?22:12;
  ctx.fillStyle=m.boss?'rgba(249,115,22,.35)':'rgba(220,38,38,.28)';
  ctx.beginPath();ctx.ellipse(0,0,17,15,0,0,7);ctx.fill();ctx.restore();
  if(m.hp/m.maxHp<0.3){ctx.save();ctx.strokeStyle='rgba(239,68,68,.8)';ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,20,0,7);ctx.stroke();ctx.restore()}
  // Anel colorido por tipo no chão (cada monstro com a sua cor) + pulso de ameaça que expande
  const _ringCol={Goblin:'#22c55e',Slime:'#4ade80',Esqueleto:'#22d3ee',Aranha:'#a855f7',Golem:'#f97316','Mago Sombrio':'#c084fc','Chefe da Torre':'#f97316'}[m.name]||(m.type==='mago'?'#c084fc':m.type==='arqueiro'?'#22c55e':'#22c55e');
  ctx.save();ctx.strokeStyle=_ringCol;ctx.globalAlpha=.55;ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(0,12,15,5,0,0,7);ctx.stroke();ctx.restore();
  const _pulse=(Date.now()/600+m.x)%1;ctx.save();ctx.strokeStyle=_ringCol;ctx.globalAlpha=(1-_pulse)*.5;ctx.lineWidth=1.5;ctx.beginPath();ctx.ellipse(0,12,15+_pulse*8,5+_pulse*2.5,0,0,7);ctx.stroke();ctx.restore();
  // olhos com brilho (reutilizável): branco + pupila + ponto de luz
  function mEye(x,y,r,iris){
    ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(x,y,r,0,7);ctx.fill();
    ctx.fillStyle=iris||'#111';ctx.beginPath();ctx.arc(x,y,r*0.55,0,7);ctx.fill();
    ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(x-r*0.25,y-r*0.25,r*0.2,0,7);ctx.fill();
  }
  if(m.boss){
    // chefe: demônio coroado, asas grandes, chifres, coroa dourada, peitoral,
    // rachaduras de lava, garras e cauda
    ctx.fillStyle='rgba(127,29,29,.85)';
    ctx.beginPath();ctx.moveTo(-14,-6);ctx.lineTo(-32,-20);ctx.lineTo(-22,2);ctx.lineTo(-30,10);ctx.closePath();
    ctx.moveTo(14,-6);ctx.lineTo(32,-20);ctx.lineTo(22,2);ctx.lineTo(30,10);ctx.closePath();ctx.fill();
    ctx.strokeStyle='#450a0a';ctx.lineWidth=1.5;ctx.stroke();
    ctx.fillStyle='#7f1d1d';ctx.beginPath();ctx.moveTo(-18,16);ctx.lineTo(-26,26);ctx.lineTo(-12,22);ctx.closePath();ctx.fill();
    ctx.save();ctx.shadowColor='#ef4444';ctx.shadowBlur=16;ctx.fillStyle='#7f1d1d';ctx.beginPath();ctx.arc(0,0,16,0,7);ctx.fill();ctx.restore();
    ctx.fillStyle='#991b1b';ctx.beginPath();ctx.moveTo(-14,-10);ctx.lineTo(-20,-26);ctx.lineTo(-8,-14);ctx.moveTo(14,-10);ctx.lineTo(20,-26);ctx.lineTo(8,-14);ctx.fill();
    ctx.fillStyle='#fde68a';ctx.beginPath();ctx.moveTo(-10,-16);ctx.lineTo(0,-24);ctx.lineTo(10,-16);ctx.lineTo(0,-19);ctx.closePath();ctx.fill();
    ctx.fillStyle='#facc15';ctx.beginPath();ctx.arc(-5,-20,1.6,0,7);ctx.arc(0,-21,1.6,0,7);ctx.arc(5,-20,1.6,0,7);ctx.fill();
    ctx.save();ctx.shadowColor='#ef4444';ctx.shadowBlur=8;ctx.fillStyle='#fca5a5';ctx.beginPath();ctx.arc(-5,-2,2.5,0,7);ctx.arc(5,-2,2.5,0,7);ctx.fill();ctx.restore();
    ctx.fillStyle='#111';ctx.beginPath();ctx.arc(-5,-2,1.2,0,7);ctx.arc(5,-2,1.2,0,7);ctx.fill();
    ctx.fillStyle='#450a0a';ctx.beginPath();ctx.arc(0,0,16,0.3,2.8);ctx.fill();
    ctx.fillStyle='#7f1d1d';ctx.beginPath();ctx.arc(0,0,13,0.3,2.8);ctx.fill();
    ctx.fillStyle='#fff';ctx.beginPath();ctx.moveTo(-7,6);ctx.lineTo(-5,10);ctx.lineTo(-3,6);ctx.moveTo(-1,6);ctx.lineTo(1,10);ctx.lineTo(3,6);ctx.moveTo(5,6);ctx.lineTo(7,10);ctx.lineTo(9,6);ctx.fill();
    ctx.strokeStyle='#f97316';ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(-10,8);ctx.lineTo(-4,12);ctx.lineTo(-8,15);ctx.moveTo(10,8);ctx.lineTo(4,12);ctx.stroke();
    ctx.fillStyle='#450a0a';rr(-16,10,8,6,2);ctx.fill();rr(8,10,8,6,2);ctx.fill();
    ctx.fillStyle='#d1d5db';ctx.beginPath();ctx.moveTo(-16,10);ctx.lineTo(-18,16);ctx.lineTo(-14,16);ctx.fill();ctx.beginPath();ctx.moveTo(16,10);ctx.lineTo(18,16);ctx.lineTo(14,16);ctx.fill();
  } else if(m.name==='Slime'){
    // Slime: corpo gelatinoso com brilho, núcleo, gotas e olhos
    ctx.save();ctx.shadowColor='#4ade80';ctx.shadowBlur=10;
    ctx.fillStyle='#22c55e';ctx.beginPath();ctx.arc(0,2,12,Math.PI,0);ctx.fill();ctx.fillRect(-12,0,24,8);ctx.restore();
    ctx.fillStyle='#4ade80';ctx.beginPath();ctx.arc(0,2,12,Math.PI*1.15,Math.PI*1.85);ctx.fill();
    ctx.fillStyle='#16a34a';ctx.beginPath();ctx.arc(-8,9,3,0,7);ctx.arc(6,10,2.4,0,7);ctx.fill();
    ctx.fillStyle='rgba(255,255,255,.45)';ctx.beginPath();ctx.arc(-5,-5,4,0,7);ctx.fill();
    ctx.fillStyle='#065f46';ctx.beginPath();ctx.arc(0,1,4.5,0,7);ctx.fill();
    ctx.fillStyle='#a7f3d0';ctx.beginPath();ctx.arc(0,1,2,0,7);ctx.fill();
    mEye(-4.5,-3,1.8);mEye(4.5,-3,1.8);
    ctx.strokeStyle='#14532d';ctx.lineWidth=1.2;ctx.beginPath();ctx.arc(0,2,12,0.2,2.9);ctx.stroke();
    ctx.fillStyle='rgba(255,255,255,.5)';ctx.beginPath();ctx.arc(10,8,1.6,0,7);ctx.arc(-11,7,1.3,0,7);ctx.fill();
  } else if(m.name==='Esqueleto'){
    // Esqueleto: caveira com órbitas brilhantes, dentes, costelas, espada enferrujada
    ctx.fillStyle='#e5e7eb';ctx.beginPath();ctx.arc(0,-4,9,0,7);ctx.fill();
    ctx.fillStyle='#d1d5db';ctx.beginPath();ctx.arc(0,-4,9,0.4,2.7);ctx.fill();
    ctx.fillStyle='#111';ctx.beginPath();ctx.arc(-3.5,-5,2.4,0,7);ctx.arc(3.5,-5,2.4,0,7);ctx.fill();
    ctx.save();ctx.shadowColor='#22d3ee';ctx.shadowBlur=6;ctx.fillStyle='#22d3ee';ctx.beginPath();ctx.arc(-3.5,-5,1.2,0,7);ctx.arc(3.5,-5,1.2,0,7);ctx.fill();ctx.restore();
    ctx.fillStyle='#111';ctx.beginPath();ctx.arc(0,0,2,0,7);ctx.fill();
    ctx.fillStyle='#fff';ctx.fillRect(-2.5,1.5,1.4,2);ctx.fillRect(0,1.5,1.4,2);ctx.fillRect(2.5,1.5,1.4,2);
    ctx.fillStyle='#e5e7eb';ctx.fillRect(-6,4,12,10);
    ctx.strokeStyle='#9ca3af';ctx.lineWidth=1;for(let r=0;r<3;r++){ctx.beginPath();ctx.moveTo(-5,6+r*3);ctx.lineTo(5,6+r*3);ctx.stroke()}
    ctx.strokeStyle='#e5e7eb';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-10,8);ctx.lineTo(-14,16);ctx.moveTo(10,8);ctx.lineTo(14,16);ctx.stroke();
    ctx.fillStyle='#9ca3af';ctx.fillRect(-16,12,4,4);ctx.fillRect(12,12,4,4);
    ctx.strokeStyle='#b45309';ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(13,2);ctx.lineTo(20,-10);ctx.stroke();
    ctx.fillStyle='#d1d5db';ctx.beginPath();ctx.moveTo(20,-10);ctx.lineTo(23,-16);ctx.lineTo(17,-13);ctx.closePath();ctx.fill();
  } else if(m.name==='Aranha'){
    // Aranha roxa: corpo em 2 partes, 8 pernas articuladas, 4 olhos vermelhos, presas
    ctx.strokeStyle='#4c1d95';ctx.lineWidth=2;
    for(let i=0;i<4;i++){const a=-.9+i*.6;
      ctx.beginPath();ctx.moveTo(-8,-2);ctx.lineTo(-14,Math.sin(a)*8-2);ctx.lineTo(-19,Math.sin(a)*12);ctx.stroke();
      ctx.beginPath();ctx.moveTo(8,-2);ctx.lineTo(14,Math.sin(a)*8-2);ctx.lineTo(19,Math.sin(a)*12);ctx.stroke();}
    ctx.fillStyle='#6d28d9';ctx.beginPath();ctx.arc(0,4,8,0,7);ctx.fill();
    ctx.fillStyle='#7c3aed';ctx.beginPath();ctx.arc(0,-4,10,0,7);ctx.fill();
    ctx.fillStyle='#a855f7';ctx.beginPath();ctx.arc(-3,-8,4,0,7);ctx.arc(4,-7,3,0,7);ctx.fill();
    ctx.fillStyle='#c4b5fd';ctx.beginPath();ctx.arc(0,-6,3,0,7);ctx.fill();
    ctx.fillStyle='#4c1d95';ctx.beginPath();ctx.arc(0,-6,1.4,0,7);ctx.fill();
    ctx.save();ctx.shadowColor='#ef4444';ctx.shadowBlur=5;ctx.fillStyle='#ef4444';
    ctx.beginPath();ctx.arc(-4,-4,1.8,0,7);ctx.arc(4,-4,1.8,0,7);ctx.arc(-4,1,1.5,0,7);ctx.arc(4,1,1.5,0,7);ctx.fill();ctx.restore();
    ctx.fillStyle='#e9d5ff';ctx.beginPath();ctx.moveTo(-3,4);ctx.lineTo(-1,8);ctx.lineTo(1,4);ctx.moveTo(2,4);ctx.lineTo(4,8);ctx.lineTo(6,4);ctx.fill();
    ctx.strokeStyle='rgba(255,255,255,.35)';ctx.lineWidth=1;ctx.beginPath();ctx.arc(-4,-4,5,3.4,5.2);ctx.stroke();
  } else if(m.name==='Golem'){
    // Golem de pedra: corpo rachado com brilho, musgo, cristal no peito, punhos grandes
    ctx.fillStyle='#78716c';rr(-11,-12,22,24,4);ctx.fill();
    ctx.fillStyle='#a8a29e';rr(-11,-12,22,8,4);ctx.fill();
    ctx.fillStyle='#57534e';rr(-11,6,22,6,3);ctx.fill();
    ctx.strokeStyle='rgba(0,0,0,.5)';ctx.lineWidth=1.2;
    ctx.beginPath();ctx.moveTo(-8,0);ctx.lineTo(-2,6);ctx.lineTo(-6,10);ctx.moveTo(8,-2);ctx.lineTo(4,6);ctx.stroke();
    ctx.save();ctx.shadowColor='#22d3ee';ctx.shadowBlur=8;ctx.fillStyle='#22d3ee';ctx.beginPath();ctx.arc(-4,-6,2,0,7);ctx.arc(4,-6,2,0,7);ctx.fill();ctx.restore();
    ctx.fillStyle='#a855f7';ctx.beginPath();ctx.moveTo(0,-12);ctx.lineTo(4,-18);ctx.lineTo(-4,-18);ctx.closePath();ctx.fill();
    ctx.fillStyle='#e9d5ff';ctx.beginPath();ctx.moveTo(0,-14);ctx.lineTo(2,-17);ctx.lineTo(-2,-17);ctx.closePath();ctx.fill();
    ctx.fillStyle='#57534e';rr(-15,-2,6,11,2);ctx.fill();rr(9,-2,6,11,2);ctx.fill();
    ctx.fillStyle='#78716c';ctx.beginPath();ctx.arc(-12,10,4,0,7);ctx.arc(12,10,4,0,7);ctx.fill();
    ctx.fillStyle='rgba(74,222,128,.55)';ctx.beginPath();ctx.arc(8,8,2.5,0,7);ctx.arc(-9,-10,2,0,7);ctx.fill();
    ctx.fillStyle='#a8a29e';ctx.beginPath();ctx.arc(-6,-9,2,0,7);ctx.fill();
  } else if(m.type==='mago'||m.name==='Mago Sombrio'){
    // Mago Sombrio: túnica com dobras, capuz, olhos brilhantes, runa orbitando, cajado com orbe
    ctx.fillStyle='#312e81';ctx.beginPath();ctx.moveTo(-10,12);ctx.lineTo(0,-14);ctx.lineTo(10,12);ctx.closePath();ctx.fill();
    ctx.strokeStyle='rgba(192,132,252,.6)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(-4,-4);ctx.lineTo(-4,10);ctx.moveTo(4,-4);ctx.lineTo(4,10);ctx.stroke();
    ctx.fillStyle='#1e1b4b';ctx.beginPath();ctx.moveTo(-9,-6);ctx.lineTo(0,-22);ctx.lineTo(9,-6);ctx.closePath();ctx.fill();
    ctx.fillStyle='#f0abfc';ctx.beginPath();ctx.arc(0,-22,2,0,7);ctx.fill();
    ctx.save();ctx.shadowColor='#e9d5ff';ctx.shadowBlur=6;ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(-3,-8,1.3,0,7);ctx.arc(3,-8,1.3,0,7);ctx.fill();ctx.restore();
    ctx.strokeStyle='#a855f7';ctx.lineWidth=1.2;ctx.beginPath();ctx.arc(0,0,15,Date.now()/600,Date.now()/600+2);ctx.stroke();
    ctx.fillStyle='#c084fc';ctx.beginPath();ctx.arc(12,4,3.5,0,7);ctx.fill();ctx.fillStyle='#e9d5ff';ctx.beginPath();ctx.arc(12,4,1.6,0,7);ctx.fill();
    ctx.strokeStyle='#78350f';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-12,8);ctx.lineTo(-16,-6);ctx.stroke();
    ctx.save();ctx.shadowColor='#a855f7';ctx.shadowBlur=8;ctx.fillStyle='#facc15';ctx.beginPath();ctx.arc(-16,-8,2.5,0,7);ctx.fill();ctx.restore();
    ctx.fillStyle='#312e81';ctx.beginPath();ctx.moveTo(-6,-14);ctx.lineTo(0,-24);ctx.lineTo(6,-14);ctx.closePath();ctx.fill();
  } else if(m.type==='arqueiro'){
    // Arqueiro monstro: capuz verde, rosto, aljava com flechas, arco com corda, bota
    ctx.fillStyle='#14532d';rr(-8,-10,16,20,5);ctx.fill();
    ctx.fillStyle='#166534';ctx.beginPath();ctx.moveTo(-8,-10);ctx.lineTo(0,-20);ctx.lineTo(8,-10);ctx.closePath();ctx.fill();
    ctx.fillStyle='#22c55e';ctx.beginPath();ctx.arc(0,-20,2,0,7);ctx.fill();
    ctx.fillStyle='#f2c89b';ctx.beginPath();ctx.arc(0,-12,5,0,7);ctx.fill();
    mEye(-2,-12,1.1);mEye(2,-12,1.1);
    ctx.fillStyle='#92400e';rr(-11,-6,3,9,1.5);ctx.fill();
    ctx.fillStyle='#facc15';ctx.beginPath();ctx.arc(-9.5,-4,1.2,0,7);ctx.fill();
    ctx.fillStyle='#f5f5f4';ctx.fillRect(-12,-13,1.6,6);ctx.fillRect(-10,-12,1.6,6);
    ctx.strokeStyle='#92400e';ctx.lineWidth=2;ctx.beginPath();ctx.arc(12,-2,8,-1.2,1.2);ctx.stroke();
    ctx.strokeStyle='#e5e7eb';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(12,-10);ctx.lineTo(12,6);ctx.stroke();
    ctx.fillStyle='#78350f';rr(-8,8,5,4,1.5);ctx.fill();rr(3,8,5,4,1.5);ctx.fill();
  } else {
    // Goblin corpo a corpo (como no print): pele verde com luz e sombra,
    // orelhas pontudas, moicano vermelho, olhos brancos, dentes, colete de
    // couro, cinto, botas e espada enferrujada com brilho.
    ctx.fillStyle='#16a34a';ctx.beginPath();ctx.arc(0,-2,10,0,7);ctx.fill();
    ctx.fillStyle='#4ade80';ctx.beginPath();ctx.arc(-3,-6,6,0,7);ctx.fill();
    ctx.fillStyle='#15803d';ctx.beginPath();ctx.arc(4,4,6,0,7);ctx.fill();
    ctx.fillStyle='#16a34a';
    ctx.beginPath();ctx.moveTo(-9,-6);ctx.lineTo(-18,-12);ctx.lineTo(-9,-1);ctx.closePath();ctx.fill();
    ctx.beginPath();ctx.moveTo(9,-6);ctx.lineTo(18,-12);ctx.lineTo(9,-1);ctx.closePath();ctx.fill();
    ctx.fillStyle='#dc2626';ctx.beginPath();ctx.moveTo(-6,-10);ctx.lineTo(0,-19);ctx.lineTo(6,-10);ctx.closePath();ctx.fill();
    ctx.fillStyle='#ef4444';ctx.beginPath();ctx.moveTo(-3,-11);ctx.lineTo(0,-16);ctx.lineTo(3,-11);ctx.closePath();ctx.fill();
    mEye(-3.5,-3,2.1);mEye(3.5,-3,2.1);
    ctx.fillStyle='#fff';ctx.beginPath();ctx.moveTo(-4,3);ctx.lineTo(-2,6);ctx.lineTo(0,3);ctx.moveTo(1,3);ctx.lineTo(3,6);ctx.lineTo(5,3);ctx.fill();
    ctx.fillStyle='#78350f';rr(-8,4,16,7,2);ctx.fill();
    ctx.fillStyle='#92400e';ctx.fillRect(-8,6,16,2);ctx.fillStyle='#facc15';ctx.fillRect(-2,6,4,2);
    ctx.fillStyle='#15803d';rr(-8,9,5,5,2);ctx.fill();rr(3,9,5,5,2);ctx.fill();
    ctx.fillStyle='#166534';ctx.beginPath();ctx.arc(-5,11,2,0,7);ctx.arc(6,11,2,0,7);ctx.fill();
    ctx.save();ctx.shadowColor='#d1d5db';ctx.shadowBlur=4;
    ctx.strokeStyle='#d1d5db';ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(11,4);ctx.lineTo(18,-9);ctx.stroke();ctx.restore();
    ctx.fillStyle='#9ca3af';ctx.beginPath();ctx.moveTo(18,-9);ctx.lineTo(21,-15);ctx.lineTo(15,-12);ctx.closePath();ctx.fill();
    ctx.fillStyle='#78350f';ctx.fillRect(9,2,5,3);
  }
  // Detalhes de ameaça por tipo (v36): ombreiras com espinhos, presas,
  // rachaduras de lava, runas e veneno — cada monstro mais distinto e
  // mais perigoso. Não muda a colisão nem o comportamento, só o desenho.
  if(m.boss){
    ctx.save();ctx.shadowColor='#f97316';ctx.shadowBlur=14;ctx.strokeStyle='#f97316';ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(0,14,18,0.3,2.8);ctx.stroke();ctx.restore();
    ctx.fillStyle='#fbbf24';ctx.beginPath();ctx.arc(-8,-24,2,0,7);ctx.arc(8,-24,2,0,7);ctx.fill();
  } else if(m.name==='Goblin'){
    ctx.fillStyle='#78716c';ctx.beginPath();ctx.moveTo(-12,-4);ctx.lineTo(-16,-12);ctx.lineTo(-8,-6);ctx.closePath();ctx.fill();
    ctx.beginPath();ctx.moveTo(12,-4);ctx.lineTo(16,-12);ctx.lineTo(8,-6);ctx.closePath();ctx.fill();
    ctx.fillStyle='#fff';ctx.beginPath();ctx.moveTo(-2,4);ctx.lineTo(0,8);ctx.lineTo(2,4);ctx.fill();
  } else if(m.name==='Slime'){
    ctx.strokeStyle='#14532d';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(-7,-6);ctx.lineTo(-2,-4);ctx.moveTo(7,-6);ctx.lineTo(2,-4);ctx.stroke();
    ctx.fillStyle='#bbf7d0';ctx.beginPath();ctx.moveTo(-6,-9);ctx.lineTo(-3,-14);ctx.lineTo(0,-9);ctx.moveTo(3,-9);ctx.lineTo(6,-14);ctx.lineTo(9,-9);ctx.closePath();ctx.fill();
  } else if(m.name==='Esqueleto'){
    ctx.fillStyle='#111827';ctx.beginPath();ctx.arc(0,-6,10,Math.PI,0);ctx.fill();
    ctx.save();ctx.shadowColor='#ef4444';ctx.shadowBlur=7;ctx.fillStyle='#ef4444';ctx.beginPath();ctx.arc(-3.5,-5,1.4,0,7);ctx.arc(3.5,-5,1.4,0,7);ctx.fill();ctx.restore();
  } else if(m.name==='Aranha'){
    ctx.fillStyle='#e9d5ff';ctx.beginPath();ctx.arc(0,-4,3,0,7);ctx.fill();
    ctx.fillStyle='#111';ctx.beginPath();ctx.arc(-1,-5,1,0,7);ctx.arc(1.5,-5,1,0,7);ctx.fill();
    ctx.fillStyle='#a3e635';ctx.beginPath();ctx.arc(-6,8,1.6,0,7);ctx.arc(7,9,1.6,0,7);ctx.fill();
  } else if(m.name==='Golem'){
    ctx.strokeStyle='#f97316';ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(-6,-10);ctx.lineTo(-2,-4);ctx.lineTo(-6,2);ctx.moveTo(7,-8);ctx.lineTo(3,0);ctx.lineTo(7,4);ctx.stroke();
    ctx.fillStyle='#fde68a';ctx.beginPath();ctx.arc(0,-2,1.6,0,7);ctx.fill();
  } else if(m.name==='Mago Sombrio'||m.type==='mago'){
    ctx.save();ctx.shadowColor='#a855f7';ctx.shadowBlur=10;ctx.strokeStyle='rgba(192,132,252,.8)';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(0,0,19,Date.now()/500,Date.now()/500+3);ctx.stroke();ctx.restore();
  } else if(m.type==='arqueiro'){
    ctx.fillStyle='#dc2626';ctx.fillRect(-7,-16,14,2.5);
    ctx.fillStyle='#a3e635';ctx.beginPath();ctx.moveTo(16,-6);ctx.lineTo(19,-9);ctx.lineTo(17,-4);ctx.closePath();ctx.fill();
  }
  // Mais detalhe por tipo (v39): pintura de guerra, bolhas, capa, teia,
  // coroa de pedra, segunda runa, pena no capuz, capa e espadão do Boss.
  // Só desenho — não muda colisão, HP, dano nem comportamento.
  if(m.boss){
    ctx.fillStyle='#450a0a';ctx.beginPath();ctx.moveTo(-14,-2);ctx.lineTo(-21,18);ctx.lineTo(-8,14);ctx.closePath();ctx.moveTo(14,-2);ctx.lineTo(21,18);ctx.lineTo(8,14);ctx.closePath();ctx.fill();
    ctx.strokeStyle='#cbd5e1';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(18,6);ctx.lineTo(28,-12);ctx.stroke();
    ctx.fillStyle='#e5e7eb';ctx.beginPath();ctx.moveTo(28,-12);ctx.lineTo(32,-20);ctx.lineTo(24,-16);ctx.closePath();ctx.fill();
    ctx.fillStyle='#f97316';ctx.beginPath();ctx.moveTo(0,-2);ctx.lineTo(4,6);ctx.lineTo(0,10);ctx.lineTo(-4,6);ctx.closePath();ctx.fill();
  } else if(m.name==='Goblin'){
    ctx.fillStyle='#dc2626';ctx.fillRect(-7,-6,3,2);ctx.fillRect(4,-6,3,2);
    ctx.fillStyle='#78716c';ctx.beginPath();ctx.arc(-11,6,4,0,7);ctx.fill();
    ctx.fillStyle='#a8a29e';ctx.beginPath();ctx.arc(-11,6,2,0,7);ctx.fill();
  } else if(m.name==='Slime'){
    ctx.fillStyle='rgba(255,255,255,.55)';ctx.beginPath();ctx.arc(-6,3,2.2,0,7);ctx.arc(5,5,1.6,0,7);ctx.fill();
    ctx.strokeStyle='rgba(255,255,255,.35)';ctx.lineWidth=1;ctx.beginPath();ctx.arc(0,2,9,3.6,5.6);ctx.stroke();
  } else if(m.name==='Esqueleto'){
    ctx.fillStyle='#111827';ctx.beginPath();ctx.moveTo(-10,-8);ctx.lineTo(-14,12);ctx.lineTo(-6,10);ctx.closePath();ctx.moveTo(10,-8);ctx.lineTo(14,12);ctx.lineTo(6,10);ctx.closePath();ctx.fill();
    ctx.fillStyle='#e5e7eb';ctx.beginPath();ctx.arc(-8,4,2.5,0,7);ctx.arc(8,4,2.5,0,7);ctx.fill();
  } else if(m.name==='Aranha'){
    ctx.strokeStyle='#7c3aed';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(-6,-2);ctx.lineTo(6,-2);ctx.moveTo(-4,2);ctx.lineTo(4,2);ctx.stroke();
    ctx.strokeStyle='rgba(255,255,255,.5)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(0,10);ctx.lineTo(0,16);ctx.stroke();
  } else if(m.name==='Golem'){
    ctx.fillStyle='#57534e';ctx.beginPath();ctx.moveTo(-10,-12);ctx.lineTo(-6,-20);ctx.lineTo(-2,-12);ctx.moveTo(2,-12);ctx.lineTo(6,-20);ctx.lineTo(10,-12);ctx.closePath();ctx.fill();
    ctx.fillStyle='rgba(74,222,128,.7)';ctx.beginPath();ctx.arc(-2,-13,2.5,0,7);ctx.fill();
  } else if(m.name==='Mago Sombrio'||m.type==='mago'){
    ctx.save();ctx.shadowColor='#c084fc';ctx.shadowBlur=8;ctx.fillStyle='#e9d5ff';ctx.beginPath();ctx.arc(-12,-6,2,0,7);ctx.fill();ctx.restore();
    ctx.fillStyle='#a855f7';ctx.beginPath();ctx.arc(-16,-10,2.5,0,7);ctx.fill();
  } else if(m.type==='arqueiro'){
    ctx.fillStyle='#22c55e';ctx.beginPath();ctx.moveTo(-2,-20);ctx.lineTo(2,-24);ctx.lineTo(4,-19);ctx.closePath();ctx.fill();
    ctx.fillStyle='#78350f';ctx.fillRect(8,-8,4,10);
  }
  // Detalhe extra por tipo (v46): rosto e acessório de cada monstro — só desenho.
  if(m.boss){
    ctx.fillStyle='#facc15';ctx.beginPath();ctx.moveTo(-16,-8);ctx.lineTo(-19,-16);ctx.lineTo(-13,-12);ctx.closePath();ctx.moveTo(16,-8);ctx.lineTo(19,-16);ctx.lineTo(13,-12);ctx.closePath();ctx.fill();
    ctx.save();ctx.shadowColor='#f97316';ctx.shadowBlur=6+Math.sin(Date.now()/250)*4;ctx.fillStyle='#f97316';ctx.beginPath();ctx.moveTo(0,-2);ctx.lineTo(4,6);ctx.lineTo(0,10);ctx.lineTo(-4,6);ctx.closePath();ctx.fill();ctx.restore();
    ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(-8,-24,1,0,7);ctx.arc(8,-24,1,0,7);ctx.fill();
  } else if(m.name==='Goblin'){
    ctx.strokeStyle='#14532d';ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(-6,-7);ctx.lineTo(-1,-5);ctx.moveTo(6,-7);ctx.lineTo(1,-5);ctx.stroke();
    ctx.strokeStyle='#facc15';ctx.lineWidth=1.2;ctx.beginPath();ctx.arc(0,2,2.2,0.3,2.8);ctx.stroke();
    ctx.fillStyle='#4ade80';ctx.beginPath();ctx.arc(6,7,2,0,7);ctx.fill();ctx.fillStyle='#14532d';ctx.fillRect(5.4,5,1.2,2);
  } else if(m.name==='Slime'){
    ctx.strokeStyle='#14532d';ctx.lineWidth=1.4;ctx.beginPath();ctx.arc(0,2,3,0.2,2.9);ctx.stroke();
    ctx.fillStyle='rgba(255,255,255,.6)';ctx.beginPath();ctx.arc(9,-2,1.8,0,7);ctx.fill();
  } else if(m.name==='Esqueleto'){
    ctx.fillStyle='#d1d5db';ctx.fillRect(-5,2,10,3);ctx.strokeStyle='#9ca3af';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(-5,3.5);ctx.lineTo(5,3.5);ctx.stroke();
  } else if(m.name==='Aranha'){
    const _vd=Math.sin(Date.now()/300)*1.5;ctx.fillStyle='#a3e635';ctx.beginPath();ctx.arc(-2,8+_vd,1.5,0,7);ctx.arc(3,9-_vd,1.5,0,7);ctx.fill();
    ctx.fillStyle='#c4b5fd';ctx.beginPath();ctx.arc(0,-10,2,0,7);ctx.fill();
  } else if(m.name==='Golem'){
    ctx.strokeStyle='#57534e';ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(-4,-2);ctx.lineTo(4,-2);ctx.stroke();
    ctx.save();ctx.shadowColor='#a855f7';ctx.shadowBlur=6+Math.sin(Date.now()/280)*4;ctx.fillStyle='#e9d5ff';ctx.beginPath();ctx.moveTo(0,-14);ctx.lineTo(2,-17);ctx.lineTo(-2,-17);ctx.closePath();ctx.fill();ctx.restore();
  } else if(m.name==='Mago Sombrio'||m.type==='mago'){
    const _fl=2+Math.sin(Date.now()/200)*1;ctx.fillStyle='#f97316';ctx.beginPath();ctx.moveTo(-16,-12);ctx.lineTo(-14,-12-_fl*2);ctx.lineTo(-12,-12);ctx.closePath();ctx.fill();
    ctx.fillStyle='#e9d5ff';ctx.font='7px sans-serif';ctx.textAlign='center';ctx.fillText('✦',0,-24);
  } else if(m.type==='arqueiro'){
    ctx.strokeStyle='#7f1d1d';ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(-4,-14);ctx.lineTo(-1,-10);ctx.stroke();
    ctx.strokeStyle='#166534';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(-8,-8);ctx.lineTo(8,6);ctx.stroke();
  }
  // Monstro de costas (andando para cima): cobre o rosto com a cor do corpo
  // e uns tufos nas costas — dá para ver que ele virou. Para a esquerda,
  // o desenho já foi espelhado no começo da função.
  if(m._dir==='up'){
    const backCol={Slime:'#16a34a',Goblin:'#15803d',Esqueleto:'#d6d3d1',Aranha:'#7e22ce','Mago Sombrio':'#1e1b4b',Golem:'#78716c','Chefe da Torre':'#7f1d1d'}[m.name]||'#4b5563';
    ctx.fillStyle=backCol;ctx.beginPath();ctx.ellipse(0,-8,10,8,0,0,7);ctx.fill();
    ctx.beginPath();ctx.moveTo(-8,-14);ctx.lineTo(-5,-20);ctx.lineTo(-2,-14);ctx.moveTo(0,-15);ctx.lineTo(3,-21);ctx.lineTo(6,-14);ctx.closePath();ctx.fill();
  }
  ctx.restore();
  // barra de HP + nome/nível
  const bw=m.boss?56:40;
  const label='Nv '+m.level+' ✕ · '+m.name;
  ctx.font=(m.boss?'bold 12px':'bold 11px')+' sans-serif';ctx.textAlign='center';
  const lw=ctx.measureText(label).width+16, ly=m.y-(m.boss?52:36);
  ctx.fillStyle='rgba(6,20,12,.92)';rr(m.x-lw/2,ly-13,lw,18,9);ctx.fill();
  ctx.strokeStyle='#22c55e';ctx.lineWidth=1.5;rr(m.x-lw/2,ly-13,lw,18,9);ctx.stroke();
  ctx.fillStyle='#fff';ctx.fillText(label,m.x,ly);
  ctx.fillStyle='rgba(0,0,0,.7)';ctx.fillRect(m.x-bw/2,m.y-(m.boss?38:22),bw,5);
  ctx.fillStyle=m.boss?'#dc2626':'#ef4444';ctx.fillRect(m.x-bw/2,m.y-(m.boss?38:22),bw*Math.max(0,m.hp/m.maxHp),5);
}

function drawChestSprite(c){
  ctx.save();ctx.translate(c.x,c.y);
  ctx.fillStyle='rgba(0,0,0,.4)';ctx.beginPath();ctx.ellipse(0,10,15,4,0,0,7);ctx.fill();
  // Brilho dourado pulsando para o baú ser fácil de achar no labirinto escuro.
  ctx.save();ctx.shadowColor='#f59e0b';ctx.shadowBlur=8+Math.sin(Date.now()/300)*5;
  ctx.fillStyle='#92400e';rr(-14,-8,28,18,3);ctx.fill();
  ctx.fillStyle='#b45309';rr(-14,-8,28,8,3);ctx.fill();
  ctx.restore();
  ctx.fillStyle='#facc15';ctx.fillRect(-2,-8,4,18);ctx.fillRect(-14,-1,28,3);
  ctx.fillStyle='#78350f';ctx.fillRect(-4,-2,8,6);
  ctx.fillStyle='#fff';ctx.font='10px sans-serif';ctx.textAlign='center';ctx.fillText('✦',0,-12);
  ctx.fillStyle='#fde68a';ctx.font='bold 10px sans-serif';ctx.fillText('Baú',0,22);
  ctx.restore();
}
function drawNPC(n){
  // Cada NPC com cara própria (antes todos eram o mesmo manto genérico).
  ctx.save();ctx.translate(n.x,n.y+Math.sin(Date.now()/500+n.x)*1);
  ctx.scale(CHAR_SCALE,CHAR_SCALE); // NPC no tamanho padrão, igual ao herói e aos monstros
  ctx.fillStyle='rgba(0,0,0,.4)';ctx.beginPath();ctx.ellipse(0,14,12,4,0,0,7);ctx.fill();
  const isSer=n.name.startsWith('Seraphina'), isMes=n.name.startsWith('Mestre'),
        isMar=n.name==='Marta', isBor=n.name==='Borin';
  if(isSer){
    // Seraphina: manto branco/dourado, asas grandes, auréola, cajado de luz
    ctx.fillStyle='rgba(255,255,255,.9)';ctx.beginPath();ctx.ellipse(-13,-4,6,12,-.5,0,7);ctx.ellipse(13,-4,6,12,.5,0,7);ctx.fill();
    ctx.fillStyle='#f8f4ff';ctx.beginPath();ctx.moveTo(-11,14);ctx.lineTo(0,-12);ctx.lineTo(11,14);ctx.closePath();ctx.fill();
    ctx.fillStyle='#ffd700';ctx.fillRect(-11,8,22,2);ctx.beginPath();ctx.arc(0,-1,3,0,7);ctx.fill();
    ctx.strokeStyle='#facc15';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(13,12);ctx.lineTo(16,-14);ctx.stroke();
    ctx.save();ctx.shadowColor='#fde68a';ctx.shadowBlur=10;ctx.fillStyle='#fff7cc';ctx.beginPath();ctx.arc(16,-16,4,0,7);ctx.fill();ctx.restore();
    ctx.save();ctx.strokeStyle='#facc15';ctx.globalAlpha=.9;ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(0,-29,9,2.5,0,0,7);ctx.stroke();ctx.restore();
    ctx.fillStyle='#fff7cc';ctx.beginPath();ctx.arc(0,-16,7,0,7);ctx.fill();
    ctx.fillStyle='#fde68a';ctx.beginPath();ctx.arc(0,-19,7,Math.PI,0);ctx.fill();
    // Seraphina: penas marcadas nas asas, dobras do manto e mechas loiras
    ctx.strokeStyle='rgba(180,140,0,.5)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(-13,-12);ctx.lineTo(-11,2);ctx.moveTo(13,-12);ctx.lineTo(11,2);ctx.stroke();
    ctx.strokeStyle='rgba(255,215,0,.5)';ctx.beginPath();ctx.moveTo(-5,0);ctx.lineTo(-6,12);ctx.moveTo(5,0);ctx.lineTo(6,12);ctx.stroke();
    ctx.strokeStyle='#fde68a';ctx.beginPath();ctx.moveTo(-5,-20);ctx.lineTo(-6,-14);ctx.moveTo(5,-20);ctx.lineTo(6,-14);ctx.stroke();
  } else if(isMes){
    // Mestre das Torres: manto azul comprido, barba branca, chapéu alto, cajado com runa
    ctx.fillStyle='#1e3a8a';ctx.beginPath();ctx.moveTo(-12,14);ctx.lineTo(0,-12);ctx.lineTo(12,14);ctx.closePath();ctx.fill();
    ctx.fillStyle='#60a5fa';ctx.fillRect(-12,8,24,2);ctx.beginPath();ctx.arc(0,-1,3,0,7);ctx.fill();
    ctx.fillStyle='#e5e7eb';ctx.beginPath();ctx.moveTo(-5,-10);ctx.lineTo(0,2);ctx.lineTo(5,-10);ctx.closePath();ctx.fill();
    ctx.strokeStyle='rgba(0,0,0,.25)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(-2,-8);ctx.lineTo(-2,0);ctx.moveTo(2,-8);ctx.lineTo(2,0);ctx.stroke();
    ctx.fillStyle='#f2c89b';ctx.beginPath();ctx.arc(0,-16,7,0,7);ctx.fill();
    // Mestre: estrelas no chapéu + runa no peito do manto
    ctx.fillStyle='#facc15';ctx.font='7px sans-serif';ctx.textAlign='center';ctx.fillText('✦',-3,-27);ctx.fillText('✦',4,-30);
    ctx.fillStyle='#93c5fd';ctx.beginPath();ctx.arc(0,2,2.2,0,7);ctx.fill();
    ctx.fillStyle='#1e3a8a';ctx.beginPath();ctx.moveTo(-8,-19);ctx.lineTo(0,-36);ctx.lineTo(8,-19);ctx.closePath();ctx.fill();
    ctx.fillStyle='#facc15';ctx.fillRect(-5,-24,10,2);ctx.beginPath();ctx.arc(0,-36,2,0,7);ctx.fill();
    ctx.strokeStyle='#78350f';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-13,12);ctx.lineTo(-16,-10);ctx.stroke();
    ctx.save();ctx.shadowColor='#60a5fa';ctx.shadowBlur=8;ctx.fillStyle='#93c5fd';ctx.beginPath();ctx.arc(-16,-12,3.5,0,7);ctx.fill();ctx.restore();
  } else if(isMar){
    // Marta: vestido marrom, avental, cesto de pães/frutas, lenço na cabeça
    ctx.fillStyle='#7c2d12';ctx.beginPath();ctx.moveTo(-11,14);ctx.lineTo(0,-10);ctx.lineTo(11,14);ctx.closePath();ctx.fill();
    ctx.fillStyle='#fef3c7';ctx.fillRect(-7,-2,14,12);
    ctx.fillStyle='#78350f';ctx.beginPath();ctx.arc(0,-16,7,0,7);ctx.fill();
    ctx.fillStyle='#dc2626';ctx.beginPath();ctx.arc(0,-18,7,Math.PI,0);ctx.fill();
    ctx.fillStyle='#92400e';ctx.fillRect(11,2,9,7);ctx.fillStyle='#f59e0b';ctx.beginPath();ctx.arc(13,-1,2,0,7);ctx.arc(16,-1,2,0,7);ctx.fill();
    ctx.fillStyle='#22c55e';ctx.beginPath();ctx.arc(15,3,1.8,0,7);ctx.fill();
    // Marta: bolso do avental, brinco e pão na cesta
    ctx.strokeStyle='#78350f';ctx.lineWidth=1;ctx.strokeRect(-5,6,10,5);
    ctx.fillStyle='#facc15';ctx.beginPath();ctx.arc(-6,-14,1.2,0,7);ctx.fill();
    ctx.fillStyle='#fde68a';ctx.beginPath();ctx.ellipse(14,1,3,2,0,0,7);ctx.fill();
    ctx.fillStyle='#fbbf24';ctx.beginPath();ctx.arc(0,-2,2.5,0,7);ctx.fill();
  } else if(isBor){
    // Borin: corpulento, avental de couro, barba preta, martelo grande, bigode
    ctx.fillStyle='#3f3f46';rr(-13,-8,26,22,5);ctx.fill();
    ctx.fillStyle='#57534e';ctx.fillRect(-9,-4,18,14);
    ctx.fillStyle='#f2c89b';ctx.beginPath();ctx.arc(0,-16,8,0,7);ctx.fill();
    ctx.fillStyle='#111827';ctx.beginPath();ctx.moveTo(-6,-12);ctx.lineTo(0,-2);ctx.lineTo(6,-12);ctx.closePath();ctx.fill();
    ctx.fillStyle='#111827';ctx.fillRect(-8,-22,16,5);
    ctx.fillStyle='#6b7280';ctx.fillRect(12,-4,3,16);ctx.fillStyle='#9ca3af';ctx.fillRect(8,-10,11,6);
    ctx.fillStyle='#f97316';ctx.beginPath();ctx.arc(0,4,2,0,7);ctx.fill();
    // Borin: cinto com fivela, luvas e brasa no avental
    ctx.fillStyle='#111827';ctx.fillRect(-9,6,18,3);ctx.fillStyle='#facc15';ctx.fillRect(-2,6,4,3);
    ctx.fillStyle='#92400e';ctx.fillRect(-14,2,4,5);ctx.fillRect(10,2,4,5);
    ctx.fillStyle='#fbbf24';ctx.beginPath();ctx.arc(4,8,1.4,0,7);ctx.fill();
  } else {
    ctx.fillStyle=n.robe;ctx.beginPath();ctx.moveTo(-10,14);ctx.lineTo(0,-12);ctx.lineTo(10,14);ctx.closePath();ctx.fill();
    ctx.fillStyle=n.trim;ctx.fillRect(-10,8,20,2);
    ctx.fillStyle='#f2c89b';ctx.beginPath();ctx.arc(0,-16,7,0,7);ctx.fill();
    ctx.fillStyle=n.hair;ctx.beginPath();ctx.arc(0,-18,7,Math.PI,0);ctx.fill();
  }
  ctx.fillStyle='#111';ctx.beginPath();ctx.arc(-2.5,-16,1.1,0,7);ctx.arc(2.5,-16,1.1,0,7);ctx.fill();
  // Plaquinha escura atrás do nome/cargo (dá para ler em qualquer chão) + bolha "!" dourada de interação
  ctx.font='bold 11px sans-serif';
  const _nw=Math.max(ctx.measureText(n.name).width,ctx.measureText(n.role).width)+14;
  ctx.fillStyle='rgba(0,0,0,.55)';rr(-_nw/2,-50,_nw,26,6);ctx.fill();
  ctx.strokeStyle='rgba(245,197,66,.6)';ctx.lineWidth=1;rr(-_nw/2,-50,_nw,26,6);ctx.stroke();
  ctx.fillStyle='#fff';ctx.font='bold 11px sans-serif';ctx.textAlign='center';ctx.fillText(n.name,0,-38);
  ctx.fillStyle='#fbbf24';ctx.font='10px sans-serif';ctx.fillText(n.role,0,-27);
  const _bob=Math.sin(Date.now()/400+n.x)*2;
  ctx.save();ctx.shadowColor='#facc15';ctx.shadowBlur=8;ctx.fillStyle='#facc15';ctx.beginPath();ctx.arc(20,-40+_bob,7,0,7);ctx.fill();ctx.restore();
  ctx.fillStyle='#78350f';ctx.font='bold 10px sans-serif';ctx.fillText('!',20,-36.5+_bob);
  // Ambiente por NPC: faíscas da Seraphina, runas do Mestre, vapor da Marta, brasas do Borin
  const _tw=Date.now()/280;
  if(isSer){for(const [sx,sy,ph] of [[-18,-20,0],[18,-24,1.5],[-14,6,2.6]]){ctx.save();ctx.globalAlpha=.5+.5*Math.abs(Math.sin(_tw+ph));ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(sx,sy,1.5,0,7);ctx.fill();ctx.restore()}}
  if(isMes){for(const [sx,sy,ph] of [[-16,-8,0],[16,-4,2]]){ctx.save();ctx.globalAlpha=.5+.5*Math.abs(Math.sin(_tw+ph));ctx.fillStyle='#93c5fd';ctx.font='8px sans-serif';ctx.fillText('✦',sx,sy);ctx.restore()}}
  if(isMar){ctx.save();ctx.strokeStyle='rgba(255,255,255,.7)';ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(13,-6+_bob*0.5);ctx.quadraticCurveTo(15,-10,13,-13);ctx.stroke();ctx.restore()}
  if(isBor){for(const [sx,sy,ph] of [[2,6,0],[6,10,1.2],[-2,9,2.4]]){ctx.save();ctx.globalAlpha=.5+.5*Math.abs(Math.sin(_tw+ph));ctx.fillStyle='#fb923c';ctx.beginPath();ctx.arc(sx,sy-((Date.now()/500+ph)%1)*6,1.3,0,7);ctx.fill();ctx.restore()}}
  ctx.restore();
}
// Cidadãos da cidade (só na cidade, MMORPG top-down): cada um com cara própria.
const CITIZENS=[
 {x:350,y:200,kind:'guarda',name:'Guarda'},
 {x:850,y:200,kind:'mercador',name:'Mercador'},
 {x:420,y:480,kind:'crianca',name:'Lia'},
 {x:800,y:480,kind:'anciao',name:'Ancião'},
 {x:250,y:380,kind:'cidada',name:'Ana'},
 {x:950,y:380,kind:'guarda',name:'Guarda'},
];
function drawCitizen(c){
  ctx.save();ctx.translate(c.x,c.y+Math.sin(Date.now()/450+c.x)*1);
  ctx.scale(CHAR_SCALE,CHAR_SCALE); // cidadão no tamanho padrão, igual a todos
  ctx.fillStyle='rgba(0,0,0,.35)';ctx.beginPath();ctx.ellipse(0,12,9,3,0,0,7);ctx.fill();
  if(c.kind==='guarda'){
    ctx.fillStyle='#374151';rr(-9,-8,18,20,4);ctx.fill();ctx.fillStyle='#9ca3af';ctx.beginPath();ctx.arc(0,-14,7,Math.PI,0);ctx.fill();ctx.fillStyle='#ef4444';ctx.fillRect(-1,-22,2,5);
    // Guarda: escudo no braço + cinto + pluma maior
    ctx.fillStyle='#6b7280';rr(-14,-2,5,10,2);ctx.fill();ctx.fillStyle='#ef4444';ctx.beginPath();ctx.arc(-11.5,3,2,0,7);ctx.fill();
    ctx.fillStyle='#111827';ctx.fillRect(-9,4,18,2);ctx.fillStyle='#facc15';ctx.fillRect(-2,4,4,2);
    ctx.strokeStyle='#6b7280';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(11,10);ctx.lineTo(13,-12);ctx.stroke();ctx.fillStyle='#d1d5db';ctx.beginPath();ctx.moveTo(13,-14);ctx.lineTo(16,-8);ctx.lineTo(10,-8);ctx.closePath();ctx.fill();
    ctx.fillStyle='#f2c89b';ctx.beginPath();ctx.arc(0,-13,6,0,7);ctx.fill();
  } else if(c.kind==='mercador'){
    ctx.fillStyle='#92400e';ctx.beginPath();ctx.moveTo(-10,12);ctx.lineTo(0,-8);ctx.lineTo(10,12);ctx.closePath();ctx.fill();ctx.fillStyle='#facc15';ctx.fillRect(-10,6,20,2);
    // Mercador: chapéu de abas + bolsa de moedas no cinto
    ctx.fillStyle='#78350f';ctx.beginPath();ctx.ellipse(0,-18,9,2.5,0,0,7);ctx.fill();
    ctx.fillStyle='#facc15';ctx.beginPath();ctx.arc(11,8,3,0,7);ctx.fill();ctx.strokeStyle='#92400e';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(8,8);ctx.lineTo(14,8);ctx.stroke();
    ctx.fillStyle='#f2c89b';ctx.beginPath();ctx.arc(0,-13,6,0,7);ctx.fill();ctx.fillStyle='#78350f';ctx.beginPath();ctx.arc(0,-15,6,Math.PI,0);ctx.fill();
    ctx.fillStyle='#b45309';ctx.fillRect(9,2,8,6);ctx.fillStyle='#22c55e';ctx.beginPath();ctx.arc(11,-1,2,0,7);ctx.fill();ctx.fillStyle='#ef4444';ctx.beginPath();ctx.arc(14,-1,2,0,7);ctx.fill();
  } else if(c.kind==='crianca'){
    ctx.save();ctx.fillStyle='#f59e0b';rr(-8,-8,16,18,5);ctx.fill();ctx.fillStyle='#f2c89b';ctx.beginPath();ctx.arc(0,-13,6,0,7);ctx.fill();ctx.fillStyle='#78350f';ctx.beginPath();ctx.arc(0,-15,6,Math.PI,0);ctx.fill();
    // Lia (criança): maria-chiquinhas + laço rosa
    ctx.fillStyle='#78350f';ctx.beginPath();ctx.arc(-7,-13,3,0,7);ctx.arc(7,-13,3,0,7);ctx.fill();
    ctx.fillStyle='#f472b6';ctx.beginPath();ctx.arc(0,-20,2,0,7);ctx.fill();ctx.restore();
  } else if(c.kind==='anciao'){
    ctx.fillStyle='#475569';ctx.beginPath();ctx.moveTo(-10,12);ctx.lineTo(0,-10);ctx.lineTo(10,12);ctx.closePath();ctx.fill();
    ctx.fillStyle='#e5e7eb';ctx.beginPath();ctx.moveTo(-4,-8);ctx.lineTo(0,2);ctx.lineTo(4,-8);ctx.closePath();ctx.fill();
    ctx.fillStyle='#f2c89b';ctx.beginPath();ctx.arc(0,-13,6,0,7);ctx.fill();ctx.fillStyle='#e5e7eb';ctx.beginPath();ctx.arc(0,-15,6,Math.PI,0);ctx.fill();
    ctx.strokeStyle='#78350f';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-11,10);ctx.lineTo(-13,-8);ctx.stroke();
    // Ancião: barba branca longa + cinto + botão do manto
    ctx.fillStyle='#e5e7eb';ctx.beginPath();ctx.moveTo(-4,-8);ctx.lineTo(0,4);ctx.lineTo(4,-8);ctx.closePath();ctx.fill();
    ctx.fillStyle='#facc15';ctx.beginPath();ctx.arc(0,-2,1.6,0,7);ctx.fill();
  } else {
    ctx.fillStyle='#be185d';ctx.beginPath();ctx.moveTo(-10,12);ctx.lineTo(0,-8);ctx.lineTo(10,12);ctx.closePath();ctx.fill();ctx.fillStyle='#fbcfe8';ctx.fillRect(-8,4,16,3);
    // Ana: flor no cabelo + cesta de flores na mão
    ctx.fillStyle='#f472b6';ctx.beginPath();ctx.arc(6,-19,2,0,7);ctx.fill();ctx.fillStyle='#fde68a';ctx.beginPath();ctx.arc(6,-19,1,0,7);ctx.fill();
    ctx.fillStyle='#92400e';ctx.fillRect(9,4,7,5);ctx.fillStyle='#f472b6';ctx.beginPath();ctx.arc(11,2,1.6,0,7);ctx.arc(14,2,1.6,0,7);ctx.fill();
    ctx.fillStyle='#f2c89b';ctx.beginPath();ctx.arc(0,-13,6,0,7);ctx.fill();ctx.fillStyle='#78350f';ctx.beginPath();ctx.arc(0,-14,6,Math.PI,0);ctx.fill();ctx.fillStyle='#f9a8d4';ctx.beginPath();ctx.arc(0,-19,2,0,7);ctx.fill();
  }
  ctx.fillStyle='#111';ctx.beginPath();ctx.arc(-2,-13,1,0,7);ctx.arc(2,-13,1,0,7);ctx.fill();
  ctx.font='10px sans-serif';ctx.textAlign='center';
  const _cw=ctx.measureText(c.name).width+12;
  ctx.fillStyle='rgba(0,0,0,.5)';rr(-_cw/2,-33,_cw,14,6);ctx.fill();
  ctx.fillStyle='#fff';ctx.fillText(c.name,0,-23);
  ctx.restore();
}

// ===== Parede levantada do labirinto + casa / barraca / escada (para a ordenação por Y) =====
// A parede agora é um BLOCO LEVANTADO, não um chão: topo de pedra clara
// 12px acima da laje, face da frente escura embaixo e sombra ao sul.
// Assim dá para ver de longe o que é parede e o que é chão.
function drawMazeWallTile(tx,ty,fl){
  const x=tx*40, y=ty*40, hv=hash2(tx*11+fl,ty*7);
  // sombra da espessura no chão, ao sul
  ctx.fillStyle='rgba(0,0,0,.45)';ctx.fillRect(x+2,y+40,36,6);
  // face da frente (sul) — pedra bem escura, mais grossa
  ctx.fillStyle='#1e2733';ctx.fillRect(x,y+22,40,22);
  ctx.fillStyle='rgba(255,255,255,.10)';ctx.fillRect(x,y+22,40,2);
  ctx.strokeStyle='rgba(0,0,0,.55)';ctx.lineWidth=1;
  ctx.beginPath();ctx.moveTo(x+13,y+22);ctx.lineTo(x+13,y+44);ctx.moveTo(x+27,y+22);ctx.lineTo(x+27,y+44);ctx.stroke();
  // face de cima (topo) — pedra clara, levantada 20px acima da laje
  // (antes 12px): muro mais alto e mais grosso, bem diferente do chão.
  ctx.fillStyle='#55677a';ctx.fillRect(x,y-20,40,44);
  ctx.fillStyle='#63758a';ctx.fillRect(x+2,y-18,36,10);
  ctx.fillStyle='#46566a';ctx.fillRect(x+2,y-2,36,10);ctx.fillRect(x+2,y+10,36,10);
  ctx.strokeStyle='#10161d';ctx.lineWidth=1;ctx.strokeRect(x+2.5,y-19.5,35,43);
  ctx.beginPath();ctx.moveTo(x+20,y-2);ctx.lineTo(x+20,y+10);ctx.stroke();
  ctx.beginPath();ctx.moveTo(x+2,y+10);ctx.lineTo(x+38,y+10);ctx.stroke();
  // luz no topo, sombra na lateral direita (volume)
  ctx.fillStyle='rgba(255,255,255,.20)';ctx.fillRect(x+2,y-20,36,2);
  ctx.fillStyle='rgba(0,0,0,.28)';ctx.fillRect(x+36,y-20,4,64);
  ctx.fillStyle='rgba(255,255,255,.08)';ctx.fillRect(x,y-20,3,64);
  if(hv>.7){ctx.strokeStyle='rgba(0,0,0,.5)';ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(x+10,y-12);ctx.lineTo(x+18,y+2);ctx.lineTo(x+12,y+16);ctx.stroke()}
  if(hv>.85){ctx.fillStyle='rgba(74,222,128,.25)';ctx.beginPath();ctx.arc(x+30,y+12,5,0,7);ctx.fill()}
  // bandeira pendurada na face da frente
  if(hv>.55&&hv<=.7){ctx.fillStyle='#7f1d1d';ctx.fillRect(x+14,y+24,12,16);ctx.fillStyle='#991b1b';ctx.beginPath();ctx.moveTo(x+14,y+40);ctx.lineTo(x+20,y+44);ctx.lineTo(x+26,y+40);ctx.closePath();ctx.fill();ctx.fillStyle='#facc15';ctx.beginPath();ctx.arc(x+20,y+30,3,0,7);ctx.fill()}
}
function drawHouse(hx,hy,roof){
  // Casa do jeito que o Magno mandou: parede clara, telhado triangular colorido,
  // porta marrom e duas janelas acesas — mesmo desenho, mesmo tamanho, em todo lugar.
  // Só a textura no estilo das folhas de tiles (pedra/madeira), sem mudar o desenho.
  ctx.fillStyle='#d6c9a8';ctx.fillRect(hx,hy,90,58);
  ctx.strokeStyle='rgba(120,100,70,.35)';ctx.lineWidth=1;
  for(let r=1;r<4;r++){ctx.beginPath();ctx.moveTo(hx,hy+r*14.5);ctx.lineTo(hx+90,hy+r*14.5);ctx.stroke()}
  for(let c=1;c<4;c++){ctx.beginPath();ctx.moveTo(hx+c*22.5,hy);ctx.lineTo(hx+c*22.5,hy+58);ctx.stroke()}
  ctx.fillStyle=roof;ctx.beginPath();ctx.moveTo(hx-8,hy+2);ctx.lineTo(hx+45,hy-26);ctx.lineTo(hx+98,hy+2);ctx.closePath();ctx.fill();
  ctx.strokeStyle='rgba(0,0,0,.25)';ctx.lineWidth=1;
  ctx.beginPath();ctx.moveTo(hx+8,hy-6);ctx.lineTo(hx+82,hy-6);ctx.stroke();
  ctx.beginPath();ctx.moveTo(hx+20,hy-13);ctx.lineTo(hx+70,hy-13);ctx.stroke();
  ctx.beginPath();ctx.moveTo(hx+33,hy-20);ctx.lineTo(hx+57,hy-20);ctx.stroke();
  ctx.fillStyle='#5b4636';ctx.fillRect(hx+36,hy+30,18,28);
  ctx.strokeStyle='#3a2a1a';ctx.lineWidth=1.5;ctx.strokeRect(hx+36.5,hy+30.5,18,28);
  ctx.fillStyle='#fbbf24';ctx.beginPath();ctx.arc(hx+45,hy+44,1.8,0,7);ctx.fill();
  ctx.fillStyle='#fbbf24';ctx.fillRect(hx+10,hy+14,14,12);ctx.fillRect(hx+66,hy+14,14,12);
  ctx.strokeStyle='rgba(0,0,0,.3)';ctx.strokeRect(hx+10.5,hy+14.5,14,12);ctx.strokeRect(hx+66.5,hy+14.5,14,12);
  ctx.strokeStyle='rgba(0,0,0,.45)';ctx.lineWidth=1;
  ctx.beginPath();ctx.moveTo(hx+17,hy+14);ctx.lineTo(hx+17,hy+26);ctx.moveTo(hx+10,hy+20);ctx.lineTo(hx+24,hy+20);ctx.stroke();
  ctx.beginPath();ctx.moveTo(hx+73,hy+14);ctx.lineTo(hx+73,hy+26);ctx.moveTo(hx+66,hy+20);ctx.lineTo(hx+80,hy+20);ctx.stroke();
}
function drawStall(sx){
  ctx.fillStyle='#92400e';ctx.fillRect(sx-22,210,44,20);ctx.fillStyle='#ef4444';ctx.beginPath();ctx.moveTo(sx-26,212);ctx.lineTo(sx,196);ctx.lineTo(sx+26,212);ctx.closePath();ctx.fill();ctx.fillStyle='#facc15';ctx.beginPath();ctx.arc(sx-8,222,3,0,7);ctx.arc(sx+8,222,3,0,7);ctx.fill();
}
function drawStairs(st){
  // Escada de pedra "Subir" — saída do andar, no topo do labirinto.
  const clearedNow=monsters.filter(m=>m.hp>0).length===0;
  const g2=ctx.createRadialGradient(st.x,st.y-6,4,st.x,st.y-6,52);
  g2.addColorStop(0,clearedNow?'rgba(250,204,21,.4)':'rgba(148,163,184,.22)');
  g2.addColorStop(1,'rgba(250,204,21,0)');
  ctx.fillStyle=g2;ctx.beginPath();ctx.arc(st.x,st.y-6,52,0,7);ctx.fill();
  ctx.fillStyle='#4a5866';ctx.beginPath();ctx.arc(st.x,st.y-2,22,Math.PI,0);ctx.fill();
  ctx.fillStyle='#2e3844';ctx.beginPath();ctx.arc(st.x,st.y-2,15,Math.PI,0);ctx.fill();
  for(let s2=0;s2<4;s2++){
    const w=30-s2*6, y=st.y+14-s2*7;
    ctx.fillStyle=s2%2?'#6b7a8c':'#556471';ctx.fillRect(st.x-w/2,y,w,7);
    ctx.fillStyle='rgba(255,255,255,.18)';ctx.fillRect(st.x-w/2,y,w,2);
  }
  ctx.fillStyle='#3d4753';ctx.fillRect(st.x-24,st.y-8,5,26);ctx.fillRect(st.x+19,st.y-8,5,26);
  ctx.fillStyle='#facc15';ctx.fillRect(st.x-24,st.y-10,5,3);ctx.fillRect(st.x+19,st.y-10,5,3);
  ctx.save();ctx.shadowColor='#facc15';ctx.shadowBlur=clearedNow?14:6;ctx.fillStyle='#fde68a';ctx.beginPath();ctx.arc(st.x,st.y-26,3.5,0,7);ctx.fill();ctx.restore();
  ctx.font='bold 12px sans-serif';ctx.textAlign='center';
  ctx.strokeStyle='rgba(0,0,0,.9)';ctx.lineWidth=3;ctx.strokeText('Subir ↑',st.x,st.y-34);
  ctx.fillStyle='#facc15';ctx.fillText('Subir ↑',st.x,st.y-34);
}

function draw(){
 const w=cv.width,h=cv.height;ctx.setTransform(devicePixelRatio,0,0,devicePixelRatio,0,0);
 ctx.imageSmoothingEnabled=false; // sprites nítidos, sem borrar
 const W=cv.clientWidth,H=cv.clientHeight, t=Date.now()/1000;
 ctx.fillStyle='#000';ctx.fillRect(0,0,W,H);
 const fl=hero.location==='city'?0:(isMestres()?mestresFloor():hero.floor);
 // Zoom FIXO 0.56x em todos os lugares (cidade, torre e Ancestral): a rua e as
 // lajes têm o mesmo tamanho em todo lugar, como no andar da torre. Não muda
 // de zoom ao trocar de mapa.
 // CIDADE: o mapa preenche a tela toda — sem faixa preta em cima nem embaixo.
 // O mundo da cidade tem 1200x720, mas a tela do celular em pé é muito mais alta:
 // por isso o chão de grama continua além do mundo (campo aberto) e a câmera
 // centraliza no herói, em vez de travar no canto e deixar o resto preto.
 const ZOOM=0.56;
 cam.zoom=ZOOM;
 const VW=W/cam.zoom, VH=H/cam.zoom;
 if(hero.location==='city'||hero.location==='luar'){
   let nx=hero.x-VW/2, ny=hero.y-VH/2;
   if(VW>=CITY_W)nx=(CITY_W-VW)/2; else nx=Math.max(-120,Math.min(CITY_W-VW+120,nx));
   if(VH>=CITY_H)ny=(CITY_H-VH)/2; else ny=Math.max(-120,Math.min(CITY_H-VH+120,ny));
   cam.x=nx; cam.y=ny;
 } else {
   cam.x=Math.max(0,Math.min(800-VW,hero.x-VW/2));
   cam.y=Math.max(0,Math.min(480-VH,hero.y-VH/2));
 }
 ctx.save();ctx.scale(cam.zoom,cam.zoom);ctx.translate(-cam.x,-cam.y);
 // --- chão: lajes de pedra com muita variação por andar (tom muda a cada 10 andares) ---
 const band=Math.floor(fl/10)%4;
 // Chão de pedra azul-acinzentada, como no print da torre do Muse (Andar 43):
 // lajes de pedra fria, juntas escuras, cristais e tochas com luz.
 const palettes=[['#3a4756','#414e5e','#333d4a','#485665'],['#37424f','#3e4a58','#2f3844','#435061'],['#3d4a5a','#455263','#35404d','#4b5a6b'],['#323e4c','#39465a','#2b3440','#404e5e']];
 const pal=isMestres()?['#2e1a3a','#351f42','#3d2348','#422a52']:hero.location==='city'?['#3a7d44','#41874a','#35703d','#4a8f52']:palettes[band];
 // Na cidade, o chão cobre também a área visível fora do mundo 1200x720
 // (campo aberto), para a tela do celular em pé não ficar com faixa preta.
 const cityMode=hero.location==='city'||hero.location==='luar';
 const tx0=cityMode?Math.max(-8,Math.floor(cam.x/40)):0;
 const tx1=cityMode?Math.min(38,Math.ceil((cam.x+W/cam.zoom)/40)):20;
 const ty0=cityMode?Math.max(-10,Math.floor(cam.y/40)):0;
 const ty1=cityMode?Math.min(28,Math.ceil((cam.y+H/cam.zoom)/40)):12;
 // Ordenação por Y (profundidade): tudo que é alto — parede, casa, árvore,
 // NPC, monstro, jogador — entra numa lista com a base (o pé) em Y e é
 // desenhado do menor Y para o maior. Quem está mais ao sul (Y maior) é
 // desenhado por cima: o herói some ATRÁS da parede quando passa por trás
 // dela e fica NA FRENTE quando passa na frente dela. A colisão não muda.
 const layers=[];const addL=(y,fn)=>layers.push({y,fn});
 for(let ty=ty0;ty<ty1;ty++)for(let tx=tx0;tx<tx1;tx++){
   const v=tileShade(tx,ty,fl);
   // Parede do LABIRINTO deste andar (seed por andar — sempre o mesmo).
   // Antes era parede aleatória só de enfeite e o herói atravessava.
   const wall=!cityMode&&mazeWallAt(tx,ty);
   const hv=hash2(tx*11+fl,ty*7);
   if(wall){
     // Base escura no chão: o bloco LEVANTADO da parede é desenhado depois,
     // na ordenação por Y, para poder esconder o herói quando ele passa atrás.
     ctx.fillStyle='#141a21';ctx.fillRect(tx*40,ty*40,40,40);
     continue;
   }
   if(hero.location==='luar'){
     // Cidade Luar: céu azul com nuvens — chão claro de céu, sem grama.
     ctx.fillStyle=((tx+ty)%2)?'#8fc0f0':'#7fb2e8';ctx.fillRect(tx*40,ty*40,40,40);
     if(hash2(tx*13+fl,ty*17)>.8){ctx.fillStyle='rgba(255,255,255,.85)';ctx.beginPath();ctx.ellipse(tx*40+20,ty*40+20,12,6,0,0,7);ctx.fill()}
     continue;
   }
   if(hero.location==='city'){
     // cidade: SO o tile de grama verde liso do Magno (1o tile da 3a linha da folha nova).
     // Sem rua de terra, sem praca, sem lago — so grama, arvores e cerca.
     if(!drawNatureGrass(tx,ty)){ctx.fillStyle=pal[Math.floor(v*4)%4];ctx.fillRect(tx*40,ty*40,40,40)}
     continue; // sem manchas/rachaduras/runas por cima da grama da cidade
   } else {
     ctx.fillStyle=pal[Math.floor(v*4)%4];
     ctx.fillRect(tx*40,ty*40,40,40);
   }
   // Chão SEM grade: sem contorno de laje, sem luz/sombra por laje — o chão
   // fica liso, sem quadrados nem linhas, na torre e na cidade.
   // manchas, pedrinhas e brilho
   for(let sp=0;sp<4;sp++){const hx=hash2(tx*31+sp*7,ty*17+fl*3+sp);ctx.fillStyle=hx>.55?'rgba(255,255,255,.12)':'rgba(0,0,0,.20)';ctx.fillRect(tx*40+4+hx*32,ty*40+4+hash2(tx*7+sp,ty*23)*32,2.5,2.5)}
   if(hv>.86){ctx.fillStyle='rgba(255,255,255,.18)';ctx.beginPath();ctx.arc(tx*40+10+hv*20,ty*40+12,2,0,7);ctx.arc(tx*40+26,ty*40+28,1.6,0,7);ctx.fill()}
   if(hash2(tx*19+fl,ty*29)>.74){ctx.strokeStyle='rgba(0,0,0,.5)';ctx.lineWidth=1.3;ctx.beginPath();ctx.moveTo(tx*40+8,ty*40+6);ctx.lineTo(tx*40+18,ty*40+18);ctx.lineTo(tx*40+14,ty*40+30);ctx.stroke();ctx.beginPath();ctx.moveTo(tx*40+18,ty*40+18);ctx.lineTo(tx*40+28,ty*40+12);ctx.stroke()}
   if(hash2(tx*23,ty*31+fl)>.84){ctx.fillStyle='rgba(34,197,94,.28)';ctx.beginPath();ctx.arc(tx*40+30,ty*40+30,8,0,7);ctx.fill();ctx.fillStyle='rgba(34,197,94,.35)';ctx.beginPath();ctx.arc(tx*40+24,ty*40+26,4,0,7);ctx.fill()}
   if(v>.45&&v<.85){ctx.save();ctx.globalAlpha=.8;ctx.strokeStyle='rgba(167,139,250,.65)';ctx.lineWidth=1.6;ctx.beginPath();ctx.arc(tx*40+20,ty*40+20,7,0,7);ctx.stroke();ctx.beginPath();ctx.moveTo(tx*40+13,ty*40+20);ctx.lineTo(tx*40+27,ty*40+20);ctx.moveTo(tx*40+20,ty*40+13);ctx.lineTo(tx*40+20,ty*40+27);ctx.stroke();ctx.restore()}
   if(hash2(tx*13,ty*17+fl)>.80){ctx.strokeStyle='#4ade80';ctx.lineWidth=1.6;for(let g=-1;g<=1;g++){ctx.beginPath();ctx.moveTo(tx*40+14+g*7,ty*40+34);ctx.lineTo(tx*40+14+g*7,ty*40+24);ctx.stroke()}}
   // runa brilhante rara no chão (1 em ~40 lajes)
   if(hash2(tx*41+fl*3,ty*37)>.965){ctx.save();ctx.shadowColor='#c084fc';ctx.shadowBlur=10;ctx.strokeStyle='#e9d5ff';ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(tx*40+20,ty*40+10);ctx.lineTo(tx*40+28,ty*40+30);ctx.lineTo(tx*40+12,ty*40+30);ctx.closePath();ctx.stroke();ctx.restore()}
   // decorações do mapa: cristal brilhante e cogumelo na torre; flores e arbusto na cidade
   if(hero.location!=='city'&&hero.location!=='luar'){
     if(hash2(tx*53+fl,ty*47)>.93){ctx.save();ctx.shadowColor='#22d3ee';ctx.shadowBlur=10;ctx.fillStyle='#67e8f9';ctx.beginPath();ctx.moveTo(tx*40+20,ty*40+8);ctx.lineTo(tx*40+28,ty*40+26);ctx.lineTo(tx*40+12,ty*40+26);ctx.closePath();ctx.fill();ctx.fillStyle='#e0f2fe';ctx.beginPath();ctx.moveTo(tx*40+20,ty*40+12);ctx.lineTo(tx*40+24,ty*40+24);ctx.lineTo(tx*40+16,ty*40+24);ctx.closePath();ctx.fill();ctx.restore()}
     else if(hash2(tx*59,ty*61+fl)>.92){ctx.fillStyle='#e5e7eb';ctx.fillRect(tx*40+18,ty*40+24,4,10);ctx.fillStyle='#dc2626';ctx.beginPath();ctx.arc(tx*40+20,ty*40+24,9,Math.PI,0);ctx.fill();ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(tx*40+16,ty*40+20,2,0,7);ctx.arc(tx*40+24,ty*40+22,1.6,0,7);ctx.fill()}
   } else if(hero.location==='city') {
     if(hash2(tx*37+fl,ty*41)>.82){const fx=tx*40+12,fy=ty*40+14;ctx.fillStyle='#f472b6';ctx.beginPath();ctx.arc(fx,fy,2.4,0,7);ctx.fill();ctx.fillStyle='#facc15';ctx.beginPath();ctx.arc(fx+12,fy+8,2.4,0,7);ctx.fill();ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(fx+22,fy+2,2.2,0,7);ctx.fill();ctx.strokeStyle='#16a34a';ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(fx,fy+2);ctx.lineTo(fx,fy+8);ctx.moveTo(fx+12,fy+10);ctx.lineTo(fx+12,fy+16);ctx.stroke()}
     else if(hash2(tx*43,ty*47+fl)>.93){ctx.fillStyle='#15803d';ctx.beginPath();ctx.arc(tx*40+14,ty*40+26,9,0,7);ctx.arc(tx*40+26,ty*40+28,8,0,7);ctx.fill();ctx.fillStyle='#22c55e';ctx.beginPath();ctx.arc(tx*40+18,ty*40+22,6,0,7);ctx.arc(tx*40+28,ty*40+24,5,0,7);ctx.fill()}
   }
 }
 // --- campo ao redor da cidade (fora do mundo 1200x720): SO arvores animadas ---
 // (lago, ponte e cachoeira foram removidos da cidade a pedido do Magno)
 if(hero.location==='city'){
   const vx0=Math.floor(cam.x/40), vx1=Math.ceil((cam.x+W/cam.zoom)/40);
   const vy0=Math.floor(cam.y/40), vy1=Math.ceil((cam.y+H/cam.zoom)/40);
   for(let ty=vy0;ty<vy1;ty++)for(let tx=vx0;tx<vx1;tx++){
     if(tx>=0&&tx<30&&ty>=0&&ty<18)continue; // dentro da cidade já tem conteúdo
     const h1=hash2(tx*31+7,ty*17+3), h2=hash2(tx*17,ty*29+11);
     const cx=tx*40+20, cy=ty*40+20;
     if(h1>.94)addL(cy+30,()=>drawTreeSprite(h2>.5?1:0,Math.floor(t*2.5)%6,cx,cy+30));
   }
 }
 // --- bordas do mapa: laterais e topo no chão; a borda de BAIXO entra na
 // ordenação por Y (parede na frente do herói quando ele está atrás dela). ---
 if(hero.location!=='city'&&hero.location!=='luar'){
 ctx.fillStyle='#2e3844';ctx.fillRect(0,0,800,16);ctx.fillRect(0,0,16,480);ctx.fillRect(784,0,16,480);
 ctx.fillStyle='#4a5866';for(let x=0;x<800;x+=40){ctx.fillRect(x+4,0,24,8)}
 ctx.fillStyle='#6b7a8c';for(let x=0;x<800;x+=40){ctx.fillRect(x+4,0,24,2)}
 ctx.strokeStyle='#120b26';ctx.lineWidth=1;
 for(let x=0;x<800;x+=28){ctx.strokeRect(x+0.5,0.5,27,15)}
 for(let y=0;y<480;y+=28){ctx.strokeRect(0.5,y+0.5,15,27);ctx.strokeRect(784.5,y+14.5,15,27)}
 ctx.fillStyle='#556471';for(let x=0;x<800;x+=28){ctx.fillRect(x+1,3,25,3)}
 for(const [cx,cy] of [[8,8],[792,8],[8,472],[792,472]]){ctx.fillStyle='#3d2f66';ctx.beginPath();ctx.arc(cx,cy,13,0,7);ctx.fill();ctx.fillStyle='#5b4a8a';ctx.beginPath();ctx.arc(cx,cy,9,0,7);ctx.fill();ctx.fillStyle='#2a2145';ctx.beginPath();ctx.arc(cx,cy,4,0,7);ctx.fill()}
 ctx.strokeStyle='rgba(255,255,255,.14)';ctx.beginPath();ctx.moveTo(0,16.5);ctx.lineTo(800,16.5);ctx.stroke();
 addL(480,()=>{ctx.fillStyle='#2e3844';ctx.fillRect(0,464,800,16);ctx.fillStyle='#4a5866';for(let x=0;x<800;x+=40){ctx.fillRect(x+4,472,24,8)}ctx.fillStyle='#6b7a8c';for(let x=0;x<800;x+=40){ctx.fillRect(x+4,472,24,2)}ctx.strokeStyle='#120b26';ctx.lineWidth=1;for(let x=0;x<800;x+=28){ctx.strokeRect(x+14.5,464.5,27,15)}ctx.fillStyle='#556471';for(let x=0;x<800;x+=28){ctx.fillRect(x+15,467,25,3)}});
 } else if(hero.location==='city') {
   // cidade: só uma cerquinha baixa de pedra na borda — sem parede de labirinto
   ctx.fillStyle='#5d4a2f';ctx.fillRect(0,0,CITY_W,10);ctx.fillRect(0,CITY_H-10,CITY_W,10);ctx.fillRect(0,0,10,CITY_H);ctx.fillRect(CITY_W-10,0,10,CITY_H);
   ctx.fillStyle='#8a6d43';for(let x=0;x<CITY_W;x+=40){ctx.fillRect(x+4,0,20,4);ctx.fillRect(x+4,CITY_H-4,20,4)}
 }
 // --- cidade MMORPG top-down: tudo que é alto entra na ordenação por Y ---
 if(hero.location==='city'){
   // Rio entrando na cidade pelo oeste, lago no canto e pássaros voando.
   ctx.fillStyle='#3b82f6';ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(46,0);ctx.lineTo(60,300);ctx.lineTo(120,520);ctx.lineTo(180,600);ctx.lineTo(120,640);ctx.lineTo(40,560);ctx.lineTo(20,300);ctx.closePath();ctx.fill();
   ctx.fillStyle='rgba(255,255,255,.35)';ctx.beginPath();ctx.moveTo(46,0);ctx.lineTo(52,0);ctx.lineTo(66,300);ctx.lineTo(126,520);ctx.lineTo(186,600);ctx.lineTo(180,606);ctx.lineTo(120,526);ctx.lineTo(60,306);ctx.closePath();ctx.fill();
   ctx.fillStyle='#3b82f6';ctx.beginPath();ctx.ellipse(880,650,90,32,0,0,7);ctx.fill();
   ctx.fillStyle='rgba(255,255,255,.25)';ctx.beginPath();ctx.ellipse(880,644,70,20,0,0,7);ctx.fill();
   ctx.strokeStyle='#16a34a';ctx.lineWidth=2;for(const [rx,ry] of [[800,622],[960,626],[820,676]]){ctx.beginPath();ctx.moveTo(rx,ry);ctx.lineTo(rx,ry-14);ctx.moveTo(rx+5,ry);ctx.lineTo(rx+5,ry-11);ctx.stroke()}
   for(let bi=0;bi<3;bi++){const bx=((t*26+bi*430)%1350)-80, by=80+bi*46+Math.sin(t*2+bi*2)*10;ctx.strokeStyle='#1f2937';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(bx-9,by);ctx.quadraticCurveTo(bx-3,by-6,bx,by);ctx.quadraticCurveTo(bx+3,by-6,bx+9,by);ctx.stroke()}
   // placas das lojas (texto no chão, não precisa de profundidade)
   ctx.fillStyle='#f5c542';ctx.font='bold 11px sans-serif';ctx.textAlign='center';
   ctx.fillText('🛍 Loja da Marta',170,470);ctx.fillText('🔨 Forja do Borin',1030,470);
   // TORRE DOS MIL ANDARES no centro da cidade: torre real, alta e larga,
   // com o nome "Torre" grande no meio, pulsando e brilhante. Encostar nela
   // abre o painel de andares.
   addL(332,()=>drawCityTower());
   // Torre dos Recursos no oeste da praça (fim da rua da praça).
   addL(400,()=>drawResourceTower());
   // Baú da cidade na praça (guardar itens, 30 espaços).
   addL(512,()=>drawStorageChest());
   // (A fonte da praça central foi removida a pedido do Magno — o centro
   // da cidade fica livre, só grama.)
   // casas com telhado, porta e janela acesa — 6 casas espalhadas pela cidade grande, sem fechar caminho
   const houses=[[90,90,'#7f1d1d'],[1010,90,'#1e40af'],[90,330,'#92400e'],[1010,330,'#065f46'],[90,560,'#7c2d12'],[1010,560,'#581c87']];
   for(const [hx,hy,roof] of houses)addL(hy+58,()=>drawHouse(hx,hy,roof));
   // barracas do mercado na praça
   for(const sx of [480,720])addL(230,()=>drawStall(sx));
   // árvores da folha do Magno: 8 árvores espalhadas pela cidade grande, animadas.
   // linha 0 = folhas caindo, linha 1 = pássaro azul voando.
   const trees=[[150,200,0],[260,110,1],[900,110,0],[1050,200,1],[200,430,0],[1050,430,1],[450,600,0],[750,600,1]];
   const treeFrame=Math.floor(t*2.5)%6;
   for(const [tx2,ty2,trow] of trees)addL(ty2,()=>{if(!drawTreeSprite(trow,treeFrame,tx2,ty2)){ctx.fillStyle='#5b4636';ctx.fillRect(tx2-3,ty2,6,14);ctx.fillStyle='#166534';ctx.beginPath();ctx.arc(tx2,ty2-6,16,0,7);ctx.fill();ctx.fillStyle='#22c55e';ctx.beginPath();ctx.arc(tx2-6,ty2-12,9,0,7);ctx.arc(tx2+7,ty2-10,7,0,7);ctx.fill()}});
   // cerca de madeira da folha nova do Magno ao redor da cidade (só grama, árvores e cerca)
   // em cima e embaixo na horizontal (pulando o teletransportador no topo) — entra na ordenação por Y
   for(let fx=40;fx<CITY_W-20;fx+=80){if(fx<530||fx>670)addL(37,()=>drawNatureFence(fx,22,80));addL(CITY_H-7,()=>drawNatureFence(fx,CITY_H-22,80))}
   // laterais na vertical (na borda, sem profundidade relevante)
   for(let fy=60;fy<CITY_H-40;fy+=80){const fi=tileImgs.natureFence;if(fi){ctx.save();ctx.translate(22,fy);ctx.rotate(Math.PI/2);ctx.drawImage(fi,-40,-15,80,31);ctx.restore();ctx.save();ctx.translate(CITY_W-22,fy);ctx.rotate(Math.PI/2);ctx.drawImage(fi,-40,-15,80,31);ctx.restore()}}
   // postes de luz (lanterna da folha) ao longo das ruas
   for(const [lx,ly] of [[540,180],[660,180],[540,540],[660,540],[300,360],[900,360]]){
     addL(ly+8,()=>{drawObj('lantern',lx,ly+8,40);ctx.save();ctx.shadowColor='#fde68a';ctx.shadowBlur=12;ctx.fillStyle='#fde68a';ctx.beginPath();ctx.arc(lx,ly-4,5,0,7);ctx.fill();ctx.restore()});
   }
   for(const n of NPCS)addL(n.y+14,()=>drawNPC(n));
   for(const c of CITIZENS)addL(c.y+12,()=>drawCitizen(c));
 }
 // --- 🌙 Cidade Luar (andar 100): céu azul com nuvens, sem monstros, sem bordas escuras ---
 if(hero.location==='luar'){
   // nuvens flutuando no céu
   for(let i=0;i<7;i++){const cx=((t*12+i*173)%1400)-100, cy=60+((i*97)%420);ctx.fillStyle='rgba(255,255,255,.9)';ctx.beginPath();ctx.ellipse(cx,cy,46,16,0,0,7);ctx.ellipse(cx+30,cy+6,30,11,0,0,7);ctx.ellipse(cx-32,cy+6,28,10,0,0,7);ctx.fill()}
   for(const n of LUAR_NPCS)addL(n.y+14,()=>drawNPC(n));
   // portais: Descer (oeste) e Subir (leste)
   addL(652,()=>drawLuarPortal(300,640,'⬇ Descer andar'));
   addL(652,()=>drawLuarPortal(900,640,'⬆ Subir andar'));
 }
 // --- tochas com chama tremeluzente + brasas subindo ---
 // Na cidade grande as tochas ficam espalhadas (3 colunas x 3 linhas); na torre, nas bordas do labirinto.
 for(const tx of (hero.location==='city'?[60,600,1140]:[60,740]))for(const ty of (hero.location==='city'?[80,360,640]:[60,240,420]))addL((Math.floor(ty/40)+1)*40+1,()=>{
   const tg=ctx.createRadialGradient(tx,ty-4,2,tx,ty-4,44);tg.addColorStop(0,'rgba(255,190,90,.32)');tg.addColorStop(1,'rgba(255,190,90,0)');ctx.fillStyle=tg;ctx.beginPath();ctx.arc(tx,ty-4,44,0,7);ctx.fill();
   ctx.fillStyle='#3a2a1a';ctx.beginPath();ctx.arc(tx,ty+12,7,0,7);ctx.fill();
   ctx.fillStyle='#4a2c14';ctx.fillRect(tx-5,ty+10,10,4);
   const f=6+Math.sin(t*7+tx+ty)*2;
   ctx.fillStyle='#78350f';ctx.fillRect(tx-2,ty,4,12);
   ctx.fillStyle='#7c2d12';ctx.beginPath();ctx.arc(tx,ty+2,5,0,7);ctx.fill();
   ctx.save();ctx.shadowColor='#f97316';ctx.shadowBlur=12;ctx.fillStyle='#c084fc';ctx.beginPath();ctx.arc(tx,ty-4,f,0,7);ctx.fill();ctx.restore();
   ctx.fillStyle='#f97316';ctx.beginPath();ctx.arc(tx,ty-2,f*.7,0,7);ctx.fill();
   ctx.fillStyle='#fde68a';ctx.beginPath();ctx.arc(tx,ty-3,f*.45,0,7);ctx.fill();
   // brasas
   for(let e=0;e<3;e++){const ey=ty-10-((t*18+e*13+tx)%26);ctx.fillStyle='rgba(251,191,36,'+(0.9-(ty-10-ey)/26)+')';ctx.fillRect(tx-4+e*4,ey,1.8,1.8)}
 });
 // --- escada, paredes, baús, monstros, pet, jogadores e herói entram na ordenação por Y ---
 if(hero.location!=='city'&&hero.location!=='luar'){
   const st=stairsPos();
   if(st)addL(st.y+14,()=>drawStairs(st));
   // paredes do labirinto: base (pé) em (ty+1)*40 — a parede esconde quem
   // está atrás dela (ao norte) e fica atrás de quem está na frente (ao sul)
   for(let ty=0;ty<12;ty++)for(let tx=0;tx<20;tx++){if(mazeWallAt(tx,ty))addL((ty+1)*40+4,()=>drawMazeWallTile(tx,ty,fl))}
 }
 // --- baús ---
 for(const c of chests)addL(c.y+10,()=>drawChestSprite(c));
 // --- monstros ---
 for(const m of monsters){if(m.hp<=0)continue;addL(m.y+12,()=>drawMonsterSprite(m))}
 // --- pet ---
 addL(hero.y+25,()=>drawPetSprite(hero.x-26,hero.y+18));
 // --- outros jogadores ---
 for(const p of Object.values(players)){addL(p.y+13,()=>{drawHeroSprite(p.x,p.y,p.className,CHAR_SCALE,false,{dir:p._dir||'down',moving:p._moving&&Date.now()-(p._lastMove||0)<400,atkStart:0,deadStart:0,wing:p.wing});ctx.fillStyle='#fff';ctx.font='bold 11px sans-serif';ctx.textAlign='center';ctx.fillText((p.displayName||p.username)+' Nv '+p.level,p.x,p.y+heroLabelOffsetY(p.className,CHAR_SCALE))})}
 // --- herói --- só ele ainda menor (HERO_SCALE 0,88x); monstros, NPCs e Boss continuam no padrão.
 const heroScale=HERO_SCALE, heroLabelY=hero.y+heroLabelOffsetY(hero.className,heroScale); // nome fixo acima da cabeça: Arqueiro y-66, Guerreiro y-52, canvas y-44 — a cabeça nunca toca no nome
 addL(hero.y+13,()=>{drawHeroSprite(hero.x,hero.y,hero.className,heroScale,true,{dir:heroDir,moving:heroMoving,atkStart:heroAtkStart,deadStart:heroDeadStart,wing:hero.wing});
 // Flash vermelho quando o monstro acerta o herói (300 ms).
 if(Date.now()-heroHitFlash<350){ctx.save();ctx.globalAlpha=0.45*(1-(Date.now()-heroHitFlash)/350);ctx.fillStyle='#ef4444';ctx.beginPath();ctx.arc(hero.x,hero.y,26,0,7);ctx.fill();ctx.restore()}ctx.font='bold 12px sans-serif';ctx.textAlign='center';ctx.strokeStyle='rgba(0,0,0,.9)';ctx.lineWidth=3;
 const _vt=vipTierName(vipInfo().tier);
 const _nc=_vt==='Ouro'?'#facc15':_vt==='Esmeralda'?'#34d399':'#f5c542';
 const _tt=equippedTitleName();
 if(_tt){ctx.save();ctx.globalAlpha=.7+.3*Math.sin(Date.now()/300);ctx.font='bold 11px sans-serif';ctx.strokeText('✦ '+_tt+' ✦',hero.x,heroLabelY-16);ctx.fillStyle='#fde68a';ctx.fillText('✦ '+_tt+' ✦',hero.x,heroLabelY-16);ctx.restore()}
 ctx.strokeText(hero.username+' · Nv '+hero.level,hero.x,heroLabelY);ctx.fillStyle=_nc;ctx.fillText(hero.username+' · Nv '+hero.level,hero.x,heroLabelY)});
 // Desenha tudo na ordem da profundidade: quem está mais ao sul por cima.
 layers.sort((a,b)=>a.y-b.y);
 for(const L of layers)L.fn();
 // --- névoa preta SÓ na torre: cada laje só clareia para sempre onde o herói passou ---
 // A cidade NUNCA tem névoa: fica sempre aberta e clara, normal.
 // Na torre, a laje clareada nunca escurece de novo: a chave é por andar
 // (tower:N / mestres:N) e fica salva em localStorage para sempre, mesmo
 // saindo do andar, voltando à cidade ou recarregando a página.
 if(hero.location!=='city'&&hero.location!=='luar'){
 const locKey=hero.location+':'+fl+':';
 for(let ty=0;ty<12;ty++)for(let tx=0;tx<20;tx++){
   const key=locKey+tx+','+ty;
   const d=Math.hypot(tx*40+20-hero.x,ty*40+20-hero.y);
   if(!cleared.has(key)&&d>120){ctx.fillStyle='rgba(0,0,0,0.96)';ctx.fillRect(tx*40,ty*40,40,40)}
   else if(!cleared.has(key)){ctx.fillStyle='rgba(0,0,0,'+(0.55*(d/120))+')';ctx.fillRect(tx*40,ty*40,40,40)}
 }
 }
 // luz tremeluzente ao redor do herói (só na torre, onde há névoa)
 if(hero.location!=='city'&&hero.location!=='luar'){
 const lg=ctx.createRadialGradient(hero.x,hero.y,20,hero.x,hero.y,120+Math.sin(t*3)*6);
 lg.addColorStop(0,'rgba(255,220,130,0.14)');lg.addColorStop(1,'rgba(255,220,130,0)');
 ctx.fillStyle=lg;ctx.beginPath();ctx.arc(hero.x,hero.y,126,0,7);ctx.fill();
 }
 for(const f of floaters){f.y-=0.4;f.life-=0.016;ctx.globalAlpha=Math.max(0,Math.min(1,f.life));ctx.fillStyle=f.color;ctx.font='bold 13px sans-serif';ctx.textAlign='center';ctx.strokeStyle='rgba(0,0,0,.9)';ctx.lineWidth=3;ctx.strokeText(f.text,f.x,f.y);ctx.fillText(f.text,f.x,f.y);ctx.globalAlpha=1}
 floaters=floaters.filter(f=>f.life>0);
 // Sangue do herói: pingos vermelhos caindo e sumindo.
 for(const b of blood){b.x+=b.vx;b.y+=b.vy;b.vy+=0.18;b.life-=0.03;ctx.globalAlpha=Math.max(0,b.life);ctx.fillStyle='#dc2626';ctx.beginPath();ctx.arc(b.x,b.y,2.2,0,7);ctx.fill();ctx.globalAlpha=1}
 blood=blood.filter(b=>b.life>0);
 ctx.restore();
}


// ===== API REST da versão antiga =====
async function apiCall(path, body){
  const r=await fetch(path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:body?JSON.stringify(body):undefined});
  let j={}; try{j=await r.json()}catch(e){}
  if(!r.ok){const err=new Error(j.error||('Erro '+r.status));err.status=r.status;throw err}
  return j;
}
function escHtml(s){return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}
// ===== VIP =====
function vipInfo(){
  const v=hero&&hero.vip;
  if(v&&typeof v==='object')return {tier:v.tier||v.type||null,expires:v.expiresAt||v.expires||v.until||null,days:(v.daysLeft!=null?v.daysLeft:null)};
  if(hero&&(hero.vipTier||hero.vipType))return {tier:hero.vipTier||hero.vipType,expires:hero.vipExpiresAt||hero.vipExpires||null,days:null};
  return {tier:null,expires:null,days:null};
}
function vipTierName(t){return (t==='ouro'||t==='Ouro')?'Ouro':(t==='esmeralda'||t==='Esmeralda')?'Esmeralda':null}
function renderVipBadge(){
  const b=document.getElementById('vipBadge');if(!b)return;
  const v=vipInfo();const tier=vipTierName(v.tier);
  b.style.display='flex';
  if(tier==='Ouro'){b.className='vip-badge vip-ouro';b.innerHTML='👑 VIP Ouro'}
  else if(tier==='Esmeralda'){b.className='vip-badge vip-esmeralda';b.innerHTML='👑 VIP Esmeralda'}
  else{b.className='vip-badge vip-none';b.innerHTML='👑 VIP'}
  const n=document.getElementById('hName');
  if(n){n.classList.remove('vip-name-ouro','vip-name-esmeralda');if(tier==='Ouro')n.classList.add('vip-name-ouro');else if(tier==='Esmeralda')n.classList.add('vip-name-esmeralda')}
}
function showMyVip(){
  const v=vipInfo();const tier=vipTierName(v.tier);
  const bonus=tier==='Ouro'?'+15% ouro · +25% XP · +35% drop':tier==='Esmeralda'?'+25% ouro · +45% XP · +50% drop':'Sem VIP ativo';
  const left=v.expires?('Expira em: '+new Date(v.expires).toLocaleDateString('pt-BR')):(v.days!=null?('Restam '+v.days+' dias'):'');
  openPanel('Meu VIP',`
   <div style="text-align:center;font-size:44px">👑</div>
   <p class="panel-intro" style="text-align:center"><b>${tier?'VIP '+tier:'Sem VIP'}</b><br>${bonus}<br>${left}</p>
   <button style="width:100%" onclick="openDiamondShop()">Ativar VIP no Shopping</button>`,{hideGold:true});
}
// ===== Loja de Diamante =====
const DIAMOND_PACKS=[{id:'d10',d:10,g:1500},{id:'d50',d:50,g:7000},{id:'d100',d:100,g:13000},{id:'d250',d:250,g:30000},{id:'d500',d:500,g:55000},{id:'d1000',d:1000,g:90000}];
const PIX_PACKS=[{id:'p100',d:100,brl:'R$ 9,90'},{id:'p350',d:350,brl:'R$ 29,90',tag:'Combo +16%'},{id:'p750',d:750,brl:'R$ 59,90'},{id:'p1500',d:1500,brl:'R$ 109,90'},{id:'p3000',d:3000,brl:'R$ 199,90'}];
function openDiamondShop(){
  const v=vipInfo();
  openPanel('Loja de Diamante',`
  <p class="panel-intro">Compre 💎 com ouro do jogo ou com Pix. Os diamantes compram as asas Míticas, o VIP e as ferramentas da Torre dos Recursos.</p>
  <h3 class="inv-sec">💎 Pacotes com ouro</h3>
  ${DIAMOND_PACKS.map(p=>`<div class="item"><span>💎 ${fmt(p.d)} diamantes</span><span>🪙 ${fmt(p.g)}</span><button onclick="buyDiamonds('${p.id}')">Comprar</button></div>`).join('')}
  <h3 class="inv-sec">👑 VIP</h3>
  <div class="item"><span>👑 VIP Ouro · 15 dias<br><small>+15% ouro · +25% XP · +35% drop</small></span><span>300 💎</span><button onclick="buyVip('ouro')">Comprar</button></div>
  <div class="item"><span>👑 VIP Esmeralda · 30 dias<br><small>+25% ouro · +45% XP · +50% drop</small></span><span>500 💎</span><button onclick="buyVip('esmeralda')">Comprar</button></div>
  <h3 class="inv-sec">🪓 Ferramentas</h3>
  <div class="item"><span>🪓 Machado Comum</span><span>10 💎</span><button onclick="buyTool('machado')">Comprar</button></div>
  <div class="item"><span>⛏️ Picareta Comum</span><span>10 💎</span><button onclick="buyTool('picareta')">Comprar</button></div>
  <h3 class="inv-sec">💎 Pacotes com Pix</h3>
  ${PIX_PACKS.map(p=>`<div class="item"><span>💎 ${fmt(p.d)} diamantes${p.tag?` <small>(${p.tag})</small>`:''}</span><span>${p.brl}</span><button onclick="openPixPayment('${p.id}',${p.d},'${p.brl}')">Comprar</button></div>`).join('')}
  <p class="panel-intro">Seu VIP atual: <b>${vipTierName(v.tier)?'VIP '+vipTierName(v.tier):'nenhum'}</b> — toque no ícone 👑 abaixo do HUD para ver o "Meu VIP".</p>`,{hideGold:true});
}
async function buyDiamonds(id){
  const p=DIAMOND_PACKS.find(x=>x.id===id);if(!p)return;
  try{const j=await apiCall('/api/shop/buy-diamonds',{packId:id});if(j.hero)hero=j.hero;renderHero();toast('💎 '+p.d+' diamantes comprados!');openDiamondShop();}
  catch(e){toast(e.message||'Não foi possível comprar.')}
}
async function buyVip(tier){
  try{const j=await apiCall('/api/shop/buy-vip',{tier});if(j.hero)hero=j.hero;renderHero();toast('VIP '+(tier==='ouro'?'Ouro':'Esmeralda')+' ativado!');showMyVip();}
  catch(e){toast(e.message||'Não foi possível ativar o VIP.')}
}
async function buyTool(tool){
  try{const j=await apiCall('/api/shop/buy-tool',{tool});if(j.hero)hero=j.hero;renderHero();toast((tool==='machado'?'Machado':'Picareta')+' Comum comprado!');showResources();}
  catch(e){toast(e.message||'Não foi possível comprar a ferramenta.')}
}
async function openPixPayment(id,d,brl){
  openPanel('💎 Pagamento Pix',`<p class="panel-intro">Pacote de <b>${fmt(d)} 💎 por ${brl}</b>. Pague o valor exato e toque em "Já paguei".</p><div id="pixBody"><p>Gerando o pagamento...</p></div>`,{hideGold:true});
  let j=null;
  try{j=await apiCall('/api/pix/create',{packId:id});}catch(e){j=null}
  const body=document.getElementById('pixBody');if(!body)return;
  window._pixId=(j&&j.id)||null;
  const paidBtn=`<button style="width:100%;margin-top:10px" onclick="sendPaidNotice(${d},'${brl}')">Já paguei — avisar o ADM no chat</button>`;
  if(j&&j.configured&&(j.qrCodeBase64||j.qrCode)){
    body.innerHTML=`${j.qrCodeBase64?`<div style="text-align:center"><img src="data:image/png;base64,${j.qrCodeBase64}" alt="QR Pix" style="width:200px;height:200px;background:#fff;border-radius:10px;padding:6px"></div>`:''}
    ${j.qrCode?`<p class="panel-intro">Copia e cola:</p><div style="display:flex;gap:6px"><input id="pixCode" readonly value="${String(j.qrCode).replace(/"/g,'&quot;')}"><button onclick="copyPixCode()">Copiar</button></div>`:''}
    ${j.expiresAt?`<p class="panel-intro">Válido até ${new Date(j.expiresAt).toLocaleString('pt-BR')}. Os diamantes entram sozinhos quando o pagamento aprovar.</p>`:''}${paidBtn}`;
  } else if(j&&j.manual&&(j.manual.qrImageUrl||j.manual.copyPaste)){
    body.innerHTML=`${j.manual.qrImageUrl?`<div style="text-align:center"><img src="${j.manual.qrImageUrl}" alt="QR Pix" style="width:200px;height:200px;background:#fff;border-radius:10px;padding:6px"></div>`:''}
    ${j.manual.receiver?`<p class="panel-intro">Recebedor: <b>${escHtml(j.manual.receiver)}</b></p>`:''}
    ${j.manual.copyPaste?`<p class="panel-intro">Copia e cola:</p><div style="display:flex;gap:6px"><input id="pixCode" readonly value="${String(j.manual.copyPaste).replace(/"/g,'&quot;')}"><button onclick="copyPixCode()">Copiar</button></div>`:''}${paidBtn}`;
  } else {
    body.innerHTML=`<p class="panel-intro">O Pix ainda não está configurado. Pague pelo Pix do ADM e toque em "Já paguei" — o ADM entrega os diamantes depois de confirmar o pagamento.</p>${paidBtn}`;
  }
}
function copyPixCode(){const i=document.getElementById('pixCode');if(!i)return;i.select();try{document.execCommand('copy')}catch(e){}toast('Código copiado.')}
async function sendPaidNotice(d,brl){
  try{if(window._pixId)await apiCall('/api/pix/paid-notify',{id:window._pixId});}
  catch(e){if(socket)socket.emit('chat',{text:'Já paguei o pacote de '+d+' 💎 ('+brl+') no Pix. Aguardo os diamantes!',channel:'global'})}
  window._pixId=null;
  closePanel();toast('Aviso enviado ao ADM. Ele entrega os diamantes depois de confirmar o pagamento.');
}
// ===== Asas via REST (fallback socket se a rota ainda não existir) =====
async function createWingRest(key,isMythic){
  try{
    const j=await apiCall(isMythic?'/api/wings/buy':'/api/wings/create',{key});
    if(j.hero)hero=j.hero;renderHero();
    toast(j.message||(isMythic?'Asa comprada!':'Asa criada!'));
    showWings();
  }catch(e){
    if(e.status===404&&socket){socket.emit('createWing',{key});return}
    toast(e.message||'Não foi possível criar a asa.');
  }
}
async function equipWingRest(key){
  try{const j=await apiCall('/api/wings/equip',{key});if(j.hero)hero=j.hero;renderHero();toast('Asa equipada!');showWings();}
  catch(e){if(e.status===404&&socket){socket.emit('equipWing',{key});return}toast(e.message||'Não foi possível equipar a asa.')}
}
// ===== Títulos =====
const TITLES_LIST=[[1,'Aprendiz da Torre'],[26,'Andarilho'],[51,'Explorador'],[76,'Caçador de Andares'],[101,'Guardião da Lua'],[126,'Sentinela da Torre'],[151,'Mestre de Espadas'],[176,'Arqueiro da Lua'],[201,'Mago do Abismo'],[226,'Lâmina Sombria'],[251,'Guardião Ancestral'],[276,'Senhor dos Andares'],[301,'Lenda Viva'],[326,'Herói da Torre'],[351,'Conquistador'],[376,'Desbravador'],[401,'Campeão da Lua'],[426,'Mestre da Torre'],[451,'Caçador de Dragões'],[476,'Lorde da Torre'],[501,'Semideus da Torre'],[526,'Protetor do Reino'],[551,'Mestre dos Runas'],[576,'Senhor da Forja'],[601,'Guardião do Zodíaco'],[626,'Mestre dos Pets'],[651,'Lenda da Lua'],[676,'Herói Ancestral'],[701,'Conquistador de Mundos'],[726,'Mestre Supremo'],[751,'Guardião Eterno'],[776,'Lorde Supremo'],[801,'Semideus Supremo'],[826,'Mestre dos Mestres'],[851,'Lenda Eterna'],[876,'Herói Supremo'],[901,'Deus da Torre'],[926,'Senhor dos Céus'],[951,'Mestre do Infinito'],[976,'Lenda dos Mil Andares']];
function equippedTitleName(){
  const c=hero.titleChoice||hero.equippedTitle;
  if(c==='none')return null;
  if(c&&c!=='auto')return c;
  return hero.title||null;
}
function showTitles(){
  const cur=equippedTitleName();
  const earned=TITLES_LIST.filter(([f])=>(hero.maxFloor||1)>=f);
  const locked=TITLES_LIST.filter(([f])=>(hero.maxFloor||1)<f);
  openPanel('🏅 Títulos',`
   <p class="panel-intro">Título atual: <b>${cur||'nenhum'}</b> — só o título brilha acima da sua cabeça, acima do nome.</p>
   <div class="tabs"><button onclick="equipTitle('auto')">Automático (sempre o maior)</button><button onclick="equipTitle('none')">Sem título</button></div>
   <h3 class="inv-sec">Conquistados</h3>
   ${earned.map(([f,t])=>`<div class="item"><span>✦ ${t} <small>(andar ${f})</small></span><button onclick="equipTitle('${t}')">Equipar</button></div>`).join('')||'<p class="panel-intro">Nenhum título ainda.</p>'}
   <h3 class="inv-sec">A conquistar</h3>
   ${locked.map(([f,t])=>`<div class="item"><span>🔒 ${t}</span><span>falta o andar ${f}</span></div>`).join('')}`,{hideGold:true});
}
async function equipTitle(t){
  try{const j=await apiCall('/api/titles/equip',{title:t});if(j.hero)hero=j.hero;else hero.titleChoice=t;renderHero();toast(t==='auto'?'Título automático.':t==='none'?'Sem título.':'Título equipado: '+t);showTitles();}
  catch(e){toast(e.message||'Não foi possível equipar o título.')}
}
// ===== Torre dos Recursos =====
const RES_ICONS={Madeira:'🪵',Pedra:'🪨',Ferro:'⛏️',Ouro:'🪙',Tronco:'🪵','Minério':'⛏️',Carvão:'⬛',Cristal:'💠',Diamante:'💎'};
function resIcon(n){return RES_ICONS[n]||'📦'}
function toolInfo(kind){const t=(hero.tools||{})[kind];const order=['Comum','Incomum','Raro','Épico','Lendário','Mítico'];if(!t)return{level:1,xp:0,nextXp:10,rarityIdx:0,owned:false,rarity:'Comum'};const level=Math.min(25,Math.floor((t.xp||0)/10)+1);return{level,xp:t.xp||0,nextXp:level*10,rarityIdx:Math.max(0,order.indexOf(t.rarity||'Comum')),owned:!!t.owned,rarity:t.rarity||'Comum'}}
function showResources(){
  const m=toolInfo('machado'), p=toolInfo('picareta');
  const res=hero.resources||{};
  const resRows=[];
  for(const [key,icon,label] of [['madeira','🪵','Madeira'],['minerio','⛏️','Minério']]){
    const r=res[key]||{};
    for(const rar of ['Comum','Incomum','Raro','Épico','Lendário','Mítico']){const q=r[rar]||0;if(q>0)resRows.push(`<div class="res-cell"><span class="ic">${icon}</span><b>${label} ${rar} ${fmt(q)}</b></div>`)}
  }
  const resHtml=resRows.length?resRows.join(''):'<p class="panel-intro">Nenhum recurso ainda — corte árvores e minere pedras na Torre dos Recursos.</p>';
  const hasAxe=!!(hero.tools&&hero.tools.machado&&hero.tools.machado.owned);
  const hasPick=!!(hero.tools&&hero.tools.picareta&&hero.tools.picareta.owned);
  openPanel('🪓 Recursos',`
   <p class="panel-intro">Corte árvores 🪓 e minere pedras ⛏️ na Torre dos Recursos, no oeste da praça. Cada corte/mineração dá 1 recurso + 1 XP da ferramenta. A porta do próximo andar só abre quando a ferramenta chega no nível certo.</p>
   <div class="tool-row"><span>🪓 Machado ${hasAxe?'':'🔒'}</span><span>Nv ${m.level}</span><span class="st-bar"><i style="width:${Math.min(100,100*(m.xp||0)/(m.nextXp||100))}%;background:#22c55e"></i></span>${!hasAxe?`<button onclick="buyTool('machado')">Comprar por 10 💎</button>`:''}</div>
   <div class="tool-row"><span>⛏️ Picareta ${hasPick?'':'🔒'}</span><span>Nv ${p.level}</span><span class="st-bar"><i style="width:${Math.min(100,100*(p.xp||0)/(p.nextXp||100))}%;background:#38bdf8"></i></span>${!hasPick?`<button onclick="buyTool('picareta')">Comprar por 10 💎</button>`:''}</div>
   <h3 class="inv-sec">Recursos</h3>
   <div class="res-grid">${resHtml}</div>
   <div class="res-soon">🎣 Pesca · Em breve</div>`,{hideGold:true});
}
// ===== Baú da cidade (30 espaços) =====
function storageCity(){return hero.location==='luar'?'luar':'central'}
function storageList(){return hero[storageCity()==='luar'?'storageLuar':'storageCentral']||[]}
function storageSet(list){if(storageCity()==='luar')hero.storageLuar=list;else hero.storageCentral=list}
async function showStorage(){
  const stored=storageList();
  const inv=hero.inventory||[];
  openPanel('📦 Baú da Cidade',`
   <p class="panel-intro">Baú da praça: 30 espaços, salvo no servidor. Guarde aqui o que não cabe na mochila.</p>
   <h3 class="inv-sec">Guardado (${stored.length}/30)</h3>
   ${stored.length?stored.map(it=>`<div class="item"><span>${itemIcon(it)} ${it.name} · ${it.rarity}</span><button onclick="withdrawItem('${it.id}')">Retirar</button></div>`).join(''):'<p class="panel-intro">Baú vazio.</p>'}
   <h3 class="inv-sec">Mochila — guardar</h3>
   ${inv.length?inv.map(it=>`<div class="item"><span>${itemIcon(it)} ${it.name} · ${it.rarity}</span><button onclick="depositItem('${it.id}')">Guardar</button></div>`).join(''):'<p class="panel-intro">Mochila vazia.</p>'}`,{hideGold:true});
}
async function depositItem(id){
  try{const j=await apiCall('/api/storage/deposit',{itemId:id,city:storageCity()});if(j.hero)hero=j.hero;if(j.storage)storageSet(j.storage);else{const it=(hero.inventory||[]).find(x=>x.id===id);if(it){hero.inventory=hero.inventory.filter(x=>x.id!==id);storageSet(storageList().concat([it]))}}renderHero();showStorage();}
  catch(e){toast(e.message||'Não foi possível guardar.')}
}
async function withdrawItem(id){
  try{const j=await apiCall('/api/storage/withdraw',{itemId:id,city:storageCity()});if(j.hero)hero=j.hero;if(j.storage)storageSet(j.storage);else{const it=storageList().find(x=>x.id===id);if(it){storageSet(storageList().filter(x=>x.id!==id));hero.inventory=hero.inventory||[];hero.inventory.push(it)}}renderHero();showStorage();}
  catch(e){toast(e.message||'Não foi possível retirar.')}
}
// ===== Chat: só o nome do herói, íconezinho VIP, ADM em vermelho =====
let chatChannel='global';
function setChatChannel(ch){chatChannel=ch;document.querySelectorAll('#chatTabs button').forEach(b=>b.classList.toggle('on',b.dataset.ch===ch));fetchChatHistory()}
async function fetchChatHistory(){
  try{const j=await apiCall('/api/chat/history?channel='+chatChannel);const msgs=j.messages||j.history||[];if(msgs.length){const l=document.getElementById('chatlog');l.innerHTML=msgs.map(m=>`<div>${chatNameHtml(m)}: ${escHtml(m.text||'')}</div>`).join('');l.scrollTop=9999;}}catch(e){}
}
function chatNameHtml(m){
  const from=m.from||m.name||'?';
  const vip=m.vipTier||m.vip||null;
  if(m.isAdmin)return `<b class="chat-adm">👑 ADM ${escHtml(from)}</b>`;
  if(vip==='ouro'||vip==='Ouro')return `<b class="chat-vip-ouro">◆ ${escHtml(from)}</b>`;
  if(vip==='esmeralda'||vip==='Esmeralda')return `<b class="chat-vip-esmeralda">◆ ${escHtml(from)}</b>`;
  return `<b>${escHtml(from)}</b>`;
}
function showSafira(){
  const jewels=(hero.materials&&hero.materials.joia)||0;
  openPanel('Safira 💠 Engaste de Joias',`<p class="panel-intro">Safira engasta joias nos seus itens. Suas joias: <b>🔷 ${jewels}</b>.</p><p class="panel-intro">Joias caem de monstros e Boss a partir do andar 70. O engaste é feito aqui com a Safira.</p>`,{hideGold:true});
}
// ===== Inventário: herói inteiro no canvas quadrado =====
function drawInvHero(){
  const cvs=document.getElementById('invHeroCanvas');if(!cvs||!hero)return;
  const c2=cvs.getContext('2d');
  c2.clearRect(0,0,480,480);
  c2.imageSmoothingEnabled=false;
  // plataforma dourada
  c2.save();c2.strokeStyle='rgba(245,197,66,.95)';c2.lineWidth=6;c2.shadowColor='#f5c542';c2.shadowBlur=26;
  c2.beginPath();c2.ellipse(240,352,150,26,0,0,7);c2.stroke();c2.restore();
  c2.fillStyle='rgba(245,197,66,.12)';c2.beginPath();c2.ellipse(240,352,150,26,0,0,7);c2.fill();
  const oldCtx=ctx;ctx=c2;
  try{
    // Enquadre com folga: escala 3.0 cabe o herói inteiro + asa gigante no quadrado 480.
    drawHeroSprite(240,300,hero.className,3.0,true,{dir:'down',moving:false,atkStart:0,deadStart:0,wing:hero.wing});
  }catch(e){}
  ctx=oldCtx;
}
// ===== Cidade: torre, recursos, baú, portais do Luar =====
function drawCityTower(){
  const pulse=0.75+0.25*Math.sin(Date.now()/350);
  const tx=600;
  const g=ctx.createRadialGradient(tx,240,10,tx,240,150);
  g.addColorStop(0,'rgba(250,204,21,'+(0.25*pulse)+')');g.addColorStop(1,'rgba(250,204,21,0)');
  ctx.fillStyle=g;ctx.beginPath();ctx.arc(tx,240,150,0,7);ctx.fill();
  ctx.fillStyle='#4a5866';ctx.fillRect(tx-55,150,110,180);
  ctx.fillStyle='#5b6b7d';ctx.fillRect(tx-55,150,110,26);
  ctx.fillStyle='#39465a';ctx.fillRect(tx-55,300,110,30);
  ctx.strokeStyle='#1e2733';ctx.lineWidth=2;
  for(let r=0;r<6;r++){ctx.beginPath();ctx.moveTo(tx-55,176+r*26);ctx.lineTo(tx+55,176+r*26);ctx.stroke()}
  for(let c=-1;c<=1;c++){ctx.beginPath();ctx.moveTo(tx+c*36,150);ctx.lineTo(tx+c*36,330);ctx.stroke()}
  ctx.fillStyle='#4a5866';for(let i=0;i<5;i++)ctx.fillRect(tx-55+i*22,132,16,20);
  ctx.fillStyle='#2a1c10';ctx.beginPath();ctx.arc(tx,330,16,Math.PI,0);ctx.fill();ctx.fillRect(tx-16,312,32,18);
  ctx.save();ctx.shadowColor='#facc15';ctx.shadowBlur=10;ctx.fillStyle='#fde68a';
  for(const wy of [200,240,280]){ctx.fillRect(tx-40,wy,10,14);ctx.fillRect(tx+30,wy,10,14)}
  ctx.restore();
  ctx.save();ctx.globalAlpha=0.65+0.35*pulse;ctx.shadowColor='#facc15';ctx.shadowBlur=18*pulse;
  ctx.font='900 34px Georgia,serif';ctx.textAlign='center';
  ctx.strokeStyle='rgba(0,0,0,.85)';ctx.lineWidth=5;ctx.strokeText('Torre',tx,258);
  ctx.fillStyle='#fff7cc';ctx.fillText('Torre',tx,258);ctx.restore();
}
function drawResourceTower(){
  const tx=300, ty=360;
  ctx.fillStyle='#5b4636';ctx.fillRect(tx-45,ty-10,90,50);
  ctx.fillStyle='#7c5a3a';ctx.fillRect(tx-45,ty-10,90,10);
  ctx.fillStyle='#92400e';ctx.beginPath();ctx.moveTo(tx-52,ty-8);ctx.lineTo(tx,ty-40);ctx.lineTo(tx+52,ty-8);ctx.closePath();ctx.fill();
  ctx.fillStyle='#3a2a1a';ctx.fillRect(tx-10,ty+18,20,22);
  ctx.fillStyle='#facc15';ctx.font='bold 13px sans-serif';ctx.textAlign='center';ctx.fillText('🪓⛏️',tx,ty-46);
  ctx.fillStyle='#fff';ctx.font='bold 11px sans-serif';ctx.fillText('Recursos',tx,ty+52);
}
function drawStorageChest(){
  const tx=600, ty=500;
  ctx.save();ctx.translate(tx,ty);
  ctx.fillStyle='rgba(0,0,0,.4)';ctx.beginPath();ctx.ellipse(0,10,16,4,0,0,7);ctx.fill();
  ctx.fillStyle='#92400e';rr(-15,-8,30,18,3);ctx.fill();
  ctx.fillStyle='#b45309';rr(-15,-8,30,8,3);ctx.fill();
  ctx.fillStyle='#facc15';ctx.fillRect(-2,-8,4,18);ctx.fillRect(-15,-1,30,3);
  ctx.fillStyle='#78350f';ctx.fillRect(-4,-2,8,6);
  ctx.fillStyle='#fde68a';ctx.font='bold 10px sans-serif';ctx.textAlign='center';ctx.fillText('Baú',0,22);
  ctx.restore();
}
function drawLuarPortal(x,y,label){
  const pulse=0.7+0.3*Math.sin(Date.now()/300);
  ctx.save();ctx.shadowColor='#60a5fa';ctx.shadowBlur=16*pulse;
  ctx.fillStyle='#93c5fd';ctx.beginPath();ctx.ellipse(x,y,26,34,0,0,7);ctx.fill();ctx.restore();
  ctx.fillStyle='#e0f2fe';ctx.beginPath();ctx.ellipse(x,y,16,24,0,0,7);ctx.fill();
  ctx.font='bold 13px sans-serif';ctx.textAlign='center';
  ctx.strokeStyle='rgba(0,0,0,.8)';ctx.lineWidth=3;ctx.strokeText(label,x,y+52);
  ctx.fillStyle='#fff';ctx.fillText(label,x,y+52);
}

function tokenUser(){try{let b=token.split('.')[0].replace(/-/g,'+').replace(/_/g,'/');while(b.length%4)b+='=';return decodeURIComponent(escape(atob(b)))||null}catch(e){return null}}
// SEMPRE LOGIN AO VOLTAR (versão antiga): o jogo nunca entra direto —
// toda vez que abre, cai na tela de login. O login/senha salvos
// ("Salvar login e senha") já vêm pré-preenchidos (loadSavedLogin).
showAuthView('login');
