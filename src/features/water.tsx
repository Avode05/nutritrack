import { Minus, Plus } from 'lucide-react'
import { activityKcal, MET } from '../domain/energy'
import { ACTIVITY_TYPES } from '../validation/schemas'
import { fmt, goalOn, lastWeight, settings, store, useStore } from '../state'
import { Bar, Button, Field, Form, IconButton, need, Note, optional, run, Select } from '../ui/kit'
import { useState } from 'react'

export const waterOn = (day: string) => store.all('waterEntries').filter((w) => w.date === day).reduce((a, w) => a + w.ml, 0)
export function Water({ day }: { day: string }) {
  const s = useStore()
  const step = settings().waterStep, total = waterOn(day), goal = goalOn(day)?.water ?? 2000
  const last = s.all('waterEntries').filter((w) => w.date === day).sort((a, b) => a.updatedAt - b.updatedAt).at(-1)
  return <div className="grid gap-3">
    <p className="num text-2xl font-semibold">{fmt(total)} <span className="text-base font-normal text-soft">/ {fmt(goal)} ml</span></p>
    <Bar label="Acqua" value={total} goal={goal} color="var(--protein)" />
    <div className="flex flex-wrap items-center gap-2">{[step, step * 2].map((ml) => <Button key={ml} onClick={() => void run(() => store.put('waterEntries', { date: day, ml }))}><Plus size={18} aria-hidden />{ml} ml</Button>)}<IconButton label="Togli l’ultima registrazione d’acqua" disabled={!last} onClick={() => last && void run(() => store.remove('waterEntries', last.id))}><Minus size={20} /></IconButton></div>
  </div>
}
export const activityOn = (day: string) => store.all('activities').filter((a) => a.date === day)
export const activityText = (a: ReturnType<typeof activityOn>[number]) => [a.steps && `${fmt(a.steps)} passi`, a.minutes && `${fmt(a.minutes)} min`, a.kcal !== undefined && `${a.estimated ? '≈ ' : ''}${fmt(a.kcal)} kcal`].filter(Boolean).join(' · ')

export function ActivityForm({ day, onDone }: { day: string; onDone: () => void }) {
  const [type, setType] = useState<string>('Passi')
  const [min, setMin] = useState('')
  const kg = lastWeight()
  const guess = kg && Number(min) > 0 ? activityKcal(type, Number(min), kg) : undefined
  return <Form submit={async (f) => {
    const minutes = type === 'Passi' ? (optional(f, 'minutes', 'Durata', 1440) ?? 0) : need(f, 'minutes', 'Durata', 1, 1440)
    const steps = type === 'Passi' ? need(f, 'steps', 'Passi', 1, 200000) : undefined
    const kcal = optional(f, 'kcal', 'Calorie', 20000)
    await store.put('activities', { date: String(f.get('date')) || day, type: type as 'Passi', name: String(f.get('name') ?? '').trim() || undefined, minutes, steps, kcal: kcal ?? guess, estimated: kcal === undefined && guess !== undefined })
    onDone()
  }}>
    <Select label="Tipo" value={type} onChange={setType} options={ACTIVITY_TYPES.map((t) => [t, t] as const)} />
    {type === 'Altro' && <Field label="Nome" name="name" />}
    <div className="grid grid-cols-2 gap-3">{type === 'Passi' && <Field label="Passi" name="steps" inputMode="numeric" />}<Field label={`Durata (min)${type === 'Passi' ? ' facoltativa' : ''}`} name="minutes" inputMode="numeric" value={min} onChange={(e) => setMin(e.target.value)} /><Field label="Calorie (facoltative)" name="kcal" inputMode="decimal" placeholder={guess ? `stima ${guess}` : ''} /><Field label="Giorno" name="date" type="date" defaultValue={day} /></div>
    {MET[type] && <Note>{kg ? `Se lasci vuote le calorie, la stima usa il peso (${fmt(kg, 1)} kg) e ${fmt(MET[type].met, 1)} MET: ${MET[type].what}, Compendium 2024. Il consumo a riposo è già tolto. L’errore può essere ampio.` : 'Registra il peso per ottenere una stima delle calorie.'}</Note>}
    <Button type="submit" kind="primary">Salva attività</Button>
  </Form>
}
