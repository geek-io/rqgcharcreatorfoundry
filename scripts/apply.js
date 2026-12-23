/**
 * Turn a finished build into an rqg "character" actor.
 *
 * Every item comes from the RuneQuest Compendium when it has one (a copy of the compendium document, with the build's
 * chance, points or quantity on top); the rules data only fills in for things the compendium doesn't have.
 * Items are created in three batches so the rqg system's item lifecycles behave:
 *   1. hit locations, Runes, skills and Passions (weapons look for their skills and need a right arm),
 *   2. the cult, with a fixed id (the system then adds the cult's common Rune magic itself),
 *   3. special Rune magic (linked to the cult), spirit magic, weapons, armor and gear.
 */
import { MODULE_ID, SOCKET, esc } from "./constants.js";
import { entryFor, findEntry, getCatalog, kebab, loadCatalog } from "./catalog.js";
import {
  LOCATION_NAMES, birthDate, charValue, computeDerived, cultOf, gearById, homelandOf, knownSpirit,
  occupationKit, occupationOf, parseKey, regionOf, runeSpellById, runeValue, skillLines, sorceryLines, sorceryMasteries,
  spiritSpellById, swapList
} from "./vendor/rqgcc/engine/calc.js";
import { CHAR_DICE } from "./vendor/rqgcc/engine/rules.js";
import { CHARS, ELEMENTAL_RUNES, POWER_PAIRS } from "./vendor/rqgcc/engine/types.js";
import {
  FOUNDRY_HIT_LOCATIONS, FOUNDRY_HOMELAND, FOUNDRY_OCCUPATION, FOUNDRY_RUNES, FOUNDRY_SKILLS
} from "./vendor/rqgcc/data/foundryMap.js";
import { silverLeft } from "./summary.js";
import { familyEffects, loadFamilyData, timeline, WHO } from "./family.js";

const CHAR_KEYS = { str: "strength", con: "constitution", siz: "size", dex: "dexterity", int: "intelligence", pow: "power", cha: "charisma" };
/** Skills whose subject items in the compendium use another name: "Speak (Heortling)", "Animal Lore". */
const SUBJECT_NAMES = {
  speak_own: s => [`Speak (${s})`],
  speak_other: s => [`Speak (${s})`],
  lore: s => [`${s} Lore`, `Lore (${s})`],
  drive: s => [`Drive ${s}`]
};
const RQG_CATEGORY = {
  agility: "agility", communication: "communication", knowledge: "knowledge", magic: "magic", manipulation: "manipulation",
  perception: "perception", stealth: "stealth", melee: "meleeWeapons", missile: "missileWeapons", shield: "shields"
};

const rqidFlags = (rqid) => (rqid ? { rqg: { documentRqidFlags: { id: rqid, lang: "en", priority: 0 } } } : {});

/** A copy of a compendium document, ready to embed. */
async function copyOf(uuid) {
  if (!uuid) return null;
  try {
    const doc = await fromUuid(uuid);
    if (!doc) return null;
    const data = doc.toObject();
    delete data._id; delete data.folder; delete data.sort; delete data.ownership;
    data._stats = { compendiumSource: uuid };
    return data;
  } catch (err) {
    console.warn(`${MODULE_ID} | could not load ${uuid}`, err);
    return null;
  }
}

function setRqid(data, rqid) {
  data.flags ??= {};
  data.flags.rqg ??= {};
  data.flags.rqg.documentRqidFlags = { ...(data.flags.rqg.documentRqidFlags ?? { lang: "en", priority: 0 }), id: rqid };
}

/* ------------------------------------------------------------------ skills */

async function skillItem(c, line, report) {
  const { id, subject } = parseKey(line.key);
  const f = FOUNDRY_SKILLS[id] ?? {};
  const gained = Math.max(0, line.total - line.base - line.catMod);
  let entry = null;
  let generic = null;
  if (subject) {
    const names = [...(SUBJECT_NAMES[id]?.(subject) ?? []), `${f.skillName ?? line.skill.name} (${subject})`, line.name];
    entry = findEntry({ type: "skill", names });
    if (!entry) generic = entryFor("skill", id);
  } else {
    entry = entryFor("skill", id) ?? findEntry({ type: "skill", names: [line.name, f.name] });
  }
  const src = entry ?? generic;
  let data = src ? await copyOf(src.uuid) : null;
  if (!data) {
    report.missing.push(`Skill: ${line.name}`);
    data = {
      name: line.name, type: "skill", img: "systems/rqg/assets/images/items/skill.svg",
      system: { category: f.category ?? RQG_CATEGORY[line.skill.category], skillName: f.skillName ?? line.skill.name, specialization: subject ?? "", canGetExperience: true, hasExperience: false },
      flags: rqidFlags(subject ? `${f.rqid ?? `i.skill.${kebab(line.skill.name)}`}-${kebab(subject)}` : (f.rqid ?? `i.skill.${kebab(line.skill.name)}`))
    };
  } else if (!entry && generic) {
    // The generic "Customs (...)" item, named for this subject.
    const skillName = data.system.skillName || f.skillName || line.skill.name;
    data.name = `${skillName} (${subject})`;
    data.system.skillName = skillName;
    data.system.specialization = subject;
    setRqid(data, `${generic.rqid}-${kebab(subject)}`);
  }
  data.system.baseChance = line.base;
  data.system.gainedChance = gained;
  data.system.hasExperience = false;
  return data;
}

/* ------------------------------------------------------------------ runes & passions */

async function runeItems(c, report) {
  const runes = [...ELEMENTAL_RUNES, ...POWER_PAIRS.flat()];
  const out = [];
  for (const r of runes) {
    const f = FOUNDRY_RUNES[r];
    const entry = findEntry({ rqid: f?.rqid, type: "rune", names: [f?.name] });
    let data = entry ? await copyOf(entry.uuid) : null;
    if (!data) {
      report.missing.push(`Rune: ${f?.name ?? r}`);
      data = { name: f?.name ?? r, type: "rune", system: { rune: f?.rune ?? r, runeType: f?.runeType ?? "element", canGetExperience: true }, flags: rqidFlags(f?.rqid) };
    }
    data.system.chance = runeValue(c, r);
    data.system.hasExperience = false;
    out.push(data);
  }
  return out;
}

async function passionItems(c, report) {
  const out = [];
  for (const p of c.passions) {
    const target = String(p.target ?? "").trim();
    const name = target ? `${p.kind} (${target})` : p.kind;
    const entry = findEntry({ type: "passion", names: [name] }) ?? findEntry({ rqid: `i.passion.${kebab(p.kind)}`, type: "passion", names: [p.kind] });
    let data = entry ? await copyOf(entry.uuid) : null;
    if (!data) {
      report.missing.push(`Passion: ${name}`);
      data = { name, type: "passion", system: { canGetExperience: true } };
    }
    data.name = name;
    data.system.passion = p.kind;
    data.system.subject = target;
    data.system.chance = Math.max(0, Math.min(100, Number(p.value) || 0));
    data.system.hasExperience = false;
    setRqid(data, target ? `i.passion.${kebab(p.kind)}-${kebab(target)}` : `i.passion.${kebab(p.kind)}`);
    out.push(data);
  }
  return out;
}

/* ------------------------------------------------------------------ hit locations */

async function hitLocationItems() {
  const cat = getCatalog();
  if (cat?.human) {
    const human = await fromUuid(cat.human).catch(() => null);
    const locs = human?.items?.filter(i => i.type === "hitLocation").map(i => {
      const d = i.toObject();
      delete d._id;
      return d;
    }) ?? [];
    if (locs.length) return locs;
  }
  return FOUNDRY_HIT_LOCATIONS.map(h => ({ name: h.name, type: "hitLocation", system: foundry.utils.deepClone(h.system), flags: rqidFlags(h.rqid) }));
}

/* ------------------------------------------------------------------ magic */

async function cultItem(c, report) {
  const cult = cultOf(c);
  if (!cult) return null;
  const d = computeDerived(c);
  const entry = entryFor("cult", cult.id) ?? findEntry({ type: "cult", names: [cult.name, cult.deity] });
  let data = entry ? await copyOf(entry.uuid) : null;
  if (!data) {
    report.missing.push(`Cult: ${cult.name}`);
    data = { name: cult.name, type: "cult", system: { deity: cult.deity ?? cult.name, runeRqidLinks: [] } };
  }
  data._id = foundry.utils.randomID();
  data.system.joinedCults = [{ cultName: cult.name, tagline: "", rank: "initiate" }];
  const rp = d.runePoints + (Number(c.familyRunePoints) || 0); // a god's blessing from the family history
  data.system.runePoints = { value: rp, max: rp };
  if (cult.name !== data.system.deity && cult.name !== data.name) data.name = cult.name;
  return data;
}

async function runeMagicItems(c, cultData, report) {
  if (!cultData) return [];
  const common = new Set((cultData.system.commonRuneMagicRqidLinks ?? []).map(l => String(l.rqid ?? "").replace(/^.*(i\.rune-magic\.[^.]+)$/, "$1")));
  const out = [];
  for (const id of c.runeSpells) {
    const s = runeSpellById(id);
    const entry = entryFor("rune", id) ?? findEntry({ type: "runeMagic", names: [s?.name] });
    if (entry && common.has(entry.rqid)) continue; // the system adds the cult's common Rune magic itself
    let data = entry ? await copyOf(entry.uuid) : null;
    if (!data) {
      report.missing.push(`Rune spell: ${s?.name ?? id}`);
      data = { name: s?.name ?? id, type: "runeMagic", system: { points: s?.cost ?? 1, isStackable: !!s?.stackable, isOneUse: !!s?.oneUse, runeRqidLinks: [] } };
    }
    data.system.cultId = cultData._id;
    out.push(data);
  }
  return out;
}

async function spiritMagicItems(c, report) {
  const out = [];
  for (const k of knownSpirit(c)) {
    const s = spiritSpellById(k.id);
    const entry = entryFor("spirit", k.id) ?? findEntry({ type: "spiritMagic", names: [s?.name] });
    let data = entry ? await copyOf(entry.uuid) : null;
    if (!data) {
      report.missing.push(`Spirit spell: ${s?.name ?? k.id}`);
      data = { name: s?.name ?? k.id, type: "spiritMagic", system: { isVariable: !!s?.variable } };
    }
    data.system.points = k.points;
    out.push(data);
  }
  return out;
}

/* ------------------------------------------------------------------ equipment */

async function naturalWeapons(report) {
  const out = [];
  for (const [name, rqid] of [["Fist", "i.weapon.fist"], ["Grapple", "i.weapon.grapple"], ["Kick", "i.weapon.kick"]]) {
    const entry = findEntry({ rqid, type: "weapon", names: [name] });
    const data = entry ? await copyOf(entry.uuid) : null;
    if (!data) { report.missing.push(`Natural weapon: ${name}`); continue; }
    data.system.equippedStatus = "equipped";
    out.push(data);
  }
  return out;
}

async function gearItems(c, report) {
  const out = [];
  for (const g of c.gear) {
    const it = gearById(g.id);
    if (!it || g.qty <= 0) continue;
    const status = g.stowed ? "notCarried" : it.category === "armor" ? "equipped" : "carried";
    const entry = entryFor("gear", g.id);
    let data = entry ? await copyOf(entry.uuid) : null;
    if (!data) {
      if (it.category !== "gear") report.missing.push(`${it.category === "armor" ? "Armor" : "Weapon"}: ${it.name}`);
      else report.plain.push(it.name);
      if (it.category === "armor") {
        data = {
          name: it.name, type: "armor", system: {
            hitLocationRqidLinks: (it.covers ?? []).map(l => ({ rqid: `i.hit-location.${kebab(LOCATION_NAMES[l])}`, name: LOCATION_NAMES[l].replace(/\b\w/g, m => m.toUpperCase()) })),
            armorType: it.name, material: "", absorbs: it.ap ?? 0, encumbrance: it.enc, price: { real: it.cost, estimated: it.cost },
            moveQuietlyPenalty: it.mqPenalty ?? 0, physicalItemType: "unique"
          }
        };
      } else {
        data = { name: it.name, type: "gear", system: { physicalItemType: "unique", encumbrance: it.enc, price: { real: it.cost, estimated: it.cost } } };
      }
    }
    data.system.quantity = g.qty;
    data.system.equippedStatus = status;
    if (g.kit) foundry.utils.setProperty(data, `flags.${MODULE_ID}.startingKit`, true);
    out.push(data);
  }
  for (const x of c.extraItems ?? []) {
    if (!x.qty) continue;
    const data = await copyOf(x.uuid);
    if (!data) { report.missing.push(`Item: ${x.name}`); continue; }
    if (data.system && "quantity" in data.system) data.system.quantity = x.qty;
    out.push(data);
  }
  return out;
}

/** Whatever starting silver is left, as Lunars. */
function moneyItem(c) {
  const left = Math.max(0, Math.floor(silverLeft(c)));
  if (!left) return null;
  return {
    name: "Lunars", type: "gear", img: "systems/rqg/assets/images/currency/lunar.svg",
    system: { physicalItemType: "currency", quantity: left, price: { real: 1, estimated: 1 }, encumbrance: 0.00625, equippedStatus: "carried" },
    flags: rqidFlags("i.gear.lunars")
  };
}

/* ------------------------------------------------------------------ biography */

function biography(c, report) {
  const p = (t) => (t ? `<p>${esc(t).replace(/\n/g, "<br>")}</p>` : "");
  const rows = [];
  if (c.concept) rows.push(`<h3>Concept</h3>${p(c.concept)}`);
  if (c.notes) rows.push(`<h3>Notes & family history</h3>${p(c.notes)}`);
  const home = homelandOf(c), region = regionOf(c), occ = occupationOf(c), cult = cultOf(c);
  const birth = birthDate(c);
  const facts = [
    home && `<li><strong>Homeland:</strong> ${esc(home.name)}${region ? ` (${esc(region.name)})` : ""}</li>`,
    occ && `<li><strong>Occupation:</strong> ${esc(occ.name)}</li>`,
    cult && `<li><strong>Cult:</strong> ${esc(cult.name)} (initiate)</li>`,
    `<li><strong>Born:</strong> ${esc([birth.day, birth.week, birth.season].filter(Boolean).join(", ") || "—")}, ${1625 - c.age} ST</li>`,
    c.info.handedness === "left" && `<li>Left-handed</li>`,
    c.info.father && `<li><strong>Father:</strong> ${esc(c.info.father)}</li>`,
    c.info.mother && `<li><strong>Mother:</strong> ${esc(c.info.mother)}</li>`,
    c.info.heirloom && `<li><strong>Heirloom:</strong> ${esc(c.info.heirloom)}</li>`,
    c.info.scars && `<li><strong>Scars:</strong> ${esc(c.info.scars)}</li>`
  ].filter(Boolean);
  rows.push(`<h3>Background</h3><ul>${facts.join("")}</ul>`);
  if (region?.note) rows.push(`<p><em>${esc(region.note)}</em></p>`);
  const swaps = swapList(c);
  if (swaps.length) rows.push(`<p><strong>Weapon swaps (GM approved):</strong> ${swaps.map(esc).join("; ")}</p>`);
  const sorc = sorceryLines(c);
  if (sorc.length) {
    const m = sorceryMasteries(c);
    rows.push(`<h3>Sorcery</h3><p>Mastered: ${esc([...m.runes, ...m.techniques].join(", ") || "none")}</p><ul>${sorc.map(l => `<li>${esc(l.name)} ${l.total}%${l.costMultiplier > 1 ? ` (cost ×${l.costMultiplier})` : ""}</li>`).join("")}</ul><p><em>The rqg system has no sorcery items yet; these are kept here.</em></p>`);
  }
  const fam = familyLines(c);
  if (fam.length) rows.push(`<h3>Family history</h3><ul>${fam.map(l => `<li>${esc(l)}</li>`).join("")}</ul>`);
  const kit = occupationKit(c);
  if (kit?.other?.length) rows.push(`<p><strong>Also in the starting kit:</strong> ${kit.other.map(esc).join("; ")}</p>`);
  if (report.plain.length) rows.push(`<p><strong>Gear not in the compendium (added as plain items):</strong> ${report.plain.map(esc).join(", ")}</p>`);
  rows.push(`<p class="rqgcm-made"><em>Made with the RuneQuest Charactermancer.</em></p>`);
  return rows.join("\n");
}

/** The rolled family history as lines for the biography. */
function familyLines(c) {
  if (!c.family) return [];
  const out = [];
  for (const y of timeline(c)) {
    const done = y.steps.filter(s => s.row);
    if (!done.length) continue;
    out.push(`${y.label} (${WHO[y.who]}): ${done.map(s => s.row.text).join(" ")}`);
  }
  const sib = c.family.siblings ?? {};
  const list = (l) => (l?.length ? l.map(x => `${x.sex} (${x.fate})`).join(", ") : "none");
  if (sib.parents?.father) out.push(`Father's siblings: ${list(sib.parents.father)}. Mother's siblings: ${list(sib.parents.mother)}.`);
  if (sib.own?.list) out.push(`Siblings: ${list(sib.own.list)}; child number ${sib.own.birthOrder}.`);
  for (const n of familyEffects(c).notes) out.push(n);
  return out;
}

/* ------------------------------------------------------------------ create */

function dedupeByName(list) {
  const seen = new Set();
  return list.filter(d => {
    const k = `${d.type}|${d.name}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/**
 * Create the actor. Returns { actor, report } where report.missing lists anything that had no compendium item.
 */
export async function createActor(c, { ownerId = null, folder = null } = {}) {
  await loadCatalog();
  await loadFamilyData();
  const report = { missing: [], plain: [] };
  const d = computeDerived(c);
  const occ = occupationOf(c);
  const region = regionOf(c);

  const ownership = { default: 0 };
  if (ownerId) ownership[ownerId] = CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER;

  const name = c.name?.trim() || "Unnamed adventurer";
  const img = c.img || undefined;
  const actorData = {
    name, type: "character", img, folder, ownership,
    prototypeToken: { name, actorLink: true, disposition: CONST.TOKEN_DISPOSITIONS.FRIENDLY, ...(img ? { texture: { src: img } } : {}) },
    system: {
      characteristics: Object.fromEntries(CHARS.map(ch => {
        const dice = CHAR_DICE[ch];
        return [CHAR_KEYS[ch], { value: charValue(c, ch), formula: `${dice.n}D6${dice.bonus ? `+${dice.bonus}` : ""}` }];
      })),
      background: {
        species: "Human",
        occupation: FOUNDRY_OCCUPATION[c.occupation] ?? "",
        homeland: FOUNDRY_HOMELAND[c.homeland] ?? homelandOf(c)?.name ?? "",
        age: c.age,
        gender: c.info.gender,
        tribe: c.info.tribe || region?.name || "",
        clan: c.info.clan,
        reputation: d.reputation,
        ransom: occ?.ransom ?? null,
        biography: biography(c, report)
      },
      attributes: { magicPoints: { value: d.magicPoints }, hitPoints: { value: d.hp }, heroPoints: 0 }
    },
    flags: { [MODULE_ID]: { build: JSON.stringify(c), version: game.modules.get(MODULE_ID)?.version } }
  };

  // Batch 1: hit locations, Runes, skills, Passions.
  const lines = skillLines(c);
  const skills = [];
  for (const l of lines) skills.push(await skillItem(c, l, report));
  const first = dedupeByName([...(await hitLocationItems()), ...(await runeItems(c, report)), ...skills, ...(await passionItems(c, report))]);

  // Batch 2: the cult. Batch 3: everything that needs the cult or the hit locations.
  const cultData = await cultItem(c, report);
  const third = [
    ...(await runeMagicItems(c, cultData, report)),
    ...dedupeByName(await spiritMagicItems(c, report)),
    ...(await naturalWeapons(report)),
    ...(await gearItems(c, report))
  ];
  const money = moneyItem(c);
  if (money) third.push(money);

  const actor = await Actor.implementation.create(actorData);
  if (!actor) throw new Error("The actor could not be created.");
  await actor.createEmbeddedDocuments("Item", first);
  if (cultData) {
    await actor.createEmbeddedDocuments("Item", [cultData], { keepId: true });
    // Let the system finish embedding the cult's common Rune magic before adding the special spells.
    await new Promise(r => setTimeout(r, 300));
  }
  if (third.length) await actor.createEmbeddedDocuments("Item", third);

  if (report.missing.length) console.warn(`${MODULE_ID} | not found in the RuneQuest Compendium, created from the rules data:`, report.missing);
  return { actor, report };
}

/* ------------------------------------------------------------------ players without create permission */

/** Ask the active GM's client to create the actor for this player, then wait for it. */
export function requestCreate(c) {
  if (!game.users.activeGM) return Promise.reject(new Error("A Gamemaster must be connected to create your adventurer."));
  const requestId = foundry.utils.randomID();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { game.socket.off(SOCKET, handler); reject(new Error("The Gamemaster did not answer in time.")); }, 90000);
    const handler = async (msg) => {
      if (msg?.type !== "created" || msg.requestId !== requestId) return;
      clearTimeout(timer);
      game.socket.off(SOCKET, handler);
      if (msg.error) return reject(new Error(msg.error));
      let actor = null;
      for (let i = 0; i < 20 && !actor; i++) {
        actor = game.actors.get(msg.actorId);
        if (!actor) await new Promise(r => setTimeout(r, 250));
      }
      resolve({ actor, report: msg.report ?? { missing: [], plain: [] } });
    };
    game.socket.on(SOCKET, handler);
    game.socket.emit(SOCKET, { type: "create", requestId, userId: game.user.id, build: JSON.stringify(c) });
  });
}

/** On the active GM's client: create a player's adventurer and give them ownership. */
export async function handleSocket(msg) {
  if (msg?.type !== "create") return;
  if (!game.user.isGM || game.users.activeGM?.id !== game.user.id) return;
  const user = game.users.get(msg.userId);
  if (!user) return;
  try {
    const { normalize } = await import("./state.js");
    const c = normalize(JSON.parse(msg.build));
    const { actor, report } = await createActor(c, { ownerId: user.id });
    if (!user.character) await user.update({ character: actor.id }).catch(() => {});
    game.socket.emit(SOCKET, { type: "created", requestId: msg.requestId, actorId: actor.id, report });
  } catch (err) {
    console.error(`${MODULE_ID} | create for player failed`, err);
    game.socket.emit(SOCKET, { type: "created", requestId: msg.requestId, error: err.message });
  }
}

