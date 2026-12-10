import {themes, type PresetKey} from './themes.ts';

/** Paints the preset's scene (sky, sun, skyline or hills, grid floor) over the whole w × h canvas. */
export function drawBackground(ctx: CanvasRenderingContext2D, w: number, h: number, key: PresetKey): void {
 const t=themes[key];ctx.save();ctx.clearRect(0,0,w,h);
 const sky=ctx.createLinearGradient(0,0,0,h*.82);sky.addColorStop(0,t.sky[0]);sky.addColorStop(.57,t.sky[1]);sky.addColorStop(1,t.sky[2]);ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
 const horizon=h*.72,cx=w*.5,cy=h*.405,r=Math.min(w*.285,h*.38);
 const halo=ctx.createRadialGradient(cx,cy,r*.35,cx,cy,r*1.85);halo.addColorStop(0,t.sun[1]+'77');halo.addColorStop(1,t.sun[1]+'00');ctx.fillStyle=halo;ctx.fillRect(0,0,w,horizon);
 const sun=ctx.createLinearGradient(0,cy-r,0,cy+r);sun.addColorStop(0,t.sun[0]);sun.addColorStop(1,t.sun[1]);
 ctx.save();ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.clip();ctx.fillStyle=sun;
 if(key==='city')ctx.fillRect(cx-r,cy-r,r*2,r*2);
 else {ctx.fillRect(cx-r,cy-r,r*2,r*.9);for(let y=cy-r*.1;y<cy+r;y+=r*.113){const f=(y-cy+r)/(r*2);ctx.fillRect(cx-r,y,r*2,r*(.091-f*.04));}}
 ctx.restore();
 // Deterministic stars; the composition remains stable during editing.
 for(let i=0;i<65;i++){let x=((i*3571+137)%997)/997*w,y=((i*491+17)%887)/887*h*.5;ctx.fillStyle=`rgba(235,220,255,${.12+(i%4)*.08})`;ctx.fillRect(x,y,i%7===0?1.5:1,i%7===0?1.5:1);}
 if(key==='city'){
  for(let layer=0;layer<2;layer++)for(let i=0;i<26;i++){
   let bw=w/(20+(i%4)*3),bx=(i/25)*w-bw*.3,bh=h*(.045+((i*43+layer*71)%97)/97*.18);
   ctx.fillStyle=layer?'#0a102a':'#22264d';ctx.fillRect(bx,horizon-bh+layer*20,bw,bh+25);
   if(layer){ctx.fillStyle='#6bd9e145';for(let row=0;row<8;row++)for(let col=0;col<3;col++)if((row+col+i)%3)ctx.fillRect(bx+4+col*bw*.24,horizon-bh+28+row*bh*.09,Math.max(1,bw*.075),2);}
  }
 }else{
  for(let layer=0;layer<3;layer++){
   ctx.beginPath();ctx.moveTo(0,horizon+10);
   for(let i=0;i<=80;i++){const x=w*i/80;const y=horizon-h*(.015+layer*.008)-Math.abs(Math.sin(i*.27+layer*2)*Math.sin(i*.12+layer))*(layer===2?h*.055:h*.09);ctx.lineTo(x,y);}
   ctx.lineTo(w,horizon+20);ctx.closePath();ctx.fillStyle=key==='haze'?['#9c66b3','#794991','#4b326d'][layer]:['#e54ca8','#923a9c','#40216f'][layer];ctx.fill();
  }
 }
 const floor=ctx.createLinearGradient(0,horizon,0,h);floor.addColorStop(0,key==='haze'?'#573c79':'#1a1749');floor.addColorStop(1,key==='haze'?'#302144':'#080d27');ctx.fillStyle=floor;ctx.fillRect(0,horizon,w,h-horizon);
 ctx.strokeStyle=t.grid;ctx.lineWidth=Math.max(.7,w/1500);ctx.globalAlpha=key==='haze'?.25:.46;
 ctx.beginPath();for(let i=-12;i<=12;i++){ctx.moveTo(cx+i*w*.015,horizon);ctx.lineTo(cx+i*w*.16,h);}for(let j=0;j<=12;j++){const y=horizon+(h-horizon)*(j/12)**2.4;ctx.moveTo(0,y);ctx.lineTo(w,y);}ctx.stroke();
 ctx.globalAlpha=.8;ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(0,horizon);ctx.lineTo(w,horizon);ctx.stroke();
 // Light wisps across the horizon and a soft bottom vignette.
 for(let i=0;i<6;i++){ctx.globalAlpha=.06;ctx.fillStyle=t.rim?`rgb(${t.rim.join(',')})`:'#fff';ctx.fillRect(0,horizon+h*.009*i,w,1);}
 ctx.globalAlpha=1;const vig=ctx.createRadialGradient(w*.5,h*.45,w*.15,w*.5,h*.45,Math.max(w,h)*.78);vig.addColorStop(0,'#00000000');vig.addColorStop(1,'#05000c66');ctx.fillStyle=vig;ctx.fillRect(0,0,w,h);ctx.restore();
}
