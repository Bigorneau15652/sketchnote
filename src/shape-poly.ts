// The outline of a shape that was deformed (Ctrl and a corner): a rectangle, a diamond, a triangle or an ellipse keeps its box and, besides, the points of its outline as parts of the box
// (from 0 to 1 on both sides). A shape that was never deformed has no such points: its outline is the usual one. This file only knows the points; the gestures are in deform.ts.
// Pure module: no page, no application.
import type { Point } from "./elements";

export const MAX_POLY_POINTS = 64;
// How many points an ellipse has once it is deformed.
export const ELLIPSE_POINTS = 48;

export type DeformableType = `rect` | `diamond` | `triangle` | `ellipse`;
export const DEFORMABLE_TYPES: DeformableType[] = [`rect`, `diamond`, `triangle`, `ellipse`];

const r4 = (n: number): number => Math.round(n * 1000000) / 1000000;

// Returns the points of the outline of a shape that was not deformed, as parts of its box.
export function basePoly(type: DeformableType): Point[] {
  switch (type) {
    case `rect`:
      return [[0, 0], [1, 0], [1, 1], [0, 1]];
    case `diamond`:
      return [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]];
    case `triangle`:
      return [[0.5, 0], [1, 1], [0, 1]];
    case `ellipse`: {
      const out: Point[] = [];
      for (let i = 0; i < ELLIPSE_POINTS; i++) {
        const a = (i / ELLIPSE_POINTS) * Math.PI * 2 - Math.PI / 2;
        out.push([r4(0.5 + 0.5 * Math.cos(a)), r4(0.5 + 0.5 * Math.sin(a))]);
      }
      return out;
    }
  }
}

// Reads the points of an outline from a file: 3 to 64 points inside the box (a little beyond is brought back). Returns undefined when absent and null when it is not valid.
export function readPoly(value: unknown): Point[] | undefined | null {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length < 3 || value.length > MAX_POLY_POINTS) return null;
  const out: Point[] = [];
  for (const p of value) {
    if (!Array.isArray(p) || p.length !== 2 || typeof p[0] !== `number` || typeof p[1] !== `number` || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) return null;
    if (p[0] < -0.05 || p[0] > 1.05 || p[1] < -0.05 || p[1] > 1.05) return null;
    out.push([r4(Math.min(1, Math.max(0, p[0]))), r4(Math.min(1, Math.max(0, p[1])))]);
  }
  return out;
}

// Returns the points of the outline of a shape on the page (before its rotation and its mirror), from its box and the points of its outline as parts of the box.
export function absolutePoints(poly: Point[], box: { x: number; y: number; w: number; h: number }): Point[] {
  return poly.map((p): Point => [box.x + p[0] * box.w, box.y + p[1] * box.h]);
}
