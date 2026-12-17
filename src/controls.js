const playKeys = {ArrowLeft:'left',ArrowRight:'right',ArrowDown:'drop',Space:'drop',KeyX:'swap',KeyW:'wind'};
function keyAction(code,repeat) {
  const action=playKeys[code];
  return repeat && action!=='left' && action!=='right' ? null : action;
}

// Dragging steers the falling piece. Never release a second mushroom if
// gravity finished the turn before the player lifted their finger.
function boardControls(canvas,game,active,release) {
  let press=null;
  function column(e) {
    const r=canvas.getBoundingClientRect();
    if(e.clientX<r.left || e.clientX>=r.right || e.clientY<r.top || e.clientY>=r.bottom)return null;
    return Math.floor((e.clientX-r.left)*COLS/r.width);
  }
  function current() {
    return press && active() && press.piece===game.piece && game.phase==='falling';
  }
  function cancel(){press=null;}
  function steer(e){
    if(!current() || press.id!==e.pointerId)return;
    press.x=column(e);
    if(canReach(game,press.x) && !game.guiding)game.piece.x=press.x;
  }
  canvas.onpointerdown=e=>{
    if(!active() || game.phase!=='falling' || !e.isPrimary || e.button!==0 || press)return;
    canvas.focus({preventScroll:true});
    canvas.setPointerCapture(e.pointerId);
    press={id:e.pointerId,piece:game.piece,x:null};
    steer(e);
  };
  canvas.onpointermove=steer;
  canvas.onpointercancel=canvas.onlostpointercapture=e=>{
    if(press?.id===e.pointerId)cancel();
  };
  canvas.onpointerup=e=>{
    if(press?.id!==e.pointerId)return;
    const x=current()?column(e):null;
    cancel();
    if(x!==null)release(x);
  };
  return {cancel,preview:()=>current()?press.x:null};
}
