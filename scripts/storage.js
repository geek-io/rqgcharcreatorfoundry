/**
 * Drafts and saves.
 * Drafts: each user's work in progress lives on their own User document as a JSON string, tagged with their id;
 * another user's draft is never loaded. Saves: "Save to chat" posts a card carrying a copy of the build that anyone
 * can open in their own Charactermancer. Builds also export and import as JSON, in the web creator's format.
 */
import { MODULE_ID, esc } from "./constants.js";
import { normalize } from "./state.js";
import { computeDerived, cultOf, homelandOf, occupationOf } from "./vendor/rqgcc/engine/calc.js";
import { allIssues } from "./summary.js";

const KEY = "draftJson";

export function loadDraft() {
  const raw = game.user.getFlag(MODULE_ID, KEY);
  let data = null;
  if (typeof raw === "string") { try { data = JSON.parse(raw); } catch { data = null; } }
  if (data?.owner && data.owner !== game.user.id) data = null;
  const c = normalize(data ?? {});
  c.owner = game.user.id;
  return c;
}

export async function saveDraft(c) {
  await game.user.setFlag(MODULE_ID, KEY, JSON.stringify({ ...c, owner: game.user.id, updated: new Date().toISOString() }));
}

export async function clearDraft() {
  if (game.user.getFlag(MODULE_ID, KEY) !== undefined) await game.user.unsetFlag(MODULE_ID, KEY);
}

/** A copy of a saved or imported build, made the current user's own. */
export function adoptBuild(build) {
  const c = normalize(typeof build === "string" ? JSON.parse(build) : foundry.utils.deepClone(build));
  c.owner = game.user.id;
  return c;
}

export async function postSave(c) {
  const d = computeDerived(c);
  const issues = allIssues(c).filter(i => i.severity === "error");
  const name = c.name?.trim() || "Unnamed adventurer";
  const line = [homelandOf(c)?.name, occupationOf(c)?.name, cultOf(c)?.name].filter(Boolean).map(esc).join(" · ") || "Nothing chosen yet";
  const content = `<div class="rqgcm-chat">
    <header><i class="fa-solid fa-floppy-disk"></i> Charactermancer save</header>
    <h3>${esc(name)}</h3>
    <p>${line}</p>
    <p>HP ${d.hp} · MP ${d.magicPoints} · ${issues.length ? `${issues.length} issue${issues.length === 1 ? "" : "s"} to fix` : "ready to create"}</p>
    <p class="rqgcm-chat-meta">Saved by ${esc(game.user.name)}${c.player && c.player !== game.user.id ? ` for ${esc(game.users.get(c.player)?.name ?? "a player")}` : ""}, ${esc(new Date().toLocaleString())}</p>
    <button type="button" data-rqgcm-open data-tooltip="Open a copy of this build in your Charactermancer"><i class="fa-solid fa-user-plus"></i> Open in Charactermancer</button>
  </div>`;
  return ChatMessage.implementation.create({
    content,
    speaker: ChatMessage.implementation.getSpeaker({ user: game.user }),
    flags: { [MODULE_ID]: { build: JSON.stringify({ ...c, owner: game.user.id }), savedBy: game.user.id } }
  });
}

/** Download the build as a JSON file the web creator can import too. */
export function exportBuild(c) {
  const { owner: _o, step: _s, ...rest } = c;
  const file = `${(c.name || "adventurer").replace(/[^\w-]+/g, "_")}.rqg.json`;
  foundry.utils.saveDataToFile(JSON.stringify(rest, null, 2), "application/json", file);
}

/** Ask for a JSON file (from this module or from the web creator) and return the build in it. */
export function pickBuildFile() {
  return new Promise((resolve, reject) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.addEventListener("change", async () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      try {
        const data = JSON.parse(await file.text());
        // A Foundry actor exported by this module carries its build in a flag.
        const build = data?.flags?.[MODULE_ID]?.build ?? data;
        if (!build || (typeof build === "object" && !("chars" in build || "homeland" in build))) throw new Error("This file is not a RuneQuest adventurer build.");
        resolve(adoptBuild(build));
      } catch (err) { reject(err); }
    });
    input.click();
  });
}
