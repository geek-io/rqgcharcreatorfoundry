/**
 * The Charactermancer window: the web creator's twelve steps as a Foundry ApplicationV2.
 *
 * The adventurer (`this.c`) is a Character in the web creator's format, so its rules engine (scripts/vendor/rqgcc)
 * computes every value. Each step renders to HTML here; controls talk back through four conventions:
 *   data-action="op" data-op="name" …   a button that runs OPS[name]
 *   data-change="name" …                an input or select whose new value goes to OPS[name]
 *   data-path="a.b" [data-dtype=Number] an input that sets a field of the adventurer
 *   data-ui="key"                       window-only state (search boxes, filters, tabs)
 */
import { MODULE_ID, esc } from "./constants.js";
import { compendiumActive, entryFor, findEntry, getCatalog, loadCatalog } from "./catalog.js";
import { FOUNDRY_RUNES } from "./vendor/rqgcc/data/foundryMap.js";
import { categoryTip, charTip, derivedTip, skillTip, tipAttr } from "./tooltips.js";
import { createActor, requestCreate } from "./apply.js";
import { adoptBuild, clearDraft, exportBuild, pickBuildFile, postSave } from "./storage.js";
import {
  GROUP_NAMES, WHO, clearStep, describeRow, emptyFamily, familyData, familyEffects, familyHomeland, groupsOf, loadFamilyData, occFor,
  resolveStep, rollAll, rollForRow, rollOccupation, rollSiblings, setStepField, syncFamily, timeline
} from "./family.js";
import { homelandPassions, newCharacter, uid } from "./state.js";
import { allIssues, extraItemsCost, silverLeft, familySilver } from "./summary.js";
import {
  BASE_CATEGORIES, CATEGORY_NAMES, CHAR_LONG, CHAR_NAMES, LOCATION_NAMES, RUNE_NAMES, applyRegionPassions, armorByLocation,
  availableSpiritSpells, birthDate, categoryMod, charBase, charRange, charValue, chooseFavored, commonRuneSpells, computeBudget,
  computeDerived, cultById, cultGrants, cultOf, cultStartingKeys, encCarried, encOver, encStowed, extraDecades, gearById, homelandOf,
  isPhilosopher, isSwappable, isUnraised, isWeaponSkill, kitGear, kitWeaponSkills, knownSpirit, loadedSkill, maxEnc, occupationById,
  occupationGrants, occupationKit, occupationOf, opposite, rankedElementals, regionOf, remaining, resolveKey, rollChar, rolledTotal,
  runeCharBonus, runeCharTargets, runeSpellById, runeValue, skillById, skillChoices, skillLines, skillName, sorceryCultOf,
  sorceryLines, sorceryMasteries, spiritSpellById, startingLimits, swapList, topUpAllowed, undoFavored, weaponsForSkill, withKit
} from "./vendor/rqgcc/engine/calc.js";
import { CHAR_DICE, EXPERIENCED_OPTIONS, RQG_OPTIONS, RULES, RUNE_CHAR } from "./vendor/rqgcc/engine/rules.js";
import { CHARS, ELEMENTAL_RUNES, LOCATIONS, POWER_PAIRS } from "./vendor/rqgcc/engine/types.js";
import { agingRequired } from "./vendor/rqgcc/engine/validate.js";
import { GEAR, RUNE_SPELLS, SKILLS, SPIRIT_SPELLS } from "./vendor/rqgcc/data/index.js";
import { allCults, allHomelands, allOccupations } from "./vendor/rqgcc/data/registry.js";
import { SUBJECT_SUGGESTIONS } from "./vendor/rqgcc/data/subjects.js";
import { SORCERY_RULES, SORCERY_RUNES, SORCERY_SPELLS, SORCERY_TECHNIQUES, maxMasteries } from "./vendor/rqgcc/data/sorcery.js";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

const STEPS = [
  { id: "concept", label: "Concept", icon: "fa-solid fa-lightbulb" },
  { id: "homeland", label: "Homeland", icon: "fa-solid fa-mountain-sun" },
  { id: "runes", label: "Runes", icon: "fa-solid fa-circle-nodes" },
  { id: "characteristics", label: "Characteristics", icon: "fa-solid fa-dice" },
  { id: "passions", label: "Family & Passions", icon: "fa-solid fa-heart" },
  { id: "occupation", label: "Occupation", icon: "fa-solid fa-hammer" },
  { id: "cult", label: "Cult", icon: "fa-solid fa-place-of-worship" },
  { id: "skills", label: "Skills", icon: "fa-solid fa-list-check" },
  { id: "magic", label: "Magic", icon: "fa-solid fa-wand-sparkles" },
  { id: "equipment", label: "Equipment", icon: "fa-solid fa-sack-dollar" },
  { id: "other", label: "Other Information", icon: "fa-solid fa-scroll" },
  { id: "sheet", label: "Adventurer Sheet", icon: "fa-solid fa-flag-checkered" }
];
const STANDARD = { destitute: "Destitute", poor: "Poor", free: "Free", noble: "Noble", petty_king: "Petty King" };
const KINDS = ["Devotion", "Fear", "Hate", "Honor", "Love", "Loyalty"];
const GEAR_CATS = [["melee", "Melee weapons"], ["missile", "Missile weapons"], ["shield", "Shields"], ["armor", "Armor"], ["gear", "Equipment"]];
const BOOK_POWER = { extraPersonal25: 0, extraPersonal10: 0, extraRunePoints: 0, extraSpiritMagic: 0, skillCap: 100 };
const HEIRLOOMS = [
  ["1", "Ancestor worshiped as a hero by your cult: Devotion (deity) or Loyalty (temple) (or +10%), Orate +5%, Reputation +5%."],
  ["2", "Famous hero ancestor: Orate +10%, Reputation +5%."],
  ["3", "Pot of woad for the Bless Woad spell, 1D6 points of potency."],
  ["4", "1D3 pots of rhino fat: each gives +1 armor on all locations for an hour (and smells awful)."],
  ["5", "Votive image of your god: +10% Worship (deity)."],
  ["6", "Dwarf brooch or buckle: 2-point spell matrix for Heal 2."],
  ["7", "Dragonewt figurine: 1-point spell matrix for Find (substance) of your choice."],
  ["8–11", "Magic POW storage crystal holding 2D6+3 magic points (or usable as a spirit-binding matrix)."],
  ["12", "Awakened small animal companion (3D6 INT, 3D6 POW) that speaks your language and knows 3 points of spirit magic."],
  ["13", "1D6 healing potions, each healing 1D10."],
  ["14", "Necklace worth 2D6×100 L."],
  ["15", "Ancient gold armband: 2-point spirit magic matrix, worth 2D6×100 L."],
  ["16", "Magical musical instrument: +20% Play Instrument."],
  ["17", "Fine weapon (+1 HP, double value) with a 2-point matrix for Bladesharp, Bludgeon, Multimissile, or Strength."],
  ["18", "Ingot of iron or another Rune metal, 1D3 ENC, ready to forge."],
  ["19", "Showy metal helmet (triple value) with a 2-point matrix for Countermagic, Protection, or Spirit Screen."],
  ["20", "Roll twice (roll twice more if this comes up again)."]
];
const WEEKDAYS = ["Freezeday", "Waterday", "Clayday", "Windsday", "Fireday", "Wildday", "Godsday"];

/* ==================================================================== HTML helpers */

const signed = (n) => (n > 0 ? `+${n}` : n === 0 ? "±0" : `−${-n}`);
const signedBlank = (n) => (n === 0 ? "" : n > 0 ? `+${n}` : `−${-n}`);
const lunars = (n) => `${Math.round(n * 10) / 10} L`;
const dice = (ch) => `${CHAR_DICE[ch].n}D6${CHAR_DICE[ch].bonus ? `+${CHAR_DICE[ch].bonus}` : ""}`;
const dataAttrs = (o = {}) => Object.entries(o).filter(([, v]) => v !== undefined && v !== null)
  .map(([k, v]) => ` data-${k.replace(/[A-Z]/g, m => `-${m.toLowerCase()}`)}="${esc(v)}"`).join("");

function section(title, body, aside = "") {
  return `<section class="rqgcm-card"><header class="rqgcm-card-head"><h3>${title}</h3><span class="spacer"></span>${aside}</header>${body}</section>`;
}
function hint(t) { return `<p class="rqgcm-hint">${t}</p>`; }
function pill(t, cls = "") { return `<span class="rqgcm-pill ${cls}">${t}</span>`; }
function pool(label, total, spent, unit = "") {
  const left = Math.round((total - spent) * 10) / 10;
  const cls = left < 0 ? "bad" : left === 0 ? "good" : "warn";
  return `<span class="rqgcm-pool"><span class="dim">${esc(label)}</span> <b class="${cls}">${left}${unit}</b><span class="faint"> / ${total}${unit}</span></span>`;
}
function btn(label, op, data = {}, { cls = "", disabled = false, title = "" } = {}) {
  return `<button type="button" class="${cls}" data-action="op"${dataAttrs({ op, ...data })}${disabled ? " disabled" : ""}${title ? ` data-tooltip="${esc(title)}"` : ""}>${label}</button>`;
}
/** The image for a rune: the world's own rune item first, then the compendium's, then the rqg system's. */
function runeImg(r) {
  const f = FOUNDRY_RUNES[r];
  const names = [f?.name, RUNE_NAMES[r]].filter(Boolean);
  const world = game.items?.find(i => i.type === "rune" && (i.getFlag?.("rqg", "documentRqidFlags")?.id === f?.rqid || names.includes(i.name)));
  return world?.img || findEntry({ rqid: f?.rqid, type: "rune", names })?.img || "";
}
/** − [number box] + : typed values go to OPS[op] on change; the buttons and the arrow keys step by `step`
 * (Shift+arrow by 1) and keep the box focused. `data` must identify the field (it also names the focus key). */
function numBox(op, data, value, { min = 0, max = 999, step = 1 } = {}) {
  const key = `${op}:${Object.values(data).join(":")}`;
  const down = Math.max(min, value - step), up = Math.min(max, value + step);
  return `<span class="rqgcm-stepper rqgcm-numbox">`
    + btn("−", "setNum", { num: op, ...data, value: down }, { cls: "ghost", disabled: value <= min })
    + `<input type="number" class="num" data-change="${op}"${dataAttrs(data)} data-num-key="${esc(key)}" data-step="${step}" min="${min}" max="${max}" value="${value}">`
    + btn("+", "setNum", { num: op, ...data, value: up }, { cls: "ghost", disabled: value >= max })
    + `</span>`;
}
/** − value + stepper for a numeric field at `path` (dot path into the adventurer). */
function stepper(path, value, { min = 0, max = 999, upDisabled = false, label = "" } = {}) {
  return `<span class="rqgcm-stepper"${label ? ` aria-label="${esc(label)}"` : ""}>`
    + btn("−", "bump", { path, delta: -1, min, max }, { cls: "ghost", disabled: value <= min })
    + `<span class="val">${value}</span>`
    + btn("+", "bump", { path, delta: 1, min, max }, { cls: "ghost", disabled: value >= max || upDisabled })
    + `</span>`;
}
function select(change, data, options, value, placeholder) {
  const opts = options.map(o => `<option value="${esc(o.value)}"${String(o.value) === String(value ?? "") ? " selected" : ""}${o.disabled ? " disabled" : ""}>${esc(o.label)}</option>`).join("");
  return `<select data-change="${change}"${dataAttrs(data)}>${placeholder !== undefined ? `<option value="">${esc(placeholder)}</option>` : ""}${opts}</select>`;
}
/** A grouped skill dropdown from skillChoices(). */
function skillSelect(change, data, choices, value, placeholder = "Choose a skill…") {
  const groups = [...new Set(choices.map(o => o.group ?? ""))];
  const body = groups.map(g => {
    const opts = choices.filter(o => (o.group ?? "") === g).map(o => `<option value="${esc(o.key)}"${o.key === value ? " selected" : ""}>${esc(o.name)}</option>`).join("");
    return g ? `<optgroup label="${esc(g)}">${opts}</optgroup>` : opts;
  }).join("");
  const missing = value && !choices.some(o => o.key === value) ? `<option value="${esc(value)}" selected>${esc(value)}</option>` : "";
  return `<select data-change="${change}"${dataAttrs(data)}><option value="">${esc(placeholder)}</option>${missing}${body}</select>`;
}
/** A compendium link: clicking opens the compendium item. */
function docLink(name, uuid) {
  if (!uuid) return esc(name);
  return `<a class="rqgcm-doc" data-action="openDoc" data-uuid="${esc(uuid)}" data-tooltip="Open in the compendium">${esc(name)}</a>`;
}
function choiceGrid(op, items, value) {
  return `<div class="rqgcm-choices">${items.map(i => `<button type="button" class="rqgcm-choice${i.id === value ? " selected" : ""}" data-action="op" data-op="${op}" data-id="${esc(i.id)}">
    <strong>${esc(i.name)}</strong>${i.blurb ? `<span class="blurb">${i.blurb}</span>` : ""}</button>`).join("")}</div>`;
}

/* ==================================================================== state changes */

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const get = (o, p) => foundry.utils.getProperty(o, p);
const set = (o, p, v) => foundry.utils.setProperty(o, p, v);

/** Each op gets (c, value, dataset, app) and returns a new adventurer, or nothing after changing it in place. */
export const OPS = {
  bump(c, _v, ds) {
    const cur = Number(get(c, ds.path) ?? 0);
    set(c, ds.path, clamp(cur + Number(ds.delta), Number(ds.min ?? 0), Number(ds.max ?? 999)));
  },
  preset(c, _v, ds) { Object.assign(c.options, ds.id === "experienced" ? EXPERIENCED_OPTIONS : BOOK_POWER); },
  rulesAsWritten(c) { c.options.charMethod = RQG_OPTIONS.charMethod; c.options.assignPoints = RQG_OPTIONS.assignPoints; },

  // Homeland
  pickHomeland(c, _v, ds) {
    if (c.homeland === ds.id) return;
    const old = new Set((homelandOf(c)?.passions ?? []).map(p => `${p.kind}|${p.target}`));
    const kept = c.passions.filter(p => !old.has(`${p.kind}|${p.target}`));
    Object.assign(c, { homeland: ds.id, homelandPicks: {}, region: "", regionPicks: {}, passions: [...homelandPassions(ds.id), ...kept] });
  },
  grantPick(c, v, ds) { set(c, `${ds.field}.${ds.index}`, v); if (ds.field === "cultStartPicks") c.cultPicks = []; },
  subjectPick(c, v, ds) { set(c, `${ds.field}.${ds.index}`, v.trim() ? `${ds.skill}:${v.trim()}` : ""); },
  swap(c, v, ds) {
    const key = `${ds.source}:${ds.index}`;
    c.swaps ??= {};
    if (!v) return;
    if (v === "__undo" || v === ds.original) delete c.swaps[key];
    else c.swaps[key] = v;
  },
  pickRegion(c, v) {
    const passions = c.region ? c.passions : applyRegionPassions(c, v, uid);
    Object.assign(c, { region: v, regionPicks: {}, passions: v ? passions : c.passions });
  },

  // Runes
  runeSlot(c, v, ds) {
    const runes = { ...c.runes };
    for (const s of ["primary", "secondary", "tertiary"]) if (s !== ds.slot && runes[s] === v && v) runes[s] = runes[ds.slot];
    runes[ds.slot] = v;
    c.runes = runes;
  },
  togglePower(c, _v, ds) {
    const r = ds.rune;
    if (c.powerPicks.includes(r)) { c.powerPicks = c.powerPicks.filter(x => x !== r); return; }
    const rest = c.powerPicks.filter(x => x !== opposite(r));
    if (rest.length >= RULES.powerRunePicks) return;
    c.powerPicks = [...rest, r];
  },
  runeBonus(c, v, ds) { c.runeBonus = { ...c.runeBonus, [ds.rune]: Math.max(0, Number(v) || 0) }; },
  clearRuneBonus(c) { c.runeBonus = {}; },

  // Characteristics
  rollAll(c) { c.topUp = {}; c.chars = Object.fromEntries(CHARS.map(ch => [ch, rollChar(ch)])); },
  rollOne(c, _v, ds) { c.chars = { ...c.chars, [ds.ch]: rollChar(ds.ch) }; },
  runeCha(c, v, ds) { c.runeCharToCha = { ...c.runeCharToCha, [ds.slot]: v === "cha" }; },

  randomHomeland(c) {
    const list = allHomelands();
    OPS.pickHomeland(c, undefined, { id: list[Math.floor(Math.random() * list.length)].id });
  },

  // Passions & history
  resetPassions(c) { c.passions = homelandPassions(c.homeland); c.favored = {}; },

  // Family history (Step 2): every fam* op is followed by syncFamily()
  famSet(c, v, ds) { c.family ??= emptyFamily(); c.family[ds.field] = v; },
  famRollOcc(c, _v, ds) { rollOccupation(c, ds.who); },
  famRoll(c, _v, ds) { resolveStep(c, Number(ds.year), Number(ds.index)); },
  famPickRow(c, v, ds) {
    if (v === "") return;
    const roll = rollForRow(c, Number(ds.year), Number(ds.index), Number(v));
    if (roll) resolveStep(c, Number(ds.year), Number(ds.index), roll);
  },
  famClear(c, _v, ds) { clearStep(c, Number(ds.year), Number(ds.index)); },
  famField(c, v, ds) { setStepField(c, Number(ds.year), Number(ds.index), ds.field, v ?? ds.value); },
  famRollAll(c) { rollAll(c); },
  famReset(c) { c.family = emptyFamily(); },
  famSiblings(c, _v, ds) { rollSiblings(c, ds.kind); },
  famHeirloom(c, _v, ds) {
    const r = Math.max(1, Math.min(20, Number(ds.roll)));
    const row = HEIRLOOMS.find(([k]) => { const [a, b] = k.split("–").map(Number); return r >= a && r <= (b || a); });
    if (row) c.info = { ...c.info, heirloom: `${r}: ${row[1]}` };
  },
  addPassion(c) { c.passions = [...c.passions, { uid: uid(), kind: "Love", target: "", value: RULES.basePassion }]; },
  passion(c, v, ds) {
    c.passions = c.passions.map(p => (p.uid === ds.uid ? { ...p, [ds.field]: ds.field === "value" ? clamp(Number(v) || 0, 0, 100) : v } : p));
  },
  passionDelta(c, _v, ds) { c.passions = c.passions.map(p => (p.uid === ds.uid ? { ...p, value: clamp(p.value + Number(ds.delta), 0, 100) } : p)); },
  removePassion(c, _v, ds) { c.passions = c.passions.filter(p => p.uid !== ds.uid); },
  addHistory(c) { c.historySkills = [...c.historySkills, { uid: uid(), key: "orate", bonus: 5, note: "" }]; },
  history(c, v, ds) {
    c.historySkills = c.historySkills.map(h => (h.uid === ds.uid ? { ...h, [ds.field]: ds.field === "bonus" ? clamp(Number(v) || 0, 1, 50) : v } : h));
  },
  removeHistory(c, _v, ds) { c.historySkills = c.historySkills.filter(h => h.uid !== ds.uid); },

  // Occupation & cult
  pickOccupation(c, _v, ds) {
    if (c.occupation === ds.id) return;
    return { ...withKit(undoFavored(c, "occupation"), ds.id, uid), occupation: ds.id, occupationPicks: {} };
  },
  favored(c, _v, ds) {
    const options = ds.slot === "occupation" ? occupationOf(c)?.passions : cultOf(c)?.passions;
    const o = options?.[Number(ds.index)];
    if (o) return chooseFavored(c, ds.slot, o, uid);
  },
  pickCult(c, _v, ds) {
    if (c.cult === ds.id) return;
    return { ...undoFavored(c, "cult"), cult: ds.id, cultStartPicks: {}, cultPicks: [], powSacrifice: 0, runeSpells: [], spiritMagic: [] };
  },
  cultPick(c, v, ds) { const picks = [...c.cultPicks]; picks[Number(ds.index)] = v; c.cultPicks = picks; },

  // Skills
  personal(c, v, ds) { const list = [...c[ds.field]]; list[Number(ds.index)] = v; c[ds.field] = list; },
  addSkill(c, _v, _ds, app) {
    const id = app.ui.addSkillId || "elder_race_lore";
    const subject = (app.ui.addSkillSubject ?? "").trim();
    if (!subject) return;
    const key = `${id}:${subject}`;
    if (!c.extraSkills.includes(key)) c.extraSkills = [...c.extraSkills, key];
    app.ui.addSkillSubject = "";
  },
  quickAdd(c, _v, ds) { if (!c.extraSkills.includes(ds.key)) c.extraSkills = [...c.extraSkills, ds.key]; },
  removeSkill(c, _v, ds) { c.extraSkills = c.extraSkills.filter(k => k !== ds.key); },

  // Magic
  spirit(c, _v, ds) {
    const points = Math.max(0, Number(ds.points));
    const rest = c.spiritMagic.filter(s => s.id !== ds.id);
    c.spiritMagic = points > 0 ? [...rest, { id: ds.id, points }] : rest;
  },
  toggleRuneSpell(c, _v, ds) {
    c.runeSpells = c.runeSpells.includes(ds.id) ? c.runeSpells.filter(x => x !== ds.id) : [...c.runeSpells, ds.id];
  },
  sorcery(c, _v, ds) {
    const list = c.sorcery[ds.field] ?? [];
    const max = Number(ds.max);
    const next = list.includes(ds.id) ? list.filter(x => x !== ds.id) : list.length < max ? [...list, ds.id] : list;
    const spiritMagic = ds.field === "cultSpells" && next.length ? [] : c.spiritMagic;
    c.sorcery = { ...c.sorcery, [ds.field]: next };
    c.spiritMagic = spiritMagic;
  },

  // Equipment
  buy(c, _v, ds) {
    const has = c.gear.find(g => g.id === ds.id && !g.kit);
    c.gear = has ? c.gear.map(g => (g === has ? { ...g, qty: g.qty + 1 } : g)) : [...c.gear, { uid: uid(), id: ds.id, qty: 1 }];
  },
  gearQty(c, _v, ds) {
    const v = Number(ds.qty);
    c.gear = v > 0 ? c.gear.map(x => (x.uid === ds.uid ? { ...x, qty: v } : x)) : c.gear.filter(x => x.uid !== ds.uid);
  },
  stow(c, _v, ds) { c.gear = c.gear.map(x => (x.uid === ds.uid ? { ...x, stowed: !x.stowed } : x)); },
  restoreKit(c) { c.gear = [...kitGear(c.occupation, c.kitPicks, uid), ...c.gear.filter(g => !g.kit || g.kitSkill)]; },
  kitChoice(c, v, ds) {
    const picks = { ...c.kitPicks, [ds.index]: v };
    c.kitPicks = picks;
    c.gear = [...kitGear(c.occupation, picks, uid), ...c.gear.filter(g => !g.kit || g.kitSkill)];
  },
  kitWeapon(c, v, ds) {
    c.gear = [...c.gear.filter(g => g.kitSkill !== ds.skill), ...(v ? [{ uid: uid(), id: v, qty: 1, kit: true, kitSkill: ds.skill }] : [])];
  },
  extraQty(c, _v, ds) {
    const v = Number(ds.qty);
    c.extraItems = v > 0 ? c.extraItems.map(x => (x.uid === ds.uid ? { ...x, qty: v } : x)) : c.extraItems.filter(x => x.uid !== ds.uid);
  },

  // Other information
  rollDay(c) { c.info = { ...c.info, birthDay: 1 + Math.floor(Math.random() * 7) }; },
  rollHeirloom(c) {
    const r = 1 + Math.floor(Math.random() * 20);
    const row = HEIRLOOMS.find(([k]) => { const [a, b] = k.split("–").map(Number); return r >= a && r <= (b || a); });
    c.info = { ...c.info, heirloom: `${r}: ${row[1]}` };
  },
  heirloom(c, _v, ds) {
    const text = `${ds.roll}: ${HEIRLOOMS.find(([k]) => k === ds.roll)?.[1] ?? ""}`;
    c.info = { ...c.info, heirloom: c.info.heirloom === text ? "" : text };
  },
  older(c, v, ds) { const list = [...c.olderPicks]; list[Number(ds.index)] = v; c.olderPicks = list; }
};

/* ==================================================================== the window */

export class Charactermancer extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "rqg-charactermancer",
    classes: ["rqgcm"],
    tag: "div",
    window: {
      title: "RuneQuest Charactermancer", icon: "fa-solid fa-user-plus", resizable: true,
      controls: [{ icon: "fa-solid fa-floppy-disk", label: "Save to chat", action: "saveToChat" }]
    },
    position: { width: 1220, height: 860 },
    actions: {
      op: Charactermancer.#onOp,
      goStep: Charactermancer.#onGoStep,
      nextStep: Charactermancer.#onNextStep,
      prevStep: Charactermancer.#onPrevStep,
      openDoc: Charactermancer.#onOpenDoc,
      pickImage: Charactermancer.#onPickImage,
      resetBuild: Charactermancer.#onReset,
      saveToChat: Charactermancer.#onSaveToChat,
      exportJson: Charactermancer.#onExport,
      importJson: Charactermancer.#onImport,
      createActor: Charactermancer.#onCreate
    }
  };

  static PARTS = {
    main: { template: `modules/${MODULE_ID}/templates/charactermancer.hbs`, scrollable: [".rqgcm-main", ".rqgcm-side"] }
  };

  constructor(options = {}) {
    super(options);
    // Builds are not saved automatically: Save posts the build to chat, where anyone (the GM to review it) can open it.
    this.c = options.build ? adoptBuild(options.build) : { ...newCharacter(), owner: game.user.id };
    this.dirty = false;
    clearDraft().catch(() => {}); // drafts from v0.1.0–0.1.1 are no longer used
    this.ui = { allCults: false, showAllSkills: false, anySpirit: false, gearCat: "melee", gearSearch: "", addSkillId: "elder_race_lore", addSkillSubject: "" };
    this.catalogReady = !!getCatalog();
    loadCatalog().then(() => { this.catalogReady = true; if (this.rendered) this.render(); }).catch(() => {});
    this.familyReady = !!familyData();
    loadFamilyData().then(() => { this.familyReady = true; if (this.rendered) this.render(); });
  }

  /* ------------------------------------------------------------ persistence */

  /** A change was made: mark the build unsaved and redraw. */
  commit() { this.dirty = true; this.render(); }

  /** Closing with unsaved changes asks first. */
  async close(options = {}) {
    if (this.dirty && !options.force) {
      const choice = await foundry.applications.api.DialogV2.wait({
        window: { title: "Unsaved changes" },
        content: "<p>This build has changes that are not saved. Save it to chat before closing?</p>",
        buttons: [
          { action: "save", label: "Save to chat and close", icon: "fa-solid fa-floppy-disk", default: true },
          { action: "discard", label: "Close without saving", icon: "fa-solid fa-trash" },
          { action: "cancel", label: "Keep editing", icon: "fa-solid fa-xmark" }
        ],
        rejectClose: false
      });
      if (!choice || choice === "cancel") return this;
      if (choice === "save") await this.saveToChat();
      if (choice === "discard") { this.c = { ...newCharacter(), owner: game.user.id }; this.dirty = false; }
    }
    return super.close(options);
  }

  async saveToChat() {
    this.c.player ??= game.user.id;
    await postSave(this.c);
    this.dirty = false;
    ui.notifications.info("Build saved to chat.");
    if (this.rendered) this.render();
  }

  /* ------------------------------------------------------------ context */

  async _prepareContext() {
    const c = this.c;
    if (!STEPS.some(s => s.id === c.step)) c.step = "concept";
    const issues = allIssues(c);
    const idx = STEPS.findIndex(s => s.id === c.step);
    const stepIssues = c.step === "sheet" ? [] : issues.filter(i => i.step === c.step);
    let body;
    try {
      body = this.#renderStep(c.step);
    } catch (err) {
      console.error(`${MODULE_ID} | step ${c.step} failed to render`, err);
      body = `<p class="bad">This step could not be shown: ${esc(err.message)}</p>`;
    }
    return {
      name: c.name || "New adventurer",
      img: c.img || "icons/svg/mystery-man.svg",
      steps: STEPS.map((s, i) => {
        const errs = issues.filter(x => x.step === s.id && x.severity === "error").length;
        const warns = issues.filter(x => x.step === s.id && x.severity === "warning").length;
        return { ...s, n: i + 1, active: s.id === c.step, errs, warns: errs ? 0 : warns };
      }),
      title: STEPS[idx].label,
      stepIssues: stepIssues.map(i => ({ ...i, error: i.severity === "error" })),
      body,
      side: this.#renderSide(),
      prevLabel: STEPS[idx - 1]?.label, nextLabel: STEPS[idx + 1]?.label,
      isFirst: idx === 0, isLast: idx === STEPS.length - 1,
      dirty: this.dirty,
      noCompendium: !compendiumActive(),
      catalogLoading: compendiumActive() && !this.catalogReady
    };
  }

  #renderStep(step) {
    switch (step) {
      case "concept": return this.#stepConcept();
      case "homeland": return this.#stepHomeland();
      case "runes": return this.#stepRunes();
      case "characteristics": return this.#stepCharacteristics();
      case "passions": return this.#stepPassions();
      case "occupation": return this.#stepOccupation();
      case "cult": return this.#stepCult();
      case "skills": return this.#stepSkills();
      case "magic": return this.#stepMagic();
      case "equipment": return this.#stepEquipment();
      case "other": return this.#stepOther();
      case "sheet": return this.#stepSheet();
    }
    return "";
  }

  /* ------------------------------------------------------------ side panel */

  #renderSide() {
    const c = this.c;
    const b = computeBudget(c);
    const d = computeDerived(c);
    const row = (label, p, unit = "") => {
      const left = Math.round((p.total - p.spent) * 10) / 10;
      const pct = p.total > 0 ? Math.min(100, (p.spent / p.total) * 100) : 0;
      return `<div class="rqgcm-budget"><div class="line"><span class="dim">${esc(label)}</span><span class="spacer"></span><b class="${left < 0 ? "bad" : left === 0 ? "good" : ""}">${left}${unit}</b></div>
        <div class="bar"><div class="fill${left < 0 ? " over" : ""}" style="width:${pct}%"></div></div></div>`;
    };
    const rows = [
      row("Power rune picks", b.powerPicks),
      row("Rune bonus points", b.runeBonus),
      c.options.charMethod === "assign" ? row("Characteristic points", b.assign) : "",
      b.topUp.total > 0 ? row("Low-roll points", b.topUp) : "",
      b.occupationPicks.total > 0 ? row("Occupation picks", b.occupationPicks) : "",
      b.cultPicks.total > 0 ? row("Cult skill bonuses", b.cultPicks) : "",
      row("Personal +25%", b.personal25),
      row("Personal +10%", b.personal10),
      b.spiritMagic.total > 0 ? row("Spirit magic points", b.spiritMagic) : "",
      b.runeSpells.total > 0 ? row("Rune spells", b.runeSpells) : "",
      b.silver.total > 0 ? row("Silver", { total: b.silver.total + familySilver(c), spent: b.silver.spent + extraItemsCost(c) }, " L") : ""
    ].join("");
    const glance = [
      ["Homeland", homelandOf(c)?.name ?? "—"], ["Occupation", occupationOf(c)?.name ?? "—"], ["Cult", cultOf(c)?.name ?? "—"],
      ...CHARS.map(ch => [CHAR_NAMES[ch], charValue(c, ch)]),
      ["Hit points", d.hp], ["Magic points", d.magicPoints], ["Damage bonus", d.damageBonus], ["DEX / SIZ SR", `${d.dexSR} / ${d.sizSR}`],
      ...(d.runePoints > 0 ? [["Rune points", d.runePoints]] : [])
    ].map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("");
    return `<h4>Remaining</h4>${rows}<h4>At a glance</h4><dl class="rqgcm-glance">${glance}</dl>`;
  }

  /* ------------------------------------------------------------ 1. concept */

  #stepConcept() {
    const c = this.c;
    const o = c.options;
    const presetIs = (p) => Object.keys(p).every(k => (o[k] ?? RQG_OPTIONS[k]) === p[k]);
    const who = `<div class="rqgcm-concept">
      <img class="rqgcm-portrait" src="${esc(c.img || "icons/svg/mystery-man.svg")}" data-action="pickImage" data-tooltip="Choose a portrait">
      <div class="rqgcm-form">
        <label>Name<input type="text" data-path="name" value="${esc(c.name)}" placeholder="e.g. Vasana"></label>
        <label>Age<input type="number" data-path="age" data-dtype="Number" min="12" max="99" value="${c.age}"></label>
        <label class="wide">Concept<input type="text" data-path="concept" value="${esc(c.concept)}" placeholder="e.g. Sartarite noble's daughter, sworn to avenge her father"></label>
        <label class="wide">Notes & family history<textarea data-path="notes" rows="5">${esc(c.notes)}</textarea></label>
      </div></div>`;
    const powerAside = `${!presetIs(BOOK_POWER) && !presetIs(EXPERIENCED_OPTIONS) ? pill("custom") : ""}
      ${btn("Book default", "preset", { id: "book" }, { cls: `small${presetIs(BOOK_POWER) ? " selected" : ""}` })}
      ${btn("Experienced", "preset", { id: "experienced" }, { cls: `small${presetIs(EXPERIENCED_OPTIONS) ? " selected" : ""}` })}`;
    const num = (k, label, extra = "") => `<label>${label}<input type="number" data-path="options.${k}" data-dtype="Number" min="0" max="20" value="${o[k] ?? 0}" ${extra}></label>`;
    const power = hint("<strong>By the book:</strong> make your adventurer older. Each 10 years over 21 adds +5% to four occupation or cult skills, +3 Rune points and +1 point of spirit magic; from age 40 you lose characteristic points to age (p.81). Set the age above, then assign the bonuses on the Other Information step.")
      + hint("<strong>House rules:</strong> if your gamemaster wants a stronger start, add extras here.")
      + `<div class="rqgcm-form cols">${num("extraPersonal25", "Extra personal +25% bonuses")}${num("extraPersonal10", "Extra personal +10% bonuses")}
        ${num("extraRunePoints", "Extra Rune points (and special Rune spells)")}${num("extraSpiritMagic", "Extra spirit magic points")}
        <label>Highest starting skill (book: 100%)<input type="number" data-path="options.skillCap" data-dtype="Number" min="50" max="200" step="5" value="${o.skillCap ?? 100}"></label></div>`;
    const rules = hint("Defaults follow the RuneQuest: Roleplaying in Glorantha core rulebook. Change these only if your gamemaster uses house rules.")
      + `<div class="rqgcm-row"><span>Characteristics</span>${select("path", { path: "options.charMethod" }, [{ value: "roll", label: "Roll dice (rules as written)" }, { value: "assign", label: "Distribute points (house rule)" }], o.charMethod)}
        ${o.charMethod === "assign" ? `<span class="dim">pool</span><input type="number" data-path="options.assignPoints" data-dtype="Number" min="49" max="126" value="${o.assignPoints}">` : ""}</div>
        <label class="rqgcm-row"><input type="checkbox" data-path="options.cultBonusOnCultSkills"${o.cultBonusOnCultSkills ? " checked" : ""}> Cult +20%/+15% initiation bonuses may also go to Cult Lore, Worship or Meditate (Chaosium Q&amp;A, with GM approval)</label>`;
    const rulesAside = btn("Rules as written", "rulesAsWritten", {}, { cls: `small${o.charMethod === RQG_OPTIONS.charMethod ? " selected" : ""}` });
    const files = hint("Built an adventurer on the <a href=\"https://desilatorrx.github.io/runequest-glorantha-character-creator/\" target=\"_blank\">web character creator</a>? Import its <code>.rqg.json</code> file to finish it here. Export saves this build in the same format.")
      + `<div class="rqgcm-row"><button type="button" data-action="importJson"><i class="fa-solid fa-file-import"></i> Import JSON</button><button type="button" data-action="exportJson"><i class="fa-solid fa-file-export"></i> Export JSON</button></div>`;
    return section("Who is your adventurer?", who) + section("Starting power", power, powerAside) + section("Table rules", rules, rulesAside) + section("Files", files);
  }

  /* ------------------------------------------------------------ grants (homeland, region, occupation, cult) */

  #grantPick(field, index, grant) {
    const value = this.c[field]?.[index] ?? "";
    if (typeof grant.choose === "object" && !Array.isArray(grant.choose)) {
      const skill = grant.choose.subject;
      const s = skillById(skill);
      const subject = value.startsWith(`${skill}:`) ? value.slice(skill.length + 1) : "";
      const list = `rqgcm-subj-${skill}-${field}-${index}`;
      return `<span class="rqgcm-subject"><span class="dim">${esc(s?.name ?? skill)} (</span><input type="text" list="${list}" data-change="subjectPick" data-field="${field}" data-index="${index}" data-skill="${esc(skill)}" value="${esc(subject)}" placeholder="${esc(s?.specify ?? "subject")}"><span class="dim">)</span>
        <datalist id="${list}">${(SUBJECT_SUGGESTIONS[skill] ?? []).map(x => `<option value="${esc(x)}">`).join("")}</datalist></span>`;
    }
    return skillSelect("grantPick", { field, index }, skillChoices(this.c, grant.choose), value, `Choose ${grant.label ?? "a skill"}…`);
  }

  #grantSwap(source, index, grant) {
    const c = this.c;
    const original = resolveKey(c, grant.skill);
    const swapped = c.swaps?.[`${source}:${index}`];
    if (!isSwappable(grant)) return `<span>${esc(skillName(c, original))}</span>`;
    const opts = [{ value: "", label: swapped ? "change…" : "swap…" }, ...(swapped ? [{ value: "__undo", label: "Undo swap" }] : []),
      ...SKILLS.filter(s => isWeaponSkill(s) && s.id !== original).map(s => ({ value: s.id, label: s.name }))];
    return `<span class="rqgcm-swap"><span class="${swapped ? "strike faint" : ""}">${esc(skillName(c, original))}</span>${swapped ? ` → ${esc(skillName(c, swapped))}` : ""}
      ${select("swap", { source, index, original }, opts, "")}</span>`;
  }

  #grantList(source, field, grants) {
    return `<ul class="rqgcm-grants">${grants.map((g, i) => `<li><b class="good">+${g.bonus}%</b> ${"skill" in g ? this.#grantSwap(source, i, g) : this.#grantPick(field, i, g)}</li>`).join("")}</ul>`;
  }

  #favored(slot, options) {
    const c = this.c;
    const taken = c.favored?.[slot];
    const held = taken && c.passions.find(p => p.uid === taken.uid);
    const label = (p) => `${p.kind}${p.target ? ` (${p.target})` : ""}`;
    const buttons = options.map((o, i) => {
      const name = label({ kind: o.kind, target: resolveKey(c, o.target) });
      const on = !!taken && label(taken) === name;
      return btn(`${on ? "✓ " : ""}${esc(name)}`, "favored", { slot, index: i }, { cls: on ? "selected" : "" });
    }).join("");
    let after = "";
    if (taken && held) after = `<p class="good small">${taken.mode === "new" ? `${esc(label(taken))} starts at ${held.value}%.` : `${esc(label(taken))} ${held.value - (taken.delta ?? RULES.passionRepeat)}% → ${held.value}%.`} Click it again to undo.</p>`;
    return hint(`Pick one: a new passion starts at ${RULES.basePassion}%, or one you already have gains +${RULES.passionRepeat}%.`) + `<div class="rqgcm-picks">${buttons}</div>${after}`;
  }

  /* ------------------------------------------------------------ 2. homeland */

  #stepHomeland() {
    const c = this.c;
    const h = homelandOf(c);
    let out = section("Where were you raised?", choiceGrid("pickHomeland", allHomelands().map(x => ({ id: x.id, name: x.name, blurb: esc(x.hint ?? "") })), c.homeland),
      btn(`<i class="fa-solid fa-dice-d20"></i> Random homeland`, "randomHomeland", {}, { cls: "small" }));
    if (!h) return out;
    const facts = [["Culture", h.culture], ["Language", h.language], ["Rune bonus", `${RUNE_NAMES[h.rune]} +${RULES.homelandRuneBonus}%`],
      ...(h.charMods ? [["Characteristics", Object.entries(h.charMods).map(([k, v]) => `${v > 0 ? "+" : ""}${v} ${CHAR_NAMES[k]}`).join(", ")]] : [])]
      .map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("");
    const body = `<dl class="rqgcm-facts">${facts}</dl><h4>Skill modifiers</h4>${this.#grantList("homeland", "homelandPicks", h.skills)}
      <h4>Cultural weapons</h4><p>${esc(h.culturalWeapons.map(w => skillName(c, w)).join(", "))}</p>
      <h4>Common occupations</h4><p>${esc(h.occupations.map(o => occupationById(o)?.name ?? o).join(", "))}</p>
      <h4>Common cults</h4><p>${esc(h.cults.map(o => cultById(o)?.name ?? o).join(", "))}</p>
      ${hint("Your homeland's starting passions are added on the Family & Passions step.")}`;
    out += section(esc(h.name), body);
    if (h.regions?.length) {
      const region = regionOf(c);
      let rb = `<div class="rqgcm-row"><span>Local modifiers</span>${select("pickRegion", {}, [{ value: "", label: "None" }, ...h.regions.map(r => ({ value: r.id, label: r.name }))], c.region)}</div>`;
      if (region) {
        const lines = [
          ...(region.skills ?? []).filter(g => "skill" in g).map(g => `${esc(skillName(c, g.skill))} <b class="good">+${g.bonus}%</b>`),
          region.rune && `${RUNE_NAMES[region.rune.rune]} Rune +${region.rune.bonus}%${region.rune.replacesHomeland ? ` instead of ${RUNE_NAMES[h.rune]}` : ""}`,
          ...(region.passions ?? []).map(p => `${esc(p.kind)} (${esc(p.target)}) ${p.value ? `${p.value}%` : ""}${p.bonus ? ` +${p.bonus}%` : ""}`),
          region.note && `<span class="dim">${esc(region.note)}</span>`
        ].filter(Boolean);
        rb += `<ul class="rqgcm-plain">${lines.map(l => `<li>${l}</li>`).join("")}</ul>`;
        if (region.skills?.some(g => "choose" in g))
          rb += `<ul class="rqgcm-grants">${region.skills.map((g, i) => ("choose" in g ? `<li><b class="good">+${g.bonus}%</b> ${this.#grantPick("regionPicks", i, g)}</li>` : "")).join("")}</ul>`;
      }
      rb += hint("Optional, with your gamemaster's approval. Passion changes are applied when you first pick a region; adjust them on the Family & Passions step if you switch.");
      out += section("Tribe, city, or region", rb);
    }
    return out;
  }

  /* ------------------------------------------------------------ 3. runes */

  #stepRunes() {
    const c = this.c;
    const b = computeBudget(c);
    const home = homelandOf(c);
    const targets = runeCharTargets(c);
    const slots = [["primary", "Primary", RULES.primaryRune], ["secondary", "Secondary", RULES.secondaryRune], ["tertiary", "Tertiary", RULES.tertiaryRune]];
    const elemental = `<table class="rqgcm-table"><tbody>${slots.map(([id, label, v]) => `<tr><th>${label} <span class="faint">${v}%</span></th><td>${select("runeSlot", { slot: id }, ELEMENTAL_RUNES.map(r => ({ value: r, label: RUNE_NAMES[r] })), c.runes[id], "Choose…")}</td></tr>`).join("")}</tbody></table>
      ${home ? hint(`${esc(home.name)} adds +${RULES.homelandRuneBonus}% to ${RUNE_NAMES[home.rune]}.`) : ""}
      ${hint(`Your highest elemental rune adds +${RULES.primaryRuneCharBonus} to its characteristic${targets.primary ? ` (<b class="good">${CHAR_NAMES[targets.primary]}</b>)` : ""}, the second-highest +${RULES.secondaryRuneCharBonus}${targets.secondary ? ` (<b class="good">${CHAR_NAMES[targets.secondary]}</b>)` : ""}. Air → STR, Earth → CON, Darkness → SIZ, Water → DEX, Fire/Sky → INT, Moon → POW.`)}`;
    const power = hint(`Each pair starts at ${RULES.powerRuneStart}/${RULES.powerRuneStart}. Choose ${RULES.powerRunePicks} runes from different pairs to raise to ${RULES.powerRuneRaised}%; their opposites drop to ${100 - RULES.powerRuneRaised}%.`)
      + POWER_PAIRS.map(pair => `<div class="rqgcm-picks">${pair.map(r => btn(`${RUNE_NAMES[r]} <b>${runeValue(c, r)}%</b>`, "togglePower", { rune: r }, { cls: c.powerPicks.includes(r) ? "selected" : "" })).join("")}</div>`).join("");
    const left = Math.max(0, b.runeBonus.total - b.runeBonus.spent);
    const bonusRow = (r) => {
      const cur = c.runeBonus[r] ?? 0;
      const cap = ELEMENTAL_RUNES.includes(r) ? RULES.maxElementalRune : RULES.maxPairedRune;
      const room = Math.max(0, cap - runeValue(c, r));
      const img = runeImg(r);
      return `<tr><td><span class="rqgcm-rune">${img ? `<img src="${esc(img)}" alt="">` : ""}${RUNE_NAMES[r]}</span></td>
        <td class="num">${numBox("runeBonus", { rune: r }, cur, { max: cur + Math.min(left, room), step: 5 })}</td><td class="num big">${runeValue(c, r)}%</td></tr>`;
    };
    const bonus = hint(`Add ${RULES.runeBonusPoints} more points to any runes. Elemental runes cap at ${RULES.maxElementalRune}%; raising a Power or Form rune lowers its opposite, and neither side can pass ${RULES.maxPairedRune}%.`)
      + `<table class="rqgcm-table compact"><thead><tr><th>Rune</th><th class="num">Bonus</th><th class="num">Value</th></tr></thead><tbody>${[...ELEMENTAL_RUNES, ...POWER_PAIRS.flat()].map(bonusRow).join("")}</tbody></table>`
      + `<div class="rqgcm-row">${btn("Clear bonus points", "clearRuneBonus", {}, { cls: "small" })}${hint("− / + and the ↑ ↓ keys move 5 points; Shift+↑ ↓ moves 1. You can also type a number.")}</div>`;
    return section("Elemental runes", elemental) + section("Power and Form runes", power, pool("Picks", b.powerPicks.total, b.powerPicks.spent))
      + section("Bonus rune points", bonus, pool("Points", b.runeBonus.total, b.runeBonus.spent));
  }

  /* ------------------------------------------------------------ 4. characteristics */

  #stepCharacteristics() {
    const c = this.c;
    const assign = c.options.charMethod === "assign";
    const b = computeBudget(c);
    const d = computeDerived(c);
    const lowRoll = topUpAllowed(c) || b.topUp.spent > 0;
    const homeMods = homelandOf(c)?.charMods;
    const other = c.powSacrifice > 0 || Object.values(c.agingLoss).some(Boolean);
    const head = `<tr><th>Characteristic</th><th class="num">${assign ? "Range" : "Dice"}</th><th class="num">${assign ? "Points" : "Rolled"}</th>${lowRoll ? `<th class="num">Low roll</th>` : ""}<th class="num">Rune</th>${homeMods ? `<th class="num">Homeland</th>` : ""}${other ? `<th class="num">Other</th>` : ""}<th class="num">Value</th>${assign ? "" : "<th></th>"}</tr>`;
    const rows = CHARS.map(ch => {
      const r = charRange(ch);
      const rb = runeCharBonus(c, ch);
      const loss = (c.agingLoss[ch] ?? 0) + (ch === "pow" ? c.powSacrifice : 0);
      return `<tr><th class="rqgcm-has-tip"${tipAttr(charTip(c, ch))}>${CHAR_NAMES[ch]} <span class="faint small">${CHAR_LONG[ch]}</span> <i class="fa-regular fa-circle-question faint"></i></th>
        <td class="num dim">${assign ? `${r.min}–${r.max}` : dice(ch)}</td>
        <td class="num">${assign ? stepper(`chars.${ch}`, c.chars[ch], { min: r.min, max: r.max, upDisabled: b.assign.spent >= b.assign.total }) : `<input type="number" class="num" data-path="chars.${ch}" data-dtype="Number" min="${r.min}" max="${r.max}" value="${c.chars[ch]}">`}</td>
        ${lowRoll ? `<td class="num">${stepper(`topUp.${ch}`, c.topUp[ch] ?? 0, { max: RULES.topUpPoints, upDisabled: b.topUp.spent >= b.topUp.total || charBase(c, ch) >= RULES.topUpMax })}</td>` : ""}
        <td class="num">${rb ? `<b class="good">+${rb}</b>` : `<span class="faint">—</span>`}</td>
        ${homeMods ? `<td class="num">${homeMods[ch] ? `<b class="${homeMods[ch] > 0 ? "good" : "bad"}">${homeMods[ch] > 0 ? "+" : ""}${homeMods[ch]}</b>` : `<span class="faint">—</span>`}</td>` : ""}
        ${other ? `<td class="num">${loss ? `<b class="bad">−${loss}</b>` : `<span class="faint">—</span>`}</td>` : ""}
        <td class="num"><b class="big">${charValue(c, ch)}</b></td>
        ${assign ? "" : `<td>${btn("Roll", "rollOne", { ch }, { cls: "ghost small" })}</td>`}</tr>`;
    }).join("");
    const table = `<table class="rqgcm-table"><thead>${head}</thead><tbody>${rows}</tbody></table>`
      + hint(`${assign ? "Distribute your pool among the characteristics, each within its normal dice range." : `Roll here, or type in rolls made at the table. If the rolls total ${RULES.lowRollTotal} or less (yours: ${rolledTotal(c)}), add up to ${RULES.topUpPoints} points, none above ${RULES.topUpMax}.`} Your highest elemental rune adds +${RULES.primaryRuneCharBonus} and your second-highest +${RULES.secondaryRuneCharBonus}, each to its own characteristic or to CHA. The human maximum is ${RULES.speciesMax}.`);
    const aside = assign ? pool("Points", b.assign.total, b.assign.spent) : `<button type="button" class="primary" data-action="op" data-op="rollAll"><i class="fa-solid fa-dice"></i> Roll all</button>`;
    let out = section("Characteristics", table, aside);
    const ranked = rankedElementals(c);
    if (ranked.length) {
      const body = ["primary", "secondary"].map((slot, i) => {
        const rune = ranked[i];
        if (!rune) return "";
        const bonus = slot === "primary" ? RULES.primaryRuneCharBonus : RULES.secondaryRuneCharBonus;
        const otherSlot = slot === "primary" ? "secondary" : "primary";
        return `<div class="rqgcm-row"><span>${slot === "primary" ? "Highest" : "Second-highest"}: ${RUNE_NAMES[rune]} +${bonus} to</span>${select("runeCha", { slot }, [{ value: "rune", label: CHAR_NAMES[RUNE_CHAR[rune]] }, { value: "cha", label: "CHA", disabled: !!c.runeCharToCha[otherSlot] && !c.runeCharToCha[slot] }], c.runeCharToCha[slot] ? "cha" : "rune")}</div>`;
      }).join("") + hint("CHA can take only one of the two. Ties for highest follow your primary / secondary / tertiary order.");
      out += section("Rune modifiers", body);
    }
    const derived = [["Hit points", d.hp, "hp"], ["Magic points", d.magicPoints, "mp"], ["Damage bonus", d.damageBonus, "damageBonus"], ["Spirit combat damage", d.spiritDamage, "spiritDamage"], ["Healing rate", d.healingRate, "healing"], ["DEX strike rank", d.dexSR, "dexSR"], ["SIZ strike rank", d.sizSR, "sizSR"], ["Max ENC", d.maxEnc, "maxEnc"], ["Movement", d.move, "move"]]
      .map(([k, v, key]) => `<dt class="rqgcm-has-tip"${tipAttr(derivedTip(c, key, k))}>${k}</dt><dd>${v}</dd>`).join("");
    const cats = BASE_CATEGORIES.map(cat => `<dt class="rqgcm-has-tip"${tipAttr(categoryTip(c, cat))}>${CATEGORY_NAMES[cat]}</dt><dd>${signed(categoryMod(c, cat))}</dd>`).join("");
    const locs = LOCATIONS.map(l => `<dt>${esc(LOCATION_NAMES[l])}</dt><dd>${d.locations[l]}</dd>`).join("");
    out += `<div class="rqgcm-two">${section("Derived", `<dl class="rqgcm-facts">${derived}</dl>${hint("Hover a characteristic, a derived value or a category to see how it works.")}`)}${section("Skill category modifiers", `<dl class="rqgcm-facts">${cats}</dl><h4>Hit points by location</h4><dl class="rqgcm-facts">${locs}</dl>`)}</div>`;
    return out;
  }

  /* ------------------------------------------------------------ 5. passions */

  #stepPassions() {
    const c = this.c;
    const home = homelandOf(c);
    const aside = `${home ? btn(`Reset to ${esc(home.name)} defaults`, "resetPassions", {}, { cls: "small" }) : ""}${btn("+ Passion", "addPassion", {}, { cls: "small" })}`;
    const rows = c.passions.map(p => `<tr>
      <td>${select("passion", { uid: p.uid, field: "kind" }, KINDS.map(k => ({ value: k, label: k })), p.kind)}${p.familyNew ? ` ${pill("family", "accent")}` : p.familyBonus ? ` ${pill(`family ${p.familyBonus > 0 ? "+" : ""}${p.familyBonus}%`, "accent")}` : ""}</td>
      <td><input type="text" data-change="passion" data-uid="${p.uid}" data-field="target" value="${esc(p.target)}" placeholder="${p.kind === "Honor" ? "(none needed)" : "family, clan, a deity, an enemy…"}"></td>
      <td class="num"><input type="number" class="num" data-change="passion" data-uid="${p.uid}" data-field="value" min="0" max="100" value="${p.value}">%</td>
      <td class="nowrap">${btn("+10", "passionDelta", { uid: p.uid, delta: 10 }, { cls: "ghost small" })}${btn("−10", "passionDelta", { uid: p.uid, delta: -10 }, { cls: "ghost small" })}${btn("✕", "removePassion", { uid: p.uid }, { cls: "ghost small danger", title: "Remove" })}</td></tr>`).join("");
    const passions = (c.passions.length ? `<table class="rqgcm-table"><tbody>${rows}</tbody></table>` : `<p class="dim">Choose a homeland to get its starting passions, or add your own.</p>`)
      + hint("Family history events raise, lower, or add passions; apply them here as you roll through your family's past. Your cult adds its favored passion on the Cult step.");
    const opts = skillChoices(c);
    const hist = c.historySkills.filter(h => !h.family).map(h => `<li>
      <input type="number" class="num" min="1" max="50" data-change="history" data-uid="${h.uid}" data-field="bonus" value="${h.bonus}">%
      ${skillSelect("history", { uid: h.uid, field: "key" }, opts, h.key)}
      <input type="text" data-change="history" data-uid="${h.uid}" data-field="note" value="${esc(h.note)}" placeholder="e.g. famous ancestor">
      ${btn("✕", "removeHistory", { uid: h.uid }, { cls: "ghost small danger" })}</li>`).join("");
    const history = hint("Bonuses from the family history roller above are added and removed automatically. Add anything else here: heirloom bonuses, or results agreed with your gamemaster.")
      + `<h4>Skill bonuses from history or heirloom</h4><ul class="rqgcm-grants">${hist}</ul>${btn("+ Skill bonus", "addHistory", {}, { cls: "small" })}
      ${c.historySkills.some(h => h.family) ? `<p class="small dim">From family history: ${c.historySkills.filter(h => h.family).map(h => `${esc(skillName(c, h.key))} +${h.bonus}%`).join(", ")}</p>` : ""}
      <h4>Reputation from history or heirloom</h4><div class="rqgcm-row">${stepper("reputation", c.reputation, { max: 100 })}<span class="faint">%</span>${hint(`on top of ${RULES.startingReputation}% for clan membership and your occupation's bonus${c.familyRep ? `; includes +${c.familyRep}% from family history` : ""}`)}</div>`;
    return section("Passions", passions, aside) + this.#familyHistory() + section("Skill and Reputation bonuses", history);
  }

  /* ------------------------------------------------------------ family history roller (Step 2) */

  #familyHistory() {
    const c = this.c;
    const data = familyData();
    if (!data) {
      return section("Family history", this.familyReady
        ? hint("The family history tables aren't installed (<code>data/family-history.json</code>), so roll them from the book and record the results below.")
        : hint("Loading the family history tables…"));
    }
    const f = c.family ?? emptyFamily();
    const groups = groupsOf(familyHomeland(c));
    const deity = cultOf(c)?.deity ?? cultOf(c)?.name;
    const occOpts = data.occupations.map(o => ({ value: o[2], label: o[3] }));
    const ownHome = homelandOf(c);
    const homeOpts = [{ value: "", label: ownHome ? `Same as yours (${ownHome.name})` : "Same as your homeland" },
      ...allHomelands().filter(h => h.id !== c.homeland).map(h => ({ value: h.id, label: h.name }))];
    const setup = `<div class="rqgcm-form cols fh-setup">
        <label>Family homeland${select("famSet", { field: "homeland" }, homeOpts, f.homeland ?? "")}</label>
        <label>Grandparent's occupation<span class="rqgcm-row nowrap">${select("famSet", { field: "gpOcc" }, occOpts, f.gpOcc, "Choose or roll…")}${btn(`<i class="fa-solid fa-dice-d20"></i>`, "famRollOcc", { who: "grandparent" }, { cls: "small", title: "Roll on the Occupation table" })}</span></label>
        <label>Parent's occupation<span class="rqgcm-row nowrap">${select("famSet", { field: "pOcc" }, occOpts, f.pOcc, "Same as grandparent")}${btn(`<i class="fa-solid fa-dice-d20"></i>`, "famRollOcc", { who: "parent" }, { cls: "small", title: "Roll on the Occupation table" })}</span></label>
      </div>`
      + hint("Pick the grandparent and parent who shaped your adventurer most. Roll each year, or pick a result. Your homeland must take part in the years it is listed for; other years are optional. Results that kill an ancestor end their rolls. Passions start at 60% (or +10% if you already have them), and everything here is added to your passions, skills, Reputation and silver automatically.");
    const years = timeline(c);
    let who = null;
    const body = years.map(y => {
      const head = who !== y.who ? `<h4 class="fh-who">${WHO[y.who]}${y.who === "grandparent" && f.gpOcc ? ` · ${esc(occOpts.find(o => o.value === f.gpOcc)?.label)}` : ""}${y.who === "parent" && (f.pOcc || f.gpOcc) ? ` · ${esc(occOpts.find(o => o.value === (f.pOcc || f.gpOcc))?.label)}` : ""}</h4>` : "";
      who = y.who;
      const steps = y.steps.map(s => this.#familyStep(y, s, groups, deity)).join("");
      return `${head}<div class="fh-year${y.participating ? "" : " optional"}"><div class="fh-year-head"><b>${esc(y.label)}</b>${y.participating ? "" : pill("optional for your homeland")}${y.forcedFrom ? pill("continued from last year", "accent") : ""}</div>${steps}</div>`;
    }).join("");
    const deaths = ["grandparent", "parent"].map(w => {
      const last = years.filter(y => y.who === w).at(-1);
      return last?.steps.some(s => s.row?.dies || s.row?.death) ? `<p class="small dim">${WHO[w]} died in ${esc(last.label)}.</p>` : "";
    }).join("");
    const fx = familyEffects(c);
    const summary = `<div class="fh-summary"><b>From your family history:</b> ${fx.passions.length} passion change${fx.passions.length === 1 ? "" : "s"}, ${fx.skills.map(s => `${esc(skillName(c, s.key))} +${s.bonus}%`).join(", ") || "no skill bonuses"}, Reputation +${fx.rep}%, ${fx.silver} L${fx.runePoints ? `, +${fx.runePoints} Rune point` : ""}.
      ${fx.open.length ? `<ul class="rqgcm-plain warn small">${fx.open.map(o => `<li>${esc(o)}</li>`).join("")}</ul>` : ""}
      ${fx.notes.length ? `<ul class="rqgcm-plain small dim">${fx.notes.map(o => `<li>${esc(o)}</li>`).join("")}</ul>` : ""}</div>`;
    const sib = f.siblings ?? {};
    const sibText = (list) => (list?.length ? list.map(x => `${x.sex} (${x.fate})`).join(", ") : "none");
    const siblings = `<h4>Siblings</h4><div class="rqgcm-row">${btn(`<i class="fa-solid fa-dice"></i> Roll parents' siblings`, "famSiblings", { kind: "parents" }, { cls: "small" })}${btn(`<i class="fa-solid fa-dice"></i> Roll your siblings`, "famSiblings", { kind: "own" }, { cls: "small" })}</div>
      ${sib.parents?.father ? `<p class="small">Father's siblings: ${sibText(sib.parents.father)}. Mother's siblings: ${sibText(sib.parents.mother)}.</p>` : ""}
      ${sib.own?.list ? `<p class="small">Your siblings: ${sibText(sib.own.list)}. You are child number ${sib.own.birthOrder}.</p>` : ""}`;
    const aside = `${btn(`<i class="fa-solid fa-dice-d20"></i> Roll everything`, "famRollAll", {}, { cls: "small primary", title: "Roll every year that hasn't been rolled yet" })}${btn("Clear", "famReset", {}, { cls: "small" })}`;
    return section("Family history", setup + summary + `<div class="fh-years">${body}</div>${deaths}` + siblings
      + hint(`Family history is optional. To skip it, add up to three more passions at ${RULES.basePassion}%, then +20% to one passion and +10% to another.`), aside);
  }

  #familyStep(y, s, groups, deity) {
    const t = s.tableData;
    const die = t.die ?? 20;
    const modText = s.mod ? ` <span class="faint small">(${signed(s.mod)})</span>` : "";
    const data = { year: y.year, index: s.index };
    if (!s.row) {
      const opts = t.rows.map((r, i) => ({ value: i, label: `${r.r[0] === r.r[1] ? r.r[0] : `${r.r[0]}–${r.r[1]}`}: ${r.text}` }));
      return `<div class="fh-step pending"><span class="fh-table">${esc(t.title)}</span>${modText}
        ${btn(`<i class="fa-solid fa-dice-d20"></i> Roll D${die}`, "famRoll", data, { cls: "small" })}
        ${select("famPickRow", data, opts, "", "or pick a result…")}</div>`;
    }
    const row = s.row;
    const rollText = die === 20 && s.mod ? `${s.roll}${signed(s.mod)}=${s.total}` : `${s.total}`;
    const fx = describeRow(row, s, deity);
    let extra = "";
    if (row.pick) extra += `<div class="rqgcm-picks">${row.pick.map((opt, i) => btn(esc(opt.map(p => (p.skill ? `${p.skill.replace(/_/g, " ")} +${p.bonus}%` : `${p.k}${p.t ? ` (${p.t})` : p.ask === "deity" && deity ? ` (${deity})` : ""}`)).join(" + ")), "famField", { ...data, field: "pick", value: i }, { cls: `small${(s.pick ?? 0) === i ? " selected" : ""}` })).join("")}</div>`;
    const ask = (spec, key) => (spec.ask && !(spec.ask === "deity" && deity)
      ? `<label class="rqgcm-row small">${esc(spec.k ?? "")} (<input type="text" class="fh-ask" data-change="famField" data-year="${y.year}" data-index="${s.index}" data-field="${key}" value="${esc(s.asks?.[key] ?? "")}" placeholder="${esc(spec.ask)}">)</label>` : "");
    extra += (row.p ?? []).map((p, i) => ask(p, `p${i}`)).join("");
    if (row.pick) extra += (row.pick[s.pick ?? 0] ?? []).map((p, i) => ask(p, `pick${s.pick ?? 0}_${i}`)).join("");
    extra += (row.skills ?? []).map((sk, i) => (sk.ask ? `<label class="rqgcm-row small">${esc(sk.skill.replace(/_/g, " "))} (<input type="text" class="fh-ask" data-change="famField" data-year="${y.year}" data-index="${s.index}" data-field="s${i}" value="${esc(s.asks?.[`s${i}`] ?? "")}" placeholder="${esc(sk.ask)}">)</label>` : "")).join("");
    if (row.skillPick) extra += `<div class="rqgcm-row small">+${row.skillPick}% to ${skillSelect("famField", { ...data, field: "skill" }, skillChoices(this.c).filter(o => !/Weapons|Shields/.test(o.group)), s.asks?.skill ?? "")}</div>`;
    if (row.pickGo) extra += `<div class="rqgcm-row small">Then: ${select("famField", { ...data, field: "pickGo" }, row.pickGo.map(g => ({ value: g, label: familyData().tables[g].title })), s.pickGo ?? "", "choose…")}</div>`;
    if (s.dice?.heirloom) extra += `<div class="rqgcm-row small">Heirloom roll: ${s.dice.heirloom} ${btn("Use as family heirloom", "famHeirloom", { roll: s.dice.heirloom }, { cls: "small" })}</div>`;
    const otherDice = Object.entries(s.dice ?? {}).filter(([k]) => !["rep", "silver", "heirloom"].includes(k)).map(([k, v]) => `${k} ${v}`).join(", ");
    return `<div class="fh-step${row.dies || row.death ? " dead" : ""}">
      <span class="fh-table">${esc(t.title)}</span> <span class="fh-roll" data-tooltip="D${die} roll${s.mod ? " with modifier" : ""}">${rollText}</span>
      <span class="fh-text">${esc(row.text)}</span>${fx.length ? ` <span class="fh-fx">${esc(fx.join("; "))}</span>` : ""}${otherDice ? ` <span class="faint small">(${esc(otherDice)})</span>` : ""}
      <span class="fh-tools">${btn(`<i class="fa-solid fa-rotate"></i>`, "famRoll", data, { cls: "ghost small", title: "Roll again" })}${btn("✕", "famClear", data, { cls: "ghost small", title: "Clear this roll and what followed" })}</span>
      ${extra}</div>`;
  }

  /* ------------------------------------------------------------ 6. occupation */

  #stepOccupation() {
    const c = this.c;
    const home = homelandOf(c);
    const occ = occupationOf(c);
    const suggested = (id) => !!home?.occupations.includes(id);
    const list = [...allOccupations()].sort((a, b) => Number(suggested(b.id)) - Number(suggested(a.id)));
    let out = section("What did you do before adventuring?", choiceGrid("pickOccupation", list.map(o => ({ id: o.id, name: o.name, blurb: `${suggested(o.id) ? `${pill(`suggested for ${esc(home.name)}`, "accent")}<br>` : ""}${esc(o.hint ?? "")}` })), c.occupation));
    if (!occ) return out;
    const facts = [["Standard of living", STANDARD[occ.standard]], ["Starting wealth", `${occ.wealth} L${occ.wealthNote ? ` · ${occ.wealthNote}` : ""}`],
      ...(occ.income ? [["Income", occ.income]] : []), ...(occ.ransom ? [["Ransom", `${occ.ransom} L`]] : []), ...(occ.reputation ? [["Reputation", `+${occ.reputation}%`]] : []),
      ["Typical cults", occ.cults.map(id => cultById(id)?.name ?? id).join(", ")]].map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("");
    const warn = occ.source !== "wiki" && occ.source !== "book" ? `<p class="warn small">These numbers haven't been checked against the rulebook yet.</p>` : "";
    out += section(esc(occ.name), `${warn}<dl class="rqgcm-facts">${facts}</dl><h4>Skill bonuses</h4>${this.#grantList("occupation", "occupationPicks", occ.skills)}<h4>Favored passion</h4>${this.#favored("occupation", occ.passions)}`);
    return out;
  }

  /* ------------------------------------------------------------ 7. cult */

  #stepCult() {
    const c = this.c;
    const home = homelandOf(c), occ = occupationOf(c), cult = cultOf(c);
    const common = new Set([...(home?.cults ?? []), ...(occ?.cults ?? [])]);
    const list = (home || occ) && !this.ui.allCults ? allCults().filter(x => common.has(x.id) || x.id === c.cult) : allCults();
    const aside = (home || occ) ? `<label class="rqgcm-row small"><input type="checkbox" data-ui="allCults"${this.ui.allCults ? " checked" : ""}> Show all cults</label>` : "";
    let out = section("Which god do you serve?", choiceGrid("pickCult", list.map(x => ({ id: x.id, name: x.name, blurb: `${x.runes.map(r => RUNE_NAMES[r]).join(" · ")}${x.hint ? `<br>${esc(x.hint)}` : ""}` })), c.cult), aside);
    if (!cult) return out;
    const cultUuid = entryFor("cult", cult.id)?.uuid;
    const start = cult.starting?.length
      ? `<ul class="rqgcm-grants">${cult.starting.map((g, i) => `<li><b class="good">+${g.bonus}%</b> ${"skill" in g ? esc(skillName(c, resolveKey(c, g.skill))) : this.#grantPick("cultStartPicks", i, g)}</li>`).join("")}
         ${RULES.cultFixedBonuses.map(g => `<li><b class="good">+${g.bonus}%</b> ${esc(skillName(c, resolveKey(c, g.skill)))}</li>`).join("")}</ul>`
      : hint("This cult has no listed starting skills.");
    const choices = (cult.starting ? skillChoices(c, cultStartingKeys(c)) : skillChoices(c, cult.skills));
    const initiation = hint(`Add +${RULES.cultSkillBonuses.join("% and +")}% to two different cult starting skills.`)
      + `<ul class="rqgcm-grants">${RULES.cultSkillBonuses.map((bonus, i) => `<li><b class="good">+${bonus}%</b> ${skillSelect("cultPick", { index: i }, choices.filter(o => o.key === c.cultPicks[i] || !c.cultPicks.includes(o.key)), c.cultPicks[i] ?? "")}</li>`).join("")}</ul>`;
    out += section(`Cult starting skills: ${docLink(cult.name, cultUuid)}`, start + `<h4>Initiation bonuses</h4>` + initiation);
    const d = computeDerived(c);
    const rp = `<div class="rqgcm-row"><span>POW sacrificed for extra Rune points</span>${stepper("powSacrifice", c.powSacrifice, { max: Math.max(0, charValue(c, "pow") + c.powSacrifice - 1) })}</div>
      ${hint(`You start with ${startingLimits(c).runePoints} Rune points in ${esc(cult.name)}. Each point of POW you sacrifice adds one Rune point and one more special Rune spell. Your POW is now ${charValue(c, "pow")} and you have ${d.runePoints} Rune points.`)}
      <h4>Favored passion</h4>${this.#favored("cult", cult.passions)}`;
    out += section("Rune points", rp);
    const spells = (ids, kind, by) => ids.map(id => docLink(by(id)?.name ?? id, entryFor(kind, id)?.uuid)).join(", ");
    const teaches = `<h4>Spirit magic</h4><p>${spells(cult.spiritSpells, "spirit", spiritSpellById)}</p>
      ${cult.prohibitedSpirit?.length ? `<p class="warn small">Prohibited: ${esc(cult.prohibitedSpirit.map(id => spiritSpellById(id)?.name ?? id).join(", "))}</p>` : ""}
      ${cult.associated?.length ? hint(`Associated cults (you may learn their spirit magic): ${esc(cult.associated.map(id => cultById(id)?.name ?? id).join(", "))}`) : ""}
      <h4>Special Rune magic</h4><p>${spells(cult.runeSpells, "rune", runeSpellById)}, plus all common Rune magic</p>`;
    out += section("What the cult teaches", teaches);
    return out;
  }

  /* ------------------------------------------------------------ 8. skills */

  #stepSkills() {
    const c = this.c;
    const lines = skillLines(c);
    const options = skillChoices(c);
    const lim = startingLimits(c);
    const picker = (field, count, bonus) => `<ul class="rqgcm-grants">${Array.from({ length: count }, (_, i) => `<li><b class="good">+${bonus}%</b> ${skillSelect("personal", { field, index: i }, options.filter(o => o.key === c[field][i] || !c[field].includes(o.key)), c[field][i] ?? "")}</li>`).join("")}</ul>`;
    let out = `<div class="rqgcm-two">${section(`Personal +${RULES.personalBig.bonus}%`, picker("personal25", lim.personal25, RULES.personalBig.bonus), pool("Left", lim.personal25, c.personal25.filter(Boolean).length))}
      ${section(`Personal +${RULES.personalSmall.bonus}%`, picker("personal10", lim.personal10, RULES.personalSmall.bonus), pool("Left", lim.personal10, c.personal10.filter(Boolean).length))}</div>`;
    // Add a skill with a subject
    const specific = SKILLS.filter(s => s.specify);
    const id = this.ui.addSkillId;
    const has = new Set([...c.extraSkills, ...lines.map(l => l.key)]);
    const suggestions = (SUBJECT_SUGGESTIONS[id] ?? []).filter(x => !has.has(`${id}:${x}`));
    out += section("Add a skill", `<div class="rqgcm-row">
        <select data-ui="addSkillId">${specific.map(s => `<option value="${s.id}"${s.id === id ? " selected" : ""}>${esc(s.name)}</option>`).join("")}</select>
        <input type="text" data-ui="addSkillSubject" data-live="1" value="${esc(this.ui.addSkillSubject)}" placeholder="${esc(specific.find(s => s.id === id)?.specify ?? "")}">
        ${btn("Add", "addSkill", {}, {})}</div>
      ${suggestions.length ? `<div class="rqgcm-row small"><span class="dim">Quick add:</span>${suggestions.map(x => btn(`+ ${esc(x)}`, "quickAdd", { key: `${id}:${x}` }, { cls: "small" })).join("")}</div>` : ""}
      ${hint("For Elder Race Lore, another language, a craft, a lore, an instrument or a mount. Once added, it can take a personal bonus.")}`);
    const hidden = lines.filter(isUnraised).length;
    const cats = Object.keys(CATEGORY_NAMES);
    const body = cats.map(cat => {
      const rows = lines.filter(l => l.skill.category === cat && (this.ui.showAllSkills || !isUnraised(l)));
      if (!rows.length) return "";
      return `<tbody><tr class="cat"><th colspan="10"><span class="rqgcm-has-tip"${tipAttr(categoryTip(c, cat))}>${CATEGORY_NAMES[cat]} <span class="faint">${signed(categoryMod(c, cat))}</span> <i class="fa-regular fa-circle-question faint"></i></span></th></tr>${rows.map(l => `<tr>
        <td><span class="rqgcm-has-tip"${tipAttr(skillTip(c, l))}>${esc(l.name)}</span></td><td class="num dim">${l.base}</td><td class="num dim">${signedBlank(l.catMod)}</td><td class="num">${signedBlank(l.homeland)}</td><td class="num">${signedBlank(l.occupation)}</td>
        <td class="num">${signedBlank(l.cult)}</td><td class="num">${signedBlank(l.history)}</td><td class="num good">${signedBlank(l.personal)}</td>
        <td class="num"><b class="${l.capped ? "warn" : ""}"${l.capped ? ` data-tooltip="Capped at the starting maximum"` : ""}>${l.total}%</b></td>
        <td>${c.extraSkills.includes(l.key) ? btn("✕", "removeSkill", { key: l.key }, { cls: "ghost small danger" }) : ""}</td></tr>`).join("")}</tbody>`;
    }).join("");
    const aside = hidden > 0 ? `<label class="rqgcm-row small"><input type="checkbox" data-ui="showAllSkills"${this.ui.showAllSkills ? " checked" : ""}> Show ${hidden} unraised 00% skills</label>` : "";
    out += section("All skills", `<table class="rqgcm-table compact skills"><thead><tr><th>Skill</th><th class="num">Base</th><th class="num" data-tooltip="Skill category modifier">Cat.</th><th class="num">Home</th><th class="num">Occ.</th><th class="num">Cult</th><th class="num" data-tooltip="Family history, heirloom and older-adventurer bonuses">Hist.</th><th class="num">Pers.</th><th class="num">Total</th><th></th></tr></thead>${body}</table>`, aside);
    return out;
  }

  /* ------------------------------------------------------------ 9. magic */

  #stepMagic() {
    const c = this.c;
    const cult = cultOf(c);
    if (!cult) return `<p class="dim">Choose a cult first; your starting magic comes from it.</p>`;
    const b = computeBudget(c);
    const cha = charValue(c, "cha");
    const allowed = availableSpiritSpells(c);
    const prohibited = new Set(cult.prohibitedSpirit ?? []);
    const free = new Map((cult.freeSpirit ?? []).map(s => [s.id, s.points]));
    const spiritList = SPIRIT_SPELLS.filter(s => !prohibited.has(s.id) && (this.ui.anySpirit || allowed.has(s.id)));
    const known = new Map(c.spiritMagic.map(s => [s.id, s]));
    const costMult = (id) => (cult.doubleSpiritExcept && !cult.doubleSpiritExcept.includes(id) ? 2 : 1);
    const knownTotal = knownSpirit(c).reduce((t, s) => t + s.points, 0);
    const spiritLeft = Math.min(b.spiritMagic.total - b.spiritMagic.spent, cha - knownTotal);
    const occ = occupationOf(c);
    const intro = hint(`Choose ${b.spiritMagic.total} points from ${esc(cult.name)}${cult.associated?.length ? ` or its associated cults (${esc(cult.associated.map(id => cultById(id)?.name ?? id).join(", "))})` : ""}.${occ?.spiritMagic ? ` Your occupation adds ${occ.spiritMagic}.` : ""} Total spirit magic known can't exceed your CHA (${cha}). Variable spells can be learned at more than 1 point.${cult.doubleSpiritExcept ? ` ${esc(cult.name)} teaches every spell except ${esc(cult.doubleSpiritExcept.map(id => spiritSpellById(id)?.name).join(" and "))} at double cost.` : ""}`)
      + (free.size ? `<p class="good small">Free for initiates: ${esc([...free].map(([id, pts]) => `${spiritSpellById(id)?.name ?? id} ${pts}`).join(", "))}.</p>` : "")
      + (c.sorcery.cultSpells.length ? `<p class="warn small">You took cult sorcery instead of spirit magic.</p>` : "")
      + `<label class="rqgcm-row small"><input type="checkbox" data-ui="anySpirit"${this.ui.anySpirit ? " checked" : ""}> Show spells from other cults and spirit teachers</label>`;
    const spiritRows = spiritList.map(s => {
      const k = known.get(s.id);
      const mult = costMult(s.id);
      const control = s.variable
        ? `<span class="rqgcm-stepper">${btn("−", "spirit", { id: s.id, points: (k?.points ?? 0) - 1 }, { cls: "ghost", disabled: !k })}<span class="val">${k?.points ?? 0}</span>${btn("+", "spirit", { id: s.id, points: (k?.points ?? 0) + 1 }, { cls: "ghost", disabled: spiritLeft < mult })}</span>`
        : btn(k ? "Remove" : "Learn", "spirit", { id: s.id, points: k ? 0 : s.cost }, { disabled: !k && spiritLeft < s.cost * mult });
      return `<li class="${k || free.has(s.id) ? "chosen" : ""}"><span class="main"><strong>${docLink(s.name, entryFor("spirit", s.id)?.uuid)}</strong> <span class="faint small">${s.variable ? "variable" : `${s.cost} pt${s.cost > 1 ? "s" : ""}`}${mult > 1 ? " (double cost)" : ""}</span>
        ${free.has(s.id) ? pill(`free ${free.get(s.id)}`, "good") : ""}${!allowed.has(s.id) ? pill(`not ${esc(cult.name)}`) : ""}</span>${control}</li>`;
    }).join("");
    let out = section("Spirit magic", intro + `<ul class="rqgcm-list">${spiritRows}</ul>`, pool("Points", b.spiritMagic.total, b.spiritMagic.spent));
    const runeCost = (s) => `${s.variable ? (s.maxCost ? `${s.cost}–${s.maxCost}` : `${s.cost}+`) : s.cost} pt${s.cost > 1 || s.variable ? "s" : ""}${s.stackable ? ", stackable" : ""}${s.oneUse ? ", one-use" : ""}`;
    const special = RUNE_SPELLS.filter(s => cult.runeSpells.includes(s.id)).map(s => {
      const on = c.runeSpells.includes(s.id);
      return `<li class="${on ? "chosen" : ""}"><span class="main"><strong>${docLink(s.name, entryFor("rune", s.id)?.uuid)}</strong> <span class="faint small">${runeCost(s)}</span></span>${btn(on ? "Remove" : "Choose", "toggleRuneSpell", { id: s.id }, { disabled: !on && b.runeSpells.spent >= b.runeSpells.total })}</li>`;
    }).join("");
    const rune = hint(`You have ${computeDerived(c).runePoints} Rune points in ${esc(cult.name)}. You know all common Rune magic, and choose ${b.runeSpells.total} special Rune spells from the cult's list (${startingLimits(c).runeSpells}, plus one for each point of POW sacrificed on the Cult step).`)
      + `<h4>Special Rune magic</h4><ul class="rqgcm-list">${special}</ul><h4>Common Rune magic (known)</h4><p class="small">${commonRuneSpells().map(s => `${docLink(s.name, entryFor("rune", s.id)?.uuid)} (${runeCost(s)})`).join(", ")}</p>`;
    out += section("Rune magic", rune, pool("Special spells", b.runeSpells.total, b.runeSpells.spent));
    out += this.#sorcery();
    return out;
  }

  #sorcery() {
    const c = this.c;
    const philosopher = isPhilosopher(c);
    const sCult = sorceryCultOf(c);
    if (!philosopher && !sCult) return "";
    const int = charValue(c, "int");
    const m = sorceryMasteries(c);
    const lines = sorceryLines(c);
    const spiritPts = knownSpirit(c).reduce((t, s) => t + s.points, 0);
    const chip = (field, id, name, max, note) => {
      const on = c.sorcery[field].includes(id);
      return btn(`${esc(name)}${note ? ` <span class="faint small">${esc(note)}</span>` : ""}`, "sorcery", { field, id, max }, { cls: on ? "selected" : "", disabled: !on && c.sorcery[field].length >= max });
    };
    const spellNote = (id) => { const s = SORCERY_SPELLS.find(x => x.id === id); return s ? `${s.cost}${s.costUnit === "pow" ? " POW" : " MP"}` : ""; };
    let body = hint(`Sorcery needs INT ${SORCERY_RULES.minIntForSorcery}+ (yours is ${int}); you can master ${maxMasteries(int)} Runes and techniques in total. Each spell is its own skill: your Magic modifier plus any starting bonus, never above your best Read/Write. Memorized spells plus spirit magic points can't exceed INT. The rqg system has no sorcery items yet, so sorcery goes into the adventurer's biography.`);
    if (philosopher) {
      body += `<h4>Philosopher: master ${SORCERY_RULES.philosopherRunesMastered} Rune</h4><div class="rqgcm-picks">${SORCERY_RUNES.map(r => chip("runes", r.id, r.name, SORCERY_RULES.philosopherRunesMastered)).join("")}</div>
        <h4>…and ${SORCERY_RULES.philosopherTechniquesMastered} technique</h4><div class="rqgcm-picks">${SORCERY_TECHNIQUES.map(t => chip("techniques", t.id, t.name, SORCERY_RULES.philosopherTechniquesMastered)).join("")}</div>
        <h4>…and ${SORCERY_RULES.philosopherSpellsKnown} spells (+${SORCERY_RULES.philosopherSpellBonuses.join("%, +")}% in the order chosen)</h4><div class="rqgcm-picks">${SORCERY_SPELLS.map(s => chip("spells", s.id, s.name, SORCERY_RULES.philosopherSpellsKnown, spellNote(s.id))).join("")}</div>`;
    }
    if (sCult) {
      body += `<h4>${esc(sCult.name)} cult sorcery (instead of spirit magic)</h4>${hint(`Take up to ${SORCERY_RULES.cultSpellsMax} spells (+${(sCult.spellBonuses ?? []).join("%, +")}% in the order chosen); you then start with no cult spirit magic, and with ${esc(sCult.startingRunes.join(", "))} and ${esc(sCult.startingTechniques.join(", "))} mastered.`)}
        <div class="rqgcm-picks">${sCult.spells.map(id => chip("cultSpells", id, SORCERY_SPELLS.find(s => s.id === id)?.name ?? id, SORCERY_RULES.cultSpellsMax, spellNote(id))).join("")}</div>`;
    }
    if (lines.length) {
      body += `<h4>Known</h4><table class="rqgcm-table compact"><thead><tr><th>Spell</th><th class="num">Bonus</th><th class="num">%</th><th class="num">Cost</th></tr></thead><tbody>${lines.map(l => `<tr><td>${esc(l.name)}</td><td class="num">+${l.bonus}</td><td class="num">${l.total}</td><td class="num">${l.costMultiplier > 1 ? `<b class="warn">×${l.costMultiplier}</b>` : "×1"}</td></tr>`).join("")}</tbody></table>
        ${hint(`Mastered: ${esc([...m.runes, ...m.techniques].join(", ") || "none")}. Spells using an unmastered Rune or technique cost double (×4 if both).`)}`;
    }
    return section("Sorcery", body, pool("Free INT", int, lines.length + spiritPts));
  }

  /* ------------------------------------------------------------ 10. equipment */

  #stepEquipment() {
    const c = this.c;
    const b = computeBudget(c);
    const cultural = new Set(homelandOf(c)?.culturalWeapons ?? []);
    const stats = (g) => g.category === "armor"
      ? `${g.ap} AP · ${(g.covers ?? []).map(l => LOCATION_NAMES[l]).join(", ")}`
      : [g.damage, g.sr !== undefined && `SR ${g.sr}`, g.hp && `${g.hp} HP`, g.range && `${g.range} m`].filter(Boolean).join(" · ");
    let out = this.#startingKit();
    // Owned
    const carried = encCarried(c), max = maxEnc(c), over = encOver(c), stowed = encStowed(c);
    const enc = `<span class="rqgcm-pool"${stowed ? ` data-tooltip="${stowed} more ENC stowed on your mount or at home"` : ""}><span class="dim">ENC carried</span> <b class="${over ? "bad" : carried === max ? "warn" : "good"}">${carried}</b><span class="faint"> / ${max}</span>${over ? ` <span class="bad small">(+${over} over)</span>` : ""}</span>`;
    const silverPool = pool("Silver left", b.silver.total + familySilver(c), b.silver.spent + extraItemsCost(c), " L");
    const owned = c.gear.map(g => {
      const item = gearById(g.id);
      if (!item) return "";
      return `<li><span class="main"><strong>${docLink(item.name, item.compendium)}</strong> ${g.kit ? pill("starting gear · free", "good") : ""} ${item.compendium ? "" : pill("not in compendium", "dim-pill")} <span class="faint small">${esc(stats(item))}</span></span>
        <span class="rqgcm-row nowrap">${item.enc > 0 ? `<span class="faint small">ENC ${Math.round(item.enc * g.qty * 100) / 100}</span>` : ""}
        ${btn(g.stowed ? "On mount" : "Carried", "stow", { uid: g.uid }, { cls: `small${g.stowed ? " stowed" : ""}`, title: g.stowed ? "Kept on your mount or at home; not counted toward ENC" : "Carried or worn; counts toward ENC" })}
        <span class="dim small">${g.kit ? "free" : lunars(item.cost * g.qty)}</span>
        <span class="rqgcm-stepper">${btn("−", "gearQty", { uid: g.uid, qty: g.qty - 1 }, { cls: "ghost" })}<span class="val">${g.qty}</span>${btn("+", "gearQty", { uid: g.uid, qty: g.qty + 1 }, { cls: "ghost" })}</span></span></li>`;
    }).join("");
    const extras = (c.extraItems ?? []).map(x => `<li><span class="main"><img class="icon" src="${esc(x.img || "icons/svg/item-bag.svg")}"> <strong>${docLink(x.name, x.uuid)}</strong> <span class="faint small">${esc(x.type)}</span></span>
        <span class="rqgcm-row nowrap"><span class="dim small">${lunars((Number(x.cost) || 0) * x.qty)}</span>
        <span class="rqgcm-stepper">${btn("−", "extraQty", { uid: x.uid, qty: x.qty - 1 }, { cls: "ghost" })}<span class="val">${x.qty}</span>${btn("+", "extraQty", { uid: x.uid, qty: x.qty + 1 }, { cls: "ghost" })}</span></span></li>`).join("");
    out += section("Owned", (c.gear.length || extras ? "" : `<p class="dim">Nothing yet. Your occupation sets your starting wealth${occupationOf(c)?.wealthNote ? ` (${esc(occupationOf(c).wealthNote)})` : ""}.</p>`)
      + hint("Only what you carry or wear counts toward ENC. Mark spare weapons and gear <em>On mount</em> to leave them on your riding animal, in camp or at home. Each point over your maximum costs 1 MOV and −5% to Agility, Manipulation, Stealth and weapon skills; Dodge also drops 1% per point of ENC you carry.")
      + `<ul class="rqgcm-list">${owned}${extras}</ul>
      <div class="rqgcm-drop" data-drop="extra"><i class="fa-solid fa-hand-holding-hand"></i> Drop any item from a compendium or the Items sidebar here to add it (its price comes off your silver).</div>`, `${silverPool}${enc}`);
    // Buy
    const cat = this.ui.gearCat;
    const q = (this.ui.gearSearch ?? "").trim().toLowerCase();
    const tabs = `<div class="rqgcm-tabs">${GEAR_CATS.map(([id, name]) => `<button type="button" class="${cat === id ? "selected" : ""}" data-ui-set="gearCat" data-value="${id}">${name}</button>`).join("")}</div>
      <input type="search" data-ui="gearSearch" data-live="1" value="${esc(this.ui.gearSearch)}" placeholder="Search…">`;
    let lastGroup = null;
    const rows = GEAR.filter(g => g.category === cat && (!q || g.name.toLowerCase().includes(q) || (g.originalName ?? "").toLowerCase().includes(q))).map(g => {
      const head = g.group && g.group !== lastGroup ? `<li class="group"><h4>${esc(g.group)}</h4></li>` : "";
      lastGroup = g.group;
      const detail = [stats(g), g.skill && g.category !== "shield" && skillById(g.skill)?.name, g.enc ? `ENC ${g.enc}` : "", g.mqPenalty ? `Move Quietly −${g.mqPenalty}%` : ""].filter(Boolean).join(" · ");
      return `${head}<li><span class="main"><strong>${docLink(g.name, g.compendium)}</strong> ${g.skill && cultural.has(g.skill) ? pill("cultural", "accent") : ""} ${g.compendium ? "" : pill("not in compendium", "dim-pill")} <span class="faint small">${esc(detail)}</span></span>
        <span class="rqgcm-row nowrap"><span class="dim small">${lunars(g.cost)}${g.costMax ? `–${lunars(g.costMax)}` : ""}</span>${btn("Add", "buy", { id: g.id })}</span></li>`;
    }).join("");
    out += section("Buy", tabs + `<ul class="rqgcm-list">${rows}</ul>`);
    return out;
  }

  #startingKit() {
    const c = this.c;
    const occ = occupationOf(c);
    const kit = occupationKit(c);
    if (!occ || !kit) return "";
    const kitItems = c.gear.filter(g => g.kit && !g.kitSkill);
    const expected = kitGear(c.occupation, c.kitPicks, uid);
    const missing = expected.filter(e => !kitItems.some(g => g.id === e.id));
    const weaponSkills = kitWeaponSkills(c);
    let body = hint("Your occupation's equipment is yours free; it doesn't cost any of your starting silver. Remove anything you don't want below.");
    body += (kit.choices ?? []).map((ch, i) => `<div class="rqgcm-row"><span>${esc(ch.label)}</span>${select("kitChoice", { index: i }, ch.options.map(id => ({ value: id, label: id.split("+").map(x => gearById(x)?.name ?? x).join(" + ") })), c.kitPicks[i] ?? ch.options[0])}</div>`).join("");
    if (weaponSkills.length) {
      body += `<h4>${kit.weapons === "appropriate" ? "Your weapons" : "Cultural weapons"} (free, one per skill)</h4><ul class="rqgcm-grants">${weaponSkills.map(skill => {
        const options = weaponsForSkill(skill);
        const taken = c.gear.find(g => g.kitSkill === skill);
        return `<li><span class="kit-skill">${esc(skillName(c, skill))}</span>${options.length ? select("kitWeapon", { skill }, options.map(o => ({ value: o.id, label: o.name })), taken?.id ?? "", "— none —") : `<span class="faint small">no catalog item</span>`}</li>`;
      }).join("")}</ul>${hint(kit.weapons === "appropriate" ? "The book gives \"appropriate weapons\": one for each weapon skill your occupation trains." : "The book gives your cultural weapons: one for each cultural weapon skill your occupation trains (or any cultural weapon if it trains none).")}`;
    }
    if (kit.other.length) body += `<h4>Also in your kit</h4><ul class="rqgcm-plain small">${kit.other.map(t => `<li>${esc(t)}</li>`).join("")}</ul>`;
    return section(`Starting kit: ${esc(occ.name)}`, body, missing.length ? btn("Restore kit", "restoreKit", {}, { cls: "small" }) : "");
  }

  /* ------------------------------------------------------------ 11. other information */

  #stepOther() {
    const c = this.c;
    const birth = birthDate(c);
    const d = computeDerived(c);
    const b = computeBudget(c);
    const decades = extraDecades(c);
    const aging = agingRequired(c);
    const region = regionOf(c);
    const occ = occupationOf(c);
    const field = (k, label, ph = "", wide = false) => `<label${wide ? ` class="wide"` : ""}>${label}<input type="text" data-path="info.${k}" value="${esc(c.info[k])}" placeholder="${esc(ph)}"></label>`;
    const details = `<div class="rqgcm-form cols">${field("gender", "Gender", "as you like")}
      <label>Handedness${select("path", { path: "info.handedness" }, [{ value: "right", label: "Right-handed" }, { value: "left", label: "Left-handed (thought unlucky)" }], c.info.handedness)}</label>
      ${field("tribe", "Tribe or city", region?.name ?? "e.g. Colymar")}${field("clan", "Clan", "e.g. Ernaldori")}${field("father", "Father")}${field("mother", "Mother")}${field("scars", "Scars", "where and how you got them", true)}</div>
      ${hint("Name lists for each homeland are in the Homelands chapter.")}`;
    let out = section("Personal details", details);
    const birthBody = `<dl class="rqgcm-facts"><dt>Season</dt><dd>${birth.season ?? `<span class="faint">from your highest elemental rune (not Moon)</span>`}</dd>
      <dt>Week</dt><dd>${birth.week ?? `<span class="faint">tied Power runes: pick one</span>`}</dd>
      <dt>Day</dt><dd class="rqgcm-row">${select("path", { path: "info.birthDay", dtype: "Number" }, [{ value: 0, label: "—" }, ...WEEKDAYS.map((n, i) => ({ value: i + 1, label: n }))], c.info.birthDay)}${btn("Roll", "rollDay", {}, { cls: "small" })}</dd>
      <dt>Year</dt><dd>${1625 - c.age}</dd></dl>${hint("Play starts in 1625. Change your age on the Concept step.")}`;
    out += section("Birth", birthBody);
    const heir = `<div class="rqgcm-row"><input type="text" class="grow" data-path="info.heirloom" value="${esc(c.info.heirloom)}" placeholder="Roll or describe your heirloom">${btn("Roll D20", "rollHeirloom")}</div>
      <details><summary class="dim">Heirloom table: roll, or choose one with your gamemaster's approval</summary><ul class="rqgcm-list">${HEIRLOOMS.filter(([r]) => r !== "20").map(([r, t]) => {
        const on = c.info.heirloom.startsWith(`${r}: `);
        return `<li class="${on ? "chosen" : ""}"><span class="main"><span class="faint">${r}</span> ${esc(t)}</span>${btn(on ? "Clear" : "Choose", "heirloom", { roll: r }, { cls: "small" })}</li>`;
      }).join("")}</ul></details>${hint("Add any skill, passion or Reputation bonus it gives on the Family & Passions step.")}`;
    out += section("Family heirloom", heir);
    out += section("Reputation", `<dl class="rqgcm-facts"><dt>Clan member</dt><dd>${RULES.startingReputation}%</dd><dt>Occupation</dt><dd>+${occ?.reputation ?? 0}%</dd><dt>Family history &amp; heirloom</dt><dd>+${c.reputation}%</dd><dt><strong>Total</strong></dt><dd><strong>${d.reputation}%</strong></dd></dl>`);
    if (decades > 0 || aging > 0) {
      let body = "";
      if (decades > 0) {
        const olderOptions = skillChoices(c, [...new Set([...occupationGrants(c), ...cultGrants(c)].map(g => g.key))]);
        body += hint(`For ${decades} decade${decades > 1 ? "s" : ""} over ${RULES.startingAge}: +${RULES.olderRunePoints * decades} Rune points and +${RULES.olderSpiritMagic * decades} point${decades > 1 ? "s" : ""} of spirit magic (added automatically), and +${RULES.olderSkillBonus}% to ${RULES.olderSkillPicks * decades} occupation or cult skills:`)
          + `<div class="rqgcm-row">${pool("Picks", b.olderPicks.total, b.olderPicks.spent)}</div><ul class="rqgcm-grants">${Array.from({ length: b.olderPicks.total }, (_, i) => `<li><b class="good">+${RULES.olderSkillBonus}%</b> ${skillSelect("older", { index: i }, olderOptions, c.olderPicks[i] ?? "")}</li>`).join("")}</ul>`;
      }
      if (aging > 0) {
        body += hint(`Aging: take ${aging} point${aging > 1 ? "s" : ""} off STR, CON or DEX (one per two years or part over ${RULES.agingFromAge}).`)
          + `<div class="rqgcm-row">${["str", "con", "dex"].map(ch => `<span class="rqgcm-row small">${CHAR_NAMES[ch]} ${stepper(`agingLoss.${ch}`, c.agingLoss[ch] ?? 0, { max: 20 })}</span>`).join("")}</div>`;
      }
      out += section(`Older adventurer (age ${c.age})`, body);
    }
    return out;
  }

  /* ------------------------------------------------------------ 12. sheet */

  #stepSheet() {
    const c = this.c;
    const d = computeDerived(c);
    const issues = allIssues(c);
    const errors = issues.filter(i => i.severity === "error");
    const warnings = issues.filter(i => i.severity === "warning");
    const stepLabel = (id) => STEPS.find(s => s.id === id)?.label ?? id;
    const issueList = issues.length
      ? `<ul class="rqgcm-issues">${[...errors, ...warnings].map(i => `<li class="${i.severity === "error" ? "bad" : "warn"}"><a data-action="goStep" data-step="${i.step}">${esc(stepLabel(i.step))}</a>: ${esc(i.message)}</li>`).join("")}</ul>`
      : `<p class="good"><i class="fa-solid fa-circle-check"></i> Ready for adventure: every rule check passes.</p>`;
    let out = section("Rule checks", issueList, errors.length ? pill(`${errors.length} to fix`, "bad") : pill("ready", "good"));

    const ident = [["Homeland", [homelandOf(c)?.name, regionOf(c)?.name].filter(Boolean).join(", ")], ["Occupation", occupationOf(c)?.name], ["Cult", cultOf(c)?.name], ["Age", c.age], ["Reputation", `${d.reputation}%`]]
      .map(([k, v]) => `<dt>${k}</dt><dd>${esc(v ?? "—")}</dd>`).join("");
    const chars = CHARS.map(ch => `<dt>${CHAR_NAMES[ch]}</dt><dd>${charValue(c, ch)}</dd>`).join("");
    const derived = [["HP", d.hp], ["MP", d.magicPoints], ["Damage bonus", d.damageBonus], ["Spirit combat", d.spiritDamage], ["Healing", d.healingRate], ["DEX SR", d.dexSR], ["SIZ SR", d.sizSR], ["Max ENC", d.maxEnc], ["MOV", d.move], ["Rune points", d.runePoints]]
      .map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("");
    out += `<div class="rqgcm-three">${section("Adventurer", `<dl class="rqgcm-facts">${ident}</dl>`)}${section("Characteristics", `<dl class="rqgcm-facts">${chars}</dl>`)}${section("Attributes", `<dl class="rqgcm-facts">${derived}</dl>`)}</div>`;

    const runes = [...ELEMENTAL_RUNES, ...POWER_PAIRS.flat()].map(r => `<dt>${RUNE_NAMES[r]}</dt><dd>${runeValue(c, r)}%</dd>`).join("");
    const passions = c.passions.map(p => `<dt>${esc(p.kind)}${p.target ? ` (${esc(p.target)})` : ""}</dt><dd>${p.value}%</dd>`).join("") || "<dd class='dim'>none</dd>";
    const armor = armorByLocation(c);
    const locs = LOCATIONS.map(l => `<dt>${esc(LOCATION_NAMES[l])}</dt><dd>${d.locations[l]} HP · ${armor[l]} AP</dd>`).join("");
    out += `<div class="rqgcm-three">${section("Runes", `<dl class="rqgcm-facts">${runes}</dl>`)}${section("Passions", `<dl class="rqgcm-facts">${passions}</dl>`)}${section("Hit locations", `<dl class="rqgcm-facts">${locs}</dl>`)}</div>`;

    const lines = skillLines(c).filter(l => !isUnraised(l));
    const byCat = Object.keys(CATEGORY_NAMES).map(cat => {
      const rows = lines.filter(l => l.skill.category === cat);
      if (!rows.length) return "";
      return `<div class="rqgcm-skillcat"><h4>${CATEGORY_NAMES[cat]} <span class="faint">${signed(categoryMod(c, cat))}</span></h4>${rows.map(l => {
        const loaded = loadedSkill(c, l);
        return `<div class="line"><span>${esc(l.name)}</span><b>${l.total}%${loaded !== l.total ? ` <span class="warn small">(${loaded}%)</span>` : ""}</b></div>`;
      }).join("")}</div>`;
    }).join("");
    out += section("Skills", `<div class="rqgcm-skillgrid">${byCat}</div>`);

    const cult = cultOf(c);
    if (cult) {
      const spirit = knownSpirit(c).map(k => `${esc(spiritSpellById(k.id)?.name ?? k.id)} ${k.points}`).join(", ") || "none";
      const runeSp = c.runeSpells.map(id => esc(runeSpellById(id)?.name ?? id)).join(", ") || "none";
      const sorc = sorceryLines(c).map(l => `${esc(l.name)} ${l.total}%`).join(", ");
      out += section("Magic", `<dl class="rqgcm-facts wide"><dt>Spirit magic</dt><dd>${spirit}</dd><dt>Special Rune magic</dt><dd>${runeSp} (plus the cult's common Rune magic)</dd>${sorc ? `<dt>Sorcery</dt><dd>${sorc}</dd>` : ""}</dl>`);
    }
    const gear = c.gear.map(g => { const it = gearById(g.id); return it ? `${esc(it.name)}${g.qty > 1 ? ` ×${g.qty}` : ""}` : ""; }).filter(Boolean);
    const extras = (c.extraItems ?? []).map(x => `${esc(x.name)}${x.qty > 1 ? ` ×${x.qty}` : ""}`);
    const swaps = swapList(c);
    out += section("Equipment", `<p>${[...gear, ...extras].join(", ") || "<span class='dim'>none</span>"}</p><p class="dim small">Silver left: ${silverLeft(c)} L (added to the actor as Lunars).</p>${swaps.length ? `<p class="small">Weapon swaps: ${swaps.map(esc).join("; ")}</p>` : ""}`);

    // Compendium coverage
    const notFound = [
      ...c.gear.map(g => gearById(g.id)).filter(it => it && !it.compendium).map(it => it.name),
      ...knownSpirit(c).filter(k => !entryFor("spirit", k.id)).map(k => spiritSpellById(k.id)?.name ?? k.id),
      ...c.runeSpells.filter(id => !entryFor("rune", id)).map(id => runeSpellById(id)?.name ?? id),
      ...(cult && !entryFor("cult", cult.id) ? [cult.name] : [])
    ];
    const create = `<p>Creating the adventurer copies every item from the <strong>RuneQuest: Glorantha Compendium</strong>: skills, Runes, Passions, the cult and its Rune magic, spirit magic, weapons, armor and gear, with this build's values on top.</p>
      ${notFound.length ? `<p class="warn small">Not in the compendium, so made from the rules data: ${esc([...new Set(notFound)].join(", "))}.</p>` : ""}
      <div class="rqgcm-row"><button type="button" class="primary big" data-action="createActor"><i class="fa-solid fa-user-check"></i> Create adventurer</button>
      <button type="button" data-action="saveToChat"><i class="fa-solid fa-floppy-disk"></i> Save to chat</button>
      <button type="button" data-action="exportJson"><i class="fa-solid fa-file-export"></i> Export JSON</button></div>`;
    out += section("Create", create);
    return out;
  }

  /* ------------------------------------------------------------ events */

  _onRender(context, options) {
    super._onRender?.(context, options);
    const html = this.element;
    html.querySelectorAll("[data-path]").forEach(el => el.addEventListener("change", ev => this.#onPathChange(ev)));
    html.querySelectorAll("[data-change]").forEach(el => el.addEventListener("change", ev => this.#onChangeOp(ev)));
    html.querySelectorAll("input[data-num-key]").forEach(el => el.addEventListener("keydown", ev => {
      if (ev.key !== "ArrowUp" && ev.key !== "ArrowDown") return;
      ev.preventDefault();
      const step = ev.shiftKey ? 1 : Number(el.dataset.step) || 1;
      const cur = Number(el.value) || 0;
      const lo = el.min === "" ? 0 : Number(el.min), hi = el.max === "" ? 999 : Number(el.max);
      const next = Math.max(lo, Math.min(hi, cur + (ev.key === "ArrowUp" ? step : -step)));
      if (next === cur) return;
      this._focusNum = el.dataset.numKey;
      this.#run(el.dataset.change, next, { ...el.dataset });
    }));
    html.querySelectorAll("[data-ui]").forEach(el => {
      const isBox = el.type === "checkbox";
      const live = !!el.dataset.live;
      const apply = () => {
        this.ui[el.dataset.ui] = isBox ? el.checked : el.value;
        this._focusUi = live ? el.dataset.ui : null;
        this.render();
      };
      el.addEventListener(live ? "input" : "change", live ? foundry.utils.debounce(apply, 300) : apply);
    });
    html.querySelectorAll("[data-ui-set]").forEach(el => el.addEventListener("click", () => { this.ui[el.dataset.uiSet] = el.dataset.value; this.render(); }));
    html.querySelectorAll("[data-drop]").forEach(el => {
      el.addEventListener("dragover", ev => { ev.preventDefault(); el.classList.add("over"); });
      el.addEventListener("dragleave", () => el.classList.remove("over"));
      el.addEventListener("drop", ev => { el.classList.remove("over"); this.#onDrop(ev); });
    });
    if (this._focusNum) {
      const el = [...html.querySelectorAll("input[data-num-key]")].find(e => e.dataset.numKey === this._focusNum);
      el?.focus();
      this._focusNum = null;
    }
    if (this._focusUi) {
      const el = html.querySelector(`[data-ui="${this._focusUi}"]`);
      if (el) { el.focus(); const v = el.value; el.value = ""; el.value = v; }
      this._focusUi = null;
    }
  }

  #run(op, value, ds) {
    const fn = OPS[op];
    if (!fn) return console.warn(`${MODULE_ID} | unknown op ${op}`);
    const next = fn(this.c, value, ds, this);
    if (next && typeof next === "object") this.c = { ...next, step: this.c.step, img: this.c.img, extraItems: next.extraItems ?? this.c.extraItems, owner: game.user.id };
    if (op.startsWith("fam") || ["pickHomeland", "randomHomeland", "pickCult", "pickOccupation", "resetPassions"].includes(op)) syncFamily(this.c);
    this.commit();
  }

  #onChangeOp(ev) {
    const el = ev.currentTarget;
    const op = el.dataset.change;
    if (op === "path") return; // handled by the data-path listener
    this.#run(op, el.type === "checkbox" ? el.checked : el.value, { ...el.dataset });
  }

  #onPathChange(ev) {
    const el = ev.currentTarget;
    let value;
    if (el.type === "checkbox") value = el.checked;
    else if (el.dataset.dtype === "Number" || el.type === "number") value = el.value === "" ? 0 : Number(el.value);
    else value = el.value;
    this.#setPath(el.dataset.path, value);
  }

  #setPath(path, value) {
    set(this.c, path, value);
    this.commit();
  }

  async #onDrop(ev) {
    ev.preventDefault();
    const TE = foundry.applications?.ux?.TextEditor?.implementation ?? globalThis.TextEditor;
    const data = TE.getDragEventData(ev);
    if (data?.type !== "Item" || !data.uuid) return ui.notifications.warn("Drop an item here.");
    const doc = await fromUuid(data.uuid);
    if (!doc) return;
    if (!["weapon", "armor", "gear"].includes(doc.type)) return ui.notifications.warn("Only weapons, armor and gear can be bought here. Spells, skills and cults come from the other steps.");
    const sys = doc.system ?? {};
    this.c.extraItems = [...(this.c.extraItems ?? []), {
      uid: uid(), uuid: doc.uuid, name: doc.name, type: doc.type, img: doc.img,
      cost: Number(sys.price?.real ?? 0) || 0, enc: Number(sys.encumbrance ?? 0) || 0, qty: 1
    }];
    this.commit();
  }

  /* ------------------------------------------------------------ actions */

  static #onOp(ev, target) {
    const ds = { ...target.dataset };
    // − / + beside a number box: run the box's own op with the new value, then put focus back in the box
    if (ds.op === "setNum") {
      const box = target.parentElement?.querySelector("input[data-num-key]");
      this._focusNum = box?.dataset.numKey ?? null;
      return this.#run(ds.num, ds.value, ds);
    }
    this.#run(ds.op, undefined, ds);
  }
  static #onGoStep(ev, target) { this.c.step = target.dataset.step; this.commit(); }
  static #onNextStep() { const i = STEPS.findIndex(s => s.id === this.c.step); this.c.step = STEPS[Math.min(STEPS.length - 1, i + 1)].id; this.commit(); }
  static #onPrevStep() { const i = STEPS.findIndex(s => s.id === this.c.step); this.c.step = STEPS[Math.max(0, i - 1)].id; this.commit(); }

  static async #onOpenDoc(ev, target) {
    const doc = await fromUuid(target.dataset.uuid).catch(() => null);
    doc?.sheet?.render(true);
  }

  static #onPickImage() {
    const FP = foundry.applications?.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
    new FP({ type: "image", current: this.c.img, callback: (path) => { this.c.img = path; this.commit(); } }).render(true);
  }

  static async #onReset() {
    const ok = await foundry.applications.api.DialogV2.confirm({ window: { title: "Start over?" }, content: "<p>Clear this build and start a new adventurer? Save it to chat or export it first if you want to keep it.</p>" });
    if (!ok) return;
    this.c = { ...newCharacter(), owner: game.user.id };
    this.dirty = false;
    this.render();
  }

  static async #onSaveToChat() { await this.saveToChat(); }

  static #onExport() { exportBuild(this.c); }

  static async #onImport() {
    try {
      const c = await pickBuildFile();
      if (!c) return;
      c.step = "concept";
      this.c = c;
      syncFamily(this.c);
      this.commit();
      ui.notifications.info(`Imported ${c.name || "the adventurer"}.`);
    } catch (err) {
      ui.notifications.error(`Import failed: ${err.message}`);
    }
  }

  static async #onCreate(ev, target) {
    const c = this.c;
    const errors = allIssues(c).filter(i => i.severity === "error");
    if (errors.length) {
      const ok = await foundry.applications.api.DialogV2.confirm({
        window: { title: "Create anyway?" },
        content: `<p>This build still has ${errors.length} rule problem${errors.length === 1 ? "" : "s"}:</p><ul>${errors.slice(0, 8).map(i => `<li>${esc(i.message)}</li>`).join("")}</ul><p>Create the adventurer anyway?</p>`
      });
      if (!ok) return;
    }
    target.disabled = true;
    try {
      // A build saved by a player and opened by the GM is created for that player.
      const player = c.player && c.player !== game.user.id && game.users.get(c.player) ? c.player : null;
      const ownerId = player ?? (game.user.isGM ? null : game.user.id);
      const { actor, report } = game.user.can("ACTOR_CREATE") ? await createActor(c, { ownerId }) : await requestCreate(c);
      ui.notifications.info(`${actor?.name ?? "Your adventurer"} is ready.${report?.missing?.length ? ` ${report.missing.length} item${report.missing.length === 1 ? " was" : "s were"} not in the RuneQuest Compendium and came from the rules data.` : ""}`);
      actor?.sheet?.render(true);
    } catch (err) {
      console.error(`${MODULE_ID} | create failed`, err);
      ui.notifications.error(`The adventurer could not be created: ${err.message}`);
    } finally {
      target.disabled = false;
    }
  }
}

