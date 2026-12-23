// Core domain types for the adventurer model and the rules data it references.
export const CHARS = ['str', 'con', 'siz', 'dex', 'int', 'pow', 'cha'];
export const ELEMENTAL_RUNES = ['darkness', 'water', 'earth', 'fire', 'air', 'moon'];
/** Opposed Power/Form rune pairs; each pair always totals 100%. */
export const POWER_PAIRS = [
    ['man', 'beast'], ['fertility', 'death'], ['harmony', 'disorder'], ['truth', 'illusion'], ['stasis', 'movement'],
];
export const LOCATIONS = ['rleg', 'lleg', 'abdomen', 'chest', 'rarm', 'larm', 'head'];
