// Tests of the 3D solids: every kind draws valid shapes, the light changes the shades, the data is read with checks and the shapes follow the fill colour.
import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_SOLID, readSolid, SOLID_KINDS, solidElement, solidShapes, withSolid } from "../src/solids";
import { readElements } from "../src/elements";
import { applyStyle } from "../src/style";

const ink = { stroke: `#000000`, strokeWidth: 2, roughness: 1, seed: 7 };

test(`chaque solide produit des formes`, () => {
  for (const kind of SOLID_KINDS) {
    const shapes = solidShapes({ ...DEFAULT_SOLID, kind }, `#d96b6b`);
    assert.ok(shapes.length > 0, kind);
  }
});

test(`la lumiere change les teintes des faces`, () => {
  const a = JSON.stringify(solidShapes({ ...DEFAULT_SOLID, kind: `cube`, light: 135 }, `#d96b6b`));
  const b = JSON.stringify(solidShapes({ ...DEFAULT_SOLID, kind: `cube`, light: 315 }, `#d96b6b`));
  assert.notEqual(a, b);
});

test(`les donnees d un solide sont controlees a la lecture`, () => {
  assert.equal(readSolid({ kind: `inconnu` }), null);
  assert.equal(readSolid(42), null);
  const s = readSolid({ kind: `sphere`, light: 9999, contrast: -5, depth: 50 });
  assert.ok(s && s.light <= 360 && s.contrast >= 0);
});

test(`un solide relu depuis le fichier garde son aspect`, () => {
  const el = solidElement({ ...DEFAULT_SOLID, kind: `pyramid` }, { x: 0, y: 0, w: 100, h: 100 }, `#3366cc`, ink, `s1`);
  const back = readElements(JSON.parse(JSON.stringify([el]))).elements[0];
  assert.ok(back && back.type === `icon`);
  assert.deepEqual(back && back.type === `icon` ? back.shapes : null, el.shapes);
});

test(`changer la couleur de remplissage redessine les faces`, () => {
  const el = solidElement(DEFAULT_SOLID, { x: 0, y: 0, w: 100, h: 100 }, `#3366cc`, ink, `s1`);
  const next = applyStyle(el, { fill: `#cc3333` });
  assert.notDeepEqual(next.type === `icon` ? next.shapes : null, el.shapes);
  assert.ok(withSolid(el, { ...DEFAULT_SOLID, kind: `cone` }).solid?.kind === `cone`);
});
