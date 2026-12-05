import { test } from "node:test";
import assert from "node:assert/strict";
import { ArrowElement, readElements, SketchElement } from "../src/elements";
import { headShape, insertPointAt, removePointAt } from "../src/linear";
import { elementPaths } from "../src/shape-paths";
import { applyStyle, styleOf } from "../src/style";

const base: ArrowElement = { id: `a`, type: `arrow`, points: [[0, 0], [40, 20], [80, 0], [120, 30]], stroke: `#000000`, strokeWidth: 3, roughness: 0, seed: 5, dots: [1, 2], dotRadius: 6 };

test(`les plumes de l empennage sont trois paires de traits qui partent de la tige`, () => {
  const shape = headShape(`feather`, [0, 0], [-1, 0], 20);
  assert.equal(shape.lines.length, 6);
  assert.equal(shape.polygons.length, 0);
  // Each stroke starts on the shaft (the axis of the arrow, y = 0).
  for (const l of shape.lines) assert.equal(Math.round(l[0][1] * 100) / 100, 0);
});

test(`un point ajoute decale les points des etapes qui le suivent`, () => {
  const next = insertPointAt(base, 2, [60, 10]);
  assert.deepEqual(next.dots, [1, 3]);
  assert.equal(next.points.length, 5);
  assert.deepEqual(insertPointAt(base, 4, [130, 30]).dots, [1, 2]);
});

test(`un point retire emporte son point d etape et decale les suivants`, () => {
  assert.deepEqual(removePointAt(base, 1)?.dots, [1]);
  assert.deepEqual(removePointAt(base, 0)?.dots, [0, 1]);
  const one = removePointAt({ ...base, dots: [1] }, 1);
  assert.equal(one?.dots, undefined);
  assert.equal(one?.dotRadius, undefined);
});

test(`les points d etape et le style des pointes sont relus avec controle`, () => {
  const ok = readElements([{ ...base, headLook: `outline`, fill: `#e8a317` }]);
  assert.ok(ok.ok);
  const el = (ok.ok ? ok.elements[0] : base) as ArrowElement;
  assert.deepEqual(el.dots, [1, 2]);
  assert.equal(el.headLook, `outline`);
  assert.equal(el.fill, `#e8a317`);
  assert.equal(readElements([{ ...base, dots: [1, 9] }]).ok, false);
  assert.equal(readElements([{ ...base, dots: [2, 1] }]).ok, false);
  assert.equal(readElements([{ ...base, dotRadius: undefined }]).ok, false);
  assert.equal(readElements([{ ...base, headLook: `x` }]).ok, false);
  const usual = readElements([{ ...base, headLook: `bordered` }]);
  assert.equal(((usual.ok ? usual.elements[0] : base) as ArrowElement).headLook, undefined);
});

test(`la pointe pleine, en contour ou avec bordure se dessine differemment, et la fleche n est jamais remplie`, () => {
  const make = (extra: Partial<ArrowElement>): string => JSON.stringify(elementPaths({ ...base, dots: undefined, dotRadius: undefined, endHead: `triangle`, fill: `#e8a317`, ...extra }).pieces);
  const bordered = make({});
  assert.notEqual(bordered, make({ headLook: `outline` }));
  assert.notEqual(bordered, make({ headLook: `solid` }));
  // The colour of the fill is on the head, and the line has no fill piece of its own.
  assert.ok(bordered.includes(`#e8a317`));
  const long = elementPaths({ ...base, dots: undefined, dotRadius: undefined, endHead: `none`, fill: `#e8a317` }).pieces;
  assert.ok(!JSON.stringify(long).includes(`#e8a317`));
});

test(`les points d etape sont dessines sur la fleche`, () => {
  const withDots = elementPaths(base).pieces.length;
  const without = elementPaths({ ...base, dots: undefined, dotRadius: undefined }).pieces.length;
  assert.ok(withDots > without);
});

test(`le style de la fleche garde l aspect des pointes`, () => {
  const el = base as SketchElement;
  assert.equal(styleOf(el)?.headLook, `bordered`);
  const outline = applyStyle(el, { headLook: `outline` }) as ArrowElement;
  assert.equal(outline.headLook, `outline`);
  assert.equal((applyStyle(outline, { headLook: `bordered` }) as ArrowElement).headLook, undefined);
  assert.equal(styleOf(outline as SketchElement)?.headLook, `outline`);
});
