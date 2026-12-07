import { segmentForeground } from '@imgly/background-removal';
self.onmessage = async ({data}) => {
  try {
    const blob = await segmentForeground(data.blob, {
      model:'isnet_quint8',device:'cpu',proxyToWorker:false,
      publicPath:'https://staticimgly.com/@imgly/background-removal-data/1.7.0/dist/',
      output:{format:'image/png',quality:1},
      progress:(key,current,total)=>self.postMessage({type:'progress',key,current,total})
    });
    self.postMessage({type:'result',blob});
  } catch(error) { self.postMessage({type:'error',message:String(error?.message||error)}); }
};
