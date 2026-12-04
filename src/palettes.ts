// The palettes of colours: eight that are ready to use (they can be changed, and put back as they were) and the ones that the user keeps under a name of their own. A palette is 3 to 8 safe
// colours. The page keeps the colours of its palette; the palettes kept here are in the settings of the plugin, to be used again on other pages. Pure module: no page, no application.
import { isPalette } from "./color";
import { t } from "./i18n";

export const PRESET_IDS = [`classic`, `pastel`, `vivid`, `earth`, `sea`, `forest`, `night`, `mono`] as const;
export type PresetId = (typeof PRESET_IDS)[number];

// The colours of the eight palettes that are ready to use (five each).
const PRESET_COLORS: Record<PresetId, string[]> = {
  classic: [`#000000`, `#c0392b`, `#2b6cb0`, `#2f855a`, `#d69e2e`],
  pastel: [`#4a4a4a`, `#f4a6a6`, `#a6c8f4`, `#a8e0b8`, `#f7e1a0`],
  vivid: [`#111111`, `#e6194b`, `#0082c8`, `#3cb44b`, `#ffe119`],
  earth: [`#3b2a20`, `#a0522d`, `#cd853f`, `#6b8e23`, `#d2b48c`],
  sea: [`#0b2545`, `#13315c`, `#1b7f9e`, `#5fc3c8`, `#8fd3e0`],
  forest: [`#1b2e1b`, `#2f6b3a`, `#6aa84f`, `#a4c639`, `#8b5a2b`],
  night: [`#ffffff`, `#f6ad55`, `#63b3ed`, `#68d391`, `#fc8181`],
  mono: [`#000000`, `#333333`, `#666666`, `#999999`, `#cccccc`],
};

export const MAX_CUSTOM_PALETTES = 20;
export const MAX_PALETTE_NAME = 40;

// A palette that the user keeps under a name.
export interface CustomPalette {
  id: string;
  name: string;
  colors: string[];
}

// What the settings keep: the palettes of the user, and the changes made to the eight that are ready to use (by identifier).
export interface PaletteStore {
  custom: CustomPalette[];
  edits: Record<string, string[]>;
}

// A palette as it is offered: its identifier, its name, its colours, whether it is one of the eight and whether that one was changed.
export interface PaletteEntry {
  id: string;
  name: string;
  colors: string[];
  preset: boolean;
  edited: boolean;
}

export const EMPTY_PALETTE_STORE: PaletteStore = { custom: [], edits: {} };

export const isPresetId = (value: unknown): value is PresetId => typeof value === `string` && (PRESET_IDS as readonly string[]).includes(value);

// Returns the colours of a palette that is ready to use, as they were made.
export function presetColors(id: PresetId): string[] {
  return [...PRESET_COLORS[id]];
}

// Returns the name of a palette that is ready to use, in the language of the user.
export function presetName(id: PresetId): string {
  const names: Record<PresetId, string> = {
    classic: t(`Classique`),
    pastel: t(`Pastel`),
    vivid: t(`Vives`),
    earth: t(`Terre`),
    sea: t(`Mer`),
    forest: t(`Forêt`),
    night: t(`Nuit`),
    mono: t(`Monochrome`),
  };
  return names[id];
}

// Returns every palette that is offered: the eight that are ready to use (with the changes of the user), then the ones of the user.
export function allPalettes(store: PaletteStore): PaletteEntry[] {
  const presets = PRESET_IDS.map((id): PaletteEntry => {
    const edit = store.edits[id];
    return { id, name: presetName(id), colors: edit ? [...edit] : presetColors(id), preset: true, edited: edit !== undefined };
  });
  return [...presets, ...store.custom.map((p): PaletteEntry => ({ id: p.id, name: p.name, colors: [...p.colors], preset: false, edited: false }))];
}

const same = (a: string[], b: string[]): boolean => a.length === b.length && a.every((c, i) => c.toLowerCase() === b[i].toLowerCase());

// Returns the palette that has exactly these colours, or null.
export function matchPalette(colors: string[], store: PaletteStore): PaletteEntry | null {
  return allPalettes(store).find((p) => same(p.colors, colors)) ?? null;
}

// Returns a name that can be kept: no spaces at the ends, at most 40 characters, not empty (null otherwise).
export function cleanPaletteName(value: unknown): string | null {
  if (typeof value !== `string`) return null;
  const name = value.replace(/\s+/g, ` `).trim().slice(0, MAX_PALETTE_NAME);
  return name === `` ? null : name;
}

// Returns the store with a new palette of the user, or null when the name or the colours are not valid or when there are too many palettes. `id` is the identifier given to it.
export function addPalette(store: PaletteStore, name: string, colors: string[]): { store: PaletteStore; id: string } | null {
  const clean = cleanPaletteName(name);
  if (clean === null || !isPalette(colors) || store.custom.length >= MAX_CUSTOM_PALETTES) return null;
  let n = 1;
  while (store.custom.some((p) => p.id === `custom-${n}`)) n++;
  const id = `custom-${n}`;
  return { store: { custom: [...store.custom, { id, name: clean, colors: [...colors] }], edits: { ...store.edits } }, id };
}

// Returns the store with the colours of a palette changed (a palette that is ready to use keeps the change and can be put back; one of the user is replaced). Null when it is not valid.
export function updatePalette(store: PaletteStore, id: string, colors: string[]): PaletteStore | null {
  if (!isPalette(colors)) return null;
  if (isPresetId(id)) return { custom: store.custom, edits: same(colors, PRESET_COLORS[id]) ? withoutKey(store.edits, id) : { ...store.edits, [id]: [...colors] } };
  if (!store.custom.some((p) => p.id === id)) return null;
  return { custom: store.custom.map((p) => (p.id === id ? { ...p, colors: [...colors] } : p)), edits: { ...store.edits } };
}

// Returns the store without a palette of the user, or with a palette that is ready to use put back as it was.
export function removePalette(store: PaletteStore, id: string): PaletteStore {
  if (isPresetId(id)) return { custom: store.custom, edits: withoutKey(store.edits, id) };
  return { custom: store.custom.filter((p) => p.id !== id), edits: { ...store.edits } };
}

function withoutKey(record: Record<string, string[]>, key: string): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const [k, v] of Object.entries(record)) if (k !== key) out[k] = v;
  return out;
}

// Reads the palettes from the settings: a value that is not valid gives the empty store, and every palette that is not valid is left out.
export function readPaletteStore(value: unknown): PaletteStore {
  if (typeof value !== `object` || value === null || Array.isArray(value)) return { custom: [], edits: {} };
  const raw = value as Record<string, unknown>;
  const custom: CustomPalette[] = [];
  if (Array.isArray(raw.custom)) {
    for (const item of raw.custom) {
      if (custom.length >= MAX_CUSTOM_PALETTES || typeof item !== `object` || item === null) continue;
      const p = item as Record<string, unknown>;
      const name = cleanPaletteName(p.name);
      if (typeof p.id !== `string` || !/^custom-\d{1,4}$/.test(p.id) || name === null || !isPalette(p.colors) || custom.some((c) => c.id === p.id)) continue;
      custom.push({ id: p.id, name, colors: [...p.colors] });
    }
  }
  const edits: Record<string, string[]> = {};
  if (typeof raw.edits === `object` && raw.edits !== null && !Array.isArray(raw.edits)) {
    for (const [key, colors] of Object.entries(raw.edits as Record<string, unknown>)) if (isPresetId(key) && isPalette(colors)) edits[key] = [...colors];
  }
  return { custom, edits };
}
