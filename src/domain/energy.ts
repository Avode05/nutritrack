import type { Goals, Profile } from '../validation/schemas'
import { weekday } from './dates'

/** Mifflin-St Jeor 1990 (PMID 2305711), derivata da persone sane di 19–78 anni. */
export const bmr = (sex: 'M' | 'F', kg: number, cm: number, age: number) => 10 * kg + 6.25 * cm - 5 * age + (sex === 'M' ? 5 : -161)
export const MIN_AGE = 19
/** Conosciamo solo l'anno: chi compie 19 anni quest'anno può averne ancora 18, quindi si confronta con `>`. */
export const ageOf = (birthYear: number, now = new Date()) => now.getFullYear() - birthYear

/** Livelli di attività FAO/OMS/UNU 2001: 1,40–1,69 / 1,70–1,99 / 2,00–2,40. Usiamo valori interni agli intervalli. */
export const ACTIVITY = [
  { value: 1.4, label: 'Sedentario', hint: 'Lavoro seduto, poco movimento' },
  { value: 1.55, label: 'Leggermente attivo', hint: 'Lavoro seduto e qualche camminata' },
  { value: 1.75, label: 'Attivo', hint: 'In piedi molte ore, o allenamento regolare' },
  { value: 2.1, label: 'Molto attivo', hint: 'Lavoro pesante o allenamento intenso quotidiano' },
]
/** `kcal`: variazione rispetto al fabbisogno; `protein`: g per kg. Le voci marcate `scelta` non hanno una fonte: sono impostazioni di partenza. */
export const GOALS = {
  dimagrire: { label: 'Dimagrimento', kcal: 0.85, protein: 1.2, note: 'Fabbisogno −15% e 1,2 g/kg di proteine: scelte di partenza dell’app, non raccomandazioni.' },
  mantenere: { label: 'Mantenimento', kcal: 1, protein: 0.83, note: 'Proteine 0,83 g/kg: assunzione di riferimento EFSA per adulti.' },
  massa: { label: 'Aumento massa muscolare', kcal: 1.1, protein: 1.6, note: 'Proteine 1,6 g/kg: soglia della meta-analisi Morton 2018 (PMID 28698222). Fabbisogno +10%: scelta di partenza dell’app.' },
  equilibrio: { label: 'Alimentazione equilibrata', kcal: 1, protein: 0.83, note: 'Proteine 0,83 g/kg: assunzione di riferimento EFSA per adulti.' },
} as const

export type Targets = Pick<Goals, 'kcal' | 'protein' | 'carbs' | 'fat' | 'fiber' | 'water'>
export function suggest(p: Pick<Profile, 'sex' | 'height' | 'birthYear' | 'activity' | 'goal'>, kg: number, now = new Date()) {
  const rest = bmr(p.sex, kg, p.height, ageOf(p.birthYear, now))
  const need = rest * p.activity
  const kcal = Math.round((need * GOALS[p.goal].kcal) / 10) * 10
  const protein = Math.round(kg * GOALS[p.goal].protein)
  const fat = Math.round((kcal * 0.3) / 9) // EFSA: 20–35% dell'energia
  const targets: Targets = { kcal, protein, fat, carbs: Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4)), fiber: 25, water: p.sex === 'M' ? 2500 : 2000 }
  return { bmr: Math.round(rest), need: Math.round(need), targets }
}
export const bmi = (kg: number, cm: number) => kg / (cm / 100) ** 2

/** Obiettivi validi in quel giorno. Se le calorie cambiano (weekend, giorni 5:2) i macronutrienti si scalano in proporzione. */
export function goalFor(goals: Goals[], day: string): Targets | null {
  const sorted = [...goals].sort((a, b) => a.validFrom.localeCompare(b.validFrom) || a.updatedAt - b.updatedAt)
  const g = sorted.filter((x) => x.validFrom <= day).at(-1) ?? sorted[0]
  if (!g) return null
  const w = weekday(day)
  const kcal = (g.lowDays?.includes(w) && g.lowKcal) || (w >= 5 && g.weekendKcal) || g.kcal
  const r = kcal / g.kcal
  return { kcal, protein: g.protein * r, carbs: g.carbs * r, fat: g.fat * r, fiber: g.fiber, water: g.water }
}

/** MET dal Compendium of Physical Activities 2024 (pacompendium.com, letto il 23/12/2026). */
export const MET: Record<string, { met: number; what: string }> = {
  Camminata: { met: 3.8, what: 'camminata 4,5–5,5 km/h in piano, codice 17190' },
  Corsa: { met: 7.5, what: 'corsa leggera, codice 12020' },
  Ciclismo: { met: 7, what: 'ciclismo generico, codice 01014' },
  Palestra: { met: 3.5, what: 'pesi, più esercizi da 8–15 ripetizioni, codice 02054' },
}
/** Consumo oltre il riposo: si toglie 1 MET, già compreso nel fabbisogno. */
export const activityKcal = (type: string, minutes: number, kg: number) =>
  MET[type] ? Math.round((MET[type].met - 1) * kg * (minutes / 60)) : undefined
