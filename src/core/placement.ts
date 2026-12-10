import type {Bounds, PlacementSettings, Transform} from './types.ts';

/**
 * Fits the subject's bounds into a width × height canvas: centred horizontally, feet just above the bottom edge,
 * then scaled and shifted by the placement controls.
 */
export function placement(bounds: Bounds, width: number, height: number, settings: PlacementSettings): Transform {
 const fit=Math.min(width*.64/bounds.w,height*.91/bounds.h)*settings.scale/100;
 return {s:fit,x:width/2-(bounds.x+bounds.w/2)*fit+width*settings.x/100,y:height*.975-(bounds.y+bounds.h)*fit+height*settings.y/100};
}
