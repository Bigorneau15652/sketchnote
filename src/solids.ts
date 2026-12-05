// The solids: a cube, a parallelepiped, a pyramid, a cylinder, a cone, a prism, a hexagonal pyramid (the hexahedron of the model), a dodecahedron and a sphere. A solid is an icon of the page
// whose shapes are drawn from a few choices (its kind, where the light comes from, how strong the contrast is and how deep it is) and from its colour: every face has a shade of the
// colour that depends on how it faces the light, and the curved surfaces (the sphere, the cylinder, the cone) have a gradient made of narrow bands. The shapes are drawn again each time
// a choice changes, in a square of 100 by 100 that the element stretches to its box. Pure module: no page, no application.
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
  // How different the faces are, from 0 (all the same) to 100.
  contrast: number;
  // How deep the solid is (the side faces of a cube, the flatness of a base), from 10 to 70.
  depth: number;
}

export const DEFAULT_SOLID: SolidData = { kind: `cube`, light: 135, contrast: 60, depth: 35 };
export const DEFAULT_SOLID_COLOR = `#d96b6b`;
export const SOLID_LIMITS = { light: { min: 0, max: 360 }, contrast: { min: 0, max: 100 }, depth: { min: 10, max: 70 } };

const clampNum = (n: number, min: number, max: number): number => Math.min(max, Math.max(min, n));
const r1 = (n: number): number => Math.round(n * 10) / 10;

// Reads the choices of a solid from a file. Returns null when they are not valid.
export function readSolid(value: unknown): SolidData | null {
  if (typeof value !== `object` || value === null || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  if (!isSolidKind(v.kind)) return null;
  const num = (x: unknown, fallback: number, min: number, max: number): number | null => (x === undefined ? fallback : typeof x === `number` && Number.isFinite(x) ? clampNum(Math.round(x), min, max) : null);
  const light = num(v.light, DEFAULT_SOLID.light, SOLID_LIMITS.light.min, SOLID_LIMITS.light.max);
  const contrast = num(v.contrast, DEFAULT_SOLID.contrast, SOLID_LIMITS.contrast.min, SOLID_LIMITS.contrast.max);
  const depth = num(v.depth, DEFAULT_SOLID.depth, SOLID_LIMITS.depth.min, SOLID_LIMITS.depth.max);
  if (light === null || contrast === null || depth === null) return null;
  return { kind: v.kind, light, contrast, depth };
}

// Returns the choices of a solid brought into their limits.
export function cleanSolid(data: SolidData): SolidData {
  return readSolid(data) ?? { ...DEFAULT_SOLID };
}

// ------------------------------------------------------------------------------------------------------------------------------------------------ light and colour

type V3 = [number, number, number];

// The direction of the light: it comes from the angle on the page, a little from the front.
function lightVector(angle: number): V3 {
  const a = (angle * Math.PI) / 180;
  const v: V3 = [Math.cos(a) * 0.8, -Math.sin(a) * 0.8, 0.55];
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l];
}

const norm = (n: V3): V3 => {
  const l = Math.hypot(n[0], n[1], n[2]) || 1;
  return [n[0] / l, n[1] / l, n[2] / l];
};

// How much a surface faces the light, from 0 to 1.
function lambert(n: V3, light: V3): number {
  const d = n[0] * light[0] + n[1] * light[1] + n[2] * light[2];
  return clampNum(d, 0, 1);
}

// The shade of a colour for a surface: lighter when it faces the light, darker when it does not, more or less according to the contrast.
function shade(color: string, facing: number, contrast: number): string {
  const base = hexToHsl(normalizeHex(color) ?? DEFAULT_SOLID_COLOR);
  const delta = (facing - 0.55) * (contrast / 100) * 95;
  return hslToHex({ h: base.h, s: base.s, l: clampNum(base.l + delta, 6, 96) });
}

// ------------------------------------------------------------------------------------------------------------------------------------------------ drawing helpers

interface Face {
  pts: Point[];
  normal: V3;
}

const fmt = (p: Point): string => `${r1(p[0])},${r1(p[1])}`;
const polyPath = (pts: Point[]): string => `M${pts.map(fmt).join(`L`)}Z`;
const linePath = (pts: Point[]): string => `M${pts.map(fmt).join(`L`)}`;
const fillShape = (d: string, paint: string): IconShapeData => ({ d, fill: true, stroke: false, closed: true, paint });
const lineShape = (d: string): IconShapeData => ({ d, fill: false, stroke: true, closed: false });
const closedLine = (d: string): IconShapeData => ({ d, fill: false, stroke: true, closed: true });

// Returns the edges of faces, each one once (two faces that share an edge draw it a single time).
function edgesOf(faces: Face[]): IconShapeData[] {
  const seen = new Set<string>();
  const out: IconShapeData[] = [];
  const key = (p: Point): string => `${Math.round(p[0] * 10)},${Math.round(p[1] * 10)}`;
  for (const f of faces) {
    for (let i = 0; i < f.pts.length; i++) {
      const a = f.pts[i];
      const b = f.pts[(i + 1) % f.pts.length];
      const k = [key(a), key(b)].sort().join(`|`);
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(lineShape(linePath([a, b])));
    }
  }
  return out;
}

// A circle or an ellipse as the data of two arcs.
function ellipsePath(cx: number, cy: number, rx: number, ry: number): string {
  return `M${r1(cx + rx)},${r1(cy)}A${r1(rx)},${r1(ry)} 0 1,1 ${r1(cx - rx)},${r1(cy)}A${r1(rx)},${r1(ry)} 0 1,1 ${r1(cx + rx)},${r1(cy)}Z`;
}

// ------------------------------------------------------------------------------------------------------------------------------------------------ the solids

// Returns the faces (flat solids) of a kind, and the edges to draw when they are not the edges of the faces; null for the curved solids.
function flatFaces(data: SolidData): Face[] | null {
  const d = 6 + (data.depth / 70) * 24;
  const f = (pts: Point[], normal: V3): Face => ({ pts, normal: norm(normal) });
  switch (data.kind) {
    case `cube`: {
      const [x0, x1, y0, y1] = [6, 94 - d, 6 + d, 94];
      return [
        f([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], [0, 0, 1]),
        f([[x0, y0], [x1, y0], [x1 + d, y0 - d], [x0 + d, y0 - d]], [0, -1, 0.15]),
        f([[x1, y0], [x1 + d, y0 - d], [x1 + d, y1 - d], [x1, y1]], [1, 0, 0.15]),
      ];
    }
    case `parallelepiped`: {
      const s = 14 + (data.depth / 70) * 6;
      const [x0, x1, y0, y1] = [6, 94 - d - s, 6 + d, 94];
      return [
        f([[x0 + s, y0], [x1 + s, y0], [x1, y1], [x0, y1]], [0, 0, 1]),
        f([[x0 + s, y0], [x1 + s, y0], [x1 + s + d, y0 - d], [x0 + s + d, y0 - d]], [0, -1, 0.15]),
        f([[x1 + s, y0], [x1 + s + d, y0 - d], [x1 + d, y1 - d], [x1, y1]], [1, 0, 0.15]),
      ];
    }
    case `pyramid`: {
      const flat = 40 * (data.depth / 70) + 6;
      const apex: Point = [50, 6];
      const left: Point = [6, 94 - flat];
      const front: Point = [48, 94];
      const right: Point = [94, 94 - flat * 1.1];
      return [f([apex, left, front], [-0.55, -0.3, 0.78]), f([apex, front, right], [0.7, -0.3, 0.65])];
    }
    case `hexahedron`: {
      const ry = 6 + (data.depth / 70) * 24;
      const cy = 94 - ry;
      const apex: Point = [50, 6];
      const vertex = (deg: number): Point => [50 + 44 * Math.cos((deg * Math.PI) / 180), cy + ry * Math.sin((deg * Math.PI) / 180)];
      const faces: Face[] = [];
      for (const start of [-30, 30, 90, 150]) {
        const mid = ((start + 30) * Math.PI) / 180;
        faces.push(f([apex, vertex(start), vertex(start + 60)], [Math.cos(mid), -0.38, Math.max(0, Math.sin(mid)) + 0.25]));
      }
      return faces;
    }
    case `prism`: {
      // A triangular prism lying down, its triangle at the front on the right and its length going back to the left: the triangle and the sloping face that goes with it are seen.
      const e: Point = [-(24 + (data.depth / 70) * 36), -(data.depth / 70) * 14];
      const top: Point = [80, 22];
      const left: Point = [62, 94];
      const right: Point = [94, 94];
      const move = (p: Point): Point => [p[0] + e[0], p[1] + e[1]];
      return [
        f([top, left, move(left), move(top)], [-0.85, -0.5, 0.2]),
        f([top, left, right], [0.15, 0, 1]),
      ];
    }
    case `dodecahedron`: {
      const c: Point = [50, 50];
      const at = (deg: number, r: number): Point => [c[0] + r * Math.cos((deg * Math.PI) / 180), c[1] + r * Math.sin((deg * Math.PI) / 180)];
      const R = 44;
      const P = (k: number): Point => at(-90 + 72 * k, R * 0.618);
      const A = (k: number): Point => at(-90 + 72 * k, R);
      const B = (k: number): Point => at(-90 + 72 * k + 36, R);
      const faces: Face[] = [f([0, 1, 2, 3, 4].map(P), [0, 0, 1])];
      for (let k = 0; k < 5; k++) {
        const phi = ((-90 + 72 * k + 36) * Math.PI) / 180;
        faces.push(f([P(k), P(k + 1), A(k + 1), B(k), A(k)], [Math.cos(phi) * 0.894, Math.sin(phi) * 0.894, 0.447]));
      }
      return faces;
    }
    default:
      return null;
  }
}

// The narrow bands of a curved surface and their shades.
const BANDS = 24;

// Returns the shapes of a solid in a square of 100 by 100, with the colour given.
export function solidShapes(data: SolidData, color: string): IconShapeData[] {
  const light = lightVector(data.light);
  const faces = flatFaces(data);
  if (faces) {
    const fills = faces.map((face) => fillShape(polyPath(face.pts), shade(color, lambert(face.normal, light), data.contrast)));
    return [...fills, ...edgesOf(faces)];
  }
  const out: IconShapeData[] = [];
  if (data.kind === `sphere`) {
    const R = 44;
    // The direction of the light on the page, which the highlight leans toward.
    const a = (data.light * Math.PI) / 180;
    const towards: Point = [Math.cos(a), -Math.sin(a)];
    const steps = 28;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const r = R * (1 - 0.9 * t);
      const cx = 50 + towards[0] * R * 0.5 * t * 0.9;
      const cy = 50 + towards[1] * R * 0.5 * t * 0.9;
      out.push(fillShape(ellipsePath(cx, cy, r, r), shade(color, 0.12 + 0.88 * Math.pow(t, 0.85), data.contrast)));
    }
    out.push(closedLine(ellipsePath(50, 50, R, R)));
    return out;
  }
  const rx = 40;
  const ry = 6 + (data.depth / 70) * 14;
  if (data.kind === `cylinder`) {
    const topY = 6 + ry;
    const bottomY = 94 - ry;
    const belly = (x: number): number => bottomY + ry * Math.sqrt(Math.max(0, 1 - ((x - 50) / rx) ** 2));
    for (let j = 0; j < BANDS; j++) {
      const x0 = 50 - rx + (2 * rx * j) / BANDS;
      const x1 = 50 - rx + (2 * rx * (j + 1)) / BANDS + 0.5;
      const nx = ((x0 + x1) / 2 - 50) / rx;
      const n = norm([nx, 0, Math.sqrt(Math.max(0, 1 - nx * nx))]);
      out.push(fillShape(polyPath([[x0, topY], [Math.min(x1, 50 + rx), topY], [Math.min(x1, 50 + rx), belly(Math.min(x1, 50 + rx))], [x0, belly(x0)]]), shade(color, lambert(n, light), data.contrast)));
    }
    out.push(fillShape(ellipsePath(50, topY, rx, ry), shade(color, lambert(norm([0, -0.9, 0.45]), light), data.contrast)));
    out.push(closedLine(ellipsePath(50, topY, rx, ry)));
    out.push(lineShape(linePath([[50 - rx, topY], [50 - rx, bottomY]])), lineShape(linePath([[50 + rx, topY], [50 + rx, bottomY]])));
    out.push(lineShape(`M${r1(50 - rx)},${r1(bottomY)}A${rx},${r1(ry)} 0 0,0 ${r1(50 + rx)},${r1(bottomY)}`));
    return out;
  }
  // The cone: a fan of narrow triangles from its apex to the front of its base.
  const baseY = 94 - ry;
  const apex: Point = [50, 6];
  const front = (u: number): Point => [50 + rx * u, baseY + ry * Math.sqrt(Math.max(0, 1 - u * u))];
  for (let j = 0; j < BANDS; j++) {
    const u0 = -1 + (2 * j) / BANDS;
    const u1 = -1 + (2 * (j + 1)) / BANDS;
    const um = (u0 + u1) / 2;
    const n = norm([um, -0.45, Math.sqrt(Math.max(0, 1 - um * um))]);
    out.push(fillShape(polyPath([apex, front(u0), front(Math.min(1, u1 + 0.01))]), shade(color, lambert(n, light), data.contrast)));
  }
  out.push(lineShape(linePath([apex, [50 - rx, baseY]])), lineShape(linePath([apex, [50 + rx, baseY]])));
  out.push(lineShape(`M${r1(50 - rx)},${r1(baseY)}A${rx},${r1(ry)} 0 0,0 ${r1(50 + rx)},${r1(baseY)}`));
  return out;
}

// Returns only the lines of a solid (for its pictogram).
export function solidIconShapes(kind: SolidKind): IconShapeData[] {
  return solidShapes({ ...DEFAULT_SOLID, kind }, `#808080`).filter((s) => s.stroke);
}

// ------------------------------------------------------------------------------------------------------------------------------------------------ the element

export const SOLID_VB: [number, number, number, number] = [0, 0, 100, 100];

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
