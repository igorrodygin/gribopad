import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {BridgeSimulator} from './bridge-simulator.mjs';
function source(name, exports) {
  return Function(readFileSync(new URL('../src/'+name,import.meta.url),'utf8')+'\nreturn {'+exports+'}')();
}
const {newRound,emptyBoard,findMatches,step,move,advance,resolveBoard,settle}=source('engine.js','newRound,emptyBoard,findMatches,step,move,advance,resolveBoard,settle');
const {connectPlatform}=source('platform.js','connectPlatform');
const init='VKWebAppInit', get='VKWebAppStorageGet', set='VKWebAppStorageSet', key='gribopad_best_v1';
const vkLaunch = (app='12', user='34') => new URLSearchParams({vk_app_id:app,vk_user_id:user,sign:'fixture'});
function create(support={}) {
  return new BridgeSimulator({support:{[init]:true,[get]:true,[set]:true,...support},responseTimeoutMs:500});
}
test('Opening match, particles phase, settling and next piece',()=>{
  const g=newRound(),next=g.next;
  assert.deepEqual(findMatches(g.board),[]);g.phase='falling';step(g,true);
  assert.equal(g.phase,'popping');assert.equal(g.score,30);
  advance(g,599);assert.equal(g.phase,'popping');advance(g,1);
  assert.equal(g.phase,'falling');assert.equal(g.piece.kind,next);assert.deepEqual(findMatches(g.board),[]);
});
test('Crossing lines count once; diagonals alone do not score',()=>{
  const b=emptyBoard();
  for(const [x,y] of [[2,5],[2,6],[2,7],[1,6],[3,6],[4,6]])b[y][x]=1;
  assert.equal(findMatches(b).length,6);settle(b,findMatches(b));
  b[8][0]=0;b[7][1]=0;b[6][2]=0;assert.deepEqual(findMatches(b),[]);
});
test('Gravity creates a second match with a double multiplier',()=>{
  const g=newRound();g.board=emptyBoard();g.guiding=false;
  g.board[8][0]=0;g.board[8][1]=0;
  for(const y of [8,7,6])g.board[y][2]=1;
  g.board[5][2]=0;resolveBoard(g);advance(g,600);
  assert.equal(g.chain,2);assert.equal(g.score,90);advance(g,600);assert.equal(g.picked,6);
});
test('Wall, occupied cell, natural fall, and blocked spawn',()=>{
  const g=newRound();g.guiding=false;g.board=emptyBoard();g.phase='falling';g.piece.x=0;move(g,-1);
  assert.equal(g.piece.x,0);g.board[0][1]=2;move(g,1);assert.equal(g.piece.x,0);
  advance(g,1100);assert.equal(g.piece.y,1);
  g.board[0][3]=1;step(g,true);assert.equal(g.phase,'over');
});
for(const mode of ['false','reject','timeout'])test('Init first, fallback on '+mode,async()=>{
  const sim=create();
  try {
    const app=connectPlatform(sim.bridge,null,()=>{},{timeout:30,launch:vkLaunch()});
    const call=await sim.waitForCall(init);assert.equal(sim.getLog()[0].method,init);
    if(mode==='false')call.resolve({result:false});
    if(mode==='reject')call.reject(new Error('failure'));
    assert.equal(await app.ready,'local');if(mode==='timeout')call.resolve({result:true});
    assert.equal(sim.getCalls(get).length,0);sim.assertComplete();
  }finally{sim.dispose();}
});
test('Record moves between instances with empty local storage; late data and queued writes',async()=>{
  let saved='20';
  for(const fresh of [false,true]){
    const sim=create();
    try{
      const app=connectPlatform(sim.bridge,null,()=>{},{launch:vkLaunch()});
      (await sim.waitForCall(init)).resolve({result:true});assert.equal(sim.getLog()[0].method,init);
      const read=await sim.waitForCall(get);assert.deepEqual(read.params,{keys:[key]});
      if(!fresh)await app.record(30);
      read.resolve({keys:[{key,value:saved}]});
      if(!fresh){
        const first=await sim.waitForCall(set);assert.deepEqual(first.params,{key,value:'30'});
        await app.record(60);first.resolve({result:true});
        const next=await sim.waitForCall(set);assert.equal(next.params.value,'60');
        saved=next.params.value;next.resolve({result:true});
      }
      assert.equal(await app.ready,'connected');assert.equal(app.best,60);sim.assertComplete();
    }finally{sim.dispose();}
  }
});
for(const mode of ['unsupported','read error','write unsupported','write false','write error'])test('Local record survives '+mode,async()=>{
  const sim=create({[get]:mode!=='unsupported',[set]:mode!=='write unsupported'});
  try{
    const storage=new Map();const app=connectPlatform(sim.bridge,{setItem:(k,v)=>storage.set(k,v),getItem:k=>storage.get(k)},()=>{},{launch:vkLaunch()});
    (await sim.waitForCall(init)).resolve({result:true});
    if(mode!=='unsupported'){
      const read=await sim.waitForCall(get);
      if(mode==='read error')read.reject(new Error('refused'));else read.resolve({keys:[{key,value:''}]});
    }
    await app.ready;const op=app.record(100);
    if(mode==='write false'||mode==='write error'){
      const write=await sim.waitForCall(set);
      if(mode==='write false')write.resolve({result:false});else write.reject(new Error('failed'));
    }else assert.equal(sim.getCalls(set).length,0);
    await op;assert.equal(storage.get(key+'_12_34'),'100');assert.equal(app.best,100);sim.assertComplete();
  }finally{sim.dispose();}
});

test('Opening waits for the player to align and drop, even after a long pause',()=>{
  const g=newRound();g.phase='falling';
  for(let i=0;i<1200;i++)advance(g,100);
  assert.deepEqual([g.piece.x,g.piece.y,g.score],[3,0,0]);
  move(g,-1);
  step(g,true);assert.equal(g.guiding,true);
  move(g,1);advance(g,20000);assert.equal(g.score,0);
  step(g,true);assert.equal(g.guiding,false);assert.equal(g.score,30);
  advance(g,600);advance(g,1100);assert.equal(g.piece.y,1);
});
test('A → B → A, another app, malformed launch and legacy guest all keep separate scores',async()=>{
  const cache=new Map([[key,'90']]);
  const local={getItem:k=>cache.get(k),setItem:(k,v)=>cache.set(k,v)};
  const cloud=new Map();const writes=[];
  async function open(launch) {
    const who=launch.get('vk_app_id')+'/'+launch.get('vk_user_id');
    const bridge={supportsAsync:async()=>true,send:async(method,params)=>{
      if(method===get)return {keys:[{key,value:cloud.get(who)??''}]};
      if(method===set){writes.push(who);cloud.set(who,params.value);}
      return {result:true};
    }};
    const account=connectPlatform(bridge,local,()=>{},{launch});
    await account.ready;return account;
  }
  const a=await open(vkLaunch());assert.equal(a.best,0);await a.record(30);
  assert.equal((await open(vkLaunch('12','99'))).best,0);
  assert.equal((await open(vkLaunch('77','34'))).best,0);
  assert.equal((await open(vkLaunch())).best,30);
  const guest=await open(new URLSearchParams());assert.equal(guest.best,90);await guest.record(100);
  const incomplete=await open(new URLSearchParams('vk_app_id=12'));
  assert.equal(incomplete.best,0);await incomplete.record(5);
  assert.deepEqual(writes,['12/34']);assert.equal(cache.get(key),'100');
  // Reopen A offline: the local fallback is scoped, too.
  const offline=connectPlatform({send:async()=>({result:false})},local,()=>{},{launch:vkLaunch()});
  await offline.ready;assert.equal(offline.best,30);
});
