import test from 'node:test';
import assert from 'node:assert/strict';
import {boundsOf} from '../../src/core/bounds.ts';
test('alpha bounds cover only the visible pixels, not the image padding',()=>{
 const a=new Uint8ClampedArray(100);a[42]=255;a[53]=255;
 assert.deepEqual(boundsOf(a,10,10),{x:2,y:4,w:2,h:2});
});
test('faint alpha noise does not count as visible',()=>{
 const a=new Uint8ClampedArray(9);a[0]=24;a[4]=25;
 assert.deepEqual(boundsOf(a,3,3),{x:1,y:1,w:1,h:1});
});
test('empty masks are rejected',()=>assert.equal(boundsOf(new Uint8ClampedArray(9),3,3),null));
