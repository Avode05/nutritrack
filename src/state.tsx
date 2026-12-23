import { lazy, useMemo, useSyncExternalStore } from 'react'
import type { Change, Draft } from './db/store'
import { Store } from './db/store'
import { today } from './domain/dates'
import { goalFor } from './domain/energy'
import { recipeBase } from './domain/meals'
import { NUTRIENTS, type NutrientKey, type Total } from './domain/nutrients'
import { GENERIC, generic } from './services/catalog'
import type { Food, Item, MealItem, Settings, Table } from './validation/schemas'
import { run, toast } from './ui/kit'

export const Trend = lazy(() => import('./ui/Trend'))
export const store = new Store()
export function useStore() {
  useSyncExternalStore(store.subscribe, store.getVersion)
  return store
}
/** Ricalcola solo quando cambiano i dati o le dipendenze: con anni di diario conta. */
export function useData<T>(f: (s: Store) => T, deps: unknown[]): T {
  const s = useStore()
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => f(s), [s.version, ...deps])
}

export const DEFAULTS: Settings = {
  id: 'settings', updatedAt: 0, theme: 'dark', meals: [{ id: 'colazione', name: 'Colazione' }, { id: 'pranzo', name: 'Pranzo' }, { id: 'cena', name: 'Cena' }, { id: 'spuntini', name: 'Spuntini' }],
  widgets: ['calorie', 'macro', 'acqua', 'digiuno', 'attivita', 'peso', 'analisi'], energy: 'kcal', weight: 'kg', length: 'cm', includeEstimates: false, addActivity: false, lockMinutes: 5, waterStep: 250,
  notify: { fasting: true }, customMeasures: [], fastingProgram: '16:8',
}
export const settings = () => store.get('settings', 'settings') ?? DEFAULTS
export const saveSettings = (p: Partial<Settings>) => run(() => store.put('settings', { ...settings(), ...p }))
export const profile = () => store.get('profile', 'profile')
export const goalOn = (day: string) => goalFor(store.all('goals'), day)

// Formati e unità. Nell'archivio tutto resta in kcal, kg e cm.
export const fmt = (v: number, digits = 0) => v.toLocaleString('it-IT', { maximumFractionDigits: digits })
export const KG_LB = 2.2046226218
export const energy = (kcal: number) => (settings().energy === 'kJ' ? `${fmt(kcal * 4.184)} kJ` : `${fmt(kcal)} kcal`)
export const energyValue = (kcal: number) => (settings().energy === 'kJ' ? kcal * 4.184 : kcal)
export const toUser = (v: number, u: 'kg' | 'cm' | string) => (u === 'kg' && settings().weight === 'lb' ? v * KG_LB : u === 'cm' && settings().length === 'in' ? v / 2.54 : v)
export const fromUser = (v: number, u: 'kg' | 'cm' | string) => (u === 'kg' && settings().weight === 'lb' ? v / KG_LB : u === 'cm' && settings().length === 'in' ? v * 2.54 : v)
export const unitName = (u: string) => (u === 'kg' ? settings().weight : u === 'cm' ? settings().length : u)
export const digits = (v: number) => (v < 10 ? 1 : 0)
export const nutrientText = (k: NutrientKey, v: number) => (k === 'kcal' ? energy(v) : `${fmt(v, v < 1 ? 2 : digits(v))} ${NUTRIENTS[k].unit}`)
/** Un dato ignoto si scrive "—", mai 0. */
export const totalText = (k: NutrientKey, t: Total) => (t.known ? nutrientText(k, t.value) : '—')
export const coverage = (t: Total) => (t.known < t.items ? `dati per ${t.known} su ${t.items}` : '')

// Misure
export const MEASURES: [string, string][] = [['Peso', 'kg'], ['Vita', 'cm'], ['Torace', 'cm'], ['Braccia', 'cm'], ['Gambe', 'cm'], ['Altezza', 'cm'], ['Massa grassa', '%']]
export const measureUnit = (type: string) => MEASURES.find(([m]) => m === type)?.[1] ?? 'cm'
export const measures = () => [...MEASURES.map(([m]) => m), ...settings().customMeasures]
export const history = (s: Store, type: string) => s.all('bodyEntries').filter((b) => b.type === type).sort((a, b) => a.date.localeCompare(b.date) || a.updatedAt - b.updatedAt)
export const lastWeight = (s: Store = store) => history(s, 'Peso').at(-1)?.value

/** Un generico salvato (preferito o usato) prende i valori dalla tabella attuale, così gli aggiornamenti dei dati arrivano anche lì. */
const current = (f: Food): Food => { const g = generic(f.id); return g ? { ...f, n: g.n, name: g.name, original: g.original, doubtful: g.doubtful } : f }
// Alimenti: catalogo pubblico più quelli salvati, che hanno la precedenza
export function allFoods(s: Store): Food[] {
  const own = s.all('foods').map(current)
  const ids = new Set(own.map((f) => f.id))
  return [...own, ...GENERIC.filter((f) => !ids.has(f.id))]
}
export const foodById = (id: string) => { const f = store.get('foods', id); return f ? current(f) : generic(id) }
export const saveFood = (f: Draft<'foods'>) => store.put('foods', f)

/** Al momento del consumo rilegge i valori attuali di alimento o ricetta, poi restano fissi. */
export function refresh<T extends Item>(i: T): T {
  const r = i.recipeId ? store.get('recipes', i.recipeId) : undefined
  const base = r ? recipeBase(r) : i.foodId ? foodById(i.foodId)?.n : undefined
  return base ? { ...i, base } : i
}
export const itemsOf = (s: Store, date: string) => s.all('mealItems').filter((i) => i.date === date).sort((a, b) => a.order - b.order)
export async function addItems(items: Item[], date: string, meal: string, status: MealItem['status']) {
  const order = Math.max(0, ...itemsOf(store, date).map((i) => i.order))
  const changes: Change[] = items.map((i, n) => ({ table: 'mealItems', row: { ...pick(i), date, meal, status, order: order + n + 1 } }))
  for (const id of new Set(items.flatMap((i) => i.foodId ?? []))) {
    const f = foodById(id)
    if (f) changes.push({ table: 'foods', row: { ...f, usedAt: Date.now() } })
  }
  return run(() => store.apply(changes), items.length === 1 ? `${items[0].name}: aggiunto` : `${items.length} alimenti aggiunti`)
}
/** Solo i campi dell'alimento, senza id, data e pasto. */
export const pick = ({ name, brand, qty, unit, factor, baseUnit, base, foodId, recipeId, category }: Item): Item => ({ name, brand, qty, unit, factor, baseUnit, base, foodId, recipeId, category })
export const copyItems = (from: string, to: string, status: MealItem['status'], meal?: string) =>
  run(async () => {
    const items = itemsOf(store, from).filter((i) => !meal || i.meal === meal)
    if (!items.length) throw new Error('Non c’è nulla da copiare.')
    const order = Math.max(0, ...itemsOf(store, to).map((i) => i.order))
    await store.apply(items.map((i, n) => ({ table: 'mealItems', row: { ...pick(refresh(i)), date: to, meal: i.meal, status, order: order + n + 1 } })))
    return items.length
  }, 'Copiato')
/** Elimina con possibilità di annullare. */
export async function removeRow(table: Table, id: string, what = 'Elemento') {
  const old = store.get(table, id)
  if (old && (await run(() => store.remove(table, id))) && table !== 'photoInfo')
    toast(`${what} eliminato`, { action: { label: 'Annulla', run: () => void run(() => store.apply([{ table, row: old } as Change])) } })
}
export const mealName = (id: string) => settings().meals.find((m) => m.id === id)?.name ?? 'Altro pasto'
/** Se una categoria è stata eliminata, i suoi alimenti restano visibili in "Altro pasto". */
export function mealGroups(items: MealItem[]) {
  const ms = settings().meals
  const other = [...new Set(items.map((i) => i.meal))].filter((id) => !ms.some((m) => m.id === id))
  return [...ms, ...other.map((id) => ({ id, name: 'Altro pasto' }))]
}

// Navigazione con l'hash: funziona su GitHub Pages senza configurare il server
const read = () => location.hash.replace(/^#\/?/, '')
export function useRoute() {
  const h = useSyncExternalStore((f) => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, read)
  const [path, query] = h.split('?')
  return { page: path || 'oggi', params: new URLSearchParams(query) }
}
export const go = (to: string) => { location.hash = `/${to}` }
export function useDayParam(): [string, (d: string) => void] {
  const { page, params } = useRoute()
  const d = params.get('d')
  return [d && /^\d{4}-\d\d-\d\d$/.test(d) ? d : today(), (x) => go(`${page}?d=${x}`)]
}
