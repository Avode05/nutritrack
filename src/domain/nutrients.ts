/** Provenienza di ogni singolo valore. `tabella` è Ciqual; `misto` è una ricetta con ingredienti di fonti diverse. `stimato` non entra nei totali se non lo chiedi; `tracce` vale 0. */
export const SOURCES = ['etichetta', 'tabella', 'cofid', 'usda', 'misto', 'utente', 'stimato', 'tracce', 'sconosciuta'] as const
export type Source = (typeof SOURCES)[number]
export type NutrientValue = [value: number, source: Source]

type Def = { label: string; unit: 'kcal' | 'g' | 'mg' | 'µg'; group: 'macro' | 'micro'; ref?: number }
/** `ref`: valori di riferimento UE per adulti, Reg. 1169/2011 all. XIII. Il sodio non ha un valore proprio nell'allegato. */
export const NUTRIENTS = {
  kcal: { label: 'Calorie', unit: 'kcal', group: 'macro', ref: 2000 },
  protein: { label: 'Proteine', unit: 'g', group: 'macro', ref: 50 },
  carbs: { label: 'Carboidrati', unit: 'g', group: 'macro', ref: 260 },
  sugars: { label: 'Zuccheri', unit: 'g', group: 'macro', ref: 90 },
  fat: { label: 'Grassi', unit: 'g', group: 'macro', ref: 70 },
  satFat: { label: 'Grassi saturi', unit: 'g', group: 'macro', ref: 20 },
  fiber: { label: 'Fibre', unit: 'g', group: 'macro' },
  salt: { label: 'Sale', unit: 'g', group: 'macro', ref: 6 },
  vitA: { label: 'Vitamina A', unit: 'µg', group: 'micro', ref: 800 },
  vitB1: { label: 'Vitamina B1', unit: 'mg', group: 'micro', ref: 1.1 },
  vitB2: { label: 'Vitamina B2', unit: 'mg', group: 'micro', ref: 1.4 },
  vitB3: { label: 'Vitamina B3 (niacina)', unit: 'mg', group: 'micro', ref: 16 },
  vitB6: { label: 'Vitamina B6', unit: 'mg', group: 'micro', ref: 1.4 },
  vitB9: { label: 'Vitamina B9 (folati)', unit: 'µg', group: 'micro', ref: 200 },
  vitB12: { label: 'Vitamina B12', unit: 'µg', group: 'micro', ref: 2.5 },
  vitC: { label: 'Vitamina C', unit: 'mg', group: 'micro', ref: 80 },
  vitD: { label: 'Vitamina D', unit: 'µg', group: 'micro', ref: 5 },
  vitE: { label: 'Vitamina E', unit: 'mg', group: 'micro', ref: 12 },
  vitK: { label: 'Vitamina K', unit: 'µg', group: 'micro', ref: 75 },
  calcium: { label: 'Calcio', unit: 'mg', group: 'micro', ref: 800 },
  iron: { label: 'Ferro', unit: 'mg', group: 'micro', ref: 14 },
  magnesium: { label: 'Magnesio', unit: 'mg', group: 'micro', ref: 375 },
  potassium: { label: 'Potassio', unit: 'mg', group: 'micro', ref: 2000 },
  zinc: { label: 'Zinco', unit: 'mg', group: 'micro', ref: 10 },
  sodium: { label: 'Sodio', unit: 'mg', group: 'micro' },
} as const satisfies Record<string, Def>

export type NutrientKey = keyof typeof NUTRIENTS
export const KEYS = Object.keys(NUTRIENTS) as NutrientKey[]
export const MACRO_KEYS = KEYS.filter((k) => NUTRIENTS[k].group === 'macro')
export const MICRO_KEYS = KEYS.filter((k) => NUTRIENTS[k].group === 'micro')
export const refOf = (k: NutrientKey) => (NUTRIENTS[k] as Def).ref

/** Un nutriente ignoto è assente, mai 0. */
export type Nutrients = Partial<Record<NutrientKey, NutrientValue>>

/** Quantità consumata: `base` è riferito a `baseQty` unità (100 g/ml oppure 1 porzione). */
export type Portion = { base: Nutrients; baseQty: number; amount: number }

export type Total = { value: number; known: number; items: number }
export type Totals = Record<NutrientKey, Total>

/** Somma le porzioni dichiarando per quante di esse il dato esiste (`known` su `items`). */
export function sum(portions: Portion[], includeEstimates = false): Totals {
  const out = {} as Totals
  for (const k of KEYS) {
    const t: Total = { value: 0, known: 0, items: portions.length }
    for (const p of portions) {
      const n = p.base[k]
      if (!n || (n[1] === 'stimato' && !includeEstimates)) continue
      t.value += (n[0] * p.amount) / p.baseQty
      t.known++
    }
    out[k] = t
  }
  return out
}

/** Quota di energia da ciascun macronutriente (fattori UE: 4, 4, 9 kcal/g). `null` se manca un dato o è tutto zero. */
export function macroSplit(t: Totals) {
  if (!t.protein.known || !t.carbs.known || !t.fat.known) return null
  const e = { protein: t.protein.value * 4, carbs: t.carbs.value * 4, fat: t.fat.value * 9 }
  const tot = e.protein + e.carbs + e.fat
  return tot ? { protein: e.protein / tot, carbs: e.carbs / tot, fat: e.fat / tot } : null
}

const CORE: NutrientKey[] = ['kcal', 'protein', 'carbs', 'sugars', 'fat', 'satFat', 'fiber', 'salt']
/** Quota dei nutrienti principali noti e non stimati. */
export const completeness = (n: Nutrients) => CORE.filter((k) => n[k] && n[k][1] !== 'stimato').length / CORE.length
