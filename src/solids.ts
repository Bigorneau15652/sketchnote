// The solids: a cube, a parallelepiped, a pyramid, a cylinder, a cone, a prism, a hexagonal pyramid (the hexahedron of the model), a dodecahedron and a sphere. A solid is an icon of the page
// whose shapes are drawn from a few choices (its kind, where the light comes from, how strong the contrast is, how deep it is and how it is turned) and from its colour. Each solid is a real
// object of three dimensions: it is turned, seen from above, flattened by a single point of its outline and lit by a light that stays where it is on the page; every face has a shade of the
// colour that depends on how it faces the light, and the curved surfaces (the sphere, the cylinder, the cone) have a gradient made of narrow bands. The shapes are drawn again each time a
// choice changes, in a square of 100 by 100 that the element stretches to its box. Pure module: no page, no application.
import type { IconElement, IconShapeData, Point } from "./elements";
import { t } from "./i18n";
import { hexToHsl, hslToHex, normalizeHex } from "./hsl";

export const SOLID_KINDS = [`cube`, `parallelepiped`, `pyramid`, `cylinder`, `cone`, `prism`, `hexahedron`, `dodecahedron`, `sphere`] as const;
export type SolidKind = (typeof SOLID_KINDS)[number];
export const isSolidKind = (v: unknown): v is SolidKind => typeof v === `string` && (SOLID_KINDS as readonly string[]).includes(v);

// What an element keeps of a solid. The colour is the fill of the element.
export interface SolidData {
  kind: SolidKind;
  // Where the light comes from, in degrees: 0 from the right, 90 from above, 180 from the left, 270 from below.
  light: number;
  // How oblique the light is, from 0 (from the front: the faces turned to us are the brightest, the others are alike) to 100 (almost level with the surface). Usual: 85.
  lightReach: number;
  // How different the faces are, from 0 (all the same) to 100.
  contrast: number;
  // How deep the solid is (35 is as deep as it is wide for a cube), from 10 to 70.
  depth: number;
  // How the solid is turned: the turn about its vertical axis (a positive angle shows its right side) and the tilt (a positive angle shows its top), in degrees.
  yaw: number;
  pitch: number;
  // The corners of the solid that were pulled with Ctrl: eight numbers (x then y of the top left, top right, bottom right and bottom left corners), as parts of the size of the solid.
  warp?: number[];
}

export const DEFAULT_SOLID: SolidData = { kind: `cube`, light: 135, lightReach: 85, contrast: 60, depth: 35, yaw: 28, pitch: 22 };
export const DEFAULT_SOLID_COLOR = `#d96b6b`;
export const SOLID_LIMITS = { light: { min: 0, max: 360 }, lightReach: { min: 0, max: 100 }, contrast: { min: 0, max: 100 }, depth: { min: 10, max: 70 }, yaw: { min: 0, max: 360 }, pitch: { min: -89, max: 89 } };
export const WARP_LIMIT = 0.9;

const clampNum = (n: number, min: number, max: number): number => Math.min(max, Math.max(min, n));
const r1 = (n: number): number => Math.round(n * 10) / 10;
const r3 = (n: number): number => Math.round(n * 1000) / 1000;

// Reads the choices of a solid from a file. Returns null when they are not valid; a wrong list of pulled corners is left out.
export function readSolid(value: unknown): SolidData | null {
  if (typeof value !== `object` || value === null || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  if (!isSolidKind(v.kind)) return null;
  const num = (x: unknown, fallback: number, min: number, max: number): number | null => (x === undefined ? fallback : typeof x === `number` && Number.isFinite(x) ? clampNum(Math.round(x), min, max) : null);
  const light = num(v.light, DEFAULT_SOLID.light, SOLID_LIMITS.light.min, SOLID_LIMITS.light.max);
  const lightReach = num(v.lightReach, DEFAULT_SOLID.lightReach, SOLID_LIMITS.lightReach.min, SOLID_LIMITS.lightReach.max);
  const contrast = num(v.contrast, DEFAULT_SOLID.contrast, SOLID_LIMITS.contrast.min, SOLID_LIMITS.contrast.max);
  const depth = num(v.depth, DEFAULT_SOLID.depth, SOLID_LIMITS.depth.min, SOLID_LIMITS.depth.max);
  const yaw = num(v.yaw, DEFAULT_SOLID.yaw, SOLID_LIMITS.yaw.min, SOLID_LIMITS.yaw.max);
  const pitch = num(v.pitch, DEFAULT_SOLID.pitch, SOLID_LIMITS.pitch.min, SOLID_LIMITS.pitch.max);
  if (light === null || lightReach === null || contrast === null || depth === null || yaw === null || pitch === null) return null;
  const out: SolidData = { kind: v.kind, light, lightReach, contrast, depth, yaw, pitch };
  const warp = v.warp;
  if (Array.isArray(warp) && warp.length === 8 && warp.every((n) => typeof n === `number` && Number.isFinite(n))) {
    const list = (warp as number[]).map((n) => r3(clampNum(n, -WARP_LIMIT, WARP_LIMIT)));
    if (list.some((n) => n !== 0)) out.warp = list;
  }
  return out;
}

// Returns the choices of a solid brought into their limits.
export function cleanSolid(data: SolidData): SolidData {
  return readSolid(data) ?? { ...DEFAULT_SOLID };
}

// ------------------------------------------------------------------------------------------------------------------------------------------------ light and colour

export type V3 = [number, number, number];

// The direction of the light: it comes from the angle on the page, more or less from the front (at 0 it comes from the front, at 100 it is almost level with the page).
function lightVector(angle: number, reach: number): V3 {
  const a = (angle * Math.PI) / 180;
  const h = (clampNum(reach, 0, 100) / 100) * 0.97;
  return [Math.cos(a) * h, -Math.sin(a) * h, Math.sqrt(1 - h * h)];
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (n: V3): V3 => {
  const l = Math.hypot(n[0], n[1], n[2]) || 1;
  return [n[0] / l, n[1] / l, n[2] / l];
};

// How much a surface faces the light, from 0 to 1.
function lambert(n: V3, light: V3): number {
  return clampNum(dot(n, light), 0, 1);
}

// The shade of a colour for a surface: lighter when it faces the light, darker when it does not, more or less according to the contrast.
function shade(color: string, facing: number, contrast: number): string {
  const base = hexToHsl(normalizeHex(color) ?? DEFAULT_SOLID_COLOR);
  const delta = (facing - 0.55) * (contrast / 100) * 95;
  return hslToHex({ h: base.h, s: base.s, l: clampNum(base.l + delta, 6, 96) });
}

// ------------------------------------------------------------------------------------------------------------------------------------------------ the meshes

// A solid of the model: points in space (x to the right, y downward, z toward the viewer) and faces that join them. The faces of a group make one surface (the side of a cylinder).
interface Mesh {
  verts: V3[];
  faces: { idx: number[]; group: number }[];
  // The point that the depth handle sits on (null when the depth does nothing for this solid) and the middle of the front face.
  depthAt: V3 | null;
  front: V3;
}

const SIZE = 100;

// Returns the size of a solid in front of the depth that the choices give: 35 makes it as deep as it is wide.
const depthOf = (data: SolidData): number => data.depth / 35;

function boxMesh(w: number, h: number, d: number, shear: number): Mesh {
  const verts: V3[] = [];
  for (const z of [d / 2, -d / 2]) for (const y of [-h / 2, h / 2]) for (const x of [-w / 2, w / 2]) verts.push([x + shear * (d / 2 - z) - (shear * d) / 2, y, z]);
  // 0 1 front top, 2 3 front bottom, 4 5 back top, 6 7 back bottom
  const faces = [[0, 1, 3, 2], [4, 5, 7, 6], [4, 5, 1, 0], [6, 7, 3, 2], [4, 0, 2, 6], [1, 5, 7, 3]].map((idx, group) => ({ idx, group }));
  return { verts, faces, depthAt: verts[4], front: [0, 0, d / 2] };
}

function ring(count: number, radius: number, y: number): V3[] {
  return Array.from({ length: count }, (_, i) => [radius * Math.cos((2 * Math.PI * i) / count), y, radius * Math.sin((2 * Math.PI * i) / count)] as V3);
}

const SEGMENTS = 40;

function meshOf(data: SolidData): Mesh | null {
  const dd = depthOf(data);
  switch (data.kind) {
    case `cube`:
      return boxMesh(1, 1, dd, 0);
    case `parallelepiped`:
      return boxMesh(1.25, 0.85, 0.85 * dd, 0.35);
    case `pyramid`: {
      // A pyramid on a triangle: three sides and the base.
      const d = dd;
      const verts: V3[] = [[-0.5, 0.5, d / 2], [0.5, 0.5, d / 2], [0, 0.5, -d / 2], [0, -0.5, 0]];
      const faces = [[0, 1, 2], [3, 0, 1], [3, 1, 2], [3, 2, 0]].map((idx, group) => ({ idx, group }));
      return { verts, faces, depthAt: verts[2], front: [0, 0.5, d / 2] };
    }
    case `prism`: {
      const d = 1.1 * dd;
      const verts: V3[] = [[0, -0.5, d / 2], [-0.5, 0.5, d / 2], [0.5, 0.5, d / 2], [0, -0.5, -d / 2], [-0.5, 0.5, -d / 2], [0.5, 0.5, -d / 2]];
      const faces = [[0, 1, 2], [3, 4, 5], [0, 1, 4, 3], [0, 2, 5, 3], [1, 2, 5, 4]].map((idx, group) => ({ idx, group }));
      return { verts, faces, depthAt: verts[3], front: [0, 0, d / 2] };
    }
    case `hexahedron`: {
      const verts: V3[] = [...ring(6, 0.5, 0.5), [0, -0.5, 0]];
      const faces = [{ idx: [0, 1, 2, 3, 4, 5], group: 0 }, ...[0, 1, 2, 3, 4, 5].map((i) => ({ idx: [6, i, (i + 1) % 6], group: i + 1 }))];
      return { verts, faces, depthAt: null, front: [0, 0, 0.5] };
    }
    case `cone`: {
      const verts: V3[] = [...ring(SEGMENTS, 0.5, 0.5), [0, -0.5, 0]];
      const faces = [{ idx: Array.from({ length: SEGMENTS }, (_, i) => i), group: 0 }, ...Array.from({ length: SEGMENTS }, (_, i) => ({ idx: [SEGMENTS, i, (i + 1) % SEGMENTS], group: 1 }))];
      return { verts, faces, depthAt: null, front: [0, 0, 0.5] };
    }
    case `cylinder`: {
      const verts: V3[] = [...ring(SEGMENTS, 0.5, -0.5), ...ring(SEGMENTS, 0.5, 0.5)];
      const faces = [
        { idx: Array.from({ length: SEGMENTS }, (_, i) => i), group: 0 },
        { idx: Array.from({ length: SEGMENTS }, (_, i) => SEGMENTS + i), group: 1 },
        ...Array.from({ length: SEGMENTS }, (_, i) => ({ idx: [i, (i + 1) % SEGMENTS, SEGMENTS + ((i + 1) % SEGMENTS), SEGMENTS + i], group: 2 })),
      ];
      return { verts, faces, depthAt: null, front: [0, 0, 0.5] };
    }
    case `dodecahedron`:
      return dodecahedron();
    default:
      return null;
  }
}

// The regular dodecahedron: its twenty corners, and its twelve faces found from the directions of the faces (the corners of an icosahedron).
function dodecahedron(): Mesh {
  const p = (1 + Math.sqrt(5)) / 2;
  const q = 1 / p;
  const raw: V3[] = [];
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) raw.push([x, y, z]);
  for (const a of [-1, 1]) for (const b of [-1, 1]) raw.push([0, a * q, b * p], [a * q, b * p, 0], [a * p, 0, b * q]);
  const verts = raw.map((v) => [v[0] * 0.3, v[1] * 0.3, v[2] * 0.3] as V3);
  const dirs: V3[] = [];
  for (const a of [-1, 1]) for (const b of [-1, 1]) dirs.push(norm([0, a * p, b]), norm([a * p, b, 0]), norm([a, 0, b * p]));
  const faces = dirs.map((d, group) => {
    const idx = verts.map((v, i) => ({ i, s: dot(v, d) })).sort((x, y) => y.s - x.s).slice(0, 5).map((e) => e.i);
    // The corners go round the face: they are sorted by their angle about its direction.
    const u: V3 = norm(cross(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
    const w = cross(d, u);
    idx.sort((a, b) => Math.atan2(dot(verts[a], w), dot(verts[a], u)) - Math.atan2(dot(verts[b], w), dot(verts[b], u)));
    return { idx, group };
  });
  return { verts, faces, depthAt: null, front: [0, 0, 0.3] };
}

// ------------------------------------------------------------------------------------------------------------------------------------------------ the view

// Turns a point of the model: first about the vertical axis, then tilted.
function turn(p: V3, yaw: number, pitch: number): V3 {
  const a = (-yaw * Math.PI) / 180;
  const b = (-pitch * Math.PI) / 180;
  const x1 = p[0] * Math.cos(a) + p[2] * Math.sin(a);
  const z1 = -p[0] * Math.sin(a) + p[2] * Math.cos(a);
  return [x1, p[1] * Math.cos(b) - z1 * Math.sin(b), p[1] * Math.sin(b) + z1 * Math.cos(b)];
}

// The result of drawing a solid: its shapes in a square of 100 by 100, the extent of the solid before that (points of the page for a size of 100) and where the points of the model go.
export interface SolidGeometry {
  shapes: IconShapeData[];
  // The box of the solid on the plane, before it is stretched to the box of the element.
  x0: number;
  y0: number;
  w: number;
  h: number;
  // The size of the solid before its corners were pulled.
  base: { x0: number; y0: number; w: number; h: number };
  // Where a point of the model is on the plane (the same plane as x0, y0, w and h).
  at: (p: V3) => Point;
  // The points that the handles sit on: the middle of the solid and the point of its depth (null when the depth does nothing).
  centre: V3;
  front: V3;
  depthAt: V3 | null;
  // Where a corner of the unpulled size is once pulled (0 top left, 1 top right, 2 bottom right, 3 bottom left).
  cornerAt: (i: number) => Point;
}

interface Prim {
  pts: Point[];
  paint?: string;
  stroke?: boolean;
  closed?: boolean;
}

const fmt = (p: Point): string => `${r1(p[0])},${r1(p[1])}`;
const pathOf = (pts: Point[], closed: boolean): string => `M${pts.map(fmt).join(`L`)}${closed ? `Z` : ``}`;

// Joins edges end to end into lines that go on through the corners where only two edges meet, so that a curve is a single stroke.
function chains(edges: [number, number][]): { ids: number[]; closed: boolean }[] {
  const around = new Map<number, number[]>();
  edges.forEach(([a, b], k) => {
    around.set(a, [...(around.get(a) ?? []), k]);
    around.set(b, [...(around.get(b) ?? []), k]);
  });
  const used = new Set<number>();
  const out: { ids: number[]; closed: boolean }[] = [];
  const walk = (start: number, firstEdge: number): { ids: number[]; closed: boolean } => {
    const ids = [start];
    let at = start;
    let edge = firstEdge;
    for (;;) {
      used.add(edge);
      const [a, b] = edges[edge];
      at = a === at ? b : a;
      ids.push(at);
      const next = (around.get(at) ?? []).filter((k) => !used.has(k));
      if ((around.get(at) ?? []).length !== 2 || next.length === 0) return { ids, closed: at === start };
      edge = next[0];
    }
  };
  for (const [v, list] of around) if (list.length !== 2) for (const k of list) if (!used.has(k)) out.push(walk(v, k));
  for (const [v, list] of around) for (const k of list) if (!used.has(k)) out.push(walk(v, k));
  return out;
}

// Draws a solid with a colour: the shapes of its faces and of its edges, and the geometry that the handles need.
export function solidGeometry(data: SolidData, color: string): SolidGeometry {
  const light = lightVector(data.light, data.lightReach);
  const prims: Prim[] = [];
  let points: Point[] = [];
  let at: (p: V3) => Point;
  let centre: V3 = [0, 0, 0];
  let front: V3 = [0, 0, 0.5];
  let depthAt: V3 | null = null;
  const mesh = meshOf(data);
  if (mesh) {
    const rotated = mesh.verts.map((v) => turn(v, data.yaw, data.pitch));
    const flat = rotated.map((v): Point => [v[0] * SIZE, v[1] * SIZE]);
    points = flat;
    const mid: V3 = [0, 0, 0];
    const faces = mesh.faces.map((f) => {
      let n = norm(cross(sub(rotated[f.idx[1]], rotated[f.idx[0]]), sub(rotated[f.idx[2]], rotated[f.idx[0]])));
      const centroid: V3 = f.idx.reduce<V3>((s, i) => [s[0] + rotated[i][0] / f.idx.length, s[1] + rotated[i][1] / f.idx.length, s[2] + rotated[i][2] / f.idx.length], [0, 0, 0]);
      // The normal points out of the solid, which is around the origin.
      if (dot(n, sub(centroid, mid)) < 0) n = [-n[0], -n[1], -n[2]];
      return { ...f, n, seen: n[2] > 0.02 };
    });
    for (const f of faces) if (f.seen) prims.push({ pts: f.idx.map((i) => flat[i]), paint: shade(color, lambert(f.n, light), data.contrast), closed: true });
    // The edges: those of the faces that are seen, but not the ones between two faces of one curved surface.
    const edgeFaces = new Map<string, number[]>();
    faces.forEach((f, k) => f.idx.forEach((a, i) => {
      const b = f.idx[(i + 1) % f.idx.length];
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      edgeFaces.set(key, [...(edgeFaces.get(key) ?? []), k]);
    }));
    const drawn: [number, number][] = [];
    for (const [key, list] of edgeFaces) {
      const seen = list.filter((k) => faces[k].seen);
      if (seen.length === 0) continue;
      const same = list.length === 2 && faces[list[0]].group === faces[list[1]].group;
      if (seen.length === 2 && same) continue;
      const [a, b] = key.split(`,`).map(Number);
      drawn.push([a, b]);
    }
    for (const c of chains(drawn)) prims.push({ pts: c.ids.map((i) => flat[i]), stroke: true, closed: c.closed });
    at = (p) => {
      const v = turn(p, data.yaw, data.pitch);
      return [v[0] * SIZE, v[1] * SIZE];
    };
    front = mesh.front;
    depthAt = mesh.depthAt;
  } else {
    // The sphere: discs that get smaller and lean toward the light, and its outline. It looks the same from everywhere.
    const R = SIZE / 2;
    const a = (data.light * Math.PI) / 180;
    const lean = data.lightReach / DEFAULT_SOLID.lightReach;
    const towards: Point = [Math.cos(a) * lean, -Math.sin(a) * lean];
    const circle = (cx: number, cy: number, r: number): Point[] => Array.from({ length: 48 }, (_, i) => [cx + r * Math.cos((2 * Math.PI * i) / 48), cy + r * Math.sin((2 * Math.PI * i) / 48)] as Point);
    const steps = 28;
    for (let i = 0; i <= steps; i++) {
      const s = i / steps;
      prims.push({ pts: circle(towards[0] * R * 0.45 * s, towards[1] * R * 0.45 * s, R * (1 - 0.9 * s)), paint: shade(color, 0.12 + 0.88 * Math.pow(s, 0.85), data.contrast), closed: true });
    }
    const outline = circle(0, 0, R);
    prims.push({ pts: outline, stroke: true, closed: true });
    points = outline;
    at = (p) => [p[0] * SIZE, p[1] * SIZE];
  }
  // The size of the solid, and the corners that were pulled.
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const base = { x0: Math.min(...xs), y0: Math.min(...ys), w: Math.max(1e-6, Math.max(...xs) - Math.min(...xs)), h: Math.max(1e-6, Math.max(...ys) - Math.min(...ys)) };
  const warp = data.warp;
  const bend = (p: Point): Point => {
    if (!warp) return p;
    const u = (p[0] - base.x0) / base.w;
    const v = (p[1] - base.y0) / base.h;
    const weights = [(1 - u) * (1 - v), u * (1 - v), u * v, (1 - u) * v];
    let dx = 0;
    let dy = 0;
    weights.forEach((wt, i) => {
      dx += wt * warp[2 * i];
      dy += wt * warp[2 * i + 1];
    });
    return [p[0] + dx * base.w, p[1] + dy * base.h];
  };
  const cornerAt = (i: number): Point => bend([base.x0 + (i === 1 || i === 2 ? base.w : 0), base.y0 + (i >= 2 ? base.h : 0)]);
  const bent = points.map(bend);
  const bx = bent.map((p) => p[0]);
  const by = bent.map((p) => p[1]);
  const x0 = Math.min(...bx);
  const y0 = Math.min(...by);
  const w = Math.max(1e-6, Math.max(...bx) - x0);
  const h = Math.max(1e-6, Math.max(...by) - y0);
  const put = (p: Point): Point => {
    const q = bend(p);
    return [((q[0] - x0) / w) * 100, ((q[1] - y0) / h) * 100];
  };
  const shapes: IconShapeData[] = prims.map((pr) => {
    const d = pathOf(pr.pts.map(put), pr.closed === true);
    return pr.paint !== undefined ? { d, fill: true, stroke: false, closed: true, paint: pr.paint } : { d, fill: false, stroke: true, closed: pr.closed === true };
  });
  return { shapes, x0, y0, w, h, base, at: (p) => bend(at(p)), centre, front, depthAt, cornerAt };
}

// Returns the shapes of a solid in a square of 100 by 100, with the colour given.
export function solidShapes(data: SolidData, color: string): IconShapeData[] {
  return solidGeometry(data, color).shapes;
}

// Returns only the lines of a solid (for its pictogram).
export function solidIconShapes(kind: SolidKind): IconShapeData[] {
  return solidShapes({ ...DEFAULT_SOLID, kind }, `#808080`).filter((s) => s.stroke);
}

export const SOLID_VB: [number, number, number, number] = [0, 0, 100, 100];

// ------------------------------------------------------------------------------------------------------------------------------------------------ the element


// Builds the element that a drag with the solid tool makes.
export function solidElement(data: SolidData, box: { x: number; y: number; w: number; h: number }, color: string | null, ink: { stroke: string; strokeWidth: number; roughness: number; seed: number }, elementId: string): IconElement {
  const fill = color && normalizeHex(color) ? color : DEFAULT_SOLID_COLOR;
  const clean = cleanSolid(data);
  return {
    id: elementId,
    type: `icon`,
    x: r1(box.x),
    y: r1(box.y),
    width: r1(box.w),
    height: r1(box.h),
    name: solidName(clean.kind),
    vb: [...SOLID_VB],
    shapes: solidShapes(clean, fill),
    solid: clean,
    fill,
    fillStyle: `solid`,
    stroke: ink.stroke,
    strokeWidth: ink.strokeWidth,
    roughness: ink.roughness,
    seed: ink.seed,
  };
}

// Returns the element with its choices changed (and, when given, its colour), and its shapes drawn again.
export function withSolid(el: IconElement, data: SolidData, color?: string): IconElement {
  const clean = cleanSolid(data);
  const fill = color && normalizeHex(color) ? color : el.fill && normalizeHex(el.fill) ? el.fill : DEFAULT_SOLID_COLOR;
  return { ...el, solid: clean, name: solidName(clean.kind), vb: [...SOLID_VB], shapes: solidShapes(clean, fill), fill, fillStyle: `solid` };
}

// ------------------------------------------------------------------------------------------------------------------------------------------------ names

export function solidName(kind: SolidKind): string {
  const names: Record<SolidKind, string> = {
    cube: t(`Cube`),
    parallelepiped: t(`Parallélépipède`),
    pyramid: t(`Pyramide`),
    cylinder: t(`Cylindre`),
    cone: t(`Cône`),
    prism: t(`Prisme`),
    hexahedron: t(`Hexaèdre`),
    dodecahedron: t(`Dodécaèdre`),
    sphere: t(`Sphère`),
  };
  return names[kind];
}
