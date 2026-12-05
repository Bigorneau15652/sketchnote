import { test } from "node:test";
import assert from "node:assert/strict";
import { lightAt, lightPointOf, LIGHT_PAD_RING } from "../src/light-pad";

test(`the four sides of the pad give the four directions`, () => {
  assert.equal(lightAt(0.6, 0)?.angle, 0);
  assert.equal(lightAt(0, -0.6)?.angle, 90);
  assert.equal(lightAt(-0.6, 0)?.angle, 180);
  assert.equal(lightAt(0, 0.6)?.angle, 270);
});

test(`the diagonals give the angles between`, () => {
  assert.equal(lightAt(0.4, -0.4)?.angle, 45);
  assert.equal(lightAt(-0.4, 0.4)?.angle, 225);
});

test(`the centre of the pad is a light from the front: no direction and no reach`, () => {
  assert.deepEqual(lightAt(0, 0), { angle: null, reach: 0 });
  assert.equal(lightAt(0.02, -0.02)?.angle, null);
});

test(`the reach grows from the centre to the dotted circle and stops there`, () => {
  assert.equal(lightAt(LIGHT_PAD_RING / 2, 0)?.reach, 50);
  assert.equal(lightAt(LIGHT_PAD_RING, 0)?.reach, 100);
  assert.equal(lightAt(0.95, 0.95)?.reach, 100);
});

test(`the angle is always between 0 and 359`, () => {
  for (let i = 0; i < 360; i += 7) {
    const [x, y] = lightPointOf(i);
    const back = lightAt(x, y, 1)?.angle;
    assert.ok(back !== null && back !== undefined && back >= 0 && back < 360);
  }
  assert.equal(lightAt(0.6, 0.0001)?.angle, 0);
});

test(`the point of an angle and a reach gives them back`, () => {
  for (const a of [0, 15, 90, 135, 200, 270, 345]) {
    for (const reach of [30, 85, 100]) {
      const [x, y] = lightPointOf(a, reach);
      assert.ok(Math.abs(Math.hypot(x, y) - (LIGHT_PAD_RING * reach) / 100) < 0.01);
      assert.deepEqual(lightAt(x, y, 1), { angle: a, reach });
    }
  }
});

test(`the snap gives multiples of its step`, () => {
  assert.equal(lightAt(0.6, -0.05, 15)?.angle, 0);
  assert.equal(lightAt(0.5, -0.2, 15)?.angle, 15);
  assert.equal(lightAt(Number.NaN, 1), null);
});
