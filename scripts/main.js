/**
 * RuneQuest: Glorantha Charactermancer — module entry point.
 * Adds a "Charactermancer" button to the Actors sidebar, the chat-card "Open in Charactermancer" button, the GM-side
 * socket that creates actors for players, and `game.modules.get("rqgcharcreatorfoundry").api`.
 */
import { MODULE_ID, SOCKET, COMPENDIUM_ID } from "./constants.js";
import { Charactermancer } from "./app.js";
import { createActor, handleSocket } from "./apply.js";
import { loadCatalog } from "./catalog.js";
import { loadFamilyData } from "./family.js";
import { adoptBuild } from "./storage.js";
import { newCharacter, normalize } from "./state.js";

let app = null;

function hasWork(c) {
  return !!(c && (c.name?.trim() || c.homeland || c.occupation || c.cult));
}

async function open(options = {}) {
  if (game.system.id !== "rqg") {
    ui.notifications.error("The RuneQuest Charactermancer needs the RuneQuest: Glorantha (rqg) system.");
    return null;
  }
  if (options.build) {
    const current = app?.c;
    if (app?.dirty && hasWork(current)) {
      const incoming = adoptBuild(options.build);
      const ok = await foundry.applications.api.DialogV2.confirm({
        window: { title: "Open saved build?" },
        content: `<p>Your current build${current.name ? ` (<strong>${foundry.utils.escapeHTML(current.name)}</strong>)` : ""} has unsaved changes. Replace it with a copy of <strong>${foundry.utils.escapeHTML(incoming.name || "this build")}</strong>?</p><p>Save your current build to chat first if you want to keep it.</p>`
      });
      if (!ok) return app;
    }
    if (app?.rendered) await app.close({ force: true });
    app = new Charactermancer({ build: options.build });
  } else if (!app) app = new Charactermancer(options);
  app.render({ force: true });
  return app;
}

function canUse() {
  if (game.system.id !== "rqg") return false;
  return game.user.isGM || game.settings.get(MODULE_ID, "playersCanUse");
}

Hooks.once("init", () => {
  game.settings.register(MODULE_ID, "playersCanUse", {
    name: "Players can open the Charactermancer",
    hint: "Show the Charactermancer button to players. Players without the \"Create New Actors\" permission build their adventurer and a connected Gamemaster's client creates it for them, owned by that player.",
    scope: "world", config: true, type: Boolean, default: true,
    onChange: () => ui.actors?.render()
  });
});

Hooks.once("ready", () => {
  const mod = game.modules.get(MODULE_ID);
  mod.api = { open, createActor, newCharacter, normalize };
  game.socket.on(SOCKET, handleSocket);
  ui.actors?.render();
  if (game.system.id === "rqg" && !game.modules.get(COMPENDIUM_ID)?.active && game.user.isGM)
    ui.notifications.warn("RuneQuest Charactermancer: enable the RuneQuest: Glorantha Compendium module. Its items are what the Charactermancer puts on your adventurers.");
  if (game.system.id === "rqg") { loadCatalog().catch(() => {}); loadFamilyData(); }
});

Hooks.on("renderChatMessageHTML", (message, html) => {
  const build = message.getFlag?.(MODULE_ID, "build");
  if (!build) return;
  const btn = html.querySelector?.("[data-rqgcm-open]");
  if (!btn) return;
  if (!canUse()) { btn.disabled = true; btn.dataset.tooltip = "The GM has not enabled the Charactermancer for players."; return; }
  btn.addEventListener("click", (ev) => { ev.preventDefault(); open({ build }); });
});

Hooks.on("renderActorDirectory", (directory, html) => {
  if (!canUse()) return;
  const root = html instanceof HTMLElement ? html : html?.[0];
  if (!root || root.querySelector(".rqgcm-open")) return;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "rqgcm-open";
  btn.innerHTML = `<i class="fa-solid fa-user-plus"></i> Charactermancer`;
  btn.addEventListener("click", (ev) => { ev.preventDefault(); open(); });
  const actions = root.querySelector(".header-actions") ?? root.querySelector(".directory-header");
  if (actions) actions.append(btn);
});
