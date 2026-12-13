# Exalted 3e Charm Importer for Foundry VTT

A Foundry VTT v14 module for the *Exalted Third Edition* system (Aliharu's [Foundry-Ex3](https://github.com/Aliharu/Foundry-Ex3)). It reads a book PDF, finds every Charm in it and imports them into an Item compendium, organised **Book → Category → Charms in alphabetical order**, with their full descriptions and dice roll triggers for the Charms the system can automate.

- Module by: Geek IO Dev Team

[Official Geek IO Discord Link](https://www.geek-io.net/discord)  

All my work is always free, but a little bit of help is always appreciated!  
<a href="https://patreon.com/geekioshow"><img src="assets/Patreon-Logo.png" alt="All my work is always free, but a little bit of help is always appreciated" width="240"></a>

# v 0.1.10

**Charm upgrades are read whatever the book calls them, and the Liminals manuscript imports cleanly.**

- **Sutures are imported as upgrades.** Liminal Charms list their repurchases under "Sutures" the way Infernals use "Keys" and Alchemicals use "Submodules". Each Suture now becomes an upgrade on the Charm, shown one per line under a bold **Sutures** header with its name in bold.
- **Other names work too.** Any one-word header followed by entries like "Name (Appearance 4, Essence 2): …" is treated as an upgrade list, so a new Exalt type's name for them doesn't need its own update.
- **Triggers follow the upgrade.** Dice bonuses written inside a Suture only apply while that upgrade is switched on, the same as Keys.
- **Liminal Charm text is no longer lost.** In this manuscript the stat block, flavor text and rules share one font, which made the importer swallow the description into the prerequisites. Descriptions, paragraph breaks and bullet lists now come through.
- **Flavor text without italics.** When a book doesn't set the flavor text in its own font, the short opening line is still recognised and shown in italics.
- **Sub-headings become folders.** Liminal Charms are filed as Book > Manipulation > Influence / Guile / Subterfuge and Book > Perception > Senses / Scrutiny / Mysticism.
- Books that already imported correctly are unchanged.

# v 0.1.9

**More Charms get dice roll triggers.**

- **Gambit Charms are automated.** A bonus to "the Initiative roll of a gambit" is now added to the gambit's roll, limited to the gambits the Charm names. Finger-Stealing Feint, for example, adds (Essence) dice on distract and disarm gambits.
- **Damage from rolled 10s.** "Each 10 on the Initiative roll also inflicts one level of damage, maximum (Essence)" now deals those levels after the roll, counting the 10s and applying the maximum.
- **Halved values and Anima are understood.** Amounts like (Wits/2, rounded up), (Anima) or (Anima + 1) used to be skipped; they now become working formulas. This is most of the new automation in Alchemicals.
- **Bonuses to the damage roll go to the damage roll.** "Adds one die to the damage roll" and "adds an automatic success on the damage roll" used to be added to the attack roll.
- **Join Battle bonuses** only apply on Join Battle rolls.
- **Named owners are read correctly.** "(Alchemical's Intelligence)" or "(stylist's Essence)" uses the character's own value; "(target's Essence)" uses the target's.
- In the five test books, Charms with triggers went from 201 to 224 of 558.
- Re-import a book with **Overwrite** ticked to update Charms you already have.

# v 0.1.8

**Sorcery and Necromancy spells are now imported.**

- **Spells are recognised.** The importer now reads spell blocks (name, Cost in sorcerous or necromantic motes or "Ritual", optional Keywords, Duration) and imports them as the system's Spell items, next to the Charms from the same PDF.
- **Circle, cost and Willpower filled in.** The circle comes from the "Terrestrial / Celestial / Solar Circle Spells" and "Ivory / Shadow / Void Circle Spells" headings. Mote cost, Willpower, keywords, duration, page number and summary are filled in.
- **Unusual costs stay visible.** Ritual spells, health-level costs and "either/or" costs (for example "15nm, 1wp or Ritual, 1wp") get a **Cost** line at the top of the description, because the sheet only has boxes for motes and Willpower.
- **Their own folders.** Spells go to **Book > Sorcery > Terrestrial Circle** (or **Necromancy > Ivory Circle**, and so on), in alphabetical order.
- **Same formatting as Charms.** Flavor text in italics, chunks separated by a blank line, and **Control**, **Distortion (10)** and **Reset** on their own lines with the tag name in bold. Spell names mentioned in another spell's text become links.
- **Summoned creatures keep their stat block.** Boxed text inside a spell, such as the Shadow Spy or the Unliving Tar, is kept at the end of the description, one entry per line with the labels in bold.
- **Each spell gets a picture** by its name or its circle.
- Fixed: a "Charm Concept" box inside a Martial Arts style is no longer taken for the style's name.
- Spells don't get dice roll triggers. Sorcerous Initiations and shaping rituals are not imported yet.

# v 0.1.7

**Charm descriptions now match the example layout in the formatting guide.**

- **Charm names in descriptions are links.** When a description mentions another Charm in the compendium (for example "She can use Magpie's Nest Resourcefulness…"), the name becomes a link you can click to open that Charm.
- **Tag lines:** only the tag name is bold, with the colon after it, for example "**Protean**: In shapes with Tiny Creature…".
- **Core effect first.** In a long rules paragraph, the first sentence (what the Charm does) gets its own line, with the details on the next line.
- **Limits get their own chunk.** A closing limit such as "The Lunar can't have more than (Essence) hidden routes…" or "This Charm can't enhance…" is separated by a blank line.
- **Submodules** under a singular "Submodule" heading are now recognised as Charm upgrades and listed one per line, with every submodule name in bold.
- Re-import a book with **Overwrite** ticked to update Charms you already have.

# v 0.1.6

**Imported Charms now follow Nexus Flamehart's Exalted Charm Formatting Guide.**

- **Readable descriptions.** The opening flavor text is in italics. Chunks of text are separated by a blank line, and extra mechanics inside a chunk (withering and decisive effects, repurchases, "Alternatively…") start on their own line.
- **Tags on their own line, in bold.** Teamwork, Reset, Special, Metropolis, Totemic, Protean, Archetype, Mastery, Terrestrial and similar tags always start a new line with the tag name in bold. Keys and Submodules are listed one per line under their header.
- **A picture for every Charm.** Each Charm gets a matching Foundry core icon, picked from its name, category and Ability (shields for defense, blades for attacks, eyes for perception and so on), instead of the default icon.
- **Summary filled in.** The "Summary" box in the Other tab gets a one or two sentence summary from the start of the Charm's rules text.
- **Listing names.** Martial Arts Charms are listed under their style (for example "Live Wire Style") and Evocations under the artifact (for example "Voltspindle Evocations").
- **More Prerequisite Charms linked.** Prerequisites now also link to Charms of the same type imported from other books in the compendium, so a supplement can link back to a core book. Anything that can't be linked stays in the text box.
- Dice roll triggers are unchanged. Re-import a book with **Overwrite** ticked to update Charms you already have.

# v 0.1.5

**First GitHub release: install the module straight from Foundry.**

- **Install with a manifest link.** In Foundry's **Install Module** window, paste `https://github.com/geek-io/ex3charmimportfoundry/releases/latest/download/module.json`. Foundry will also see future versions as updates.
- Each release attaches the module zip, `module.json` and a `SHA256SUMS.txt` checksum file.
- The module's Foundry page now links to the GitHub repository, issue tracker and this changelog.
- No changes to importing: this is the same importer as v0.1.4.

# v 0.1.4

**Full-size books (such as Alchemicals: Forged by the Machine God) import without errors.**

- **Fixed: "validation errors: name may not be undefined".** Big books embed a fresh set of fonts in every chapter, and the importer was losing the Charm names after the first chapter, so those Charms had no name and Foundry refused them. Fonts are now worked out Charm by Charm, and a Charm whose name can't be read is still imported, named after its PDF page, with a warning.
- **Martial Arts and Evocations are sorted properly.** Style and artifact headings are recognised in every chapter, so Martial Arts Charms go under **Martial Arts > the style** and Evocations under **Evocation > the artifact**, with their own Charm types.
- **Ability folders.** Charms with an Ability or Attribute minimum get it as a folder level, for example **Alchemical > Appearance > Influence** or **Martial Arts > Live Wire Style**. Alchemical "Sorcery" Charms stay Alchemical.
- **Submodules** whose names are set in italics, or that lack the colon after the name, are recognised as Charm upgrades. Stat-block labels in summoned creatures are no longer mistaken for upgrades.
- **No missing or doubled text:** lines the PDF prints twice appear once, and paragraph lines in a different font variant are kept. Prerequisite lists that wrap across a line or page stay together.
- A trigger now adds at most one "double Ns" bonus; later faces in the same paragraph (such as "at Essence 3, she doubles 8s") are left in the description.
- Tested on Alchemicals: Forged by the Machine God (409 pages): 405 Charms, 141 with dice roll triggers. The Foxbinder and Infernals results are unchanged or better.

# v 0.1.3

**Word-style manuscripts (such as the Infernals draft) import cleanly.**

- **No more "incomplete stat block" warnings.** Cost, Mins and Type lines set in a different font from the other stat lines are now read, so every Charm gets its cost, Ability, Essence and Type. Prerequisite lists that wrap onto a second line are kept whole.
- **Keys become Charm upgrades.** A Charm's **Keys** (or Submodules) are added to its Upgrades tab, and dice roll triggers that come from a Key only apply while that upgrade is switched on. The Keys stay in the description with their names in bold.
- **Exalt type from the whole book.** When the headings don't name the Exalt type, the importer picks the one the book names most often, so Infernal Charms are typed as Infernal.
- **Cleaner descriptions:** each bullet point and each bold-led paragraph starts on its own line, and the page number falls back to the PDF page when the book prints none.
- Tested on the Infernals draft manuscript: 89 Charms found with full stat blocks, 37 with dice roll triggers. The Foxbinder results are unchanged.

# v 0.1.2

**Fix: PDFs can be scanned.** Scanning no longer stops with "Could not read the PDF: pdf.destroy is not a function" (the bundled pdf.js 6 closes documents differently).

# v 0.1.1

**Fixes from first testing.**

- **The importer window opens.** Clicking the button no longer fails with "Cannot set property state of ApplicationV2".
- **The button is now in the system's own importer.** Open the Exalted Template Importer from the Items sidebar and click **Import Charms (PDF)** at the top. The separate sidebar buttons are gone.
- **The compendium is created when the module is activated.** The **Ex3 Imported Charms** world compendium appears as soon as a GM loads the world with the module on, ready for imports.

# v 0.1.0

**First release: PDF Charm import with descriptions and dice roll triggers.**

- **Import Charms (PDF)** button (GM only). The PDF is read locally with a bundled copy of pdf.js; nothing is uploaded anywhere.
- **Finds every Charm** by its stat block (Cost / Mins / Type / Keywords / Duration / Prerequisite Charms), reading two-column pages in the right order and skipping sidebars, stat blocks, running headers and page numbers. Charms split across columns or pages are joined back together.
- **Compendium layout:** Book → Category → Charms, sorted alphabetically. The category is the book's section heading (Defensive, Familiar, Illusion…) or the Charm's Ability (Archery, Melee…). When one import holds more than one Exalt type, an Exalt-type folder sits between the book and the categories.
- **Every field filled in:** name, Charm type (Foxbinder, Solar, Dragon-Blooded… detected from the headings, or chosen by hand), Ability and rating, Essence, Type, Duration, Keywords, cost (motes, Willpower, Initiative, anima, Limit, health, XP; surcharges stay in the cost text), page number, and the same commit/activatable/scene-end handling as the system's own Charm importer.
- **Full descriptions:** flavor text in italics, bold rule labels (Teamwork:, Reset:, withering/decisive) and bullet lists kept. Hyphenation across lines is undone and ligatures the PDF lost ("e ect", "su er") are repaired.
- **Prerequisites linked:** Prerequisite Charms from the same book are linked as real Charm prerequisites (including names with commas such as *Honest Face, Wicked Grin* and repeats such as *(x2)*). Anything else stays as prerequisite text.
- **Dice roll triggers** (Automations tab) for Charms whose text maps onto the system's trigger bonuses: double 9s/10s (also on damage), reroll faces until they fail to appear, bonus dice and non-Charm dice, bonus successes, ignore penalties, Overwhelming, damage dice, onslaught, soak, Hardness, Defense, Resolve and Guile for defensive Charms, dice penalties on the opponent's roll, and rerolling the attacker's 1s/2s. Values use the system formula syntax, e.g. `essence | 3` for (higher of Essence or 3) and `dexterity cap wits` for (lower of Dexterity or Wits).
- Triggers carry the matching requirements: withering/decisive attack type, opposing-Charm vs benefit, the Abilities named in the text, and a Yes/No prompt when the bonus only applies sometimes (Teamwork, "If…", optional choices, repurchases).
- Tested on *Miracles of the Divine Flame* (The Foxbinder of Shifune): all 47 Charms found, 17 of them with dice roll triggers.
- **Re-importing** the same book updates its Charms in place (or skips them if you untick **Overwrite**).

# How to use

1. Install the module from **Install Module** with the manifest URL `https://github.com/geek-io/ex3charmimportfoundry/releases/latest/download/module.json`, then enable it in a world using the Exalted Third Edition system.
2. As GM, open the system's **Template Importer** from the Items sidebar and click **Import Charms (PDF)** at the top.
3. Choose the PDF. Optionally limit the PDF pages (for example `38-53`), set the book name (it becomes the top compendium folder) and the Charm type (auto-detected from the book's headings).
4. Click **Scan PDF**, review the Charms found (click a name to see its description and triggers, untick any you don't want) and click **Import to Compendium**.

The Charms appear in the **Ex3 Imported Charms** world compendium (or a world Item compendium you pick) and in the system's Compendium Browser / Item Search.
