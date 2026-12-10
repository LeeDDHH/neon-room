import test from 'node:test';
import assert from 'node:assert/strict';
import {shadePixels} from '../../src/core/shade.ts';
import {themes} from '../../src/core/themes.ts';
import {defaults} from '../../src/core/settings.ts';
test('zero lighting preserves original RGB and never invents opacity',()=>{
 const input=new Uint8ClampedArray([21,102,235,180,210,60,100,255]);const a=new Uint8ClampedArray([255,128]);
 const output=shadePixels(input,a,2,1,{...defaults,mood:0,shadow:0,rim:0,exposure:0},themes.sunset);
 assert.deepEqual([...output],[21,102,235,180,210,60,100,128]);
 assert.deepEqual([...input],[21,102,235,180,210,60,100,255]);
});
test('comparison bypasses all lighting controls while respecting the mask',()=>{
 const input=new Uint8ClampedArray([91,111,134,255]);const a=new Uint8ClampedArray([240]);
 assert.deepEqual([...shadePixels(input,a,1,1,{...defaults,exposure:40,rim:100},themes.city,true)],[91,111,134,240]);
});
test('lighting keeps removed pixels transparent and stays in RGB bounds',()=>{
 const input=new Uint8ClampedArray([255,250,240,255,255,0,0,255,10,20,30,255]);
 const output=shadePixels(input,new Uint8ClampedArray([255,0,160]),3,1,{...defaults,mood:100,shadow:80,rim:100,exposure:40},themes.haze);
 assert.equal(output[7],0);assert.equal(output[11],160);assert.notEqual(output[0],255);assert.equal(output.length,input.length);
});
test('lighting never changes the input pixels or mask',()=>{
 const input=new Uint8ClampedArray([255,250,240,255,10,20,30,200]);const a=new Uint8ClampedArray([255,90]);
 const before=[...input],maskBefore=[...a];
 shadePixels(input,a,2,1,{...defaults,mood:100,shadow:80,rim:100,exposure:40,direction:'left'},themes.sunset);
 assert.deepEqual([...input],before);assert.deepEqual([...a],maskBefore);
});
