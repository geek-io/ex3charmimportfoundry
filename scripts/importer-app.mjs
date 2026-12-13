import { readPdf, bookNameFrom } from "./pdf-text.mjs";
import { buildLines } from "./layout.mjs";
import { parseCharms } from "./charm-parser.mjs";
import { buildCharmData, detectDocumentType, MODULE_ID } from "./charm-builder.mjs";
import { itemPacks, getOrCreatePack, importCharms, DEFAULT_PACK_LABEL } from "./compendium.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export class CharmImporterApp extends HandlebarsApplicationMixin(ApplicationV2) {
  constructor(options = {}) {
    super(options);
    this.ci = {
      fileName: "",
      bytes: null,
      book: "",
      charmType: "auto",
      pages: "",
      packId: game.settings.get(MODULE_ID, "lastPack") || "",
      newPackLabel: DEFAULT_PACK_LABEL,
      automate: game.settings.get(MODULE_ID, "automate"),
      overwrite: true,
      busy: false,
      status: "",
      charms: [],
      warnings: [],
      expanded: null
    };
  }

  static DEFAULT_OPTIONS = {
    id: "ex3-charm-importer",
    tag: "form",
    classes: ["ex3-charm-importer"],
    window: { title: "EX3CI.Title", icon: "fa-solid fa-file-import", resizable: true },
    position: { width: 860, height: 760 },
    form: { handler: CharmImporterApp.#onSubmit, submitOnChange: true, closeOnSubmit: false },
    actions: {
      scan: CharmImporterApp.#onScan,
      import: CharmImporterApp.#onImport,
      toggleAll: CharmImporterApp.#onToggleAll,
      expand: CharmImporterApp.#onExpand
    }
  };

  static PARTS = {
    form: { template: `modules/${MODULE_ID}/templates/importer.hbs`, scrollable: [".ex3ci-results"] }
  };

  async _prepareContext() {
    const typeLabels = CONFIG.exaltedthird?.exaltCharmTypes ?? {};
    const charmTypes = { auto: game.i18n.localize("EX3CI.AutoDetect") };
    for (const [k, v] of Object.entries(typeLabels)) charmTypes[k] = game.i18n.localize(v);
    const packs = { "": game.i18n.format("EX3CI.NewPack", { label: this.ci.newPackLabel }) };
    for (const p of itemPacks()) packs[p.collection] = p.metadata.label;
    const selectedCount = this.ci.charms.filter(c => c.selected).length;
    return {
      ...this.ci,
      charmTypes,
      packs,
      hasCharms: this.ci.charms.length > 0,
      selectedCount,
      automatedCount: this.ci.charms.filter(c => c.selected && c.data.flags[MODULE_ID].automation.length).length,
      rows: this.ci.charms.map((c, i) => ({
        index: i,
        selected: c.selected,
        name: c.data.name,
        section: c.parsed.section,
        category: c.data.flags[MODULE_ID].category,
        type: c.data.type === "spell" ? c.data.flags[MODULE_ID].group : game.i18n.localize(typeLabels[c.data.system.charmtype] ?? c.data.system.charmtype),
        cost: c.parsed.cost,
        mins: c.parsed.mins,
        charmType: c.data.type === "spell" ? game.i18n.localize("EX3CI.Spell") : c.parsed.type,
        duration: c.parsed.duration,
        page: c.parsed.pageLabel,
        triggers: c.data.flags[MODULE_ID].automation,
        triggerCount: c.data.flags[MODULE_ID].automation.length,
        expanded: this.ci.expanded === i,
        description: c.data.system.description
      }))
    };
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    const input = this.element.querySelector("input[name=pdfFile]");
    input?.addEventListener("change", async ev => {
      const file = ev.target.files?.[0];
      if (!file) return;
      this.ci.fileName = file.name;
      this.ci.bytes = await file.arrayBuffer();
      this.ci.charms = [];
      if (!this.ci.book) this.ci.book = bookNameFrom("", file.name);
      this.ci.bookFromFile = true;
      this.render();
    });
    this.element.querySelectorAll("input[data-row]").forEach(cb => cb.addEventListener("change", ev => {
      ev.stopPropagation();
      const row = this.ci.charms[Number(ev.currentTarget.dataset.row)];
      if (row) row.selected = ev.currentTarget.checked;
      this.render();
    }));
  }

  static async #onSubmit(event, form, formData) {
    const d = formData.object;
    for (const key of ["book", "charmType", "pages", "packId", "newPackLabel"]) if (key in d) this.ci[key] = d[key];
    for (const key of ["automate", "overwrite"]) if (key in d) this.ci[key] = !!d[key];
    if (event?.target?.name === "book") this.ci.bookFromFile = false;
    if (event?.target?.name === "charmType" || event?.target?.name === "automate" || event?.target?.name === "book") this.#rebuild();
    if (event?.target?.name === "automate") game.settings.set(MODULE_ID, "automate", this.ci.automate);
    if (["charmType", "automate", "packId"].includes(event?.target?.name)) this.render();
  }

  /** Rebuilds item data after the Charm type / automation options change. */
  #rebuild() {
    const typeLabels = Object.fromEntries(Object.entries(CONFIG.exaltedthird?.exaltCharmTypes ?? {}).map(([k, v]) => [k, game.i18n.localize(v)]));
    for (const c of this.ci.charms) {
      c.data = buildCharmData(c.parsed, { book: this.ci.book, charmType: this.ci.charmType, automate: this.ci.automate, typeLabels, defaultType: this.ci.documentType ?? "other" });
    }
  }

  static async #onScan() {
    if (!this.ci.bytes) return ui.notifications.warn(game.i18n.localize("EX3CI.NoFile"));
    this.ci.busy = true;
    this.ci.status = game.i18n.localize("EX3CI.Reading");
    this.render();
    try {
      const { pages, title } = await readPdf(this.ci.bytes.slice(0), {
        pages: this.ci.pages,
        onProgress: (i, n, page) => {
          const el = this.element?.querySelector(".ex3ci-status");
          if (el) el.textContent = game.i18n.format("EX3CI.ReadingPage", { page, i, n });
        }
      });
      if (this.ci.bookFromFile || !this.ci.book) {
        this.ci.book = bookNameFrom(title, this.ci.fileName);
        this.ci.bookFromFile = false;
      }
      const layout = buildLines(pages);
      const result = parseCharms(layout);
      this.ci.warnings = result.warnings;
      const labels = Object.fromEntries(Object.entries(CONFIG.exaltedthird?.exaltCharmTypes ?? {}).map(([k, v]) => [k, game.i18n.localize(v)]));
      this.ci.documentType = detectDocumentType(`${this.ci.book} ${result.documentText}`, labels);
      this.ci.charms = result.charms.map(parsed => ({ parsed, selected: true, data: null }));
      this.#rebuild();
      const textChars = pages.reduce((n, p) => n + p.items.reduce((m, i) => m + i.str.trim().length, 0), 0);
      if (!textChars) this.ci.warnings.push(game.i18n.localize("EX3CI.NoText"));
      this.ci.status = game.i18n.format("EX3CI.Found", { count: this.ci.charms.length, pages: pages.length });
    } catch (err) {
      console.error(`${MODULE_ID} |`, err);
      this.ci.status = "";
      ui.notifications.error(game.i18n.format("EX3CI.ReadError", { error: err.message }));
    } finally {
      this.ci.busy = false;
      this.render();
    }
  }

  static #onToggleAll() {
    const all = this.ci.charms.every(c => c.selected);
    for (const c of this.ci.charms) c.selected = !all;
    this.render();
  }

  static #onExpand(event, target) {
    const i = Number(target.dataset.index);
    this.ci.expanded = this.ci.expanded === i ? null : i;
    this.render();
  }

  static async #onImport() {
    const chosen = this.ci.charms.filter(c => c.selected);
    if (!chosen.length) return ui.notifications.warn(game.i18n.localize("EX3CI.NothingSelected"));
    if (!game.user.isGM) return ui.notifications.error(game.i18n.localize("EX3CI.GMOnly"));
    if (!this.ci.book.trim()) return ui.notifications.warn(game.i18n.localize("EX3CI.NeedBook"));
    this.ci.busy = true;
    this.ci.status = game.i18n.localize("EX3CI.Importing");
    this.render();
    try {
      this.#rebuild();
      const pack = await getOrCreatePack(this.ci.packId, this.ci.newPackLabel || DEFAULT_PACK_LABEL);
      this.ci.packId = pack.collection;
      await game.settings.set(MODULE_ID, "lastPack", pack.collection);
      const data = chosen.map(c => foundry.utils.deepClone(c.data));
      const res = await importCharms(data, {
        pack, book: this.ci.book.trim(), overwrite: this.ci.overwrite,
        onProgress: msg => { const el = this.element?.querySelector(".ex3ci-status"); if (el) el.textContent = msg; }
      });
      this.ci.status = game.i18n.format("EX3CI.Done", { ...res, pack: pack.metadata.label });
      ui.notifications.info(this.ci.status);
      pack.render(true);
    } catch (err) {
      console.error(`${MODULE_ID} |`, err);
      ui.notifications.error(game.i18n.format("EX3CI.ImportError", { error: err.message }));
      this.ci.status = "";
    } finally {
      this.ci.busy = false;
      this.render();
    }
  }
}
