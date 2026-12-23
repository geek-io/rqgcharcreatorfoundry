export const MODULE_ID = "rqgcharcreatorfoundry";
/** The RuneQuest Compendium module: the source of truth for every item the Charactermancer puts on an actor. */
export const COMPENDIUM_ID = "runequestcompendiumfoundry";
export const SOCKET = `module.${MODULE_ID}`;
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
