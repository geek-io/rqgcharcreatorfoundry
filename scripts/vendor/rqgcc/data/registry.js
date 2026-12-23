// All homelands, occupations, and cults the app knows: the book's plus the user's homebrew.
// Homebrew is set at runtime (from browser storage or an imported file); lookups always go through here.
import { CULTS, HOMELANDS, OCCUPATIONS } from './index.js';
export const HOMEBREW_FORMAT = 'rqg-character-creator/homebrew';
export const emptyHomebrew = () => ({ format: HOMEBREW_FORMAT, version: 1, name: 'My homebrew', homelands: [], occupations: [], cults: [] });
let homebrew = emptyHomebrew();
let maps;
export function setHomebrew(h) {
    homebrew = h;
    maps = undefined;
}
export const getHomebrew = () => homebrew;
export const allHomelands = () => [...HOMELANDS, ...homebrew.homelands];
export const allOccupations = () => [...OCCUPATIONS, ...homebrew.occupations];
export const allCults = () => [...CULTS, ...homebrew.cults];
function lookups() {
    maps ??= {
        homelands: new Map(allHomelands().map(x => [x.id, x])),
        occupations: new Map(allOccupations().map(x => [x.id, x])),
        cults: new Map(allCults().map(x => [x.id, x])),
    };
    return maps;
}
export const findHomeland = (id) => lookups().homelands.get(id);
export const findOccupation = (id) => lookups().occupations.get(id);
export const findCult = (id) => lookups().cults.get(id);
export const isHomebrewId = (id) => id.startsWith('hb-');
