let muted=false, audioCtx, vkHidden=false, betweenGames=false, frozen=document.hidden;
let playing=false, previousFrame=0, roundAwards=[], intro='', tip='', tipTime=0, toastTime=0;
let keyboard=false,windExplained=false;
const touchScreen=matchMedia('(pointer: coarse)');
try { muted = safeLocal?.getItem('gribopad_muted') === '1'; } catch {}

function soundUI() {
  el('sound').firstElementChild.src=icons[muted?'mute':'sound'];
  el('sound').setAttribute('aria-pressed',String(!muted));
  el('sound').setAttribute('aria-label',muted?'Включить звук':'Выключить звук');
  el('pause-sound').textContent=muted?'Звук выкл.':'Звук вкл.';
}
function unlockAudio() {
  if (muted || frozen) return;
  try {
    audioCtx ??= new (window.AudioContext || window.webkitAudioContext)();
    if(audioCtx.state==='suspended')audioCtx.resume().catch(()=>{});
  } catch {}
}
function tones(notes, gap=.065, volume=.065) {
  if (muted || frozen || audioCtx?.state!=='running') return;
  notes.forEach((freq,i)=>{
    const osc=audioCtx.createOscillator(), env=audioCtx.createGain();
    const t=audioCtx.currentTime+gap*i;
    osc.type='triangle'; osc.frequency.setValueAtTime(freq,t);
    env.gain.setValueAtTime(.001,t);
    env.gain.exponentialRampToValueAtTime(volume,t+.009);
    env.gain.exponentialRampToValueAtTime(.001,t+.17);
    osc.connect(env).connect(audioCtx.destination);
    osc.start(t);osc.stop(t+.18);
  });
}
function lifecycle() {
  frozen=document.hidden || vkHidden || betweenGames;
  previousFrame=0;
  if(frozen){
    aim.cancel();
    audioCtx?.suspend().catch(()=>{});
    if(!betweenGames)platform.sync();
  } else {
    if(!muted)audioCtx?.resume().catch(()=>{});
    if(view==='help')playExample(page);
  }
  wake();
}
document.addEventListener('visibilitychange',lifecycle);
window.vkBridge?.subscribe(e=>{
  if(e.detail?.type==='VKWebAppViewHide')vkHidden=true;
  else if(e.detail?.type==='VKWebAppViewRestore'){vkHidden=false;if(isVK)theme.refresh();}
  else return;
  lifecycle();
});
el('sound').onclick=el('pause-sound').onclick=()=>{
  muted=!muted;
  try {safeLocal?.setItem('gribopad_muted',muted?'1':'0');}catch{}
  if(muted)audioCtx?.suspend().catch(()=>{}); else {unlockAudio();tones([440,660]);}
  soundUI();
};
function homeLevel(trail) {
  if (trail.stars.includes(0)) return currentLevel(trail);
  // After the finale offer the first missing star, then free play.
  return trail.stars.findIndex(n=>n<3)+1;
}
function updateHome() {
  const trail=platform.trail;
  el('best').textContent=platform.best;
  el('resume-label').hidden=!trail.stars[0];
  const level=homeLevel(trail);
  el('resume-label').textContent=level?'Уровень '+level:'Классика · На рекорд';
  if(view==='map')drawRoute();
  if(view==='awards')drawAlbum();
}
document.addEventListener('progresschange',updateHome);

function hint(message, duration=2400){
  tip=message;tipTime=duration;updateGuide();
}
function updateGuide(){
  let message=tip, highlight='';
  if(g.guiding){
    const offset=OPENING_COLUMN-g.piece.x;
    if(keyboard && offset)message=offset>0?'Вернись к цели стрелкой →':'Вернись к цели стрелкой ←';
    else if(keyboard)message='Для броска нажми ↓ или пробел';
    else message=touchScreen.matches?'Коснись золотой клетки, чтобы собрать тройку':'Нажми ↓ или кликни по золотой клетке';
  }else if(intro==='swap'){
    highlight='swap';message=keyboard?'Нажми X, чтобы взять лисичку':'Нажми «Обмен», чтобы взять лисичку';
  }else if(intro==='nuts')message='Собери грибы под желудями, чтобы те упали';
  else if(intro==='wind'){
    highlight='wind';message=keyboard?'Нажми W, чтобы убрать нижний ряд':'Ветер готов! Нажми на листок';
  }
  const guide=el('guide');
  guide.hidden=!message || g.phase!=='falling';
  el('chapter').hidden=!guide.hidden;
  if(guide.textContent!==message)guide.textContent=message;
  for(const button of document.querySelectorAll('.powers button')){
    button.classList.toggle('callout',!guide.hidden && highlight===button.id);
  }
}
function updateHud() {
  const stage=stages[g.level-1], progress=progressOf(g);
  el('score').textContent=g.score;
  el('score-star').hidden=Boolean(stage);
  el('rating').hidden=!stage;
  if(stage){
    el('moves').textContent=moves(g.turns);
    const stars=potentialStars(g);
    el('rating-stars').setAttribute('aria-label','Звёзд за текущее число ходов — '+stars);
    Array.from(el('rating-stars').children).forEach((star,i)=>star.classList.toggle('dim',i>=stars));
  }
  el('nextimg').src=art[g.next];
  const canSwap=!g.swapped && g.piece.kind!==g.next && !g.guiding && g.phase==='falling';
  el('swap').classList.toggle('spent',!canSwap);
  el('swap').disabled=g.guiding;
  el('wind').disabled=g.guiding;
  el('swap').setAttribute('aria-label','Следующий гриб — '+names[g.next]+'. '+(canSwap?'Обменять':'Обмен недоступен'));
  el('goal-icon').src=icons[goalIcon(stage)];
  el('goal-name').textContent=stage?goalText(stage):'В корзине';
  el('goal-count').textContent=stage?Math.min(stage.target,progress)+' / '+stage.target:
    g.picked+' '+plural(g.picked,'гриб','гриба','грибов');
  el('fill').style.width=100*clamp(stage?progress/stage.target:g.charge/WIND_COST)+'%';
  el('wind').classList.toggle('charged',g.charge===WIND_COST);
  el('charge').textContent=g.charge===WIND_COST?'Готов':g.charge+'/'+WIND_COST;
  el('wind').setAttribute('aria-label','Ветер. Заряд '+g.charge+' из '+WIND_COST);
  updateGuide();
}
function updateProgress() {
  const trail=platform.trail;
  const fresh=trackRound(g,trail);
  roundAwards.push(...fresh);
  if(fresh.length && g.phase!=='won' && g.phase!=='over') {
    const [title,,icon]=fresh[0];
    banner(icon,'Новая награда',title,1750);
  }
  platform.checkpoint(trail);
  if(g.score>platform.best)platform.record(g.score);
}

function banner(icon,label,title,duration) {
  el('toast').innerHTML=img(icon)+'<span>'+label+'<b>'+title+'</b></span>';
  el('toast').hidden=false;
  toastTime=duration;
}
function harvest() {
  if(reducedMotion.matches || !g.hits.length)return;
  const item=g.hits[Math.floor(g.hits.length/2)];
  const kind=g.board[Math.floor(item/COLS)][item%COLS];
  const box=board.getBoundingClientRect(),cell=box.width/COLS;
  const target=el('goal-icon').getBoundingClientRect();
  const outer=el('game').getBoundingClientRect();
  const x=box.x+(item%COLS+.5)*cell, y=box.y+(Math.floor(item/COLS)+.5)*cell;
  const dx=target.x+target.width/2-x, dy=target.y+target.height/2-y;
  const token=new Image();
  if(!token.animate)return;
  token.src=art[kind];
  token.alt='';
  token.className='token';
  token.style.cssText='left:'+(x-outer.x-cell/2)+'px;top:'+(y-outer.y-cell/2)+'px;width:'+cell+'px';
  el('game').append(token);
  const flight=token.animate([
    {transform:'translate(0,0) scale(.8)',opacity:0},
    {transform:'translate('+dx*.22+'px,'+dy*.52+'px) scale(.8)',opacity:1,offset:.46},
    {transform:'translate('+dx+'px,'+dy+'px) scale(.32)',opacity:0}
  ],{duration:430,delay:135,easing:'ease-in-out',fill:'both'});
  flight.onfinish=()=>token.remove();
}
function transition(prevNuts) {
  updateProgress();
  if(g.phase==='popping'){
    harvest();
    const wind=g.usingWind && g.chain===1;
    const label=wind?'Ветер! ':g.chain>1?'Каскад ×'+g.chain+'  ':'';
    el('notice').textContent=label+'+'+g.hits.length*10*g.chain;
    tones([392,494,660].map(freq=>freq*Math.min(1.7,1+.12*(g.chain-1))));
  }else el('notice').textContent='';
  if(g.nuts>prevNuts)tones([784,988,1175],.06,.045);
  if(g.phase==='won'||g.phase==='over'){
    render(performance.now());
    tones(g.phase==='won'?[523,659,784,1047]:[392,330,262],.1);
    show(g.phase);
    platform.sync();
  }else if(g.phase==='falling'){
    if(g.charge===WIND_COST && !windExplained && !(platform.trail.lessons & lessons.wind) && !g.winds){intro='wind';windExplained=true;}
    else if(g.level===1 && g.turns===1 && g.picked===3 && g.piece.kind===1 && !platform.trail.stars[0])
      hint(keyboard?'Сдвинь гриб до упора влево и нажми ↓':'Нажми на крайний левый столбец',3800);
    else if(g.level===1 && g.turns===2 && g.picked===6 && g.piece.kind===2 && g.board[6][6]===2)
      hint('Ещё три лисички справа!',3500);
  }
  updateHud();
}
function changeBoard(run) {
  const {turns,phase,score,nuts}=g;
  run();
  if(phase!==g.phase || turns!==g.turns || score!==g.score){
    aim.cancel();
    transition(nuts);
  }
}
function drawFrame(t) {
  const delta=previousFrame?Math.min(100,t-previousFrame):0;
  previousFrame=t;
  if(playing && !view && !frozen) {
    if(tipTime>0 && (tipTime-=delta)<=0){tip='';updateGuide();}
    if(toastTime>0 && (toastTime-=delta)<=0)el('toast').hidden=true;
    if(!intro)changeBoard(()=>advance(g,delta));
    render(t);
  }
  if(playing && !view && !frozen)frameRequest=requestAnimationFrame(drawFrame);
  else previousFrame=0;
}
// The render loop sleeps on the menu and under dialogs.
let frameRequest;
function wake() {
  cancelAnimationFrame(frameRequest);
  previousFrame=0;
  if(playing && !view && !frozen)frameRequest=requestAnimationFrame(drawFrame);
}
function startRound(level,automatic=false) {
  if(betweenGames)return;
  if(!automatic)unlockAudio();
  dismiss();aim.cancel();
  const trail=platform.trail;
  Object.assign(g,newRound(level,!(trail.lessons & lessons.move)));
  g.phase='falling';playing=true;
  intro=level===2 && !(trail.lessons&lessons.swap)?'swap':level===3 && !(trail.lessons&lessons.nuts)?'nuts':'';
  roundAwards=[];dropTrail=null;tip='';tipTime=0;toastTime=0;
  el('home').hidden=true;
  el('game').hidden=false;
  el('notice').textContent='';
  el('toast').hidden=true;
  document.body.classList.add('in-game');
  markScreen();
  el('level-number').textContent=level?'Уровень '+level:'Классика';
  el('level-name').textContent=level?stages[level-1].name:'Игра на рекорд';
  updateHud();render(performance.now());wake();
  board.focus({preventScroll:true});
  if(!automatic)tones([330,494],.07,.04);
}
async function nextRound(level) {
  if(betweenGames)return;
  // Let the player try movement, exchange and acorns before the first break.
  if(g.level && g.level<=3 && !platform.trail.stars[3])return startRound(level);
  betweenGames=true;
  lifecycle();
  modal.classList.add('waiting');
  try {
    await betweenRounds(()=>!document.hidden&&!vkHidden && (view==='over'||view==='won'));
  }finally{
    betweenGames=false;
    modal.classList.remove('waiting');
    lifecycle();
    startRound(level);
  }
}
function input(action) {
  if(!playing || view || frozen || g.phase!=='falling')return;
  if(g.guiding && (action==='wind'||action==='swap'))return;
  aim.cancel();unlockAudio();
  board.focus({preventScroll:true});
  if(action==='wind'){
    if(g.charge<WIND_COST)return hint('Собери 12 грибов, чтобы убрать нижний ряд');
    if(!g.board[ROWS-1].some(k=>k!==null))return hint('Нижний ряд уже пуст');
    intro='';tip='';
    changeBoard(()=>blowWind(g));
  }else if(action==='swap'){
    if(!swapNext(g))return hint(g.swapped?'Обмен уже был. Сбрось гриб.':'Оба гриба одинаковые');
    intro='';tip='';
    tones([659,523],.04,.045);
    updateProgress();updateHud();
    if(g.level===2 && g.turns===0 && g.piece.kind===2)hint('Сбрось лисичку в середину ряда');
  }else{
    if(intro==='nuts' || intro==='wind' || action==='drop')intro='';
    if(action==='left'||action==='right') {
      move(g,action==='left'?-1:1);
      tones([220],.03,.024);
    }else if(action==='drop'){
      if(!g.guiding || g.piece.x===OPENING_COLUMN){
        dropTrail={...g.piece,row:landingRow(g),start:performance.now()};
        tones([155],.04,.045);
      }
      tip='';
      changeBoard(()=>{g.clock=0;step(g,true);});
    }
    updateGuide();
  }
  render(performance.now());
}

el('start').onclick=()=>startRound(homeLevel(platform.trail));
el('classic').onclick=()=>startRound(0);
for(const type of ['map','awards','help','shop','pause'])el(type).onclick=()=>show(type);
el('pause-help').onclick=()=>show('help');
el('to-menu').onclick=toHome;
el('close').onclick=back;
modal.addEventListener('cancel',e=>{e.preventDefault();back();});
document.addEventListener('pointerdown',()=>{
  if(keyboard && playing){keyboard=false;updateGuide();}
},true);
el('swap').onclick=()=>input('swap');
el('wind').onclick=()=>input('wind');
document.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey||e.isComposing)return;
  if(playing && e.repeat && playKeys[e.code])e.preventDefault();
  if(view){
    if(e.code==='KeyP' && view==='pause' && !e.repeat)back();
    if(view==='help' && e.code==='ArrowRight')el('primary').click();
    if(view==='help' && e.code==='ArrowLeft' && page>0)el('secondary').click();
    return;
  }
  if(!playing)return;
  if(e.code==='KeyP'||e.key==='Escape'){
    if(!e.repeat){e.preventDefault();show('pause');}return;
  }
  if(e.code==='Space' && e.target.closest('button'))return;
  const action=keyAction(e.code,e.repeat);
  if(action){e.preventDefault();keyboard=true;input(action);}
});
const aim=boardControls(board,g,()=>playing && !view && !frozen,x=>{
  if(g.guiding && x!==OPENING_COLUMN){
    el('guide').textContent='Первая тройка — в центре. Нажми на золотую клетку';
    return;
  }
  if(!canReach(g,x))return hint('Путь закрыт. Выбери ближний столбец',1400);
  g.piece.x=x;
  input('drop');
});
window.addEventListener('blur',aim.cancel);

if(!reducedMotion.matches)for(let i=0;i<22;i++) {
  const dot=document.createElement('i');
  dot.style.cssText='left:'+((i*43)%100)+'%;top:'+(18+(i*37)%78)+'%;animation-delay:-'+i*.72+'s;animation-duration:'+(5+i%6)+'s';
  el('motes').append(dot);
}
if(isVK){
  if(/mobile|android|iphone|ipad|ios/i.test(launch.get('vk_platform')||''))document.body.classList.add('embedded');
  theme.refresh();
}
soundUI();updateHome();

// Start with a playable, untimed first move only when there is no saved progress.
function firstVisit(){
  const trail=platform.trail;
  return !platform.best && !trail.lessons && !trail.awards && !trail.stars.some(Boolean);
}
if(firstVisit()){
  const home=el('home');
  home.classList.add('loading');
  // A slow profile must not interrupt the player after the menu opens.
  const profile=isVK?deadline(platform.ready,1200):Promise.resolve();
  profile.then(()=>true,()=>false).then(ready=>{
    home.classList.remove('loading');
    if(ready && firstVisit() && !view && !playing)startRound(1,true);
  });
}
