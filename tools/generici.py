"""Genera src/data/generici.json: Ciqual 2025, più CoFID 2021 e USDA SR Legacy.
Uso: python tools/generici.py <Ciqual.xlsx> <CoFID.xlsx> <FoodData_Central_sr_legacy_food_csv_2018-04.zip>
CoFID: gov.uk, Open Government Licence v3.0. USDA: fdc.nal.usda.gov, CC0.
equivalenti.txt: codice Ciqual = equivalenti, in ordine di precedenza (con trattino CoFID, senza USDA).
usda-cofid-it.txt: alimenti nuovi; "?" traduzione incerta. In entrambi "*" = può contenere farina o latte arricchiti."""
import csv, io, json, pathlib, re, sys, zipfile, openpyxl
import ciqual

ROOT = pathlib.Path(__file__).parent
CS = {'kcal': 'KCALS', 'protein': 'PROT', 'fat': 'FAT', 'satFat': 'SATFOD', 'fiber': 'AOACFIB', 'sodium': 'NA', 'vitB1': 'THIA', 'vitB2': 'RIBO', 'vitB3': 'NIAC', 'vitB6': 'VITB6',
      'vitB9': 'FOLT', 'vitB12': 'VITB12', 'vitC': 'VITC', 'vitD': 'VITD', 'vitE': 'VITE', 'vitK': 'VITK1', 'calcium': 'CA', 'iron': 'FE', 'magnesium': 'MG', 'potassium': 'K', 'zinc': 'ZN'}
US = {'kcal': 1008, 'protein': 1003, 'fat': 1004, 'satFat': 1258, 'fiber': 1079, 'sugars': 2000, 'sodium': 1093, 'vitA': 1106, 'vitB1': 1165, 'vitB2': 1166, 'vitB3': 1167, 'vitB6': 1175,
      'vitB9': 1177, 'vitB12': 1178, 'vitC': 1162, 'vitD': 1114, 'vitE': 1109, 'vitK': 1185, 'calcium': 1087, 'iron': 1089, 'magnesium': 1090, 'potassium': 1092, 'zinc': 1095}
# Aggiunti per legge o per uso a farine, cereali e latte in Regno Unito e USA: non valgono per i prodotti italiani
ADDED = {'vitA', 'vitD', 'vitB1', 'vitB2', 'vitB3', 'vitB9', 'iron', 'calcium'}
FILL = [k for k in ciqual.COLS if k not in ('protein', 'carbs', 'fat', 'salt', 'sodium')]
val = lambda v: v[0] if isinstance(v, list) else v
rnd = lambda v: v if isinstance(v, list) else float(f'{v:.4g}')

def salt(n):
    if 'sodium' in n: n['salt'] = [0] if isinstance(n['sodium'], list) else n['sodium'] * 2.5 / 1000
    return {k: rnd(n[k]) for k in ciqual.COLS if k in n}

def cofid(path):
    wb, raw = openpyxl.load_workbook(path, read_only=True), {}
    for sheet in ('1.3 Proximates', '1.4 Inorganics', '1.5 Vitamins'):
        rows = list(wb[sheet].iter_rows(values_only=True))
        for r in rows[3:]:
            if r[0]: raw.setdefault(str(r[0]).strip(), {'name': r[1]}).update({k: v for k, v in zip(rows[1], r) if k})
    def num(v):
        """Tr = tracce; N o vuoto = ignoto."""
        if v == 'Tr': return [0]
        try: return float(v)
        except (TypeError, ValueError): return None
    def food(r):
        n = {k: v for k, c in CS.items() if (v := num(r.get(c))) is not None}
        a, b = num(r.get('RET')), num(r.get('CAREQU'))
        if None not in (a, b): n['vitA'] = val(a) + val(b) / 12
        # CoFID esprime i carboidrati come monosaccaridi: si riportano al peso reale (amido /1,10; disaccaridi /1,05) solo se le parti tornano con il totale
        star, tot, cho = (num(r.get(c)) for c in ('STAR', 'TOTSUG', 'CHO'))
        # Zuccheri non distinti: tra /1 e /1,05. A metà strada l'errore è al massimo 0,25 g per 100 g fino a 10 g di zuccheri
        if None not in (star, tot, cho) and val(tot) <= 10 and abs(val(star) + val(tot) - val(cho)) <= max(.5, val(cho) * .05):
            n['sugars'] = val(tot) / 1.025
            n['carbs'] = n['sugars'] + val(star) / 1.1
        parts = {c: num(r.get(c)) for c in ('STAR', 'OLIGO', 'GLUC', 'GALACT', 'FRUCT', 'SUCR', 'MALT', 'LACT', 'CHO')}
        if None not in parts.values():
            p = {c: val(v) for c, v in parts.items()}
            mono, di = p['GLUC'] + p['GALACT'] + p['FRUCT'], p['SUCR'] + p['MALT'] + p['LACT']
            if abs(mono + di + p['STAR'] + p['OLIGO'] - p['CHO']) <= max(.5, p['CHO'] * .05):
                n['sugars'] = mono + di / 1.05
                n['carbs'] = n['sugars'] + (p['STAR'] + p['OLIGO']) / 1.1
        return r['name'], salt(n)
    return {c: food(r) for c, r in raw.items()}

def usda(path):
    z = zipfile.ZipFile(path); base = 'FoodData_Central_sr_legacy_food_csv_2018-04/'
    read = lambda n: csv.DictReader(io.TextIOWrapper(z.open(base + n), 'utf8'))
    ndb = {r['fdc_id']: r['NDB_number'] for r in read('sr_legacy_food.csv')}
    names = {ndb[r['fdc_id']]: r['description'] for r in read('food.csv') if r['fdc_id'] in ndb}
    raw = {}
    for r in read('food_nutrient.csv'):
        if r['fdc_id'] in ndb: raw.setdefault(ndb[r['fdc_id']], {})[int(r['nutrient_id'])] = float(r['amount'])
    def food(v):
        n = {k: v[c] for k, c in US.items() if c in v}
        if 1005 in v and 1079 in v: n['carbs'] = max(0, v[1005] - v[1079])  # "per differenza" comprende le fibre
        return salt(n)
    return {c: (names[c], food(v)) for c, v in raw.items()}

def similar(a, b):
    """Stesso alimento? Si confrontano calorie, proteine e grassi."""
    for k, low, rel in (('kcal', 15, .2), ('protein', 1.5, .25), ('fat', 1.5, .3)):
        if k in a and (k not in b or abs(val(a[k]) - val(b[k])) > max(low, val(a[k]) * rel)): return False
    return True

def main(cq, cf, us):
    foods, db = ciqual.main(cq), {**cofid(cf), **usda(us)}
    byc, refused, filled = {f['c']: f for f in foods}, [], 0
    for item in filter(None, re.split(r'[;\n]', (ROOT / 'equivalenti.txt').read_text('utf8'))):
        code, eq = item.split('='); f = byc[code]; own = dict(f['v'])
        for e in eq.split(','):
            name, n = db[e.rstrip('*')]
            if not similar(own, n): refused.append(f"{f['n']} / {name}"); continue
            for k in FILL:
                if k in f['v'] or k not in n or (e.endswith('*') and k in ADDED): continue
                if k in f['max'] and val(n[k]) > f['max'][k]: continue  # Ciqual dichiara un massimo: l'altra tabella lo contraddice
                f['v'][k] = n[k]; filled += 1
                f.setdefault('x', {})[k] = 'cofid' if '-' in e else 'usda'
    cat, skipped = '', []
    for line in (ROOT / 'usda-cofid-it.txt').read_text('utf8').splitlines():
        if line.startswith('#'): cat = line[1:]; continue
        for item in line.split(';'):
            code, name = item.split('=', 1); o, n = db[code]
            if 'carbs' not in n: skipped.append(name); continue
            if name.endswith('*'): n = {k: v for k, v in n.items() if k not in ADDED}
            f = {'c': code, 'n': name.rstrip('?*'), 'o': o, 'g': cat, 'v': n, 's': 'cofid' if '-' in code else 'usda'}
            if name.endswith('?'): f['q'] = 1
            foods.append(f)
    for f in foods: f.pop('max', None)
    names = [f['n'] for f in foods]
    assert len(set(names)) == len(names), [n for n in names if names.count(n) > 1]
    (ROOT.parent / 'src/data/generici.json').write_text(json.dumps(foods, ensure_ascii=False, separators=(',', ':')), 'utf8')
    print(len(foods), 'alimenti;', filled, 'valori aggiunti; abbinamenti rifiutati:', refused)
    print('esclusi perché senza carboidrati certi:', skipped)
    print('senza kcal:', [f['n'] for f in foods if 'kcal' not in f['v']], '; senza carboidrati:', [f['n'] for f in foods if 'carbs' not in f['v']])
    for part, g in (('Ciqual', [f for f in foods if 's' not in f]), ('nuovi', [f for f in foods if 's' in f])):
        print(part, len(g), {k: sum(k in f['v'] for f in g) * 100 // len(g) for k in ciqual.COLS})

if __name__ == '__main__': main(*sys.argv[1:4])
