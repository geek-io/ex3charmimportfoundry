import { CharmImporterApp } from "./importer-app.mjs";
import { MODULE_ID } from "./charm-builder.mjs";
import { buildTriggers, toFormula } from "./automation.mjs";
import { getOrCreatePack } from "./compendium.mjs";

Hooks.once("init", () => {
  game.settings.register(MODULE_ID, "automate", {
    name: "EX3CI.SettingAutomate", hint: "EX3CI.SettingAutomateHint",
    scope: "world", config: true, type: Boolean, default: true
  });
  game.settings.register(MODULE_ID, "lastPack", { scope: "world", config: false, type: String, default: "" });
});

Hooks.once("ready", async () => {
  const module = game.modules.get(MODULE_ID);
  module.api = { open: () => new CharmImporterApp().render(true), buildTriggers, toFormula };
  if (game.system.id !== "exaltedthird") console.warn(`${MODULE_ID} | Designed for the Exalted Third Edition system.`);
  // Make sure the Charm compendium exists as soon as the module is active.
  if (game.user === game.users.activeGM) {
    try {
      await getOrCreatePack(game.settings.get(MODULE_ID, "lastPack") || null);
    } catch (err) {
      console.error(`${MODULE_ID} | Could not create the Charm compendium`, err);
    }
  }
});

/** Adds "Import Charms from PDF" to the system's existing Template Importer window. */
Hooks.on("renderTemplateImporter", (app, element) => {
  if (!game.user.isGM) return;
  const root = element instanceof HTMLElement ? element : element?.[0];
  if (!root || root.querySelector(".ex3ci-open")) return;
  const wrap = document.createElement("div");
  wrap.className = "ex3ci-open-row mb-2 mt-2";
  const button = document.createElement("button");
  button.type = "button";
  button.className = "ex3ci-open";
  button.innerHTML = `<i class="fa-solid fa-file-pdf"></i> ${game.i18n.localize("EX3CI.Open")}`;
  button.addEventListener("click", ev => {
    ev.preventDefault();
    ev.stopPropagation();
    new CharmImporterApp().render(true);
  });
  wrap.append(button);
  const host = root.querySelector(".exaltedthird") ?? root.querySelector(".window-content") ?? root;
  host.prepend(wrap);
});
