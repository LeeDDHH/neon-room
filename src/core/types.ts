// Shapes shared by the processing core. Nothing here touches the DOM.

/** Smallest box around the visible pixels of a mask, in source image pixels. */
export type Bounds = {x: number; y: number; w: number; h: number};

/** Which side the rim light comes from. */
export type Direction = 'back' | 'left' | 'right';

/** Lighting controls. mood, shadow and rim are 0–100; exposure is -100–100 (0 leaves brightness unchanged). */
export type LightingSettings = {
  mood: number;
  shadow: number;
  rim: number;
  exposure: number;
  direction: Direction;
};

/** Placement controls. scale is a percentage of the fitted size; x and y shift by a percentage of the canvas. */
export type PlacementSettings = {scale: number; x: number; y: number};

export type EditSettings = LightingSettings & PlacementSettings;

/** Where to draw the source image on the canvas: scale s, then the top-left corner at (x, y). */
export type Transform = {s: number; x: number; y: number};

export type Rgb = readonly [number, number, number];

/** Colours of one background preset. tint and rim also colour the subject in shadePixels. */
export type BackgroundPreset = {
  title: string;
  light: string;
  tint: Rgb;
  rim: Rgb;
  sky: readonly [string, string, string];
  sun: readonly [string, string];
  grid: string;
};
