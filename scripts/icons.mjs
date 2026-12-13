/**
 * Picks a relevant Foundry core icon for an imported Charm (the "add a picture to signify
 * completion" step of the formatting guide). Every path below ships with Foundry VTT v14 core.
 * Order: words in the Charm's name, then its category, then its Ability/Attribute, then its type.
 */
const I = "icons/";

const NAME_WORDS = [
  [/\b(fire|flame|flames|burning|blaze|ember|inferno|pyre|scorch)/i, "magic/fire/beam-jet-stream-embers.webp"],
  [/\b(lightning|thunder|storm|spark|voltaic|volt|bolt)/i, "magic/lightning/bolt-forked-blue.webp"],
  [/\b(shadow|death|corpse|grave|bone|bones|necro|dead|ghost)/i, "magic/death/grave-tombstone-glow-teal.webp"],
  [/\b(time|moment|instant|hour|clock|chrono)/i, "magic/time/hourglass-tilted-glowing-gold.webp"],
  [/\b(eye|eyes|sight|gaze|vision|seeing|watch)/i, "magic/perception/eye-ringed-glow-angry-teal.webp"],
  [/\b(heart|blood)/i, "skills/wounds/anatomy-organ-heart-red.webp"],
  [/\b(fang|fangs|claw|claws|beast|wolf|fox|predator|hound)/i, "creatures/abilities/cougar-pounce-stalk-black.webp"],
  [/\b(poison|venom|toxin|venomous)/i, "skills/toxins/poison-bottle-corked-fire-green.webp"],
  [/\b(mask|masque|guise|face|disguise)/i, "magic/symbols/mask-yellow-orange.webp"],
  [/\b(gear|cog|clockwork|engine|machine|wire)/i, "magic/symbols/cog-orange-red.webp"],
  [/\b(sun|solar|light|radiant|radiance|dawn|day)/i, "magic/light/beam-rays-blue.webp"],
  [/\b(wing|wings|flight|soaring|sky)/i, "magic/control/buff-flight-wings-blue.webp"]
];

const CATEGORY = {
  defensive: "magic/defensive/shield-barrier-deflect-gold.webp",
  defense: "magic/defensive/shield-barrier-deflect-gold.webp",
  offensive: "skills/melee/blade-tip-orange.webp",
  offense: "skills/melee/blade-tip-orange.webp",
  mobility: "skills/movement/feet-winged-boots-glowing-yellow.webp",
  movement: "skills/movement/feet-winged-boots-glowing-yellow.webp",
  social: "skills/social/diplomacy-handshake-yellow.webp",
  influence: "skills/social/diplomacy-handshake-yellow.webp",
  "trickery and influence": "skills/social/diplomacy-handshake-yellow.webp",
  guile: "magic/symbols/mask-metal-silver-white.webp",
  subterfuge: "magic/perception/hand-eye-black.webp",
  illusion: "magic/symbols/mask-yellow-orange.webp",
  familiar: "creatures/abilities/cougar-pounce-stalk-black.webp",
  familiars: "creatures/abilities/cougar-pounce-stalk-black.webp",
  possession: "magic/control/buff-luck-fortune-rainbow.webp",
  senses: "magic/perception/eye-ringed-glow-angry-teal.webp",
  scrutiny: "magic/perception/eye-ringed-green.webp",
  "senses and scrutiny": "magic/perception/eye-ringed-glow-angry-teal.webp",
  warfare: "skills/targeting/crosshair-triple-strike-orange.webp",
  grappling: "skills/melee/hand-grip-staff-blue.webp",
  labor: "tools/smithing/hammer-sledge-steel-grey.webp",
  endurance: "magic/defensive/armor-stone-skin.webp",
  cognition: "skills/trades/academics-book-study-runes.webp",
  crafting: "tools/smithing/anvil.webp",
  healing: "magic/life/heart-cross-green.webp",
  metaphysical: "magic/symbols/elements-air-earth-fire-water.webp",
  sorcery: "magic/symbols/elements-air-earth-fire-water.webp",
  navigation: "tools/navigation/map-chart-tan.webp",
  resolve: "magic/defensive/armor-shield-barrier-steel.webp",
  universal: "magic/symbols/circle-ouroboros.webp"
};

const ABILITY = {
  archery: "skills/ranged/archery-bow-attack-yellow.webp",
  athletics: "skills/movement/figure-running-gray.webp",
  awareness: "magic/perception/eye-ringed-green.webp",
  brawl: "skills/melee/blood-slash-foam-red.webp",
  bureaucracy: "skills/trades/academics-merchant-scribe.webp",
  craft: "tools/smithing/anvil.webp",
  dodge: "magic/defensive/illusion-evasion-echo-purple.webp",
  integrity: "magic/defensive/armor-stone-skin.webp",
  investigation: "skills/trades/academics-investigation-study-blue.webp",
  larceny: "skills/social/theft-pickpocket-bribery-brown.webp",
  linguistics: "skills/social/diplomacy-writing-letter.webp",
  lore: "sundries/books/book-embossed-jewel-gold-purple.webp",
  martialarts: "skills/melee/hand-grip-staff-blue.webp",
  medicine: "magic/life/heart-cross-green.webp",
  melee: "skills/melee/blade-tips-triple-steel.webp",
  occult: "magic/symbols/circle-ouroboros.webp",
  performance: "magic/nature/instrument-recorder-leaves.webp",
  presence: "skills/social/intimidation-impressing.webp",
  resistance: "magic/defensive/armor-shield-barrier-steel.webp",
  ride: "skills/movement/feet-spurred-boots-brown.webp",
  sail: "tools/navigation/compass-brass-blue-red.webp",
  socialize: "skills/social/diplomacy-handshake.webp",
  stealth: "magic/perception/hand-eye-black.webp",
  survival: "magic/nature/leaf-elm-sparkle-glow-green.webp",
  thrown: "weapons/thrown/bolas-steel.webp",
  war: "skills/targeting/crosshair-triple-strike-orange.webp",
  strength: "skills/melee/hand-grip-hammer-spiked-blue.webp",
  dexterity: "skills/movement/feet-winged-boots-blue.webp",
  stamina: "magic/defensive/armor-stone-skin.webp",
  charisma: "skills/social/diplomacy-peace-alliance.webp",
  manipulation: "magic/symbols/mask-yellow-orange.webp",
  appearance: "magic/symbols/mask-metal-silver-white.webp",
  perception: "magic/perception/eye-slit-orange.webp",
  intelligence: "skills/trades/academics-book-study-runes.webp",
  wits: "magic/time/clock-stopwatch-white-blue.webp"
};

const TYPE = {
  evocation: "magic/symbols/cog-glowing-green.webp",
  martialarts: "skills/melee/hand-grip-staff-blue.webp"
};

const CIRCLE = {
  terrestrial: "magic/symbols/runes-star-blue.webp",
  celestial: "magic/symbols/rune-sigil-white-pink.webp",
  solar: "magic/symbols/runes-carved-stone-yellow.webp",
  ivory: "magic/death/skeleton-worn-skull-tan.webp",
  shadow: "magic/death/skull-energy-light-purple.webp",
  void: "magic/death/projectile-skull-fire-purple.webp"
};

export const ALL_ICON_PATHS = [...new Set([...NAME_WORDS.map(([, p]) => p), ...Object.values(CATEGORY), ...Object.values(ABILITY), ...Object.values(TYPE), ...Object.values(CIRCLE)])].map(p => I + p);

/** Spells: a word in the name first, else the icon of the spell's circle. */
export function pickSpellIcon({ name = "", circle = "terrestrial" } = {}) {
  for (const [re, path] of NAME_WORDS) if (re.test(name)) return I + path;
  return I + (CIRCLE[circle] ?? CIRCLE.terrestrial);
}

/** @returns {string} a Foundry core icon path */
export function pickIcon({ name = "", category = "", ability = "", charmtype = "" } = {}) {
  for (const [re, path] of NAME_WORDS) if (re.test(name)) return I + path;
  const cat = String(category).toLowerCase().trim();
  if (CATEGORY[cat]) return I + CATEGORY[cat];
  for (const [key, path] of Object.entries(CATEGORY)) if (cat.split(/\s+/).includes(key)) return I + path;
  if (ABILITY[ability]) return I + ABILITY[ability];
  if (TYPE[charmtype]) return I + TYPE[charmtype];
  return I + "magic/symbols/circle-ouroboros.webp";
}
