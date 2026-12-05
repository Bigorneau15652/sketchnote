// Small checks on text that are used by several files. Pure module.

// Tells whether a text holds a control character (a code under 32, such as a tab, a line break or a null character).
export function hasControlChar(text: string): boolean {
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) < 32) return true;
  return false;
}

// Returns a text without its control characters.
export function stripControlChars(text: string): string {
  let out = ``;
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) >= 32) out += text[i];
  return out;
}
