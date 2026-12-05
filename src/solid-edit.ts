// Editing a solid on the page: the two handles of a selected solid (one turns it, the other sets its depth), the turn and the depth that a drag gives, and a corner pulled with Ctrl. A solid
// keeps its scale when it is turned or made deeper: its box grows or shrinks around a point that stays where it was on the page (the middle of the solid when it is turned, the middle of its
// front face when its depth changes, the opposite corner when a corner is pulled), whatever the rotation and the mirror of the element. Pure module: no page, no application.
import type { IconElement, Point } from "./elements";
import { boxOf, rotatePoint } from "./geometry";
import type { Box } from "./geometry";
import { cleanSolid, DEFAULT_SOLID_COLOR, SOLID_LIMITS, SolidData, solidGeometry, SolidGeometry, V3, WARP_LIMIT, withSolid } from "./solids";

export type SolidElement = IconElement & { solid: SolidData };
export type SolidHandle = `turn` | `depth`;

// Tells whether an element is a solid.
export function isSolid(el: { type: string }): el is SolidElement {
  return el.type === `icon` && (el as IconElement).solid !== undefined;
}

const colourOf = (el: IconElement): string => el.fill ?? DEFAULT_SOLID_COLOR;

// The turn of an element: from its own frame (before its mirror and its rotation) to the page, and back.
function frame(el: IconElement): { toPage: (p: Point) => Point; toLocal: (p: Point) => Point; centre: Point; box: Box } {
  const { box, angle } = boxOf(el);
  const centre: Point = [box.x + box.w / 2, box.y + box.h / 2];
  const fx = el.flipX === true;
  const fy = el.flipY === true;
  return {
    box,
    centre,
    toPage: (p) => {
      const q: Point = [fx ? 2 * centre[0] - p[0] : p[0], fy ? 2 * centre[1] - p[1] : p[1]];
      return angle === 0 ? q : rotatePoint(q, centre, angle);
    },
    toLocal: (p) => {
      const q = angle === 0 ? p : rotatePoint(p, centre, -angle);
      return [fx ? 2 * centre[0] - q[0] : q[0], fy ? 2 * centre[1] - q[1] : q[1]];
    },
  };
}

// Where a point of the plane of the solid is in the frame of the element (before its mirror and its rotation).
function localOf(box: Box, g: SolidGeometry, q: Point): Point {
  return [box.x + ((q[0] - g.x0) / g.w) * box.w, box.y + ((q[1] - g.y0) / g.h) * box.h];
}

// Returns the page positions of the two handles of a solid: the one that turns it (in the middle) and the one of its depth (null for the solids that have no depth).
export function solidHandles(el: SolidElement): { turn: Point; depth: Point | null } {
  const f = frame(el);
  const g = solidGeometry(el.solid, colourOf(el));
  return { turn: f.toPage(localOf(f.box, g, g.at(g.centre))), depth: g.depthAt ? f.toPage(localOf(f.box, g, g.at(g.depthAt))) : null };
}

// Returns the handle of a solid that is within a radius of a point of the page, or null; the depth handle is tried first because it can lie over the middle.
export function solidHandleAt(el: SolidElement, p: Point, radius: number): SolidHandle | null {
  const h = solidHandles(el);
  if (h.depth && Math.hypot(h.depth[0] - p[0], h.depth[1] - p[1]) <= radius) return `depth`;
  if (Math.hypot(h.turn[0] - p[0], h.turn[1] - p[1]) <= radius) return `turn`;
  return null;
}

// Gives a solid new choices and a new box so that a point of the model (given for the old choices and the new ones) stays where it was on the page, and the scale does not change.
function reanchor(el: SolidElement, data: SolidData, anchor: (g: SolidGeometry, d: SolidData) => Point): SolidElement {
  const next = cleanSolid(data);
  const colour = colourOf(el);
  const gOld = solidGeometry(el.solid, colour);
  const gNew = solidGeometry(next, colour);
  const f = frame(el);
  const sx = f.box.w / gOld.w;
  const sy = f.box.h / gOld.h;
  const aOld = anchor(gOld, el.solid);
  const aNew = anchor(gNew, next);
  const fixed: Point = [f.box.x + ((aOld[0] - gOld.x0) / gOld.w) * f.box.w, f.box.y + ((aOld[1] - gOld.y0) / gOld.h) * f.box.h];
  const w = Math.max(1, gNew.w * sx);
  const h = Math.max(1, gNew.h * sy);
  const wanted: Box = { x: fixed[0] - ((aNew[0] - gNew.x0) / gNew.w) * w, y: fixed[1] - ((aNew[1] - gNew.y0) / gNew.h) * h, w, h };
  // The element is mirrored and turned about the middle of its box, which moves by d: the box is shifted by t = M d - d (M is the mirror then the turn) so that the point stays on the page.
  const d: Point = [wanted.x + w / 2 - f.centre[0], wanted.y + h / 2 - f.centre[1]];
  const origin = f.toPage(f.centre);
  const moved = f.toPage([f.centre[0] + d[0], f.centre[1] + d[1]]);
  const t: Point = [moved[0] - origin[0] - d[0], moved[1] - origin[1] - d[1]];
  const r2 = (n: number): number => Math.round(n * 100) / 100;
  const out = withSolid(el, next);
  return { ...out, x: r2(wanted.x + t[0]), y: r2(wanted.y + t[1]), width: r2(w), height: r2(h) } as SolidElement;
}

// Returns a solid with a choice of its view changed (the turn, the tilt or the depth), its size on the page kept; the middle of the solid, or of its front face for the depth, stays in place.
export function changeSolidView(el: SolidElement, partial: Partial<SolidData>): SolidElement {
  const next = { ...el.solid, ...partial };
  const byDepth = partial.depth !== undefined && partial.yaw === undefined && partial.pitch === undefined;
  return reanchor(el, next, (g) => g.at(byDepth ? g.front : g.centre));
}

// The turn that a drag gives: the pointer going to the right shows the left side of the solid, going down shows its top. The movement is taken in the frame of the element (so a mirrored solid
// follows the pointer). With Shift the turn goes by steps of 15 degrees.
export function turnSolid(orig: SolidElement, start: Point, to: Point, step: boolean): SolidElement {
  const f = frame(orig);
  const a = f.toLocal(start);
  const b = f.toLocal(to);
  const speed = 0.7;
  let yaw = orig.solid.yaw - (b[0] - a[0]) * speed;
  let pitch = orig.solid.pitch + (b[1] - a[1]) * speed;
  if (step) {
    yaw = Math.round(yaw / 15) * 15;
    pitch = Math.round(pitch / 15) * 15;
  }
  yaw = ((Math.round(yaw) % 360) + 360) % 360;
  pitch = Math.min(SOLID_LIMITS.pitch.max, Math.max(SOLID_LIMITS.pitch.min, Math.round(pitch)));
  return changeSolidView(orig, { yaw, pitch });
}

// The depth that a drag gives: the handle follows the pointer along the direction in which the depth goes on the page.
export function deepenSolid(orig: SolidElement, to: Point): SolidElement {
  const h = solidHandles(orig).depth;
  if (!h) return orig;
  const d0 = orig.solid.depth;
  const step = d0 < SOLID_LIMITS.depth.max ? 1 : -1;
  const probe = solidHandles(changeSolidView(orig, { depth: d0 + step })).depth;
  if (!probe) return orig;
  const v: Point = [(probe[0] - h[0]) * step, (probe[1] - h[1]) * step];
  const len = v[0] * v[0] + v[1] * v[1];
  if (len < 1e-9) return orig;
  const depth = d0 + ((to[0] - h[0]) * v[0] + (to[1] - h[1]) * v[1]) / len;
  return changeSolidView(orig, { depth: Math.min(SOLID_LIMITS.depth.max, Math.max(SOLID_LIMITS.depth.min, Math.round(depth))) });
}

// Pulls one corner of the size of a solid (0 top left, 1 top right, 2 bottom right, 3 bottom left) by the distance that the pointer went from `from` to `to`: the solid leans and its faces
// follow, as the shapes that are pulled by a corner do. The opposite corner stays where it is on the page.
export function pullSolidCorner(orig: SolidElement, corner: number, from: Point, to: Point): SolidElement {
  if (corner < 0 || corner > 3) return orig;
  const f = frame(orig);
  const g = solidGeometry(orig.solid, colourOf(orig));
  const a = f.toLocal(from);
  const b = f.toLocal(to);
  const sx = f.box.w / g.w;
  const sy = f.box.h / g.h;
  const warp = [...(orig.solid.warp ?? [0, 0, 0, 0, 0, 0, 0, 0])];
  const clamp = (n: number): number => Math.min(WARP_LIMIT, Math.max(-WARP_LIMIT, n));
  warp[2 * corner] = clamp(warp[2 * corner] + (b[0] - a[0]) / (g.base.w * sx));
  warp[2 * corner + 1] = clamp(warp[2 * corner + 1] + (b[1] - a[1]) / (g.base.h * sy));
  const opposite = (corner + 2) % 4;
  return reanchor(orig, { ...orig.solid, warp }, (geo) => geo.cornerAt(opposite));
}

// Tells whether a solid has corners that were pulled.
export function isWarped(el: SolidElement): boolean {
  return el.solid.warp !== undefined;
}

// Puts the corners of a solid back as they were (its size on the page changes with its shape).
export function straightenSolid(el: SolidElement): SolidElement {
  const { warp: _w, ...rest } = el.solid;
  void _w;
  return reanchor(el, rest as SolidData, (g) => g.at(g.centre));
}

export type { V3 };
