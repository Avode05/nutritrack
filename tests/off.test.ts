import { expect, test } from 'vitest'
import { fetchProduct, OffError, searchProducts } from '../src/services/off'
import { rank, LABELS, toTensor } from '../src/services/vision'

const reply = (body: unknown, status = 200) => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch
const P = { product: { code: '5449000000996', product_name: 'Cola', brands: 'Marca, Altra', serving_quantity: 330, serving_quantity_unit: 'ml',
  nutrition: { aggregated_set: { per: '100g', nutrients: { 'energy-kj': { value: 184.1, unit: 'kJ', source: 'packaging' }, sugars: { value: 10.9, unit: 'g', source: 'packaging' }, iron: { value: 0.0013, unit: 'g', source: 'estimate', modifier: '~' }, sodium: { value: 0.004, unit: 'g', source: 'manufacturer', modifier: '~' }, 'vitamin-a': { value: 5, unit: 'IU', source: 'packaging' } } } } } }

test('prodotto: unità, stime, valori mancanti, ml', async () => {
  const f = (await fetchProduct('5449000000996', reply(P)))!
  expect(f).toMatchObject({ name: 'Cola', brand: 'Marca', baseUnit: 'ml', portions: [{ name: 'porzione', amount: 330 }] })
  expect(f.n.kcal![0]).toBeCloseTo(44)
  expect(f.n.iron![0]).toBeCloseTo(1.3)
  expect(f.n.iron![1]).toBe('stimato')
  expect(f.n.sodium).toEqual([4, 'etichetta'])
  expect(f.n.vitA).toBeUndefined()
  expect(f.n.protein).toBeUndefined()
})
test('errori: 404, 429, risposta incomprensibile, codice non valido, rete assente', async () => {
  expect(await fetchProduct('00000000', reply({}, 404))).toBeNull()
  await expect(fetchProduct('00000000', reply({}, 429))).rejects.toThrow(/minuto/)
  await expect(fetchProduct('00000000', reply({ product: { code: 3 } }))).rejects.toThrow(OffError)
  await expect(fetchProduct('abc', reply({}))).rejects.toThrow(/cifre/)
  await expect(fetchProduct('00000000', (async () => { throw new TypeError() }) as never)).rejects.toThrow(/connessione/)
})
test('ricerca: marche, doppioni, calorie mancanti, limite di 10 al minuto', async () => {
  const h = (code: string, name: string, kcal?: number) => ({ code, product_name: name, brands: ['xx:Ferrero'], nutriments: kcal === undefined ? {} : { 'energy-kcal_100g': kcal } })
  const f = reply({ hits: [h('1', 'A', 539), h('2', 'a', 539.2), h('3', 'B')] })
  expect(await searchProducts('a', f)).toEqual([{ code: '1', name: 'A', brand: 'Ferrero', kcal: 539 }, { code: '3', name: 'B', brand: 'Ferrero', kcal: undefined }])
  for (let i = 0; i < 9; i++) await searchProducts('a', f)
  await expect(searchProducts('a', f)).rejects.toThrow(/10 ricerche/)
})
test('modulo foto: 101 etichette, normalizzazione, probabilità', () => {
  expect(LABELS).toHaveLength(101)
  expect(toTensor(new Uint8ClampedArray([255, 0, 0, 255]), 1)[0]).toBeCloseTo((1 - 0.485) / 0.229)
  const r = rank(LABELS.map((_, i) => (i === 76 ? 5 : 0)), 2)
  expect(r[0].label).toBe('pizza')
  expect(r[0].score).toBeCloseTo(Math.exp(5) / (Math.exp(5) + 100))
})
