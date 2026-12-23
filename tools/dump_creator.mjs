// Dump the web creator's rules data (from the vendored copy) to JSON for build_map.py.
// Run from the module folder: node tools/dump_creator.mjs > /tmp/creator.json
import { HOMELANDS, OCCUPATIONS, CULTS, SKILLS, GEAR, SPIRIT_SPELLS, RUNE_SPELLS } from "../scripts/vendor/rqgcc/data/index.js";
import * as FM from "../scripts/vendor/rqgcc/data/foundryMap.js";
process.stdout.write(JSON.stringify({
  HOMELANDS, OCCUPATIONS, CULTS, SKILLS, GEAR, SPIRIT_SPELLS, RUNE_SPELLS,
  FS: FM.FOUNDRY_SKILLS,
  FW: Object.fromEntries(Object.entries(FM.FOUNDRY_WEAPONS).map(([k, v]) => [k, { name: v.name, rqid: v.rqid }])),
  FA: FM.FOUNDRY_ARMOR_RQID, FC: FM.FOUNDRY_CULTS, FSP: FM.FOUNDRY_SPIRIT_RQID, FRS: FM.FOUNDRY_RUNE_SPELL_RQID
}));
