/**
 * Finds Exalted 3e Charm blocks in reading-order lines (see layout.mjs).
 *
 * A Charm block is recognised by its stat lines:
 *   Name
 *   Cost: 3m; Mins: Essence 1        (or "Mins: Archery 3, Essence 1")
 *   Type: Reflexive
 *   Keywords: Dual, Teamwork
 *   Duration: Instant
 *   Prerequisite Charms: None
 *   <flavor text, usually italic>
 *   <rules text>
 *
 * Section headings (larger type in the heading font) give each Charm its
 * category ("Defensive", "Archery", "Snake Style"...) and the larger headings
 * above them give the section ("The Foxbinder of Shifune").
 *
 * Pure module: no Foundry or DOM APIs.
 */
import { repairLostLigatures } from "./layout.mjs";

const LABEL_RE = /^(Cost|Mins|Minimums|Type|Keywords|Duration|Prerequisite Charms|Prerequisites)\s*:/i;
const TERMINAL_RE = /[.!?:"”’]$|\)\.?$/;

function mostCommon(values) {
  const counts = new Map();
  for (const v of values) if (v !== undefined && v !== null) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
}

// Hyphenated prefixes that stay hyphenated when a line break falls after them.
const KEEP_HYPHEN = /(?:^|[\s(\[—–-])(post|pre|non|self|half|semi|one|two|three|four|five|six|seven|eight|nine|ten|well|ill|co|ever|all|cross|counter|multi|quasi|mid|first|second|third|anti|ultra|out|off|over|under)-$/i;

/** True when a line ending in "word-" + next line starting lowercase is a split word. */
function isSplitWord(a, b) {
  return /[A-Za-z]-$/.test(a) && /^[a-z]/.test(b) && !KEEP_HYPHEN.test(a);
}

function joinText(a, b) {
  if (!a) return b;
  if (!b) return a;
  if (isSplitWord(a, b)) return a.slice(0, -1) + b;
  if (/[-–—/]$/.test(a)) return a + b;
  return a + " " + b;
}

/** Splits "Cost: 3m; Mins: Essence 1 Type: Simple ..." header text into fields. */
function headerFields(text) {
  const fields = {};
  const re = /(Cost|Mins|Minimums|Type|Keywords|Duration|Prerequisite Charms|Prerequisites)\s*:\s*/gi;
  const marks = [];
  let m;
  while ((m = re.exec(text))) marks.push({ key: m[1].toLowerCase(), start: m.index, end: re.lastIndex });
  for (let i = 0; i < marks.length; i++) {
    const value = text.slice(marks[i].end, marks[i + 1]?.start ?? text.length).trim().replace(/;$/, "").trim();
    let key = marks[i].key;
    if (key === "minimums") key = "mins";
    if (key === "prerequisite charms" || key === "prerequisites") key = "prerequisites";
    fields[key] = value;
  }
  return fields;
}

/** "Beam Weapons (Artifact § •••-•••••)" -> "Beam Weapons". */
function cleanHeading(text) {
  return String(text ?? "")
    .replace(/\s*\((?:Artifact|Resources|Evocations?)\b[^)]*\)?\s*$/i, "")
    .replace(/[•●]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseCharms(layout, { sectionHint = "" } = {}) {
  const { lines, stats, pageLabels = {} } = layout;
  const { bodyFont, bodySize, lineGap } = stats;

  // 1. Charm anchors: "Cost:" lines followed closely by a Type or Duration line.
  const starts = [];
  const spellStarts = new Set();
  const isSpellCost = text => /^Cost\s*:\s*(?:\d+\s*[sn]m\b|Ritual\b)/i.test(text);
  for (let i = 0; i < lines.length; i++) {
    if (!/^Cost\s*:/i.test(lines[i].text)) continue;
    const window = [];
    for (let j = i; j < Math.min(lines.length, i + 40); j++) {
      if (j > i && /^Cost\s*:/i.test(lines[j].text)) break;
      window.push(lines[j].text);
    }
    const ahead = window.join(" ");
    if (/\bType\s*:/i.test(ahead) && /\bDuration\s*:/i.test(ahead)) starts.push(i);
    else if (isSpellCost(lines[i].text)) {
      // Spells: "Cost: 15sm, 1wp" / "Cost: Ritual, 2wp", optional Keywords, then Duration. No Type or Mins.
      const head = window.slice(0, 6).join(" ");
      if (/\bDuration\s*:/i.test(head) && !/\b(Type|Mins|Minimums)\s*:/i.test(head)) { starts.push(i); spellStarts.add(i); }
    }
  }
  if (!starts.length) return { charms: [], warnings: ["No Charm or spell stat blocks (Cost / Type / Duration lines) were found."] };

  // Big books re-embed fonts per chapter, so font roles are worked out per Charm, not per book.
  const fontOf = (i, pred) => lines[i].runs.find(pred)?.font;
  const labelFontOf = i => fontOf(i, r => /Cost/i.test(r.text));
  const valueFontOf = i => fontOf(i, r => !/Cost|Mins/i.test(r.text) && r.text.trim());

  // Name lines: the line(s) right above "Cost:".
  const nameStart = new Map();
  for (const i of starts) {
    const n = i - 1;
    const line = lines[n];
    if (!line || LABEL_RE.test(line.text) || line.text.length > 90) { nameStart.set(i, i); continue; }
    let first = n;
    const prev = lines[n - 1];
    if (prev && prev.font === line.font && prev.page === line.page && prev.col === line.col
      && line.gap !== null && line.gap < lineGap * 1.4 && !LABEL_RE.test(prev.text) && !TERMINAL_RE.test(prev.text)
      && prev.text.length < 60 && !starts.includes(n - 1) && Math.abs(prev.size - line.size) < 0.6) {
      first = n - 1;
    }
    nameStart.set(i, first);
  }
  const nameFont = mostCommon(starts.map(i => lines[nameStart.get(i)]?.font));
  const labelFont = mostCommon(starts.map(labelFontOf));
  // Sub-headings set in the Charm-name font, a size up from the names ("Influence", "Guile"), count as
  // headings even when they are barely larger than body text.
  const nameSize = mostCommon(starts.map(i => Math.round((lines[nameStart.get(i)]?.size ?? 0) * 2) / 2)) || null;
  const bigEnough = l => l.size >= bodySize * 1.15
    || (nameSize && l.font === nameFont && l.size >= nameSize + 1.5 && l.text.length <= 60);

  // Heading fonts: the line directly above a Charm name, when set larger than body text.
  const headingSamples = [];
  for (const i of starts) {
    const h = lines[nameStart.get(i) - 1];
    if (h && bigEnough(h)) headingSamples.push(h);
  }
  const headingFonts = new Set(headingSamples.map(h => h.font));
  const categorySize = mostCommon(headingSamples.map(h => Math.round(h.size * 2) / 2)) ?? null;
  // Headings: larger type in a heading font. Books that re-embed fonts per chapter get new heading
  // fonts, so any large line counts too, except ALL-CAPS sidebar titles and dot-rating lines.
  const isAllCaps = t => /[A-Z]/.test(t) && t === t.toUpperCase();
  // Stat-value fonts (wrapped prerequisite lines) are never headings unless they also head sections.
  const valueFonts = new Set(starts.map(valueFontOf).filter(f => f && !headingFonts.has(f)));
  const isHeading = l => bigEnough(l) && /[A-Za-z]/.test(l.text) && !LABEL_RE.test(l.text) && !valueFonts.has(l.font)
    && (headingFonts.has(l.font) || (!isAllCaps(l.text) && l.text.length <= 80));

  /**
   * Fonts of one Charm block. Body = the font with the most text, flavor = the font of the first line
   * after the stat block. Both are voted over the neighbouring Charms too, so a sidebar next to one
   * short Charm, or a wrapped prerequisite line, can't take over.
   */
  const startList = [...starts];
  const blockStats = startList.map((i, k) => {
    const next = startList[k + 1];
    const end = next !== undefined ? nameStart.get(next) : Math.min(lines.length, i + 400);
    const counts = {};
    let flavor = null;
    let sawPrereq = false;
    const spell = spellStarts.has(i);
    for (let j = i; j < end; j++) {
      const l = lines[j];
      if (LABEL_RE.test(l.text)) { if (/^Prerequisite/i.test(l.text) || (spell && /^Duration/i.test(l.text))) sawPrereq = true; continue; }
      counts[l.font] = (counts[l.font] ?? 0) + l.text.length;
      if (sawPrereq && flavor === null && (l.gap === null || l.gap > lineGap * 1.4)) flavor = l.font;
      // Indented boxes (summoned creatures' stat blocks) don't count toward a spell's body font.
      if (spell && l.x > lines[i].x + 10) counts[l.font] -= l.text.length;
    }
    return { counts, flavor };
  });
  // Some books don't set the flavor text in its own font; then no font may be read as "flavor".
  const flavorShare = blockStats.filter(b => b.flavor && b.flavor !== bodyFont).length / Math.max(1, blockStats.length);
  const hasFlavorFont = flavorShare >= 0.5;
  const rolesCache = new Map();
  function rolesFor(i) {
    if (rolesCache.has(i)) return rolesCache.get(i);
    const k = startList.indexOf(i);
    const counts = {};
    const flavors = [];
    for (let w = Math.max(0, k - 2); w <= Math.min(startList.length - 1, k + 2); w++) {
      for (const [f, n] of Object.entries(blockStats[w].counts)) counts[f] = (counts[f] ?? 0) + n;
      if (blockStats[w].flavor) flavors.push(blockStats[w].flavor);
    }
    const body = Object.entries(counts).sort((x, y) => y[1] - x[1])[0]?.[0] ?? bodyFont;
    let flavor = hasFlavorFont ? mostCommon(flavors.filter(f => f !== body)) ?? null : null;
    const label = labelFontOf(i);
    const value = valueFontOf(i);
    const name = lines[nameStart.get(i)]?.font;
    const fonts = new Set([body, label, value, name, flavor].filter(Boolean));
    const roles = { body, flavor, label, value, name, fonts };
    rolesCache.set(i, roles);
    return roles;
  }
  const flavorFont = mostCommon(starts.map(i => rolesFor(i).flavor));
  // Upgrades bought for a Charm are listed under a one-word header that differs per Exalt type:
  // Keys (Infernals), Sutures (Liminals), Submodules (Alchemicals)…
  const KEYS_RE = /^(Keys?|Sutures?|Submodules?|Upgrades?|Modules?|Repurchases?|Enhancements?|Facets?|Refinements?|Evolutions?|Augmentations?)$/i;
  const KEY_LEAD_RE = /^([A-Z][^():;]{1,80}?)\s*(?:\([^)]*\)\s*)*(?:[:;]|(?<=\)\s*)(?=[A-Z]))/;
  const BULLET_RE = /^[•●▪]/;
  // "Health Levels:", "Attack (Bite):" at the start of a stat-block line.
  const BOX_LABEL_RE = /^[A-Z][A-Za-z /()'’-]{1,40}:\s*$/;

  // 2. Walk the document, tracking headings.
  const startSet = new Set(starts);
  const nameStarts = new Set(starts.map(i => nameStart.get(i)));
  const charms = [];
  const warnings = [];
  let section = sectionHint;
  let category = "";
  let lastHeading = null;

  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx];
    if (isHeading(line) && !nameStarts.has(idx)) {
      // Boxed design notes ("Charm Concept: Craven Intimacies") sit inside a style; they are not a category.
      if (/^Charm Concepts?\s*:/i.test(line.text)) continue;
      const size = Math.round(line.size * 2) / 2;
      const continues = lastHeading && lastHeading.idx === idx - 1 && Math.abs(lastHeading.size - size) < 0.6;
      if (categorySize !== null && size > categorySize + 0.6) {
        section = continues ? `${section} ${line.text}` : line.text;
        category = "";
      } else {
        category = continues ? `${category} ${line.text}` : line.text;
      }
      category = cleanHeading(category);
      section = cleanHeading(section);
      lastHeading = { idx, size };
      continue;
    }
    if (!startSet.has(idx)) continue;

    const i = idx;
    const isSpell = spellStarts.has(i);
    const first = nameStart.get(i);
    const roles = rolesFor(i);
    const textFonts = roles.fonts;
    const valueFont = roles.value;
    const isText = l => textFonts.has(l.font) && !isHeading(l);
    // Inline runs in any other font (key names, "Teamwork:", book titles) are emphasised.
    const styleOf = font => font === roles.flavor ? "italic" : font === roles.body ? "normal" : "bold";
    const headerIndented = lines[i].x - lines[first].x > 5;
    let name = lines.slice(first, i).map(l => l.text).join(" ").replace(/\s+/g, " ").trim();
    if (!name) {
      name = `Unnamed ${isSpell ? "Spell" : "Charm"} (PDF page ${lines[i].page})`;
      warnings.push(`A ${isSpell ? "spell" : "Charm"} on PDF page ${lines[i].page} has no readable name; it was named "${name}".`);
    }

    // Header block.
    let header = "";
    let j = i;
    let seenPrereq = false;
    let seenDuration = false;
    for (; j < lines.length; j++) {
      const l = lines[j];
      if (j > i && (nameStarts.has(j) || isHeading(l))) break;
      const isLabel = LABEL_RE.test(l.text);
      if (!isLabel && !textFonts.has(l.font) && l.font !== valueFont) continue;
      if (isLabel || j === i) {
        if (seenPrereq && j > i && /^(Cost|Mins)/i.test(l.text)) break;
        header += (header ? " " : "") + l.text;
        if (/^Prerequisite/i.test(l.text) || /Prerequisite (Charms)?\s*:/i.test(l.text)) seenPrereq = true;
        if (/Duration\s*:/i.test(l.text)) seenDuration = true;
        continue;
      }
      // Non-label line: a wrapped header value or the start of the description.
      // Books that indent the stat block: a wrapped value keeps the indent, the description doesn't.
      if (headerIndented) {
        if (Math.abs(l.x - lines[i].x) > 3) break;
        if (seenDuration && l.gap !== null && l.gap < lineGap * 1.15) { header = joinText(header, l.text); continue; }
      }
      const prevText = header.trim();
      const openParen = (prevText.match(/\(/g) ?? []).length > (prevText.match(/\)/g) ?? []).length;
      const closeValue = l.font === valueFont && l.font !== roles.flavor
        && (l.gap === null ? !TERMINAL_RE.test(prevText) : l.gap < lineGap * 1.4);
      const wrapsList = /(,|\band|\bor|\(|&)$/i.test(prevText) || openParen || (seenPrereq && closeValue);
      const closeBelow = l.gap !== null && l.gap < lineGap * 1.4;
      if (!seenDuration || (seenPrereq && (wrapsList || (closeBelow && l.font !== roles.flavor && !TERMINAL_RE.test(l.text) && l.text.length < 60)))) {
        if (seenPrereq && !wrapsList && !closeBelow) break;
        header = joinText(header, l.text);
        continue;
      }
      break;
    }
    const fields = headerFields(header);

    // Description: until the next Charm name or heading.
    const paragraphs = [];
    const keys = [];
    let inKeys = false;
    let para = null;
    let prev = null;
    let prevIdx = -1;
    let k = j;
    // Spells keep their indented boxes (the stat block of a summoned creature, a table of options).
    const bodyX = lines[i].x;
    const boxLabelFonts = new Set();
    if (isSpell) {
      for (let b = j; b < lines.length && !nameStarts.has(b) && !startSet.has(b) && !isHeading(lines[b]); b++) {
        const l = lines[b];
        if (l.x > bodyX + 10 && !isText(l) && BOX_LABEL_RE.test(l.runs[0]?.text ?? "") && l.runs.length > 1) boxLabelFonts.add(l.runs[0].font);
      }
    }
    for (; k < lines.length; k++) {
      const l = lines[k];
      if (nameStarts.has(k) || startSet.has(k) || isHeading(l)) break;
      if (isSpell && l.x > bodyX + 10 && !l.runs.some(r => r.text.trim() && r.font === roles.body) && !(l.runs.every(r => !r.text.trim() || r.font === roles.flavor))) {
        const soloTitle = l.text.length < 45 && !/[.:,;]$/.test(l.text) && !/\d/.test(l.text) && /^[A-Z]/.test(l.text);
        let newBox = !para || !para.box;
        if (!newBox && prev) {
          const sameFlow = prev.page === l.page && prev.col === l.col && l.gap !== null;
          newBox = sameFlow ? (l.gap > lineGap * 1.22 || l.gap < 0) : TERMINAL_RE.test(prev.text);
          if (soloTitle || para.title) newBox = true;
        }
        if (newBox) { para = { runs: [], italic: false, box: true, title: soloTitle }; paragraphs.push(para); }
        const runs = l.runs.map((r, n) => ({ text: r.text, style: soloTitle || boxLabelFonts.has(r.font) || (n === 0 && BOX_LABEL_RE.test(r.text)) ? "bold" : "normal" }));
        if (para.runs.length) {
          const last = para.runs[para.runs.length - 1];
          last.text = last.text.replace(/\s+$/, "");
          runs[0].text = runs[0].text.replace(/^\s+/, "");
          if (isSplitWord(last.text, runs[0].text)) last.text = last.text.slice(0, -1);
          else if (!/[-–—/]$/.test(last.text)) last.text += " ";
        }
        for (const r of runs) {
          const last = para.runs[para.runs.length - 1];
          if (last && last.style === r.style) last.text += r.text;
          else para.runs.push({ ...r });
        }
        prev = l;
        prevIdx = k;
        continue;
      }
      // "Keys" / "Submodules": the Charm's upgrades follow, one per paragraph.
      // An unknown one-word header also counts when an upgrade entry follows it: a line led by an
      // emphasised, multi-word name and then "(…)" or ":".
      const soloWord = /^[A-Z][a-z]{3,14}s$/.test(l.text.trim()) && l.runs.length === 1;
      const nextLine = lines[k + 1];
      const nextIsEntry = soloWord && nextLine && !nameStarts.has(k + 1) && nextLine.runs.length > 1
        && nextLine.runs[0].font !== roles.body && nextLine.runs[0].text.trim().split(/\s+/).length >= 2
        && KEY_LEAD_RE.test(nextLine.text) && nextLine.text.match(KEY_LEAD_RE)[1].trim() === nextLine.runs[0].text.trim().replace(/:$/, "").trim();
      if (KEYS_RE.test(l.text.trim()) || nextIsEntry) {
        inKeys = true;
        paragraphs.push({ runs: [{ text: l.text.trim(), style: "bold" }], italic: false, heading: true });
        para = null;
        prev = l;
        prevIdx = k;
        continue;
      }
      // Lines with an emphasised lead ("Key Name (3xp): ...") are still body lines, so the line is
      // only italic when every run is.
      const inlineMixed = l.runs.some(r => r.text.trim() && styleOf(r.font) === "normal");
      // A line in another font that sits directly under the previous text line at normal spacing
      // continues the same paragraph (some PDFs switch font variants mid-paragraph).
      const continuesFlow = prevIdx === k - 1 && l.gap !== null && l.gap > 0 && l.gap <= lineGap * 1.15
        && Math.abs(l.size - lines[k - 1].size) < 0.6 && !LABEL_RE.test(l.text);
      if (!isText(l) && !inlineMixed && !continuesFlow) continue;
      const viaFlow = !isText(l) && !inlineMixed;
      const allItalic = l.runs.every(r => !r.text.trim() || styleOf(r.font) === "italic");
      const style = allItalic ? "italic" : "normal";
      const firstStyle = styleOf(l.runs[0]?.font);
      // Key headers: "Name (Craft 3, Essence 2) (+2gxp): ..." or "Name (3xp): ..." with an emphasised name.
      // The emphasised lead must be the whole name, and names have at least two words, so stat-block
      // labels such as "Attack (Bite):" or "Soak/Hardness:" are not taken for Keys.
      let keyHeader = inKeys && firstStyle !== "normal" && l.runs.length > 1
        ? l.text.match(KEY_LEAD_RE) : null;
      if (keyHeader) {
        const lead = l.runs[0].text.trim().replace(/:$/, "").trim();
        if (lead !== keyHeader[1].trim() || keyHeader[1].trim().split(/\s+/).length < 2) keyHeader = null;
      }
      let newPara = !para;
      if (para && prev) {
        const sameFlow = prev.page === l.page && prev.col === l.col && l.gap !== null;
        if (sameFlow) newPara = l.gap > lineGap * 1.3 || l.gap < 0;
        else newPara = TERMINAL_RE.test(prev.text);
        if ((style === "italic") !== (para.italic)) newPara = true;
        if (BULLET_RE.test(l.text)) newPara = true;
        if (firstStyle !== "normal" && style !== "italic" && TERMINAL_RE.test(prev.text)) newPara = true;
        if (keyHeader) newPara = true;
        if (para.box) newPara = true;
      }
      if (newPara) {
        para = { runs: [], italic: style === "italic" };
        paragraphs.push(para);
        if (keyHeader) keys.push(repairLostLigatures(keyHeader[1].trim()));
        if (inKeys && keys.length) para.key = keys[keys.length - 1];
      }
      // Append runs, handling hyphenation across lines.
      const runs = l.runs.map(r => ({ text: r.text, style: !textFonts.has(r.font) && viaFlow ? "normal" : styleOf(r.font) }));
      if (keyHeader && runs[0]) runs[0].style = "bold";
      if (para.runs.length) {
        const last = para.runs[para.runs.length - 1];
        last.text = last.text.replace(/\s+$/, "");
        runs[0].text = runs[0].text.replace(/^\s+/, "");
        if (isSplitWord(last.text, runs[0].text)) last.text = last.text.slice(0, -1);
        else if (!/[-–—/]$/.test(last.text)) last.text += " ";
      }
      for (const r of runs) {
        const last = para.runs[para.runs.length - 1];
        if (last && last.style === r.style) last.text += r.text;
        else para.runs.push({ ...r });
      }
      prev = l;
      prevIdx = k;
    }

    // Clean the runs.
    for (const p of paragraphs) {
      for (const r of p.runs) r.text = repairLostLigatures(r.text.replace(/\s+/g, " "));
      p.runs = p.runs.filter(r => r.text.length);
      if (p.runs.length) { p.runs[0].text = p.runs[0].text.replace(/^\s+/, ""); p.runs[p.runs.length - 1].text = p.runs[p.runs.length - 1].text.replace(/\s+$/, ""); }
      p.text = p.runs.map(r => r.text).join("");
    }
    const finalParas = paragraphs.filter(p => p.text.trim());
    // Books whose flavor text isn't set in its own font: the opening paragraph is the flavor text when
    // it's short, reads as prose (no numbers, brackets or game terms) and rules text follows it.
    if (!flavorFont && finalParas.length > 1) {
      const p0 = finalParas[0];
      const plain = p0.runs.length === 1 && p0.runs[0].style === "normal" && !p0.heading && !p0.key && !p0.box;
      if (plain && p0.text.length <= 320 && !/[\d()\[\]+•]|\bCharm\b|\brolls?\b|\bdice\b|\bmotes?\b/.test(p0.text) && !finalParas[1].italic) {
        p0.italic = true;
        p0.runs[0].style = "italic";
      }
    }

    if ((!fields.type && !isSpell) || !fields.duration) warnings.push(`${name || "(unnamed)"}: incomplete stat block.`);
    charms.push({
      kind: isSpell ? "spell" : "charm",
      name: repairLostLigatures(name),
      page: lines[i].page,
      pageLabel: pageLabels[lines[i].page] ?? String(lines[i].page),
      section: section.trim(),
      category: category.trim(),
      cost: fields.cost ?? "",
      mins: fields.mins ?? "",
      type: fields.type ?? "",
      keywords: fields.keywords ?? "",
      duration: fields.duration ?? "",
      prerequisites: fields.prerequisites ?? "",
      paragraphs: finalParas.map(p => ({ italic: p.italic, heading: !!p.heading, key: p.key ?? null, box: !!p.box, runs: p.runs })),
      keys,
      text: finalParas.map(p => p.text).join("\n\n")
    });
    idx = k - 1;
  }
  // Whole-document text, for guessing the Exalt type when headings don't name it.
  const documentText = lines.filter(l => l.size < bodySize * 1.15).map(l => l.text).join(" ");
  return { charms, warnings, documentText, fonts: { bodyFont, labelFont, nameFont, flavorFont, headingFonts: [...headingFonts], categorySize } };
}
