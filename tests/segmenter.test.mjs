import test from 'node:test';
import assert from 'node:assert/strict';
import {createSegmenter} from '../src/segmenter.js';

// A controllable stand-in for the segmentation Worker: records what the page sends
// and lets each test decide when and what the "worker" replies.
class FakeWorker{
 constructor(){this.sent=[];this.terminated=false;this.onmessage=null;this.onerror=null;}
 postMessage(message){this.sent.push(message);}
 terminate(){this.terminated=true;}
 reply(data){this.onmessage?.({data});}
 crash(){const event={defaultPrevented:false,preventDefault(){this.defaultPrevented=true;}};this.onerror?.(event);return event;}
}
// Timers the test fires by hand, so the 60 s timeout needs no real waiting.
function fakeTimers(){
 const pending=new Map();let next=0;
 return {
  setTimeout:(fn,ms)=>{const id=++next;pending.set(id,{fn,ms});return id;},
  clearTimeout:id=>{pending.delete(id);},
  fireAll(){for(const [id,{fn}] of pending){pending.delete(id);fn();}},
  delays:()=>[...pending.values()].map(t=>t.ms),
 };
}
function setup(){
 const workers=[],timers=fakeTimers();
 const segmenter=createSegmenter({createWorker:()=>{const w=new FakeWorker();workers.push(w);return w;},setTimeout:timers.setTimeout,clearTimeout:timers.clearTimeout});
 return {segmenter,workers,timers};
}
const blob=name=>({name});
// Lets queued promise callbacks (blob → postMessage) run.
const flush=()=>new Promise(resolve=>setImmediate(resolve));
async function started(segmenter,input,options){const job=segmenter.run(input,options);await flush();return job;}
function settledState(promise){let state='pending';promise.then(()=>{state='fulfilled';},()=>{state='rejected';});return async()=>{await flush();return state;};}

test('a successful run keeps the worker and the next run reuses it',async()=>{
 const {segmenter,workers}=setup();
 const first=await started(segmenter,blob('a'));
 workers[0].reply({id:workers[0].sent[0].id,type:'result',blob:'mask-a'});
 assert.equal(await first.promise,'mask-a');
 assert.equal(workers[0].terminated,false);

 const second=await started(segmenter,blob('b'));
 assert.equal(workers.length,1,'no new worker for the second run');
 workers[0].reply({id:workers[0].sent[1].id,type:'result',blob:'mask-b'});
 assert.equal(await second.promise,'mask-b');
});

const failures={
 cancel:{expect:'cancelled',trigger:({job})=>job.cancel()},
 timeout:{expect:'timeout',trigger:({timers})=>timers.fireAll()},
 'worker error':{expect:'worker',trigger:({worker})=>{const event=worker.crash();assert.equal(event.defaultPrevented,true);}},
 'segmentation failure':{expect:'model failed',trigger:({worker,id})=>worker.reply({id,type:'error',message:'model failed'})},
};
for(const [name,{expect,trigger}] of Object.entries(failures)){
 test(`${name} terminates the worker and the next run starts a new one`,async()=>{
  const {segmenter,workers,timers}=setup();
  const job=await started(segmenter,blob('a'));
  const worker=workers[0];
  trigger({job,timers,worker,id:worker.sent[0].id});
  await assert.rejects(job.promise,{message:expect});
  assert.equal(worker.terminated,true);
  assert.equal(worker.onmessage,null,'no handler left on the dropped worker');

  await started(segmenter,blob('b'));
  assert.equal(workers.length,2,'a fresh worker for the next run');
  assert.equal(workers[1].sent.length,1);
 });
}

test('replies carrying an earlier run id are ignored',async()=>{
 const {segmenter,workers}=setup();
 const first=await started(segmenter,blob('a'));
 const oldId=workers[0].sent[0].id;
 workers[0].reply({id:oldId,type:'result',blob:'mask-a'});
 await first.promise;

 const progress=[];
 const second=await started(segmenter,blob('b'),{onProgress:data=>progress.push(data)});
 const stateOf=settledState(second.promise);
 const worker=workers[0],newId=worker.sent[1].id;
 worker.reply({id:oldId,type:'progress',key:'fetch:model',current:1,total:2});
 worker.reply({id:oldId,type:'result',blob:'late-mask-a'});
 worker.reply({id:oldId,type:'error',message:'late error'});
 assert.deepEqual(progress,[]);
 assert.equal(await stateOf(),'pending','late replies neither resolve nor reject the current run');
 assert.equal(worker.terminated,false,'a late error does not drop the worker');

 worker.reply({id:newId,type:'progress',key:'compute:inference',current:0,total:0});
 worker.reply({id:newId,type:'result',blob:'mask-b'});
 assert.equal(await second.promise,'mask-b');
 assert.deepEqual(progress.map(p=>p.key),['compute:inference']);
});

test('each message sent to the worker carries its own run id',async()=>{
 const {segmenter,workers}=setup();
 const input=blob('a');
 const first=await started(segmenter,input);
 assert.deepEqual(Object.keys(workers[0].sent[0]).sort(),['blob','id']);
 assert.equal(workers[0].sent[0].blob,input);
 workers[0].reply({id:workers[0].sent[0].id,type:'result',blob:'m'});
 await first.promise;
 await started(segmenter,blob('b'));
 const [a,b]=workers[0].sent.map(m=>m.id);
 assert.notEqual(a,b);
});

test('the blob may arrive later and is not sent once the run has ended',async()=>{
 const {segmenter,workers}=setup();
 let deliver;
 const job=segmenter.run(new Promise(resolve=>{deliver=resolve;}));
 job.cancel();
 await assert.rejects(job.promise,{message:'cancelled'});
 deliver(blob('a'));await flush();
 assert.equal(workers[0].sent.length,0);
});

test('a missing blob fails the run with encode and drops the worker',async()=>{
 const {segmenter,workers}=setup();
 const job=segmenter.run(Promise.resolve(null));
 await assert.rejects(job.promise,{message:'encode'});
 assert.equal(workers[0].terminated,true);
});

test('a reply for a run whose source is no longer current cancels it',async()=>{
 const {segmenter,workers}=setup();
 let current=true;
 const job=await started(segmenter,blob('a'),{isCurrent:()=>current});
 current=false;
 workers[0].reply({id:workers[0].sent[0].id,type:'result',blob:'stale'});
 await assert.rejects(job.promise,{message:'cancelled'});
 assert.equal(workers[0].terminated,true);
});

test('starting a run while another is in flight cancels the earlier one',async()=>{
 const {segmenter,workers}=setup();
 const first=await started(segmenter,blob('a'));
 const second=segmenter.run(blob('b'));
 await assert.rejects(first.promise,{message:'cancelled'});
 await flush();
 assert.equal(workers[0].terminated,true);
 assert.equal(workers.length,2);
 workers[1].reply({id:workers[1].sent[0].id,type:'result',blob:'mask-b'});
 assert.equal(await second.promise,'mask-b');
});

test('the timeout is 60 seconds by default and cleared after the run ends',async()=>{
 const {segmenter,workers,timers}=setup();
 const job=await started(segmenter,blob('a'));
 assert.deepEqual(timers.delays(),[60_000]);
 workers[0].reply({id:workers[0].sent[0].id,type:'result',blob:'m'});
 await job.promise;
 assert.deepEqual(timers.delays(),[]);
});

test('dispose cancels the current run and terminates the worker',async()=>{
 const {segmenter,workers}=setup();
 const job=await started(segmenter,blob('a'));
 segmenter.dispose();
 await assert.rejects(job.promise,{message:'cancelled'});
 assert.equal(workers[0].terminated,true);
});
