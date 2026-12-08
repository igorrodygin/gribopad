import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {Worker} from 'node:worker_threads';
import {openStore} from '../server/store.mjs';
import {AdsMock} from './ads/ads-mock.mjs';
import {LaunchSecurityChecker,createLaunchQuery} from './launch-security-check.mjs';
const js=n=>readFileSync(new URL('../src/'+n,import.meta.url),'utf8');
const {themeShop,interstitials}=Function(js('platform.js')+'\n'+js('commerce.js')+'\nreturn {themeShop,interstitials}')();
const secret='unit-test-key',config={app:'123',secret,mode:'test',file:':memory:'};
const params={vk_user_id:'456',vk_app_id:config.app,vk_ts:String(Math.floor(Date.now()/1000)),vk_access_token_settings:'',vk_extra:'луна + % & ='};
const launch=createLaunchQuery(params,secret);
const base={notification_type:'order_status_change_test',app_id:'123',version:'5.132',user_id:'456',receiver_id:'456',order_id:'873',item:'moon_glade',item_id:'517',item_price:'3',status:'chargeable'};
function signed(changes={}){
  const p={...base,...changes};
  for(const key of Object.keys(p)) if(p[key]===undefined) delete p[key];
  const sig=createHash('md5').update(Object.keys(p).sort().map(k=>k+'='+p[k]).join('')+secret).digest('hex');
  return new URLSearchParams({...p,sig}).toString();
}
function fixture(t){
  const dir=mkdtempSync(join(tmpdir(),'gribopad-'));const opts={...config,file:join(dir,'db')};
  const store=openStore(opts);t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
  return {opts,store};
}
test('Auth handler selects the signed account, rejects expired/future launches',async t=>{
  const {opts,store}=fixture(t);store.callback(signed());
  const reader=new DatabaseSync(opts.file);
  try{
    const checker=new LaunchSecurityChecker({secret,params,expectedPrincipal:'456',
      request:async({query})=>{const r=store.shop(query);return {status:r.status,principal:r.body.user};},
      observe:async()=>reader.prepare('select * from vk_orders').all()});
    assert.equal((await checker.check()).length,10);
    for(const shift of [-8000,300])assert.equal(store.shop(createLaunchQuery({...params,vk_ts:String(+params.vk_ts+shift)},secret)).status,401);
    assert.equal(store.shop(createLaunchQuery({...params,vk_user_id:'5'},secret),'873').body.orderStatus,null);
  }finally{reader.close();}
});
test('Catalog, signed confirmations and refunds are atomic and survive reopening',t=>{
  const {opts,store}=fixture(t);
  assert.equal(store.callback(signed({notification_type:'get_item_test'})).response.price,3);
  for(const patch of [{user_id:'8'},{item_price:'1'},{item_discount:'1'},{item:'bad'},{app_id:'8'},{status:'unknown'},{notification_type:'order_status_change'}])
    assert.ok(store.callback(signed(patch)).error);
  assert.equal(store.callback(signed()+'X').error.error_code,10);
  assert.equal(store.shop(launch).body.owned,false);
  const first=store.callback(signed());assert.ok(first.response);
  assert.deepEqual(store.callback(signed()),first);
  assert.equal(store.callback(signed({order_id:'874'})).error.error_code,21);
  const reopened=openStore(opts);
  try{assert.ok(reopened.shop(launch).body.background);}finally{reopened.close();}
  const live=openStore({...opts,mode:'live'});
  try{assert.equal(live.shop(launch).body.owned,false);}finally{live.close();}
  assert.deepEqual(store.callback(signed({status:'refunded'})),first);
  assert.deepEqual(store.callback(signed({status:'refunded'})),first);
  store.callback(signed());assert.equal(store.shop(launch).body.background,null);
  assert.ok(store.callback(signed({order_id:'874'})).response);store.callback(signed({status:'refunded'}));
  assert.equal(store.shop(launch).body.owned,true);
});
test('SQLite failure returns retryable response; concurrent redeliveries grant once',async t=>{
  const {store,opts}=fixture(t),sql=new DatabaseSync(opts.file);
  try{
    sql.exec("CREATE TRIGGER fail BEFORE INSERT ON vk_orders BEGIN SELECT RAISE(ABORT,'temporary'); END;");
    assert.deepEqual(store.callback(signed()).error,{error_code:2,error_msg:'Temporary storage error',critical:false});
    assert.equal(store.shop(launch).body.owned,false);sql.exec('DROP TRIGGER fail');
    const code='import {parentPort,workerData} from "node:worker_threads"; import {openStore} from '+JSON.stringify(new URL('../server/store.mjs',import.meta.url).href)+';const s=openStore(workerData.opts);parentPort.postMessage(s.callback(workerData.body));s.close();';
    const worker=()=>new Promise((resolve,reject)=>{const w=new Worker(new URL('data:text/javascript,'+encodeURIComponent(code)),{workerData:{opts,body:signed()}});w.once('message',resolve);w.once('error',reject);});
    const [a,b]=await Promise.all([worker(),worker()]);assert.ok(a.response);assert.deepEqual(b,a);
    assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM vk_orders').get().n,1);
  }finally{sql.close();}
});
for(const scenario of ['unavailable','check-error','unsupported','not-shown','show-error','success'])
  test('Replay interstitial: '+scenario,async()=>{
    const mock=new AdsMock({scenario});
    try{const show=interstitials(mock.bridge,Promise.resolve(true),null);
      assert.equal(await show(),scenario==='success');
      assert.equal(mock.getShowCalls('interstitial').length,['success','not-shown','show-error'].includes(scenario)?1:0);
    }finally{mock.dispose();}
  });
test('No startup call; lock concurrent actions; cooldown survives reopening',async()=>{
  const mock=new AdsMock({scenario:'pending'});let time=100000,value=null;
  const storage={getItem:()=>value,setItem:(_,v)=>value=v};
  const make=()=>interstitials(mock.bridge,Promise.resolve(true),storage,()=>time);
  try{
    const show=make();assert.equal(mock.getCalls().length,0);assert.equal(await show(()=>false),false);
    const p=show();assert.equal(await show(),false);await mock.waitForPendingShow();
    mock.completeNextShow();assert.equal(await p,true);mock.setScenario('success');
    time+=59999;assert.equal(await make()(),false);time++;assert.equal(await make()(),true);
    assert.equal(mock.getShowCalls().length,2);
  }finally{mock.dispose();}
});
test('Purchase UI waits for real fulfillment and restores from server after restart',async t=>{
  const {store}=fixture(t);let form=0,confirm,readFails=false;
  const bridge={supportsAsync:async()=>true,send:async(method,args)=>{
    assert.equal(method,'VKWebAppShowOrderBox');assert.deepEqual(args,{type:'item',item:'moon_glade'});
    form++;return new Promise(r=>confirm=r);
  }};
  const make=()=>themeShop({initialized:Promise.resolve(true),bridge,load:async id=>{
    if(readFails)throw Error();return store.shop(launch,id).body;},local:null,canPay:()=>true,onChange:()=>{},wait:async()=>{}});
  const game=make();await game.refresh();const a=game.purchase();await game.purchase();
  await new Promise(r=>setImmediate(r));confirm({success:true,order_id:'873'});await a;
  assert.equal(form,1);assert.equal(game.state().stage,'pending');assert.equal(game.state().owned,false);
  readFails=true;await game.refresh();await game.purchase();assert.equal(form,1);
  store.callback(signed());readFails=false;await game.refresh();assert.equal(game.state().stage,'owned');
  const reopened=make();await reopened.refresh();assert.equal(reopened.state().owned,true);
  store.callback(signed({status:'refunded'}));await reopened.refresh();assert.equal(reopened.state().owned,false);
});
test('Canceled and unsupported purchases leave the theme locked',async t=>{
  const {store}=fixture(t);
  for(const supported of [false,true]){
    const game=themeShop({initialized:Promise.resolve(true),bridge:{supportsAsync:async()=>supported,send:async()=>{throw Error();}},
      load:async()=>store.shop(launch).body,canPay:()=>true,onChange:()=>{}});
    await game.refresh();await game.purchase();assert.equal(game.state().owned,false);assert.equal(game.state().stage,supported?'available':'unsupported');
  }
});

test('OK signed launch, shared catalog, separate payment confirmation and retry',t=>{
  const {opts}=fixture(t);
  const settings={...opts,okKey:'public-key',okSecret:'callback-key'};
  const s=openStore(settings);t.after(()=>s.close());
  const okLaunch=createLaunchQuery({...params,vk_client:'ok',vk_ok_user_id:'456'},secret);
  const offer=s.shop(okLaunch).body;
  assert.equal(offer.user,'ok:456');
  const item=offer.product.item_id;
  assert.equal(s.callback(signed({site:'OK',item,notification_type:'get_item_test'})).response.price,3);
  assert.equal(s.callback(signed({version:'5.199',notification_type:'get_item_test'})).response.price,3);
  function payment(changes={}){
    const p={uid:'456',transaction_id:'9001',amount:'3',method:'callbacks.payment',
      product_code:item,application_key:settings.okKey,transaction_time:'2026-12-07 11:00:00',...changes};
    const sig=createHash('md5').update(Object.keys(p).sort().map(k=>k+'='+p[k]).join('')+settings.okSecret).digest('hex');
    return new URLSearchParams({...p,sig}).toString();
  }
  assert.equal(s.okPayment(payment()+'x').error_code,104);
  for(const patch of [{amount:'1'},{product_code:'moon_glade_ok_live'},{application_key:'other'}])
    assert.equal(s.okPayment(payment(patch)).error_code,1001);
  assert.equal(s.shop(okLaunch).body.owned,false);
  assert.equal(s.okPayment(payment()),true);
  assert.equal(s.okPayment(payment()),true);
  assert.equal(s.okPayment(payment({uid:'987'})).error_code,1001);
  assert.equal(s.okPayment(payment({transaction_id:'other'})).error_code,1001);
  assert.equal(s.okPayment(payment({extra_attributes:'{"action":"reg_subscription"}'})).error_data,'unsupported_action');
  assert.equal(s.okPayment(payment({application_key:'other'})).error_data,'application_key_mismatch');
  const code=offer.bouquet.item_id;
  for(const transaction_id of ['9101','9102']){
    const body=payment({product_code:code,transaction_id,extra_attributes:JSON.stringify({label:'букет + ?',source:'shop'})});
    assert.equal(s.okPayment(body),true);
    assert.equal(s.okPayment(body),true);
  }
  assert.equal(s.shop(okLaunch,'9102').body.orderSku,code);
  assert.equal(s.shop(okLaunch).body.bouquetCount,2);
  assert.equal(s.shop(launch).body.bouquetCount,0);
  assert.equal(s.shop(launch).body.owned,false);
  const reopened=openStore(settings);
  try{assert.ok(reopened.shop(okLaunch).body.background);}finally{reopened.close();}
});

test('Versionless VK catalog retries and test confirmation',t=>{
  const {store}=fixture(t);
  const catalog={version:undefined,receiver_id:undefined,user_id:undefined,order_id:'2363479'};
  for(const notification_type of ['get_item_test','get_item']){
    assert.equal(store.callback(signed({...catalog,notification_type})).response.price,3);
    assert.equal(store.shop(launch).body.owned,false);
  }
  const order={version:undefined,order_id:'2363479'};
  assert.ok(store.callback(signed({...order,notification_type:'order_status_change'})).error);
  assert.ok(store.callback(signed({...order,receiver_id:undefined})).error);
  const receipt=store.callback(signed(order));
  assert.equal(receipt.response.order_id,2363479);
  assert.deepEqual(store.callback(signed(order)),receipt);
  assert.equal(store.shop(launch).body.owned,true);
});

test('Bouquets accumulate independently of the permanent theme and refunds remove one',async t=>{
  const {store,opts}=fixture(t);
  store.callback(signed());
  const counts=()=>store.shop(launch).body.bouquetCount;
  const order=id=>signed({item:'mushroom_bouquet',order_id:id});
  let next=900;
  const ui=themeShop({bridge:{supportsAsync:async()=>true,send:async(_method,p)=>{
    assert.equal(p.item,'mushroom_bouquet');
    const id=String(++next);
    const result=store.callback(order(id));
    assert.deepEqual(store.callback(order(id)),result);
    return {success:true,order_id:id};
  }},repeatable:true,initialized:true,canPay:()=>true,onChange:()=>{},load:async id=>store.shop(launch,id).body});
  await ui.refresh();
  for(const n of [1,2]){
    await ui.purchase();
    assert.equal(ui.state().stage,'available');
    assert.equal(counts(),n);
  }
  store.callback(signed({item:'mushroom_bouquet',order_id:'901',status:'refunded'}));
  const reopened=openStore(opts);
  try{
    assert.equal(reopened.shop(launch).body.bouquetCount,1);
    assert.equal(reopened.shop(launch).body.owned,true);
  }finally{reopened.close();}
});

test('Upgrading an existing database preserves VK and OK theme purchases',t=>{
  const dir=mkdtempSync(join(tmpdir(),'old-shop-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const file=join(dir,'db');
  const old=new DatabaseSync(file);
  old.exec(`CREATE TABLE vk_orders(id INTEGER PRIMARY KEY,app TEXT,mode TEXT,vk_order TEXT,recipient TEXT,payer TEXT,sku TEXT,vk_item TEXT,price INTEGER,status TEXT, UNIQUE(app,mode,vk_order));
    CREATE UNIQUE INDEX vk_owned ON vk_orders(app,mode,recipient,sku) WHERE status='chargeable';
    CREATE TABLE ok_payments(app TEXT,application_key TEXT,transaction_id TEXT,mode TEXT,uid TEXT,sku TEXT,amount INTEGER,PRIMARY KEY(application_key,transaction_id),UNIQUE(app,mode,uid,sku));
    INSERT INTO vk_orders VALUES(7,'123','test','873','456','456','moon_glade','517',3,'chargeable');
    INSERT INTO ok_payments VALUES('123','public-key','123456','test','456','moon_glade_ok_test',3);`);
  old.close();
  const upgraded=openStore({...config,file});
  try{
    assert.equal(upgraded.shop(launch).body.owned,true);
    assert.equal(upgraded.callback(signed()).response.app_order_id,7);
    const ok=createLaunchQuery({...params,vk_client:'ok',vk_ok_user_id:'456'},secret);
    assert.equal(upgraded.shop(ok).body.owned,true);
    assert.equal(upgraded.shop(ok).body.bouquetCount,0);
  }finally{upgraded.close();}
});

test('OK shop accepts signed millisecond and second launches with the same expiry',t=>{
  const {store}=fixture(t);
  const now=Date.now();
  const ok={...params,vk_client:'ok',vk_platform:'desktop_web_ok',vk_ok_user_id:'789',vk_ok_app_id:'12345'};
  const query=ts=>createLaunchQuery({...ok,vk_ts:String(ts)},secret);
  for(const ts of [now,Math.floor(now/1000)]){
    const result=store.shop(query(ts));
    assert.equal(result.status,200);
    assert.equal(result.body.user,'ok:789');
  }
  for(const ts of [now-7201000,now+61000])assert.equal(store.shop(query(ts)).status,401);
  assert.equal(store.shop(query(now).replace('vk_ok_user_id=789','vk_ok_user_id=790')).status,401);
});

test('OK product lookup accepts the linked OK app ID only for its signed catalog',t=>{
  const store=openStore({...config,app:'54949523',okKey:'public',okSecret:'local-ok'});
  t.after(()=>store.close());
  const request={app_id:'512005711541',site:'OK',method:'callbacks.getCustomProductInfo',
    notification_type:'get_item',item:'mushroom_bouquet_ok_test',version:undefined,
    user_id:undefined,receiver_id:undefined,order_id:undefined,status:undefined,item_id:undefined,item_price:undefined};
  for(const item of ['moon_glade_ok_test','mushroom_bouquet_ok_test']){
    const response=store.callback(signed({...request,item})).response;
    assert.equal(response.item_id,item);
    assert.equal(response.price,3);
    assert.ok(response.title);
  }
  for(const patch of [{app_id:'512005711542'},{site:'VK'},{notification_type:'order_status_change_test'}]){
    assert.equal(store.callback(signed({...request,...patch})).error.error_code,11);
  }
  assert.equal(store.callback(signed(request)+'x').error.error_code,10);
});
