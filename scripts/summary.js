/**
 * Small helpers shared by the window, the chat card and actor creation: the cost of items dropped in from other
 * compendiums, and the full list of rule issues (the web creator's checks plus our own).
 */
import { computeBudget, remaining } from "./vendor/rqgcc/engine/calc.js";
import { validate } from "./vendor/rqgcc/engine/validate.js";

export const extraItemsCost = (c) =>
  Math.round((c.extraItems ?? []).reduce((s, x) => s + (Number(x.cost) || 0) * (Number(x.qty) || 0), 0) * 10) / 10;

/** Silver gained in the family history (plunder, gifts). */
export const familySilver = (c) => Number(c.familySilver) || 0;

/** Silver left after bought gear and dropped-in items, with any silver from the family history. */
export function silverLeft(c) {
  const b = computeBudget(c);
  return Math.round((remaining(b.silver) + familySilver(c) - extraItemsCost(c)) * 10) / 10;
}

export function allIssues(c) {
  const issues = validate(c).filter(i => !(i.step === "equipment" && /more than you have/.test(i.message)));
  const left = silverLeft(c);
  if (left < 0) issues.push({ step: "equipment", severity: "error", message: `Equipment costs ${-left} L more than you have.` });
  return issues;
}
