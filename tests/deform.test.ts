import { test } from "node:test";
import assert from "node:assert/strict";
import { canDeform, isDeformed, pullCorner, pullVertex, restoreShape, vertexAt, vertexPoints } from "../src/deform";
import { DiamondElement, EllipseElement, RectElement, readElements, TriangleElement } from "../src/elements";
import { boxOf, hitElement } from "../src/geometry";
import { basePoly, ELLIPSE_POINTS, readPoly } from "../src/shape-poly";
import { elementPaths } from "../src/shape-paths";

const near = (a: number[], b: number[], tol = 0.02): void => {
  assert.equal(a.length, b.length);
  a.forEach((n, i) => assert.ok(Math.abs(n - b[i]) <= tol, `${JSON.stringify(a)} et ${JSON.stringify(b)}`));
};

const base = { stroke: `#000000`, strokeWidth: 2, seed: 3 };
const rect = (extra: Record<string, unknown> = {}): RectElement => ({ id: `r`, type: `rect`, x: 100, y: 100, width: 200, height: 100, ...base, ...extra }) as RectElement;
const diamond = (): DiamondElement => ({ id: `d`, type: `diamond`, x: 0, y: 0, width: 100, height: 100, ...base }) as DiamondElement;
const triangle = (): TriangleElement => ({ id: `t`, type: `triangle`, x: 0, y: 0, width: 100, height: 100, ...base }) as TriangleElement;
const ellipse = (): EllipseElement => ({ id: `e`, type: `ellipse`, cx: 100, cy: 100, rx: 50, ry: 30, ...base }) as EllipseElement;

test(`les contours d'origine des formes sont ceux que l'on attend`, () => {
  assert.deepEqual(basePoly(`rect`), [[0, 0], [1, 0], [1, 1], [0, 1]]);
  assert.equal(basePoly(`diamond`).length, 4);
  assert.deepEqual(basePoly(`triangle`)[0], [0.5, 0]);
  assert.equal(basePoly(`ellipse`).length, ELLIPSE_POINTS);
  assert.deepEqual(vertexPoints(rect()), [[100, 100], [300, 100], [300, 200], [100, 200]]);
});

test(`tirer un sommet avec Ctrl ne bouge que ce sommet, et la boite devient celle des points`, () => {
  const pulled = pullVertex(rect(), 2, [360, 260]) as RectElement;
  assert.ok(isDeformed(pulled));
  // The other three vertices are where they were on the page.
  const v = vertexPoints(pulled);
  near([...v[0], ...v[1], ...v[3]], [100, 100, 300, 100, 100, 200]);
  near(v[2], [360, 260]);
  // The box is the box of the points: 100 to 360 and 100 to 260.
  assert.deepEqual([pulled.x, pulled.y, pulled.width, pulled.height], [100, 100, 260, 160]);
  assert.deepEqual(pulled.poly![2], [1, 1]);
  assert.ok(pulled.poly!.every((p) => p[0] >= 0 && p[0] <= 1 && p[1] >= 0 && p[1] <= 1));
});

test(`un sommet tire vers l'interieur laisse la boite sur les autres sommets`, () => {
  const pulled = pullVertex(rect(), 0, [150, 130]) as RectElement;
  near([pulled.x, pulled.y, pulled.width, pulled.height], [100, 100, 200, 100]);
  near(vertexPoints(pulled)[0], [150, 130]);
});

test(`les poignees de la boite etirent la forme deformee : la forme garde son dessin`, () => {
  const pulled = pullVertex(rect(), 2, [360, 260]) as RectElement;
  // The box twice as wide: the outline stays in the same parts of the box, so the vertices stretch.
  const wide = { ...pulled, width: pulled.width * 2 } as RectElement;
  const v = vertexPoints(wide);
  near(v[2], [100 + 520, 260]);
  near(v[1], [100 + 400, 100]);
});

test(`un sommet reste a sa place quand la forme est tournee ou retournee`, () => {
  for (const extra of [{ angle: 30 }, { angle: 90, flipX: true }, { flipY: true }, { angle: -45, flipX: true, flipY: true }]) {
    const el = rect(extra);
    const before = vertexPoints(el);
    const target: Point2 = [before[2][0] + 40, before[2][1] + 25];
    const pulled = pullVertex(el, 2, target) as RectElement;
    const after = vertexPoints(pulled);
    for (const i of [0, 1, 3]) {
      assert.ok(Math.abs(after[i][0] - before[i][0]) < 0.05 && Math.abs(after[i][1] - before[i][1]) < 0.05, `${JSON.stringify(extra)} sommet ${i} : ${after[i]} au lieu de ${before[i]}`);
    }
    assert.ok(Math.abs(after[2][0] - target[0]) < 0.05 && Math.abs(after[2][1] - target[1]) < 0.05, `${JSON.stringify(extra)} le sommet tire est a la cible`);
  }
});
type Point2 = [number, number];

test(`le sommet le plus proche est trouve, et une ellipse n'a pas de sommet`, () => {
  assert.equal(vertexAt(rect(), [302, 99], 10), 1);
  assert.equal(vertexAt(rect(), [200, 150], 10), null);
  assert.equal(vertexAt(diamond(), [50, 2], 10), 0);
  assert.equal(vertexAt(triangle(), [49, 3], 10), 0);
  assert.equal(vertexAt(ellipse(), [150, 100], 10), null);
});

test(`une ellipse devient un oeuf quand on tire un coin de sa boite, sans coin vif`, () => {
  const pulled = pullCorner(ellipse(), 2, [150, 130], [190, 160]) as EllipseElement;
  assert.ok(isDeformed(pulled));
  assert.equal(pulled.poly!.length, ELLIPSE_POINTS);
  // The box grew towards the corner that was pulled and the top left of the ellipse did not move.
  const { box } = boxOf(pulled);
  assert.ok(box.x + box.w > 150 && Math.abs(box.x - 50) < 0.5 && Math.abs(box.y - 70) < 0.5);
});

test(`rétablir la forme redonne le contour d'origine dans la meme boite`, () => {
  const pulled = pullVertex(rect(), 2, [360, 260]) as RectElement;
  const back = restoreShape(pulled) as RectElement;
  assert.equal(isDeformed(back), false);
  assert.deepEqual([back.x, back.y, back.width, back.height], [pulled.x, pulled.y, pulled.width, pulled.height]);
});

test(`seules les formes simples peuvent etre deformees`, () => {
  assert.equal(canDeform(rect()), true);
  assert.equal(canDeform(rect({ label: { text: `a`, font: `caveat`, size: 20 } })), true);
  for (const extra of [{ form: `oval` }, { radius: 8 }, { border: `double` }, { locked: true }, { erase: [{ points: [[0, 0]], size: 10, shape: `soft`, density: 1 }] }]) assert.equal(canDeform(rect(extra)), false, JSON.stringify(extra));
  assert.equal(canDeform(diamond()) && canDeform(triangle()) && canDeform(ellipse()), true);
});

test(`une forme deformee est touchee sur son contour et dedans si elle a un remplissage`, () => {
  const pulled = pullVertex(rect({ fill: `#ff0000`, fillStyle: `solid` }), 2, [360, 260]) as RectElement;
  assert.equal(hitElement(pulled, [200, 150], 2), true, `dedans, rempli`);
  assert.equal(hitElement(pulled, [330, 180], 2), true, `dans la partie ajoutee`);
  assert.equal(hitElement(pulled, [100, 250], 2), false, `hors de la forme`);
  const empty = pullVertex(rect(), 2, [360, 260]) as RectElement;
  assert.equal(hitElement(empty, [200, 150], 2), false, `dedans, sans remplissage`);
  assert.equal(hitElement(empty, [349, 230], 3), true, `sur le bord oblique`);
});

test(`une forme deformee se dessine, se lit dans un fichier et se refuse quand son contour est faux`, () => {
  const pulled = pullVertex(rect(), 2, [360, 260]) as RectElement;
  assert.ok(elementPaths(pulled).pieces.length > 0);
  const read = readElements(JSON.parse(JSON.stringify([pulled])));
  assert.equal(read.ok, true);
  if (read.ok) assert.deepEqual((read.elements[0] as RectElement).poly, pulled.poly);
  for (const bad of [[[0, 0], [1, 1]], [[0, 0], [1, 0], [`a`, 1]], [[0, 0], [1, 0], [9, 9]], `x`, Array(70).fill([0.5, 0.5])]) {
    assert.equal(readElements([{ ...JSON.parse(JSON.stringify(pulled)), poly: bad }]).ok, false, JSON.stringify(bad).slice(0, 40));
  }
  assert.equal(readPoly(undefined), undefined);
  // A comic form cannot have a free outline.
  assert.equal(readElements([{ ...JSON.parse(JSON.stringify(pulled)), form: `oval` }]).ok, false);
});
