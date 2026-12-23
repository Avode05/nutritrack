import { Info } from 'lucide-react'
import type { Insight } from '../domain/meals'
import { macroSplit, NUTRIENTS, type Totals } from '../domain/nutrients'
import type { Targets } from '../domain/energy'
import { coverage, energy, energyValue, fmt, mealName, settings, totalText } from '../state'
import { Bar, Empty, Note } from '../ui/kit'

export const MACROS = [['carbs', 'var(--carbs)'], ['protein', 'var(--protein)'], ['fat', 'var(--fat)']] as const

/** L'arco del giorno: ogni tratto è un pasto, il fondo è l'obiettivo. */
export function DayArc({ meals, goal, eaten }: { meals: { id: string; kcal: number }[]; goal: number; eaten: number }) {
  const LEN = Math.PI * 84
  const full = Math.max(goal, eaten)
  let at = 0
  const left = goal - eaten
  return (
    <div className="mx-auto w-full max-w-xs">
      <svg viewBox="0 0 200 112" role="img" aria-label={`${energy(eaten)} consumate su ${energy(goal)}`}>
        <path d="M16 100a84 84 0 0 1 168 0" fill="none" stroke="var(--well)" strokeWidth="14" />
        {meals.map((m, i) => {
          const len = (m.kcal / full) * LEN, from = at
          at += len
          return len > 0.5 && <path key={m.id} className="arc" d="M16 100a84 84 0 0 1 168 0" fill="none" stroke="var(--brand)" strokeOpacity={i % 2 ? 0.62 : 1} strokeWidth="14" strokeDasharray={`${Math.max(0.5, len - 2)} ${LEN * 2}`} strokeDashoffset={-from}><title>{`${mealName(m.id)}: ${energy(m.kcal)}`}</title></path>
        })}
        <text x="100" y="78" textAnchor="middle" fill="var(--ink)" fontSize="34" fontWeight="600" className="num">{fmt(energyValue(Math.abs(left)))}</text>
        <text x="100" y="97" textAnchor="middle" fill="var(--soft)" fontSize="11">{settings().energy} {left >= 0 ? 'rimanenti' : 'oltre l’obiettivo'}</text>
      </svg>
    </div>
  )
}

export function Macros({ totals, goal }: { totals: Totals; goal: Targets | null }) {
  return <div className="grid gap-3">{([...MACROS, ['fiber', 'var(--fiber)']] as const).map(([k, color]) => (
    <div key={k}><div className="mb-1 flex items-baseline justify-between gap-2"><span className="flex items-center gap-2"><span className="size-2.5 rounded-full" style={{ background: color }} aria-hidden />{NUTRIENTS[k].label}</span><span className="num text-sm">{totalText(k, totals[k])}{goal && <span className="text-soft"> / {fmt(goal[k])} g</span>}</span></div>
      {goal && <Bar label={NUTRIENTS[k].label} value={totals[k].value} goal={goal[k]} color={color} />}{coverage(totals[k]) && <Note>{coverage(totals[k])}</Note>}</div>))}</div>
}

export function MacroSplit({ totals }: { totals: Totals }) {
  const s = macroSplit(totals)
  if (!s) return <Note>Servono carboidrati, proteine e grassi noti per calcolare la distribuzione.</Note>
  return <figure aria-label="Distribuzione dell’energia">
    <div className="flex h-4 gap-0.5 overflow-hidden rounded" aria-hidden>{MACROS.map(([k, c]) => <div key={k} style={{ width: `${s[k] * 100}%`, background: c }} title={`${NUTRIENTS[k].label} ${fmt(s[k] * 100)}%`} />)}</div>
    <figcaption className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">{MACROS.map(([k, c]) => <span key={k} className="flex items-center gap-1.5"><span className="size-2.5 rounded-full" style={{ background: c }} aria-hidden />{NUTRIENTS[k].label} <strong className="num">{fmt(s[k] * 100)}%</strong></span>)}</figcaption>
  </figure>
}

export function Insights({ list }: { list: Insight[] }) {
  if (!list.length) return <Empty>Registra qualche alimento per vedere l’analisi.</Empty>
  return <ul className="grid gap-3">{list.map((i) => <li key={i.text} className="flex gap-3"><Info size={18} aria-hidden className={`mt-0.5 shrink-0 ${{ info: 'text-soft', ok: 'text-ok', attenzione: 'text-warn' }[i.tone]}`} /><div><p>{i.text}</p><Note>{i.why}</Note></div></li>)}</ul>
}
