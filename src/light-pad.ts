// The pad of the light: a small square in which a cross is moved to say where the light comes from and how oblique it is (shared by the 3D solids and the relief of the texts).
// Only pure calculations are here, so that they can be tested without the page.

// The distance of the cross from the centre when the light is the most oblique, as a share of the half side (the dotted circle of the pad).
export const LIGHT_PAD_RING = 0.62;

// The smallest distance from the centre (as a share of the half side) that gives a direction: at the centre the light comes from the front and has no direction.
export const LIGHT_PAD_DEAD_ZONE = 0.04;

export interface LightSetting {
  // The angle of the light (0 to the right, 90 at the top, 180 to the left, 270 at the bottom), or null when the cross is at the centre (the direction is then unchanged).
  angle: number | null;
  // How oblique the light is: 0 at the centre of the pad (light from the front), 100 on the dotted circle (the cross cannot go farther).
  reach: number;
}

// The light for a point of the pad, given as a share of the half side from the centre (x to the right, y to the bottom). With snap, the angle goes to the nearest multiple of that step.
export function lightAt(x: number, y: number, snap = 1): LightSetting | null {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const dist = Math.hypot(x, y);
  const reach = Math.min(100, Math.round((dist / LIGHT_PAD_RING) * 100));
  if (dist < LIGHT_PAD_DEAD_ZONE) return { angle: null, reach };
  const step = snap > 0 ? snap : 1;
  const angle = Math.round(((Math.atan2(-y, x) * 180) / Math.PI) / step) * step;
  return { angle: ((angle % 360) + 360) % 360, reach };
}

// The point of the cross for an angle and a reach, as a share of the half side from the centre (x to the right, y to the bottom).
export function lightPointOf(angle: number, reach = 100): [number, number] {
  const a = ((Number.isFinite(angle) ? angle : 0) * Math.PI) / 180;
  const d = LIGHT_PAD_RING * (Math.min(100, Math.max(0, Number.isFinite(reach) ? reach : 100)) / 100);
  const r2 = (n: number): number => Math.round(n * 1000) / 1000;
  const x = r2(Math.cos(a) * d);
  const y = r2(-Math.sin(a) * d);
  return [x === 0 ? 0 : x, y === 0 ? 0 : y];
}
