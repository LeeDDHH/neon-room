// 페이지와 누끼 worker(자동 누끼) 사이에 주고받는 메시지.
//
// 자동 누끼는 ML 모델(@imgly/background-removal)을 Web Worker에서 실행한다. 추론이 오래 걸려도 페이지가
// 멈추지 않게 하기 위해서다. 페이지와 worker는 메모리를 공유하지 않고 아래 메시지만 주고받는다.
//
//   페이지 (segmenter.ts)                      worker (segment-worker.ts)
//     run() ──── SegmentRequest {id, blob} ────▶ segmentForeground(blob)
//           ◀─── {id, type:'progress'} ──────── 0번 이상: 모델 다운로드·추론 진행률
//           ◀─── {id, type:'result'} ────────── 성공 시 1번: PNG Blob으로 된 마스크
//           ◀─── {id, type:'error'} ─────────── 실패 시 1번: 에러 메시지
//
// - id: 실행 한 번마다 페이지가 정하는 번호. worker는 모든 응답에 이 id를 그대로 넣고, 페이지는 현재 실행의
//   id가 아닌 응답을 버린다(취소되거나 다른 실행으로 바뀐 이전 실행의 늦은 응답).
// - 실행은 result나 error 중 하나로 정확히 한 번 끝난다. 단, 페이지가 먼저 worker를 종료하면(취소, 타임아웃)
//   그 뒤로는 응답이 오지 않는다.
// - 메시지 데이터는 스레드 사이에서 복사된다(structured clone). Blob은 Blob 그대로 도착한다.

/** 페이지 → worker: 이 이미지에서 인물(전경)을 잘라 달라는 요청. */
export type SegmentRequest = {id: number; blob: Blob};

/** worker → 페이지: 한 단계의 진행률. key는 단계 이름(예: 내려받는 중인 모델 파일). */
export type SegmentProgress = {id: number; type: 'progress'; key: string; current: number; total: number};

/** worker → 페이지: 실행 완료. blob은 알파 채널이 인물 마스크인 PNG. */
export type SegmentResult = {id: number; type: 'result'; blob: Blob};

/** worker → 페이지: 실행 실패. message는 화면에 보이지 않고 콘솔에만 남는다. 화면에는 실패 상태 문구 하나만 보인다. */
export type SegmentError = {id: number; type: 'error'; message: string};

export type SegmentReply = SegmentProgress | SegmentResult | SegmentError;

const replyTypes: ReadonlyArray<SegmentReply['type']> = ['progress', 'result', 'error'];

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

// 메시지는 형태를 모르는 데이터(unknown)로 도착하므로 양쪽 모두 형태를 확인한 뒤에 쓴다.
// id와 type만 확인한다. 받는 쪽은 type에 따라 읽을 필드를 정한다.

export function isSegmentRequest(value: unknown): value is SegmentRequest {
 return isRecord(value) && typeof value.id === 'number' && value.blob instanceof Blob;
}

export function isSegmentReply(value: unknown): value is SegmentReply {
 return isRecord(value) && typeof value.id === 'number' && replyTypes.some(type => type === value.type);
}
