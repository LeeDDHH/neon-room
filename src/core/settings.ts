import type {EditSettings} from './types.ts';

/** 새 이미지를 불러왔을 때의 조절값. */
export const defaults: Readonly<EditSettings> = {mood: 55, shadow: 35, rim: 65, exposure: 0, scale: 100, x: 0, y: 0, direction: 'back'};
