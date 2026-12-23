"""Legge la tabella Ciqual 2025 (inglese, xlsx). Il file dei dati lo scrive tools/generici.py.
Fonte: Anses, https://zenodo.org/records/17550133, CC BY 4.0. Richiede openpyxl."""
import pathlib, re, openpyxl

ROOT = pathlib.Path(__file__).parent
# chiave: (inizio dell'intestazione, riferimento giornaliero UE usato come soglia per i "< N")
COLS = {
    'kcal': ('Energy, Regulation EU No 1169 2011 (kcal', 2000), 'protein': ('Protein (g', 50), 'carbs': ('Carbohydrate', 260),
    'sugars': ('Sugars', 90), 'fat': ('Fat (g', 70), 'satFat': ('FA saturated', 20), 'fiber': ('Fibres', 25), 'salt': ('Salt', 6),
    'sodium': ('Sodium', 2400), 'vitA': ('Vitamin A activity', 800), 'vitC': ('Vitamin C', 80), 'vitD': ('Vitamin D (', 5),
    'vitE': ('Alpha-tocopherol', 12), 'vitK': ('Vitamin K1', 75), 'vitB1': ('Vitamin B1 ', 1.1), 'vitB2': ('Vitamin B2 ', 1.4),
    'vitB3': ('Vitamin B3 ', 16), 'vitB6': ('Vitamin B6', 1.4), 'vitB9': ('Vitamin B9 or total folates (', 200), 'vitB12': ('Vitamin B12', 2.5),
    'calcium': ('Calcium', 800), 'iron': ('Iron', 14), 'magnesium': ('Magnesium', 375), 'potassium': ('Potassium', 2000), 'zinc': ('Zinc', 10),
}

def parse(raw, ref):
    """Numero; [0] se in tracce o sotto una soglia trascurabile (5% del riferimento); None se ignoto."""
    s = str(raw if raw is not None else '-').replace('\n', ' ').replace(',', '.').strip()
    if s in ('-', ''): return None
    if s == 'traces': return [0]
    if s.startswith('<'): return [0] if float(s[1:]) <= ref * .05 else None
    return float(s)

def main(path):
    rows = list(openpyxl.load_workbook(path, read_only=True)['food composition'].iter_rows(values_only=True))
    head = [re.sub(r'\s+', ' ', str(h)) for h in rows[0]]
    idx = {}
    for k, (start, _) in COLS.items():
        hit = [i for i, h in enumerate(head) if h.startswith(start)]
        assert len(hit) == 1, (k, hit)
        idx[k] = hit[0]
    alt = next(i for i, h in enumerate(head) if h.startswith("Energy, N x Jones' factor, with fibres (kcal"))
    col = lambda start: next(i for i, h in enumerate(head) if h.startswith(start))
    dfe, acid = col('Vitamin B9 or total folates, dietary folate equivalents'), col('Folic acid')
    ret, beta = col('Retinol'), col('Beta-carotene')
    num = lambda v: 0 if isinstance(v, list) else v
    table = {r[6]: r for r in rows[1:]}
    out, cat, seen = [], '', set()
    for line in (ROOT / 'ciqual-it.txt').read_text('utf8').splitlines():
        if line.startswith('# '): continue
        if line.startswith('#'): cat = line[1:]; continue
        for item in filter(None, line.split(';')):
            code, name = item.split('=', 1)
            assert code in table and code not in seen, item
            seen.add(code); r = table[code]
            n = {k: v for k, (_, ref) in COLS.items() if (v := parse(r[idx[k]], ref)) is not None}
            if 'kcal' not in n and (v := parse(r[alt], 2000)): n['kcal'] = v  # energia calcolata da Ciqual con i fattori di Jones
            # Senza acido folico aggiunto gli equivalenti (DFE) coincidono con i folati totali
            if 'vitB9' not in n and num(parse(r[acid], 200)) in (0, None) and (v := parse(r[dfe], 200)) is not None: n['vitB9'] = v
            # Ciqual 2025 divide il beta-carotene per 12 (come USDA), non per 6: verificato sulle righe complete
            a, b = num(parse(r[ret], 800)), num(parse(r[beta], 4800))
            if 'vitA' not in n and None not in (a, b): n['vitA'] = round(a + b / 12, 1)
            f = {'c': code, 'n': name.rstrip('?'), 'o': re.sub(r'\s+', ' ', r[7]), 'g': cat, 'v': n}
            if name.endswith('?'): f['q'] = 1
            f['max'] = {k: float(s[1:]) for k in COLS if k not in n and (s := str(r[idx[k]]).replace(',', '.').strip()).startswith('<')}
            out.append(f)
    return out
