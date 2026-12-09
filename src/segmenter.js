// Runs cutout jobs on one segmentation worker and decides when that worker is kept or dropped.
// The worker is kept after a successful run: imgly memoizes model loading per worker, so only the first
// run pays for reading the model and creating the inference session. Cancel, timeout, worker errors and
// failed runs terminate it (terminating is the only way to stop inference); the next run starts a fresh one.
// Every message carries the run id and replies with another id are ignored, so a late reply from an
// earlier run never lands on the current image.
// createWorker and the timer functions are injected so tests can drive a fake worker without a browser.
export function createSegmenter({createWorker,timeoutMs=60_000,setTimeout=globalThis.setTimeout,clearTimeout=globalThis.clearTimeout}){
 let worker=null,lastId=0,cancelCurrent=null;
 function detach(target){if(target){target.onmessage=null;target.onerror=null;}}
 function drop(){detach(worker);worker?.terminate();worker=null;}
 // input: the image Blob, or a promise of it (encoding may still be running when the run starts).
 // onProgress gets the worker's progress replies; isCurrent is asked on every reply of this run and,
 // when it returns false, the run is cancelled instead of applied.
 // Returns {promise, cancel}; the promise resolves with the mask Blob or rejects with an Error whose
 // message is 'cancelled', 'timeout', 'worker', 'encode' or the worker's own error message.
 function run(input,{onProgress,isCurrent=()=>true}={}){
  cancelCurrent?.();
  const id=++lastId;let settled=false,timer,active=null,cancel;
  const promise=new Promise((resolve,reject)=>{
   const end=(error,result)=>{
    if(settled)return;settled=true;clearTimeout(timer);detach(active);
    if(cancelCurrent===cancel)cancelCurrent=null;
    if(error){if(active===worker)drop();reject(error);}else resolve(result);
   };
   cancel=()=>end(new Error('cancelled'));
   cancelCurrent=cancel;
   timer=setTimeout(()=>end(new Error('timeout')),timeoutMs);
   try{
    worker??=createWorker();active=worker;
    active.onerror=event=>{event.preventDefault();end(new Error('worker'));};
    active.onmessage=({data})=>{
     if(data?.id!==id)return;
     if(!isCurrent())return end(new Error('cancelled'));
     if(data.type==='result')end(null,data.blob);
     else if(data.type==='error')end(new Error(data.message));
     else if(data.type==='progress')onProgress?.(data);
    };
    const target=active;
    Promise.resolve(input).then(blob=>{if(!blob)throw new Error('encode');if(!settled)target.postMessage({id,blob});}).catch(end);
   }catch(error){end(error);}
  });
  return {promise,cancel};
 }
 // Cancels the run in flight, if any, and terminates the worker.
 function dispose(){cancelCurrent?.();drop();}
 return {run,dispose};
}
