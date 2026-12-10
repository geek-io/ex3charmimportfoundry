// Node test harness: node tools/test-parse.mjs items.json [short]
import fs from "fs";
import { buildLines } from "../scripts/layout.mjs";
import { parseCharms } from "../scripts/charm-parser.mjs";
import { detectDocumentType } from "../scripts/charm-builder.mjs";
const pages = JSON.parse(fs.readFileSync(process.argv[2])).map(p => ({ page: p.page, width: p.width, height: p.height, items: p.items.map(i => ({ str: i.s, x: i.x, y: i.y, w: i.w, h: i.h, font: i.f })) }));
const layout = buildLines(pages);
const res = parseCharms(layout);
const labels = { foxbinder: "Foxbinder", infernal: "Infernal", solar: "Solar", abyssal: "Abyssal", lunar: "Lunar", dragonblooded: "Dragon-Blooded", other: "Other" };
console.log(JSON.stringify(res.fonts), res.warnings, "docType:", detectDocumentType(res.documentText, labels));
for (const c of res.charms) {
  console.log(`\n=== ${c.name} [p${c.pageLabel}] {${c.section} / ${c.category}}${c.keys.length ? " keys: " + c.keys.join(" | ") : ""}`);
  console.log(`Cost: ${c.cost} | Mins: ${c.mins} | Type: ${c.type} | KW: ${c.keywords} | Dur: ${c.duration} | Pre: ${c.prerequisites}`);
  if (process.argv[3] !== "short") for (const p of c.paragraphs) console.log((p.italic ? "  [i] " : "  ") + p.runs.map(r => r.style === "bold" ? `**${r.text}**` : r.text).join(""));
}
console.log("\nTOTAL", res.charms.length);
