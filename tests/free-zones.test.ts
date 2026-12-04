import { test } from "node:test";
import assert from "node:assert/strict";
import { addFreeZone, applySettings, removeFreeZone, setFreeZone } from "../src/doc-ops";
import { RectElement } from "../src/elements";
import { createEmptyDoc, parseSketchnote, serializeSketchnote } from "../src/file-format";
import { boxToZone, cleanZones, defaultFreeZones, handleAt, handlePoint, MAX_FREE_ZONES, moveBox, resizeBox, sameZones, tracedBox, zonesToSlots } from "../src/free-zones";
import { buildStructure, defaultLayout, readLayout, sameLayout } from "../src/layout";

const page = { width: 1000, height: 500 };

test(`la page libre commence par une grande zone, et les zones d'un fichier sont controlees`, () => {
  const z = defaultFreeZones();
  assert.equal(z.length, 1);
  assert.deepEqual(defaultLayout(`free`).zones, z);
  assert.deepEqual(cleanZones(undefined), z);
  assert.deepEqual(cleanZones(`x`), []);
  const cleaned = cleanZones([
    { x: 0.1, y: 0.2, w: 0.3, h: 0.4, shape: `ellipse` },
    { x: -5, y: 9, w: 7, h: 0, shape: `triangle` },
    { x: `a`, y: 0, w: 0.2, h: 0.2 },
    null,
    5,
  ]);
  assert.equal(cleaned.length, 2);
  assert.deepEqual(cleaned[0], { x: 0.1, y: 0.2, w: 0.3, h: 0.4, shape: `ellipse` });
  // A zone that goes out of the page is brought back inside, and one that is flat gets the least size.
  assert.ok(cleaned[1].x >= 0 && cleaned[1].x + cleaned[1].w <= 1 && cleaned[1].y + cleaned[1].h <= 1 && cleaned[1].h > 0);
  assert.equal(cleaned[1].shape, `rect`);
  assert.equal(cleanZones(Array.from({ length: 60 }, () => ({ x: 0, y: 0, w: 0.2, h: 0.2 }))).length, MAX_FREE_ZONES);
});

test(`les zones libres deviennent les emplacements de la page, et une zone se retrouve depuis une boite`, () => {
  const slots = zonesToSlots([{ x: 0.1, y: 0.2, w: 0.5, h: 0.4, shape: `ellipse` }], page);
  assert.deepEqual(slots, [{ x: 100, y: 100, width: 500, height: 200, shape: `ellipse` }]);
  assert.deepEqual(boxToZone({ x: 100, y: 100, w: 500, h: 200 }, page, `ellipse`), { x: 0.1, y: 0.2, w: 0.5, h: 0.4, shape: `ellipse` });
  // A box that goes out of the page is brought back.
  const out = boxToZone({ x: 900, y: 450, w: 300, h: 200 }, page, `rect`);
  assert.ok(out.x + out.w <= 1 && out.y + out.h <= 1);
  assert.ok(sameZones(defaultFreeZones(), defaultFreeZones()));
  assert.ok(!sameZones(defaultFreeZones(), []));
});

test(`les poignees, le deplacement, le redimensionnement et le trace d'une zone`, () => {
  const box = { x: 100, y: 100, w: 400, h: 200 };
  assert.deepEqual(handlePoint(box, `se`), [500, 300]);
  assert.deepEqual(handlePoint(box, `n`), [300, 100]);
  assert.equal(handleAt(box, [102, 98], 9), `nw`);
  assert.equal(handleAt(box, [300, 103], 9), `n`);
  assert.equal(handleAt(box, [300, 200], 9), null);
  // The corner wins over the sides when they are close.
  assert.equal(handleAt({ x: 0, y: 0, w: 10, h: 10 }, [2, 2], 9), `nw`);
  // A move stays inside the page.
  assert.deepEqual(moveBox(box, 2000, -500, page), { x: 600, y: 0, w: 400, h: 200 });
  // A resize keeps the opposite side, never gets smaller than the least size and never leaves the page.
  assert.deepEqual(resizeBox(box, `se`, [700, 400], 30, page), { x: 100, y: 100, w: 600, h: 300 });
  assert.deepEqual(resizeBox(box, `nw`, [900, 900], 30, page), { x: 470, y: 270, w: 30, h: 30 });
  assert.deepEqual(resizeBox(box, `e`, [5000, 0], 30, page), { x: 100, y: 100, w: 900, h: 200 });
  assert.deepEqual(resizeBox(box, `n`, [0, -50], 30, page), { x: 100, y: 0, w: 400, h: 300 });
  // A trace goes in any direction, and a small one is not a zone.
  assert.deepEqual(tracedBox([300, 300], [100, 100], page), { x: 100, y: 100, w: 200, h: 200 });
  assert.equal(tracedBox([100, 100], [120, 300], page), null);
  assert.deepEqual(tracedBox([-50, -50], [200, 200], page), { x: 0, y: 0, w: 200, h: 200 });
});

test(`la structure libre donne ses zones comme emplacements, sans rien dessiner, et se relit`, () => {
  const layout = { ...defaultLayout(`free`), zones: [{ x: 0.1, y: 0.1, w: 0.4, h: 0.4, shape: `rect` as const }, { x: 0.5, y: 0.5, w: 0.4, h: 0.4, shape: `ellipse` as const }] };
  const built = buildStructure(layout, { ...createEmptyDoc().page, ...page });
  assert.equal(built.elements.length, 0);
  assert.equal(built.slots.length, 2);
  assert.equal(built.slots[1].shape, `ellipse`);
  assert.deepEqual(readLayout(JSON.parse(JSON.stringify(layout))), layout);
  assert.equal(sameLayout(layout, { ...layout, zones: layout.zones.slice(0, 1) }), false);
  assert.equal(sameLayout(layout, { ...layout, zoneShape: `ellipse` }), false);
  assert.equal(sameLayout(layout, { ...layout }), true);
  // A file keeps the zones.
  const doc = { ...createEmptyDoc(), layout };
  const back = parseSketchnote(serializeSketchnote(doc));
  assert.equal(back.ok, true);
  if (back.ok) assert.deepEqual(back.doc.layout, layout);
  // A free file with no zones given has the zone of a new page; one with an empty list has none.
  assert.equal(readLayout({ type: `free` })?.zones?.length, 1);
  assert.equal(readLayout({ type: `free`, zones: [] })?.zones?.length, 0);
});

const rectIn = (id: string, slot: number | undefined, x: number, y: number, w: number, h: number): RectElement => ({ id, type: `rect`, x, y, width: w, height: h, stroke: `#000000`, strokeWidth: 2, seed: 1, ...(slot === undefined ? {} : { slot }) }) as RectElement;

test(`ajouter, deplacer et retirer une zone libre garde le contenu des autres zones dans leur zone`, () => {
  const base = createEmptyDoc();
  const doc0 = { ...base, page: { ...base.page, ...page }, layout: { ...defaultLayout(`free`), zones: [] } };
  const a = addFreeZone(doc0, { x: 0.1, y: 0.1, w: 0.3, h: 0.3, shape: `rect` });
  assert.ok(a);
  const b = addFreeZone(a!, { x: 0.6, y: 0.1, w: 0.3, h: 0.3, shape: `rect` });
  const c = addFreeZone(b!, { x: 0.1, y: 0.6, w: 0.3, h: 0.3, shape: `rect` });
  assert.equal(c?.layout?.type === `free` ? c.layout.zones?.length : -1, 3);
  // Something drawn in each zone, at the middle of it.
  const filled = { ...c!, elements: [rectIn(`a`, 0, 150, 100, 100, 50), rectIn(`b`, 1, 650, 100, 100, 50), rectIn(`c`, 2, 150, 350, 100, 50), rectIn(`free`, undefined, 5, 5, 10, 10)] };
  // The zone 1 moves to the right: its content moves the same way and the others do not move.
  const moved = setFreeZone(filled, 1, { x: 0.65, y: 0.2, w: 0.3, h: 0.3, shape: `rect` })!;
  const get = (d: typeof filled, id: string): RectElement => d.elements.find((e) => e.id === id) as RectElement;
  assert.equal(get(moved, `a`).x, 150);
  assert.equal(get(moved, `c`).y, 350);
  assert.ok(Math.abs(get(moved, `b`).x - 700) < 1, `b a suivi sa zone vers la droite : ${get(moved, `b`).x}`);
  assert.ok(Math.abs(get(moved, `b`).y - 150) < 1);
  assert.equal(get(moved, `free`).x, 5);
  // The zone 0 is removed: its content stays on the page, free; the zones after it are numbered again with what they hold.
  const removed = removeFreeZone(filled, 0)!;
  assert.equal(get(removed, `a`).slot, undefined);
  assert.equal(get(removed, `b`).slot, 0);
  assert.equal(get(removed, `c`).slot, 1);
  assert.equal(removed.layout?.type === `free` ? removed.layout.zones?.length : -1, 2);
  // A document with another structure is left alone, and so are indexes that do not exist.
  assert.equal(addFreeZone({ ...filled, layout: defaultLayout(`linear`) }, defaultFreeZones()[0]), null);
  assert.equal(setFreeZone(filled, 9, defaultFreeZones()[0]), null);
  assert.equal(removeFreeZone(filled, -1), null);
  // The zones stay in their parts of the page when the page changes size.
  const bigger = applySettings(filled, { ...filled.page, width: 2000, height: 1000 }, filled.layout!);
  assert.deepEqual(buildStructure(bigger.layout!, bigger.page).slots[0], { x: 200, y: 100, width: 600, height: 300, shape: `rect` });
});

test(`on ne peut pas tracer plus de quarante zones`, () => {
  let doc = { ...createEmptyDoc(), layout: { ...defaultLayout(`free`), zones: [] } };
  for (let i = 0; i < MAX_FREE_ZONES; i++) doc = addFreeZone(doc, { x: 0.1, y: 0.1, w: 0.1, h: 0.1, shape: `rect` })!;
  assert.equal(addFreeZone(doc, { x: 0.1, y: 0.1, w: 0.1, h: 0.1, shape: `rect` }), null);
});
