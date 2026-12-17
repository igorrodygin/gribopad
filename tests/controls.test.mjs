import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source=['engine','controls'].map(name=>readFileSync(new URL('../src/'+name+'.js',import.meta.url),'utf8')).join('\n');
const {newRound,step,move,advance,keyAction,canReach,boardControls}=
  Function(source+'\nreturn {newRound,step,move,advance,keyAction,canReach,boardControls}')();

for(const code of ['ArrowDown','Space'])test(code+' scores the opening match once per press',()=>{
  const game=newRound(1);
  game.phase='falling';
  assert.equal(keyAction(code,false),'drop');
  step(game,true);
  assert.equal(game.score,30);
  advance(game,600);
  assert.equal(keyAction(code,true),null);
  assert.equal(game.turns,1);
  assert.equal(game.phase,'falling');
});

test('Arrows repeat horizontally. Power actions do not repeat.',()=>{
  assert.equal(keyAction('ArrowLeft',true),'left');
  assert.equal(keyAction('ArrowRight',true),'right');
  assert.equal(keyAction('KeyX',true),null);
  assert.equal(keyAction('KeyW',true),null);
});

function fixture(){
  const canvas={focus(){},setPointerCapture(){},
    getBoundingClientRect:()=>({left:10,right:290,top:15,bottom:375,width:280})};
  const game=newRound(1,false);
  game.phase='falling';
  const releases=[];
  const aim=boardControls(canvas,game,()=>true,x=>releases.push(x));
  function pointer(type,x,options={}){
    canvas['onpointer'+type]({pointerId:1,isPrimary:true,button:0,clientX:30+40*x,clientY:100,...options});
  }
  return {game,aim,pointer,releases};
}

test('Tap and drag each commit one column on release',()=>{
  const {game,aim,pointer,releases}=fixture();
  pointer('down',1);pointer('up',1);
  pointer('down',0);pointer('move',6);
  assert.equal(aim.preview(),6);
  assert.equal(game.piece.x,6);
  assert.deepEqual(releases,[1]);
  pointer('up',6);pointer('up',6);
  assert.deepEqual(releases,[1,6]);
  assert.equal(aim.preview(),null);
});

test('Cancelling, losing focus, leaving the board and secondary touches never throw',()=>{
  const {pointer,releases,aim}=fixture();
  pointer('down',2);pointer('cancel',2);pointer('up',2);
  pointer('down',1);aim.cancel();pointer('up',1);
  pointer('down',2);pointer('up',2,{clientY:375});
  pointer('down',4,{isPrimary:false});pointer('up',4);
  pointer('down',5,{button:2});pointer('up',5);
  assert.deepEqual(releases,[]);
});

test('Holding through an automatic landing cannot throw the next piece',()=>{
  const {pointer,releases,game}=fixture();
  pointer('down',1);
  while(!game.turns)advance(game,1100);
  pointer('up',1);
  assert.deepEqual(releases,[]);
});

test('Dragging cannot cross occupied cells or move past the board edge',()=>{
  const {game,pointer}=fixture();
  game.board[0][4]=1;
  for(const x of [null,-1,4,5,6,7])assert.equal(canReach(game,x),false);
  assert.equal(canReach(game,0),true);
  pointer('down',6);
  assert.equal(game.piece.x,3);
  move(game,1);
  assert.equal(game.piece.x,3);
});
