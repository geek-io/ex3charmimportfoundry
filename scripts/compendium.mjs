/**
 * Writes imported Charms into an Item compendium, organised as
 *   Book > Category (e.g. "Defensive", "Archery") > Charms (alphabetical)
 * or, when one import holds Charms for several Exalt types,
 *   Book > Exalt type > Category > Charms.
 */
import { MODULE_ID } from "./charm-builder.mjs";

export const DEFAULT_PACK_NAME = "ex3-imported-charms";
export const DEFAULT_PACK_LABEL = "Ex3 Imported Charms";

function CompendiumCollection() {
  return foundry.documents?.collections?.CompendiumCollection ?? globalThis.CompendiumCollection;
}

/** World Item compendiums that can receive Charms. */
export function itemPacks() {
  return game.packs.filter(p => p.documentName === "Item" && p.metadata.packageType === "world");
}

export async function getOrCreatePack(collectionId, label = DEFAULT_PACK_LABEL) {
  let pack = collectionId ? game.packs.get(collectionId) : null;
  if (!pack) {
    const name = DEFAULT_PACK_NAME;
    pack = game.packs.get(`world.${name}`);
    if (!pack) {
      pack = await CompendiumCollection().createCompendium({ label, name, type: "Item", package: "world" });
    }
  }
  if (pack.locked) await pack.configure({ locked: false });
  return pack;
}

async function ensureFolder(pack, name, parentId, cache) {
  const key = `${parentId ?? ""}::${name}`;
  if (cache.has(key)) return cache.get(key);
  let folder = pack.folders.find(f => f.name === name && (f.folder?.id ?? f.folder ?? null) === (parentId ?? null));
  if (!folder) {
    folder = await Folder.implementation.create({ name, type: "Item", folder: parentId ?? null, sorting: "a" }, { pack: pack.collection });
  }
  cache.set(key, folder);
  return folder;
}

function normName(s) {
  return String(s ?? "").toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, " ").trim();
}

/**
 * Links "Prerequisite Charms" text to Charm documents in the pack.
 * Names are matched longest-first, so "Honest Face, Wicked Grin" is not split on its comma.
 */
export function resolvePrerequisites(text, candidates) {
  const links = [];
  let rest = ` ${text ?? ""} `;
  const sorted = [...candidates].sort((a, b) => b.name.length - a.name.length);
  for (const c of sorted) {
    const escaped = c.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/['’]/g, "['’]");
    const re = new RegExp(`(^|[\\s,;])${escaped}(\\s*\\(x(\\d+)\\))?(?=$|[\\s,;.])`, "i");
    const m = rest.match(re);
    if (!m) continue;
    links.push({ id: c.id, name: c.name, pack: c.pack, count: m[3] ? parseInt(m[3]) : 1 });
    rest = rest.replace(re, "$1");
  }
  const remaining = rest.replace(/\s*,\s*(,\s*)+/g, ", ").replace(/^[\s,;]+|[\s,;]+$/g, "").replace(/\b(and|or)\s*$/i, "").trim();
  return { links, remaining };
}

/**
 * @param {object[]} itemsData  from buildCharmData
 * @param {object} options { pack, book, overwrite, onProgress }
 */
export async function importCharms(itemsData, { pack, book, overwrite = true, onProgress = () => {} } = {}) {
  const cache = new Map();
  const bookFolder = await ensureFolder(pack, book || "Unknown Book", null, cache);
  const types = new Set(itemsData.map(d => d.system.charmtype));
  const multiType = types.size > 1;
  const typeLabels = CONFIG.exaltedthird?.exaltCharmTypes ?? {};

  const index = await pack.getIndex({ fields: ["folder", "type", `flags.${MODULE_ID}.book`] });

  const toCreate = [];
  const toUpdate = [];
  let skipped = 0;
  for (const data of itemsData) {
    // Book > [Exalt type, when the import mixes types] > [Ability / "Evocations"] > Category (max 4 levels).
    let parent = bookFolder.id;
    const typeLabel = game.i18n.localize(typeLabels[data.system.charmtype] ?? data.system.charmtype);
    if (multiType) parent = (await ensureFolder(pack, typeLabel, parent, cache)).id;
    const group = data.flags[MODULE_ID].group;
    if (group && group !== typeLabel) parent = (await ensureFolder(pack, group, parent, cache)).id;
    const category = data.flags[MODULE_ID].category || "General";
    const folder = category === group && parent !== bookFolder.id ? { id: parent } : await ensureFolder(pack, category, parent, cache);
    data.folder = folder.id;
    data.flags[MODULE_ID].book = book;

    const existing = index.find(e => e.type === "charm" && normName(e.name) === normName(data.name)
      && (e.flags?.[MODULE_ID]?.book === book));
    if (existing) {
      if (!overwrite) { skipped++; continue; }
      const { type, ...rest } = data;
      toUpdate.push({ _id: existing._id, ...rest });
    } else {
      toCreate.push(data);
    }
  }

  onProgress(`Creating ${toCreate.length} and updating ${toUpdate.length} Charms…`);
  const ItemCls = Item.implementation;
  const created = toCreate.length ? await ItemCls.createDocuments(toCreate, { pack: pack.collection }) : [];
  // recursive:false replaces each document's system data wholesale, so triggers from an earlier import do not linger.
  const updates = toUpdate;
  const updated = updates.length ? await ItemCls.updateDocuments(updates, { pack: pack.collection, diff: false, recursive: false }) : [];

  // Link prerequisites into the Prerequisite Charms box. Charms from this book win; Charms of the same
  // type imported from other books fill the gaps (e.g. a supplement building on a core-book Charm).
  onProgress("Linking prerequisite Charms…");
  const all = await pack.getDocuments({ type: "charm" });
  const byName = new Map();
  for (const i of [...all].sort((a, b) => (a.getFlag(MODULE_ID, "book") === book) - (b.getFlag(MODULE_ID, "book") === book))) {
    byName.set(`${i.system.charmtype}|${i.name.toLowerCase()}`, { id: i.id, name: i.name, pack: pack.collection, charmtype: i.system.charmtype });
  }
  const candidates = [...byName.values()];
  const linkUpdates = [];
  for (const doc of [...created, ...updated].filter(Boolean)) {
    const text = doc.system.prerequisites;
    if (!text) continue;
    const { links, remaining } = resolvePrerequisites(text, candidates.filter(c => c.id !== doc.id && c.charmtype === doc.system.charmtype));
    if (!links.length) continue;
    linkUpdates.push({ _id: doc.id, "system.charmprerequisites": links, "system.prerequisites": remaining });
  }
  if (linkUpdates.length) await ItemCls.updateDocuments(linkUpdates, { pack: pack.collection });

  return { created: created.length, updated: updated.length, skipped, linked: linkUpdates.length };
}
