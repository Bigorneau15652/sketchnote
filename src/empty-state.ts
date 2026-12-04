// The action "New sketchnote" on the page of a new tab (the empty view of Obsidian), beside "New note", "New canvas" and the others, and after the ones that other plugins add. The page is
// made by Obsidian, not by the plugin: the action is made as a copy of one that is already there (so that it has the same look whatever the version of Obsidian), with its own text and
// its own pictogram, and with the hotkey that the user gave to the command (or none). Uses the page (the DOM), never the application.
import { setIcon } from "obsidian";

export const EMPTY_ACTION_CLASS = `sketchnote-empty-action`;
const PILL_CLASS = `sketchnote-empty-pill`;

export interface EmptyAction {
  label: string;
  icon: string;
  // The hotkey of the command, written as it is shown (for example Ctrl + Maj + S), or an empty text when the command has none.
  hotkey: string;
  run: () => void;
}

// The model of the key shown in an action, kept for each action that was added (it is a copy of the key of an action of Obsidian that has one).
const pillModels = new WeakMap<Element, Element | null>();

// Returns the text node that holds the label of an action (the first one that is not blank), or null.
function labelNode(action: Element): Text | null {
  const walker = action.ownerDocument.createTreeWalker(action, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node) {
    if ((node.nodeValue ?? ``).trim() !== ``) return node as Text;
    node = walker.nextNode();
  }
  return null;
}

// Tells whether an element is the key that an action shows (Ctrl + N): its text starts with the name of a modifier and has a plus, or with the sign of one. The classes that Obsidian gives
// to it are not known, so the text is what tells.
function isPill(el: Element): boolean {
  if (el.tagName.toLowerCase() === `svg` || el.closest(`svg`)) return false;
  const text = (el.textContent ?? ``).trim();
  if (text === `` || text.length > 32) return false;
  return /^(ctrl|alt|shift|maj|cmd|win|meta|opt|option)\b.*\+/i.test(text) || /^[⌘⌥⇧⌃]/.test(text);
}

// Returns the key that an action shows (the outermost element that is one), or null.
function findPill(action: Element): Element | null {
  for (const el of Array.from(action.querySelectorAll(`*`))) if (isPill(el) && !(el.parentElement && el.parentElement !== action && isPill(el.parentElement))) return el;
  return null;
}

// Writes the hotkey in the action: the key of the model, with the text of the hotkey, or no key at all when there is no hotkey. The key that the action had from its model is taken away.
function showHotkey(action: Element, hotkey: string): void {
  for (const old of Array.from(action.querySelectorAll(`.${PILL_CLASS}`))) old.remove();
  for (let own = findPill(action); own; own = findPill(action)) own.remove();
  const model = pillModels.get(action);
  if (hotkey === `` || !model) return;
  const pill = model.cloneNode(true) as HTMLElement;
  pill.classList.add(PILL_CLASS);
  const node = labelNode(pill);
  if (node) node.nodeValue = hotkey;
  else pill.textContent = hotkey;
  action.appendChild(pill);
}

// Adds the action to the list of actions of an empty view, as the last one. Returns true when it was added; false when it was already there (its hotkey is written again and it is put
// back at the end) or when the list is not found.
export function addEmptyStateAction(root: HTMLElement, spec: EmptyAction): boolean {
  const first = root.querySelector(`.empty-state-action`);
  const list = root.querySelector(`.empty-state-action-list`) ?? first?.parentElement ?? null;
  if (!list) return false;
  const existing = list.querySelector(`.${EMPTY_ACTION_CLASS}`);
  if (existing) {
    showHotkey(existing, spec.hotkey);
    if (list.lastElementChild !== existing) list.appendChild(existing);
    return false;
  }
  const actions = Array.from(list.querySelectorAll(`.empty-state-action`));
  // The model is an action that shows no key (the one of New canvas, for example), else the first one; the model of the key is the key of an action that has one.
  const model = actions.find((a) => findPill(a) === null) ?? actions[0] ?? null;
  const keyModel = actions.map((a) => findPill(a)).find((p) => p !== null) ?? null;
  const action = model ? (model.cloneNode(true) as HTMLElement) : root.ownerDocument.createElement(`div`);
  action.classList.add(`empty-state-action`, EMPTY_ACTION_CLASS);
  action.setAttribute(`role`, `button`);
  action.setAttribute(`tabindex`, `0`);
  if (model) {
    const node = labelNode(action);
    if (node) node.nodeValue = spec.label;
    else action.appendChild(action.ownerDocument.createTextNode(spec.label));
    // The pictogram is made in a new element that takes the place of the old one (setIcon empties the element it is given, which would take the text away when the pictogram is a direct
    // child of the action), then the pictogram is taken out of it.
    const svg = action.querySelector(`svg`);
    if (svg) {
      const slot = action.ownerDocument.createElement(`span`);
      svg.replaceWith(slot);
      setIcon(slot, spec.icon);
      const made = slot.querySelector(`svg`);
      if (made) slot.replaceWith(made);
    }
  } else {
    action.textContent = spec.label;
  }
  pillModels.set(action, keyModel);
  action.addEventListener(`click`, () => spec.run());
  action.addEventListener(`keydown`, (e) => {
    if (e.key === `Enter` || e.key === ` `) {
      e.preventDefault();
      spec.run();
    }
  });
  list.appendChild(action);
  showHotkey(action, spec.hotkey);
  // An action that another plugin adds later goes before this one: it stays the last.
  const Observer = root.ownerDocument.defaultView?.MutationObserver;
  if (Observer) {
    new Observer(() => {
      if (action.isConnected && list.lastElementChild !== action) list.appendChild(action);
    }).observe(list, { childList: true });
  }
  return true;
}
