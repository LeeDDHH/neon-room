import type {Bounds} from './types.ts';

/** 알파가 이 값 이하인 픽셀은 비어 있는 것으로 본다. 마스크의 옅은 노이즈 때문에 상자가 커지지 않게 한다. */
const visibleAlpha = 24;

/** width × height 알파 마스크에서 보이는 픽셀을 감싸는 상자. 보이는 픽셀이 없으면 null. */
export function boundsOf(alpha: Uint8ClampedArray, width: number, height: number): Bounds | null {
 let x0=width,y0=height,x1=-1,y1=-1;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(alpha[y*width+x]>visibleAlpha){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}
 return x1<0?null:{x:x0,y:y0,w:x1-x0+1,h:y1-y0+1};
}
