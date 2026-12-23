import type { Item, MealItem, Recipe } from '../validation/schemas'
import { KEYS, sum, type Nutrients, type Portion, type Total } from './nutrients'

export const amountOf = (i: Pick<Item, 'qty' | 'factor'>) => i.qty * i.factor
export const portionOf = (i: Pick<Item, 'qty' | 'factor' | 'base' | 'baseUnit'>): Portion =>
  ({ base: i.base, baseQty: i.baseUnit === 'porzione' ? 1 : 100, amount: amountOf(i) })
export const totalsOf = (items: Pick<Item, 'qty' | 'factor' | 'base' | 'baseUnit'>[], estimates = false) => sum(items.map(portionOf), estimates)

/**
 * Valori di una porzione di ricetta, sommando gli ingredienti.
 * Un nutriente ignoto anche per un solo ingrediente resta ignoto: un totale parziale sembrerebbe completo.
 * Se anche solo un addendo è stimato, il risultato è stimato.
 */
export function recipeBase(r: Pick<Recipe, 'items' | 'servings'>): Nutrients {
  const t = totalsOf(r.items, true)
  const out: Nutrients = {}
  for (const k of KEYS) {
    if (!r.items.length || t[k].known < r.items.length) continue
    const all = r.items.map((i) => i.base[k]![1])
    const src = all.some((s) => s !== 'tracce') ? all.filter((s) => s !== 'tracce') : all
    out[k] = [t[k].value / r.servings, src.includes('stimato') ? 'stimato' : src.every((s) => s === src[0]) ? src[0] : src.includes('utente') ? 'utente' : 'misto']
  }
  return out
}
export const recipeItem = (r: Recipe, qty: number): Item =>
  ({ name: r.name, recipeId: r.id, qty, unit: 'porzione', factor: 1, baseUnit: 'porzione', base: recipeBase(r) })

export type GroceryItem = { key: string; name: string; amount?: number; unit: string; category: string; done: boolean }
/** Somma solo quantità compatibili: stesso alimento e stessa unità di base. Le ricette si aprono nei loro ingredienti. */
export function groceries(items: Item[], recipe: (id: string) => Recipe | undefined): GroceryItem[] {
  const out = new Map<string, GroceryItem>()
  const add = (i: Item, times: number) => {
    const r = i.recipeId ? recipe(i.recipeId) : undefined
    if (r) return r.items.forEach((x) => add(x, (times * amountOf(i)) / r.servings))
    const key = `${i.foodId ?? i.name.trim().toLowerCase()}|${i.baseUnit}`
    const prev = out.get(key)
    if (prev) prev.amount! += amountOf(i) * times
    else out.set(key, { key, name: i.brand ? `${i.name} (${i.brand})` : i.name, amount: amountOf(i) * times, unit: i.baseUnit, category: i.category ?? 'altro', done: false })
  }
  items.forEach((i) => add(i, 1))
  return [...out.values()].sort((a, b) => a.category.localeCompare(b.category, 'it') || a.name.localeCompare(b.name, 'it'))
}

/** Osservazioni su un pasto o una giornata. Ognuna dice regola e dati usati; nessun alimento è "buono" o "cattivo". */
export type Insight = { text: string; why: string; tone: 'info' | 'attenzione' | 'ok' }
const pct = (x: number) => `${Math.round(x * 100)}%`
const partial = (t: Total) => (t.known < t.items ? ` Dato noto per ${t.known} alimenti su ${t.items}: il totale reale è più alto.` : '')
export function analyse(items: MealItem[], goal: { kcal: number; protein: number; carbs: number; fat: number; fiber: number } | null, estimates: boolean, whole: boolean): Insight[] {
  if (!items.length) return []
  const t = totalsOf(items, estimates)
  const out: Insight[] = []
  const e = { proteine: t.protein.value * 4, carboidrati: t.carbs.value * 4, grassi: t.fat.value * 9 }
  const tot = e.proteine + e.carboidrati + e.grassi
  if (tot && t.protein.known && t.carbs.known && t.fat.known) {
    const [name, v] = Object.entries(e).sort((a, b) => b[1] - a[1])[0]
    out.push({ tone: 'info', text: `L’energia viene soprattutto dai ${name === 'proteine' ? 'cibi proteici' : name}: ${pct(v / tot)}.`, why: 'Fattori UE: 4 kcal/g per proteine e carboidrati, 9 per i grassi.' + partial(t.protein) })
    if (whole && e.grassi / tot > 0.35) out.push({ tone: 'attenzione', text: `Grassi al ${pct(e.grassi / tot)} dell’energia.`, why: 'Intervallo di riferimento EFSA per adulti: 20–35%.' })
  }
  if (goal && whole) {
    const names = { kcal: 'calorie', protein: 'proteine', fiber: 'fibre' } as const
    for (const k of ['kcal', 'protein', 'fiber'] as const) {
      if (!t[k].known) continue
      const r = t[k].value / goal[k]
      const why = `Confronto con il tuo obiettivo: ${Math.round(t[k].value)} su ${Math.round(goal[k])} ${k === 'kcal' ? 'kcal' : 'g'}.${partial(t[k])}`
      if (r > 1.1 && k === 'kcal') out.push({ tone: 'attenzione', text: `Calorie al ${pct(r)} dell’obiettivo.`, why })
      else if (r >= 0.9) out.push({ tone: 'ok', text: `Obiettivo di ${names[k]} raggiunto (${pct(r)}).`, why })
      else if (k !== 'kcal') out.push({ tone: 'info', text: `Mancano ${Math.round(goal[k] - t[k].value)} g di ${names[k]}.`, why })
    }
  }
  const top = items.filter((i) => i.baseUnit !== 'porzione' && (i.base.fiber?.[0] ?? 0) >= 6 && i.base.fiber![1] !== 'stimato')
  if (top.length) out.push({ tone: 'ok', text: `Ricchi di fibre: ${[...new Set(top.map((i) => i.name))].slice(0, 4).join(', ')}.`, why: 'Almeno 6 g di fibre per 100 g, soglia UE “ad alto contenuto di fibre” (Reg. 1924/2006).' })
  return out
}
