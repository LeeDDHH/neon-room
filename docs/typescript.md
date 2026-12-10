# TypeScript 규칙

`src/`와 `tests/`의 TypeScript 코드에 적용하는 규칙과 그 이유를 정리한다.

## 실행과 검사

| 하는 일 | 도구 | 설정 |
|---|---|---|
| 타입 검사 | `tsc` (`npm run typecheck`) | `tsconfig.json`, `tsconfig.worker.json` |
| 브라우저용 번들 | esbuild (`npm run build`) | `build.mjs` |
| 테스트 실행 | Node의 타입 제거 (`npm test`) | 없음 |
| 린트 | Oxlint (`npm run lint`) | `.oxlintrc.json` |

- `tsc`는 검사만 하고 파일을 만들지 않는다(`noEmit`). JavaScript로 바꾸는 일은 esbuild와 Node가 한다.
- worker는 전역 스코프가 `DedicatedWorkerGlobalScope`라서 DOM 타입과 섞이면 충돌한다. 그래서 `src/segment-worker.ts`만 `tsconfig.worker.json`(`lib: webworker`)으로 따로 검사한다.
- import 경로에는 `.ts` 확장자를 그대로 적는다(`import {boundsOf} from './bounds.ts'`). Node가 경로를 바꾸지 않고 그대로 읽기 때문이다.

### 테스트를 Node의 타입 제거로 돌리는 이유

Node 24는 `.ts` 파일에서 타입만 지우고 바로 실행한다. Vitest를 쓰지 않은 이유는 다음과 같다.

- 새 의존성 없이 기존 `node:test` 테스트를 그대로 쓸 수 있다.
- 지금 테스트는 순수 함수와 가짜 Worker만 다루므로 Vitest의 DOM 환경이나 모킹 기능이 필요 없다.
- Vite를 도입하는 #11에서 Vitest로 옮길지 다시 판단한다.

대신 지울 수 없는 문법은 쓰지 못한다. `enum`, `namespace`, 생성자 매개변수 속성(`constructor(private x)`)이 그렇다. `tsconfig.json`의 `erasableSyntaxOnly`가 이를 컴파일 에러로 잡는다. 열거형이 필요하면 `as const` 객체와 유니온 타입을 쓴다.

```ts
export const directions = ['back', 'left', 'right'] as const;
export type Direction = (typeof directions)[number];
```

## 타입 단언 금지

Oxlint로 다음을 막는다.

| 규칙 | 막는 것 |
|---|---|
| `typescript/consistent-type-assertions` (`assertionStyle: "never"`) | `value as T`, `<T>value` (`as const`는 허용) |
| `typescript/no-non-null-assertion` | `value!` |
| `typescript/no-explicit-any` | `any` |

단언은 컴파일러에게 "확인했다"고 말할 뿐 실제로 확인하지 않는다. 값이 예상과 다르면 타입은 맞는데 실행 중에 깨진다. 아래 방법으로 값을 실제로 확인해서 타입을 좁힌다.

### 대신 쓸 방법

**상수의 형태를 확인할 때: `satisfies`**

값의 구체적인 타입은 그대로 두면서 형태만 검사한다.

```ts
// ✗ 키가 string으로 넓어지고, 빠진 속성도 단언으로 덮인다
export const themes = {...} as Record<string, BackgroundPreset>;

// ✓ 키는 'sunset' | 'city' | 'haze'로 남고, 각 값은 BackgroundPreset인지 검사한다
export const themes = {...} as const satisfies Record<string, BackgroundPreset>;
```

**null일 수 있는 값: 사용 전에 확인**

```ts
// ✗
const ctx = canvas.getContext('2d')!;

// ✓
const ctx = canvas.getContext('2d');
if (!ctx) throw new Error('2d context is not available');
```

**형태를 모르는 값: `unknown`으로 받고 타입 가드로 좁힌다**

worker 메시지, `JSON.parse` 결과, `localStorage` 값처럼 밖에서 들어온 값이 해당한다.

```ts
// ✗
const reply = event.data as SegmentReply;

// ✓
function isSegmentReply(value: unknown): value is SegmentReply {
  return typeof value === 'object' && value !== null && 'id' in value && 'type' in value;
}
if (!isSegmentReply(event.data)) return;
```

**문자열을 정해진 키로 좁힐 때: 목록에 있는지 확인**

```ts
// ✗
const lang = stored as Language;

// ✓
function isLanguage(value: string): value is Language {
  return languages.some(lang => lang === value);
}
```

### 예외를 둘 때

라이브러리 타입이 실제 동작과 달라 위 방법으로 풀 수 없을 때만 예외를 둔다. 바로 윗줄에 규칙 이름과 이유를 적는다.

```ts
// oxlint-disable-next-line typescript/consistent-type-assertions -- imgly의 타입은 Blob을 반환한다고 하지만 실제로는 …
```

이유가 없는 예외는 리뷰에서 받지 않는다.

## 나중에 할 일

- `any`가 함수 인자·반환값·속성 접근을 타고 퍼지는 것을 막는 `typescript/no-unsafe-*` 규칙은 타입 정보를 쓰는 검사(tsgolint)가 필요하다. React UI 코드가 생긴 뒤인 #26에서 도입한다.
