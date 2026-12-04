// A small window that asks a name: a title, a text field that starts with a proposed name, and a button that keeps it (Enter does the same). The name is checked by the caller.
import { App, Modal } from "obsidian";
import { t } from "./i18n";

export class NameModal extends Modal {
  constructor(app: App, private title: string, private label: string, private proposed: string, private onName: (name: string) => void) {
    super(app);
  }

  onOpen(): void {
    this.titleEl.setText(this.title);
    const { contentEl } = this;
    contentEl.empty();
    const input = contentEl.createEl(`input`, { cls: `sketchnote-library-name`, type: `text` });
    input.value = this.proposed;
    input.maxLength = 80;
    input.setAttribute(`aria-label`, this.label);
    const row = contentEl.createDiv({ cls: `modal-button-container` });
    const save = row.createEl(`button`, { cls: `mod-cta`, text: t(`Enregistrer`) });
    const cancel = row.createEl(`button`, { text: t(`Annuler`) });
    const done = (): void => {
      this.close();
      this.onName(input.value);
    };
    save.addEventListener(`click`, done);
    cancel.addEventListener(`click`, () => this.close());
    input.addEventListener(`keydown`, (e) => {
      if (e.key === `Enter`) done();
    });
    window.setTimeout(() => {
      input.focus();
      input.select();
    }, 30);
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
