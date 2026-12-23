import { expect, test } from 'vitest'
import { answer } from '../src/domain/assistant'
import { addDays, diffDays, monday, monthEnd, range, weekday } from '../src/domain/dates'
import { activityKcal, bmr, goalFor, suggest } from '../src/domain/energy'
import { fastingStats, hms, ics, progress } from '../src/domain/fasting'
import { groceries, recipeBase, recipeItem, totalsOf } from '../src/domain/meals'
import { completeness, KEYS, macroSplit, NUTRIENTS, type Nutrients } from '../src/domain/nutrients'
import { averages, bucket, csv, dailyTotals, previous, streak } from '../src/domain/stats'
import { GENERIC, searchFoods } from '../src/services/catalog'
import { starterRecipes } from '../src/data/starter'
import type { Goals, Item, MealItem, Recipe } from '../src/validation/schemas'
import { schemas } from '../src/validation/schemas'

const it = (name: string, qty: number, base: Nutrients, o: Partial<Item> = {}): Item => ({ name, qty, unit: 'g', factor: 1, baseUnit: 'g', base, ...o })
const meal = (i: Item, date = '2026-12-23'): MealItem => ({ ...i, id: crypto.randomUUID(), updatedAt: 0, date, meal: 'pranzo', status: 'mangiato', order: 0 })
const goal: Goals = { id: 'g', updatedAt: 0, validFrom: '2026-01-01', kcal: 2000, protein: 100, carbs: 250, fat: 70, fiber: 25, water: 2000 }

test('totali: ignoto non è zero, stimato escluso, tracce valgono zero', () => {
  const xs = [it('a', 200, { kcal: [100, 'etichetta'], iron: [2, 'stimato'], vitC: [0, 'tracce'] }), it('b', 50, { kcal: [400, 'tabella'] })]
  const t = totalsOf(xs)
  expect(t.kcal).toEqual({ value: 400, known: 2, items: 2 })
  expect(t.iron).toEqual({ value: 0, known: 0, items: 2 })
  expect(t.vitC.known).toBe(1)
  expect(totalsOf(xs, true).iron.value).toBe(4)
  expect(completeness(xs[0].base)).toBe(1 / 8)
})
test('unità personalizzate e porzioni', () => {
  expect(totalsOf([it('fetta', 2, { kcal: [250, 'etichetta'] }, { unit: 'fetta', factor: 30 })]).kcal.value).toBe(150)
})
test('ricette: ignoto si propaga, porzioni, stima si propaga', () => {
  const b = recipeBase({ servings: 2, items: [it('a', 100, { kcal: [100, 'tabella'], fiber: [1, 'tabella'], fat: [1, 'stimato'] }), it('b', 200, { kcal: [50, 'tabella'], fat: [1, 'tabella'] })] })
  expect(b.kcal).toEqual([100, 'tabella'])
  expect(b.fiber).toBeUndefined()
  expect(b.fat).toEqual([1.5, 'stimato'])
})
test('ripartizione macro con fattori UE', () => {
  const s = macroSplit(totalsOf([it('a', 100, { protein: [25, 'tabella'], carbs: [25, 'tabella'], fat: [100 / 9, 'tabella'] })]))!
  expect(s.protein).toBeCloseTo(1 / 3)
  expect(s.fat).toBeCloseTo(1 / 3)
  expect(macroSplit(totalsOf([it('a', 100, { protein: [25, 'tabella'] })]))).toBeNull()
})
test('Mifflin-St Jeor e obiettivi', () => {
  expect(bmr('M', 80, 180, 30)).toBe(1780)
  expect(bmr('F', 60, 165, 30)).toBe(1320.25)
  const s = suggest({ sex: 'M', height: 180, birthYear: 1996, activity: 1.55, goal: 'dimagrire' }, 80, new Date('2026-06-01'))
  expect(s.need).toBe(2759)
  expect(s.targets.kcal).toBe(2350)
  expect(Math.abs(s.targets.protein * 4 + s.targets.carbs * 4 + s.targets.fat * 9 - 2350)).toBeLessThan(10)
  expect(activityKcal('Corsa', 60, 70)).toBe(455)
  expect(activityKcal('Altro', 60, 70)).toBeUndefined()
})
test('obiettivi nel tempo, weekend e giorni 5:2', () => {
  const g2: Goals = { ...goal, id: 'h', validFrom: '2026-12-01', kcal: 1800, weekendKcal: 2160, lowDays: [0], lowKcal: 500 }
  expect(goalFor([g2, goal], '2026-11-30')!.kcal).toBe(2000)
  expect(goalFor([g2, goal], '2026-12-23')!.kcal).toBe(1800)
  expect(goalFor([g2, goal], '2026-12-26')).toMatchObject({ kcal: 2160, protein: 120 })
  expect(goalFor([g2, goal], '2026-12-21')!.kcal).toBe(500)
  expect(goalFor([goal], '2020-01-01')!.kcal).toBe(2000)
  expect(goalFor([], '2020-01-01')).toBeNull()
})
test('date: ora legale, mesi, settimane', () => {
  expect(range('2026-03-28', '2026-03-30')).toHaveLength(3)
  expect(addDays('2026-10-24', 2)).toBe('2026-10-26')
  expect(diffDays('2026-03-01', '2026-04-01')).toBe(31)
  expect(weekday('2026-12-23')).toBe(2)
  expect(monday('2026-12-27')).toBe('2026-12-21')
  expect(monthEnd('2028-02-10')).toBe('2028-02-29')
})
test('spesa: apre le ricette e somma solo quantità compatibili', () => {
  const r: Recipe = { id: 'r', updatedAt: 0, name: 'R', steps: [], minutes: 1, servings: 2, tags: [], items: [it('Riso', 200, {}, { foodId: 'x' })] }
  const l = groceries([recipeItem(r, 1), it('Riso', 50, {}, { foodId: 'x' }), it('Latte', 200, {}, { baseUnit: 'ml', unit: 'ml' }), it('Latte', 100, {})], (id) => (id === 'r' ? r : undefined))
  expect(l.find((x) => x.name === 'Riso')!.amount).toBe(150)
  expect(l.filter((x) => x.name === 'Latte').map((x) => x.unit).sort()).toEqual(['g', 'ml'])
})
test('statistiche: i giorni vuoti non contano come zero', () => {
  const xs = [meal(it('a', 100, { kcal: [1000, 'tabella'] }), '2026-12-20'), meal(it('a', 100, { kcal: [2000, 'tabella'] }), '2026-12-22'), { ...meal(it('p', 100, { kcal: [9, 'tabella'] })), status: 'pianificato' as const }]
  const d = dailyTotals(xs, '2026-12-01', '2026-12-31')
  expect(d).toHaveLength(2)
  expect(averages(d).kcal!.value).toBe(1500)
  expect(averages(d).iron).toBeNull()
  expect(previous('2026-12-08', '2026-12-14')).toEqual({ from: '2026-12-01', to: '2026-12-07' })
  expect(streak(new Set(['2026-12-21', '2026-12-22']), '2026-12-23')).toBe(2)
  expect(bucket([{ date: '2025-01-05', value: 2 }, { date: '2025-01-09', value: 4 }], '2025-01-01', '2026-12-31')).toMatchObject({ unit: 'mese', points: expect.arrayContaining([{ date: '2025-01-01', value: 3 }, { date: '2025-02-01', value: null }]) })
})
test('CSV: formule neutralizzate, virgole decimali', () => {
  expect(csv([['=1+1', 'a;"b"', 1.5, -2, undefined]])).toBe('\uFEFF\'=1+1;"a;""b""";1,5;-2;')
})
test('digiuno e promemoria', () => {
  const f = { start: 0, plannedEnd: 16 * 36e5 }
  expect(progress(f, 8 * 36e5)).toMatchObject({ ratio: 0.5, done: false })
  expect(progress(f, 17 * 36e5)).toMatchObject({ ratio: 1, remaining: 0, done: true })
  expect(hms(3_661_000)).toBe('01:01:01')
  expect(fastingStats([{ id: '', updatedAt: 0, program: '16:8', ...f, end: 10 * 36e5 }])).toMatchObject({ count: 1, reached: 0 })
  expect(ics('Fine; digiuno', new Date(0))).toContain('SUMMARY:Fine\\; digiuno')
})
test('catalogo generici: valido, ricercabile, ricette iniziali con codici esistenti', () => {
  for (const f of GENERIC) schemas.foods.parse(f)
  expect(new Set(GENERIC.map((f) => f.id)).size).toBe(GENERIC.length)
  expect(searchFoods(GENERIC, 'petto pollo').length).toBeGreaterThan(0)
  for (const f of GENERIC) for (const k of KEYS) if (f.n[k] && NUTRIENTS[k].unit === 'g') expect(f.n[k]![0], `${f.name} ${k}`).toBeLessThanOrEqual(100)
  // Valori letti a mano nei file originali: conversioni e provenienza
  const v = (name: string) => GENERIC.find((f) => f.name === name)!.n
  expect(v('Radicchio crudo').carbs).toEqual([3.58, 'usda']) // 4,48 per differenza − 0,9 di fibre
  expect(v('Avocado').vitE![1]).toBe('tabella')
  expect(GENERIC.filter((f) => f.source === 'ciqual' && Object.values(f.n).some(([, s]) => s === 'cofid' || s === 'usda')).length).toBeGreaterThan(50)
  for (const r of starterRecipes()) { const b = recipeBase(r); expect(b.kcal, r.name).toBeDefined(); console.log(r.name, Math.round(b.kcal![0]), 'kcal', b.protein && Math.round(b.protein[0]), 'P', '|', r.items.map((i) => i.name).join(', ')) }
})
test('assistente: usa solo i dati, dichiara i limiti, rifiuta domande mediche', () => {
  const c = { today: '2026-12-23', items: [meal(it('Pollo', 100, { protein: [30, 'tabella'], kcal: [150, 'tabella'] }))], goals: [goal], foods: GENERIC, estimates: false, water: [{ date: '2026-12-23', ml: 500 }], weights: [], fasting: null }
  expect(answer('Quante proteine ho mangiato oggi?', c).text).toContain('30 g')
  expect(answer('Quanto ferro oggi?', c).text).toContain('Nessuno')
  expect(answer('Quanta acqua ho bevuto?', c).text).toContain('500')
  expect(answer('Cosa mi manca oggi?', c).text).toMatch(/1\.?850 kcal/)
  expect(answer('Sono diabetico, cosa mangio?', c).text).toContain('medico')
  expect(answer('Alimenti ricchi di ferro', c).text).toContain('mg')
  // Ogni nutriente deve rispondere per sé: "carboidrati" contiene "idrat" e finiva sull'acqua
  const all = { ...c, items: [meal(it('Tutto', 100, Object.fromEntries(KEYS.map((k) => [k, [7, 'tabella']]))))] }
  for (const k of KEYS) for (const q of ['quanti X ho mangiato oggi', 'media X questa settimana', 'quanto X mi manca oggi', 'alimenti ricchi di X']) {
    const label = NUTRIENTS[k].label.toLowerCase(), r = answer(q.replace('X', label), all).text.toLowerCase()
    if (!q.includes('manca')) expect(r, `${q} ${label}`).toContain(label)
    else expect(r).not.toMatch(/acqua|medico/)
  }
  expect(answer('sono sicura di aver mangiato 7 g di fibre?', all).text).not.toContain('medico')
  expect(answer('Chi ha vinto la partita?', c).text).toContain('Non so')
})
