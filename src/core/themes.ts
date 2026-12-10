import type {BackgroundPreset} from './types.ts';

export const themes = {
  sunset: {title: 'SUNSET DRIVE', light: 'PINK / BLUE', tint: [88, 78, 216], rim: [255, 169, 228], sky: ['#131a59', '#6341bd', '#f34eb4'], sun: ['#ffc5c7', '#ff49b5'], grid: '#40d9ef'},
  city: {title: 'MIDNIGHT CITY', light: 'CYAN / VIOLET', tint: [50, 126, 178], rim: [91, 240, 255], sky: ['#050b24', '#1a2252', '#573271'], sun: ['#5ce6ef', '#6273dc'], grid: '#8d67ee'},
  haze: {title: 'VIOLET HAZE', light: 'LILAC / ROSE', tint: [136, 89, 193], rim: [255, 189, 228], sky: ['#291847', '#76509a', '#e795bc'], sun: ['#ffe0e1', '#eab3ee'], grid: '#d49fe9'}
} as const satisfies Record<string, BackgroundPreset>;

export type PresetKey = keyof typeof themes;
