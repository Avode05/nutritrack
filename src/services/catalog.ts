import raw from '../data/generici.json'
import type { NutrientKey, Nutrients } from '../domain/nutrients'
import type { Food } from '../validation/schemas'

type Db = 'cofid' | 'usda'
type Row = { c: string; n: string; o: string; g: string; q?: 1; s?: Db; v: Partial<Record<NutrientKey, number | [number]>>; x?: Partial<Record<NutrientKey, Db>> }
const DB = { ciqual: ['cq', '2025-11-19'], cofid: ['cf', '2021-03-19'], usda: ['us', '2018-04-01'] } as const

/** Alimenti generici: Ciqual 2025, CoFID 2021, USDA SR Legacy (tools/generici.py). `s`: tabella dell'alimento; `x`: valori presi da un'altra tabella; [v] è "tracce" o sotto soglia. */
export const GENERIC: Food[] = (raw as unknown as Row[]).map((r) => ({
  id: `${DB[r.s ?? 'ciqual'][0]}:${r.c}`, updatedAt: 0, name: r.n, original: r.o, doubtful: !!r.q, categories: [r.g], source: r.s ?? 'ciqual', baseUnit: 'g', portions: [], acquiredAt: DB[r.s ?? 'ciqual'][1],
  n: Object.fromEntries(Object.entries(r.v).map(([k, v]) => [k, Array.isArray(v) ? [0, 'tracce'] : [v, r.x?.[k as NutrientKey] ?? r.s ?? 'tabella']])) as Nutrients,
}))
const byId = new Map(GENERIC.map((f) => [f.id, f]))
export const generic = (id: string) => byId.get(id)
export const isGeneric = (f: Pick<Food, 'source'>) => f.source in DB

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
/** Tutte le parole devono comparire; prima i nomi che iniziano con la ricerca, poi preferiti e usati di recente. */
export function searchFoods(foods: Food[], query: string) {
  const words = plain(query).split(/\s+/).filter(Boolean)
  const score = (f: Food) => (words.length && plain(f.name).startsWith(words[0]) ? 4 : 0) + (f.fav ? 2 : 0) + (f.usedAt ? 1 : 0)
  return foods
    .filter((f) => { const t = plain(`${f.name} ${f.brand ?? ''} ${f.barcode ?? ''} ${f.original ?? ''} ${f.categories.join(' ')}`); return words.every((w) => t.includes(w)) })
    .sort((a, b) => score(b) - score(a) || (b.usedAt ?? 0) - (a.usedAt ?? 0) || a.name.localeCompare(b.name, 'it'))
}
