// The window that sets up the page: format, orientation, size, background style, background colour and default ink.
import { App, Modal, Notice, Setting } from "obsidian";
import { ConfirmModal } from "./confirm-modal";
import { MAX_PAGE_SIZE, MIN_PAGE_SIZE, PageSettings, Pattern } from "./file-format";
import { t } from "./i18n";
import { isPathDirection, isPathShape, PATH_DIRECTIONS, PATH_SHAPES, PathDirection, PathShape } from "./path-route";
import { defaultLayout, hasPerColumn, hasTitleOption, LAYOUT_LIMITS, LAYOUT_TYPES, LayoutSettings, LayoutType, normalizeLayout, PER_COLUMN_LIMITS, ROW_LIMITS } from "./layout";
import { addColorSwatch } from "./color-modal";
import { changeBackground, changeInk, changeOrientation, changePalette, changePreset, changeSize, changeStyle, detectPreset, PresetId } from "./page-settings";
import { MAX_PALETTE, MIN_PALETTE } from "./color";
import { NameModal } from "./name-modal";
import { addPalette, allPalettes, matchPalette, PaletteEntry, PaletteStore, removePalette, updatePalette } from "./palettes";

// What the window needs to keep the palettes of the user in the settings of the plugin.
export interface PaletteAccess {
  get(): PaletteStore;
  set(store: PaletteStore): void;
}

export class PageModal extends Modal {
  private page: PageSettings;
  private layout: LayoutSettings | null;
  private readonly onChange: (page: PageSettings, layout: LayoutSettings | null) => void;
  private readonly losesWork: (page: PageSettings, layout: LayoutSettings | null) => boolean;
  private readonly palettes: PaletteAccess | null;
  // The palette that the colours of the page come from (null: colours of the user that are not kept under a name).
  private paletteId: string | null = null;

  // Creates the window with the current page settings and structure, a function called after each change, and a function that tells whether a change
  // would replace a structure that the user has edited (then the window asks first).
  constructor(
    app: App,
    page: PageSettings,
    layout: LayoutSettings | null,
    onChange: (page: PageSettings, layout: LayoutSettings | null) => void,
    losesWork: (page: PageSettings, layout: LayoutSettings | null) => boolean,
    palettes: PaletteAccess | null = null,
  ) {
    super(app);
    this.palettes = palettes;
    this.paletteId = palettes ? matchPalette(page.palette, palettes.get())?.id ?? null : null;
    this.page = page;
    this.layout = layout;
    this.onChange = onChange;
    this.losesWork = losesWork;
  }

  // Draws the window when it opens.
  onOpen(): void {
    this.modalEl.addClass(`sketchnote-page-modal`);
    this.build();
  }

  // Empties the window when it closes.
  onClose(): void {
    this.contentEl.empty();
  }

  // Stores a new version of the page, tells the view and draws the window again so that every field shows the new values.
  private apply(page: PageSettings, layout: LayoutSettings | null = this.layout): void {
    if (this.losesWork(page, layout)) {
      new ConfirmModal(
        this.app,
        t(`Remplacer la structure ?`),
        t(`Vous avez modifié ce que la structure avait dessiné (séparations, flèches ou liens). Ce changement la redessine et ces modifications sont perdues. Le bouton Annuler de la barre du bas permet de les retrouver.`),
        () => this.commitChange(page, layout),
        () => this.build(),
      ).open();
      return;
    }
    this.commitChange(page, layout);
  }

  // Applies a change: stores it, tells the view and draws the window again so that every field shows the new values.
  private commitChange(page: PageSettings, layout: LayoutSettings | null, rebuild = true): void {
    this.page = page;
    this.layout = layout;
    this.onChange(page, layout);
    if (rebuild) this.build();
  }

  // Builds every field of the window.
  private build(): void {
    const el = this.contentEl;
    el.empty();
    this.setTitle(t(`Réglages de la page`));
    const preset = detectPreset(this.page);

    new Setting(el)
      .setName(t(`Format`))
      .addDropdown((d) => {
        const labels: Record<PresetId, string> = { a5: `A5`, a4: `A4`, a3: `A3`, wide: `16/9`, square: t(`Carré`), custom: t(`Libre`) };
        for (const id of Object.keys(labels) as PresetId[]) d.addOption(id, labels[id]);
        d.setValue(preset).onChange((v) => this.apply(changePreset(this.page, v as PresetId)));
      });

    new Setting(el)
      .setName(t(`Orientation`))
      .addDropdown((d) => {
        d.addOption(`portrait`, t(`Portrait`)).addOption(`landscape`, t(`Paysage`));
        d.setValue(this.page.orientation).onChange((v) => this.apply(changeOrientation(this.page, v === `landscape` ? `landscape` : `portrait`)));
      });

    new Setting(el)
      .setName(t(`Dimensions`))
      .setDesc(t(`En pixels, entre {0} et {1}. Une dimension modifiée à la main passe le format en libre.`, MIN_PAGE_SIZE, MAX_PAGE_SIZE))
      .addText((x) => this.sizeField(x.inputEl, `width`))
      .addText((x) => this.sizeField(x.inputEl, `height`));

    new Setting(el)
      .setName(t(`Fond`))
      .addDropdown((d) => {
        const styles: [Pattern, string][] = [
          [`blank`, t(`Blanc`)],
          [`lines`, t(`Lignes`)],
          [`grid`, t(`Quadrillage`)],
          [`dots`, t(`Points`)],
          [`craft`, t(`Papier craft`)],
          [`chalkboard`, t(`Tableau noir`)],
        ];
        for (const [id, label] of styles) d.addOption(id, label);
        d.setValue(this.page.pattern).onChange((v) => this.apply(changeStyle(this.page, v as Pattern)));
      });

    const background = new Setting(el).setName(t(`Couleur du fond`));
    addColorSwatch(background.controlEl, this.app, this.page.background, t(`Couleur du fond`), (v) => this.apply(changeBackground(this.page, v)));

    const ink = new Setting(el)
      .setName(t(`Couleur du trait par défaut`))
      .setDesc(t(`Couleur proposée pour écrire et dessiner. Sur le tableau noir, elle passe au blanc.`));
    addColorSwatch(ink.controlEl, this.app, this.page.ink, t(`Couleur du trait par défaut`), (v) => this.apply(changeInk(this.page, v)));

    this.buildPaletteFields(el);
    this.buildLayoutFields(el);
    this.compact(el);
  }

  // Makes the window shorter so that every field is seen without scrolling: the explanation under the name of a field becomes its tooltip.
  private compact(el: HTMLElement): void {
    for (const item of Array.from(el.querySelectorAll<HTMLElement>(`.setting-item`))) {
      const desc = item.querySelector<HTMLElement>(`.setting-item-description`);
      const name = item.querySelector<HTMLElement>(`.setting-item-name`);
      if (!desc) continue;
      const text = desc.textContent ?? ``;
      desc.remove();
      if (text !== `` && name) {
        name.setAttribute(`title`, text);
        item.setAttribute(`title`, text);
      }
    }
  }

  // Builds the palette of the page: a list of palettes (the eight that are ready to use and the ones of the user), then its 3 to 8 colours, offered first in the colour window. A colour
  // picked in the window does not draw the window again, so that the picker stays open while the colour is chosen.
  private buildPaletteFields(el: HTMLElement): void {
    const store = this.palettes?.get() ?? null;
    const setting = new Setting(el)
      .setName(t(`Couleurs de la palette`))
      .setDesc(t(`De 3 à 8 couleurs proposées en premier dans la fenêtre des couleurs. Elles sont copiées dans chaque nouveau dessin.`));
    this.page.palette.forEach((color, i) => {
      addColorSwatch(setting.controlEl, this.app, color, t(`Autre couleur`), (v) => {
        const next = this.page.palette.map((x, j) => (j === i ? v : x));
        this.commitChange(changePalette(this.page, next), this.layout, false);
      });
    });
    if (this.page.palette.length < MAX_PALETTE) {
      setting.addExtraButton((b) => b.setIcon(`plus`).setTooltip(t(`Ajouter une couleur`)).onClick(() => this.commitChange(changePalette(this.page, [...this.page.palette, this.page.ink]), this.layout)));
    }
    if (this.page.palette.length > MIN_PALETTE) {
      setting.addExtraButton((b) => b.setIcon(`minus`).setTooltip(t(`Retirer la dernière couleur`)).onClick(() => this.commitChange(changePalette(this.page, this.page.palette.slice(0, -1)), this.layout)));
    }
    if (store && this.palettes) this.buildPaletteActions(el, store, this.palettes);
  }

  // Builds the buttons that keep the colours of the page as a palette: save (in the palette that was chosen, or under a new name), save under a new name, delete (a palette of the user)
  // or put back (a palette that is ready to use and was changed).
  private buildPaletteActions(el: HTMLElement, store: PaletteStore, access: PaletteAccess): void {
    const entries = allPalettes(store);
    const current: PaletteEntry | null = this.paletteId ? entries.find((p) => p.id === this.paletteId) ?? null : null;
    const row = new Setting(el).setName(t(`Sauvegarder - charger les palettes de couleur`));
    // Loading: the list of the palettes (the eight that are ready to use and the ones of the user); choosing one replaces the colours of the page.
    row.addDropdown((d) => {
      d.addOption(`none`, t(`Couleurs personnelles`));
      for (const p of entries) d.addOption(p.id, p.edited ? `${p.name} *` : p.name);
      d.setValue(current ? current.id : `none`).onChange((v) => {
        const found = entries.find((p) => p.id === v) ?? null;
        this.paletteId = found ? found.id : null;
        if (found) this.commitChange(changePalette(this.page, found.colors), this.layout);
        else this.build();
      });
    });
    const askName = (proposed: string): void => {
      new NameModal(this.app, t(`Nouvelle palette`), t(`Nom de la palette`), proposed, (name) => {
        const added = addPalette(access.get(), name, this.page.palette);
        if (!added) {
          new Notice(t(`La palette n'a pas pu être enregistrée : le nom est vide ou il y a déjà vingt palettes.`));
          return;
        }
        access.set(added.store);
        this.paletteId = added.id;
        this.build();
      }).open();
    };
    if (current) {
      row.addExtraButton((b) =>
        b.setIcon(`save`).setTooltip(t(`Enregistrer dans la palette {0}`, current.name)).onClick(() => {
          const next = updatePalette(access.get(), current.id, this.page.palette);
          if (next) access.set(next);
          this.build();
        }),
      );
    }
    row.addExtraButton((b) => b.setIcon(`copy-plus`).setTooltip(t(`Enregistrer sous un nouveau nom`)).onClick(() => askName(``)));
    if (current && !current.preset) {
      row.addExtraButton((b) =>
        b.setIcon(`trash-2`).setTooltip(t(`Supprimer la palette {0}`, current.name)).onClick(() => {
          access.set(removePalette(access.get(), current.id));
          this.paletteId = null;
          this.build();
        }),
      );
    }
    if (current && current.preset && current.edited) {
      row.addExtraButton((b) =>
        b.setIcon(`rotate-ccw`).setTooltip(t(`Rétablir la palette {0} telle qu'elle était`, current.name)).onClick(() => {
          const next = removePalette(access.get(), current.id);
          access.set(next);
          const back = allPalettes(next).find((p) => p.id === current.id);
          if (back) this.commitChange(changePalette(this.page, back.colors), this.layout);
          else this.build();
        }),
      );
    }
  }

  // Builds the fields of the page structure: the type, then the number of columns, items, steps or bubbles (and rows for the modular structure).
  private buildLayoutFields(el: HTMLElement): void {
    new Setting(el)
      .setName(t(`Structure`))
      .setDesc(t(`Dessine les séparations, les flèches et les liens de la structure, et montre en pointillés où placer les contenus pendant l'édition (ces pointillés ne sont jamais imprimés). Changer la structure ou la taille de la page remplace ce qu'elle a dessiné.`))
      .addDropdown((d) => {
        d.addOption(`none`, t(`Aucune`));
        const names: Record<LayoutType, string> = { free: t(`Libre : zones tracées à la main`), linear: `Linear`, radial: `Radial`, vertical: `Vertical`, path: `Path`, modular: `Modular`, skyscraper: `Skyscraper`, popcorn: `Popcorn` };
        for (const type of LAYOUT_TYPES) d.addOption(type, names[type]);
        d.setValue(this.layout ? this.layout.type : `none`).onChange((v) => this.apply(this.page, v === `none` ? null : defaultLayout(v as LayoutType)));
      });
    const layout = this.layout;
    if (layout === null) return;
    const limits = LAYOUT_LIMITS[layout.type];
    const labels: Record<LayoutType, string> = {
      free: ``,
      linear: t(`Nombre de colonnes`),
      radial: t(`Nombre d'éléments autour du centre`),
      vertical: t(`Nombre de flèches`),
      path: t(`Nombre d'étapes`),
      modular: t(`Nombre de colonnes`),
      skyscraper: t(`Nombre de colonnes`),
      popcorn: t(`Nombre de bulles`),
    };
    if (layout.type === `free`) {
      new Setting(el)
        .setName(t(`Forme des nouvelles zones`))
        .setDesc(t(`Pour ajouter une zone, cliquez sur le bouton Tracer une zone de la barre du bas, puis tirez sur la page. Un clic sur une zone la sélectionne : ses poignées la redimensionnent, tirer à l'intérieur la déplace et la touche Suppr la retire. Ce qui est dessiné dans la zone la suit.`))
        .addDropdown((d) => {
          d.addOption(`rect`, t(`Rectangle`));
          d.addOption(`ellipse`, t(`Ellipse`));
          d.setValue(layout.zoneShape ?? `rect`).onChange((v) => {
            if (v === `rect` || v === `ellipse`) this.apply(this.page, normalizeLayout({ ...layout, zoneShape: v }));
          });
        });
      return;
    }
    new Setting(el)
      .setName(labels[layout.type])
      .addSlider((s) => s.setLimits(limits.min, limits.max, 1).setValue(layout.count).setDynamicTooltip().onChange((v) => this.apply(this.page, normalizeLayout({ ...layout, count: v }))));
    if (hasPerColumn(layout.type)) {
      new Setting(el)
        .setName(t(`Nombre de zones par colonne`))
        .addSlider((s) => s.setLimits(PER_COLUMN_LIMITS.min, PER_COLUMN_LIMITS.max, 1).setValue(layout.perColumn).setDynamicTooltip().onChange((v) => this.apply(this.page, normalizeLayout({ ...layout, perColumn: v }))));
    }
    if (hasTitleOption(layout.type)) {
      new Setting(el)
        .setName(t(`Zone de titre`))
        .setDesc(t(`Une zone en haut de la page pour le titre. Sans elle, les autres zones remontent et gardent leur contenu.`))
        .addToggle((toggle) => toggle.setValue(layout.title).onChange((v) => this.apply(this.page, normalizeLayout({ ...layout, title: v }))));
    }
    if (layout.type === `path`) {
      // The route of the arrow: its form, and the side of the page where it starts and the one where it arrives.
      const shapes: Record<PathShape, string> = { snake: t(`Serpent`), zigzag: t(`Zigzag`), steps: t(`Marches`), diagonal: t(`Ligne droite`) };
      const directions: Record<PathDirection, string> = {
        down: t(`De haut en bas`),
        up: t(`De bas en haut`),
        right: t(`De gauche à droite`),
        left: t(`De droite à gauche`),
        "down-right": t(`En diagonale, du haut à gauche vers le bas à droite`),
        "down-left": t(`En diagonale, du haut à droite vers le bas à gauche`),
        "up-right": t(`En diagonale, du bas à gauche vers le haut à droite`),
        "up-left": t(`En diagonale, du bas à droite vers le haut à gauche`),
      };
      new Setting(el)
        .setName(t(`Forme de la flèche`))
        .setDesc(t(`La flèche traverse la page. Les points qui marquent les étapes sont sur la flèche, et la zone de chaque étape est à côté de son point.`))
        .addDropdown((d) => {
          for (const shape of PATH_SHAPES) d.addOption(shape, shapes[shape]);
          d.setValue(layout.shape ?? `snake`).onChange((v) => {
            if (isPathShape(v)) this.apply(this.page, normalizeLayout({ ...layout, shape: v }));
          });
        });
      new Setting(el)
        .setName(t(`Sens de la flèche`))
        .addDropdown((d) => {
          for (const direction of PATH_DIRECTIONS) d.addOption(direction, directions[direction]);
          d.setValue(layout.direction ?? `down`).onChange((v) => {
            if (isPathDirection(v)) this.apply(this.page, normalizeLayout({ ...layout, direction: v }));
          });
        });
    }
    if (layout.type === `modular`) {
      new Setting(el)
        .setName(t(`Nombre de lignes`))
        .addSlider((s) => s.setLimits(ROW_LIMITS.min, ROW_LIMITS.max, 1).setValue(layout.rows).setDynamicTooltip().onChange((v) => this.apply(this.page, normalizeLayout({ ...layout, rows: v }))));
    }
  }

  // Fills a number field with a page dimension and applies the typed value when the field loses focus or Enter is pressed.
  private sizeField(input: HTMLInputElement, side: `width` | `height`): void {
    input.type = `number`;
    input.min = String(MIN_PAGE_SIZE);
    input.max = String(MAX_PAGE_SIZE);
    input.value = String(this.page[side]);
    input.setAttribute(`aria-label`, side === `width` ? t(`Largeur`) : t(`Hauteur`));
    input.addEventListener(`change`, () => {
      const n = Number(input.value);
      if (!Number.isFinite(n)) return this.build();
      this.apply(side === `width` ? changeSize(this.page, n, this.page.height) : changeSize(this.page, this.page.width, n));
    });
  }
}
