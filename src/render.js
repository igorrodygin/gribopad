const el = id => document.getElementById(id);
const board = el('board'), ctx = board.getContext('2d');
const names = ['Мухомор', 'Сыроежка', 'Лисичка'];
const size = board.width / COLS;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const background = new Image();
background.src = forestSrc;
const sprites = [...art,icons.nut].map(src => {const im = new Image(); im.src = src; return im;});
const g = newRound();
let dropTrail = null;
const clamp = n => Math.max(0,Math.min(1,n));

function drawSprite(kind, x, y, scale=1, alpha=1) {
  const img=sprites[kind];
  if (!img.naturalWidth) return;
  const side=Math.round(size*scale);
  ctx.globalAlpha=alpha;
  ctx.drawImage(img,Math.round((x+.5)*size-side/2),Math.round((y+.5)*size-side/2),side,side);
  ctx.globalAlpha=1;
}
function rect(x,y,w,h,color) {
  ctx.fillStyle=color;
  ctx.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));
}
function sparkle(x,y,r,c) {
  rect(x-r,y-1,r*2,3,c);rect(x-1,y-r,3,r*2,c);
  if(r>4)rect(x-2,y-2,5,5,c);
}
function paintCell(x,y,kind,now) {
  const k = y*COLS+x;
  const hit = g.phase==='popping' && g.hits.includes(k);
  const t = g.clock / POP_MS;
  if (!hit) {
    // The offset is the distance this exact mushroom will fall after the wave.
    let fall=0;
    if(g.phase==='popping' && !reducedMotion.matches && t>.65) {
      const holes=g.hits.filter(p=>p>k && p%COLS===x).length;
      fall=holes*((t-.65)/.35)**2;
    }
    drawSprite(kind,x,y+fall);
    if(kind===ACORN && !reducedMotion.matches) {
      sparkle((x+.76)*size,(y+.28+fall)*size,4+2*Math.cos(now/245+x),'#fff4a2');
    }
    return;
  }
  if (reducedMotion.matches) return drawSprite(kind,x,y,1,1-t);
  const lift=Math.sin(clamp(t/.6)*Math.PI);
  if(t<.6) {
    drawSprite(kind,x,y-.17*lift,1+.14*lift,clamp((.6-t)*5));
    if(t<.42) {
      // Original match expression, shown only during the pop.
      const fy=(y+.48-.17*lift)*size;
      rect((x+.39)*size,fy,4,t>.28?2:5,'#52342c');
      rect((x+.56)*size,fy,4,t>.28?2:5,'#52342c');
      rect((x+.48)*size,fy+6,5,4,'#52342c');
    }
  }
  if(t>.25) {
    const p=(t-.25)/.75;
    ctx.globalAlpha=1-p;
    for(let j=0;j<8;j++) {
      const a=j*Math.PI/4+x;
      const px=(x+.5+Math.cos(a)*p*.87)*size;
      const py=(y+.4+Math.sin(a)*p*.9-.35*p+.55*p*p)*size;
      sparkle(px,py,6-4*p,['#ffd778','#fff9d0','#b1ef88'][j%3]);
    }
    ctx.globalAlpha=1;
  }
}
function render(now) {
  ctx.imageSmoothingEnabled=false;
  rect(0,0,board.width,board.height,'#173433');
  if(background.naturalWidth) ctx.drawImage(background,0,0,board.width,board.height);
  for(let y=0;y<ROWS;y++) for(let x=0;x<COLS;x++) {
    if((x+y)%2)rect(x*size,y*size,size,size,'#aae8db0b');
    if(g.board[y][x]!==null)rect(x*size+1,y*size+1,size-2,size-2,'#02262733');
  }
  for(let x=1;x<COLS;x++) rect(x*size,0,1,board.height,'#caeade24');
  for(let y=1;y<ROWS;y++) rect(0,y*size,board.width,1,'#caeade24');
  const pulse = reducedMotion.matches ? 0 : Math.sin(now/240);
  if(g.phase==='falling' || g.usingWind && g.phase==='popping') {
    const {y,kind}=g.piece, selection=aim.preview();
    const valid=selection!==null && canReach(g,selection) && (!g.guiding || selection===OPENING_COLUMN);
    const x=valid?selection:g.piece.x, land=landingRow(g,x);
    if(selection!==null && !valid)rect(selection*size,0,size,board.height,'#ff786334');
    rect(x*size,y*size,size,(land-y+1)*size,valid?'#aaf6b244':'#dbe9b716');
    if (land>y) {
      drawSprite(kind,x,land,.9,valid ? .62 : .28);
      rect((x+.21)*size,(land+.92)*size,.58*size,3,'#c6f1ca94');
      for(let i=y+1;i<land;i++)rect((x+.5)*size-2,(i+.5)*size,4,4,'#c9ffd04d');
    }
    // Later hints are optional. Keep the target on the actual board.
    let target=g.guiding ? OPENING_COLUMN : null;
    if(g.level===1 && tipTime>0 && tip){
      if(g.turns===1 && kind===1 && g.board[7][0]===1)target=0;
      if(g.turns===2 && kind===2 && g.board[6][6]===2)target=6;
    }
    if(target!==null) {
      let row=0;
      while(vacant(g,target,row+1))row++;
      const left=target*size, top=row*size;
      rect(left,top,size,size,'#f9c33648');
      ctx.strokeStyle='#ffe279';ctx.lineWidth=4;
      ctx.strokeRect(left+2,top+2,size-4,size-4);
      for(let i=0;i<4;i++)sparkle(left+(i%2)*size,top+Math.floor(i/2)*size,5+pulse*2,'#fff4b9');
    }
    drawSprite(kind,x,y);
  }
  // Animate the throw without delaying the next input or scoring twice.
  if(dropTrail) {
    const {x,y,row,start,kind}=dropTrail;
    const t=clamp((now-start)/140);
    if(reducedMotion.matches || t===1 || row===y)dropTrail=null;
    else {
      const at=y+(row-y)*t*t;
      ctx.globalAlpha=(1-t)*.44;
      for(let i=0;i<3;i++)rect((x+.24+i*.25)*size,(y+.5)*size,4,(at-y)*size,'#fff1a9');
      ctx.globalAlpha=1;
      drawSprite(kind,x,at);
    }
  }
  for(let y=0;y<ROWS;y++) for(let x=0;x<COLS;x++) {
    if(dropTrail && dropTrail.x===x && dropTrail.row===y)continue;
    if(g.board[y][x]!==null)paintCell(x,y,g.board[y][x],now);
  }
}
