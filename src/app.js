const el = id => document.getElementById(id);
const board = el('board'), ctx = board.getContext('2d');
const names = ['Мухомор', 'Сыроежка', 'Лисичка'];
const sprites = [...art, forestSrc].map(src => {const im = new Image(); im.src = src; return im;});
const g = newRound();
const size = board.width / COLS;
let muted = false, audioCtx, manualPause = false, vkHidden = false;
let betweenGames=false;
let previousFrame = 0, view = '', lastPhase = g.phase, frozen = false;
try { muted = safeLocal?.getItem('gribopad_muted') === '1'; } catch {}

function soundUI() {
  el('soundlabel').textContent = muted ? 'Звук выкл.' : 'Звук вкл.';
  el('soundmark').textContent = muted ? '×' : '♫';
  el('sound').ariaPressed = String(!muted);
  el('sound').setAttribute('aria-label', muted ? 'Включить звук' : 'Выключить звук');
}
function unlockAudio() {
  if (muted || frozen) return;
  try { audioCtx ??= new (window.AudioContext || window.webkitAudioContext)(); audioCtx.resume().catch(()=>{}); } catch {}
}
function chime(combo) {
  if (muted || frozen || audioCtx?.state !== 'running') return;
  [392, 494, 660].forEach((freq, i) => {
    const osc = audioCtx.createOscillator(), env = audioCtx.createGain();
    const t = audioCtx.currentTime + .067 * i;
    osc.type = 'triangle'; osc.frequency.setValueAtTime(freq * Math.min(1.7,1+.12*(combo-1)),t);
    env.gain.setValueAtTime(.001,t); env.gain.exponentialRampToValueAtTime(.075,t+.012);
    env.gain.exponentialRampToValueAtTime(.001,t+.15);
    osc.connect(env).connect(audioCtx.destination); osc.start(t); osc.stop(t+.16);
  });
}
function lifecycle() {
  frozen = document.hidden || vkHidden || betweenGames;
  previousFrame = 0;
  if (frozen) audioCtx?.suspend().catch(()=>{});
  else if (!muted) audioCtx?.resume().catch(()=>{});
}
document.addEventListener('visibilitychange', lifecycle);
window.vkBridge?.subscribe(e => {
  if (e.detail?.type === 'VKWebAppViewHide') vkHidden = true;
  else if (e.detail?.type === 'VKWebAppViewRestore') { vkHidden = false; if(isVK)theme.refresh(); }
  else return;
  lifecycle();
});
el('sound').onclick = () => {
  muted = !muted;
  try {safeLocal?.setItem('gribopad_muted',muted?'1':'0');}catch{}
  if (muted) audioCtx?.suspend().catch(()=>{}); else unlockAudio();
  soundUI();
};
function drawSprite(kind,x,y,scale=1,rotation=0,alpha=1) {
  const img=sprites[kind]; if (!img.naturalWidth) return;
  ctx.save(); ctx.globalAlpha=alpha; ctx.translate((x+.5)*size,(y+.5)*size);
  ctx.rotate(rotation); const side=Math.round(size*.85*scale);
  ctx.drawImage(img,-side/2,-side/2,side,side); ctx.restore();
}
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
function render(now) {
  ctx.imageSmoothingEnabled=false;
  ctx.fillStyle='#173433';ctx.fillRect(0,0,board.width,board.height);
  if (sprites[3].naturalWidth) ctx.drawImage(sprites[3],0,0,board.width,board.height);
  ctx.fillStyle='#e4efd610';
  for(let x=1;x<COLS;x++) ctx.fillRect(x*size,0,2,board.height);
  for(let y=1;y<ROWS;y++) ctx.fillRect(0,y*size,board.width,2);
  if (['ready','falling'].includes(g.phase)) {
    const {x,y,kind}=g.piece, land=landingRow(g);
    ctx.fillStyle='#dbe9b70a';ctx.fillRect(x*size,y*size,size,(land-y+1)*size);
    if (land>y) {
      drawSprite(kind,x,land,.86,0,.23);ctx.fillStyle='#cad7a866';
      ctx.fillRect((x+.23)*size,(land+.92)*size,.54*size,2);
    }
    if (g.guiding && g.phase === 'falling') {
      const left = OPENING_COLUMN * size, top = (ROWS - 2) * size;
      ctx.fillStyle = '#f6ce7450';ctx.fillRect(left,top,size,size);
      ctx.strokeStyle = '#ffe196';ctx.lineWidth = 4;
      ctx.strokeRect(left+3,top+3,size-6,size-6);
    }
    drawSprite(kind,x,y,1);
  }
  for(let y=0;y<ROWS;y++) for(let x=0;x<COLS;x++) {
    const kind=g.board[y][x]; if(kind===null) continue;
    const hit=g.phase==='popping' && g.hits.includes(y*COLS+x);
    if(!hit){drawSprite(kind,x,y);continue;}
    const t=g.clock/600;
    if (reducedMotion.matches) { drawSprite(kind,x,y,1,0,1-t);continue; }
    if(t<.65) {
      drawSprite(kind,x,y-.19*Math.sin(t/.65*Math.PI),1+.20*Math.sin(t/.65*Math.PI),
        .2*Math.sin(t*19),Math.min(1,(.65-t)*6));
    }
    if(t<.52) {
      // Two blinking eyes and a surprised little mouth, just before the pop.
      const fy=(y+.48-.19*Math.sin(t/.65*Math.PI))*size;
      ctx.fillStyle='#52342c';
      ctx.fillRect((x+.39)*size,fy,4,t>.3?2:5);ctx.fillRect((x+.56)*size,fy,4,t>.3?2:5);
      ctx.fillRect((x+.48)*size,fy+6,5,4);
    }
    if(t>.28) {
      const p=(t-.28)/.72;ctx.globalAlpha=1-p;
      for(let j=0;j<9;j++) {
        const a=j*Math.PI*2/9+x;
        ctx.fillStyle=['#ffd778','#f6eed1','#b1df98'][j%3];
        const px=(x+.5+Math.cos(a)*p*.72)*size, py=(y+.5+Math.sin(a)*p*.72-.23*p+.25*p*p)*size;
        ctx.fillRect(px,py,6*(1-p)+2,6*(1-p)+2);
      }
      ctx.globalAlpha=1;
    }
  }
}
function updateGuide() {
  const guide = el('guide');
  guide.hidden = !g.guiding || g.phase !== 'falling';
  if (guide.hidden) return;
  const offset = OPENING_COLUMN - g.piece.x;
  const hint = offset === 0 ? 'Теперь нажми «Сбросить» или пробел'
    : 'Сдвинь гриб ' + (offset > 0 ? 'вправо →' : 'влево ←') + ' к золотой клетке';
  if (guide.textContent !== hint) guide.textContent = hint;
}
function updateHud() {
  updateGuide();
  el('score').textContent=g.score; el('best').textContent=platform.best;
  el('picked').textContent=g.picked;
  const tens=g.picked%100, ones=g.picked%10;
  el('pieces').textContent=tens>=11&&tens<=14?'грибов':ones===1?'гриб':ones>=2&&ones<=4?'гриба':'грибов';
  el('nextimg').src=art[g.next]; el('nextname').textContent=names[g.next];
  el('start').parentElement.hidden=g.phase!=='ready';
  el('pause').disabled=!['falling','popping'].includes(g.phase);
}
function transition() {
  if(g.phase==='popping') {
    const label=g.chain>1?'Каскад ×'+g.chain:['Пуф!','Хлоп!','Прыг-скок!'][Math.floor(g.picked/3)%3];
    el('notice').textContent=label+'  +'+g.hits.length*10*g.chain;
    chime(g.chain);platform.record(g.score);
  } else el('notice').textContent='';
  if(g.phase==='over') void showRoundResult();
  updateHud();lastPhase=g.phase;
}
function drawFrame(t) {
  const delta=previousFrame?Math.min(100,t-previousFrame):0;
  previousFrame=t;
  if (!frozen && !manualPause && !view) {
    const prevScore=g.score;
    advance(g,delta);
    if (lastPhase!==g.phase || prevScore!==g.score) transition();
    else if(g.phase==='falling') updateNextIfChanged();
  }
  if (!frozen) render(t);
  requestAnimationFrame(drawFrame);
}
function updateNextIfChanged() {
  if(el('nextname').textContent!==names[g.next]) updateHud();
}
function startRound() {
  unlockAudio();if(g.phase==='over') Object.assign(g,newRound());
  g.phase='falling';g.clock=0;manualPause=false;lastPhase=g.phase;
  updateHud();board.focus({preventScroll:true});
}
function input(action) {
  if(view || frozen || manualPause) return;
  if(g.phase==='ready') startRound();
  if(g.phase!=='falling') return;
  unlockAudio();
  if(action==='left'||action==='right') move(g,action==='left'?-1:1);
  else { g.clock=0;step(g,action==='drop'); }
  if(lastPhase!==g.phase) transition();
  else updateNextIfChanged();
  updateGuide();
  render(performance.now());
}
function showDialog(type) {
  view=type;manualPause=type==='pause';
  el('offer').hidden=type!=='shop';
  el('to-menu').hidden=type!=='pause' && type!=='over';
  el('support-info').hidden=type!=='shop' && type!=='help';
  const content=type==='shop'?['Магазин','«Лунная поляна» — постоянная тема игрового поля со звёздным небом и золотым месяцем.','К игре']:type==='help'?['Как играть','Сдвигай падающий гриб влево или вправо. Собери три одинаковых или больше по горизонтали или вертикали. Каждый гриб принесёт 10 очков.\n\nПосле хлопка грибы осядут. Каждое новое совпадение за этот ход увеличит множитель. Оставляй центр поля свободным для следующего гриба.\n\nНа телефоне двигай гриб кнопками или свайпами. Свайп вниз сразу сбросит гриб.','Понятно']:
    type==='over'?['Поляна заполнена','Счёт за партию — '+g.score+'. Рекорд — '+platform.best+'.','Играть ещё']:
    ['Пауза','Продолжи партию или вернись в меню, чтобы начать новую.','Продолжить'];
  el('dialogtitle').textContent=content[0];el('dialogbody').textContent=content[1];el('primary').textContent=content[2];
  if(!el('modal').open) el('modal').showModal();
}
function returnToMenu() {
  if (betweenGames || !['pause','over'].includes(view)) return;
  el('modal').close();
  view=''; manualPause=false; previousFrame=0;
  Object.assign(g,newRound());
  lastPhase=g.phase;
  el('notice').textContent='';
  updateHud();
  el('start').focus({preventScroll:true});
}
el('to-menu').onclick=returnToMenu;
async function showRoundResult() {
  betweenGames=true;
  lifecycle();
  showDialog('over');
  el('to-menu').disabled=true;
  el('primary').disabled=true;
  try {
    await betweenRounds(()=>!document.hidden && !vkHidden && view==='over');
  } finally {
    betweenGames=false;
    lifecycle();
    el('primary').disabled=false;
    el('to-menu').disabled=false;
  }
}
function closeDialog() {
  if(betweenGames)return;
  const was=view;el('modal').close();view='';manualPause=false;previousFrame=0;
  if(was==='over') startRound();
}
el('help').onclick=()=>showDialog('help');el('pause').onclick=()=>showDialog('pause');
el('start').onclick=startRound;el('primary').onclick=closeDialog;
el('modal').setAttribute('aria-labelledby','dialogtitle');
el('modal').addEventListener('cancel',e=>{e.preventDefault();if(view!=='over'&&!betweenGames) closeDialog();});
document.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>input(b.dataset.action));
document.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey) return;
  if(view){if(e.code==='KeyP' && view==='pause' && !e.repeat)closeDialog();return;}
  if(e.code==='Space' && e.target.closest('button')) return;
  if (e.code==='KeyP' || e.key==='Escape'){
    if(!el('pause').disabled&&!e.repeat){e.preventDefault();showDialog('pause');}return;
  }
  const action={ArrowLeft:'left',ArrowRight:'right',ArrowDown:'down',Space:'drop'}[e.code];
  if(action) {e.preventDefault();if(action!=='drop'||!e.repeat)input(action);}
});
let swipe=null;
board.onpointerdown=e=>{swipe={x:e.clientX,y:e.clientY,id:e.pointerId};board.setPointerCapture(e.pointerId);};
board.onpointercancel=()=>{swipe=null;};
board.onpointerup=e=>{
  if(!swipe||swipe.id!==e.pointerId)return;
  const dx=e.clientX-swipe.x,dy=e.clientY-swipe.y;swipe=null;
  if(Math.max(Math.abs(dx),Math.abs(dy))<12)return;
  if(Math.abs(dx)>Math.abs(dy))input(dx<0?'left':'right');
  else if(dy>0)input('drop');
};
const isVK = launch.has('sign') && launch.has('vk_app_id') && /^https?:$/.test(location.protocol);
const initialized = isVK ? platform.initialized : Promise.resolve(false);
const betweenRounds = interstitials(window.vkBridge,initialized,safeLocal);
let dayPreference;
const shopOptions = {
  bridge:window.vkBridge,initialized,local:safeLocal,
  canPay:()=>launch.get('vk_client')==='ok' || !/iphone|ipad|ios/i.test(launch.get('vk_platform')||''),
  async load(orderId){
    const res=await fetch('/api/shop',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({launch:location.search.slice(1),orderId}),signal:AbortSignal.timeout(5000),
      cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'});
    if(!res.ok)throw Error('shop');
    return res.json();
  },
};
const theme = themeShop({...shopOptions,onChange:showShopState});
const bouquets = themeShop({...shopOptions,repeatable:true,onChange:showBouquets});
let collectionSize=0, bouquetPage=0;
function drawBouquets(){
  const gallery=el('bouquet-gallery');
  gallery.replaceChildren();
  const pages=Math.ceil(collectionSize/2);
  bouquetPage=Math.max(0,Math.min(bouquetPage,pages-1));
  for(let i=bouquetPage*2;i<Math.min(collectionSize,bouquetPage*2+2);i++){
    const card=document.createElement('figure');
    card.className='bouquet-card palette-'+(i%3);
    const illustration=document.createElement('div');
    illustration.className='bouquet-art';
    illustration.setAttribute('aria-hidden','true');
    for(let j=0;j<3;j++){
      const mushroom=document.createElement('img');
      mushroom.src=art[(i+j)%3];mushroom.alt='';
      illustration.append(mushroom);
    }
    const caption=document.createElement('figcaption');
    caption.textContent='Букет № '+(i+1);
    card.append(illustration,caption);gallery.append(card);
  }
  el('bouquet-pages').hidden=pages<=1;
  el('bouquet-prev').disabled=bouquetPage===0;
  el('bouquet-next').disabled=bouquetPage+1>=pages;
  el('bouquet-page').textContent=(bouquetPage+1)+' / '+pages;
}
el('bouquet-prev').onclick=()=>{bouquetPage--;drawBouquets();};
el('bouquet-next').onclick=()=>{bouquetPage++;drawBouquets();};
function showBouquets(s){
  const size=Number.isSafeInteger(s.bouquetCount)?s.bouquetCount:0;
  if(collectionSize!==size){
    if(collectionSize && size>collectionSize)bouquetPage=Math.floor((size-1)/2);
    collectionSize=size;drawBouquets();
  }
  const button=el('buy-bouquet');
  const count=el('bouquet-count');
  count.textContent=Number.isInteger(s.bouquetCount)?'В коллекции: '+s.bouquetCount:'';
  button.hidden=!['available','pending','paying','offline'].includes(s.stage) || !isVK;
  button.disabled=s.stage==='paying';
  if(s.stage==='available'){
    button.textContent='Купить букет за '+s.bouquet.price+(s.site==='OK'?' ОКа':' голоса');
    if(s.message)count.textContent+=' · '+s.message;
  }else if(s.stage==='pending')button.textContent='Проверить покупку букета';
  else if(s.stage==='paying')button.textContent='Открыто окно оплаты…';
  else button.textContent='Обновить коллекцию';
}
function showShopState(s){
  const b=el('buy');b.hidden=false;b.disabled=false;
  let text='',label='';
  if(s.owned && s.background && s.stage==='owned'){
    let useNight=true;
    try{useNight=safeLocal?.getItem('gribopad_day_'+s.user)!=='1';}catch{}
    if(dayPreference!==undefined)useNight=!dayPreference;
    const src=useNight?s.background:forestSrc;
    if(sprites[3].src!==src)sprites[3].src=src;
    text=useNight?'Лунная тема включена.':'Обычная тема включена.';
    label=useNight?'Вернуть обычную':'Включить лунную';
  }else{
    if(s.owned===false && sprites[3].src!==forestSrc)sprites[3].src=forestSrc;
    if(s.stage==='available'){text=s.message||'Тема сохранится в вашем аккаунте.';label='Купить за '+s.product.price+' '+(s.site==='OK'?'ОКа':'голоса');}
    else if(s.stage==='pending'){text='Ждём подтверждения оплаты. Можно продолжать игру. Если тема долго не появляется, напиши в поддержку.';label='Проверить покупку';}
    else if(s.stage==='paying'){text='Открыто окно оплаты.';b.hidden=true;}
    else if(s.stage==='unsupported'){text='Покупки недоступны в этом клиенте.';b.hidden=true;}
    else if(s.stage==='loading'){text='Проверяем доступ…';b.hidden=true;}
    else if(isVK){text='Магазин временно недоступен.';label='Попробовать снова';}
    else {text='Покупки доступны при запуске из VK или Одноклассников.';b.hidden=true;}
  }
  el('shopstatus').textContent=text;b.textContent=label;
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden && isVK)theme.refresh();});
el('shop').onclick=()=>{showDialog('shop');showShopState(theme.state());showBouquets(bouquets.state());theme.refresh();bouquets.refresh();};
let purchaseInProgress=false;
async function buyFrom(shop){
  if(purchaseInProgress)return;
  purchaseInProgress=true;
  try{await shop.purchase();}finally{purchaseInProgress=false;}
}
el('buy-bouquet').onclick=()=>{
  if(bouquets.state().stage==='available')buyFrom(bouquets);
  else bouquets.refresh(true);
};
el('buy').onclick=()=>{
  const s=theme.state();
  if(s.stage==='available')buyFrom(theme);
  else if(s.stage==='owned'){
    dayPreference=sprites[3].src!==forestSrc;
    try{safeLocal?.setItem('gribopad_day_'+s.user,dayPreference?'1':'0');}catch{}
    showShopState(s);
  }else theme.refresh(true);
};
if(isVK)theme.refresh();
soundUI();updateHud();requestAnimationFrame(drawFrame);
