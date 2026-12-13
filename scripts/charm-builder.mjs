/**
 * Converts a parsed Charm (charm-parser.mjs) into Exalted 3e system Item data,
 * mirroring the field handling of the system's built-in Charm text importer
 * (cost parsing, Mins -> ability/requirement/essence, activatable durations).
 *
 * Pure module: callers pass any Foundry-derived lookups in `options`.
 */
import { buildTriggers } from "./automation.mjs";
import { pickIcon, pickSpellIcon } from "./icons.mjs";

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

// Tags that always start their own chunk with the tag name in bold (Nexus Flamehart's guide).
const TAGS = ["Teamwork", "Reset", "Special", "Metropolis", "Totemic", "Protean", "Archetype", "Repurchase",
  "Mastery", "Terrestrial", "Enlightenment", "Ascendancy", "Dissonance", "Resonance", "Stunt", "Note", "Notes",
  // Spells: "Control: …" and "Distortion (10): …".
  "Control", "Distortion"];
const TAG_RE = new RegExp(`^\\s*(${TAGS.join("|")})(\\s*\\([^)]{1,24}\\))?\\s*:`, "i");
const TAG_INLINE_RE = new RegExp(`(?<=[.!?”"’)]\\s)(?=(?:${TAGS.join("|")})(?:\\s*\\([^)]{1,24}\\))?\\s*:)`, "g");
// Sentences that start a new mechanic get their own line (single break) inside a chunk.
const MECHANIC_RE = /(?<=[.!?”"’)]\s)(?=(?:A |An |On a |Against a |If (?:she|he|they|the [A-Za-z-]+) (?:makes|uses) a )?(?:withering|decisive|Withering|Decisive)\b|(?:Alternatively|Additionally|Otherwise|In addition|Instead|This Charm can also|She can also|He can also|They can also)\b|(?:With an? (?:Essence|[A-Z][a-z]+(?: Arts)?) \d(?:\+)? repurchase)|(?:At Essence \d\+?)\b)/g;

/** Splits runs at character positions of the joined text, keeping each run's style. */
function splitRuns(runs, positions) {
  const pieces = [[]];
  let offset = 0;
  const cuts = [...new Set(positions)].filter(p => p > 0).sort((a, b) => a - b);
  let c = 0;
  for (const r of runs) {
    let text = r.text;
    let start = offset;
    while (c < cuts.length && cuts[c] < start + text.length) {
      const at = cuts[c] - start;
      if (at > 0) pieces[pieces.length - 1].push({ ...r, text: text.slice(0, at) });
      pieces.push([]);
      text = text.slice(at);
      start = cuts[c];
      c++;
    }
    if (text) pieces[pieces.length - 1].push({ ...r, text });
    offset += r.text.length;
  }
  return pieces.map(rs => {
    if (!rs.length) return rs;
    rs[0] = { ...rs[0], text: rs[0].text.replace(/^\s+/, "") };
    rs[rs.length - 1] = { ...rs[rs.length - 1], text: rs[rs.length - 1].text.replace(/\s+$/, "") };
    return rs.filter(r => r.text);
  }).filter(rs => rs.length);
}

function positionsOf(text, re) {
  const out = [];
  re.lastIndex = 0;
  let m;
  while ((m = re.exec(text))) { out.push(m.index); if (m[0] === "") re.lastIndex++; }
  return out;
}

/** Makes "Teamwork:" (etc.) bold at the start of a run list. */
function boldTag(runs) {
  const text = runs.map(r => r.text).join("");
  const m = text.match(TAG_RE);
  if (!m) return runs;
  const len = m[0].length;
  const [, ...rest] = splitRuns(runs, [len]);
  return [{ text: m[1], style: "bold" }, { text: `${m[2] ? " " + m[2].trim() : ""}: `, style: "normal" }, ...rest.flat()];
}

const SENTENCE_RE = /(?<=[a-z0-9)\]][.!?][”"’)]?)\s+(?=[A-Z(“"])/g;
// Closing limitations ("The Lunar can't have more than…", "This Charm can only be used once per scene") get their own chunk.
const LIMIT_RE = /^(?:(?:The|This|She|He|They|It|An?)\b[^.]{0,60}?\b(?:can(?:no|')t|cannot|may not|can only|must|is limited to|can(?:not)? have more than)|(?:Once|Only once) (?:per|each)|This Charm (?:can(?:no|')t|cannot|can only|may only|is incompatible|doesn(?:'|’)t)|(?:She|He|They) can(?:no|’|')t (?:use|reuse|activate) this Charm|Th(?:is|e) (?:Charm|effect) (?:ends|lasts|can be reset|resets))/;
const LIMIT_RE2 = /^[^.]{0,80}\b(?:can(?:’|')t|cannot) have more than\b/;

/**
 * Lays out one source paragraph as chunks of lines (formatting guide):
 * - a long paragraph's first sentence (the core effect) stands on its own line;
 * - further mechanics (withering / decisive, "Alternatively…", repurchases) start new lines;
 * - closing limitations become their own chunk.
 * @returns {Array<Array<Array<object>>>} chunks -> lines -> runs
 */
function layoutChunk(runs) {
  const text = runs.map(r => r.text).join("");
  const sentenceStarts = [0, ...positionsOf(text, SENTENCE_RE).map(i => i + text.slice(i).match(/^\s*/)[0].length)];
  const cuts = new Set(positionsOf(text, MECHANIC_RE));
  if (sentenceStarts.length >= 3 && text.length > 220) cuts.add(sentenceStarts[1]);
  // Trailing limitation sentences: split off into a separate chunk.
  let limitAt = -1;
  for (let k = sentenceStarts.length - 1; k >= 1; k--) {
    const sentence = text.slice(sentenceStarts[k]);
    if (LIMIT_RE.test(sentence) || LIMIT_RE2.test(sentence)) limitAt = sentenceStarts[k];
    else break;
  }
  const allCuts = [...cuts];
  if (limitAt > 0) allCuts.push(limitAt);
  const lines = splitRuns(runs, allCuts);
  if (limitAt <= 0) return [lines];
  // Find which line begins at the limitation.
  let offset = 0;
  const before = [], after = [];
  const starts = [...new Set(allCuts.filter(c => c > 0))].sort((a, b) => a - b);
  lines.forEach((line, i) => ((i > 0 && starts[i - 1] >= limitAt) ? after : before).push(line));
  return after.length && before.length ? [before, after] : [lines];
}

/**
 * Paragraph runs -> HTML following Nexus Flamehart's Exalted Charm Formatting Guide:
 * - the opening flavor text in italics;
 * - chunks of text separated by a blank line (double break);
 * - inside a chunk, each additional mechanic (withering / decisive effects, repurchases,
 *   "Alternatively…") on its own line (single break);
 * - tags such as Teamwork, Reset, Metropolis, Totemic or Protean on their own line, name in bold.
 */
export function descriptionHTML(charm) {
  const chunks = [];
  let list = null;
  const flushList = () => { if (list) { chunks.push([`<ul>${list.join("")}</ul>`]); list = null; } };
  const paras = charm.paragraphs ?? [];
  for (const [index, p] of paras.entries()) {
    const runs = p.runs.map(r => ({ ...r }));
    const isBullet = /^\s*[•●▪]/.test(runs[0]?.text ?? "");
    if (isBullet) {
      runs[0].text = runs[0].text.replace(/^\s*[•●▪]\s*/, "");
      list ??= [];
      list.push(`<li>${runsHTML(runs)}</li>`);
      continue;
    }
    flushList();
    // Boxed text (a summoned creature's stat block): one line per entry, kept together as one chunk.
    if (p.box) {
      const html = `<p>${runsHTML(runs)}</p>`;
      if (chunks.at(-1)?.box) chunks.at(-1).push(html);
      else chunks.push(Object.assign([html], { box: true }));
      continue;
    }
    if (p.heading) {
      const html = `<p><strong>${escapeHTML(runs.map(r => r.text).join(""))}</strong></p>`;
      // The upgrade list's header: "Keys", "Sutures", "Submodules"… (whatever the book calls them).
      const keysHead = !!paras[index + 1]?.key || /^(keys?|sutures?|submodules?|upgrades?)$/i.test(runs.map(r => r.text).join("").trim());
      chunks.push(Object.assign([html], { keys: keysHead }));
      continue;
    }
    // Keys / Submodules are additional mechanics of the same Charm: single breaks under their header.
    if (p.key) {
      if (!chunks.at(-1)?.keys) chunks.push(Object.assign([], { keys: true }));
      // Key names are set in bold or italics depending on the book; show them all in bold.
      if (runs[0]?.style === "italic" && runs.length > 1) runs[0].style = "bold";
      chunks.at(-1).push(`<p>${runsHTML(runs)}</p>`);
      continue;
    }
    if (p.italic) { chunks.push([`<p><em>${escapeHTML(runs.map(r => r.text).join(""))}</em></p>`]); continue; }
    // Tags written mid-paragraph start a new chunk.
    const text = runs.map(r => r.text).join("");
    const tagParts = splitRuns(runs, positionsOf(text, TAG_INLINE_RE));
    for (const part of tagParts) {
      const partText = part.map(r => r.text).join("");
      const isTag = TAG_RE.test(partText);
      if (isTag) { chunks.push([`<p>${runsHTML(boldTag(part))}</p>`]); continue; }
      for (const piece of layoutChunk(part)) chunks.push(piece.map(line => `<p>${runsHTML(line)}</p>`));
    }
  }
  flushList();
  return chunks.map(c => c.join("\n")).join("\n<p></p>\n");
}

/** A 1–2 sentence summary for the "Other" tab: the first rules sentences, not the flavor text. */
export function charmSummary(charm) {
  const para = (charm.paragraphs ?? []).find(p => !p.italic && !p.heading && !p.box);
  if (!para) return "";
  const text = para.runs.map(r => r.text).join("").replace(/\s+/g, " ").trim();
  const sentences = text.match(/[^.!?]+[.!?]+["”’)]*/g) ?? [text];
  let summary = sentences[0].trim();
  if (summary.length < 90 && sentences[1]) summary += " " + sentences[1].trim();
  if (summary.length > 320) summary = summary.slice(0, 317).replace(/\s+\S*$/, "") + "…";
  return summary;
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
  if (charm.kind === "spell") return buildSpellData(charm, { book });
  const mins = parseMins(charm.mins);
  const cost = parseCost(charm.cost);
  const type = charmType === "auto" ? detectCharmType([charm.section, charm.category], typeLabels, defaultType) : charmType;
  const duration = charm.duration || "Instant";
  const charmtypeIsMA = type === "martialarts";

  let ability = mins.ability;
  if (!ability) ability = type === "evocation" ? "evocation" : "universal";
  if (charmtypeIsMA) ability = "martialarts";

  // Folder/listing category: the book's section heading, else the ability.
  // A style whose heading is the section itself (no sub-heading) is still listed under the style.
  const styleSection = charmtypeIsMA && /\bstyle$/i.test(charm.section ?? "") ? charm.section : "";
  let category = (charm.category || styleSection || mins.abilityName || charm.section || "General").replace(/^Evocations of (the )?/i, "").trim() || "General";
  // Middle folder: the Ability/Attribute for Ability-based Charms (Appearance > Influence,
  // Martial Arts > Snake Style).
  let group = "";
  if (mins.abilityName && titleCase(category) !== mins.abilityName) group = mins.abilityName;
  // Listing name: the Martial Arts style ("Rat Style") or "<Artifact> Evocations" (formatting guide);
  // Essence-based Charms keep their book category so they group on the sheet.
  let listingname = mins.ability && !charmtypeIsMA ? "" : category;
  if (type === "evocation") listingname = /evocations$/i.test(category) ? category : `${category} Evocations`;

  const system = {
    description: descriptionHTML(charm),
    summary: charmSummary(charm),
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
    img: pickIcon({ name: charm.name, category, ability, charmtype: type }),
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

const CIRCLES = {
  terrestrial: { label: "Terrestrial Circle", school: "Sorcery" },
  celestial: { label: "Celestial Circle", school: "Sorcery" },
  solar: { label: "Solar Circle", school: "Sorcery" },
  ivory: { label: "Ivory Circle", school: "Necromancy" },
  shadow: { label: "Shadow Circle", school: "Necromancy" },
  void: { label: "Void Circle", school: "Necromancy" }
};

/** The spell's circle from its "… Circle Spells" heading; else the cheapest circle of its school (sm = sorcery, nm = necromancy). */
export function detectCircle(charm) {
  const necro = /\d\s*nm\b/i.test(charm.cost ?? "");
  for (const text of [charm.category, charm.section]) {
    const m = String(text ?? "").match(/\b(Terrestrial|Celestial|Solar|Ivory|Shadow|Void)\s+Circle\b/i);
    if (m) return m[1].toLowerCase();
  }
  if (/necroman/i.test(`${charm.category} ${charm.section}`)) return "ivory";
  return necro ? "ivory" : "terrestrial";
}

/** "15sm, 1wp" / "Ritual, 2wp" / "10nm, 1wp, 1lhl" -> { cost, willpower, simple } (simple = nothing left over). */
export function parseSpellCost(text) {
  const raw = String(text ?? "").trim();
  const motes = raw.match(/(\d+)\s*[sn]m\b/i);
  const wp = raw.match(/(\d+)\s*wp\b/i);
  const rest = raw.replace(/\d+\s*[sn]m\b/i, "").replace(/\d+\s*wp\b/i, "").replace(/[,;\s]/g, "");
  return { cost: motes ? parseInt(motes[1]) : 0, willpower: wp ? parseInt(wp[1]) : 0, simple: rest === "" && !!motes };
}

/**
 * Sorcery / Necromancy spells -> the system's "spell" Item (circle, sorcerous/necromantic motes, Willpower,
 * keywords, duration). Spells are cast with Shape Sorcery, so they get no dice roll triggers.
 */
export function buildSpellData(charm, { book = "" } = {}) {
  const circle = detectCircle(charm);
  const { label, school } = CIRCLES[circle];
  const cost = parseSpellCost(charm.cost);
  const duration = charm.duration || "Instant";
  let description = descriptionHTML(charm);
  // The sheet only has boxes for motes and Willpower; rituals, health costs and "or" costs stay readable in the text.
  if (!cost.simple && charm.cost) description = `<p><strong>Cost</strong>: ${escapeHTML(charm.cost)}</p>\n<p></p>\n${description}`;
  const d = duration.toLowerCase();
  const system = {
    description,
    summary: charmSummary(charm),
    pagenum: charm.pageLabel ? String(charm.pageLabel) : "",
    circle,
    keywords: charm.keywords && !/^none$/i.test(charm.keywords) ? charm.keywords : "",
    cost: cost.cost,
    willpower: cost.willpower,
    duration,
    activatable: d !== "instant" && d !== "permanent",
    endtrigger: d === "one scene" ? "endscene" : "none"
  };
  return {
    name: charm.name,
    type: "spell",
    img: pickSpellIcon({ name: charm.name, circle }),
    system,
    flags: {
      [MODULE_ID]: {
        book,
        section: charm.section ?? "",
        category: label,
        group: school,
        pdfPage: charm.page ?? null,
        automation: [],
        importer: "pdf"
      }
    }
  };
}
