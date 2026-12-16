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
  el('sample').hidden=size>0;
  const count=el('bouquet-count');
  count.textContent=Number.isInteger(s.bouquetCount)?'В коллекции — '+s.bouquetCount:'В каждом букете три гриба';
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
    if(background.src!==src)background.src=src;
    text=useNight?'Лунная тема включена.':'Обычная тема включена.';
    label=useNight?'Вернуть обычную':'Включить лунную';
  }else{
    if(s.owned===false && background.src!==forestSrc)background.src=forestSrc;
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
function refreshShop(){showShopState(theme.state());showBouquets(bouquets.state());theme.refresh();bouquets.refresh();}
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
    dayPreference=background.src!==forestSrc;
    try{safeLocal?.setItem('gribopad_day_'+s.user,dayPreference?'1':'0');}catch{}
    showShopState(s);
  }else theme.refresh(true);
};
