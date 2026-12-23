import { z } from 'zod'
import { today } from '../domain/dates'
import { NUTRIENTS, type NutrientKey, type Nutrients, type Source } from '../domain/nutrients'
import type { Food } from '../validation/schemas'

/** Open Food Facts: dati ODbL, attribuzione mostrata nella scheda prodotto. Limiti ufficiali: 15 letture e 10 ricerche al minuto. */
export const OFF_URL = 'https://world.openfoodfacts.org'
export const SEARCH_URL = 'https://search.openfoodfacts.org'
export class OffError extends Error {}

const FIELD: Record<NutrientKey, string> = {
  kcal: 'energy-kcal', protein: 'proteins', carbs: 'carbohydrates', sugars: 'sugars', fat: 'fat', satFat: 'saturated-fat', fiber: 'fiber', salt: 'salt', sodium: 'sodium',
  vitA: 'vitamin-a', vitB1: 'vitamin-b1', vitB2: 'vitamin-b2', vitB3: 'vitamin-pp', vitB6: 'vitamin-b6', vitB9: 'vitamin-b9', vitB12: 'vitamin-b12', vitC: 'vitamin-c', vitD: 'vitamin-d', vitE: 'vitamin-e', vitK: 'vitamin-k',
  calcium: 'calcium', iron: 'iron', magnesium: 'magnesium', potassium: 'potassium', zinc: 'zinc',
}
const GRAMS: Record<string, number> = { g: 1, mg: 1e-3, 'µg': 1e-6, 'μg': 1e-6, mcg: 1e-6 }

const nutrient = z.object({ value: z.coerce.number().finite().nonnegative(), unit: z.string().optional(), source: z.string().optional(), modifier: z.string().nullish() })
const product = z.object({
  code: z.string(), product_name: z.string().nullish(), product_name_it: z.string().nullish(), brands: z.string().nullish(), ingredients_text_it: z.string().nullish(), ingredients_text: z.string().nullish(),
  categories_tags: z.array(z.string()).nullish(), serving_quantity: z.coerce.number().nullish().catch(null), serving_quantity_unit: z.string().nullish(), product_quantity_unit: z.string().nullish(),
  nutrition: z.object({ aggregated_set: z.object({ per: z.string().nullish(), preparation: z.string().nullish(), nutrients: z.record(z.string(), z.unknown()).nullish() }).nullish() }).nullish(),
})

/** Converte nell'unità dell'app. Restituisce solo ciò che esiste: i mancanti restano assenti. */
export function readNutrients(raw: Record<string, unknown>): Nutrients {
  const out: Nutrients = {}
  const get = (f: string) => { const p = nutrient.safeParse(raw[f]); return p.success ? p.data : null }
  const src = (n: { source?: string; modifier?: string | null }): Source =>
    n.source === 'estimate' ? 'stimato' : n.source ? 'etichetta' : 'sconosciuta'
  for (const k of Object.keys(FIELD) as NutrientKey[]) {
    const n = get(FIELD[k])
    if (k === 'kcal') {
      const kj = get('energy-kj')
      if (n) out.kcal = [n.value, src(n)]
      else if (kj) out.kcal = [kj.value / 4.184, src(kj)]
      continue
    }
    if (!n) continue
    const unit = NUTRIENTS[k].unit
    const from = GRAMS[n.unit ?? 'g']
    if (!from) continue // unità non gestita (es. IU): meglio ignoto che sbagliato
    out[k] = [(n.value * from) / GRAMS[unit], src(n)]
  }
  return out
}

export function toFood(json: unknown): Food {
  const p = product.parse(json)
  const set = p.nutrition?.aggregated_set
  const per100 = !set?.per || /^100\s?(g|ml)$/.test(set.per)
  const unit = [p.serving_quantity_unit, p.product_quantity_unit].includes('ml') || set?.per === '100ml' ? 'ml' : 'g'
  return {
    id: `off:${p.code}`, updatedAt: 0, name: p.product_name_it || p.product_name || `Prodotto ${p.code}`,
    brand: p.brands?.split(',')[0].trim() || undefined, barcode: p.code, baseUnit: unit,
    n: per100 && set?.nutrients ? readNutrients(set.nutrients) : {},
    portions: p.serving_quantity && p.serving_quantity > 0 ? [{ name: 'porzione', amount: p.serving_quantity }] : [],
    ingredients: p.ingredients_text_it || p.ingredients_text || undefined,
    categories: (p.categories_tags ?? []).slice(-3).map((c) => c.replace(/^\w\w:/, '').replaceAll('-', ' ')),
    source: 'off', acquiredAt: today(),
  }
}

async function get(url: string, fetcher: typeof fetch) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new OffError('Sei offline: puoi usare gli alimenti già salvati o inserirne uno a mano.')
  let res: Response
  try { res = await fetcher(url, { headers: { 'X-User-Agent': 'NutriTrack/1.0' }, signal: AbortSignal.timeout(15000), referrerPolicy: 'no-referrer', credentials: 'omit', cache: 'no-store' }) } catch { throw new OffError('Open Food Facts non risponde. Controlla la connessione e riprova.') }
  if (res.status === 404) return null
  if (res.status === 429 || res.status === 503) throw new OffError('Open Food Facts è sovraccarico o hai fatto troppe richieste. Riprova tra un minuto.')
  if (!res.ok) throw new OffError(`Open Food Facts ha risposto con un errore (${res.status}).`)
  try { return (await res.json()) as unknown } catch { throw new OffError('Risposta di Open Food Facts non leggibile.') }
}

/** `null` se il prodotto non esiste. */
export async function fetchProduct(code: string, fetcher: typeof fetch = fetch): Promise<Food | null> {
  if (!/^\d{6,14}$/.test(code)) throw new OffError('Il codice a barre deve avere da 6 a 14 cifre.')
  const fields = 'code,product_name,product_name_it,brands,nutrition,serving_quantity,serving_quantity_unit,product_quantity_unit,ingredients_text,ingredients_text_it,categories_tags'
  const json = (await get(`${OFF_URL}/api/v3.6/product/${code}.json?fields=${fields}`, fetcher)) as { product?: unknown } | null
  if (!json?.product) return null
  try { return toFood(json.product) } catch { throw new OffError('Il prodotto esiste ma i suoi dati non sono leggibili. Inseriscilo a mano.') }
}

const hits = z.object({ hits: z.array(z.object({ code: z.string(), product_name: z.string().nullish(), product_name_it: z.string().nullish(), brands: z.union([z.array(z.string()), z.string()]).nullish(), nutriments: z.record(z.string(), z.unknown()).nullish() })) })
export type Hit = { code: string; name: string; brand: string; kcal?: number }
let calls: number[] = []
/** Ricerca per nome o marca, solo su richiesta esplicita. I doppioni con stesso nome, marca e calorie si mostrano una volta. */
export async function searchProducts(query: string, fetcher: typeof fetch = fetch): Promise<Hit[]> {
  const now = Date.now()
  calls = calls.filter((t) => now - t < 60_000)
  if (calls.length >= 10) throw new OffError('Massimo 10 ricerche al minuto: è il limite di Open Food Facts. Attendi un momento.')
  calls.push(now)
  // Niente operatori: due punti e virgolette hanno un significato nella sintassi di ricerca
  const q = query.replace(/[^\p{L}\p{N}\s%']/gu, ' ').trim()
  const json = await get(`${SEARCH_URL}/search?${new URLSearchParams({ q, langs: 'it,en', page_size: '25', fields: 'code,product_name,product_name_it,brands,nutriments' })}`, fetcher)
  const p = hits.safeParse(json)
  if (!p.success) throw new OffError('Risposta di Open Food Facts non leggibile.')
  const seen = new Set<string>()
  return p.data.hits.flatMap((h) => {
    const name = h.product_name_it || h.product_name
    if (!name) return []
    const brand = (Array.isArray(h.brands) ? h.brands : [h.brands ?? '']).map((b) => b.replace(/^\w\w:/, ''))[0] ?? ''
    const kcal = Number(h.nutriments?.['energy-kcal_100g'])
    const id = `${name}|${brand}|${Math.round(kcal)}`.toLowerCase()
    if (seen.has(id)) return []
    seen.add(id)
    return [{ code: h.code, name, brand, kcal: Number.isFinite(kcal) && h.nutriments?.['energy-kcal_100g'] != null ? kcal : undefined }]
  })
}
