/**
 * Turns positioned PDF text items into reading-order lines.
 *
 * Input pages: [{ page, width, height, items: [{ str, x, y, w, h, font }] }]
 * (x/y are PDF user-space coordinates, y measured from the bottom of the page.)
 *
 * The layout is column-aware: each page is split at its vertical midline and the
 * left column is read top-to-bottom before the right one. Running headers and
 * page numbers in the top and bottom margins are dropped.
 *
 * Pure module: no Foundry or DOM APIs, so it can be tested under Node.
 */

const LIGATURES = { "\uFB00": "ff", "\uFB01": "fi", "\uFB02": "fl", "\uFB03": "ffi", "\uFB04": "ffl", "\uFB05": "st", "\uFB06": "st" };

/** Normalizes PDF text: ligatures, control characters, odd spaces. */
export function cleanText(str) {
  return String(str ?? "")
    .replace(/[\uFB00-\uFB06]/g, ch => LIGATURES[ch] ?? ch)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, " ")
    .replace(/\u00AD/g, "")
    .replace(/[\u00A0\u2000-\u200A\u202F\u205F]/g, " ");
}

/**
 * Some PDFs lose "ff"/"ffi" ligature glyphs entirely, leaving "e ect" for "effect".
 * Repairs the common Exalted vocabulary cases.
 */
const LOST_LIGATURES = [
  // "ff" lost
  [/\b([Ee]) (ect|ected|ecting|ective|ectively|ectiveness|ects|ort|orts|ortless|ortlessly)\b/g, "$1ff$2"],
  [/\b([Aa]) (ect|ected|ects|ecting|ord|ords|orded|ront|ronted|ronts|luent|luence)\b/g, "$1ff$2"],
  [/\b([Oo]) (er|ers|ered|ering|erings|ense|enses|ensive|ensively|ended|ending|set|sets|spring|hand)\b/g, "$1ff$2"],
  [/\b([Ss]u) (er|ers|ered|ering|erings|use|used)\b/g, "$1ff$2"],
  [/\b([Dd]i) (er|ers|ered|ering|erent|erence|erences|erently|erentiate|use|used|usion)\b/g, "$1ff$2"],
  [/\b([Ss]ni|[Ss]ta|[Ss]tu|[Cc]li|[Bb]lu|[Ss]co|[Ss]ti|[Ss]cu|[Ss]hu|[Ss]nu) (?=\S)/g, "$1ff "],
  [/\b([Ss]ni|[Ss]ta|[Ss]tu|[Cc]li|[Ss]ti|[Ss]cu|[Ss]hu|[Ss]nu|[Pp]u|[Bb]u|[Cc]u|[Rr]u) (ed|ing|s|er|ers|y|ness)\b/g, "$1ff$2"],
  [/\b([Ss]niff|[Ss]taff|[Ss]tuff|[Cc]liff|[Bb]luff|[Ss]coff|[Ss]tiff|[Ss]cuff|[Ss]nuff) ([.,;:!?)])/g, "$1$2"],
  [/\b([Tt]ra) (ic|icking)\b/g, "$1ff$2"],
  // "ffi" lost
  [/\b([Dd]i) (cult|culty|culties)\b/g, "$1ffi$2"],
  [/\b([Ss]u) (ce|ces|ced|cient|ciently|x|xes)\b/g, "$1ffi$2"],
  [/\b([Oo]) (ce|ces|cer|cers|cial|cials|cially|ciate|ciating)\b/g, "$1ffi$2"],
  [/\b([Ee]) (cient|ciently|ciency|cacy|gy)\b/g, "$1ffi$2"],
  [/\b([Aa]) (x|xed|nity|liate|liated)\b/g, "$1ffi$2"],
  [/\b([Tt]ra) (c)\b/g, "$1ffi$2"],
  // "ffl" lost
  [/\b([Aa]) (ict|iction|icted|icts|uence|uent)\b/g, "$1ffl$2"],
  [/\b([Bb]a|[Ss]hu|[Rr]a|[Ss]ni|[Ww]a) (e|es|ed|ing)\b/g, "$1ffl$2"]
];

const FF_FIXES = [
  [/ff(?=[cnx])/g, "ffi"],            // di_culty -> difficulty, a_nity -> affinity, su_x -> suffix
  [/\b(ba|sha|wa|ra|sni|shu|mu|ru|scu)ffe(s|d|r|rs)?\b/gi, "$1ffle$2"],
  [/\b([Aa])ff(ict|iction|icted|icts|uence|uent)\b/g, "$1ffl$2"]
];

export function repairLostLigatures(text) {
  let out = text;
  // pdf.js renders some missing ligature glyphs as "_" (or a stray capital I).
  if (/[A-Za-z]_|_[a-z]/.test(out)) {
    out = out.replace(/([A-Za-z])_(?=[a-z]|\b)/g, "$1ff").replace(/\b_([a-z])/g, "ff$1");
    for (const [re, rep] of FF_FIXES) out = out.replace(re, rep);
  }
  out = out.replace(/\b([Dd])iacult/g, "$1ifficult").replace(/\b([a-z]{1,4})I([a-z]{0,8})\b/g, (m, a, b) => `${a}ff${b}`).replace(/\bffff/g, "ff");
  for (const [re, rep] of LOST_LIGATURES) out = out.replace(re, rep);
  return out;
}

function median(values) {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

/**
 * Detects how many columns a page uses. Two-column pages have many text items
 * starting in both halves; single-column pages have few starting past the middle.
 */
function pageColumns(page) {
  const mid = page.width / 2;
  const lefts = page.items.filter(i => i.x < mid - 5 && i.str.trim()).length;
  const rights = page.items.filter(i => i.x >= mid - 5 && i.str.trim()).length;
  if (!rights) return 1;
  return rights / Math.max(1, lefts + rights) > 0.15 ? 2 : 1;
}

/**
 * @returns {{lines: object[], stats: object}}
 */
export function buildLines(pages, { columns = "auto", topMargin = 0.055, bottomMargin = 0.065 } = {}) {
  const lines = [];
  const pageLabels = {};
  for (const page of pages) {
    const top = page.height * (1 - topMargin);
    const bottom = page.height * bottomMargin;
    const cols = columns === "single" ? 1 : columns === "double" ? 2 : pageColumns(page);
    const mid = page.width / 2;
    const all = page.items.map(i => ({ ...i, str: cleanText(i.str) }));
    const items = all.filter(i => i.str.trim() && i.y < top && i.y > bottom);
    // Printed page number: a bare number in the header/footer margin.
    const folio = all.find(i => (i.y >= top || i.y <= bottom) && /^\s*\d{1,4}\s*$/.test(i.str));
    if (folio) pageLabels[page.page] = folio.str.trim();

    // Group items by column and baseline.
    const buckets = [];
    for (const item of items) {
      const col = cols === 2 && item.x >= mid - 5 ? 1 : 0;
      let bucket = buckets.find(b => b.col === col && Math.abs(b.y - item.y) < 2.5);
      if (!bucket) {
        bucket = { col, y: item.y, items: [] };
        buckets.push(bucket);
      }
      // Some PDFs draw text twice (fake bold); keep one copy.
      if (bucket.items.some(o => o.str === item.str && Math.abs(o.x - item.x) < 2)) continue;
      bucket.items.push(item);
    }
    buckets.sort((a, b) => a.col - b.col || b.y - a.y);

    let prev = null;
    for (const bucket of buckets) {
      const its = bucket.items.sort((a, b) => a.x - b.x);
      const runs = [];
      let text = "";
      let lastEnd = null;
      for (const it of its) {
        let piece = it.str;
        if (lastEnd !== null && it.x - lastEnd > 1.2 && !/\s$/.test(text) && !/^\s/.test(piece)) piece = " " + piece;
        text += piece;
        lastEnd = it.x + it.w;
        const last = runs[runs.length - 1];
        if (last && last.font === it.font) last.text += piece;
        else runs.push({ text: piece, font: it.font });
      }
      text = text.replace(/\s+/g, " ").trim();
      if (!text) continue;
      // Dominant font and size, by character count.
      const fontCount = {};
      for (const it of its) fontCount[it.font] = (fontCount[it.font] ?? 0) + it.str.trim().length;
      const font = Object.entries(fontCount).sort((a, b) => b[1] - a[1])[0][0];
      const size = Math.max(...its.filter(i => i.str.trim()).map(i => i.h || 0));
      const x = its[0].x;
      const right = Math.max(...its.map(i => i.x + i.w));
      const line = { page: page.page, col: bucket.col, y: bucket.y, x, right, text, runs, font, size, gap: null };
      if (prev && prev.page === line.page && prev.col === line.col) line.gap = prev.y - line.y;
      lines.push(line);
      prev = line;
    }
  }

  // Document-wide statistics.
  const fontChars = {};
  const sizeChars = {};
  for (const l of lines) {
    fontChars[l.font] = (fontChars[l.font] ?? 0) + l.text.length;
    const s = Math.round(l.size * 2) / 2;
    sizeChars[s] = (sizeChars[s] ?? 0) + l.text.length;
  }
  const bodyFont = Object.entries(fontChars).sort((a, b) => b[1] - a[1])[0]?.[0];
  const bodySize = Number(Object.entries(sizeChars).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 10);
  // Body leading: the most common gap between body-font lines. (A plain median is pulled up by
  // paragraph gaps and stat lines in books that set the stat values in the body font.)
  const gaps = lines.filter(l => l.font === bodyFont && l.gap && l.gap > 0 && l.gap < bodySize * 2).map(l => l.gap);
  const buckets = {};
  for (const g of gaps) { const b = Math.round(g * 2) / 2; buckets[b] = (buckets[b] ?? 0) + 1; }
  const mode = Number(Object.entries(buckets).sort((a, b) => b[1] - a[1])[0]?.[0]);
  const lineGap = median(gaps.filter(g => Math.abs(g - mode) <= 0.5)) || median(gaps) || bodySize * 1.2;
  return { lines, pageLabels, stats: { bodyFont, bodySize, lineGap, fontChars } };
}
