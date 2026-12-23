/**
 * The item catalog: an index of the RuneQuest Compendium's Item packs, and the lookups that turn the rules engine's
 * ids (skills, gear, spells, cults) into compendium items. The compendium is the source of truth: its names, prices
 * and ENC replace the web creator's own, and the actor gets copies of its documents.
 */
import { COMPENDIUM_ID, MODULE_ID } from "./constants.js";
import { COMPENDIUM_MAP } from "./data/compendium-map.js";
import { GEAR } from "./vendor/rqgcc/data/index.js";

const ITEM_PACKS = ["skills", "creation", "passions", "runes", "cults", "spirit-magic", "rune-magic", "weapons", "armor", "gear"];
const ACTOR_PACKS = ["species"];

export const norm = (s) => String(s ?? "").toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]/g, "");

/** The system's rqid slug rule: "Bear's Skin" -> "bear-s-skin". */
export function kebab(s) {
  return String(s ?? "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/([a-z])([A-Z])|^-|-$/g, (_m, a, b) => (a && b ? `${a}-${b}` : ""))
    .toLowerCase();
}

/** Index fields to request: only those not already indexed, and none inside (or around) a field already indexed. */
function indexFields(documentName, wanted) {
  const have = CONFIG[documentName]?.compendiumIndexFields ?? [];
  const clash = (a, b) => a === b || a.startsWith(`${b}.`) || b.startsWith(`${a}.`);
  return wanted.filter(f => !have.some(h => clash(f, h)));
}

let catalog = null;
let loading = null;

/** Is the compendium module active? */
export const compendiumActive = () => !!game.modules.get(COMPENDIUM_ID)?.active;

/** Load (once) the index of every compendium item. */
export function loadCatalog() {
  if (catalog) return Promise.resolve(catalog);
  loading ??= buildCatalog().then(c => (catalog = c)).catch(err => {
    console.error(`${MODULE_ID} | catalog failed`, err);
    loading = null;
    throw err;
  });
  return loading;
}
export const getCatalog = () => catalog;

async function buildCatalog() {
  const byRqid = new Map();
  const byName = new Map();
  const packs = [];
  if (compendiumActive()) {
    for (const name of ITEM_PACKS) {
      const pack = game.packs.get(`${COMPENDIUM_ID}.${name}`);
      if (!pack) continue;
      packs.push(pack.collection);
      // The rqg system already adds "flags.rqg.documentRqidFlags" to every index; asking for a field inside it breaks the query.
      const index = await pack.getIndex({ fields: indexFields("Item", ["flags.rqg.documentRqidFlags", "system.price", "system.encumbrance"]) });
      for (const e of index) {
        if (!e.type || e.type === "Folder") continue;
        const entry = {
          uuid: e.uuid ?? `Compendium.${pack.collection}.Item.${e._id}`,
          name: e.name, type: e.type, img: e.img, pack: name,
          rqid: e.flags?.rqg?.documentRqidFlags?.id ?? "",
          price: Number(e.system?.price?.real ?? NaN), enc: Number(e.system?.encumbrance ?? NaN)
        };
        if (entry.rqid && !byRqid.has(entry.rqid)) byRqid.set(entry.rqid, entry);
        const key = `${entry.type}|${norm(entry.name)}`;
        if (!byName.has(key)) byName.set(key, entry);
      }
    }
  }
  // Species templates: the Human template's hit locations.
  let human = null;
  const speciesPack = compendiumActive() ? game.packs.get(`${COMPENDIUM_ID}.${ACTOR_PACKS[0]}`) : null;
  if (speciesPack) {
    const idx = await speciesPack.getIndex({ fields: indexFields("Actor", ["flags.rqg.documentRqidFlags"]) });
    const e = idx.find(x => x.flags?.rqg?.documentRqidFlags?.id === "a.character.human-species-template") ?? idx.find(x => /^human/i.test(x.name));
    if (e) human = e.uuid ?? `Compendium.${speciesPack.collection}.Actor.${e._id}`;
  }
  const c = { byRqid, byName, packs, human, size: byRqid.size };
  applyCompendiumPrices(c);
  return c;
}

/** The compendium's own name, price and ENC replace the web creator's for every gear item it has. */
function applyCompendiumPrices(c) {
  for (const g of GEAR) {
    const e = c.byRqid.get(COMPENDIUM_MAP.gear[g.id]);
    if (!e) continue;
    g.compendium = e.uuid;
    if (!g.originalName) g.originalName = g.name;
    g.name = e.name;
    if (Number.isFinite(e.price)) g.cost = e.price;
    if (Number.isFinite(e.enc)) g.enc = e.enc;
  }
}

/** A compendium entry by rqid, or by type and name. */
export function findEntry({ rqid, type, names = [] } = {}) {
  if (!catalog) return null;
  if (rqid && catalog.byRqid.has(rqid)) return catalog.byRqid.get(rqid);
  for (const n of names) {
    if (!n) continue;
    const hit = catalog.byName.get(`${type}|${norm(n)}`);
    if (hit) return hit;
  }
  return null;
}

export const mappedRqid = (kind, id) => COMPENDIUM_MAP[kind]?.[id] ?? null;
export const entryFor = (kind, id) => findEntry({ rqid: mappedRqid(kind, id) });

/** Compendium uuid for a spell, cult or gear id from the rules data (for tooltips and "open" links). */
export function uuidFor(kind, id) {
  return entryFor(kind, id)?.uuid ?? "";
}
