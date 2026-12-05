import { test } from "node:test";
import assert from "node:assert/strict";
import { hasControlChar, stripControlChars } from "../src/text-safety";

test(`a control character is found whatever its place`, () => {
  assert.equal(hasControlChar(`abc`), false);
  assert.equal(hasControlChar(`a\tb`), true);
  assert.equal(hasControlChar(`\u0000`), true);
  assert.equal(hasControlChar(`ab\n`), true);
  assert.equal(hasControlChar(``), false);
  assert.equal(hasControlChar(` ~é`), false);
});

test(`the control characters are removed and the others kept`, () => {
  assert.equal(stripControlChars(`a\tb\u001fc`), `abc`);
  assert.equal(stripControlChars(`Éléphant 12`), `Éléphant 12`);
});
