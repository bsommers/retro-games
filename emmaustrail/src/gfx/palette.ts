// Colour handling. Every drawing routine names "classic" colours; a Paint turns them into the colour for the current
// era, time of day, weather and mood. Results are memoised so a frame allocates nothing.
import type { EraId, SceneSpec, TimeOfDay, Weather } from '../core/types.ts';

type Rgb = [number, number, number];

const parse = (hex: string): Rgb => {
  const h = hex.length === 4 ? hex[1]! + hex[1]! + hex[2]! + hex[2]! + hex[3]! + hex[3]! : hex.slice(1, 7);
  const n = parseInt(h, 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const toHex = (c: Rgb): string =>
  '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const blend = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const mix = (a: string, b: string, t: number): string => toHex(blend(parse(a), parse(b), t));
const lum = (c: Rgb): number => (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255;

const ramp = (stops: string[], l: number): Rgb => {
  const p = Math.max(0, Math.min(1, l)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(p));
  return blend(parse(stops[i]!), parse(stops[i + 1]!), p - i);
};

const SEPIA = ['#1c120c', '#46301f', '#80592f', '#bd9455', '#f2dfae'];
const NEON = ['#0c0722', '#2d1656', '#6e2a8c', '#d8559f', '#a6f4ff'];
const CLAY = ['#24130d', '#5e2e1c', '#a4572f', '#d69b59', '#f4e2b4'];
const LAPIS = ['#0d1434', '#1c2e6a', '#2e579c', '#7ba2c6', '#ecdfb6'];

function eraTone(c: Rgb, era: EraId, strength: number): Rgb {
  if (era === 'victorian') return blend(c, ramp(SEPIA, lum(c)), 0.82 * strength);
  if (era === 'modern') return blend(c, ramp(NEON, lum(c) * 1.05), 0.45 * strength);
  if (era === 'ancient') {
    const blue = c[2] > c[0] + 18;
    return blend(c, ramp(blue ? LAPIS : CLAY, lum(c) * 1.05), (blue ? 0.65 : 0.68) * strength);
  }
  return c;
}

function moodTone(c: Rgb, mood: SceneSpec['mood']): Rgb {
  if (mood === 'grim') { const g = lum(c) * 255; return blend(c, [g, g, g], 0.65).map((v) => v * 0.84) as Rgb; }
  if (mood === 'dark') { const g = lum(c) * 255; return blend(c, [g * 0.85, g * 0.9, g * 1.1], 0.35).map((v) => v * 0.82) as Rgb; }
  return c;
}

const TIME_LIGHT: Record<TimeOfDay, [string, number]> = {
  dawn: ['#8a5c78', 0.2], day: ['#ffffff', 0], dusk: ['#5a2450', 0.3], night: ['#0b1232', 0.56],
};

export interface Paint {
  key: string;
  era: EraId;
  time: TimeOfDay;
  weather: Weather;
  mood: SceneSpec['mood'];
  /** Surfaces lit by the sky: terrain, buildings, pilgrims. */
  c(hex: string): string;
  /** Light sources: windows, lamps, screens, fire. Not dimmed by night. */
  e(hex: string): string;
  /** The sky itself. */
  s(hex: string): string;
  /** Sky gradient, zenith first, already painted. */
  sky: string[];
  horizon: string;
  /** True when lamps should be lit. */
  lamps: boolean;
}

const SKIES: Record<TimeOfDay, string[]> = {
  dawn: ['#2d3566', '#6d5590', '#c7798f', '#f4ab80', '#ffdca0'],
  day: ['#3774c4', '#5595d8', '#7db6e8', '#a9d6f0', '#d8eef2'],
  dusk: ['#1f1d4a', '#4b2d6b', '#933f6e', '#e0685a', '#ffb35c'],
  night: ['#060818', '#0b1028', '#121a3c', '#1c2850', '#2b3a62'],
};

function skyStops(time: TimeOfDay, weather: Weather, era: EraId): string[] {
  let stops = SKIES[weather === 'aurora' ? 'night' : time];
  if (era === 'modern' && weather !== 'aurora') {
    const neon = time === 'day' ? ['#2b2a6e', '#4a3a92', '#8148a8', '#d162a6', '#ffa48c'] : ['#0b0828', '#241154', '#561a74', '#a82a82', '#ff6a8a'];
    stops = stops.map((c, i) => mix(c, neon[i]!, 0.7));
  }
  if (era === 'ancient' && time === 'day') stops = ['#2a4a98', '#4873b2', '#86a8c2', '#cfc9a8', '#f0dca8'];
  const dim = time === 'night' ? 0.65 : time === 'day' ? 0 : 0.35;
  const over = (grey: string[], t: number): string[] => stops.map((c, i) => mix(c, mix(grey[i]!, '#0c0f1c', dim), t));
  switch (weather) {
    case 'rain': return over(['#47546a', '#576478', '#697588', '#7f8a98', '#96a0a8'], 0.82);
    case 'storm': return over(['#161b2c', '#242a3e', '#343a50', '#454c60', '#5a6070'], 0.9);
    case 'fog': return over(['#8e9aa8', '#9ea9b2', '#afb8bd', '#c2c8c8', '#d2d5d0'], 0.85);
    case 'snow': return over(['#6f7f9c', '#8695ae', '#9eabc0', '#b8c2d0', '#d2d8e0'], 0.8);
    case 'heat': return over(['#5a90c0', '#8fb4c4', '#c4c8b4', '#ead49c', '#f8d488'], time === 'day' ? 0.85 : 0.35);
    default: return stops;
  }
}

export function makePaint(spec: SceneSpec, time: TimeOfDay, weather: Weather): Paint {
  const { era, mood } = spec;
  const memoC = new Map<string, string>(), memoE = new Map<string, string>(), memoS = new Map<string, string>();
  const [light, amount] = TIME_LIGHT[weather === 'aurora' ? 'night' : time];
  const wet = weather === 'storm' ? 0.24 : weather === 'rain' ? 0.12 : 0;
  const memo = (m: Map<string, string>, f: (c: Rgb) => Rgb) => (hex: string): string => {
    let v = m.get(hex);
    if (v === undefined) { v = toHex(f(parse(hex))); m.set(hex, v); }
    return v;
  };
  const c = memo(memoC, (rgb) => {
    let x = eraTone(rgb, era, 1);
    // Sepia is already dim, so its nights are lighter than the others.
    x = blend(x, parse(light), era === 'victorian' ? amount * 0.72 : amount);
    if (wet) x = blend(x, [30, 38, 56], wet);
    return moodTone(x, mood);
  });
  const e = memo(memoE, (rgb) => moodTone(eraTone(rgb, era, 0.35), mood));
  const s = memo(memoS, (rgb) => {
    const x = eraTone(rgb, era, era === 'modern' ? 0.25 : 0.8);
    return moodTone(era === 'victorian' && time === 'night' ? blend(x, [120, 100, 90], 0.14) : x, mood);
  });
  const sky = skyStops(time, weather, era).map(s);
  return {
    key: `${era}|${time}|${weather}|${mood}`, era, time, weather, mood, c, e, s, sky, horizon: sky[sky.length - 1]!,
    lamps: time === 'night' || time === 'dusk' || weather === 'aurora' || weather === 'storm',
  };
}
