import { segmentForeground } from '@imgly/background-removal';
// Each message is one job; replies echo its id so the page can ignore replies from an earlier job.
// segmentForeground memoizes model loading, so later jobs in this worker skip it.
self.onmessage = async ({data}) => {
  const {id} = data;
  try {
    const blob = await segmentForeground(data.blob, {
      model:'isnet_quint8',device:'cpu',proxyToWorker:false,
      publicPath:'https://staticimgly.com/@imgly/background-removal-data/1.7.0/dist/',
      output:{format:'image/png',quality:1},
      progress:(key,current,total)=>self.postMessage({id,type:'progress',key,current,total})
    });
    self.postMessage({id,type:'result',blob});
  } catch(error) { self.postMessage({id,type:'error',message:String(error?.message||error)}); }
};
