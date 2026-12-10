import test from 'node:test';
import assert from 'node:assert/strict';
import {placement} from '../../src/core/placement.ts';
import {defaults} from '../../src/core/settings.ts';
test('placement centers the visible subject and stands it just above the bottom edge',()=>{
 const b={x:2,y:4,w:2,h:2};
 const p=placement(b,1000,600,defaults);assert.equal(p.x+(b.x+b.w/2)*p.s,500);assert.equal(p.y+(b.y+b.h)*p.s,585);
});
