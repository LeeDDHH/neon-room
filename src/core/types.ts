// 처리 코어가 함께 쓰는 타입. DOM에 의존하지 않는다.

/** 마스크에서 보이는 픽셀을 감싸는 가장 작은 상자. 단위는 원본 이미지의 픽셀. */
export type Bounds = {x: number; y: number; w: number; h: number};

/** 림 라이트(윤곽광)가 들어오는 방향. */
export type Direction = 'back' | 'left' | 'right';

/** 빛 조절값. mood·shadow·rim은 0–100, exposure는 -100–100(0이면 밝기를 바꾸지 않음). */
export type LightingSettings = {
  mood: number;
  shadow: number;
  rim: number;
  exposure: number;
  direction: Direction;
};

/** 배치 조절값. scale은 맞춤 크기에 대한 퍼센트, x·y는 캔버스 크기에 대한 퍼센트만큼 이동. */
export type PlacementSettings = {scale: number; x: number; y: number};

export type EditSettings = LightingSettings & PlacementSettings;

/** 원본 이미지를 캔버스에 그리는 위치. s배로 확대하고 왼쪽 위 모서리를 (x, y)에 둔다. */
export type Transform = {s: number; x: number; y: number};

export type Rgb = readonly [number, number, number];

/** 배경 프리셋 하나의 색. tint와 rim은 shadePixels에서 인물의 색에도 쓰인다. */
export type BackgroundPreset = {
  title: string;
  light: string;
  tint: Rgb;
  rim: Rgb;
  sky: readonly [string, string, string];
  sun: readonly [string, string];
  grid: string;
};
