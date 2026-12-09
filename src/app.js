import {themes,defaults,boundsOf,placement,shadePixels,drawBackground} from './core.js';
import {languages,storageKey,pickLanguage,translate} from './i18n.js';

// Language: a saved choice wins, otherwise the browser language decides (ja* -> ja, else ko).
let lang=(()=>{let stored=null;try{stored=localStorage.getItem(storageKey);}catch{}return pickLanguage({stored,browser:navigator.language});})();
const t=(key,params)=>translate(lang,key,params);
// Elements carry data-i18n (text; keys ending in "Html" are trusted markup), optional data-i18n-params (JSON)
// and data-i18n-attr ("attr:key;attr:key"), so a language switch can re-render dynamic text too.
function localize(el){
 const key=el.dataset.i18n;
 if(key){const params=el.dataset.i18nParams?JSON.parse(el.dataset.i18nParams):undefined,text=t(key,params);if(key.endsWith('Html'))el.innerHTML=text;else el.textContent=text;}
 if(el.dataset.i18nAttr)for(const pair of el.dataset.i18nAttr.split(';')){const [attr,k]=pair.split(':');el.setAttribute(attr,t(k));}
}
function setText(el,key,params){el.dataset.i18n=key;if(params)el.dataset.i18nParams=JSON.stringify(params);else delete el.dataset.i18nParams;localize(el);}
function setRaw(el,text){delete el.dataset.i18n;delete el.dataset.i18nParams;el.textContent=text;}
function applyLanguage(){
 document.documentElement.lang=lang;
 document.querySelectorAll('[data-i18n],[data-i18n-attr]').forEach(localize);
 document.querySelectorAll('#lang-switch [data-lang]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.lang===lang)));
 document.documentElement.classList.remove('i18n-pending');
}
function setLanguage(next){if(!languages.includes(next))return;try{localStorage.setItem(storageKey,next);}catch{}if(next===lang)return;lang=next;applyLanguage();}
const fail=key=>Object.assign(new Error(key),{i18nKey:key});

const $=id=>document.getElementById(id),canvas=$('canvas'),ctx=canvas.getContext('2d');
const makeCanvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
const state={...defaults,preset:'sunset',raw:false,ratio:'3:2',source:null,original:null,alpha:null,bounds:null,revision:0,sourceId:0,busy:false,demo:true,worker:null,shaded:null,shadeKey:'',pending:false};
const ranges=['mood','shadow','rim','exposure','scale','pos-x','pos-y'];
let renderFrame=0,activeCancel=null,toastTimer;
function notify(key,params){setText($('toast'),key,params);$('toast').classList.remove('hidden');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.add('hidden'),4200);}
function status(key,params,error=false){setText($('status'),key,params);$('status').classList.toggle('error',error);}
function syncControls(){
 for(const id of ranges){const key=id==='pos-x'?'x':id==='pos-y'?'y':id;$(id).value=state[key];$(id+'-out').value=state[key]+(id==='scale'?'%':'');setFill($(id));}
 $('direction').value=state.direction;$('compare').setAttribute('aria-pressed',String(state.raw));
 const t=themes[state.preset];$('canvas-caption').textContent=t.title;$('light-name').textContent=t.light;
 $('swatch-a').style.background=`rgb(${t.rim.join(',')})`;$('swatch-b').style.background=`rgb(${t.tint.join(',')})`;
 document.querySelectorAll('.preset').forEach(el=>{const active=el.dataset.preset===state.preset;el.classList.toggle('selected',active);el.setAttribute('aria-pressed',String(active));});
 $('retry').disabled=state.demo||state.busy||!state.source;$('mask-open').disabled=state.busy||!state.source;$('export').disabled=state.busy||!state.bounds;
}
function setFill(input){const f=(Number(input.value)-Number(input.min))/(Number(input.max)-Number(input.min))*100;input.style.setProperty('--fill',`${f}%`);}
function requestRender(){if(!renderFrame)renderFrame=requestAnimationFrame(()=>{renderFrame=0;render();});}
function shade(){
 if(!state.source)return null;
 const key=[state.revision,state.preset,state.raw,state.mood,state.shadow,state.rim,state.exposure,state.direction].join('/');
 if(state.shadeKey!==key){
  const {width:w,height:h}=state.source;
  const pixels=shadePixels(state.original.data,state.alpha,w,h,state,themes[state.preset],state.raw);
  state.shaded=makeCanvas(w,h);state.shaded.getContext('2d').putImageData(new ImageData(pixels,w,h),0,0);state.shadeKey=key;
 }
 return state.shaded;
}
function render(target=canvas){
 const c=target.getContext('2d'),w=target.width,h=target.height;drawBackground(c,w,h,state.preset);
 if(!state.bounds)return;
 const subject=shade(),p=placement(state.bounds,w,h,state);c.save();c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
 c.drawImage(subject,p.x,p.y,subject.width*p.s,subject.height*p.s);c.restore();
}
function setRatio(value){state.ratio=value;const [a,b]=value.split(':').map(Number);const w=a>=b?1440:Math.round(1440*a/b),h=a>=b?Math.round(1440*b/a):1440;canvas.width=w;canvas.height=h;
 const ow=a>=b?1920:Math.round(1920*a/b),oh=a>=b?Math.round(1920*b/a):1920;
 $('dimensions').textContent=`${ow} × ${oh}`;$('export-size').textContent=`${ow} × ${oh}`;
 // Phone and desktop layouts give the stage a fixed height, so the canvas fits whatever space is left.
 const phone=window.innerWidth<681;
 const maxPreviewHeight=phone?Math.max(100,containerHeight()-16):window.innerWidth>1020?Math.max(180,containerHeight()-48):650;
 const container=$('stage');const maxWidth=container.clientWidth-(phone?16:52);
 document.querySelector('.canvas-wrap').style.width=`${Math.max(100,Math.min(maxWidth,maxPreviewHeight*a/b))}px`;
 requestRender();
}
function containerHeight(){return $('stage').clientHeight;}
function resetPlacement(){state.scale=100;state.x=0;state.y=0;syncControls();requestRender();}
function resetLights(){for(const k of ['mood','shadow','rim','exposure','direction'])state[k]=defaults[k];state.raw=false;syncControls();requestRender();}
async function decode(blob){const url=URL.createObjectURL(blob);try{return await new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>reject(fail('errorDecode'));i.src=url;});}finally{URL.revokeObjectURL(url);}}
function installSource(img,name,demo){
 const scale=Math.min(1,1600/Math.max(img.naturalWidth,img.naturalHeight));const w=Math.max(1,Math.round(img.naturalWidth*scale)),h=Math.max(1,Math.round(img.naturalHeight*scale));
 const source=makeCanvas(w,h),sctx=source.getContext('2d',{willReadFrequently:true});sctx.drawImage(img,0,0,w,h);
 const original=sctx.getImageData(0,0,w,h),alpha=new Uint8ClampedArray(w*h);let transparent=0;
 for(let i=0;i<alpha.length;i++){alpha[i]=original.data[i*4+3];if(alpha[i]<250)transparent++;}
 const bounds=boundsOf(alpha,w,h);if(!bounds)throw fail('errorTransparent');
 Object.assign(state,{source,original,alpha,bounds,demo,revision:state.revision+1,shaded:null,shadeKey:'',raw:false});
 if(demo){setText($('source-name'),'sampleName');setText($('source-kind'),'sampleKind');}else{setRaw($('source-name'),name);setRaw($('source-kind'),`${w} × ${h}`);}
 resetPlacement();return transparent/alpha.length>.02;
}
function cancelProcessing(silent=false){if(activeCancel){activeCancel();if(!silent)status('statusCancelled',null,true);}}
async function loadImage(file,demo=false){
 if(!file)return;
 if(!demo&&!['image/png','image/jpeg','image/webp','image/avif'].includes(file.type)){notify('errorFileType');return;}
 if(file.size>20*1024*1024){notify('errorFileSize');return;}
 cancelProcessing(true);const id=++state.sourceId;
 try{
  const img=await decode(file);if(id!==state.sourceId)return;
  if(img.naturalWidth*img.naturalHeight>60_000_000)throw fail('errorTooLarge');
  const transparent=installSource(img,demo?'':file.name,demo);
  if(demo){status('statusSample');syncControls();requestRender();return;}
  if(transparent){status('statusTransparent');syncControls();requestRender();return;}
  status('statusSegmenting');await segment(id);
 }catch(error){if(id===state.sourceId){const key=error.i18nKey||'errorProcess';status(key,null,true);notify(key);}}
 finally{if(id===state.sourceId){syncControls();requestRender();}}
}
// The segmentation worker is kept between runs: imgly memoizes model loading per worker, so only the first
// run pays for reading the model and creating the inference session. Cancel, timeout and errors terminate it
// (the only way to stop inference); the next run then starts a fresh worker.
let segWorker=null,segJob=0;
function dropWorker(){segWorker?.terminate();segWorker=null;state.worker=null;}
async function segment(sourceId=state.sourceId){
 if(!state.source||state.busy)return;
 state.busy=true;state.raw=false;syncControls();$('processing').classList.remove('hidden');setText($('process-title'),'processFinding');setText($('process-detail'),'processFindingDetail');
 const started=performance.now(),job=++segJob;let interval,timeout;
 try{
  const mask=await new Promise(async(resolve,reject)=>{
   let settled=false;
   const end=(error,result)=>{if(settled)return;settled=true;clearTimeout(timeout);clearInterval(interval);if(segWorker){segWorker.onmessage=null;segWorker.onerror=null;}if(error)dropWorker();activeCancel=null;error?reject(error):resolve(result);};
   activeCancel=()=>end(new Error('cancelled'));
   const tick=()=>{setText($('elapsed'),'elapsed',{seconds:Math.floor((performance.now()-started)/1000)});};tick();interval=setInterval(tick,250);
   timeout=setTimeout(()=>end(new Error('timeout')),60_000);
   try{
    if(!segWorker){segWorker=new Worker(new URL('./segment-worker.js',import.meta.url),{type:'module'});state.worker=segWorker;}
    const worker=segWorker;
    worker.onerror=event=>{event.preventDefault();end(new Error('worker'));};
    worker.onmessage=({data})=>{
     if(data.id!==job)return;
     if(sourceId!==state.sourceId)return end(new Error('cancelled'));
     if(data.type==='result')end(null,data.blob);
     else if(data.type==='error')end(new Error(data.message));
     else if(data.type==='progress'){
      if(data.key.startsWith('compute:')){setText($('process-title'),'processSeparating');setText($('process-detail'),'processSeparatingDetail');}
      else if(data.total>0)setText($('process-detail'),'processDownload',{current:(data.current/1048576).toFixed(1),total:(data.total/1048576).toFixed(1)});
     }
    };
    const blob=await new Promise(resolveBlob=>state.source.toBlob(resolveBlob,'image/png'));if(!blob)throw new Error('encode');if(!settled)worker.postMessage({id:job,blob});
   }catch(error){end(error);}
  });
  if(sourceId!==state.sourceId)return;
  const img=await decode(mask);const m=makeCanvas(state.source.width,state.source.height),mctx=m.getContext('2d',{willReadFrequently:true});mctx.drawImage(img,0,0,m.width,m.height);const pixels=mctx.getImageData(0,0,m.width,m.height).data,alpha=new Uint8ClampedArray(m.width*m.height);
  for(let i=0;i<alpha.length;i++)alpha[i]=Math.min(pixels[i*4+3],state.original.data[i*4+3]);
  const bounds=boundsOf(alpha,m.width,m.height);if(!bounds)throw new Error('empty-mask');
  state.alpha=alpha;state.bounds=bounds;state.revision++;resetPlacement();
  const seconds=((performance.now()-started)/1000).toFixed(1);status('statusSegmented',{seconds});notify('notifyReady');
 }catch(error){
  if(sourceId!==state.sourceId)return;
  if(error.message==='cancelled')return;
  status(error.message==='timeout'?'statusTimeout':'statusSegmentFailed',null,true);
  console.warn('Segmentation did not complete:',error.message);
 }finally{clearTimeout(timeout);clearInterval(interval);state.busy=false;activeCancel=null;$('processing').classList.add('hidden');syncControls();requestRender();}
}
async function useSample(){cancelProcessing(true);const blob=await(await fetch('/sample.svg')).blob();Object.assign(state,defaults);state.preset='sunset';state.raw=false;await loadImage(blob,true);syncControls();}

// The editor changes alpha only. Restoring never reconstructs missing RGB data.
let maskDraft=null,maskUndo=[],maskMode='erase',maskDrawing=false,lastMaskPoint=null;
const mc=$('mask-canvas'),mx=mc.getContext('2d',{willReadFrequently:true});
function drawMask(){
 if(!maskDraft)return;const {width:w,height:h}=state.source;const out=new Uint8ClampedArray(state.original.data);
 for(let p=0;p<w*h;p++){const i=p*4,removed=1-maskDraft[p]/255;out[i]=out[i]*(1-removed*.6)+255*removed*.6;out[i+1]*=1-removed*.65;out[i+2]=out[i+2]*(1-removed*.3)+70*removed*.3;}
 mx.putImageData(new ImageData(out,w,h),0,0);$('mask-undo').disabled=!maskUndo.length;
}
function openMask(){if(!state.source||state.busy)return;maskDraft=state.alpha.slice();maskUndo=[];mc.width=state.source.width;mc.height=state.source.height;drawMask();$('mask-dialog').showModal();}
function pointOnMask(e){const r=mc.getBoundingClientRect();return{x:(e.clientX-r.left)/r.width*mc.width,y:(e.clientY-r.top)/r.height*mc.height};}
function dab(point){
 const r=Number($('brush-size').value)*mc.width/Math.max(1,mc.getBoundingClientRect().width)/2;
 for(let y=Math.max(0,Math.floor(point.y-r));y<=Math.min(mc.height-1,Math.ceil(point.y+r));y++)for(let x=Math.max(0,Math.floor(point.x-r));x<=Math.min(mc.width-1,Math.ceil(point.x+r));x++){
  const d=Math.hypot(x-point.x,y-point.y)/r;if(d>1)continue;const factor=Math.min(1,(1-d)*5),p=y*mc.width+x,target=maskMode==='erase'?0:state.original.data[p*4+3];maskDraft[p]=maskDraft[p]*(1-factor)+target*factor;
 }
}
mc.addEventListener('pointerdown',e=>{if(e.button!==0)return;maskUndo.push(maskDraft.slice());if(maskUndo.length>6)maskUndo.shift();maskDrawing=true;lastMaskPoint=pointOnMask(e);mc.setPointerCapture(e.pointerId);dab(lastMaskPoint);drawMask();});
mc.addEventListener('pointermove',e=>{if(!maskDrawing)return;const p=pointOnMask(e),dx=p.x-lastMaskPoint.x,dy=p.y-lastMaskPoint.y,n=Math.ceil(Math.hypot(dx,dy)/3);for(let k=1;k<=n;k++)dab({x:lastMaskPoint.x+dx*k/n,y:lastMaskPoint.y+dy*k/n});lastMaskPoint=p;drawMask();});
for(const event of ['pointerup','pointercancel','lostpointercapture'])mc.addEventListener(event,()=>{maskDrawing=false;});
$('brush-erase').onclick=()=>{maskMode='erase';$('brush-erase').classList.add('active');$('brush-restore').classList.remove('active');$('brush-erase').setAttribute('aria-pressed','true');$('brush-restore').setAttribute('aria-pressed','false');};
$('brush-restore').onclick=()=>{maskMode='restore';$('brush-restore').classList.add('active');$('brush-erase').classList.remove('active');$('brush-restore').setAttribute('aria-pressed','true');$('brush-erase').setAttribute('aria-pressed','false');};
$('mask-undo').onclick=()=>{if(maskUndo.length){maskDraft=maskUndo.pop();drawMask();}};
$('mask-reset').onclick=()=>{maskUndo.push(maskDraft.slice());if(maskUndo.length>6)maskUndo.shift();maskDraft=state.alpha.slice();drawMask();};
$('mask-apply').onclick=()=>{const b=boundsOf(maskDraft,mc.width,mc.height);if(!b){notify('notifyMaskEmpty');return;}state.alpha=maskDraft;state.bounds=b;state.revision++;state.shadeKey='';$('mask-dialog').close();maskDraft=null;maskUndo=[];syncControls();requestRender();status('statusMaskApplied');};
$('mask-cancel').onclick=()=>$('mask-dialog').close();$('mask-dialog').addEventListener('close',()=>{maskDraft=null;maskUndo=[];maskDrawing=false;});

// Position controls are available as sliders as well as direct manipulation.
let drag=null;
canvas.addEventListener('pointerdown',e=>{if(state.busy||!state.bounds||e.button!==0)return;const r=canvas.getBoundingClientRect();drag={id:e.pointerId,x:e.clientX,y:e.clientY,sx:state.x,sy:state.y,w:r.width,h:r.height};canvas.setPointerCapture(e.pointerId);canvas.classList.add('dragging');});
canvas.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id)return;state.x=Math.max(-75,Math.min(75,Math.round(drag.sx+(e.clientX-drag.x)/drag.w*100)));state.y=Math.max(-75,Math.min(75,Math.round(drag.sy+(e.clientY-drag.y)/drag.h*100)));syncControls();requestRender();});
for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,()=>{drag=null;canvas.classList.remove('dragging');});
for(const id of ranges)$(id).addEventListener('input',()=>{const key=id==='pos-x'?'x':id==='pos-y'?'y':id;state[key]=Number($(id).value);state.raw=false;syncControls();requestRender();});
$('direction').onchange=()=>{state.direction=$('direction').value;state.raw=false;requestRender();};
$('ratio').onchange=()=>{setRatio($('ratio').value);};
$('presets').addEventListener('click',e=>{const p=e.target.closest('[data-preset]');if(!p)return;state.preset=p.dataset.preset;syncControls();requestRender();});
$('compare').onclick=()=>{state.raw=!state.raw;syncControls();requestRender();};
$('reset-light').onclick=resetLights;$('center').onclick=resetPlacement;
$('upload').onclick=()=>$('file').click();$('file').onchange=()=>{const file=$('file').files[0];$('file').value='';loadImage(file);};
$('sample').onclick=()=>useSample().catch(()=>status('statusSampleFailed',null,true));
$('retry').onclick=()=>{cancelProcessing(true);segment();};$('cancel').onclick=()=>cancelProcessing();$('mask-open').onclick=openMask;
for(const type of ['dragenter','dragover'])$('upload').addEventListener(type,e=>{e.preventDefault();$('upload').classList.add('dragging');});
for(const type of ['dragleave','drop'])$('upload').addEventListener(type,e=>{e.preventDefault();$('upload').classList.remove('dragging');if(type==='drop')loadImage(e.dataTransfer.files[0]);});
// Prevent accidental navigation when a file is dropped outside the target.
window.addEventListener('dragover',e=>e.preventDefault());window.addEventListener('drop',e=>e.preventDefault());
$('about-open').onclick=()=>$('about-dialog').showModal();$('about-close').onclick=()=>$('about-dialog').close();
$('export').onclick=async()=>{
 if(state.busy||!state.bounds)return;const button=$('export');button.disabled=true;
 try{
  const [a,b]=state.ratio.split(':').map(Number),w=a>=b?1920:Math.round(1920*a/b),h=a>=b?Math.round(1920*b/a):1920;
  const output=makeCanvas(w,h);const comparison=state.raw;state.raw=false;render(output);state.raw=comparison;
  const blob=await new Promise(resolve=>output.toBlob(resolve,'image/png'));if(!blob)throw fail('errorPng');
  const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=`neon-room-${state.preset}-${new Date().toISOString().slice(0,10)}.png`;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60_000);notify('notifyExported');
 }catch(error){notify(error.i18nKey||'errorExport');}finally{button.disabled=false;}
};
for(const p of document.querySelectorAll('.preset'))drawBackground(p.querySelector('canvas').getContext('2d'),420,210,p.dataset.preset);
new ResizeObserver(()=>setRatio(state.ratio)).observe($('stage'));
setFill($('brush-size'));$('brush-size').oninput=()=>setFill($('brush-size'));
// Phone layout: tabs switch the control panel below the canvas so the canvas stays in view while editing.
const tabs=[...document.querySelectorAll('#mobile-tabs [role=tab]')];
function selectTab(tab,focus=false){
 $('studio').dataset.tab=tab.dataset.tab;
 for(const t of tabs){const on=t===tab;t.setAttribute('aria-selected',String(on));t.tabIndex=on?0:-1;}
 if(focus)tab.focus();
}
$('mobile-tabs').addEventListener('click',e=>{const t=e.target.closest('[role=tab]');if(t)selectTab(t);});
$('mobile-tabs').addEventListener('keydown',e=>{
 const i=tabs.indexOf(document.activeElement);if(i<0)return;
 const next={ArrowRight:i+1,ArrowLeft:i-1,Home:0,End:tabs.length-1}[e.key];if(next===undefined)return;
 e.preventDefault();selectTab(tabs[(next+tabs.length)%tabs.length],true);
});
$('lang-switch').addEventListener('click',e=>{const b=e.target.closest('[data-lang]');if(b)setLanguage(b.dataset.lang);});
applyLanguage();
syncControls();setRatio('3:2');useSample().catch(error=>{status('statusSampleReadFailed',null,true);console.error(error);});
