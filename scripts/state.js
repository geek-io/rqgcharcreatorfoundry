/**
 * The adventurer being built: a "Character" in the web creator's format (see scripts/vendor/rqgcc), so the rules
 * engine can compute everything from it, plus a few fields of our own (portrait, step, compendium extras).
 * Ported from the web creator's state/store.ts without the React parts.
 */
import { homelandById, withKit } from "./vendor/rqgcc/engine/calc.js";
import { RQG_OPTIONS, RULES } from "./vendor/rqgcc/engine/rules.js";

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export function newCharacter() {
  const now = new Date().toISOString();
  return {
    id: uid(), schema: 1, created: now, updated: now,
    name: "", concept: "", notes: "", age: RULES.startingAge,
    options: { ...RQG_OPTIONS },
    homeland: "", homelandPicks: {}, region: "", regionPicks: {},
    runes: { primary: "", secondary: "", tertiary: "" }, powerPicks: [], runeBonus: {},
    chars: { str: 10, con: 10, siz: 13, dex: 10, int: 13, pow: 10, cha: 10 }, topUp: {}, runeCharToCha: {},
    passions: [], reputation: 0, historySkills: [], favored: {},
    occupation: "", occupationPicks: {}, swaps: {},
    cult: "", cultStartPicks: {}, cultPicks: [], powSacrifice: 0,
    personal25: [], personal10: [], extraSkills: [],
    spiritMagic: [], runeSpells: [], sorcery: { runes: [], techniques: [], spells: [], cultSpells: [] },
    olderPicks: [], agingLoss: {},
    gear: [], kitPicks: {},
    info: { gender: "", handedness: "right", birthDay: 0, tribe: "", clan: "", father: "", mother: "", heirloom: "", scars: "" },
    // Charactermancer-only fields
    img: "",
    step: "concept",
    /** Items dropped in from any compendium: { uid, uuid, name, type, img, cost, enc, qty } */
    extraItems: [],
    /** Step 2 family history rolls (see family.js) and what they gave. */
    family: { homeland: "", gpOcc: "", pOcc: "", years: {}, siblings: { parents: [], own: [] } },
    familyRep: 0, familySilver: 0, familyRunePoints: 0
  };
}

/** Starting passions for a homeland. */
export function homelandPassions(homeland) {
  return (homelandById(homeland)?.passions ?? []).map(p => ({ uid: uid(), ...p }));
}

/** Fill fields missing from older saves or from a web creator export, and hand out a starting kit never received. */
export function normalize(raw) {
  const { sheet: _sheet, homebrew: _homebrew, ...choices } = raw ?? {};
  const base = newCharacter();
  const c = {
    ...base, ...choices,
    options: { ...base.options, ...choices.options },
    runes: { ...base.runes, ...choices.runes },
    chars: { ...base.chars, ...choices.chars },
    sorcery: { ...base.sorcery, ...choices.sorcery },
    info: { ...base.info, ...choices.info },
    id: choices.id ?? base.id,
    extraItems: Array.isArray(choices.extraItems) ? choices.extraItems : [],
    family: { ...base.family, ...(choices.family ?? {}) }
  };
  for (const k of ["passions", "historySkills", "cultPicks", "personal25", "personal10", "extraSkills", "spiritMagic", "runeSpells", "olderPicks", "gear", "powerPicks"])
    if (!Array.isArray(c[k])) c[k] = [];
  for (const k of ["homelandPicks", "regionPicks", "occupationPicks", "cultStartPicks", "swaps", "kitPicks", "runeBonus", "topUp", "runeCharToCha", "agingLoss", "favored"])
    if (!c[k] || typeof c[k] !== "object" || Array.isArray(c[k])) c[k] = {};
  return c.occupation && c.kitFor === undefined ? withKit(c, c.occupation, uid) : c;
}
