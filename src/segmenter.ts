// Runs cutout jobs on one segmentation worker and decides when that worker is kept or dropped.
// The worker is kept after a successful run: imgly memoizes model loading per worker, so only the first
// run pays for reading the model and creating the inference session. Cancel, timeout, worker errors and
// failed runs terminate it (terminating is the only way to stop inference); the next run starts a fresh one.
// Every message carries the run id and replies with another id are ignored, so a late reply from an
// earlier run never lands on the current image. The messages are described in segment-messages.ts.
// createWorker and the timer functions are injected so tests can drive a fake worker without a browser.
import {isSegmentReply, type SegmentProgress, type SegmentRequest} from './segment-messages.ts';

/**
 * The part of a Worker this module uses. Event parameters are reduced to the fields read here, so tests can
 * pass a plain object. A DOM Worker's handler properties take MessageEvent and ErrorEvent, which a TypeScript
 * caller has to adapt to these shapes (app.js is still JavaScript and passes the Worker as is).
 */
export type SegmentWorker = {
 postMessage(message: SegmentRequest): void;
 terminate(): void;
 onmessage: ((event: {data: unknown}) => void) | null;
 onerror: ((event: {preventDefault(): void}) => void) | null;
};

export type SegmenterOptions = {
 createWorker: () => SegmentWorker;
 /** A run that has not finished after this long fails with 'timeout' (download included). */
 timeoutMs?: number;
 /** Calls callback after ms and returns a function that cancels it. Tests pass fake timers here. */
 schedule?: (callback: () => void, ms: number) => () => void;
};

export type RunOptions = {
 /** Called for every progress reply of this run. */
 onProgress?: (progress: SegmentProgress) => void;
 /** Asked on every reply of this run; returning false cancels the run instead of applying the reply. */
 isCurrent?: () => boolean;
};

export type SegmentJob = {
 /** Resolves with the mask Blob, or rejects with an Error whose message is 'cancelled', 'timeout', 'worker',
  *  'encode' or the worker's own error message. */
 promise: Promise<Blob>;
 cancel: () => void;
};

const scheduleTimeout=(callback: () => void, ms: number)=>{const timer=setTimeout(callback,ms);return ()=>clearTimeout(timer);};

export function createSegmenter({createWorker,timeoutMs=60_000,schedule=scheduleTimeout}: SegmenterOptions){
 // The worker kept between runs. null until the first run, and again after a failure terminates it.
 let worker: SegmentWorker|null=null;
 // Id of the latest run. Each run takes the next number and only accepts replies carrying it.
 let lastId=0;
 // Cancels the run in flight; null when no run is in flight. Starting a new run calls it first.
 let cancelCurrent: (()=>void)|null=null;
 function detach(target: SegmentWorker|null){if(target){target.onmessage=null;target.onerror=null;}}
 function drop(){detach(worker);worker?.terminate();worker=null;}
 // input: the image Blob, or a promise of it (encoding may still be running when the run starts);
 // null means encoding failed.
 function run(input: Blob|null|Promise<Blob|null>,{onProgress,isCurrent=()=>true}: RunOptions={}): SegmentJob{
  cancelCurrent?.();
  const id=++lastId;let settled=false,stopTimer=()=>{},active: SegmentWorker|null=null;
  // A run ends exactly once, through succeed or fail. Both stop the timer and unhook the worker;
  // fail also terminates it. They are set synchronously by the Promise executor below.
  let succeed=(_blob: Blob)=>{},fail=(_error: unknown)=>{};
  const cancel=()=>fail(new Error('cancelled'));
  const settle=()=>{
   if(settled)return false;settled=true;stopTimer();detach(active);
   if(cancelCurrent===cancel)cancelCurrent=null;
   return true;
  };
  const promise=new Promise<Blob>((resolve,reject)=>{
   succeed=blob=>{if(settle())resolve(blob);};
   fail=error=>{if(!settle())return;if(active===worker)drop();reject(error);};
  });
  cancelCurrent=cancel;
  stopTimer=schedule(()=>fail(new Error('timeout')),timeoutMs);
  try{
   worker??=createWorker();active=worker;
   active.onerror=event=>{event.preventDefault();fail(new Error('worker'));};
   active.onmessage=({data})=>{
    if(!isSegmentReply(data)||data.id!==id)return;
    if(!isCurrent())return fail(new Error('cancelled'));
    if(data.type==='result')succeed(data.blob);
    else if(data.type==='error')fail(new Error(data.message));
    else onProgress?.(data);
   };
   const target=active;
   Promise.resolve(input).then(blob=>{if(!blob)throw new Error('encode');if(!settled)target.postMessage({id,blob});}).catch(fail);
  }catch(error){fail(error);}
  return {promise,cancel};
 }
 // Cancels the run in flight, if any, and terminates the worker.
 function dispose(){cancelCurrent?.();drop();}
 return {run,dispose};
}
