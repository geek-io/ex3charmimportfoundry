import fs from "fs";
import { buildLines } from "../scripts/layout.mjs";
import { parseCharms } from "../scripts/charm-parser.mjs";
import { buildTriggers, toFormula } from "../scripts/automation.mjs";
const pages = JSON.parse(fs.readFileSync(process.argv[2])).map(p => ({ page: p.page, width: p.width, height: p.height, items: p.items.map(i => ({ str: i.s, x: i.x, y: i.y, w: i.w, h: i.h, font: i.f })) }));
const { charms } = parseCharms(buildLines(pages));
const extra = [{ name: "Elegant Executioner’s Art", keywords: "Dual", text: "The deathknight draws in close.\n\nThe Abyssal can use this Charm when she attacks from close range.\n\nA withering attack’s Accuracy is calculated as if it had been made from short range, and it adds (higher of Essence or 3) Overwhelming.\n\nA decisive attack adds a non-Charm success on the attack roll." },
 { name: "Test Excellent Strike", keywords: "", text: "The Solar rerolls 1s until they fail to appear, and adds (Essence) dice to the attack. She doubles 9s on the decisive damage roll." }];
let n = 0;
for (const c of [...charms, ...extra]) { const { summary } = buildTriggers(c); if (summary.length) { n++; console.log(`\n# ${c.name}`); summary.forEach(s => console.log("  " + s)); } }
console.log("\nautomated:", n, "/", charms.length + extra.length);
for (const t of ["(higher of Essence or 3)", "(lower of Dexterity or Wits)", "(Essence +1)", "(Essence + 1)", "two", "(Wits)", "(higher of Dodge or Larceny)", "(Attribute + 1)"]) console.log(t, "=>", toFormula(t));
