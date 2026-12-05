// Tests of the relief (3D) of a text: the shifts of the copies, the colour of the sides, the reading of the file and the style.
import test from "node:test";
import assert from "node:assert/strict";
import { cleanRelief, reliefLayers, reliefVector, sideColor } from "../src/text-relief";
import { readElements } from "../src/elements";
import type { TextElement } from "../src/elements";
import { applyStyle, styleOf } from "../src/style";
import { elementBounds } from "../src/geometry";

const text: TextElement = { id: `t1`, type: `text`, x: 10, y: 20, width: 100, height: 40, text: `Salut`, font: `caveat`, size: 32, stroke: `#cc3333` };

test(`le relief va a l oppose de la lumiere`, () => {
  const [x, y] = reliefVector(10, 135);
  assert.ok(x > 0 && y > 0, `lumiere en haut a gauche : relief en bas a droite`);
  const [ux, uy] = reliefVector(10, 90);
  assert.equal(ux, 0);
  assert.ok(uy > 0);
  const [rx] = reliefVector(10, 0);
  assert.ok(rx < 0);
});

test(`les copies vont de la plus eloignee a la plus proche`, () => {
  const layers = reliefLayers(8, 135);
  assert.equal(layers.length, 8);
  const first = Math.hypot(...layers[0]);
  const last = Math.hypot(...layers[layers.length - 1]);
  assert.ok(first > last);
  assert.deepEqual(reliefLayers(0, 135), []);
  assert.equal(reliefLayers(500, 135).length, 30);
});

test(`la couleur des cotes est plus sombre, ou plus claire pour un texte sombre, et se deplace`, () => {
  const lum = (hex: string): number => parseInt(hex.slice(1, 3), 16) + parseInt(hex.slice(3, 5), 16) + parseInt(hex.slice(5, 7), 16);
  assert.ok(lum(sideColor(`#ffcc00`, 0)) < lum(`#ffcc00`));
  assert.ok(lum(sideColor(`#000000`, 0)) > lum(`#000000`));
  assert.ok(lum(sideColor(`#ffcc00`, 60)) > lum(sideColor(`#ffcc00`, 0)));
  assert.ok(lum(sideColor(`#ffcc00`, -60)) < lum(sideColor(`#ffcc00`, 0)));
});

test(`le relief est relu avec controle et les valeurs usuelles ne sont pas gardees`, () => {
  const ok = readElements([{ ...text, relief: 12, reliefLight: 135, reliefTone: 0 }]);
  assert.ok(ok.ok);
  const el = (ok.ok ? ok.elements[0] : text) as TextElement;
  assert.equal(el.relief, 12);
  assert.equal(el.reliefLight, undefined);
  assert.equal(el.reliefTone, undefined);
  const read = readElements([{ ...text, relief: 5, reliefLight: 45, reliefTone: -20 }]);
  const custom = (read.ok ? read.elements[0] : text) as TextElement;
  assert.equal(custom.reliefLight, 45);
  assert.equal(custom.reliefTone, -20);
  assert.equal(readElements([{ ...text, relief: 99 }]).ok, false);
  assert.equal(readElements([{ ...text, relief: 3, reliefTone: 500 }]).ok, false);
  const none = readElements([{ ...text, relief: 0 }]);
  assert.ok(none.ok);
  assert.equal(none.ok ? (none.elements[0] as TextElement).relief : 1, undefined);
});

test(`le style applique et relit le relief d un texte`, () => {
  const deep = applyStyle(text, { relief: 10 }) as TextElement;
  assert.equal(deep.relief, 10);
  const lit = applyStyle(deep, { reliefLight: 45, reliefTone: 20 }) as TextElement;
  assert.equal(lit.reliefLight, 45);
  assert.equal(lit.reliefTone, 20);
  const style = styleOf(lit);
  assert.equal(style?.relief, 10);
  assert.equal(style?.reliefLight, 45);
  const flat = applyStyle(lit, { relief: 0 }) as TextElement;
  assert.equal(flat.relief, undefined);
  assert.equal(flat.reliefLight, undefined);
  assert.equal(cleanRelief(-3), 0);
  assert.equal(cleanRelief(99), 30);
});

test(`le cadre d un texte en relief grandit du cote du relief`, () => {
  const flat = elementBounds(text);
  const deep = elementBounds({ ...text, relief: 10 });
  assert.ok(deep.w > flat.w && deep.h > flat.h);
  assert.equal(deep.x, flat.x);
});

test(`a light from the front hides the relief behind the letters`, () => {
  assert.deepEqual(reliefVector(10, 135, 0), [0, 0]);
  assert.deepEqual(reliefLayers(10, 135, 0), []);
});

test(`the length of the relief follows the reach of the light`, () => {
  const [fx, fy] = reliefVector(10, 180, 100);
  const [hx, hy] = reliefVector(10, 180, 50);
  assert.equal(hx, fx / 2);
  assert.equal(hy, fy / 2);
});

test(`the reach is read from a file, checked and kept only when it is not the usual one`, () => {
  const text = { id: `t`, type: `text`, x: 0, y: 0, width: 100, height: 30, text: `A`, font: `caveat`, size: 20, stroke: `#000000` };
  const ok = readElements([{ ...text, relief: 8, reliefReach: 40 }]);
  assert.ok(ok.ok);
  assert.equal((ok.elements[0] as { reliefReach?: number }).reliefReach, 40);
  const usual = readElements([{ ...text, relief: 8, reliefReach: 100 }]);
  assert.equal((usual.elements[0] as { reliefReach?: number }).reliefReach, undefined);
  assert.equal(readElements([{ ...text, relief: 8, reliefReach: 130 }]).ok, false);
});
