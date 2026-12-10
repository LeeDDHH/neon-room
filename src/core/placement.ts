import type {Bounds, PlacementSettings, Transform} from './types.ts';

/**
 * 인물 경계 상자를 width × height 캔버스에 맞춘다. 가로는 가운데, 발끝은 아래 가장자리 바로 위에 두고,
 * 배치 조절값만큼 크기를 바꾸고 이동한다.
 */
export function placement(bounds: Bounds, width: number, height: number, settings: PlacementSettings): Transform {
 const fit=Math.min(width*.64/bounds.w,height*.91/bounds.h)*settings.scale/100;
 return {s:fit,x:width/2-(bounds.x+bounds.w/2)*fit+width*settings.x/100,y:height*.975-(bounds.y+bounds.h)*fit+height*settings.y/100};
}
