import { test } from "node:test";
import assert from "node:assert/strict";
import { isClosedLine, RectElement } from "../src/elements";
import { movePointTo } from "../src/linear";
import { canBecomeQuad, rectToQuad } from "../src/quad";

const rect = (extra: Record<string, unknown> = {}): RectElement => ({ id: `r1`, type: `rect`, x: 100, y: 50, width: 200, height: 100, stroke: `#112233`, strokeWidth: 3, seed: 7, fill: `#abcdef`, fillStyle: `solid`, group: undefined, slot: 2, ...extra }) as RectElement;

test(`un rectangle simple devient une ligne fermee de quatre coins qui garde son aspect`, () => {
  const q = rectToQuad(rect());
  assert.ok(q);
  assert.equal(q!.type, `line`);
  assert.equal(q!.id, `r1`);
  assert.deepEqual(q!.points, [[100, 50], [300, 50], [300, 150], [100, 150], [100, 50]]);
  assert.ok(isClosedLine(q!.points));
  assert.equal(q!.stroke, `#112233`);
  assert.equal(q!.fill, `#abcdef`);
  assert.equal(q!.seed, 7);
  assert.equal(q!.slot, 2);
  assert.ok(!(`width` in q!) && !(`angle` in q!) && !(`radius` in q!));
});

test(`un rectangle tourne garde ses coins tournes`, () => {
  const q = rectToQuad(rect({ x: 0, y: 0, width: 100, height: 50, angle: 90 }));
  assert.ok(q);
  // The centre is (50, 25): the corner at the top left goes to the top right of the page after a quarter turn.
  assert.deepEqual(q!.points[0], [75, -25]);
  assert.deepEqual(q!.points[1], [75, 75]);
});

test(`tirer un seul coin de la ligne deforme la forme sans toucher aux autres coins`, () => {
  const q = rectToQuad(rect())!;
  const pulled = movePointTo(q, 2, [350, 220]);
  assert.deepEqual(pulled.points[2], [350, 220]);
  assert.deepEqual([pulled.points[0], pulled.points[1], pulled.points[3]], [[100, 50], [300, 50], [100, 150]]);
  assert.ok(isClosedLine(pulled.points));
  // The first corner moves with the last point that closes the line.
  const first = movePointTo(q, 0, [80, 40]);
  assert.deepEqual([first.points[0], first.points[4]], [[80, 40], [80, 40]]);
});

test(`un rectangle qui a un texte, une forme, des coins arrondis, une bordure ou des effacements reste un rectangle`, () => {
  assert.equal(canBecomeQuad(rect()), true);
  for (const extra of [{ label: { text: `a`, font: `caveat`, size: 20, align: `center` } }, { form: `oval` }, { radius: 12 }, { border: `double` }, { erase: [{ points: [[0, 0]], size: 10, shape: `soft`, density: 1 }] }, { locked: true }]) {
    assert.equal(rectToQuad(rect(extra)), null, JSON.stringify(extra));
  }
});
