// The pad of the light: a small square in which a cross is moved to say where the light comes from (shared by the 3D solids and the relief of the texts).
// Only pure calculations are here, so that they can be tested without the page.

// The distance of the cross from the centre of the pad, as a share of the half side (the cross turns on a ring).
export const LIGHT_PAD_RING = 0.62;

// The smallest distance from the centre (as a share of the half side) that gives a direction: nearer to the centre, the light does not change.
export const LIGHT_PAD_DEAD_ZONE = 0.12;

// The angle of the light (0 to the right, 90 at the top, 180 to the left, 270 at the bottom) for a point of the pad, given as a share of the half side from the centre
// (x to the right, y to the bottom). Returns null in the dead zone. With snap, the angle goes to the nearest multiple of that step.
export function lightAngleAt(x: number, y: number, snap = 1): number | null {
  if (!Number.isFinite(x) || !Number.isFinite(y) || Math.hypot(x, y) < LIGHT_PAD_DEAD_ZONE) return null;
  const raw = (Math.atan2(-y, x) * 180) / Math.PI;
  const step = snap > 0 ? snap : 1;
  const angle = Math.round(raw / step) * step;
  return ((angle % 360) + 360) % 360;
}

// The point of the cross for an angle, as a share of the half side from the centre (x to the right, y to the bottom).
export function lightPointOf(angle: number): [number, number] {
  const a = ((Number.isFinite(angle) ? angle : 0) * Math.PI) / 180;
  const r2 = (n: number): number => Math.round(n * 1000) / 1000;
  const x = r2(Math.cos(a) * LIGHT_PAD_RING);
  const y = r2(-Math.sin(a) * LIGHT_PAD_RING);
  return [x === 0 ? 0 : x, y === 0 ? 0 : y];
}
