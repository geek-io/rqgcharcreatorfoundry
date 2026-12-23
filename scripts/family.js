/**
 * Step 2: Family History, rolled in the Charactermancer.
 *
 * The tables (data/family-history.json) are built from your copy of the core rulebook and are kept out of the
 * public repository. If the file is missing, the Charactermancer still works; only the roller is hidden.
 *
 * The rolls are stored on the build as `c.family` and every passion, skill bonus, Reputation and silver they give is
 * worked out again from those rolls whenever they change (syncFamily), so re-rolling or clearing a year never leaves
 * stale bonuses behind. Passions it adds carry `familyNew`; bonuses it adds to an existing passion are in `familyBonus`.
 */
import { MODULE_ID } from "./constants.js";
import { uid } from "./state.js";
import { cultOf } from "./vendor/rqgcc/engine/calc.js";

let DATA = null;
let loading = null;

export function loadFamilyData() {
  if (DATA) return Promise.resolve(DATA);
  loading ??= fetch(`modules/${MODULE_ID}/data/family-history.json`)
    .then(r => (r.ok ? r.json() : null))
    .then(d => (DATA = d))
    .catch(() => null);
  return loading;
}
export const familyData = () => DATA;

/** For tests: use this data instead of fetching it. */
export function setFamilyData(d) { DATA = d; }

export const WHO = { grandparent: "Your grandparent", parent: "Your parent", adventurer: "You" };
export const GROUP_NAMES = { sartar: "Sartar", esrolia: "Esrolia", grazelands: "Grazelands", prax: "Prax", lunar_tarsh: "Lunar Tarsh", old_tarsh: "Old Tarsh" };

export function emptyFamily() {
  return { homeland: "", gpOcc: "", pOcc: "", years: {}, siblings: { parents: [], own: [] } };
}

/** Homeland groups the tables use: every Praxian tribe is "prax"; Sable Riders are also "sable". */
export function groupsOf(homelandId) {
  if (!homelandId) return [];
  if (homelandId.startsWith("prax")) return homelandId === "prax_sable" ? ["prax", "sable"] : ["prax"];
  return [homelandId];
}
export const familyHomeland = (c) => c.family?.homeland || c.homeland || "";

/** The occupation the tables' modifiers look at, for the grandparent, the parent, or the adventurer. */
export function occFor(c, who) {
  const f = c.family ?? {};
  if (who === "grandparent") return f.gpOcc || "";
  if (who === "parent") return f.pOcc || f.gpOcc || "";
  return (c.occupation || "").startsWith("warrior") ? "warrior" : c.occupation || "";
}

const dieOf = (table) => table.die ?? 20;

/** Total D20 modifier for a table. */
export function modifierFor(table, groups, occ) {
  if (!table || dieOf(table) !== 20) return 0;
  let m = 0;
  const mods = table.mods ?? {};
  const own = groups.find(g => g in mods && g !== "*");
  if (own) m += mods[own];
  else if ("*" in mods) m += mods["*"];
  if (occ && table.occ?.[occ]) m += table.occ[occ];
  for (const c of table.combo ?? []) if (c.h.some(h => groups.includes(h)) && c.o.includes(occ)) m += c.m;
  return m;
}

/** A row with the homeland variant applied ("If Lunar Tarshite, …"). */
export function rowFor(table, total, groups) {
  const row = table.rows.find(r => total >= r.r[0] && total <= r.r[1]);
  if (!row) return null;
  const variant = (row.cond ?? []).find(v => v.h.some(h => groups.includes(h)));
  if (!variant) return row;
  const { h: _h, ...rest } = variant;
  return { ...row, ...rest, text: rest.text ?? row.text };
}

/* ------------------------------------------------------------------ dice */

export function rollDice(expr) {
  const m = String(expr).match(/^(\d*)D(\d+)(?:\s*([+-])\s*(\d+))?(?:\s*\*\s*(\d+))?$/i);
  if (!m) return 0;
  const n = Number(m[1] || 1), sides = Number(m[2]);
  let t = 0;
  for (let i = 0; i < n; i++) t += 1 + Math.floor(Math.random() * sides);
  if (m[3]) t += (m[3] === "+" ? 1 : -1) * Number(m[4]);
  if (m[5]) t *= Number(m[5]);
  return t;
}
const d = (sides) => 1 + Math.floor(Math.random() * sides);

/* ------------------------------------------------------------------ the timeline */

/** Years shown, each with its steps; years after an ancestor's death are cut off. */
export function timeline(c) {
  const data = DATA;
  if (!data) return [];
  const f = c.family ?? emptyFamily();
  const groups = groupsOf(familyHomeland(c));
  const out = [];
  const deadAt = {};
  const forced = {};
  for (const y of data.years) {
    if (deadAt[y.who]) continue;
    const firstTable = forced[y.year] ?? y.table;
    let steps = f.years?.[y.year] ?? [];
    if (steps.length && steps[0].table !== firstTable) steps = [];
    const view = expandSteps(steps, firstTable, groups, occFor(c, y.who));
    const participating = y.all || (y.h ?? []).some(h => groups.includes(h));
    out.push({ ...y, label: y.label ?? String(y.year), steps: view, participating, forcedFrom: forced[y.year] ? true : false });
    for (const s of view) {
      if (!s.row) continue;
      if (s.row.dies || (s.row.death && y.who !== "adventurer")) deadAt[y.who] = y.year;
      if (s.row.nextYear) forced[s.row.nextYear.year] = s.row.nextYear.table;
    }
  }
  return out;
}

/** Stored steps plus the computed row of each, and a pending step if the chain continues. */
function expandSteps(steps, firstTable, groups, occ) {
  const tables = DATA.tables;
  const view = [];
  let expect = [firstTable];
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    if (!expect.includes(s.table)) break;
    const table = tables[s.table];
    const mod = modifierFor(table, groups, occ);
    const total = s.roll ? (dieOf(table) === 20 ? Math.max(1, Math.min(20, s.roll + mod)) : s.roll) : null;
    const row = total ? rowFor(table, total, groups) : null;
    view.push({ ...s, index: i, tableData: table, mod, total, row });
    if (!row) return view;
    expect = nextTables(row, s);
    if (!expect.length) return view;
  }
  if (view.length === 0 || view[view.length - 1].row) {
    const next = view.length === 0 ? firstTable : expect[0];
    if (next) {
      const table = tables[next];
      view.push({ table: next, index: view.length, tableData: table, mod: modifierFor(table, groups, occ), total: null, row: null, pending: true });
    }
  }
  return view;
}

/** What a resolved row leads to in the same year. */
function nextTables(row, step) {
  if (row.go) return [row.go];
  if (row.death || row.near) return ["death"];
  if (row.pickGo) return step.pickGo ? [step.pickGo] : [];
  return [];
}

/* ------------------------------------------------------------------ changing the rolls */

function stepsOf(c, year) {
  c.family ??= emptyFamily();
  c.family.years ??= {};
  return (c.family.years[year] ??= []);
}

/** Resolve the step at `index` of a year: roll it, or set the die result to `value`. */
export function resolveStep(c, year, index, value = null) {
  const y = timeline(c).find(x => x.year === Number(year));
  const view = y?.steps[index];
  if (!view) return;
  const table = view.tableData;
  const roll = value ?? d(dieOf(table));
  const steps = stepsOf(c, year).slice(0, index);
  const groups = groupsOf(familyHomeland(c));
  const total = dieOf(table) === 20 ? Math.max(1, Math.min(20, roll + view.mod)) : roll;
  const row = rowFor(table, total, groups);
  const dice = {};
  if (row?.rep) dice.rep = rollDice(row.rep);
  if (row?.silver) dice.silver = rollDice(row.silver);
  if (row?.heirloom && row.heirloom !== "pick") dice.heirloom = rollDice(row.heirloom);
  for (const [k, v] of Object.entries(row?.dice ?? {})) dice[k] = rollDice(v);
  steps.push({ table: view.table, roll, dice, pick: row?.pick ? 0 : null, pickGo: null, asks: {} });
  c.family.years[year] = steps;
}

/** A die result that gives a row: the lowest raw roll whose total lands in it. */
export function rollForRow(c, year, index, rowIndex) {
  const view = timeline(c).find(x => x.year === Number(year))?.steps[index];
  if (!view) return null;
  const r = view.tableData.rows[rowIndex];
  if (!r) return null;
  const die = dieOf(view.tableData);
  for (let roll = 1; roll <= die; roll++) {
    const total = die === 20 ? Math.max(1, Math.min(20, roll + view.mod)) : roll;
    if (total >= r.r[0] && total <= r.r[1]) return roll;
  }
  return null;
}

export function clearStep(c, year, index) {
  c.family.years[year] = stepsOf(c, year).slice(0, Number(index));
}

export function setStepField(c, year, index, field, value) {
  const s = stepsOf(c, year)[Number(index)];
  if (!s) return;
  if (field === "pickGo") { s.pickGo = value; c.family.years[year] = stepsOf(c, year).slice(0, Number(index) + 1); return; }
  if (field === "pick") s.pick = Number(value);
  else (s.asks ??= {})[field] = value;
}

/** Roll every unresolved step of the years your homeland takes part in, until each chain ends.
 *  Optional years and choices are left for you. */
export function rollAll(c) {
  for (let guard = 0; guard < 200; guard++) {
    const pending = timeline(c).filter(y => y.participating || y.steps.length > 1 || y.steps.some(s => s.row))
      .flatMap(y => y.steps.filter(s => s.pending).map(s => ({ year: y.year, index: s.index })));
    if (!pending.length) return;
    resolveStep(c, pending[0].year, pending[0].index);
  }
}

export function rollOccupation(c, who) {
  const roll = d(20);
  let occ = DATA.occupations.find(o => roll >= o[0] && roll <= o[1])?.[2] ?? "";
  const g = groupsOf(familyHomeland(c));
  if (occ === "farmer" && (g.includes("prax") || g.includes("grazelands"))) occ = "herder";
  c.family ??= emptyFamily();
  c.family[who === "grandparent" ? "gpOcc" : "pOcc"] = occ;
}

/** 1D6−1 siblings, each with a sex and a fate. */
export function rollSiblings(c, kind) {
  const fates = DATA.siblings[kind === "own" ? "own" : "parents"];
  const one = () => {
    const count = Math.max(0, d(6) - 1);
    return Array.from({ length: count }, () => {
      const r = d(20);
      return { sex: d(6) % 2 === 0 ? "brother" : "sister", fate: fates.find(f => r >= f[0] && r <= f[1])[2] };
    });
  };
  c.family ??= emptyFamily();
  c.family.siblings ??= { parents: [], own: [] };
  c.family.siblings[kind] = kind === "own" ? { list: one(), birthOrder: d(6) } : { father: one(), mother: one() };
}

/* ------------------------------------------------------------------ effects */

/** Everything the rolled history gives, in order. */
export function familyEffects(c) {
  const out = { passions: [], skills: [], rep: 0, silver: 0, runePoints: 0, notes: [], open: [] };
  const deity = cultOf(c)?.deity ?? cultOf(c)?.name;
  for (const y of timeline(c)) {
    for (const s of y.steps) {
      const row = s.row;
      if (!row) continue;
      const where = `${y.label}: ${s.tableData.title}`;
      const target = (spec, key) => {
        const typed = s.asks?.[key];
        if (typed) return typed;
        if (spec.ask === "deity" && deity) return deity;
        return spec.t || "";
      };
      const addPassions = (list, prefix) => (list ?? []).forEach((p, i) => {
        if (p.skill) { out.skills.push({ key: p.skill, bonus: p.bonus, where }); return; }
        const t = target(p, `${prefix}${i}`);
        if (p.ask && !t) out.open.push(`${where}: name the ${p.ask} for ${p.k}`);
        out.passions.push({ ...p, t, where });
      });
      addPassions(row.p, "p");
      if (row.pick) addPassions(row.pick[s.pick ?? 0], `pick${s.pick ?? 0}_`);
      for (const [i, sk] of (row.skills ?? []).entries()) {
        if (sk.ask) {
          const subj = s.asks?.[`s${i}`];
          if (!subj) { out.open.push(`${where}: name the ${sk.ask}`); continue; }
          out.skills.push({ key: `${sk.skill}:${subj}`, bonus: sk.bonus, where });
        } else out.skills.push({ key: sk.skill, bonus: sk.bonus, where });
      }
      if (row.skillPick) {
        if (s.asks?.skill) out.skills.push({ key: s.asks.skill, bonus: row.skillPick, where });
        else out.open.push(`${where}: pick the skill for +${row.skillPick}%`);
      }
      if (row.rep) out.rep += s.dice?.rep ?? 0;
      if (row.silver) out.silver += s.dice?.silver ?? 0;
      if (row.runePoint) out.runePoints += row.runePoint;
      if (row.scar) out.notes.push(`${where}: a distinctive scar`);
      if (row.note) out.notes.push(`${where}: ${row.note}`);
      if (row.pickGo && !s.pickGo) out.open.push(`${where}: choose where you went next`);
    }
  }
  return out;
}

const same = (a, kind, target) => a.kind === kind && String(a.target ?? "").toLowerCase() === String(target ?? "").toLowerCase();

/** Take back what the family history gave, then give it again from the current rolls. */
export function syncFamily(c) {
  // Undo
  c.passions = (c.passions ?? []).filter(p => !p.familyNew).map(p => {
    if (!p.familyBonus) return p;
    const { familyBonus, ...rest } = p;
    return { ...rest, value: rest.value - familyBonus };
  });
  c.historySkills = (c.historySkills ?? []).filter(h => !h.family);
  c.reputation = Math.max(0, (c.reputation ?? 0) - (c.familyRep ?? 0));
  c.familyRep = 0;
  c.familySilver = 0;
  c.familyRunePoints = 0;
  if (!DATA || !c.family) return c;
  // Apply
  const fx = familyEffects(c);
  for (const p of fx.passions) {
    const held = c.passions.find(x => same(x, p.k, p.t));
    if (held) {
      const before = held.value;
      held.value = Math.max(0, Math.min(100, before + (p.b ?? 10)));
      held.familyBonus = (held.familyBonus ?? 0) + (held.value - before);
    } else if (!p.held) {
      c.passions.push({ uid: uid(), kind: p.k, target: p.t, value: Math.min(100, p.v ?? 60), familyNew: true });
    }
  }
  for (const s of fx.skills) c.historySkills.push({ uid: uid(), key: s.key, bonus: s.bonus, note: s.where, family: true });
  c.reputation += fx.rep;
  c.familyRep = fx.rep;
  c.familySilver = fx.silver;
  c.familyRunePoints = fx.runePoints;
  return c;
}

/** One line per effect of a row, for display. */
export function describeRow(row, step, deity) {
  if (!row) return [];
  const out = [];
  const pass = (p) => {
    if (p.skill) return `+${p.bonus}% ${p.skill.replace(/_/g, " ")}`;
    const t = p.t || (p.ask === "deity" && deity) || (p.ask ? `…${p.ask}` : "");
    const name = `${p.k}${t ? ` (${t})` : ""}`;
    if (p.held) return `${name} ${p.b > 0 ? "+" : "−"}${Math.abs(p.b)}% if held`;
    if (p.v && p.b) return `${name} at ${p.v}%, or +${p.b}% if held`;
    if (p.b && !p.v) return `${name} +${p.b}%`;
    return `${name}${p.v ? ` at ${p.v}%` : ""}`;
  };
  for (const p of row.p ?? []) out.push(pass(p));
  for (const s of row.skills ?? []) out.push(`+${s.bonus}% ${s.skill.replace(/_/g, " ")}${s.ask ? ` (${s.ask})` : ""}`);
  if (row.rep) out.push(`Reputation +${row.rep}${step?.dice?.rep ? ` (rolled ${step.dice.rep}%)` : ""}`);
  if (row.silver) out.push(`${row.silver.replace("*", "×")} L${step?.dice?.silver ? ` (rolled ${step.dice.silver} L)` : ""}`);
  if (row.runePoint) out.push(`+${row.runePoint} Rune point`);
  if (row.dies || row.death) out.push("dies");
  return out;
}
