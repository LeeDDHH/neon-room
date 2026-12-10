import test from 'node:test';
import assert from 'node:assert/strict';
import {createSegmenter, type RunOptions, type SegmentWorker} from '../src/segmenter.ts';
import type {SegmentProgress, SegmentReply, SegmentRequest} from '../src/segment-messages.ts';

// A controllable stand-in for the segmentation Worker: records what the page sends
// and lets each test decide when and what the "worker" replies.
class FakeWorker implements SegmentWorker{
 sent: SegmentRequest[]=[];
 terminated=false;
 onmessage: SegmentWorker['onmessage']=null;
 onerror: SegmentWorker['onerror']=null;
 postMessage(message: SegmentRequest){this.sent.push(message);}
 terminate(){this.terminated=true;}
 reply(data: SegmentReply){this.onmessage?.({data});}
 crash(){const event={defaultPrevented:false,preventDefault(){this.defaultPrevented=true;}};this.onerror?.(event);return event;}
}
// Timers the test fires by hand, so the 60 s timeout needs no real waiting.
function fakeTimers(){
 const pending=new Map<number,{fn:()=>void;ms:number}>();let next=0;
 return {
  schedule:(fn: ()=>void,ms: number)=>{const id=++next;pending.set(id,{fn,ms});return ()=>{pending.delete(id);};},
  fireAll(){for(const [id,{fn}] of pending){pending.delete(id);fn();}},
  delays:()=>[...pending.values()].map(t=>t.ms),
 };
}
function setup(){
 const workers: FakeWorker[]=[],timers=fakeTimers();
 const segmenter=createSegmenter({createWorker:()=>{const w=new FakeWorker();workers.push(w);return w;},schedule:timers.schedule});
 return {segmenter,workers,timers};
}
type Segmenter=ReturnType<typeof createSegmenter>;
const blob=(name: string)=>new Blob([name]);
// Lets queued promise callbacks (blob → postMessage) run.
const flush=()=>new Promise(resolve=>setImmediate(resolve));
async function started(segmenter: Segmenter,input: Blob,options?: RunOptions){const job=segmenter.run(input,options);await flush();return job;}
function settledState(promise: Promise<unknown>){let state='pending';promise.then(()=>{state='fulfilled';},()=>{state='rejected';});return async()=>{await flush();return state;};}

test('a successful run keeps the worker and the next run reuses it',async()=>{
 const {segmenter,workers}=setup();
 const first=await started(segmenter,blob('a')),maskA=blob('mask-a');
 workers[0].reply({id:workers[0].sent[0].id,type:'result',blob:maskA});
 assert.equal(await first.promise,maskA);
 assert.equal(workers[0].terminated,false);

 const second=await started(segmenter,blob('b')),maskB=blob('mask-b');
 assert.equal(workers.length,1,'no new worker for the second run');
 workers[0].reply({id:workers[0].sent[1].id,type:'result',blob:maskB});
 assert.equal(await second.promise,maskB);
});

type FailureContext={job:{cancel:()=>void};timers:ReturnType<typeof fakeTimers>;worker:FakeWorker;id:number};
const failures: Record<string,{expect:string;trigger:(context: FailureContext)=>void}>={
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
 workers[0].reply({id:oldId,type:'result',blob:blob('mask-a')});
 await first.promise;

 const progress: SegmentProgress[]=[];
 const second=await started(segmenter,blob('b'),{onProgress:data=>progress.push(data)});
 const stateOf=settledState(second.promise);
 const worker=workers[0],newId=worker.sent[1].id;
 worker.reply({id:oldId,type:'progress',key:'fetch:model',current:1,total:2});
 worker.reply({id:oldId,type:'result',blob:blob('late-mask-a')});
 worker.reply({id:oldId,type:'error',message:'late error'});
 assert.equal(progress.length,0);
 assert.equal(await stateOf(),'pending','late replies neither resolve nor reject the current run');
 assert.equal(worker.terminated,false,'a late error does not drop the worker');

 const maskB=blob('mask-b');
 worker.reply({id:newId,type:'progress',key:'compute:inference',current:0,total:0});
 worker.reply({id:newId,type:'result',blob:maskB});
 assert.equal(await second.promise,maskB);
 assert.deepEqual(progress.map(p=>p.key),['compute:inference']);
});

test('messages that are not segment replies are ignored',async()=>{
 const {segmenter,workers}=setup();
 const job=await started(segmenter,blob('a'));
 const stateOf=settledState(job.promise),worker=workers[0],id=worker.sent[0].id;
 for(const data of [null,'result',{id},{id,type:'unknown'},{id:String(id),type:'result'}])worker.onmessage?.({data});
 assert.equal(await stateOf(),'pending');
 assert.equal(worker.terminated,false);
});

test('each message sent to the worker carries its own run id',async()=>{
 const {segmenter,workers}=setup();
 const input=blob('a');
 const first=await started(segmenter,input);
 assert.deepEqual(Object.keys(workers[0].sent[0]).sort(),['blob','id']);
 assert.equal(workers[0].sent[0].blob,input);
 workers[0].reply({id:workers[0].sent[0].id,type:'result',blob:blob('m')});
 await first.promise;
 await started(segmenter,blob('b'));
 const [a,b]=workers[0].sent.map(m=>m.id);
 assert.notEqual(a,b);
});

test('the blob may arrive later and is not sent once the run has ended',async()=>{
 const {segmenter,workers}=setup();
 let deliver=(_blob: Blob)=>{};
 const job=segmenter.run(new Promise<Blob>(resolve=>{deliver=resolve;}));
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
 workers[0].reply({id:workers[0].sent[0].id,type:'result',blob:blob('stale')});
 await assert.rejects(job.promise,{message:'cancelled'});
 assert.equal(workers[0].terminated,true);
});

test('starting a run while another is in flight cancels the earlier one',async()=>{
 const {segmenter,workers}=setup();
 const first=await started(segmenter,blob('a'));
 const second=segmenter.run(blob('b')),maskB=blob('mask-b');
 await assert.rejects(first.promise,{message:'cancelled'});
 await flush();
 assert.equal(workers[0].terminated,true);
 assert.equal(workers.length,2);
 workers[1].reply({id:workers[1].sent[0].id,type:'result',blob:maskB});
 assert.equal(await second.promise,maskB);
});

test('the timeout is 60 seconds by default and cleared after the run ends',async()=>{
 const {segmenter,workers,timers}=setup();
 const job=await started(segmenter,blob('a'));
 assert.deepEqual(timers.delays(),[60_000]);
 workers[0].reply({id:workers[0].sent[0].id,type:'result',blob:blob('m')});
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
