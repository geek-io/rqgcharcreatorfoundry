# RuneQuest: Glorantha Charactermancer for Foundry VTT

A Foundry VTT v14 module that walks you through adventurer creation for the **RuneQuest: Roleplaying in Glorantha** system ([rqg](https://github.com/sun-dragon-cult/fvtt-system-rqg), 6.x), step by step from homeland to a finished character sheet. It is built on the free [RuneQuest Glorantha Character Creator](https://github.com/DesilatorRx/runequest-glorantha-character-creator) web app, and every item it puts on your adventurer comes from the **RuneQuest: Glorantha Compendium** module.

- Module by: Geek IO Dev Team
- Requires: the **rqg** system 6.0 or later, Foundry VTT v14, and the **RuneQuest: Glorantha Compendium** (`runequestcompendiumfoundry`)

[Official Geek IO Discord Link](https://www.geek-io.net/discord)

All my work is always free, but a little bit of help is always appreciated!  
<a href="https://patreon.com/geekioshow"><img src="assets/Patreon-Logo.png" alt="All my work is always free, but a little bit of help is always appreciated" width="240"></a>

## Installation

In Foundry VTT v14, go to **Add-on Modules → Install Module**, paste this manifest URL into **Manifest URL**, and click **Install**:

```
https://github.com/geek-io/rqgcharcreatorfoundry/releases/latest/download/module.json
```

The module needs the **RuneQuest: Glorantha Compendium** as well; Foundry offers to install it at the same time.

The family history tables are the rulebook's text, so they are not in the download. Without them the Family & Passions step has no year-by-year roller: roll the history from your book and record the results there.

## How to use

1. Enable **RuneQuest: Glorantha Charactermancer** and **RuneQuest: Glorantha Compendium** in **Manage Modules**.
2. Click **Charactermancer** at the top of the Actors sidebar.
3. Work through the steps on the left. On Family & Passions, roll your family history year by year (or pick results). Each step lists what still needs doing, and the side panel shows what you have left to spend: Rune points, skill bonuses, spirit magic, silver.
4. On **Adventurer Sheet**, check the summary and click **Create adventurer**. The new actor opens with its characteristics, Runes, skills, Passions, cult, spirit and Rune magic, weapons, armor and gear filled in.

**Players.** With **Players can open the Charactermancer** on (Game Settings → Module Settings, on by default), players see the button too. A player without Foundry's "Create New Actors" permission can still finish an adventurer: a connected GM's client creates it and gives the player ownership, so a GM must be online.

**Saving and sharing.** Builds are not saved automatically: click **Save to chat** to post the build as a chat card, and anyone can click **Open in Charactermancer** on it to load their own copy. The GM can open any player's saved build, check it, and create it; the player owns the result. Closing with unsaved changes asks first. **Export JSON** and **Import JSON** (Concept step) use the web creator's file format, so a build started on the website can be finished here. **Start over** clears your build.

# v 0.1.5

**First public release.** The module can now be installed and updated from its manifest URL (see *Installation* above). The Charactermancer itself is the same as v0.1.4.

- The family history tables (`data/family-history.json`) are not part of the download, because they are the rulebook's text. Updating or reinstalling from the manifest URL replaces the module folder, so if you have that file, keep a copy and put it back afterwards.

# v 0.1.4

**Hover explanations.** Hover any of these to see what it does and how your number is built:

- **Characteristics** (Characteristics step): what each one represents and what it affects, such as damage bonus, hit points, strike ranks, ENC, magic points, the spirit magic limit and skill categories. Below that, how your value adds up: the roll or points, rune bonus, homeland, aging and POW sacrifice.
- **Derived values** (hit points, magic points, damage bonus, strike ranks, Max ENC and so on): the formula with your numbers.
- **Skill categories** (Characteristics step and the skill table's category headings): what the category covers, how major and minor characteristics set the modifier, and each characteristic's share.
- **Skills** (Skills step, every skill name): a short description of the skill, then its base chance, category modifier, and homeland, occupation, cult, family history and personal bonuses, plus any starting cap.
- Things you can hover are underlined with dots and marked with a ? icon. The descriptions are short summaries written for this module; the rulebook has the full rules.

# v 0.1.3

**Bonus rune points, easier to set.** On the Runes step:

- Each rune's bonus has **−** and **+** buttons (5 points a click) beside the number box.
- With the box selected, the **↑** and **↓** keys move 5 points (**Shift**+↑/↓ moves 1), and the box stays selected after each change, so you can keep pressing. You can still type a number.
- Neither the buttons nor the arrow keys go past your remaining points or the rune's limit.
- **Rune images** show beside each rune name. They come from the world's own rune items if you have them, otherwise from the RuneQuest Compendium.

# v 0.1.2

**Family history roller.** The Family & Passions step now rolls Step 2: Family History for you, so players don't need the book at the table.

- **Every year from 1582 to 1625**, for your grandparent, your parent and you, with the homeland and occupation modifiers applied to each D20 roll. Each result leads to its sub-tables (battles, campaigns, the Great Winter, Random Causes of Death, Random Boons), events that carry into the next year ("take part in the Siege of Nochet in 1623") are followed automatically, and an ancestor's rolls stop when they die.
- **Roll or pick:** roll each year, pick a result from the list, or press **Roll everything**. Roll everything skips years that are optional for your homeland; you can still roll those by hand. Re-roll or clear any result.
- **Choices stay with you:** where the book offers a choice (Hate (Chaos) or Hate (Lunar Empire), Honor or Devotion) you pick it, and you name the targets the book leaves open (a rival clan, an Elder Race, your deity, which defaults to your cult's god).
- **Applied automatically:** new Passions start at 60% (or +10% if you already have them, with the book's exceptions), and skill bonuses (Battle, Orate, Spirit Combat, Intrigue, Elder Race Lore), Reputation, plunder in Lunars and a god's extra Rune point are all added. Re-rolling takes the old result back. Passions from the history are marked *family*.
- **Also:** roll your grandparent's and parent's occupations on the Occupation table, choose a different family homeland, and roll your parents' siblings and your own. A rolled heirloom can be used as your family heirloom with one click.
- The adventurer's biography lists the family history year by year.
- **Random homeland** button on the Homeland step.
- **The tables come from your copy of the book.** `data/family-history.json` and the script that makes it (`tools/build_family_history.py`) hold Chaosium's text, so `.gitignore` keeps them out of the public repository, like the compendium's packs. Without the file, the roller is hidden and the step works as before.

**Saving to chat (no more autosave).**

- Builds are no longer saved automatically. **Save to chat** (in the left column and in the window's header menu) posts the build to chat. Anyone can click **Open in Charactermancer** on the card to load a copy, so the GM can open each player's saved adventurer and check it before creating it.
- When the GM creates an adventurer from a player's saved build, the player owns the new actor. The chat card says who the build is for.
- The left column shows whether the build has unsaved changes. Closing the window with unsaved changes asks whether to save to chat first, close without saving, or keep editing.
- Opening a saved build only asks for confirmation when your current build has unsaved changes.
- Drafts saved automatically by v0.1.0 and v0.1.1 are cleared.

# v 0.1.1

- **Fix: turning the module on no longer shows "Cannot use 'in' operator to search for 'id' in 1".** The Charactermancer asked Foundry for a compendium index field inside one the rqg system already indexes (`flags.rqg.documentRqidFlags`), which made the server's index query fail. It now only asks for fields the system doesn't already index.

# v 0.1.0

**First release: the Charactermancer.**

**The twelve steps** of the core rulebook's "Creating an Adventurer" chapter, as in the web creator:

- **Concept:** name, portrait, age, concept and notes; house rules for a stronger start (extra personal bonuses, Rune points, spirit magic, a higher skill cap, or the *Experienced* preset); rolled or point-buy characteristics.
- **Homeland:** the ten Core homelands with their skill bonuses, cultural weapons, Rune bonus and characteristic modifiers, plus tribes, cities and regions with their local modifiers. Weapon bonuses can be swapped to another weapon with GM approval.
- **Runes:** primary, secondary and tertiary elemental Runes, two Power or Form Runes at 75%, and 50 bonus points.
- **Characteristics:** roll each one or all at once, or type in table rolls; low-roll top-up, the Rune modifiers (one may go to CHA), and the derived values, category modifiers and hit points by location.
- **Family & Passions:** homeland passions, family history skill and Reputation bonuses.
- **Occupation:** all 20 occupations, with the ones suggested for your homeland first; skill bonuses, starting wealth and a favored passion.
- **Cult:** the cults common to your homeland and occupation (or all 23), starting skills, the +20%/+15% initiation bonuses, POW sacrifice for Rune points, and a favored passion.
- **Skills:** four +25% and five +10% personal bonuses, extra skills with a subject (languages, lores, crafts), and every skill with a per-source breakdown.
- **Magic:** spirit magic from your cult and its associated cults within your CHA, special Rune spells, and sorcery for Philosophers and Lhankor Mhy initiates.
- **Equipment:** your occupation's free starting kit and weapons, then everything else bought with your starting silver, with ENC and "on mount" storage. **Drop any weapon, armor or gear item** from a compendium or the Items sidebar onto the Equipment step to buy it too.
- **Other Information:** personal details, birth date from your Runes, family heirloom (roll D20 or pick), Reputation, and older adventurers (extra skill bonuses, Rune points and spirit magic, and aging).
- **Adventurer Sheet:** every rule check, a full summary, and **Create adventurer**.

**The compendium is the source of truth.**

- When it creates the actor, the Charactermancer copies each item from the RuneQuest: Glorantha Compendium (skills, Runes, Passions, the cult, spirit and Rune magic, weapons, armor, gear, and the Human hit locations from the species template) and puts the build's chance, points or quantity on top. Item descriptions and links come with them.
- Gear names, prices and ENC in the Equipment step come from the compendium. 199 of the web creator's 276 items match a compendium item; the rest (animals, mounts, some clothing and food) are marked *not in compendium* and become plain gear items.
- Spells, cults and gear link to their compendium entries: click a name to open it.
- The cult's common Rune magic is added by the rqg system itself when the cult is embedded; your special Rune spells are linked to the cult.
- Whatever silver is left becomes Lunars on the actor.

**Also:** the biography gets the concept, notes, homeland, occupation, cult, birth date, heirloom, scars, weapon swaps, sorcery and the starting kit's extras. The build is kept on the actor (flag `rqgcharcreatorfoundry.build`), so its JSON export can be imported again.

**Known gaps:** the rqg system has no sorcery items yet, so sorcery spells go in the biography. Lore skills with a subject (for example *Lore (Dragon Pass)*) have no compendium item and are made from the rules data. Only human adventurers for now; the compendium's elder race species templates are not offered yet.

**Credits:** the rules engine and rules data are the [RuneQuest Glorantha Character Creator](https://github.com/DesilatorRx/runequest-glorantha-character-creator) by DesilatorRx (MIT License), compiled to JavaScript in `scripts/vendor/rqgcc/` with its license. `tools/update-engine.sh` refreshes it and rebuilds the compendium item map (`scripts/data/compendium-map.js`).
