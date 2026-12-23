import type { Food, Goals, MealItem } from '../validation/schemas'
import { addDays, fmtDay } from './dates'
import { goalFor } from './energy'
import { totalsOf } from './meals'
import { NUTRIENTS, type NutrientKey } from './nutrients'
import { averages, dailyTotals, meanBy } from './stats'

export type Context = {
  today: string; items: MealItem[]; goals: Goals[]; foods: Food[]; estimates: boolean
  water: { date: string; ml: number }[]; weights: { date: string; value: number }[]
  fasting: { start: number; plannedEnd: number } | null
}
export type Answer = { text: string; data?: string }

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
const WORDS: [RegExp, NutrientKey][] = [
  [/calori|kcal|energia/, 'kcal'], [/protein/, 'protein'], [/carboidrat|\bcarbo/, 'carbs'], [/zuccher/, 'sugars'], [/satur/, 'satFat'], [/grass/, 'fat'], [/fibr/, 'fiber'],
  [/\bsale\b/, 'salt'], [/sodio/, 'sodium'], [/calcio/, 'calcium'], [/ferro/, 'iron'], [/magnesio/, 'magnesium'], [/potassio/, 'potassium'], [/zinco/, 'zinc'],
  [/vitamina a\b/, 'vitA'], [/vitamina c\b/, 'vitC'], [/vitamina d\b/, 'vitD'], [/vitamina e\b/, 'vitE'], [/vitamina k\b/, 'vitK'],
  [/vitamina b12|\bb12\b/, 'vitB12'], [/vitamina b1\b/, 'vitB1'], [/vitamina b2\b/, 'vitB2'], [/vitamina b3\b|niacina/, 'vitB3'], [/vitamina b6\b/, 'vitB6'], [/vitamina b9\b|folat|folic/, 'vitB9'],
]
const MEDICAL = /diabet|insulin|farmac|medicin|malatt|diagnos|\bcura\b|\bcurare|terapi|gravidanz|incinta|allergi|celiac|pression[ei] alta|ipertens|colesterol|tiroid|disturb|anoress|bulimi|sintom|dolore/
export const EXAMPLES = ['Quante proteine ho mangiato oggi?', 'Media calorie questa settimana', 'Cosa mi manca oggi?', 'Alimenti ricchi di ferro', 'Cosa posso mangiare adesso?', 'Come va il peso?', 'Quanta acqua ho bevuto?']
const n = (v: number, k: NutrientKey) => `${v.toLocaleString('it-IT', { maximumFractionDigits: v < 10 ? 1 : 0 })} ${NUTRIENTS[k].unit}`

/** Regole sui dati locali: risponde solo con numeri presenti nell'archivio, altrimenti dice che non sa. */
export function answer(question: string, c: Context): Answer {
  const q = plain(question)
  if (MEDICAL.test(q)) return { text: 'Questa è una domanda da rivolgere a un medico o a un dietista. Io posso solo leggere i dati che hai registrato, senza diagnosi né prescrizioni.' }
  const key = WORDS.find(([r]) => r.test(q))?.[1]
  const goal = goalFor(c.goals, c.today)
  const eaten = c.items.filter((i) => i.status === 'mangiato' && i.date === c.today)
  const t = totalsOf(eaten, c.estimates)

  if (/\bacqua|\bbevut|\bidrat/.test(q)) {
    const ml = c.water.filter((w) => w.date === c.today).reduce((a, w) => a + w.ml, 0)
    return { text: `Oggi hai registrato ${ml.toLocaleString('it-IT')} ml di acqua${goal ? ` su un obiettivo di ${goal.water.toLocaleString('it-IT')} ml` : ''}.`, data: 'Registro acqua di oggi' }
  }
  if (/\bpeso\b|dimagr|ingrass|bilancia/.test(q)) {
    const w = [...c.weights].sort((a, b) => a.date.localeCompare(b.date))
    const last = w.at(-1)
    if (!last) return { text: 'Non hai ancora registrato il peso.' }
    const past = w.filter((x) => x.date <= addDays(last.date, -28)).at(-1) ?? w[0]
    if (past === last) return { text: `Il peso più recente è ${last.value.toLocaleString('it-IT')} kg (${fmtDay(last.date)}). Serve almeno un’altra misura per vedere un andamento.` }
    const d = last.value - past.value
    return { text: `Dal ${fmtDay(past.date)} al ${fmtDay(last.date)} il peso è passato da ${past.value.toLocaleString('it-IT')} a ${last.value.toLocaleString('it-IT')} kg (${d > 0 ? '+' : ''}${d.toLocaleString('it-IT', { maximumFractionDigits: 1 })} kg).`, data: `${w.length} pesate registrate` }
  }
  if (/digiun/.test(q)) {
    if (!c.fasting) return { text: 'Non c’è un digiuno in corso.' }
    return { text: `Digiuno iniziato ${new Date(c.fasting.start).toLocaleString('it-IT', { weekday: 'long', hour: '2-digit', minute: '2-digit' })}, fine prevista ${new Date(c.fasting.plannedEnd).toLocaleString('it-IT', { weekday: 'long', hour: '2-digit', minute: '2-digit' })}.` }
  }
  if (key && /ricch|fonti|fonte|content[eg]|dove (trovo|si trova)|alimenti con/.test(q)) {
    const best = c.foods.filter((f) => f.n[key] && f.n[key][1] !== 'stimato' && f.n[key][0] > 0).sort((a, b) => b.n[key]![0] - a.n[key]![0]).slice(0, 8)
    if (!best.length) return { text: `Nessun alimento del database ha un valore noto per ${NUTRIENTS[key].label.toLowerCase()}.` }
    return { text: `Con più ${NUTRIENTS[key].label.toLowerCase()} per 100 g o ml: ${best.map((f) => `${f.name} (${n(f.n[key]![0], key)})`).join('; ')}.`, data: 'Classifica per 100 g: non tiene conto della porzione abituale' }
  }
  if (/posso mangiare|cosa mangio|suggeri|consigli/.test(q)) {
    if (!goal) return { text: 'Imposta prima gli obiettivi nel profilo.' }
    const kcal = goal.kcal - t.kcal.value
    if (kcal < 50) return { text: `Hai raggiunto l’obiettivo calorico di oggi (${n(t.kcal.value, 'kcal')} su ${n(goal.kcal, 'kcal')}). È un’indicazione, non un divieto.` }
    const need: NutrientKey = t.protein.value / goal.protein <= t.fiber.value / goal.fiber ? 'protein' : 'fiber'
    const used = new Map<string, number>()
    for (const i of c.items) if (i.foodId) used.set(i.foodId, (used.get(i.foodId) ?? 0) + 1)
    const own = c.foods.filter((f) => used.has(f.id) || f.fav)
    const pool = (own.length >= 5 ? own : c.foods).filter((f) => f.n.kcal && f.n[need] && f.n[need][1] !== 'stimato' && f.n.kcal[0] > 20 && f.n.kcal[0] <= kcal)
    const best = pool.sort((a, b) => b.n[need]![0] / b.n.kcal![0] - a.n[need]![0] / a.n.kcal![0]).slice(0, 5)
    if (!best.length) return { text: `Restano ${n(kcal, 'kcal')}, ma non ho alimenti con dati sufficienti per un suggerimento.` }
    return { text: `Restano ${n(kcal, 'kcal')} e il nutriente più lontano dall’obiettivo è: ${NUTRIENTS[need].label.toLowerCase()}. Ne danno di più a parità di calorie: ${best.map((f) => f.name).join(', ')}.`, data: own.length >= 5 ? 'Scelti tra i tuoi alimenti usati o preferiti' : 'Scelti nel database generico: usa l’app per avere suggerimenti sui tuoi alimenti' }
  }
  if (/\bmanca|\brimang|\bresta|\brimast/.test(q)) {
    if (!goal) return { text: 'Imposta prima gli obiettivi nel profilo.' }
    const ks = key && key in goal ? [key as 'kcal'] : (['kcal', 'protein', 'carbs', 'fat', 'fiber'] as const)
    const parts = ks.map((k) => { const d = goal[k] - t[k].value; return d > 0 ? `${n(d, k)} di ${NUTRIENTS[k].label.toLowerCase()}` : `${NUTRIENTS[k].label.toLowerCase()}: obiettivo raggiunto` })
    return { text: `Per gli obiettivi di oggi restano: ${parts.join('; ')}.`, data: `${eaten.length} alimenti registrati oggi` }
  }
  if (key) {
    const span = /mes[ei]/.test(q) ? 30 : /settiman/.test(q) ? 7 : 0
    if (span) {
      const days = dailyTotals(c.items, addDays(c.today, 1 - span), c.today, c.estimates)
      const a = averages(days)[key]
      return a ? { text: `Negli ultimi ${span} giorni la media di ${NUTRIENTS[key].label.toLowerCase()} è ${n(a.value, key)} al giorno.`, data: `Media su ${a.days} giorni con dati; valore noto per ${a.known} alimenti su ${a.items}` } : { text: 'Non ci sono dati sufficienti in quel periodo.' }
    }
    const day = /\bieri\b/.test(q) ? addDays(c.today, -1) : c.today
    const xs = c.items.filter((i) => i.status === 'mangiato' && i.date === day)
    const v = totalsOf(xs, c.estimates)[key]
    if (!v.known) return { text: xs.length ? `Nessuno degli alimenti registrati ha un valore noto per ${NUTRIENTS[key].label.toLowerCase()}.` : 'Quel giorno non ci sono alimenti registrati.' }
    return { text: `${day === c.today ? 'Oggi' : 'Ieri'}: ${n(v.value, key)} di ${NUTRIENTS[key].label.toLowerCase()}.`, data: `Valore noto per ${v.known} alimenti su ${v.items}` }
  }
  if (/regolar|costanz|registrat/.test(q)) {
    const days = dailyTotals(c.items, addDays(c.today, -29), c.today)
    return { text: `Negli ultimi 30 giorni hai compilato il diario ${days.length} volte${days.length ? `, con una media di ${n(meanBy(days, (d) => d.totals.kcal.value)!, 'kcal')}` : ''}.` }
  }
  return { text: 'Non so rispondere a questa domanda. So leggere solo i dati registrati: nutrienti, acqua, peso, digiuno e alimenti.', data: `Prova con: ${EXAMPLES.slice(0, 3).join(' · ')}` }
}
