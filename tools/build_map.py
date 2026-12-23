"""Map the web creator's rules data (skills, gear, spells, cults) to items in the RuneQuest Compendium packs.
Writes scripts/data/compendium-map.js. Run: python3 build_map.py <creator.json> <compendium _source dir> <out.js>"""
import json, re, sys, os
cr = json.load(open(sys.argv[1])); SRC = sys.argv[2]; OUT = sys.argv[3]

def items(pack):
    p = os.path.join(SRC, pack + '.json')
    return [x for x in json.load(open(p)) if x.get('_key', '').startswith('!items!')] if os.path.exists(p) else []

def rq(x): return x['flags']['rqg']['documentRqidFlags']['id']
def norm(s): return re.sub(r'[^a-z0-9]', '', s.lower().replace('&', 'and'))
def toks(s):
    out = []
    for t in re.findall(r'[a-z0-9]+', s.lower().replace('-', ' ')):
        t = {'axes': 'axe', 'swords': 'sword', 'spears': 'spear', 'maces': 'mace', 'hammers': 'hammer', 'daggers': 'dagger',
             'bows': 'bow', 'crossbows': 'crossbow', 'slings': 'sling', 'javelins': 'javelin', 'shields': 'shield', 'fists': 'fist',
             'kicks': 'kick', 'lassos': 'lasso', 'atlatls': 'atlatl', 'trews': 'trews', 'pants': 'pants', 'shortspear': 'short spear',
             'longspear': 'long spear', 'wooden': 'wood', 'hd': 'h'}.get(t, t)
        out += t.split()
    return frozenset(out)

packs = {k: items(k) for k in ['skills', 'creation', 'passions', 'runes', 'cults', 'spirit-magic', 'rune-magic', 'weapons', 'armor', 'gear']}
def index(lists):
    by_rqid, by_norm, by_tok = {}, {}, {}
    for L in lists:
        for x in L:
            r = rq(x); by_rqid[r] = x
            by_norm.setdefault(norm(x['name']), x); by_tok.setdefault(toks(x['name']), x)
    return by_rqid, by_norm, by_tok

def matcher(lists):
    by_rqid, by_norm, by_tok = index(lists)
    def find(*cands, rqids=()):
        for r in rqids:
            if r and r in by_rqid: return rq(by_rqid[r])
        for c in cands:
            if c and norm(c) in by_norm: return rq(by_norm[norm(c)])
        for c in cands:
            if c and toks(c) in by_tok: return rq(by_tok[toks(c)])
        return None
    return find

# Names that differ between the web creator and the compendium.
ALIAS = {
  'skill': {'drive': 'Drive Chariot', 'dagger': 'Dagger', 'sickle': 'Dagger (Sickle)', 'club': '1H Hammer (Wooden Club)',
            'mace_2h': '2H Mace (Two-handed Mace)', 'whip': '1H Whip (Whip)', 'thrown_axe': 'Axe, Throwing',
            'thrown_dagger': 'Dagger, Throwing'},
  'gear': {'rock': 'Thrown Rock', 'composite_helm': 'Plate Composite Helm', 'open_helm': 'Plate Open Helm',
           'closed_helm': 'Plate Closed Helm', 'full_helm': 'Plate Full Helm', 'disk_plate': 'Disk Plate Cuirass',
           'leather_trews': 'Leather Pants/Trews', 'heavy_leather_trews': 'Heavy Leather Pants/Trews', 'veil': 'Veil, Linen',
           'earrings_gold_elaborate': 'Earrings, Gold', 'necklace_gold_pendant': 'Necklace, Gold with Hanging Gemstone Pendant',
           'boat_ten': 'Reed Boat, Ten-person', 'boat_three': 'Reed Boat, Three-person', 'parchment': 'Parchment',
           'papyrus_large': 'Papyrus', 'rope': 'Rope, 15 meters', 'backpack': 'Pack, Back', 'pot_bronze': 'Pot, Bronze',
           'tent_five': 'Tent, Five-person', 'tent_one': 'Tent, One-person', 'tent_three': 'Tent, Three-person',
           'torch': 'Torches, Wicker', 'dyes': 'Dyes (per batch)', 'mordants': 'Mordants (per batch)', 'salt': 'Salt, Good (30 mg)',
           'sweetgrass': 'Spice, Sweetgrass (bunch)', 'drum': 'Drums, Skin', 'bread': 'Bread, Loaf', 'leg_of_lamb': 'Lamb, Leg',
           'roast_pig': 'Pork, Roasted Whole', 'writing_case': 'Tools, Writing', 'lock_picks': 'Tools, Thief',
           'fishing_nets': 'Net', 'baskets': 'Baskets and Reed Bags, New Pavis', 'good_clothing': 'Tunic, Fancy'},
  'rune': {'create_market': 'Create Market (Create Neutral Ground)'},
}
out = {'skill': {}, 'gear': {}, 'spirit': {}, 'rune': {}, 'cult': {}}
miss = {k: [] for k in out}
fs = cr['FS']
skill_find = matcher([packs['skills'], packs['creation']])
for s in cr['SKILLS']:
    f = fs.get(s['id'], {})
    names = [f.get('name'), s['name']]
    if f.get('skillName') and f.get('specialization'): names.append(f"{f['skillName']} ({f['specialization']})")
    m = re.match(r'(.*) \((.*)\)$', s['name'])
    if m: names += [f"{m.group(2)} ({m.group(1)})", f"{m.group(1)}, {m.group(2)}", m.group(1)]
    r = skill_find(ALIAS['skill'].get(s['id']), *names, rqids=[f.get('rqid')])
    if r: out['skill'][s['id']] = r
    else: miss['skill'].append(f"{s['id']} / {s['name']} / {f.get('name')}")

gear_find = matcher([packs['weapons'], packs['armor'], packs['gear']])
fw, fa = cr['FW'], cr['FA']
for g in cr['GEAR']:
    names = [g['name']]
    if g['id'] in fw: names.append(fw[g['id']]['name'])
    m = re.match(r'(.*) \((.*)\)$', g['name'])
    if m: names += [f"{m.group(2)} {m.group(1)}", f"{m.group(1)}, {m.group(2)}", m.group(1)]
    m = re.match(r'(.*), (.*)$', g['name'])
    if m: names += [f"{m.group(2)} {m.group(1)}"]
    r = gear_find(ALIAS['gear'].get(g['id']), *names, rqids=[fw.get(g['id'], {}).get('rqid'), fa.get(g['id'])])
    if r: out['gear'][g['id']] = r
    else: miss['gear'].append(f"{g['id']} / {g['name']} [{g['category']}]")

sp_find = matcher([packs['spirit-magic']])
for s in cr['SPIRIT_SPELLS']:
    r = sp_find(s['name'], re.sub(r' \(.*\)$', '', s['name']), rqids=[cr['FSP'].get(s['id'])])
    if r: out['spirit'][s['id']] = r
    else: miss['spirit'].append(f"{s['id']} / {s['name']}")
rs_find = matcher([packs['rune-magic']])
for s in cr['RUNE_SPELLS']:
    r = rs_find(ALIAS['rune'].get(s['id']), s['name'], re.sub(r' \(.*\)$', '', s['name']), rqids=[cr['FRS'].get(s['id'])])
    if r: out['rune'][s['id']] = r
    else: miss['rune'].append(f"{s['id']} / {s['name']}")
cult_find = matcher([packs['cults']])
for c in cr['CULTS']:
    r = cult_find(c['name'], c.get('deity'), re.sub(r' \(.*\)$', '', c['name']), rqids=[(cr['FC'].get(c['id']) or {}).get('rqid')])
    if r: out['cult'][c['id']] = r
    else: miss['cult'].append(f"{c['id']} / {c['name']}")

for k in out: print(f"{k}: {len(out[k])} mapped, {len(miss[k])} missing")
for k, v in miss.items():
    for m in v: print(f'  not found ({k}): {m}')
with open(OUT, 'w') as f:
    f.write('// Generated by tools/build_map.py: the web creator\'s rules ids mapped to item rqids in the RuneQuest Compendium.\n')
    f.write('export const COMPENDIUM_MAP = ' + json.dumps(out, indent=1, sort_keys=True) + ';\n')
