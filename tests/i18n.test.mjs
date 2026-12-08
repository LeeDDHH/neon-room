import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {messages,languages,pickLanguage,translate,storageKey} from '../src/i18n.js';

// Run the inline #lang-boot script from index.html against fake browser globals.
async function runBoot({stored,browser,storageThrows=false}){
 const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
 const code=html.match(/<script id="lang-boot">([\s\S]*?)<\/script>/)[1];
 assert.ok(code.includes(`'${storageKey}'`),'boot script uses the same storage key');
 const classes=new Set(),timers=[];
 const documentElement={lang:'ko',classList:{add:c=>classes.add(c),remove:c=>classes.delete(c)}};
 const localStorage={getItem:()=>{if(storageThrows)throw new Error('blocked');return stored??null;}};
 vm.runInNewContext(code,{document:{documentElement},localStorage,navigator:{language:browser},setTimeout:fn=>timers.push(fn)});
 return {lang:documentElement.lang,pending:classes.has('i18n-pending'),timers,classes};
}

test('inline boot script picks the same language as pickLanguage',async()=>{
 const cases=[{browser:'ja-JP'},{browser:'ko-KR'},{browser:'en-US'},{browser:undefined},{stored:'ko',browser:'ja-JP'},{stored:'ja',browser:'en'},{stored:' JA ',browser:'en'},{stored:'fr',browser:'ja'}];
 for(const c of cases){const r=await runBoot(c);assert.equal(r.lang,pickLanguage(c),JSON.stringify(c));assert.equal(r.pending,r.lang!=='ko',JSON.stringify(c));}
 assert.equal((await runBoot({stored:'ja',browser:'en',storageThrows:true})).lang,'ko');
 assert.equal((await runBoot({browser:'ja',storageThrows:true})).lang,'ja');
});

test('boot loader has a fallback timer that reveals the page',async()=>{
 const r=await runBoot({browser:'ja-JP'});
 assert.equal(r.timers.length,1);r.timers[0]();assert.equal(r.classes.has('i18n-pending'),false);
});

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
