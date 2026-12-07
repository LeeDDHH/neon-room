export const themes = {
 sunset:{title:'SUNSET DRIVE',light:'PINK / BLUE',tint:[88,78,216],rim:[255,169,228],sky:['#131a59','#6341bd','#f34eb4'],sun:['#ffc5c7','#ff49b5'],grid:'#40d9ef'},
 city:{title:'MIDNIGHT CITY',light:'CYAN / VIOLET',tint:[50,126,178],rim:[91,240,255],sky:['#050b24','#1a2252','#573271'],sun:['#5ce6ef','#6273dc'],grid:'#8d67ee'},
 haze:{title:'VIOLET HAZE',light:'LILAC / ROSE',tint:[136,89,193],rim:[255,189,228],sky:['#291847','#76509a','#e795bc'],sun:['#ffe0e1','#eab3ee'],grid:'#d49fe9'}
};
export const defaults={mood:55,shadow:35,rim:65,exposure:0,scale:100,x:0,y:0,direction:'back'};
export function boundsOf(alpha,width,height) {
 let x0=width,y0=height,x1=-1,y1=-1;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(alpha[y*width+x]>24){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}
 return x1<0?null:{x:x0,y:y0,w:x1-x0+1,h:y1-y0+1};
}
export function placement(bounds,width,height,settings) {
 const fit=Math.min(width*.64/bounds.w,height*.91/bounds.h)*settings.scale/100;
 return {s:fit,x:width/2-(bounds.x+bounds.w/2)*fit+width*settings.x/100,y:height*.975-(bounds.y+bounds.h)*fit+height*settings.y/100};
}
export function shadePixels(original,alpha,width,height,settings,theme,raw=false) {
 const out=new Uint8ClampedArray(original.length);
 const mood=raw?0:settings.mood/100*.48,shadow=raw?1:1-settings.shadow/100*.77;
 const exposure=raw?1:2**(settings.exposure/50),strength=raw?0:settings.rim/100;
 const radius=Math.max(2,Math.round(Math.max(width,height)*.006));
 const at=(x,y)=>x<0||x>=width||y<0||y>=height?0:alpha[y*width+x];
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const p=y*width+x,i=p*4,a=alpha[p];out[i+3]=Math.min(a,original[i+3]);
  if(!a)continue;
  const lum=.2126*original[i]+.7152*original[i+1]+.0722*original[i+2];
  let edge=0;
  if(strength){
   let other;
   if(settings.direction==='left')other=Math.min(at(x-radius,y),at(x-radius,y-radius));
   else if(settings.direction==='right')other=Math.min(at(x+radius,y),at(x+radius,y-radius));
   else other=Math.min(at(x-radius,y),at(x+radius,y),at(x,y-radius));
   edge=Math.max(0,(a-other)/255)*strength*.92;
  }
  for(let c=0;c<3;c++){
   const colored=(original[i+c]*(1-mood)+lum*(theme.tint[c]/128)*mood)*shadow*exposure;
   out[i+c]=colored*(1-edge)+theme.rim[c]*edge;
  }
 }
 return out;
}
export function drawBackground(ctx,w,h,key) {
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
