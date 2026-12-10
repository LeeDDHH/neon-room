import type {BackgroundPreset, LightingSettings} from './types.ts';

/**
 * Applies the lighting controls to RGBA pixels and returns a new buffer; the inputs are never changed.
 * The output alpha is the mask alpha, capped by the original alpha so lighting never makes pixels more opaque.
 * raw=true skips all lighting (for the before/after comparison) and only applies the mask.
 */
export function shadePixels(original: Uint8ClampedArray, alpha: Uint8ClampedArray, width: number, height: number, settings: LightingSettings, theme: Pick<BackgroundPreset, 'tint' | 'rim'>, raw = false): Uint8ClampedArray<ArrayBuffer> {
 const out=new Uint8ClampedArray(original.length);
 const mood=raw?0:settings.mood/100*.48,shadow=raw?1:1-settings.shadow/100*.77;
 const exposure=raw?1:2**(settings.exposure/50),strength=raw?0:settings.rim/100;
 const radius=Math.max(2,Math.round(Math.max(width,height)*.006));
 const at=(x: number,y: number)=>x<0||x>=width||y<0||y>=height?0:alpha[y*width+x];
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
