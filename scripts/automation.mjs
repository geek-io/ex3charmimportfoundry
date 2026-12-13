/**
 * Reads a Charm's rules text and proposes Exalted 3e system Dice Roll Triggers
 * (system.triggers.dicerollertriggers) for the mechanics the system can automate.
 *
 * Formula values follow the system's formula syntax (operators are separate
 * space-delimited tokens): "essence | 3" is (higher of Essence or 3),
 * "dexterity cap wits" is (lower of Dexterity or Wits), "-(essence)" negates.
 * See https://github.com/Aliharu/Foundry-Ex3/wiki/Formulas and
 * https://github.com/Aliharu/Foundry-Ex3/wiki/Dice-Roll-Triggers
 *
 * Conditional text ("If...", "Teamwork:", "With an Essence 2 repurchase...")
 * becomes a Yes/No prompt requirement so the bonus is only applied when the
 * player confirms the condition. Pure module (no Foundry APIs).
 */

const ATTRIBUTES = ["strength", "dexterity", "stamina", "charisma", "manipulation", "appearance", "perception", "intelligence", "wits"];
const ABILITIES = ["archery", "athletics", "awareness", "brawl", "bureaucracy", "craft", "dodge", "integrity", "investigation", "larceny",
  "linguistics", "lore", "martialarts", "medicine", "melee", "occult", "performance", "presence", "resistance", "ride", "sail",
  "socialize", "stealth", "survival", "thrown", "war"];
const STATS = new Set(["essence", ...ATTRIBUTES, ...ABILITIES, "evasion", "parry", "resolve", "guile", "soak", "hardness", "willpower", "initiative", "anima"]);
// Gambit names as printed -> the system's gambitType keys.
const GAMBITS = { disarm: "disarm", distract: "distract", grapple: "grapple", unhorse: "unhorse", knockback: "knockback", knockdown: "knockdown",
  pilfer: "pilfer", pull: "pull", "reveal weakness": "revealWeakness", bind: "bind", detonate: "detonate", goad: "goad", leech: "leech",
  "pile on": "pileon", riposte: "riposte", entangle: "entangle" };
// "(Alchemical's Wits)" is the Charm's owner; "(target's Essence)" reads the roll's target.
const SELF_OWNER = /^(?:her|his|their|its|the )?\s*(?:own\s+)?(?:(?:alchemical|infernal|solar|lunar|abyssal|sidereal|liminal|getimian|exigent|dragon-blooded|stylist|martial artist|sorcerer|necromancer|exalt|wielder|wearer|user|character|foxbinder|tamako)(?:['’]s)?\s+)/i;
const TARGET_OWNER = /^(?:the |her |his |their )?(?:target|enemy|opponent|foe)(?:['’]s)?\s+/i;
const NUMBER_WORDS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };

const EXPR = String.raw`(\((?:[^()]|\([^()]*\))+\)|\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten)`;

function statKey(word) {
  const k = word.toLowerCase().replace(/[^a-z]/g, "");
  return STATS.has(k) ? k : null;
}

/** Converts a printed quantity like "(higher of Essence or 3)" into a system formula. */
export function toFormula(raw) {
  if (raw === undefined || raw === null) return null;
  let s = String(raw).trim().replace(/[−–]/g, "-");
  if (/^\d+$/.test(s)) return s;
  if (NUMBER_WORDS[s.toLowerCase()]) return String(NUMBER_WORDS[s.toLowerCase()]);
  s = s.replace(/^\((.*)\)$/, "$1").replace(/[\[\]]/g, "").trim();
  if (/intimacy/i.test(s)) return "intimacy";
  let m;
  // "(Wits/2, rounded up)" -> "wits /> 2"; "(Anima ×2)" -> "anima * 2".
  if ((m = s.match(/^(.+?)\s*(?:\/|÷)\s*(\d+)(?:,?\s*round(?:ed|ing)?\s+(up|down))?$/i))) {
    const inner = toFormula(m[1]);
    if (inner === null) return null;
    return `${/\s/.test(inner) ? `(${inner})` : inner} ${m[3]?.toLowerCase() === "up" ? "/>" : "/<"} ${m[2]}`;
  }
  if ((m = s.match(/^(.+?)\s*[×x*]\s*(\d+)$/i))) {
    const inner = toFormula(m[1]);
    if (inner === null) return null;
    return `${/\s/.test(inner) ? `(${inner})` : inner} * ${m[2]}`;
  }
  if (SELF_OWNER.test(s)) return toFormula(s.replace(SELF_OWNER, ""));
  if (TARGET_OWNER.test(s)) {
    const stat = statKey(s.replace(TARGET_OWNER, ""));
    return stat ? `target-${stat}` : null;
  }
  if ((m = s.match(/^(higher|greater|lower|lesser) of (.+?) or (.+)$/i))) {
    const a = toFormula(m[2]);
    const b = toFormula(m[3]);
    if (a === null || b === null) return null;
    return /higher|greater/i.test(m[1]) ? `${a} | ${b}` : `${a} cap ${b}`;
  }
  // Sums/differences: "Essence + 1", "Dexterity + Stealth".
  const parts = s.split(/\s*([+-])\s*/).filter(p => p !== "");
  if (parts.length > 1) {
    const out = [];
    for (const p of parts) {
      if (p === "+" || p === "-") { out.push(p); continue; }
      const f = toFormula(p);
      if (f === null || /\s/.test(f)) return null;
      out.push(f);
    }
    if (out[0] === "-" || out[0] === "+") return null;
    return out.join(" ");
  }
  if (/^\d+$/.test(s)) return s;
  if (NUMBER_WORDS[s.toLowerCase()]) return String(NUMBER_WORDS[s.toLowerCase()]);
  return statKey(s);
}

function negate(f) {
  if (/^\d+$/.test(f)) return `-${f}`;
  return `-(${f})`;
}

function splitSentences(text) {
  return text.replace(/\s+/g, " ").split(/(?<=[.!?])\s+(?=[A-Z(•])/).map(s => s.trim()).filter(Boolean);
}

/** A condition prompt for a paragraph/sentence, or null when unconditional. */
function conditionFor(paragraph, sentence) {
  const p = paragraph.trim();
  const bullet = /^[•●▪*]\s*/.test(sentence) || /^[•●▪*]\s*/.test(p);
  sentence = sentence.replace(/^[•●▪\-*]\s*/, "");
  if (bullet && /^When\s/.test(sentence)) return `Condition: ${sentence.split(",")[0]}?`;
  let m;
  if ((m = p.match(/^Teamwork\s*:/i))) return "Teamwork: is the Teamwork condition met (your partner assisting)?";
  if ((m = p.match(/^With an? (Essence \d\+?|[A-Z][a-z]+ \d) repurchase/))) return `Have you purchased the ${m[1]} repurchase?`;
  if ((m = p.match(/^At (Essence \d\+?)/))) return `Do you have ${m[1]}?`;
  if ((m = sentence.match(/^(?:If|Once|While|Against|Unless)\s+([^,]{4,120}),/))) {
    const clause = m[0].replace(/,$/, "");
    return `Condition: ${clause}?`;
  }
  if (/\bcan choose to\b|\bmay choose to\b|\bcan instead\b/i.test(sentence)) return `Optional: ${sentence.slice(0, 140)}${sentence.length > 140 ? "…" : ""}`;
  return null;
}

const CHOICE_LABELS = { soak: "soak", hardness: "Hardness", defense: "Defense", damageDice: "damage", diceModifier: "bonus dice" };

const ABILITY_NAMES = ABILITIES.map(a => a === "martialarts" ? "Martial Arts" : a[0].toUpperCase() + a.slice(1));

/** Abilities named as "on Larceny, Stealth and Performance rolls". */
function rollAbilities(sentence) {
  const m = sentence.match(/\bon (?:any )?((?:(?:[A-Z][a-z]+(?: Arts)?)(?:,? (?:and|or) |, ))*[A-Z][a-z]+(?: Arts)?) rolls?\b/);
  if (!m) return [];
  return ABILITY_NAMES.filter(n => new RegExp(`\\b${n}\\b`).test(m[1])).map(n => n.toLowerCase().replace(/\s/g, ""));
}

/** Gambit types named in a sentence: "a distract or disarm gambit" -> ["distract", "disarm"]. */
function gambitTypes(sentence) {
  const m = sentence.match(/\b((?:(?:[a-z]+(?: [a-z]+)?)(?:,? (?:and|or) |, ))*[a-z]+(?: [a-z]+)?) gambits?\b/i);
  if (!m) return [];
  const text = m[1].toLowerCase();
  return Object.entries(GAMBITS).filter(([name]) => new RegExp(`\\b${name}\\b`).test(text)).map(([, key]) => key);
}

/**
 * @param {object} charm parsed charm ({ name, keywords, paragraphs | text })
 * @returns {{ triggers: object, summary: string[] }}
 */
export function buildTriggers(charm, { keyIds = {} } = {}) {
  const paraList = charm.paragraphs?.length
    ? charm.paragraphs.filter(p => !p.italic && !p.heading).map(p => ({ text: p.runs.map(r => r.text).join(""), key: p.key ?? null }))
    : String(charm.text ?? "").split(/\n\n+/).map(text => ({ text, key: null }));
  const keyOf = new Map(paraList.map(p => [p.text, p.key]));
  const paragraphs = paraList.map(p => p.text);
  const keywords = String(charm.keywords ?? "").toLowerCase();
  const found = [];

  const add = (sentence, paragraph, bonus, extra = {}) => {
    found.push({ sentence, paragraph, bonus, ...extra });
  };

  for (const paragraph of paragraphs) {
    for (const sentence of splitSentences(paragraph)) {
      const s = sentence.replace(/[−–]/g, "-");
      let m;
      // Ignore penalties that apply to someone else or to later rolls.
      // A gambit's "Initiative roll" is the system's damage roll for that attack.
      const gambitInit = /\bInitiative rolls?\b/i.test(s) && /\bgambits?\b/i.test(paragraph);
      const later = /\bnext (?:attempt|roll|turn|action)\b/i.test(s) || (!gambitInit && /\brolls? (?:her|his|their) Initiative\b|\bInitiative roll\b/i.test(s));
      const gambits = !gambitInit ? [] : gambitTypes(s).length ? gambitTypes(s) : gambitTypes(paragraph);
      const joinBattle = /\bon (?:a |her |his |their |all )?Join Battle\b/i.test(s);
      // Where a "+N dice / successes" bonus lands, read from the words after it.
      const landsOn = tail => {
        if (gambitInit) return /^[^.;]{0,40}\battack (?:rolls? )?and (?:the |its )?Initiative roll/i.test(tail) ? "both" : /^[^.;]{0,60}\bInitiative roll/i.test(tail) ? "gambit" : /^[^.;]{0,40}\battack roll/i.test(tail) ? "roll" : "gambit";
        if (/^\s*(?:of |to |on |for )?(?:the |a |an |her |his |their |its )?(?:(?:decisive|withering) )?damage rolls?\b/i.test(tail)) return "damage";
        return "roll";
      };
      const gambitExtra = { attackType: "gambit", gambits, triggerTime: "beforeDamageRoll" };

      // Double Ns (or "double 9s on the damage roll").
      for (const dm of s.matchAll(/\bdoubl(?:e|es|ing)\s+(\d{1,2})s\b(.{0,40})/gi)) {
        const face = Number(dm[1]);
        if (face < 7 || face > 10) continue;
        const damage = /^\s*on (?:a |the |its )?(?:decisive |withering )?damage/i.test(dm[2]);
        const attackType = /^\s*on (?:a |the )?decisive/i.test(dm[2]) ? "decisive" : /^\s*on (?:a |the )?withering/i.test(dm[2]) ? "withering" : null;
        add(sentence, paragraph, { effect: damage ? "doubleSuccess-damage" : "doubleSuccess", value: String(face) }, { attackType, triggerTime: damage ? "beforeDamageRoll" : "beforeRoll" });
      }

      // Reroll Ns until they fail to appear (failures only; rerolling successes is a penalty).
      if ((m = s.match(/\brerolls?\s+(\d{1,2})s(?:(?:,|,? and|,? or)\s+(\d{1,2})s)?(?:(?:,|,? and|,? or)\s+(\d{1,2})s)?\s+until they (?:fail to|cease to|no longer) appear/i))) {
        for (const f of [m[1], m[2], m[3]].filter(Boolean).map(Number)) {
          if (f >= 1 && f <= 6) add(sentence, paragraph, { effect: "rerollDieFace", value: String(f) });
        }
      }

      // Reroll successes equal to 1s (and 2s) — defensive.
      if ((m = s.match(/\breroll successes equal to 1s( and 2s)?(?:[^.]*?to a maximum of (?:her|his|their) (\(?[A-Za-z ]+\)?))?/i))) {
        add(sentence, paragraph, { effect: m[1] ? "triggerOnesAndTwos" : "triggerOnOnes", value: "rerollSuccesses" }, { opposed: true });
        const cap = m[2] ? toFormula(m[2].replace(/[()]/g, "")) : null;
        if (cap) add(sentence, paragraph, { effect: "triggerOnesCap", value: cap }, { opposed: true, sameTrigger: true });
      }

      // Bonus dice.
      for (const dm of s.matchAll(new RegExp(String.raw`\b(?:adds?|adding|gains?|gaining|with|grants?)\s+(?:an? additional\s+|up to\s+)?${EXPR}\s+(non-Charm\s+)?(?:bonus\s+)?(?:dice|die)\b(?!\s+penalty)`, "gi"))) {
        if (later) continue;
        const f = toFormula(dm[1]);
        if (!f) continue;
        const where = landsOn(s.slice(dm.index + dm[0].length));
        if (where === "gambit" || where === "both") add(sentence, paragraph, { effect: "damageDice", value: f }, gambitExtra);
        if (where === "damage") add(sentence, paragraph, { effect: "damageDice", value: f }, { triggerTime: "beforeDamageRoll" });
        if (where === "roll" || where === "both") {
          add(sentence, paragraph, { effect: dm[2] ? "nonCharmDiceModifier" : "diceModifier", value: f },
            gambitInit ? { attackType: "gambit", gambits } : { abilities: rollAbilities(s), rollType: joinBattle ? "joinbattle" : null });
        }
      }
      if ((m = s.match(/\b(?:adds?|adding)\s+(non-Charm\s+)?(?:bonus\s+)?dice equal to (?:the intensity of )?(?:her|his|their|an?) [^.]*?Intimacy/i))) {
        add(sentence, paragraph, { effect: m[1] ? "nonCharmDiceModifier" : "diceModifier", value: "intimacy" });
      }

      // Bonus successes.
      for (const dm of s.matchAll(new RegExp(String.raw`\b(?:adds?|adding|gains?|with)\s+${EXPR}\s+(non-Charm\s+|automatic\s+|bonus\s+)?success(?:es)?\b`, "gi"))) {
        if (later) continue;
        const f = toFormula(dm[1]);
        if (!f) continue;
        const kind = /non-Charm/i.test(dm[2] ?? "") ? "nonCharmSuccessModifier" : "successModifier";
        const attackType = /\bdecisive\b/i.test(s) && !/\bwithering\b/i.test(s) ? "decisive" : /\bwithering\b/i.test(s) && !/\bdecisive\b/i.test(s) ? "withering" : null;
        const where = landsOn(s.slice(dm.index + dm[0].length));
        if (where === "gambit" || where === "both") add(sentence, paragraph, { effect: "damageSuccessModifier", value: f }, gambitExtra);
        if (where === "damage") add(sentence, paragraph, { effect: "damageSuccessModifier", value: f }, { attackType, triggerTime: "beforeDamageRoll" });
        if (where === "roll" || where === "both") {
          add(sentence, paragraph, { effect: kind, value: f },
            gambitInit ? { attackType: "gambit", gambits } : { abilities: rollAbilities(s), attackType, rollType: joinBattle ? "joinbattle" : null });
        }
      }

      // "Each 10 on the Initiative roll also inflicts one level of decisive damage, maximum (Essence)."
      if ((m = s.match(new RegExp(String.raw`\b(?:each|every)\s+(?:rolled\s+)?10\s+on\s+(?:the|her|his|their|that)\s+(Initiative|damage|attack)\s+roll\s+(?:also\s+)?(?:inflicts?|deals?|causes?|adds?)\s+(?:one|a|an)\s+(?:additional\s+|automatic\s+)?(?:health\s+)?levels?\s+of\s+(?:\w+\s+)?damage(?:[^.]*?\b(?:maximum|max\.?|up to a maximum of)\s+(?:of\s+)?(?:(?:her|his|their|the stylist['’]s)\s+)?${EXPR})?`, "i")))) {
        const onDamageRoll = !/attack/i.test(m[1]);
        const cap = m[2] ? toFormula(m[2]) : null;
        const count = onDamageRoll ? "damagerollfaces-10" : "rollfaces-10";
        add(sentence, paragraph, { effect: "healthDamageLevels", value: cap ? `${count} cap ${cap}` : count },
          { attackType: gambitInit ? "gambit" : /\bdecisive\b/i.test(s) && !gambitInit ? "decisive" : null, gambits, triggerTime: onDamageRoll ? "afterDamageRoll" : "afterRoll" });
      }

      // Dice penalties imposed on an opponent's roll (opposing Charms).
      for (const dm of s.matchAll(/\b(?:imposing|imposes?|inflicting|inflicts?)\s+an?\s+-(\d+)\s+(?:dice\s+)?penalty\s+(?:on|to)\s+(?:the|his|her|their|an?|its)\s+(?:attempt|roll|attack|action)/gi)) {
        add(sentence, paragraph, { effect: "diceModifier", value: negate(dm[1]) }, { opposed: true });
      }
      if ((m = s.match(/\bpenalty increases to (\((?:[^()]|\([^()]*\))+\))/i))) {
        const f = toFormula(m[1]);
        if (f) add(sentence, paragraph, { effect: "diceModifier", value: negate(f) }, { opposed: true });
      }

      // Overwhelming.
      if ((m = s.match(new RegExp(String.raw`${EXPR}\s+Overwhelming`, "i")))) {
        const f = toFormula(m[1]);
        if (f) add(sentence, paragraph, { effect: "overwhelming", value: f }, { attackType: "withering" });
      }

      // Damage dice.
      for (const dm of s.matchAll(new RegExp(String.raw`\b(?:adds?|adding|gains?|deals?)\s+(?:\+)?${EXPR}\s+(?:bonus\s+|additional\s+|extra\s+)?(withering\s+|decisive\s+|raw\s+)?damage\b(?!\s+(?:roll|penalt))`, "gi"))) {
        const f = toFormula(dm[1]);
        if (!f) continue;
        const t = (dm[2] ?? "").trim().toLowerCase();
        add(sentence, paragraph, { effect: "damageDice", value: f }, { attackType: t === "withering" ? "withering" : t ? "decisive" : null, triggerTime: "beforeDamageRoll" });
      }

      // Ignore wound / roll penalties (not Defense penalties).
      if (!/Defense penalt|when defending/i.test(paragraph) && (m = s.match(new RegExp(String.raw`\b(?:ignores?|ignoring|negates?|negating)\s+${EXPR}\s+points?\s+of\s+(?!Defense)(?:wound\s+)?penalt`, "i")))) {
        const f = toFormula(m[1]);
        if (f) add(sentence, paragraph, { effect: "ignorePenalties", value: f });
      }

      // Defensive values (applied when used as an opposing Charm).
      if ((m = s.match(new RegExp(String.raw`\b(?:adds?|adding|gains?)\s+(?:\+)?${EXPR}\s+(?:armored\s+)?soak\b`, "i")))) {
        const f = toFormula(m[1]);
        if (f) add(sentence, paragraph, { effect: "soak", value: f }, { opposed: true, choice: /\bor gains?\b/i.test(s) });
      }
      if ((m = s.match(new RegExp(String.raw`\b(?:adds?|adding|gains?)\s+(?:\+)?${EXPR}\s+Hardness\b`, "i")))) {
        const f = toFormula(m[1]);
        if (f) add(sentence, paragraph, { effect: "hardness", value: f }, { opposed: true, choice: /\bsoak or gains?\b/i.test(s) });
      }
      for (const dm of s.matchAll(new RegExp(String.raw`\b(?:adds?|adding|gains?|increases? (?:her|his|their) (?:Evasion|Parry|Defense) by)\s+(?:\+)?${EXPR}\s+(?:to (?:her|his|their) )?(Evasion|Parry|Defense|Resolve|Guile)\b`, "gi"))) {
        const f = toFormula(dm[1]);
        if (!f) continue;
        const stat = dm[2].toLowerCase();
        add(sentence, paragraph, { effect: ["resolve", "guile"].includes(stat) ? stat : "defense", value: f }, { opposed: true });
      }

      // Onslaught.
      if (/\b(?:takes?|suffers?|inflicts?)\s+an?\s+(?:additional\s+)?point of onslaught/i.test(s)) {
        add(sentence, paragraph, { effect: "onslaughtAddition", value: "1" }, { attackType: "withering" });
      }

      // Lowering the target's Defense / difficulty.
      if ((m = s.match(new RegExp(String.raw`\b(?:reduces?|reducing|lowers?|lowering)\s+(?:the\s+)?(?:target's\s+|his\s+|her\s+|their\s+|the roll's\s+)?(?:Defense|Difficulty|Resolve|Guile)\s+by\s+${EXPR}`, "i")))) {
        const f = toFormula(m[1]);
        if (f) add(sentence, paragraph, { effect: "reduceDifficulty", value: f });
      }

      // Unblockable / undodgeable.
      if (/\b(?:is|becomes)\s+unblockable\b/i.test(s)) add(sentence, paragraph, { effect: "attackUnblockable", value: "true" });
      if (/\b(?:is|becomes)\s+undodgeable\b/i.test(s)) add(sentence, paragraph, { effect: "attackUndodgeable", value: "true" });
    }
  }

  // Keyword-only automation.
  if (/\bwithering-only\b/.test(keywords) && !found.some(f => f.attackType)) {
    for (const f of found) if (!f.opposed) f.attackType = "withering";
  }
  if (/\bdecisive-only\b/.test(keywords) && !found.some(f => f.attackType)) {
    for (const f of found) if (!f.opposed && f.bonus.effect !== "overwhelming") f.attackType = "decisive";
  }

  // Group into triggers: one per (paragraph condition, attack type, opposed, ability list, choice).
  const groups = new Map();
  let choiceIndex = 0;
  for (const f of found) {
    // Key paragraphs: strip the "Name (Craft 3, Essence 2):" lead before reading conditions.
    const upgrade = keyOf.get(f.paragraph) ?? null;
    const condition = conditionFor(upgrade ? f.paragraph.replace(/^[^:]{1,160}:\s*/, "") : f.paragraph, f.sentence.replace(/^[^:]{1,160}:\s*/, upgrade ? "" : "$&"));
    const abilities = (f.abilities ?? []).join(",");
    const key = f.choice ? `choice${choiceIndex++}` : [upgrade ?? "", condition ?? "", f.attackType ?? "", f.opposed ? "o" : "", abilities, f.triggerTime ?? "beforeRoll", (f.gambits ?? []).join(","), f.rollType ?? ""].join("|");
    let g = groups.get(key);
    if (!g) {
      g = { upgrade, condition: f.choice ? `${charm.name}: use the ${CHOICE_LABELS[f.bonus.effect] ?? f.bonus.effect} option?` : condition, attackType: f.attackType, opposed: f.opposed, abilities: f.abilities ?? [], gambits: f.gambits ?? [], rollType: f.rollType ?? null, triggerTime: f.triggerTime ?? "beforeRoll", bonuses: [], tags: [] };
      groups.set(key, g);
    }
    // Only one "double Ns" per trigger: later faces in the same paragraph are almost always
    // conditional upgrades ("at Essence 3, she doubles 8s"), and the system would apply the lowest.
    const single = ["doubleSuccess", "doubleSuccess-damage"].includes(f.bonus.effect) && g.bonuses.some(b => b.effect === f.bonus.effect);
    if (!single && !g.bonuses.some(b => b.effect === f.bonus.effect && b.value === f.bonus.value)) g.bonuses.push(f.bonus);
  }

  const triggers = {};
  const summary = [];
  let i = 0;
  const groupList = [...groups.values()];
  for (const g of groupList) {
    const requirements = [];
    let requirementMode = "";
    // Named gambits: one requirement each. Several can only be combined as "any of", so they stand alone.
    const anyGambit = g.gambits.length > 1 && !g.condition && !g.upgrade;
    if (anyGambit) { requirementMode = "or"; for (const t of g.gambits) requirements.push({ requirement: "gambitType", value: t }); }
    else if (g.gambits.length === 1) requirements.push({ requirement: "gambitType", value: g.gambits[0] });
    else if (g.attackType) requirements.push({ requirement: "attackType", value: g.attackType });
    if (g.rollType) requirements.push({ requirement: "rollType", value: g.rollType });
    if (g.opposed) requirements.push({ requirement: "charmFunctionType", value: "opposed" });
    else if (groupList.some(o => o.opposed)) requirements.push({ requirement: "charmFunctionType", value: "benefit" });
    if (g.abilities.length && !anyGambit) {
      if (g.abilities.length > 1 && !requirements.length && !g.condition) requirementMode = "or";
      if (requirementMode === "or" || g.abilities.length === 1) for (const a of g.abilities) requirements.push({ requirement: "ability", value: a });
    }
    if (g.upgrade) requirements.push({ requirement: "upgradeActive", value: keyIds[g.upgrade] ?? g.upgrade });
    if (g.condition) requirements.push({ requirement: "booleanPrompt", value: g.condition });
    g.requirements = requirements;
    g.requirementMode = requirementMode;

    let suffix = "";
    if (g.upgrade) suffix = ` (${g.upgrade})`;
    else if (g.condition?.startsWith("Teamwork")) suffix = " (Teamwork)";
    else if (/repurchase/.test(g.condition ?? "")) suffix = " (Repurchase)";
    else if (g.attackType === "gambit") suffix = g.triggerTime === "afterDamageRoll" ? " (Gambit 10s)" : g.triggerTime === "beforeDamageRoll" ? " (Gambit Initiative)" : " (Gambit)";
    else if (g.rollType === "joinbattle") suffix = " (Join Battle)";
    else if (g.attackType === "withering") suffix = " (W)";
    else if (g.attackType === "decisive") suffix = " (D)";
    else if (g.opposed) suffix = " (Defense)";
    if (groupList.length > 1 && !suffix) suffix = ` (${i + 1})`;
    const name = `${charm.name}${suffix}`;

    triggers[String(i)] = {
      name,
      triggerTime: g.triggerTime,
      actorType: "",
      requirementMode,
      bonuses: Object.fromEntries(g.bonuses.map((b, n) => [String(n), { effect: b.effect, value: b.value }])),
      requirements: Object.fromEntries(requirements.map((r, n) => [String(n), r]))
    };
    summary.push(`${name}: ${g.bonuses.map(b => `${b.effect}=${b.value}`).join(", ")}${requirements.length ? ` [${requirements.map(r => `${r.requirement}=${r.value}`).join("; ")}]` : ""}`);
    i++;
  }
  return { triggers, summary };
}
