const img = (name, cls='') => '<img class="'+cls+'" alt="" src="'+icons[name]+'">';
const plural = (n,a,b,c) => n%100>=11 && n%100<=14 ? c : n%10===1 ? a : n%10>=2 && n%10<=4 ? b : c;
const moves = n => n+' '+plural(n,'ход','хода','ходов');
const goals = {picked:'Собери 9 грибов',0:'Собери 15 мухоморов',1:'Собери 12 сыроежек',2:'Собери 6 лисичек'};
function goalText(stage) {
  if(!stage)return 'Классика';
  if(stage.goal==='nuts')return 'Спусти '+stage.target+' '+plural(stage.target,'жёлудь','жёлудя','желудей');
  if(stage.goal==='score')return 'Набери '+stage.target+' очков';
  return goals[stage.goal];
}
function goalIcon(stage) {
  if(!stage || stage.goal==='picked')return 'basket';
  return stage.goal==='nuts'?'nut':stage.goal==='score'?'star':'sprite'+stage.goal;
}
function starRow(n) {
  return '<span class="stars" aria-label="'+n+' из 3 звёзд">'+[1,2,3].map(i=>img('star',i>n?'dim':'')).join('')+'</span>';
}

const modal=el('modal');
let view='', page=0, selected=1, badge=0;
let returnFocus;
const titles={map:'Лесная тропа',brief:'Поляна',awards:'Награды',help:'Как играть',pause:'Пауза',shop:'Лавка',won:'Победа!',over:'Поляна полна'};
const sections={map:'route',brief:'brief',awards:'album',help:'book',pause:'break',shop:'offer',won:'results',over:'results'};
function actions(primary,secondary,menu=false) {
  for(const [id,action] of [['primary',primary],['secondary',secondary]]) {
    const b=el(id);
    b.hidden=!action;
    b.textContent=action?.[0]??'';
    b.onclick=action?.[1]??null;
  }
  el('to-menu').hidden=!menu;
  document.querySelector('.actions').hidden=!primary && !secondary && !menu;
}

// Positions follow the bends in the illustration, from the lakeshore to the cabin.
const stops=[[51,92],[15,78],[39,69],[58,59],[53,47],[17,38],[45,31],[76,24],[51,15]];
function drawRoute() {
  const trail=platform.trail, current=currentLevel(trail);
  el('stars-total').textContent=starCount(trail)+' / '+stages.length*3;
  const path=el('path');
  if (!path.childElementCount) {
    stops.forEach(([x,y],i)=>{
      const button=document.createElement('button');
      button.style.left=x+'%';button.style.top=y+'%';
      button.onclick=()=>{selected=i+1; show('brief');};
      path.append(button);
    });
  }
  Array.from(path.children).forEach((b,i)=>{
    const n=trail.stars[i];
    b.disabled=i+1>current;
    b.className='stop '+(b.disabled?'':n?'complete':'current');
    b.setAttribute('aria-label','Уровень '+(i+1)+'. '+stages[i].name+(b.disabled?'. Закрыт':'. Звёзд '+n));
    b.innerHTML='<b>'+(i+1)+'</b>'+(b.disabled?img('lock'):'')+(n?starRow(n):'');
  });
}

function drawAlbum() {
  const bits=platform.trail.awards;
  const unlocked=i=>Boolean(bits & (1<<i));
  const grid=el('badges');
  if(!grid.childElementCount) {
    awards.forEach(([title,,icon],i)=>{
      const b=document.createElement('button');
      b.innerHTML=img(icon);
      b.onclick=()=>{badge=i;drawAlbum();};
      grid.append(b);
    });
  }
  Array.from(grid.children).forEach((b,i)=>{
    b.setAttribute('aria-pressed',String(i===badge));
    b.setAttribute('aria-label',awards[i][0]+(unlocked(i)?'. Получено':'. Ещё не получено'));
    b.className=unlocked(i)?'earned':'locked';
  });
  const [title,desc]=awards[badge];
  el('badge-info').innerHTML='<h3>'+title+'</h3><p>'+desc+'</p><small>'+
    (unlocked(badge)?'Получено':'Ещё не получено')+' · '+awards.filter((_,i)=>unlocked(i)).length+' из '+awards.length+'</small>';
}

const lessonsBook=[
  ['Собери тройку','Поставь три одинаковых гриба в ряд по горизонтали или вертикали. За каждый гриб получишь 10 очков.'],
  ['Направь гриб','Нажми на столбец для броска. Чтобы прицелиться, веди пальцем или мышью по полю и отпусти. На клавиатуре выбирай столбец стрелками ← →. Для броска нажми ↓ или пробел.'],
  ['Оставь проход','Каждый новый гриб появляется в верхней клетке по центру. Если её занять, партия закончится.'],
  ['Поменяй местами','Нажми «Обмен» или клавишу X, чтобы обменять падающий гриб на следующий. Один обмен за ход.'],
  ['Устрой каскад','Если после сбора грибы осядут и снова совпадут, получишь двойные очки. Следующий ряд в том же ходу даст тройные.'],
  ['Доставь жёлуди','На тропе попадаются жёлуди. Собирай грибы под ними, и жёлуди упадут на землю. Складывать жёлуди в ряд не нужно.'],
  ['Позови ветер','Собери 12 грибов, затем нажми на листок или W. Ветер уберёт нижний ряд. Падающий гриб останется у тебя.'],
  ['Пройди тропу','Чем меньше ходов, тем больше звёзд. На карте можно переиграть уровень. В классике играй на рекорд, пока есть место. Нажми P для паузы.']
];
function drawBook() {
  const [name,description]=lessonsBook[page];
  playExample(page);
  el('lesson-name').textContent=name;
  el('lesson').textContent=description;
  el('dots').innerHTML=lessonsBook.map((_,i)=>'<i class="'+(i===page?'on':'')+'"></i>').join('');
  const last=page===lessonsBook.length-1;
  el('support-info').hidden=!last || playing;
  el('pages').scrollTop=0;
  actions([last?'Понятно':'Дальше',last?back:()=>{page++;drawBook();}],
    page?['Назад',()=>{page--;drawBook();}]:null);
}

function showResults(won) {
  const finished=won && g.level===stages.length;
  const trail=platform.trail;
  const score='<div class="tally"><span>Счёт<b>'+g.score+'</b></span><span>'+
      (won?'Ходы<b>'+g.turns:'Рекорд<b>'+platform.best)+'</b></span></div>';
  el('dialogtitle').textContent=finished?'Тропа пройдена!':won?'Победа!':'Поляна полна';
  const rating=starsFor(g);
  const caption=finished?'Домик лесника · '+starCount(trail)+' из 27 звёзд':
    won?stages[g.level-1].name:g.level?'Попробуй ещё раз':'Собрано грибов — '+g.picked;
  let tip='';
  if(won && rating<3)tip='Три звезды за '+moves(stages[g.level-1].par[0])+' или быстрее.';
  if(!won)tip='Верхняя клетка в центре занята.';
  el('results').innerHTML=(won?starRow(rating):img('basket','large'))+'<h3>'+caption+'</h3>'+score+
    (tip?'<p>'+tip+'</p>':'')+(roundAwards.length?'<div class="ribbons">'+roundAwards.map(([title,,icon])=>'<span>'+img(icon)+title+'</span>').join('')+'</div>':'');
  actions(finished?['На карту',toMap]:[won?'Уровень '+(g.level+1):'Играть ещё',()=>nextRound(won?g.level+1:g.level)],
    won?['Переиграть',()=>nextRound(g.level)]:g.level?['На карту',toMap]:null,true);
}
function show(type) {
  if (betweenGames) return;
  aim.cancel();
  if (!modal.open) returnFocus=document.activeElement;
  view=type;
  markScreen();
  modal.dataset.view=type;
  el('dialogtitle').textContent=titles[type];
  el('close').hidden=type==='over'||type==='won';
  el('support-info').hidden=type!=='shop';
  for(const id of Object.values(sections)) el(id).hidden=id!==sections[type];
  actions();
  if(type==='map') drawRoute();
  if(type==='brief'){
    const stage=stages[selected-1];
    el('dialogtitle').textContent='Уровень '+selected;
    el('brief').innerHTML='<h3>'+stage.name+'</h3>'+img(goalIcon(stage),'large')+
      '<strong>'+goalText(stage)+'</strong>'+starRow(platform.trail.stars[selected-1])+
      '<p>Три звезды за '+moves(stage.par[0])+', две за '+moves(stage.par[1])+'.<br>Можно играть и дольше.</p>';
    actions(['Играть',()=>startRound(selected)],['К карте',()=>show('map')]);
  }
  if(type==='awards'){
    const first=awards.findIndex((_,i)=>platform.trail.awards & (1<<i));
    badge=Math.max(0,first);
    drawAlbum();
  }
  if(type==='help'){page=0;drawBook();}
  if(type==='shop'){refreshShop();}
  if(type==='pause'){
    const stage=stages[g.level-1];
    document.querySelector('.pause-stats').innerHTML='<h3>'+(stage?stage.name:'Классика')+'</h3>'+
      '<p>'+(stage?goalText(stage)+' · '+progressOf(g)+' / '+stage.target+'<br>Ходов сделано — '+g.turns+'. Три звезды за '+moves(stage.par[0])+'.':'Собрано грибов — '+g.picked+'<br>Рекорд — '+platform.best)+'</p>';
    actions(['Продолжить',back],['Начать заново',()=>startRound(g.level)],true);
  }
  if(type==='won'||type==='over')showResults(type==='won');
  el('pages').scrollTop=0;
  if(!modal.open)modal.showModal();
  if(type==='map') {
    const node=el('path').children[currentLevel(platform.trail)-1];
    el('pages').scrollTop=node.offsetTop-el('pages').clientHeight/2;
  }
  if(!el('primary').hidden)el('primary').focus({preventScroll:true});
  else el('close').focus({preventScroll:true});
}

function dismiss() {
  if(modal.open)modal.close();
  view='';
  previousFrame=0;
}
function toHome() {
  if(betweenGames)return;
  dismiss();
  playing=false;
  document.body.classList.remove('in-game');
  el('game').hidden=true;
  el('home').hidden=false;
  updateHome();
  el('start').focus({preventScroll:true});
  platform.sync();
  if(history.state?.gribopad)history.back();
}
function toMap() {
  playing=false;
  el('game').hidden=true;
  el('home').hidden=false;
  document.body.classList.remove('in-game');
  updateHome();
  show('map');
}
function back() {
  if(betweenGames)return;
  if(view==='brief')return show('map');
  if(view==='help' && playing)return show('pause');
  if(view==='won')return toMap();
  if(view==='over')return toHome();
  if(!view && playing)return show('pause');
  if(!playing){
    toHome();
    if(returnFocus instanceof HTMLButtonElement && !returnFocus.closest('dialog'))returnFocus.focus({preventScroll:true});
    return;
  }
  dismiss();
  markScreen();
  board.focus({preventScroll:true});
  wake();
}
// Keep the launch URL intact and allow Back to leave the root menu.
function markScreen() {
  if(!history.state?.gribopad) {
    try {history.pushState({gribopad:true},'');} catch {}
  }
}
window.addEventListener('popstate',()=>{
  if(!playing&&!view)return;
  back();
  if(playing||view)markScreen();
});
