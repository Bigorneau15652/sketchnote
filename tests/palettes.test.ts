import { test } from "node:test";
import assert from "node:assert/strict";
import { isPalette, MAX_PALETTE } from "../src/color";
import { addPalette, allPalettes, cleanPaletteName, matchPalette, MAX_CUSTOM_PALETTES, PRESET_IDS, presetColors, readPaletteStore, removePalette, updatePalette } from "../src/palettes";
import { DEFAULT_SETTINGS, readSettings } from "../src/settings";

const empty = { custom: [], edits: {} };

test(`il y a huit palettes toutes faites, de cinq couleurs valides, toutes differentes`, () => {
  assert.equal(PRESET_IDS.length, 8);
  const seen = new Set<string>();
  for (const id of PRESET_IDS) {
    const colors = presetColors(id);
    assert.equal(colors.length, 5, id);
    assert.ok(isPalette(colors), id);
    seen.add(colors.join());
  }
  assert.equal(seen.size, 8);
  assert.equal(MAX_PALETTE, 8);
  // The first one is the palette that a new page has had so far.
  assert.deepEqual(presetColors(`classic`), [`#000000`, `#c0392b`, `#2b6cb0`, `#2f855a`, `#d69e2e`]);
  assert.deepEqual(presetColors(`night`)[0], `#ffffff`);
});

test(`les palettes proposees sont les huit puis celles de l'utilisateur, et une palette de la page est reconnue`, () => {
  const added = addPalette(empty, `  Ma   palette  `, [`#111111`, `#222222`, `#333333`]);
  assert.ok(added);
  const all = allPalettes(added!.store);
  assert.equal(all.length, 9);
  assert.equal(all[8].name, `Ma palette`);
  assert.equal(all[8].preset, false);
  assert.equal(matchPalette([`#111111`, `#222222`, `#333333`], added!.store)?.id, added!.id);
  assert.equal(matchPalette([`#ABCDEF`, `#222222`, `#333333`], added!.store), null);
  assert.equal(matchPalette(presetColors(`earth`).map((c) => c.toUpperCase()), empty)?.id, `earth`);
});

test(`une palette de l'utilisateur doit avoir un nom et de 3 a 8 couleurs, et il y en a vingt au plus`, () => {
  assert.equal(addPalette(empty, ``, [`#111111`, `#222222`, `#333333`]), null);
  assert.equal(addPalette(empty, `x`, [`#111111`, `#222222`]), null);
  assert.equal(addPalette(empty, `x`, Array(9).fill(`#111111`)), null);
  assert.ok(addPalette(empty, `x`, Array(8).fill(`#111111`)));
  assert.equal(cleanPaletteName(`a`.repeat(100))?.length, 40);
  assert.equal(cleanPaletteName(5), null);
  let store = empty as ReturnType<typeof readPaletteStore>;
  for (let i = 0; i < MAX_CUSTOM_PALETTES; i++) store = addPalette(store, `p${i}`, [`#111111`, `#222222`, `#333333`])!.store;
  assert.equal(addPalette(store, `de trop`, [`#111111`, `#222222`, `#333333`]), null);
  // Two palettes never get the same identifier, even after one was deleted.
  const two = addPalette(addPalette(empty, `a`, [`#111111`, `#222222`, `#333333`])!.store, `b`, [`#111111`, `#222222`, `#333333`])!;
  const without = removePalette(two.store, `custom-1`);
  assert.equal(addPalette(without, `c`, [`#111111`, `#222222`, `#333333`])!.id, `custom-1`);
});

test(`une palette toute faite se change et se retablit, une palette de l'utilisateur se change et se supprime`, () => {
  const changed = updatePalette(empty, `pastel`, [`#010101`, `#020202`, `#030303`]);
  assert.ok(changed);
  const entry = allPalettes(changed!).find((p) => p.id === `pastel`);
  assert.deepEqual(entry?.colors, [`#010101`, `#020202`, `#030303`]);
  assert.equal(entry?.edited, true);
  // Putting the original colours back clears the change by itself.
  assert.deepEqual(updatePalette(changed!, `pastel`, presetColors(`pastel`))?.edits, {});
  const back = removePalette(changed!, `pastel`);
  assert.deepEqual(allPalettes(back).find((p) => p.id === `pastel`)?.colors, presetColors(`pastel`));
  assert.equal(allPalettes(back).length, 8);
  const added = addPalette(empty, `a`, [`#111111`, `#222222`, `#333333`])!;
  const upd = updatePalette(added.store, added.id, [`#444444`, `#555555`, `#666666`, `#777777`]);
  assert.deepEqual(upd?.custom[0].colors, [`#444444`, `#555555`, `#666666`, `#777777`]);
  assert.equal(updatePalette(added.store, `custom-99`, [`#111111`, `#222222`, `#333333`]), null);
  assert.equal(updatePalette(added.store, added.id, [`#111111`]), null);
  assert.equal(removePalette(upd!, added.id).custom.length, 0);
});

test(`les palettes des reglages sont relues avec soin : tout ce qui n'est pas valide est laisse de cote`, () => {
  assert.deepEqual(readPaletteStore(undefined), empty);
  assert.deepEqual(readPaletteStore([]), empty);
  assert.deepEqual(readPaletteStore(`x`), empty);
  const store = readPaletteStore({
    custom: [
      { id: `custom-1`, name: `Bonne`, colors: [`#111111`, `#222222`, `#333333`] },
      { id: `custom-1`, name: `Doublon`, colors: [`#111111`, `#222222`, `#333333`] },
      { id: `autre`, name: `Mauvais id`, colors: [`#111111`, `#222222`, `#333333`] },
      { id: `custom-2`, name: ``, colors: [`#111111`, `#222222`, `#333333`] },
      { id: `custom-3`, name: `Rouge`, colors: [`red`, `#222222`, `#333333`] },
      { id: `custom-4`, name: `Courte`, colors: [`#111111`] },
      5,
      null,
    ],
    edits: { pastel: [`#010101`, `#020202`, `#030303`], inconnue: [`#010101`, `#020202`, `#030303`], vivid: [`url(x)`, `#020202`, `#030303`] },
  });
  assert.deepEqual(store.custom.map((p) => p.name), [`Bonne`]);
  assert.deepEqual(Object.keys(store.edits), [`pastel`]);
  assert.deepEqual(DEFAULT_SETTINGS.paletteStore, empty);
  assert.deepEqual(readSettings({ paletteStore: 5 }).paletteStore, empty);
  assert.equal(readSettings({ paletteStore: store }).paletteStore.custom.length, 1);
});
