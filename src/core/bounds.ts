import type {Bounds} from './types.ts';

/** Pixels with alpha at or below this count as empty, so faint mask noise does not stretch the box. */
const visibleAlpha = 24;

/** Bounding box of the visible pixels of a width × height alpha mask, or null when nothing is visible. */
export function boundsOf(alpha: Uint8ClampedArray, width: number, height: number): Bounds | null {
 let x0=width,y0=height,x1=-1,y1=-1;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(alpha[y*width+x]>visibleAlpha){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}
 return x1<0?null:{x:x0,y:y0,w:x1-x0+1,h:y1-y0+1};
}
