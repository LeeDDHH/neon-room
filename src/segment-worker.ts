// The segmentation worker: runs automatic cutout off the main thread. See segment-messages.ts for the protocol.
import {segmentForeground} from '@imgly/background-removal';
import {isSegmentRequest, type SegmentReply} from './segment-messages.ts';

declare const self: DedicatedWorkerGlobalScope;

const reply = (message: SegmentReply) => self.postMessage(message);

// Each message is one run; replies echo its id so the page can ignore replies from an earlier run.
// segmentForeground memoizes model loading, so later runs in this worker skip the download and session setup.
self.onmessage = async ({data}) => {
  if (!isSegmentRequest(data)) return;
  const {id} = data;
  try {
    const blob = await segmentForeground(data.blob, {
      // 8-bit quantized ISNet model (about 42 MB, see README). It stays in this worker's memory after the first run.
      model: 'isnet_quint8',
      // Inference on the WASM (CPU) backend of onnxruntime-web, not WebGPU.
      device: 'cpu',
      // We are already in a worker, so imgly must not spawn another one.
      proxyToWorker: false,
      // Model and WASM files come from IMG.LY's CDN for this exact package version; they are not bundled.
      publicPath: 'https://staticimgly.com/@imgly/background-removal-data/1.7.0/dist/',
      output: {format: 'image/png', quality: 1},
      progress: (key, current, total) => reply({id, type: 'progress', key, current, total})
    });
    reply({id, type: 'result', blob});
  } catch (error) {
    reply({id, type: 'error', message: error instanceof Error && error.message ? error.message : String(error)});
  }
};
