// Short, independent rule illustrations. They never advance the paused round.
const demoArt={};
for(const key of ['drop','right','swap','wind','star','map','check','basket']){
  demoArt[key]=new Image();
  demoArt[key].src=icons[key];
}
let demoFrame;
function playExample(index) {
  cancelAnimationFrame(demoFrame);
  const canvas=el('demo'), pen=canvas.getContext('2d');
  const start=performance.now();
  const tween=(t,a,b)=>clamp((t-a)/(b-a));
  // Positions in the illustrations use a 10 by 4 grid.
  function draw(now){
    if(view!=='help' || index!==page || frozen)return;
    const t=reducedMotion.matches ? [1.5,1,1.8,.3,1.3,1.1,.4,2][index] : ((now-start)%3800)/1000;
    pen.clearRect(0,0,480,192);
    pen.imageSmoothingEnabled=false;
    function put(kind,x,y,scale=1,opacity=1) {
      const img=typeof kind==='number'?sprites[kind]:demoArt[kind];
      if(!img.naturalWidth || opacity<=0)return;
      const side=Math.round(scale*48);
      pen.globalAlpha=clamp(opacity);
      pen.drawImage(img,Math.round(x*48-side/2),Math.round(y*48-side/2),side,side);
      pen.globalAlpha=1;
    }
    function target(x,y,color='#ffe080'){
      pen.strokeStyle=color;
      pen.lineWidth=3;
      pen.strokeRect(x*48-24,y*48-24,48,48);
    }
    function label(str,x,y,alpha) {
      pen.fillStyle='#ffdf67';pen.font='700 35px Nunito,sans-serif';pen.textAlign='center';
      pen.globalAlpha=clamp(alpha);
      pen.fillText(str,x*48,y*48);pen.globalAlpha=1;
    }
    function match(kind,x,y,when) {
      const p=tween(t,when,when+.48);
      const lift=Math.sin(p*Math.PI);
      put(kind,x,y-.25*lift,1+.18*lift,1-p);
      if(p>0 && p<1) for(let i=0;i<6;i++){
        const angle=i*Math.PI/3;
        pen.fillStyle=i%2?'#ffe268':'#fffad4';
        pen.fillRect(Math.round((x+Math.cos(angle)*p*.72)*48),Math.round((y+Math.sin(angle)*p*.7)*48),5,5);
      }
    }
    if(index===0 || index===5) {
      const acorn=index===5, fall=tween(t,.45,1.13)**2;
      const x=acorn?4:5;
      if(t<1.4)target(x,2.85);
      match(0,x,.65+2.2*fall,1.62);
      match(0,acorn?5:4,2.85,1.62);match(0,6,2.85,1.62);
      if(acorn) {
        const down=tween(t,2.06,2.55)**2;
        put(ACORN,5,1.8+1.1*down,1.1,1-tween(t,2.8,3.05));
        put('check',5,2.7,1.3,tween(t,2.8,3.05));
      }else{
        label('+30',5,2.75-.5*tween(t,1.6,2.7),tween(t,1.65,1.95)-tween(t,3,3.55));
      }
    }else if(index===1) {
      const x=3+4*tween(t,.6,1.25), y=.82+2*tween(t,1.75,2.18)**2;
      target(7,2.82);put(1,7,2.82,1,.3);put(1,x,y,1.25);
      if(t<1.4)put('right',5.5,.85,.85,1-tween(t,.6,1.12));
      if(t>=1.4 && t<2.2)put('drop',7,1.86,.76,1-tween(t,1.8,2));
    }else if(index===2) {
      for(let i=0;i<5;i++)put(i%3,3+i,3.45);
      put(1,5,2.5);put(2,5,1.55);target(5,.55,'#ff885d');
      put(0,5,.55,1,tween(t,.6,.9));
      put('right',3.55,.55,.8);
    }else if(index===3) {
      const p=tween(t,.75,1.5)-tween(t,2.5,3.25);
      const arc=.78*Math.sin(p*Math.PI);
      put(0,3.15+p*3.7,2-arc,1.42);
      put(2,6.85-p*3.7,2+arc,1.42);
      put('swap',5,2,1.28,1-arc*1.2);
    }else if(index===4) {
      // The first horizontal match leaves a gap. The purple cap
      // above that gap settles between two other purple caps.
      match(1,3,3.15,2.4);match(1,4,3.15,2.4);
      match(1,5,2.1+1.05*tween(t,1.68,2.14)**2,2.4);
      match(0,5,3.15,1.24);match(0,6,3.15,1.24);
      match(0,7,.65+2.5*tween(t,.25,.9)**2,1.24);
      label('×1',6,1.7,tween(t,.9,1.12)-tween(t,1.7,2.1));
      label('×2',4,1.7,tween(t,2.1,2.35)-tween(t,3.2,3.65));
    }else if(index===6) {
      const wind=tween(t,.7,2.45);
      for(let i=0;i<5;i++)match(i%3,i+3,2.82,1+.27*i);
      for(let i=0;i<3;i++)put((i+2)%3,4+i,1.78+1.04*tween(t,1.73+i*.27,2.05+i*.27)**2);
      put('wind',1.5+7*wind,2.77,1.4,1-tween(t,2.65,3.31));
    }else{
      put('map',5,2.76,1.78);
      for(let i=0;i<3;i++){
        const p=tween(t,.2+i*.36,.52+i*.36);
        put('star',3.72+1.28*i,i===1?.78:1.18,p*1.2,p);
      }
    }
    if(!reducedMotion.matches)demoFrame=requestAnimationFrame(draw);
  }
  demoFrame=requestAnimationFrame(draw);
}
