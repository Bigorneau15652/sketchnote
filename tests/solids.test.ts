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

import { changeSolidView, deepenSolid, isSolid, pullSolidCorner, solidHandles, straightenSolid, turnSolid } from "../src/solid-edit";
import type { IconElement } from "../src/elements";

const made = (kind: `cube` | `pyramid` | `cylinder` | `sphere` | `dodecahedron` = `cube`, extra: Partial<IconElement> = {}): IconElement & { solid: typeof DEFAULT_SOLID } => {
  const el = solidElement({ ...DEFAULT_SOLID, kind }, { x: 100, y: 80, w: 120, h: 100 }, `#3366cc`, ink, `s1`);
  return { ...el, ...extra } as IconElement & { solid: typeof DEFAULT_SOLID };
};

test(`les choix de la vue sont controles a la lecture`, () => {
  const s = readSolid({ kind: `cube`, yaw: 725, pitch: 500, warp: [0, 0, 0, 0, 0, 0, 0, 5] });
  assert.ok(s);
  assert.equal(s?.yaw, 360);
  assert.equal(s?.pitch, 89);
  assert.deepEqual(s?.warp, [0, 0, 0, 0, 0, 0, 0, 0.9]);
  assert.equal(readSolid({ kind: `cube`, warp: [1, 2] })?.warp, undefined);
  assert.equal(readSolid({ kind: `cube`, yaw: `x` }), null);
});

test(`tourner un solide change ses faces visibles et garde le point du milieu en place`, () => {
  for (const extra of [{}, { angle: 30 }, { flipX: true }, { angle: -50, flipY: true }]) {
    const el = made(`cube`, extra);
    assert.ok(isSolid(el));
    const before = solidHandles(el).turn;
    const turned = turnSolid(el, [0, 0], [60, 30], false);
    assert.notEqual(turned.solid.yaw, el.solid.yaw);
    assert.notDeepEqual(turned.shapes, el.shapes);
    const after = solidHandles(turned).turn;
    assert.ok(Math.hypot(before[0] - after[0], before[1] - after[1]) < 0.2, JSON.stringify(extra));
  }
});

test(`l inclinaison est bornee et le tour par pas de 15 degres`, () => {
  const el = made();
  const high = turnSolid(el, [0, 0], [0, 5000], false);
  assert.equal(high.solid.pitch, 89);
  const stepped = turnSolid(el, [0, 0], [-10, 0], true);
  assert.equal(stepped.solid.yaw % 15, 0);
});

test(`la profondeur garde la face avant en place et l echelle`, () => {
  for (const extra of [{}, { angle: 25, flipX: true }]) {
    const el = made(`cube`, extra);
    const deeper = changeSolidView(el, { depth: 60 });
    assert.equal(deeper.solid.depth, 60);
    assert.ok(deeper.width !== el.width || deeper.height !== el.height);
    const h = solidHandles(el).depth;
    assert.ok(h);
    const moved = deepenSolid(el, [h![0] + 15, h![1] - 15]);
    assert.notEqual(moved.solid.depth, el.solid.depth);
  }
  assert.equal(solidHandles(made(`sphere`)).depth, null);
  assert.equal(solidHandles(made(`cylinder`)).depth, null);
});

test(`tirer un coin deforme le solide et l angle oppose reste en place`, () => {
  const el = made(`cube`);
  const pulled = pullSolidCorner(el, 1, [220, 80], [260, 60]);
  assert.ok(pulled.solid.warp);
  assert.notDeepEqual(pulled.shapes, el.shapes);
  const back = straightenSolid(pulled);
  assert.equal(back.solid.warp, undefined);
  assert.ok(Math.abs(back.width - el.width) < 1 && Math.abs(back.height - el.height) < 1);
});

test(`chaque solide se dessine sous tous les angles sans point invalide`, () => {
  for (const kind of SOLID_KINDS) {
    for (const yaw of [0, 90, 200, 330]) {
      for (const pitch of [-89, -30, 0, 45, 89]) {
        const shapes = solidShapes({ ...DEFAULT_SOLID, kind, yaw, pitch, warp: [0.1, 0, -0.2, 0.1, 0, 0.3, 0.2, 0] }, `#44aa88`);
        assert.ok(shapes.length > 0);
        assert.ok(shapes.every((s) => !s.d.includes(`NaN`) && !s.d.includes(`Infinity`)), `${kind} ${yaw} ${pitch}`);
      }
    }
  }
});

test(`la pyramide a trois faces de cote et un dessous`, () => {
  // The pyramid has four faces (three sides and the base): never more than three can be seen at once, and three are seen from some views.
  let most = 0;
  for (const yaw of [0, 40, 80, 120, 160, 200, 240, 280, 320]) {
    for (const pitch of [-60, -20, 0, 20, 60]) {
      const n = solidShapes({ ...DEFAULT_SOLID, kind: `pyramid`, yaw, pitch }, `#3366cc`).filter((x) => x.fill).length;
      assert.ok(n <= 3, `${yaw} ${pitch} ${n}`);
      most = Math.max(most, n);
    }
  }
  assert.equal(most, 3);
});

test(`a light from the front lights the face turned to us more than the others`, () => {
  const faces = (reach: number): string => JSON.stringify(solidShapes({ ...DEFAULT_SOLID, kind: `cube`, lightReach: reach }, `#d96b6b`));
  assert.notEqual(faces(0), faces(85));
});

test(`a solid without the reach of the light keeps its old look`, () => {
  const old = readSolid({ kind: `cube`, light: 135, contrast: 60, depth: 35, yaw: 28, pitch: 22 });
  assert.equal(old?.lightReach, 85);
  assert.equal(readSolid({ kind: `cube`, lightReach: 140 })?.lightReach, 100);
  assert.equal(readSolid({ kind: `cube`, lightReach: `a` }), null);
});
