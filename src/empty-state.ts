// The action "New sketchnote" on the page of a new tab (the empty view of Obsidian), beside "New note", "New canvas" and the others. The page is made by Obsidian, not by the plugin:
// the action is made as a copy of one that is already there (so that it has the same look whatever the version of Obsidian), with its own text and its own pictogram. Uses the page
// (the DOM), never the application.
import { setIcon } from "obsidian";

export const EMPTY_ACTION_CLASS = `sketchnote-empty-action`;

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

// Adds the action to the list of actions of an empty view. Returns true when it was added, false when it was already there or when the list is not found. The label and the pictogram are
// the ones given; the click runs `run`.
export function addEmptyStateAction(root: HTMLElement, label: string, icon: string, run: () => void): boolean {
  if (root.querySelector(`.${EMPTY_ACTION_CLASS}`)) return false;
  const first = root.querySelector(`.empty-state-action`);
  const list = root.querySelector(`.empty-state-action-list`) ?? first?.parentElement ?? null;
  if (!list) return false;
  // A model without the key of a shortcut: the action "New canvas" or any other that has none; the first one otherwise.
  const actions = Array.from(list.querySelectorAll(`.empty-state-action`));
  const model = actions.find((a) => a.querySelector(`.empty-state-action-shortcut, .hotkey-list-container, kbd`) === null) ?? actions[0] ?? null;
  const action = model ? (model.cloneNode(true) as HTMLElement) : root.ownerDocument.createElement(`div`);
  action.classList.add(`empty-state-action`, EMPTY_ACTION_CLASS);
  action.setAttribute(`role`, `button`);
  action.setAttribute(`tabindex`, `0`);
  if (model) {
    // The copy keeps the structure of the model: its text and its pictogram are replaced, and everything else (a shortcut) is taken away.
    const node = labelNode(action);
    if (node) node.nodeValue = label;
    else action.appendChild(action.ownerDocument.createTextNode(label));
    for (const extra of Array.from(action.querySelectorAll(`.empty-state-action-shortcut, .hotkey-list-container, kbd`))) extra.remove();
    // The pictogram is made in a new element that takes the place of the old one (setIcon empties the element it is given, which would take the text away when the pictogram is a direct
    // child of the action), then the pictogram is taken out of it.
    const svg = action.querySelector(`svg`);
    if (svg) {
      const slot = action.ownerDocument.createElement(`span`);
      svg.replaceWith(slot);
      setIcon(slot, icon);
      const made = slot.querySelector(`svg`);
      if (made) slot.replaceWith(made);
    }
  } else {
    action.textContent = label;
  }
  action.addEventListener(`click`, () => run());
  action.addEventListener(`keydown`, (e) => {
    if (e.key === `Enter` || e.key === ` `) {
      e.preventDefault();
      run();
    }
  });
  list.appendChild(action);
  return true;
}
