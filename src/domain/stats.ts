import type { Goals, MealItem } from '../validation/schemas'
import { addDays, diffDays, range } from './dates'
import { goalFor } from './energy'
import { totalsOf } from './meals'
import { KEYS, type NutrientKey, type Totals } from './nutrients'

export type DayTotals = { date: string; totals: Totals }
export type Average = { value: number; days: number; known: number; items: number }

export function dailyTotals(items: MealItem[], from: string, to: string, estimates = false): DayTotals[] {
  const by = new Map<string, MealItem[]>()
  for (const i of items) if (i.status === 'mangiato' && i.date >= from && i.date <= to) by.set(i.date, [...(by.get(i.date) ?? []), i])
  return [...by].sort(([a], [b]) => a.localeCompare(b)).map(([date, xs]) => ({ date, totals: totalsOf(xs, estimates) }))
}
/** Media sui soli giorni in cui il dato esiste: un giorno non registrato non vale zero. */
export function averages(days: DayTotals[]) {
  const out = {} as Record<NutrientKey, Average | null>
  for (const k of KEYS) {
    const d = days.filter((x) => x.totals[k].known)
    out[k] = d.length ? {
      value: d.reduce((a, x) => a + x.totals[k].value, 0) / d.length, days: d.length,
      known: days.reduce((a, x) => a + x.totals[k].known, 0), items: days.reduce((a, x) => a + x.totals[k].items, 0),
    } : null
  }
  return out
}
/** Costanza: giorni con almeno un alimento. Obiettivo: calorie entro ±10%. */
export function consistency(days: DayTotals[], goals: Goals[], from: string, to: string) {
  const total = diffDays(from, to) + 1
  const hit = days.filter((d) => {
    const g = goalFor(goals, d.date)
    return g && Math.abs(d.totals.kcal.value / g.kcal - 1) <= 0.1
  }).length
  return { total, logged: days.length, hit }
}
export function streak(logged: Set<string>, today: string) {
  let d = logged.has(today) ? today : addDays(today, -1)
  let n = 0
  while (logged.has(d)) { n++; d = addDays(d, -1) }
  return n
}
export function previous(from: string, to: string) {
  const len = diffDays(from, to) + 1
  return { from: addDays(from, -len), to: addDays(from, -1) }
}
export const meanBy = <T,>(xs: T[], f: (x: T) => number) => (xs.length ? xs.reduce((a, x) => a + f(x), 0) / xs.length : null)

/** Riduce i punti di un grafico lungo: giorni, poi settimane, poi mesi. Fa la media dei soli giorni con dati. */
export function bucket(points: { date: string; value: number }[], from: string, to: string) {
  const len = diffDays(from, to) + 1
  const key = len <= 92 ? (d: string) => d : len <= 370 ? (d: string) => addDays(from, Math.floor(diffDays(from, d) / 7) * 7) : (d: string) => d.slice(0, 7) + '-01'
  const map = new Map<string, number[]>()
  for (const d of range(from, to)) if (!map.has(key(d))) map.set(key(d), [])
  for (const p of points) map.get(key(p.date))?.push(p.value)
  return { unit: len <= 92 ? 'giorno' : len <= 370 ? 'settimana' : 'mese', points: [...map].map(([date, v]) => ({ date, value: v.length ? v.reduce((a, b) => a + b, 0) / v.length : null })) }
}

/** CSV per fogli di calcolo italiani. Le celle che inizierebbero una formula vengono neutralizzate. */
export function csv(rows: (string | number | undefined)[][]) {
  const cell = (v: string | number | undefined) => {
    if (v === undefined) return ''
    if (typeof v === 'number') return String(Math.round(v * 1000) / 1000).replace('.', ',')
    const s = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v
    return /[";\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s
  }
  return '\uFEFF' + rows.map((r) => r.map(cell).join(';')).join('\r\n')
}
