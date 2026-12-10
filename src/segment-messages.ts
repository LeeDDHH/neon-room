// Messages between the page and the segmentation worker (automatic cutout).
//
// Automatic cutout runs an ML model (@imgly/background-removal) in a Web Worker, so a long inference does not
// freeze the page. The page and the worker share no memory; they only exchange the messages below.
//
//   page (segmenter.ts)                       worker (segment-worker.ts)
//     run() ──── SegmentRequest {id, blob} ────▶ segmentForeground(blob)
//           ◀─── {id, type:'progress'} ──────── zero or more times: model download and inference progress
//           ◀─── {id, type:'result'} ────────── once on success: the mask as a PNG Blob
//           ◀─── {id, type:'error'} ─────────── once on failure: the error message
//
// - id: one number per run, chosen by the page. The worker copies it into every reply, and the page drops replies
//   whose id is not the current run's (a late reply from a run that was cancelled or replaced).
// - Every run ends with exactly one result or error, unless the page terminates the worker first
//   (cancel, timeout); then no further reply arrives.
// - Message data is copied between threads (structured clone), so a Blob arrives as a Blob.

/** Page → worker: cut out the foreground of this image. */
export type SegmentRequest = {id: number; blob: Blob};

/** Worker → page: progress of one step. key names the step (for example a model file being fetched). */
export type SegmentProgress = {id: number; type: 'progress'; key: string; current: number; total: number};

/** Worker → page: the run finished. blob is a PNG whose alpha channel is the foreground mask. */
export type SegmentResult = {id: number; type: 'result'; blob: Blob};

/** Worker → page: the run failed. message is shown to nobody; the page maps every failure to one status text. */
export type SegmentError = {id: number; type: 'error'; message: string};

export type SegmentReply = SegmentProgress | SegmentResult | SegmentError;

const replyTypes: ReadonlyArray<SegmentReply['type']> = ['progress', 'result', 'error'];

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

// Messages arrive as unknown data, so both sides check the shape before trusting it.
// Only the id and the type tag are checked; the type tag decides which fields the receiver reads.

export function isSegmentRequest(value: unknown): value is SegmentRequest {
 return isRecord(value) && typeof value.id === 'number' && value.blob instanceof Blob;
}

export function isSegmentReply(value: unknown): value is SegmentReply {
 return isRecord(value) && typeof value.id === 'number' && replyTypes.some(type => type === value.type);
}
