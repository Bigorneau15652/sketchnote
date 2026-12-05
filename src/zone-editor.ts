// The editor of the zones of the free structure, in the structure mode of a page: a click on a zone selects it, dragging inside moves it with what is drawn in it, its handles resize it, the
// key Delete removes it, a double click enters its drawing mode, and the button Add a zone lets the user trace a new one by dragging on the page. It listens to the pointer before the view does
// (in the capture phase) and keeps the events that it uses to itself. The view gives it what it needs through `ZoneHost`; the maths are in free-zones.ts and doc-ops.ts.
import type { Point } from "./elements";
import type { SketchnoteDoc } from "./file-format";
import { addFreeZone, removeFreeZone, setFreeZone } from "./doc-ops";
import { boxToZone, FreeZone, handleAt, handlePoint, MAX_FREE_ZONES, moveBox, resizeBox, tracedBox, ZONE_HANDLES, ZoneHandle } from "./free-zones";
import { slotIndexAt } from "./layout";
import type { Box } from "./geometry";
import { svgEl } from "./svg";

export interface ZoneHost {
  scroller(): HTMLElement | null;
  doc(): SketchnoteDoc;
  zoom(): number;
  point(e: PointerEvent): Point;
  // Whether the zones can be edited now: the structure mode of a page with the free structure, with the tool that selects.
  active(): boolean;
  // Shows a document that is not kept yet (while a gesture goes on).
  preview(doc: SketchnoteDoc): void;
  // Keeps the result of a gesture as one change that can be undone: `base` is the document before it.
  commit(base: SketchnoteDoc, next: SketchnoteDoc): void;
  redrawUi(): void;
  enterZone(index: number): void;
  // Tells whether an element that is not in a zone (a free element of the page) is under a point.
  hitsFreeElement(p: Point): boolean;
  clearElementSelection(): void;
  // Tells the view that the zone that is selected, or the state of the button, changed.
  changed(): void;
}

type Gesture =
  | { kind: `move`; pointerId: number; index: number; start: Point; box: Box; base: SketchnoteDoc; moved: boolean }
  | { kind: `resize`; pointerId: number; index: number; handle: ZoneHandle; box: Box; base: SketchnoteDoc; moved: boolean }
  | { kind: `add`; pointerId: number; start: Point; current: Point; base: SketchnoteDoc };

const DOUBLE_MS = 400;

export class ZoneEditor {
  selected: number | null = null;
  adding = false;
  private gesture: Gesture | null = null;
  private lastTap: { index: number; time: number; x: number; y: number } | null = null;

  constructor(private host: ZoneHost) {}

  // Binds the events of the page (the capture phase: they come to the editor first).
  attach(scroller: HTMLElement, keys: HTMLElement): void {
    scroller.addEventListener(`pointerdown`, (e) => this.down(e), true);
    scroller.addEventListener(`pointermove`, (e) => this.move(e), true);
    scroller.addEventListener(`pointerup`, (e) => this.up(e), true);
    scroller.addEventListener(`pointercancel`, (e) => this.cancelGesture(e), true);
    keys.addEventListener(`keydown`, (e) => this.key(e), true);
  }

  // The zones of the document, as boxes.
  private boxes(): Box[] {
    const doc = this.host.doc();
    const layout = doc.layout;
    if (!layout || layout.type !== `free`) return [];
    return (layout.zones ?? []).map((z) => ({ x: z.x * doc.page.width, y: z.y * doc.page.height, w: z.w * doc.page.width, h: z.h * doc.page.height }));
  }

  // The shape of the next zone, and the number of zones.
  private zoneCount(): number {
    const layout = this.host.doc().layout;
    return layout && layout.type === `free` ? (layout.zones ?? []).length : 0;
  }

  // Whether the button that adds a zone can be used.
  canAdd(): boolean {
    const layout = this.host.doc().layout;
    return layout !== null && layout.type === `free` && this.zoneCount() < MAX_FREE_ZONES;
  }

  // Starts or stops the tracing of a new zone (the button Add a zone).
  toggleAdding(): void {
    this.adding = !this.adding && this.canAdd();
    this.selected = null;
    this.host.redrawUi();
    this.host.changed();
  }

  private stop(e: Event): void {
    e.preventDefault();
    e.stopImmediatePropagation();
  }

  private down(e: PointerEvent): void {
    if (!this.host.active() || e.button !== 0) return;
    const scroller = this.host.scroller();
    const doc = this.host.doc();
    const p = this.host.point(e);
    const radius = (e.pointerType === `touch` ? 18 : 9) / this.host.zoom();
    const boxes = this.boxes();
    if (this.selected !== null && this.selected >= boxes.length) this.selected = null;
    if (this.adding) {
      this.begin(e, scroller, { kind: `add`, pointerId: e.pointerId, start: p, current: p, base: doc });
      return;
    }
    if (this.selected !== null) {
      const handle = handleAt(boxes[this.selected], p, radius);
      if (handle) {
        this.begin(e, scroller, { kind: `resize`, pointerId: e.pointerId, index: this.selected, handle, box: boxes[this.selected], base: doc, moved: false });
        return;
      }
    }
    const slots = this.slotsOf(doc);
    const index = slotIndexAt(slots, p);
    if (index < 0 || this.host.hitsFreeElement(p)) {
      // Not on a zone: the page does what it does (the selection rectangle); the zone is no longer selected.
      if (this.selected !== null) {
        this.selected = null;
        this.host.redrawUi();
        this.host.changed();
      }
      return;
    }
    const now = e.timeStamp;
    const tap = this.lastTap;
    if (tap && tap.index === index && now - tap.time < DOUBLE_MS && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 8) {
      // A double click on a zone: its drawing mode.
      this.lastTap = null;
      this.stop(e);
      this.host.enterZone(index);
      return;
    }
    this.lastTap = { index, time: now, x: e.clientX, y: e.clientY };
    this.host.clearElementSelection();
    this.selected = index;
    this.begin(e, scroller, { kind: `move`, pointerId: e.pointerId, index, start: p, box: boxes[index], base: doc, moved: false });
    this.host.redrawUi();
    this.host.changed();
  }

  private slotsOf(doc: SketchnoteDoc): { x: number; y: number; width: number; height: number; shape: `rect` | `ellipse` }[] {
    const layout = doc.layout;
    if (!layout || layout.type !== `free`) return [];
    return (layout.zones ?? []).map((z) => ({ x: z.x * doc.page.width, y: z.y * doc.page.height, width: z.w * doc.page.width, height: z.h * doc.page.height, shape: z.shape }));
  }

  private begin(e: PointerEvent, scroller: HTMLElement | null, gesture: Gesture): void {
    this.stop(e);
    try {
      scroller?.setPointerCapture(e.pointerId);
    } catch {
      // The pointer is already gone.
    }
    this.gesture = gesture;
  }

  private move(e: PointerEvent): void {
    const g = this.gesture;
    if (!g || g.pointerId !== e.pointerId) return;
    this.stop(e);
    const doc = g.base;
    const page = doc.page;
    const p = this.host.point(e);
    if (g.kind === `add`) {
      g.current = p;
      this.host.redrawUi();
      return;
    }
    const layout = doc.layout;
    if (!layout || layout.type !== `free`) return;
    const shape = (layout.zones ?? [])[g.index]?.shape ?? `rect`;
    let box: Box;
    if (g.kind === `move`) {
      if (!g.moved && Math.hypot(p[0] - g.start[0], p[1] - g.start[1]) * this.host.zoom() < 3) return;
      box = moveBox(g.box, p[0] - g.start[0], p[1] - g.start[1], page);
    } else {
      box = resizeBox(g.box, g.handle, p, Math.max(20, 0.03 * Math.min(page.width, page.height)), page);
    }
    g.moved = true;
    const next = setFreeZone(doc, g.index, boxToZone(box, page, shape));
    if (next) this.host.preview(next);
    this.host.redrawUi();
  }

  private up(e: PointerEvent): void {
    const g = this.gesture;
    if (!g || g.pointerId !== e.pointerId) return;
    this.stop(e);
    this.gesture = null;
    try {
      this.host.scroller()?.releasePointerCapture(e.pointerId);
    } catch {
      // Nothing to release.
    }
    if (g.kind === `add`) {
      this.adding = false;
      const layout = g.base.layout;
      const box = tracedBox(g.start, this.host.point(e), g.base.page);
      if (box && layout && layout.type === `free`) {
        const zone: FreeZone = boxToZone(box, g.base.page, layout.zoneShape ?? `rect`);
        const next = addFreeZone(g.base, zone);
        if (next) {
          this.selected = (layout.zones ?? []).length;
          this.host.commit(g.base, next);
        }
      }
      this.host.redrawUi();
      this.host.changed();
      return;
    }
    if (g.moved) {
      // The document that is shown is the one of the last move: it becomes the change.
      const shown = this.host.doc();
      this.host.commit(g.base, shown);
    }
    this.host.redrawUi();
  }

  private cancelGesture(e: PointerEvent): void {
    const g = this.gesture;
    if (!g || g.pointerId !== e.pointerId) return;
    this.gesture = null;
    this.adding = false;
    if (g.kind !== `add` && g.moved) this.host.preview(g.base);
    this.host.redrawUi();
    this.host.changed();
  }

  // Keys: Delete removes the selected zone; Escape stops the tracing, or lets go of the zone. Returns after keeping the key to itself.
  private key(e: KeyboardEvent): void {
    if (!this.host.active()) return;
    const target = e.target as HTMLElement;
    if (target.instanceOf(HTMLInputElement) || target.instanceOf(HTMLTextAreaElement) || target.instanceOf(HTMLSelectElement)) return;
    const key = e.key.toLowerCase();
    if (key === `escape` && (this.adding || this.selected !== null)) {
      this.adding = false;
      this.selected = null;
      this.gesture = null;
      this.stop(e);
      this.host.redrawUi();
      this.host.changed();
    } else if ((key === `delete` || key === `backspace`) && this.selected !== null) {
      const doc = this.host.doc();
      const next = removeFreeZone(doc, this.selected);
      this.selected = null;
      this.stop(e);
      if (next) this.host.commit(doc, next);
      this.host.redrawUi();
      this.host.changed();
    }
  }

  // Draws what the editor shows over the page: the outline and the handles of the selected zone, and the zone that is being traced.
  draw(ui: SVGElement | null): void {
    if (!ui || !this.host.active()) return;
    const zoom = this.host.zoom();
    const doc = this.host.doc();
    const boxes = this.boxes();
    if (this.selected !== null && this.selected >= boxes.length) this.selected = null;
    const outline = (box: Box, shape: `rect` | `ellipse`, cls: string): void => {
      if (shape === `ellipse`) svgEl(`ellipse`, { class: cls, cx: box.x + box.w / 2, cy: box.y + box.h / 2, rx: box.w / 2, ry: box.h / 2, "pointer-events": `none` }, ui);
      else svgEl(`rect`, { class: cls, x: box.x, y: box.y, width: box.w, height: box.h, "pointer-events": `none` }, ui);
    };
    const g = this.gesture;
    if (g && g.kind === `add`) {
      const box = tracedBox(g.start, g.current, doc.page);
      const layout = doc.layout;
      if (box) outline(box, layout && layout.type === `free` ? layout.zoneShape ?? `rect` : `rect`, `sketchnote-zone-trace`);
      return;
    }
    if (this.selected === null) return;
    const box = boxes[this.selected];
    const shape = doc.layout && doc.layout.type === `free` ? (doc.layout.zones ?? [])[this.selected]?.shape ?? `rect` : `rect`;
    outline(box, shape, `sketchnote-zone-selected`);
    const size = 8 / zoom;
    for (const h of ZONE_HANDLES) {
      const [x, y] = handlePoint(box, h);
      svgEl(`rect`, { class: `sketchnote-zone-handle`, x: x - size / 2, y: y - size / 2, width: size, height: size, "stroke-width": 1 / zoom, "pointer-events": `none` }, ui);
    }
  }
}
