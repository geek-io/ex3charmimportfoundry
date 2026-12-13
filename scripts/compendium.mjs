/**
 * Writes imported Charms into an Item compendium, organised as
 *   Book > Category (e.g. "Defensive", "Archery") > Charms (alphabetical)
 * or, when one import holds Charms for several Exalt types,
 *   Book > Exalt type > Category > Charms.
 * Spells always go to Book > Sorcery | Necromancy > Circle > Spells.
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
const escapeRE = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Turns Charm names in description HTML into content links (@UUID[...]{Name}), longest names first,
 * only in text outside tags, existing links and the italic flavor text. Each Charm is linked once.
 */
export function linkCharmNames(html, candidates) {
  const names = [...candidates].filter(c => c.name.length >= 6).sort((a, b) => b.name.length - a.name.length);
  if (!names.length || !html) return html;
  const linked = new Set();
  // Split into tags, existing links and text; skip text inside <em> (flavor) and <strong> (tags / key names).
  const parts = html.split(/(<[^>]+>|@UUID\[[^\]]*\]\{[^}]*\})/);
  let skipDepth = 0;
  for (let p = 0; p < parts.length; p++) {
    const part = parts[p];
    if (!part) continue;
    if (part.startsWith("<")) {
      if (/^<(em|strong)\b/i.test(part)) skipDepth++;
      else if (/^<\/(em|strong)>/i.test(part)) skipDepth = Math.max(0, skipDepth - 1);
      continue;
    }
    if (part.startsWith("@UUID") || skipDepth) continue;
    let text = part;
    const tokens = [];
    for (const c of names) {
      if (linked.has(c.id)) continue;
      const shown = c.name.replace(/&/g, "&amp;");
      const re = new RegExp(`(?<![\\w’'])${escapeRE(shown).replace(/[’']/g, "[’']")}(?![\\w’'])`);
      const m = text.match(re);
      if (!m) continue;
      const token = `§§LINK${tokens.length}§§`;
      tokens.push(`@UUID[Compendium.${c.pack}.Item.${c.id}]{${m[0]}}`);
      text = text.slice(0, m.index) + token + text.slice(m.index + m[0].length);
      linked.add(c.id);
    }
    parts[p] = text.replace(/§§LINK(\d+)§§/g, (_, n) => tokens[Number(n)]);
  }
  return parts.join("");
}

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
  const isSpell = d => d.type === "spell";
  // Each spell school counts as a type next to the Exalt types, so a mixed book is split up.
  const typeKey = d => isSpell(d) ? d.flags[MODULE_ID].group : d.system.charmtype;
  const types = new Set(itemsData.map(typeKey));
  const multiType = types.size > 1;
  const typeLabels = CONFIG.exaltedthird?.exaltCharmTypes ?? {};

  const index = await pack.getIndex({ fields: ["folder", "type", `flags.${MODULE_ID}.book`] });

  const toCreate = [];
  const toUpdate = [];
  let skipped = 0;
  for (const data of itemsData) {
    // Book > [Exalt type, when the import mixes types] > [Ability / "Evocations"] > Category (max 4 levels).
    let parent = bookFolder.id;
    const typeLabel = isSpell(data) ? data.flags[MODULE_ID].group : game.i18n.localize(typeLabels[data.system.charmtype] ?? data.system.charmtype);
    if (multiType || isSpell(data)) parent = (await ensureFolder(pack, typeLabel, parent, cache)).id;
    const group = data.flags[MODULE_ID].group;
    if (group && group !== typeLabel) parent = (await ensureFolder(pack, group, parent, cache)).id;
    const category = data.flags[MODULE_ID].category || "General";
    const folder = category === group && parent !== bookFolder.id ? { id: parent } : await ensureFolder(pack, category, parent, cache);
    data.folder = folder.id;
    data.flags[MODULE_ID].book = book;

    const existing = index.find(e => e.type === data.type && normName(e.name) === normName(data.name)
      && (e.flags?.[MODULE_ID]?.book === book));
    if (existing) {
      if (!overwrite) { skipped++; continue; }
      const { type, ...rest } = data;
      toUpdate.push({ _id: existing._id, ...rest });
    } else {
      toCreate.push(data);
    }
  }

  onProgress(`Creating ${toCreate.length} and updating ${toUpdate.length} Charms and spells…`);
  const ItemCls = Item.implementation;
  const created = toCreate.length ? await ItemCls.createDocuments(toCreate, { pack: pack.collection }) : [];
  // recursive:false replaces each document's system data wholesale, so triggers from an earlier import do not linger.
  const updates = toUpdate;
  const updated = updates.length ? await ItemCls.updateDocuments(updates, { pack: pack.collection, diff: false, recursive: false }) : [];

  // Link prerequisites into the Prerequisite Charms box. Charms from this book win; Charms of the same
  // type imported from other books fill the gaps (e.g. a supplement building on a core-book Charm).
  onProgress("Linking prerequisite Charms…");
  const all = [...await pack.getDocuments({ type: "charm" }), ...await pack.getDocuments({ type: "spell" })];
  // Spells link to other spells (sorcery and necromancy alike); Charms to Charms of their own type.
  const linkType = i => i.type === "spell" ? "spell" : i.system.charmtype;
  const byName = new Map();
  for (const i of [...all].sort((a, b) => (a.getFlag(MODULE_ID, "book") === book) - (b.getFlag(MODULE_ID, "book") === book))) {
    byName.set(`${linkType(i)}|${i.name.toLowerCase()}`, { id: i.id, name: i.name, pack: pack.collection, charmtype: linkType(i) });
  }
  const candidates = [...byName.values()];
  const linkUpdates = [];
  for (const doc of [...created, ...updated].filter(Boolean)) {
    const update = { _id: doc.id };
    const sameType = candidates.filter(c => c.id !== doc.id && c.charmtype === linkType(doc));
    const text = doc.system.prerequisites;
    if (text) {
      const { links, remaining } = resolvePrerequisites(text, sameType);
      if (links.length) Object.assign(update, { "system.charmprerequisites": links, "system.prerequisites": remaining });
    }
    // Charm names mentioned in the description become links to those Charms.
    const description = linkCharmNames(doc.system.description ?? "", sameType);
    if (description !== doc.system.description) update["system.description"] = description;
    if (Object.keys(update).length > 1) linkUpdates.push(update);
  }
  if (linkUpdates.length) await ItemCls.updateDocuments(linkUpdates, { pack: pack.collection });

  return { created: created.length, updated: updated.length, skipped, linked: linkUpdates.length };
}
