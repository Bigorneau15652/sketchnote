// Turns a plain rectangle into a closed line of four corners, so that one corner can be pulled alone (Ctrl and a corner handle): the square becomes any four-sided shape, with angles that
// are no longer right angles. The line keeps the look of the rectangle (stroke, fill, shadow, groups, zone). A rectangle that holds something that a line cannot keep (a text inside, a
// comic form, rounded corners, a special border, erased parts) is left as it is. Pure module: no page, no application.
import type { LineElement, Point, RectElement } from "./elements";
import { rotatePoint } from "./geometry";

const r2 = (n: number): number => Math.round(n * 100) / 100;

// Tells whether a rectangle can become a line of four corners without losing anything.
export function canBecomeQuad(el: RectElement): boolean {
  return el.form === undefined && el.label === undefined && !(el.radius && el.radius > 0) && el.border === undefined && !(el.erase && el.erase.length > 0) && el.locked !== true;
}

// Returns the closed line that has the corners of a rectangle (top left, top right, bottom right, bottom left, then the top left again), turned as the rectangle is, or null when the
// rectangle cannot become one. The first four points are the corners with the numbers of the handles of the rectangle (0 to 3).
export function rectToQuad(el: RectElement): LineElement | null {
  if (!canBecomeQuad(el)) return null;
  const centre: Point = [el.x + el.width / 2, el.y + el.height / 2];
  const angle = el.angle ?? 0;
  const corners: Point[] = [
    [el.x, el.y],
    [el.x + el.width, el.y],
    [el.x + el.width, el.y + el.height],
    [el.x, el.y + el.height],
  ].map((c): Point => {
    const p = angle === 0 ? (c as Point) : rotatePoint(c as Point, centre, angle);
    return [r2(p[0]), r2(p[1])];
  });
  const { x: _x, y: _y, width: _w, height: _h, angle: _a, radius: _r, border: _b, label: _l, form: _f, tail: _t, type: _type, flipX: _fx, flipY: _fy, ...rest } = el;
  void [_x, _y, _w, _h, _a, _r, _b, _l, _f, _t, _type, _fx, _fy];
  return { ...rest, type: `line`, points: [...corners, corners[0]] };
}
