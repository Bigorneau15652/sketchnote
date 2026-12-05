import { test } from "node:test";
import assert from "node:assert/strict";
import { lightAngleAt, lightPointOf, LIGHT_PAD_RING } from "../src/light-pad";

test(`the four sides of the pad give the four directions`, () => {
  assert.equal(lightAngleAt(0.8, 0), 0);
  assert.equal(lightAngleAt(0, -0.8), 90);
  assert.equal(lightAngleAt(-0.8, 0), 180);
  assert.equal(lightAngleAt(0, 0.8), 270);
});

test(`the diagonals give the angles between`, () => {
  assert.equal(lightAngleAt(0.5, -0.5), 45);
  assert.equal(lightAngleAt(-0.5, 0.5), 225);
});

test(`near the centre the light does not change`, () => {
  assert.equal(lightAngleAt(0, 0), null);
  assert.equal(lightAngleAt(0.05, -0.05), null);
});

test(`the angle is always between 0 and 359`, () => {
  for (let i = 0; i < 360; i += 7) {
    const [x, y] = lightPointOf(i);
    const back = lightAngleAt(x, y, 1);
    assert.ok(back !== null && back >= 0 && back < 360);
  }
  assert.equal(lightAngleAt(0.8, 0.0001), 0);
});

test(`the point of an angle gives the angle back`, () => {
  for (const a of [0, 15, 90, 135, 200, 270, 345]) {
    const [x, y] = lightPointOf(a);
    assert.ok(Math.abs(Math.hypot(x, y) - LIGHT_PAD_RING) < 0.01);
    assert.equal(lightAngleAt(x, y, 1), a);
  }
});

test(`the snap gives multiples of its step`, () => {
  assert.equal(lightAngleAt(0.8, -0.1, 15), 0);
  assert.equal(lightAngleAt(0.7, -0.3, 15), 30);
  assert.equal(lightAngleAt(Number.NaN, 1), null);
});
