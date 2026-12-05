// The relief (3D) of a text: the letters are given a thickness, drawn as copies of the text pushed away from the light, in a colour that is a darker shade of the colour of the text (or a
// lighter one for a dark text) that the user can move. The relief goes opposite to where the light comes from on the page, as the faces of the 3D shapes do. Pure module.
import { hexToHsl, hslToHex, normalizeHex } from "./hsl";

export const MAX_RELIEF = 30;
export const DEFAULT_RELIEF_LIGHT = 135;
export const MAX_RELIEF_TONE = 100;
// How oblique the light of the relief is, from 0 (from the front: the relief hides behind the letters) to 100 (the whole thickness is seen).
export const DEFAULT_RELIEF_REACH = 100;

const clampNum = (n: number, min: number, max: number): number => Math.min(max, Math.max(min, n));

// Returns a thickness brought into its limits (a whole number of pixels, 0 for no relief).
export function cleanRelief(n: number): number {
  return Number.isFinite(n) ? clampNum(Math.round(n), 0, MAX_RELIEF) : 0;
}

// Returns an angle of the light brought into 0 to 360 degrees (0 from the right, 90 from above, 180 from the left, 270 from below).
export function cleanReliefLight(n: number): number {
  return Number.isFinite(n) ? clampNum(Math.round(n), 0, 360) : DEFAULT_RELIEF_LIGHT;
}

// Returns a shift of the colour of the sides brought into its limits.
export function cleanReliefTone(n: number): number {
  return Number.isFinite(n) ? clampNum(Math.round(n), -MAX_RELIEF_TONE, MAX_RELIEF_TONE) : 0;
}

// Returns a reach of the light brought into 0 to 100.
export function cleanReliefReach(n: number): number {
  return Number.isFinite(n) ? clampNum(Math.round(n), 0, 100) : DEFAULT_RELIEF_REACH;
}

// The shift of the whole thickness on the page: opposite to the light (a light from above and on the left pushes the relief down and to the right).
export function reliefVector(thickness: number, light: number, reach = DEFAULT_RELIEF_REACH): [number, number] {
  const a = (light * Math.PI) / 180;
  const length = thickness * (cleanReliefReach(reach) / 100);
  const x = Math.round(-Math.cos(a) * length * 100) / 100;
  const y = Math.round(Math.sin(a) * length * 100) / 100;
  return [x === 0 ? 0 : x, y === 0 ? 0 : y];
}

// The shifts of the copies of the text, from the farthest to the nearest: about one for each pixel of thickness.
export function reliefLayers(thickness: number, light: number, reach = DEFAULT_RELIEF_REACH): [number, number][] {
  const [vx, vy] = reliefVector(thickness, light, reach);
  // A light from the front hides the relief behind the letters: there is nothing to draw.
  if (vx === 0 && vy === 0) return [];
  const count = Math.min(MAX_RELIEF, Math.max(1, Math.ceil((thickness * cleanReliefReach(reach)) / 100 - 1e-6)));
  const out: [number, number][] = [];
  for (let k = count; k >= 1; k--) out.push([Math.round((vx * k * 100) / count) / 100, Math.round((vy * k * 100) / count) / 100]);
  return out;
}

// The colour of the sides: darker than the colour of the text, or lighter when the text is dark (a black text could not have a darker side). The tone moves it from its automatic value,
// toward lighter (positive) or darker (negative).
export function sideColor(stroke: string, tone: number): string {
  const base = hexToHsl(normalizeHex(stroke) ?? `#000000`);
  const automatic = base.l > 30 ? -28 : 40;
  return hslToHex({ h: base.h, s: base.s, l: clampNum(base.l + automatic + tone * 0.5, 4, 96) });
}
