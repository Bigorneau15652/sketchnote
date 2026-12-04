// Pure operations on a whole document: applying new page settings and a new structure together.
import type { SketchnoteDoc, PageSettings } from "./file-format";
import { isStroked, SketchElement } from "./elements";
import { remapZoneElements, withZone } from "./zone-content";
import { MAX_FREE_ZONES, FreeZone } from "./free-zones";
import { buildStructure, hasTitleOption, LayoutSettings, normalizeLayout, sameLayout, Slot } from "./layout";

// Moves and scales the frames of drawings so that each one keeps its place in its slot when the slots change (another number of zones, another structure, another
// page size). A frame keeps its distance from the centre of its slot and its size, both in proportion to the slot, so that a drawing made larger than its slot stays
// larger. An empty zone that was not touched keeps filling its zone. A frame whose slot does not exist any more becomes a free frame.
export function remapFrames(elements: SketchElement[], oldSlots: Slot[], newSlots: Slot[]): SketchElement[] {
  return elements.flatMap((el): SketchElement[] => {
    if (el.type !== `drawing` || el.slot === undefined) return [el];
    const from = oldSlots[el.slot];
    const to = newSlots[el.slot];
    if (!to) {
      // The zone is gone: an empty frame goes with it; a frame that holds a drawing stays, as a free frame.
      if (el.path === null) return [];
      const { slot: _s, shape: _h, ...free } = el;
      void _s;
      void _h;
      return [free];
    }
    if (!from || from.width <= 0) return [el];
    // An empty zone that the user did not touch keeps filling its zone, whatever the new proportions of the zone.
    const untouched = el.path === null && Math.abs(el.x - from.x) < 0.5 && Math.abs(el.y - from.y) < 0.5 && Math.abs(el.width - from.width) < 0.5 && Math.abs(el.height - from.height) < 0.5;
    if (untouched) return [{ ...el, x: to.x, y: to.y, width: to.width, height: to.height }];
    const k = to.width / from.width;
    const cx = to.x + to.width / 2 + (el.x + el.width / 2 - (from.x + from.width / 2)) * k;
    const cy = to.y + to.height / 2 + (el.y + el.height / 2 - (from.y + from.height / 2)) * k;
    const width = Math.round(el.width * k * 100) / 100;
    const height = Math.round(el.height * k * 100) / 100;
    return [{ ...el, x: Math.round((cx - width / 2) * 100) / 100, y: Math.round((cy - height / 2) * 100) / 100, width, height }];
  });
}

const FILLER: Slot = { x: 0, y: 0, width: 1, height: 1, shape: `rect` };

// A zone of the content of a page (a frame of a drawing note is not one).
const zoned = (e: SketchElement): e is SketchElement & { slot: number } => e.slot !== undefined && e.type !== `drawing`;

// How many zones a structure lacks at the front: one for a structure whose title zone is left out (the first zone of a structure is its title, or its centre).
const missingAtFront = (layout: LayoutSettings | null): number => (layout !== null && hasTitleOption(layout.type) && layout.title === false ? 1 : 0);

// Makes what is drawn in the zones follow its zone when the structure changes. The number of a zone counts the title: a structure without a title has no zone number 0, so that the zones
// that stay keep their content when the title is turned on or off (what was in the title is left free when the title is turned off).
export function followZones(own: SketchElement[], oldLayout: LayoutSettings | null, oldSlots: Slot[], newLayout: LayoutSettings | null, newSlots: Slot[]): SketchElement[] {
  const oldFront = missingAtFront(oldLayout);
  const newFront = missingAtFront(newLayout);
  if (oldFront === 0 && newFront === 0) return remapZoneElements(own, oldSlots, newSlots);
  const counted = own.map((e) => (zoned(e) ? withZone(e, e.slot + oldFront) : e));
  const kept = counted.map((e) => (zoned(e) && e.slot < newFront ? withZone(e, undefined) : e));
  const remapped = remapZoneElements(kept, [...Array<Slot>(oldFront).fill(FILLER), ...oldSlots], [...Array<Slot>(newFront).fill(FILLER), ...newSlots]);
  return remapped.map((e) => (zoned(e) ? withZone(e, e.slot - newFront) : e));
}

// Returns the document with new page settings and a new structure (or none). A zone has no frame any more: the dotted places are the slots of the structure, and what is drawn in a
// zone carries its number.
// The elements of the structure (group `structure`) are made again when the structure or the page size changes, and removed when the structure is removed.
// They are drawn first, so they stay behind the contents. When only the default ink changes, the structure elements that had the old ink take the new one.
// Every other element is kept as it is.
export function applySettings(doc: SketchnoteDoc, page: PageSettings, wanted: LayoutSettings | null): SketchnoteDoc {
  // The numbers of the structure are whole and inside their limits, whatever the settings that are given (a title that is not said to be left out is there).
  const layout = wanted === null ? null : normalizeLayout(wanted);
  const own = doc.elements.filter((e) => e.group !== `structure`);
  const oldSlots = doc.layout === null ? [] : buildStructure(doc.layout, doc.page).slots;
  // What is drawn in a zone follows its zone; the frames of drawing notes that a page of an earlier version may still hold follow their zones too.
  const follow = (slots: Slot[]): SketchElement[] => remapFrames(followZones(own, doc.layout, oldSlots, layout, slots), oldSlots, slots);
  if (layout === null) return { ...doc, page, layout: null, elements: follow([]) };
  const sizeChanged = page.width !== doc.page.width || page.height !== doc.page.height;
  if (sizeChanged || !sameLayout(doc.layout, layout)) {
    const next = buildStructure(layout, page);
    return { ...doc, page, layout, elements: [...next.elements, ...(doc.layout === null ? own : follow(next.slots))] };
  }
  if (page.ink !== doc.page.ink) {
    const elements = doc.elements.map((e) => (e.group === `structure` && isStroked(e) && e.stroke === doc.page.ink ? { ...e, stroke: page.ink } : e));
    return { ...doc, page, layout, elements };
  }
  return { ...doc, page, layout };
}

// Writes a value as JSON with the keys of every object in alphabetical order, so that two values with the same content give the same text
// whatever the order of their fields (a file that was read again does not list the fields in the order the generator uses).
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(`,`)}]`;
  if (value !== null && typeof value === `object`) {
    const o = value as Record<string, unknown>;
    return `{${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`).join(`,`)}}`;
  }
  return JSON.stringify(value);
}

// Tells whether the user has changed what the structure drew (moved, resized, rotated or deleted a separator, an arrow or a link).
// Replacing the structure would then lose those changes, so the view asks first.
export function structureEdited(doc: SketchnoteDoc): boolean {
  if (doc.layout === null) return false;
  const current = doc.elements.filter((e) => e.group === `structure`);
  return canonical(current) !== canonical(buildStructure(doc.layout, doc.page).elements);
}

// ---------------------------------------------------------------------------------------------------------------- the zones of the free structure

// Returns the document with one more zone (traced by the user), or null when the structure is not the free one or has the most zones. What is drawn in the other zones is not touched.
export function addFreeZone(doc: SketchnoteDoc, zone: FreeZone): SketchnoteDoc | null {
  const layout = doc.layout;
  if (layout === null || layout.type !== `free`) return null;
  const zones = layout.zones ?? [];
  if (zones.length >= MAX_FREE_ZONES) return null;
  return applySettings(doc, doc.page, { ...layout, zones: [...zones, zone] });
}

// Returns the document with a zone moved or resized: what is drawn in it follows (it keeps its place in the zone, in proportion).
export function setFreeZone(doc: SketchnoteDoc, index: number, zone: FreeZone): SketchnoteDoc | null {
  const layout = doc.layout;
  if (layout === null || layout.type !== `free`) return null;
  const zones = layout.zones ?? [];
  if (index < 0 || index >= zones.length) return null;
  return applySettings(doc, doc.page, { ...layout, zones: zones.map((z, i) => (i === index ? zone : z)) });
}

// Returns the document without a zone: what was drawn in it stays on the page as free elements, and the zones after it get the number before (what is drawn in them follows).
export function removeFreeZone(doc: SketchnoteDoc, index: number): SketchnoteDoc | null {
  const layout = doc.layout;
  if (layout === null || layout.type !== `free`) return null;
  const zones = layout.zones ?? [];
  if (index < 0 || index >= zones.length) return null;
  const elements = doc.elements.map((e) => {
    if (!zoned(e)) return e;
    if (e.slot === index) return withZone(e, undefined);
    return e.slot > index ? withZone(e, e.slot - 1) : e;
  });
  return { ...doc, layout: { ...layout, zones: zones.filter((_, i) => i !== index) }, elements };
}
