import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {BridgeSimulator} from './bridge-simulator.mjs';

const sources=['engine','progress','platform'].map(k=>readFileSync(new URL('../src/'+k+'.js',import.meta.url),'utf8'));
const {stages,newRound,step,advance,move,resolveBoard,findMatches,emptyBoard,ACORN,WIND_COST,
  starsFor,progressOf,swapNext,blowWind,trackRound,currentLevel,readTrail,connectPlatform}=
  Function(sources.join('\n')+'\nreturn {stages,newRound,step,advance,move,resolveBoard,findMatches,emptyBoard,ACORN,WIND_COST,starsFor,progressOf,swapNext,blowWind,trackRound,currentLevel,readTrail,connectPlatform}')();

function play(n,teach=false) {
  const g=newRound(n,teach);g.phase='falling';return g;
}
function drop(g,x) {
  const dx=x-g.piece.x;
  for(let i=0;i<Math.abs(dx);i++)move(g,Math.sign(dx));
  step(g,true);
  while(g.phase==='popping')advance(g,600);
}
test('Every clearing opens without a pre-existing match or blocked spawn',()=>{
  for(const [i,stage] of stages.entries()){
    const g=play(i+1);
    assert.equal(g.board[0][3],null);
    assert.deepEqual(findMatches(g.board),[]);
    assert.equal(g.board.flat().filter(v=>v===ACORN).length,stage.goal==='nuts'?stage.target:0);
    assert.equal(progressOf(g),0);
    assert.ok(stage.par[0]<stage.par[1]);
    assert.ok(g.board.flat().every(v=>v===null || [0,1,2,ACORN].includes(v)));
  }
});
test('Three opening moves win the first clearing. Replays never take away a star or duplicate a prize',()=>{
  const g=play(1,true), trail=readTrail();
  move(g,-1);step(g,true);assert.equal(g.turns,0);
  drop(g,3);assert.equal(trackRound(g,trail).length,1);assert.equal(currentLevel(trail),1);
  drop(g,0);drop(g,6);
  assert.equal(g.phase,'won');assert.equal(g.score,90);assert.equal(starsFor(g),3);
  assert.equal(trackRound(g,trail).length,1);assert.equal(currentLevel(trail),2);
  g.turns=10;assert.equal(starsFor(g),2);
  g.turns=11;assert.equal(starsFor(g),1);
  assert.deepEqual(trackRound(g,trail),[]);assert.equal(trail.stars[0],3);
});
test('Swap exchanges the actual two pieces once per drop, preserving the fall clock',()=>{
  const g=play(2),{next}=g,first=g.piece.kind;
  advance(g,720);assert.ok(swapNext(g));
  assert.deepEqual([g.piece.kind,g.next,g.clock],[next,first,720]);
  assert.equal(swapNext(g),false);
  step(g,true);assert.equal(swapNext(g),false);
  assert.equal(progressOf(g),4);assert.equal(g.phase,'popping');advance(g,600);
  assert.equal(g.piece.kind,first);assert.equal(g.swapped,false);
  assert.ok(swapNext(g));
  assert.equal(swapNext(play(1,true)),false);
});
test('Acorns are never a line and only count on arrival at the base',()=>{
  const g=play(3);
  const b=emptyBoard();b[7].fill(ACORN);
  assert.deepEqual(findMatches(b),[]);
  step(g);assert.equal(g.nuts,0);
  drop(g,2);assert.equal(g.nuts,1);assert.equal(g.phase,'falling');
  drop(g,5);
  assert.equal(progressOf(g),2);assert.equal(g.phase,'won');
  assert.equal(g.picked,6);assert.equal(g.score,60);
});
test('Wind removes exactly the nonempty bottom cells, keeps the swap and cannot recharge itself',()=>{
  const g=play(2);
  assert.equal(blowWind(g),false);
  swapNext(g);
  const piece=structuredClone(g.piece),next=g.next;
  g.charge=WIND_COST;g.board=emptyBoard();
  assert.equal(blowWind(g),false);assert.equal(g.charge,WIND_COST);
  g.board[8][0]=1;g.board[8][2]=0;g.board[8][4]=2;
  g.board[7][2]=ACORN;g.board[7][4]=1;
  assert.ok(blowWind(g));assert.equal(blowWind(g),false);
  advance(g,600);assert.equal(g.charge,0);assert.equal(g.winds,1);
  assert.equal(g.turns,0);assert.equal(g.nuts,1);assert.equal(g.score,30);
  assert.deepEqual(g.board[8],[null,null,null,null,1,null,null]);
  assert.deepEqual(g.piece,piece);assert.equal(g.next,next);assert.equal(g.swapped,true);
  assert.deepEqual(g.counts,[1,1,1]);
});
test('A winning cascade is scored in full and wind alone never earns a four-in-a-row badge',()=>{
  const g=play(4);g.score=200;g.board=emptyBoard();
  g.board[8][0]=0;g.board[8][1]=0;
  for(const y of [6,7,8])g.board[y][2]=1;
  g.board[5][2]=0;resolveBoard(g);
  assert.equal(g.phase,'popping');advance(g,600);
  assert.equal(g.chain,2);assert.equal(g.score,290);advance(g,600);
  assert.equal(g.phase,'won');assert.equal(g.charge,6);
  const h=play(0),trail=readTrail();h.charge=12;
  blowWind(h);trackRound(h,trail);
  assert.ok(trail.awards & 16);assert.equal(trail.awards & 2,0);
});
test('All clearings and 27 stars are separate achievements',()=>{
  const trail=readTrail(),g=play(9);trail.stars.fill(3,0,8);
  g.phase='won';g.turns=99;
  trackRound(g,trail);
  assert.ok(trail.awards & 128);assert.equal(trail.awards & 256,0);
  g.turns=10;trackRound(g,trail);
  assert.ok(trail.awards & 256);assert.equal(currentLevel(trail),9);
});
test('Partial or malformed browser data cannot create medals or invalid level ratings',()=>{
  assert.deepEqual(readTrail('broken'),readTrail());
  const v=readTrail('{"awards":-1,"lessons":true,"stars":[4,null,1.5,-3,2,"3"]}');
  assert.deepEqual(v,{stars:[0,0,0,0,2,0,0,0,0],awards:0,lessons:0});
});

const init='VKWebAppInit',get='VKWebAppStorageGet',set='VKWebAppStorageSet';
const best='gribopad_best_v1',trailKey='gribopad_trail_v1';
const launch=new URLSearchParams({vk_app_id:'44',vk_user_id:'55',sign:'fixture'});
function open(t,cache=new Map(),support={}){
  const sim=new BridgeSimulator({support:{[init]:true,[get]:true,[set]:true,...support}});
  t.after(()=>sim.dispose());
  const local={getItem:k=>cache.get(k),setItem:(k,v)=>cache.set(k,v)};
  const app=connectPlatform(sim.bridge,local,()=>{},{launch,onTrail(){}});
  return {sim,app,cache};
}
function cloud(value) {return {keys:[{key:best,value:'150'},{key:trailKey,value}]};}
test('A late read merges stars and medals, queued snapshots stay ordered, another device restores both',async t=>{
  const {sim,app}=open(t);
  (await sim.waitForCall(init)).resolve({result:true});
  const read=await sim.waitForCall(get);assert.deepEqual(read.params,{keys:[best,trailKey]});
  await app.checkpoint({stars:[3],awards:1,lessons:1});
  read.resolve(cloud(JSON.stringify({stars:[1,2],awards:8,lessons:2})));
  const a=await sim.waitForCall(set);assert.equal(a.params.key,trailKey);
  assert.deepEqual(JSON.parse(a.params.value),{stars:[3,2,0,0,0,0,0,0,0],awards:9,lessons:3});
  await app.checkpoint({stars:[1,3],awards:32,lessons:1});
  a.resolve({result:true});
  const b=await sim.waitForCall(set);
  assert.equal(JSON.parse(b.params.value).stars[1],3);assert.ok(Buffer.byteLength(b.params.value)<4096);
  b.resolve({result:true});await app.ready;sim.assertComplete();
  const fresh=open(t);
  (await fresh.sim.waitForCall(init)).resolve({result:true});
  (await fresh.sim.waitForCall(get)).resolve(cloud(b.params.value));
  await fresh.app.ready;
  assert.equal(fresh.app.best,150);assert.equal(fresh.app.trail.awards,41);
  assert.deepEqual(fresh.app.trail,app.trail);fresh.sim.assertComplete();
});
for(const mode of ['no storage','read rejected','set unsupported','set false','set rejected']){
  test('Trail is scoped and restored locally on '+mode,async t=>{
    const {sim,app,cache}=open(t,new Map(),{[get]:mode!=='no storage',[set]:mode!=='set unsupported'});
    (await sim.waitForCall(init)).resolve({result:true});
    if(mode!=='no storage'){
      const r=await sim.waitForCall(get);
      if(mode==='read rejected')r.reject(Error('denied'));else r.resolve(cloud(''));
    }
    await app.ready;
    const saving=app.checkpoint({stars:[2],awards:8});
    if(mode==='set false'||mode==='set rejected'){
      const w=await sim.waitForCall(set);
      if(mode==='set false')w.resolve({result:false});else w.reject(Error('failed'));
    }
    await saving;
    assert.equal(JSON.parse(cache.get(trailKey+'_44_55')).stars[0],2);
    assert.equal(cache.has(trailKey),false);
    sim.assertComplete();
    const again=open(t,cache);
    (await again.sim.waitForCall(init)).resolve({result:false});
    await again.app.ready;
    assert.equal(again.app.trail.awards,8);again.sim.assertComplete();
  });
}
test('OK clients without Storage use the OK identity and never read VK or guest cache',async()=>{
  const cache=new Map();
  const local={getItem:k=>cache.get(k),setItem:(k,v)=>cache.set(k,v)};
  const offline={send:async()=>({result:false})};
  const openLocal=query=>connectPlatform(offline,local,()=>{},{launch:query,onTrail(){}});
  const ok=new URLSearchParams({vk_app_id:'44',vk_client:'ok',vk_ok_user_id:'55',sign:'fixture'});
  const player=openLocal(ok);
  await player.checkpoint({stars:[2],awards:1});
  await player.record(30);
  assert.equal(openLocal(ok).trail.stars[0],2);
  assert.equal(openLocal(ok).best,30);
  assert.equal(openLocal(launch).trail.stars[0],0);
  assert.equal(openLocal(launch).best,0);
  assert.equal(openLocal(new URLSearchParams()).trail.awards,0);
  ok.append('vk_ok_user_id','55');
  assert.equal(openLocal(ok).best,0);
});
test('Closing a round while a cloud save is pending flushes the final stars before the cooldown',async t=>{
  const sim=new BridgeSimulator({support:{[init]:true,[get]:true,[set]:true}});
  t.after(()=>sim.dispose());
  const app=connectPlatform(sim.bridge,null,()=>{},{launch,onTrail(){},saveInterval:10000});
  (await sim.waitForCall(init)).resolve({result:true});
  (await sim.waitForCall(get)).resolve(cloud(''));
  await app.ready;
  const first=app.checkpoint({awards:1});
  const writing=await sim.waitForCall(set);
  await app.checkpoint({stars:[3],awards:33});
  await app.record(220);
  app.sync();
  writing.resolve({result:true});
  const stars=await sim.waitForCall(set);
  assert.equal(JSON.parse(stars.params.value).stars[0],3);
  stars.resolve({result:true});
  const score=await sim.waitForCall(set);
  assert.deepEqual(score.params,{key:best,value:'220'});score.resolve({result:true});
  await first;sim.assertComplete();
});
