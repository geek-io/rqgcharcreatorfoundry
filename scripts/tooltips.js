/**
 * Hover explanations for characteristics, skill categories and skills.
 * Each tooltip says what the thing is for, then shows how this adventurer's number is built
 * (from the vendored engine's breakdowns). Descriptions are short summaries written for this module;
 * the rulebook has the full rules.
 */
import { esc } from "./constants.js";
import { CATEGORY_NAMES, CHAR_LONG, CHAR_NAMES, categoryModParts } from "./vendor/rqgcc/engine/calc.js";
import { charBreakdown, derivedBreakdown, skillBreakdown } from "./vendor/rqgcc/engine/breakdown.js";

/* ------------------------------------------------------------------ characteristics */

const CHAR_INFO = {
  str: {
    about: "Raw physical power: lifting, pushing, carrying, and how hard you hit.",
    feeds: ["Damage bonus (with SIZ)", "Max ENC (average of STR and CON, never more than STR)", "Agility and Manipulation skills (minor)"]
  },
  con: {
    about: "Health, stamina and toughness.",
    feeds: ["Hit points (CON, adjusted by SIZ and POW)", "Healing rate", "Max ENC (with STR)", "Resisting poison, disease and exhaustion"]
  },
  siz: {
    about: "Height and mass. Big bodies take more punishment but are easier to spot and less nimble.",
    feeds: ["Hit points (bonus or penalty)", "Damage bonus (with STR)", "SIZ strike rank (lower is faster)", "Agility (penalty when large)", "Stealth (penalty when large)"]
  },
  dex: {
    about: "Speed, coordination and fine control.",
    feeds: ["DEX strike rank (lower is faster)", "Dodge starts at DEX × 2, Jump at DEX × 3", "Agility, Manipulation, Stealth and weapon skills (major)"]
  },
  int: {
    about: "Reasoning, memory and the ability to learn. The one characteristic that does not grow with experience rolls.",
    feeds: ["Knowledge, Perception, Manipulation, Stealth and weapon skills (major)", "Communication (minor)", "Sorcery: how many spells you can hold in memory"]
  },
  pow: {
    about: "Spiritual strength, luck and the favor of the gods.",
    feeds: ["Magic points (equal to POW)", "Spirit combat damage (with CHA)", "Hit points (bonus when high)", "Magic skills (major); most other categories (minor)",
      "Can be sacrificed for Rune points; can rise through experience"]
  },
  cha: {
    about: "Force of personality, leadership and presence.",
    feeds: ["Communication skills (major); Magic (minor)", "Limits how many points of spirit magic you can know", "Spirit combat damage (with POW)"]
  }
};

/* ------------------------------------------------------------------ skill categories */

const CATEGORY_INFO = {
  agility: "Moving your whole body: climbing, dodging, riding, swimming.",
  communication: "Talking, persuading, performing and languages.",
  knowledge: "What you have learned: lore, crafts of the mind, healing and survival.",
  magic: "Dealing with spirits, worship and other magical abilities.",
  manipulation: "Using your hands: crafting, concealing, sleight of hand and unarmed tricks.",
  perception: "Noticing things: listening, scanning, searching, tracking and reading people.",
  stealth: "Not being noticed: hiding and moving quietly.",
  melee: "Hand-to-hand weapons and unarmed attacks. Uses the Manipulation modifier.",
  missile: "Bows, slings and thrown weapons. Uses the Manipulation modifier.",
  shield: "Parrying with a shield. Uses the Manipulation modifier."
};

/* ------------------------------------------------------------------ skills */

const SKILL_INFO = {
  boat: "Handling small boats, canoes and rafts on rivers and lakes.",
  climb: "Climbing walls, cliffs, trees and ropes.",
  dodge: "Getting out of the way of attacks you see coming.",
  drive: "Driving a chariot or wagon (choose the vehicle).",
  jump: "Leaping across gaps and down from heights without getting hurt.",
  ride: "Staying in the saddle and controlling a mount (choose the animal). Your weapon skills on horseback can't exceed it.",
  swim: "Staying afloat and moving through water, even in armor.",
  act: "Pretending to be someone or feel something you don't.",
  art: "Making a work of art: painting, carving, poetry and the like (choose the art).",
  bargain: "Haggling over prices and trade.",
  charm: "Making people like you and want to help you.",
  dance: "Dancing well, including ritual and social dances.",
  disguise: "Changing your appearance to pass as someone else.",
  fast_talk: "Quick, confusing talk that gets people to agree before they think.",
  intimidate: "Getting your way through threats and force of presence.",
  intrigue: "Court politics, gossip and knowing who is plotting with whom.",
  orate: "Speaking to and swaying a crowd.",
  sing: "Singing, including the songs used in worship and storytelling.",
  speak_own: "Your native language.",
  speak_other: "Another language (choose it).",
  animal_lore: "Knowing animals: their habits, tracks and how to handle them.",
  battle: "Leading and fighting in mass battles; reading the field.",
  bureaucracy: "Working through officials, records and paperwork.",
  celestial_lore: "The sky: stars, planets, the calendar and their meanings.",
  cult_lore: "The myths, rites and secrets of one cult (choose it).",
  customs: "The manners, laws and traditions of a people (choose it).",
  draconic_lore: "The strange ways and history of dragons and dragonewts.",
  elder_race_lore: "Knowledge of one Elder Race: elves, dwarves, trolls and others (choose it).",
  evaluate: "Judging the worth of goods, treasure and trade items.",
  farm: "Growing crops and running a farmstead.",
  first_aid: "Treating wounds on the spot to stop bleeding and restore a few hit points.",
  game: "Games of chance and skill, and knowing when someone cheats.",
  herd: "Looking after herd animals.",
  homeland_lore: "The history, geography and people of a homeland (choose it).",
  alchemy: "Making potions and magical substances.",
  library_use: "Finding information in written collections.",
  lore: "Specialist knowledge of one subject (choose it).",
  manage_household: "Running a household or estate and its stores, staff and money.",
  mineral_lore: "Rocks, metals, gems and where to find them.",
  peaceful_cut: "Killing and butchering an animal in the proper, respectful way.",
  plant_lore: "Plants: which are useful, which are dangerous, and where they grow.",
  read_write: "Reading and writing one script or language (choose it).",
  shiphandling: "Commanding and sailing a large ship.",
  underworld_lore: "The world below: the realms of darkness and the dead.",
  survival: "Finding food, water and shelter in the wild.",
  river_lore: "Rivers: their currents, gods and spirits.",
  treat_disease: "Diagnosing and treating illness.",
  treat_poison: "Recognizing and treating poisons and venoms.",
  meditate: "Calming and focusing the mind; helps with magic and resisting distraction.",
  prepare_corpse: "Funeral rites that keep the dead from rising and send their spirits on.",
  sense_assassin: "A magical sense for someone planning to kill you.",
  sense_chaos: "A magical sense for the presence of Chaos.",
  spirit_combat: "Fighting spirits on the spirit plane; also used to bind and dismiss them.",
  spirit_dance: "Rhythmic ritual dancing used to reach the spirit world.",
  spirit_lore: "Knowing spirits: their kinds, names and what they want.",
  spirit_travel: "Moving and finding your way on the spirit plane.",
  understand_herd_beast: "Sensing the feelings and needs of herd animals.",
  worship: "Leading or taking part in worship of a deity; used in ceremonies and to regain Rune points (choose the deity).",
  conceal: "Hiding objects, on yourself or somewhere else.",
  craft: "Making things by hand: smithing, weaving, carpentry and so on (choose the craft).",
  devise: "Building and taking apart mechanisms, traps and locks.",
  martial_arts: "Trained unarmed fighting that doubles unarmed damage.",
  play_instrument: "Playing music on an instrument (choose it).",
  sleight: "Sleight of hand: pickpocketing, palming and other tricks.",
  insight: "Reading people: telling truth from lies and spotting what someone wants (choose the species).",
  listen: "Hearing faint or distant sounds.",
  scan: "Looking over an area to spot something out of place.",
  search: "Carefully examining a place to find hidden things.",
  track: "Following the trail of people or animals.",
  hide: "Staying out of sight.",
  move_quietly: "Moving without being heard."
};

const WEAPON_INFO = {
  melee: "Attacking and parrying with this weapon.",
  missile: "Attacking with this ranged weapon; missile weapons can't parry.",
  shield: "Parrying with this shield; a shield can also bash."
};

/* ------------------------------------------------------------------ rendering */

const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "±0");

function rowsTable(rows) {
  return `<table class="rqgcm-tip-rows">${rows.map(r => `<tr class="${r.strong ? "total" : ""}${r.dim ? " dim" : ""}"><td>${esc(r.label)}</td><td>${esc(r.value)}</td></tr>`).join("")}</table>`;
}
function wrap(title, body) {
  return `<div class="rqgcm-tip"><h4>${title}</h4>${body}</div>`;
}
/** The attributes for an element: an HTML tooltip with its own styling. */
export function tipAttr(html) {
  return ` data-tooltip-html="${esc(html)}" data-tooltip-class="rqgcm-tooltip"`;
}

/** How a characteristic works, and how this one was built. */
export function charTip(c, ch) {
  const info = CHAR_INFO[ch];
  const b = charBreakdown(c, ch);
  return wrap(`${CHAR_NAMES[ch]} — ${CHAR_LONG[ch]}`,
    `<p>${esc(info.about)}</p><b>Affects</b><ul>${info.feeds.map(f => `<li>${esc(f)}</li>`).join("")}</ul>`
    + `<b>Your ${CHAR_NAMES[ch]}</b>${rowsTable(b.rows)}`);
}

/** How a skill category modifier is worked out. */
export function categoryTip(c, cat) {
  const parts = categoryModParts(c, cat);
  const total = parts.reduce((s, p) => s + p.mod, 0);
  const rows = parts.map(p => ({ label: `${CHAR_NAMES[p.ch]} ${p.value}`, value: signed(p.mod) }));
  rows.push({ label: `${CATEGORY_NAMES[cat]} modifier`, value: signed(total), strong: true });
  return wrap(`${CATEGORY_NAMES[cat]} skills`,
    `<p>${esc(CATEGORY_INFO[cat] ?? "")}</p>`
    + `<p class="dim">Every skill in the category adds this modifier. Each characteristic counts as major or minor. Major: −10 at 1–4, −5 at 5–8, nothing at 9–12, then +5 for every 4 points (or part) over 12. Minor: −5 at 1–4, nothing at 5–16, then +5 for every 4 points (or part) over 16. Some characteristics count against the category (SIZ in Agility and Stealth, POW in Stealth).</p>`
    + rowsTable(rows));
}

/** What a skill is for, and how its value is built. `line` is one of the engine's skill lines. */
export function skillTip(c, line) {
  const s = line.skill;
  const about = SKILL_INFO[s.id] ?? WEAPON_INFO[s.category] ?? "";
  const b = skillBreakdown(c, line);
  return wrap(`${esc(line.name)} <span class="dim">· ${esc(CATEGORY_NAMES[s.category] ?? "")}</span>`,
    (about ? `<p>${esc(about)}</p>` : "")
    + `<p class="dim">Base chance, plus the ${esc(CATEGORY_NAMES[s.category] ?? "category")} modifier, plus bonuses from your homeland, occupation, cult, family history and your own choices. Roll D100 equal to or under the total to succeed.</p>`
    + rowsTable(b.rows) + (b.note ? `<p class="dim">${esc(b.note)}</p>` : ""));
}

/** How a derived number (hit points, damage bonus, …) is worked out. */
export function derivedTip(c, key, title) {
  const b = derivedBreakdown(c, key);
  if (!b) return "";
  return wrap(esc(title), rowsTable(b.rows) + (b.note ? `<p class="dim">${esc(b.note)}</p>` : ""));
}
