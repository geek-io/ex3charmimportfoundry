/**
 * Converts a parsed Charm (charm-parser.mjs) into Exalted 3e system Item data,
 * mirroring the field handling of the system's built-in Charm text importer
 * (cost parsing, Mins -> ability/requirement/essence, activatable durations).
 *
 * Pure module: callers pass any Foundry-derived lookups in `options`.
 */
import { buildTriggers } from "./automation.mjs";

export const MODULE_ID = "ex3-charm-importer";

function randomID() {
  if (globalThis.foundry?.utils?.randomID) return foundry.utils.randomID(16);
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  return Array.from({ length: 16 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
}

const ABILITY_KEYS = {
  archery: "archery", athletics: "athletics", awareness: "awareness", brawl: "brawl", bureaucracy: "bureaucracy", craft: "craft",
  dodge: "dodge", integrity: "integrity", investigation: "investigation", larceny: "larceny", linguistics: "linguistics", lore: "lore",
  "martial arts": "martialarts", martialarts: "martialarts", medicine: "medicine", melee: "melee", occult: "occult", performance: "performance",
  presence: "presence", resistance: "resistance", ride: "ride", sail: "sail", socialize: "socialize", stealth: "stealth", survival: "survival",
  thrown: "thrown", war: "war",
  strength: "strength", dexterity: "dexterity", stamina: "stamina", charisma: "charisma", manipulation: "manipulation",
  appearance: "appearance", perception: "perception", intelligence: "intelligence", wits: "wits",
  journeys: "journeys", serenity: "serenity", battles: "battles", secrets: "secrets", endings: "endings"
};

export function titleCase(s) {
  return String(s ?? "").toLowerCase().replace(/(^|[\s(\-/])([a-z])/g, (m, a, b) => a + b.toUpperCase())
    .replace(/\b(Of|The|And|Or|In|On|At|To|A|An|For|With|From)\b/g, (w, _x, offset) => offset === 0 ? w : w.toLowerCase());
}

/** "3m, 1wp (+2i)" -> system cost fields. Parenthetical surcharges stay in costdisplay only. */
export function parseCost(raw) {
  const cost = { motes: 0, commitmotes: 0, initiative: 0, anima: 0, penumbra: 0, limit: 0, willpower: 0, grapplecontrol: 0, aura: "", health: 0, healthtype: "bashing", xp: 0, silverxp: 0, goldxp: 0, whitexp: 0 };
  const base = String(raw ?? "").replace(/\([^)]*\)/g, " ").replace(/[—–-]+\s*$/, "").trim();
  for (let token of base.split(/,|\bor\b|\+/)) {
    token = token.trim();
    const m = token.match(/^(\d+)\s*(.*)$/);
    if (!m) {
      for (const el of ["Fire", "Earth", "Air", "Water", "Wood"]) if (token.includes(el)) cost.aura = el.toLowerCase();
      continue;
    }
    const n = parseInt(m[1]);
    const unit = m[2].trim().toLowerCase();
    if (/^m(otes?)?$/.test(unit)) cost.motes = n;
    else if (/^i(nitiative)?$/.test(unit)) cost.initiative = n;
    else if (/^wp|^willpower/.test(unit)) cost.willpower = n;
    else if (/^a(nima)?$/.test(unit) || /^anima/.test(unit)) cost.anima = n;
    else if (/^limit/.test(unit)) cost.limit = n;
    else if (/^penumbra/.test(unit)) cost.penumbra = n;
    else if (/^gxp/.test(unit)) cost.goldxp = n;
    else if (/^sxp/.test(unit)) cost.silverxp = n;
    else if (/^wxp/.test(unit)) cost.whitexp = n;
    else if (/^xp/.test(unit)) cost.xp = n;
    else if (/^(a|l|b)?hl/.test(unit)) {
      cost.health = n;
      if (unit.startsWith("a")) cost.healthtype = "aggravated";
      else if (unit.startsWith("l")) cost.healthtype = "lethal";
    }
    else if (/^(fire|earth|air|water|wood)/.test(unit)) cost.aura = unit.match(/^(fire|earth|air|water|wood)/)[1];
  }
  return cost;
}

/** "Archery 3, Essence 1" / "Essence 2" / "Martial Arts 4, Essence 2". */
export function parseMins(raw) {
  const out = { ability: "", requirement: 0, essence: 0, abilityName: "" };
  const text = String(raw ?? "");
  const ess = text.match(/Essence\s+(\d+)/i);
  if (ess) out.essence = parseInt(ess[1]);
  for (const part of text.split(/[,;]/)) {
    const m = part.trim().match(/^(?:any\s+)?([A-Za-z][A-Za-z ]*?)\s+(\d+)/i);
    if (!m || /^essence$/i.test(m[1].trim())) continue;
    const key = ABILITY_KEYS[m[1].trim().toLowerCase()];
    if (key) { out.ability = key; out.requirement = parseInt(m[2]); out.abilityName = titleCase(m[1].trim()); break; }
    if (/ability|attribute/i.test(m[1])) { out.requirement = parseInt(m[2]); }
  }
  return out;
}

function escapeHTML(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function runsHTML(runs) {
  return runs.map(r => {
    const m = r.text.match(/^(\s*)(.*?)(\s*)$/s);
    const inner = escapeHTML(m[2]);
    if (!inner) return escapeHTML(r.text);
    const wrapped = r.style === "bold" ? `<strong>${inner}</strong>` : r.style === "italic" ? `<em>${inner}</em>` : inner;
    return escapeHTML(m[1]) + wrapped + escapeHTML(m[3]);
  }).join("");
}

/** Paragraph runs -> HTML, with italic flavor text and bullet lists. */
export function descriptionHTML(charm) {
  const out = [];
  let list = null;
  for (const p of charm.paragraphs ?? []) {
    const runs = p.runs.map(r => ({ ...r }));
    const isBullet = /^\s*[•●▪]/.test(runs[0]?.text ?? "");
    if (isBullet) {
      runs[0].text = runs[0].text.replace(/^\s*[•●▪]\s*/, "");
      list ??= [];
      list.push(`<li>${runsHTML(runs)}</li>`);
      continue;
    }
    if (list) { out.push(`<ul>${list.join("")}</ul>`); list = null; }
    if (p.heading) { out.push(`<p><strong>${escapeHTML(runs.map(r => r.text).join(""))}</strong></p>`); continue; }
    if (p.italic) out.push(`<p><em>${escapeHTML(runs.map(r => r.text).join(""))}</em></p>`);
    else out.push(`<p>${runsHTML(runs)}</p>`);
  }
  if (list) out.push(`<ul>${list.join("")}</ul>`);
  return out.join("\n");
}

/**
 * Detects the system charmtype from section headings, e.g. "The Foxbinder of Shifune" -> "foxbinder".
 * @param {Record<string,string>} typeLabels  key -> localized label (from CONFIG.exaltedthird.exaltCharmTypes)
 */
export function detectCharmType(texts, typeLabels, fallback = "other") {
  const hay = texts.filter(Boolean).join(" ").toLowerCase().replace(/[-–]/g, " ");
  const aliases = { dragonblooded: ["dragon blooded", "dragonblooded", "terrestrial exalted"], godAdmiral: ["god admiral"], venoms: ["thousand venoms"],
    dice: ["chosen of dice"], knives: ["chosen of knives"], masks: ["chosen of masks"], mysteries: ["chosen of mysteries"], wounds: ["chosen of wounds"],
    martialarts: ["martial arts", " style"], solar: ["solar"], lunar: ["lunar"], sidereal: ["sidereal"], abyssal: ["abyssal"], infernal: ["infernal"],
    alchemical: ["alchemical"], getimian: ["getimian"], liminal: ["liminal"], exigent: [],
    evocation: ["evocation", "artifact"] };
  // Sorcery/Necromancy are spell types, not Charm types; a "Sorcery" Charm section stays with its Exalt.
  const entries = Object.entries(typeLabels).filter(([k]) => !["other", "universal", "exigent", "sorcery", "necromancy"].includes(k));
  // Longer labels first so "Thousand Venoms Mistress" wins over shorter matches.
  entries.sort((a, b) => b[1].length - a[1].length);
  for (const [key, label] of entries) {
    const names = [String(label).toLowerCase().replace(/[-–]/g, " "), ...(aliases[key] ?? [])];
    if (names.some(n => n && hay.includes(n))) return key;
  }
  return fallback;
}

/**
 * Guesses the Exalt type of a whole book from how often each type is named,
 * e.g. an Infernals manuscript says "Infernal" hundreds of times.
 */
export function detectDocumentType(text, typeLabels, fallback = "other") {
  const hay = ` ${String(text ?? "").toLowerCase().replace(/[-–]/g, " ")} `;
  let best = fallback;
  let bestCount = 0;
  for (const [key, label] of Object.entries(typeLabels)) {
    if (["other", "universal", "evocation", "exigent", "martialarts", "sorcery", "necromancy"].includes(key)) continue;
    const name = String(label).toLowerCase().replace(/[-–]/g, " ").trim();
    if (!name) continue;
    const count = hay.split(new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "g")).length - 1;
    if (count > bestCount) { best = key; bestCount = count; }
  }
  return bestCount >= 10 ? best : fallback;
}

/**
 * @param {object} charm  parsed charm
 * @param {object} options { book, charmType, automate, typeLabels }
 */
export function buildCharmData(charm, { book = "", charmType = "auto", automate = true, typeLabels = {}, defaultType = "other" } = {}) {
  const mins = parseMins(charm.mins);
  const cost = parseCost(charm.cost);
  const type = charmType === "auto" ? detectCharmType([charm.section, charm.category], typeLabels, defaultType) : charmType;
  const duration = charm.duration || "Instant";
  const charmtypeIsMA = type === "martialarts";

  let ability = mins.ability;
  if (!ability) ability = type === "evocation" ? "evocation" : "universal";
  if (charmtypeIsMA) ability = "martialarts";

  // Folder/listing category: the book's section heading, else the ability.
  let category = (charm.category || mins.abilityName || charm.section || "General").replace(/^Evocations of (the )?/i, "").trim() || "General";
  // Middle folder: the Ability/Attribute for Ability-based Charms (Appearance > Influence,
  // Martial Arts > Snake Style).
  let group = "";
  if (mins.abilityName && titleCase(category) !== mins.abilityName) group = mins.abilityName;
  const listingname = mins.ability && !charmtypeIsMA ? "" : category;

  const system = {
    description: descriptionHTML(charm),
    pagenum: charm.pageLabel ? String(charm.pageLabel) : "",
    charmtype: type,
    ability,
    listingname,
    requirement: mins.requirement,
    essence: mins.essence,
    type: charm.type || "Supplemental",
    duration,
    keywords: charm.keywords && !/^none$/i.test(charm.keywords) ? charm.keywords : "",
    prerequisites: charm.prerequisites && !/^none$/i.test(charm.prerequisites) ? charm.prerequisites : "",
    charmprerequisites: [],
    costdisplay: charm.cost || "",
    cost,
    endtrigger: "none",
    activatable: false,
    upgrades: {}
  };
  // Keys / Submodules become the system's Charm upgrades; their triggers require the upgrade to be active.
  const keyIds = {};
  (charm.keys ?? []).forEach((name, n) => {
    keyIds[name] = randomID();
    system.upgrades[String(n)] = { id: keyIds[name], name, active: false };
  });

  // Same duration handling as the system's own Charm importer.
  const d = duration.toLowerCase();
  if (d === "one scene") system.endtrigger = "endscene";
  if (d === "one turn" || d === "until next turn") system.endtrigger = "startturn";
  if (d !== "permanent" && d !== "instant") {
    system.cost.commitmotes = system.cost.motes;
    system.cost.motes = 0;
    system.activatable = true;
  }

  let summary = [];
  if (automate) {
    const result = buildTriggers(charm, { keyIds });
    system.triggers = { dicerollertriggers: result.triggers };
    summary = result.summary;
  }

  return {
    name: charm.name,
    type: "charm",
    img: "icons/svg/explosion.svg",
    system,
    flags: {
      [MODULE_ID]: {
        book,
        section: charm.section ?? "",
        category,
        group,
        pdfPage: charm.page ?? null,
        automation: summary,
        importer: "pdf"
      }
    }
  };
}
