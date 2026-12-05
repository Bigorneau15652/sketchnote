// The zones of the free structure: the places of the page that the user traces, moves and resizes. A zone is kept as a part of the page (from 0 to 1), so that it keeps its place when the
// page changes size. This module holds the checks of what a file says, the conversion to the dotted places of the page (slots), and the geometry of the gestures (move, resize, trace, hit
// test of the handles). Pure module: no page, no application.
import type { Point } from "./elements";
import type { Box } from "./geometry";
import type { Slot } from "./layout";

export const MAX_FREE_ZONES = 40;
// The smallest zone, as a part of the page, and the smallest one that is traced with the pointer, in units of the page.
export const MIN_ZONE_PART = 0.03;
export const MIN_TRACED_SIZE = 40;

export type ZoneShape = `rect` | `ellipse`;
export const ZONE_SHAPES: ZoneShape[] = [`rect`, `ellipse`];
export const isZoneShape = (value: unknown): value is ZoneShape => value === `rect` || value === `ellipse`;

export interface FreeZone {
  x: number;
  y: number;
  w: number;
  h: number;
  shape: ZoneShape;
}

const r4 = (n: number): number => Math.round(n * 10000) / 10000;

// The zone that a new free sketchnote starts with: one large zone that fills the page inside its margin.
export function defaultFreeZones(): FreeZone[] {
  return [{ x: 0.05, y: 0.05, w: 0.9, h: 0.9, shape: `rect` }];
}

// Returns the zones read from a file: every zone that is not valid is left out, a zone that goes outside the page is brought back inside, and there are at most 40. An absent value gives the
// zone of a new page.
export function cleanZones(value: unknown): FreeZone[] {
  if (value === undefined) return defaultFreeZones();
  if (!Array.isArray(value)) return [];
  const out: FreeZone[] = [];
  for (const item of value) {
    if (out.length >= MAX_FREE_ZONES || typeof item !== `object` || item === null) continue;
    const z = item as Record<string, unknown>;
    if (![z.x, z.y, z.w, z.h].every((n) => typeof n === `number` && Number.isFinite(n))) continue;
    const w = Math.min(1, Math.max(MIN_ZONE_PART, z.w as number));
    const h = Math.min(1, Math.max(MIN_ZONE_PART, z.h as number));
    const x = Math.min(1 - w, Math.max(0, z.x as number));
    const y = Math.min(1 - h, Math.max(0, z.y as number));
    out.push({ x: r4(x), y: r4(y), w: r4(w), h: r4(h), shape: isZoneShape(z.shape) ? z.shape : `rect` });
  }
  return out;
}

// Returns the dotted places of the page for the zones.
export function zonesToSlots(zones: FreeZone[], page: { width: number; height: number }): Slot[] {
  return zones.map((z): Slot => ({ x: r1(z.x * page.width), y: r1(z.y * page.height), width: r1(z.w * page.width), height: r1(z.h * page.height), shape: z.shape }));
}

const r1 = (n: number): number => Math.round(n * 10) / 10;

// Returns the zone for a box of the page (in units of the page), kept inside the page.
export function boxToZone(box: Box, page: { width: number; height: number }, shape: ZoneShape): FreeZone {
  const w = Math.min(1, Math.max(MIN_ZONE_PART, box.w / page.width));
  const h = Math.min(1, Math.max(MIN_ZONE_PART, box.h / page.height));
  return { x: r4(Math.min(1 - w, Math.max(0, box.x / page.width))), y: r4(Math.min(1 - h, Math.max(0, box.y / page.height))), w: r4(w), h: r4(h), shape };
}

export type ZoneHandle = `nw` | `n` | `ne` | `e` | `se` | `s` | `sw` | `w`;
export const ZONE_HANDLES: ZoneHandle[] = [`nw`, `n`, `ne`, `e`, `se`, `s`, `sw`, `w`];

// Returns where a handle is on a box.
export function handlePoint(box: Box, handle: ZoneHandle): Point {
  const x = handle.includes(`w`) ? box.x : handle.includes(`e`) ? box.x + box.w : box.x + box.w / 2;
  const y = handle.includes(`n`) ? box.y : handle.includes(`s`) ? box.y + box.h : box.y + box.h / 2;
  return [x, y];
}

// Returns the handle that is within a radius of a point, or null. The corners come before the sides.
export function handleAt(box: Box, p: Point, radius: number): ZoneHandle | null {
  const order: ZoneHandle[] = [`nw`, `ne`, `se`, `sw`, `n`, `e`, `s`, `w`];
  for (const h of order) {
    const [x, y] = handlePoint(box, h);
    if (Math.hypot(p[0] - x, p[1] - y) <= radius) return h;
  }
  return null;
}

// Returns a box moved by a distance, kept inside the page.
export function moveBox(box: Box, dx: number, dy: number, page: { width: number; height: number }): Box {
  return { x: Math.min(page.width - box.w, Math.max(0, box.x + dx)), y: Math.min(page.height - box.h, Math.max(0, box.y + dy)), w: box.w, h: box.h };
}

// Returns a box resized by dragging one of its handles to a point: the opposite side or corner stays, the box never gets smaller than `min` and never leaves the page.
export function resizeBox(box: Box, handle: ZoneHandle, p: Point, min: number, page: { width: number; height: number }): Box {
  let left = box.x;
  let top = box.y;
  let right = box.x + box.w;
  let bottom = box.y + box.h;
  const px = Math.min(page.width, Math.max(0, p[0]));
  const py = Math.min(page.height, Math.max(0, p[1]));
  if (handle.includes(`w`)) left = Math.min(px, right - min);
  if (handle.includes(`e`)) right = Math.max(px, left + min);
  if (handle.includes(`n`)) top = Math.min(py, bottom - min);
  if (handle.includes(`s`)) bottom = Math.max(py, top + min);
  return { x: left, y: top, w: right - left, h: bottom - top };
}

// Returns the box traced by dragging from a point to another, kept inside the page, or null when it is too small to be a zone.
export function tracedBox(a: Point, b: Point, page: { width: number; height: number }): Box | null {
  const x0 = Math.min(page.width, Math.max(0, Math.min(a[0], b[0])));
  const y0 = Math.min(page.height, Math.max(0, Math.min(a[1], b[1])));
  const x1 = Math.min(page.width, Math.max(0, Math.max(a[0], b[0])));
  const y1 = Math.min(page.height, Math.max(0, Math.max(a[1], b[1])));
  if (x1 - x0 < MIN_TRACED_SIZE || y1 - y0 < MIN_TRACED_SIZE) return null;
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

// Tells whether two lists of zones are the same.
export function sameZones(a: FreeZone[], b: FreeZone[]): boolean {
  return a.length === b.length && a.every((z, i) => z.x === b[i].x && z.y === b[i].y && z.w === b[i].w && z.h === b[i].h && z.shape === b[i].shape);
}
