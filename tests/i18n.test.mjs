import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {messages,languages,pickLanguage,translate} from '../src/i18n.js';

test('browser language picks ja for any Japanese locale and ko otherwise',()=>{
 for(const browser of ['ja','ja-JP','JA-jp',' ja ']) assert.equal(pickLanguage({browser}),'ja');
 for(const browser of ['ko','ko-KR','en-US','zh-TW','',undefined,null]) assert.equal(pickLanguage({browser}),'ko');
 assert.equal(pickLanguage(),'ko');
});

test('a saved valid choice wins over the browser language',()=>{
 assert.equal(pickLanguage({stored:'ko',browser:'ja-JP'}),'ko');
 assert.equal(pickLanguage({stored:'ja',browser:'en-US'}),'ja');
 assert.equal(pickLanguage({stored:'fr',browser:'ja-JP'}),'ja');
 assert.equal(pickLanguage({stored:'fr',browser:'en'}),'ko');
});

test('translate fills placeholders and falls back safely',()=>{
 assert.equal(translate('ja','elapsed',{seconds:7}),'7秒 / 最大60秒');
 assert.equal(translate('ko','elapsed',{seconds:7}),'7초 / 최대 60초');
 assert.equal(translate('xx','cancel'),messages.ko.cancel);
 assert.equal(translate('ja','no-such-key'),'no-such-key');
});

test('every language defines the same keys and placeholders',()=>{
 const keys=Object.keys(messages.ko).sort();
 const holes=s=>(s.match(/\{\w+\}/g)||[]).sort();
 for(const lang of languages){
  assert.deepEqual(Object.keys(messages[lang]).sort(),keys,lang);
  for(const key of keys) assert.deepEqual(holes(messages[lang][key]),holes(messages.ko[key]),`${lang}.${key}`);
 }
});

test('every key referenced by index.html and app.js exists',async()=>{
 const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
 const app=await readFile(new URL('../src/app.js',import.meta.url),'utf8');
 const used=new Set([...html.matchAll(/data-i18n="(\w+)"/g)].map(m=>m[1]));
 for(const m of html.matchAll(/data-i18n-attr="([^"]+)"/g)) for(const pair of m[1].split(';')) used.add(pair.split(':')[1]);
 for(const m of app.matchAll(/(?:status|notify|fail)\('(\w+)'|setText\([^,]+,'(\w+)'|i18nKey\|\|'(\w+)'|'(status\w+)'/g)) used.add(m[1]||m[2]||m[3]||m[4]);
 assert.ok(used.size>60,`found ${used.size} keys`);
 for(const key of used) assert.ok(key in messages.ko,`missing key ${key}`);
});
