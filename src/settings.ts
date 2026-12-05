// Settings of the plugin, and the rules to name and place the drawing notes. Pure module.
import { DEFAULT_ORDER, drawFunctions, readHidden, readOrder } from "./draw-functions";
import { DEFAULT_TOOL_KEYS, readToolKeys, ToolKeys } from "./tool-keys";
import { PaletteStore, readPaletteStore } from "./palettes";
import { hasControlChar, stripControlChars } from "./text-safety";

export interface SketchnoteSettings {
  // Folder of the vault where the fonts imported by the user are kept (.ttf and .otf files).
  fontsFolder: string;
  // Folder of the vault where the user puts the SVG drawings that are offered with the icons: a sub folder is a theme.
  iconsFolder: string;
  // Folder of the vault where the pictures that are imported, dropped or pasted into a drawing are kept.
  imagesFolder: string;
  // Folder of the vault where the exported pictures (PNG, SVG, PDF) are saved.
  exportsFolder: string;
  // Folder of the vault that holds the library of drawings: the drawings that were saved from a selection, to be put on a page again.
  libraryFolder: string;
  // The buttons on the right of a drawing: their order (with the separations), the functions that are hidden, where the menu of the active button is (above or under the drawing).
  drawButtonsOrder: string[];
  drawButtonsHidden: string[];
  contextPosition: `top` | `bottom`;
  // The key that chooses each tool.
  toolKeys: ToolKeys;
  // Zen mode: whether the window also goes full screen.
  zenFullscreen: boolean;
  // Whether the window of the page settings opens when a new sketchnote is created.
  pageSettingsOnCreate: boolean;
  // The palettes of colours that the user keeps, and the changes made to the eight that are ready to use.
  paletteStore: PaletteStore;
}

export const DEFAULT_SETTINGS: SketchnoteSettings = { fontsFolder: `Sketchnote polices`, iconsFolder: `Sketchnote icônes`, imagesFolder: `Sketchnote images`, exportsFolder: `Sketchnote exports`, libraryFolder: `Sketchnote bibliothèque`, drawButtonsOrder: [...DEFAULT_ORDER], drawButtonsHidden: [], contextPosition: `bottom`, toolKeys: { ...DEFAULT_TOOL_KEYS }, zenFullscreen: false, pageSettingsOnCreate: true, paletteStore: { custom: [], edits: {} } };

// Returns a folder path of the vault in its clean form (slashes, no slash at the ends), or null when it is not acceptable: empty, with `..`, with a drive
// letter, or with characters that a file name cannot hold. A leading slash (`/dessin`) is accepted and means the root of the vault.
export function normalizeFolder(value: unknown): string | null {
  if (typeof value !== `string`) return null;
  const parts = value.trim().replace(/\\/g, `/`).split(`/`).map((p) => p.trim()).filter((p) => p !== ``);
  if (parts.length === 0 || value.length > 200 || /^[A-Za-z]:/.test(parts[0])) return null;
  for (const part of parts) {
    if (part === `.` || part === `..` || /[<>:"|?*]/.test(part) || hasControlChar(part)) return null;
  }
  return parts.join(`/`);
}

// Reads the saved settings, keeping the default of anything that is missing or not acceptable.
export function readSettings(raw: unknown): SketchnoteSettings {
  const r = typeof raw === `object` && raw !== null ? (raw as Record<string, unknown>) : {};
  const known = drawFunctions().map((f) => f.id as string);
  return { fontsFolder: normalizeFolder(r.fontsFolder) ?? DEFAULT_SETTINGS.fontsFolder, iconsFolder: normalizeFolder(r.iconsFolder) ?? DEFAULT_SETTINGS.iconsFolder, imagesFolder: normalizeFolder(r.imagesFolder) ?? DEFAULT_SETTINGS.imagesFolder, exportsFolder: normalizeFolder(r.exportsFolder) ?? DEFAULT_SETTINGS.exportsFolder, libraryFolder: normalizeFolder(r.libraryFolder) ?? DEFAULT_SETTINGS.libraryFolder,
    drawButtonsOrder: readOrder(r.drawButtonsOrder, known),
    drawButtonsHidden: readHidden(r.drawButtonsHidden, known),
    contextPosition: r.contextPosition === `top` ? `top` : `bottom`,
    toolKeys: readToolKeys(r.toolKeys),
    zenFullscreen: r.zenFullscreen === true,
    // Open by default: only an explicit false (or a value that is not true) turns it off.
    pageSettingsOnCreate: r.pageSettingsOnCreate !== false,
    paletteStore: readPaletteStore(r.paletteStore),
  };
}

// Removes from a name the characters that a file name cannot hold, and shortens it.
export function cleanName(name: string): string {
  const clean = stripControlChars(name).replace(/[\\/:*?"<>|]/g, ``).replace(/\s+/g, ` `).trim();
  return (clean === `` ? `Sketchnote` : clean).slice(0, 60).trim();
}
