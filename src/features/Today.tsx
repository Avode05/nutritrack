import { MessageCircle, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { fmtDay, today } from '../domain/dates'
import { hms, progress } from '../domain/fasting'
import { analyse, totalsOf } from '../domain/meals'
import { addItems, coverage, energy, fmt, go, goalOn, history, itemsOf, mealGroups, mealName, profile, settings, toUser, unitName, useStore } from '../state'
import { Bar, Button, Card, Empty, Modal, Note, Page } from '../ui/kit'
import type { WIDGETS } from '../validation/schemas'
import { FoodPicker } from './food'
import { ActivityForm, activityOn, activityText, Water } from './water'
import { DayArc, Insights, Macros } from './widgets'

export function useNow(on = true) {
  const [now, set] = useState(Date.now)
  useEffect(() => { if (!on) return; const t = setInterval(() => set(Date.now()), 1000); return () => clearInterval(t) }, [on])
  return now
}
export function currentMeal(hour = new Date().getHours()) {
  const ms = settings().meals.map((m) => m.id)
  const want = hour < 11 ? 'colazione' : hour >= 12 && hour < 15 ? 'pranzo' : hour >= 19 && hour < 22 ? 'cena' : 'spuntini'
  return ms.includes(want) ? want : ms[0]
}

export default function Today() {
  const s = useStore()
  const day = today()
  const [adding, setAdding] = useState(false)
  const [sport, setSport] = useState(false)
  const est = settings().includeEstimates
  const items = itemsOf(s, day), eaten = items.filter((i) => i.status === 'mangiato')
  const t = totalsOf(eaten, est), goal = goalOn(day)
  const acts = activityOn(day), burned = acts.reduce((a, x) => a + (x.kcal ?? 0), 0)
  const budget = goal ? goal.kcal + (settings().addActivity ? burned : 0) : 0
  const planned = items.length - eaten.length
  const weights = history(s, 'Peso'), w = weights.at(-1), before = weights.at(-2)
  const fast = s.all('fastingSessions').find((f) => !f.end)
  const now = useNow(!!fast)
  const steps = acts.reduce((a, x) => a + (x.steps ?? 0), 0)

  const views: Record<(typeof WIDGETS)[number], React.ReactNode> = {
    calorie: <Card key="calorie" className="sm:row-span-2">
      {goal ? <><DayArc goal={budget} eaten={t.kcal.value} meals={mealGroups(eaten).map((m) => ({ id: m.id, kcal: totalsOf(eaten.filter((i) => i.meal === m.id), est).kcal.value }))} />
        <dl className="num mt-4 grid grid-cols-2 gap-2 text-center"><div><dt className="text-sm text-soft">Consumate</dt><dd className="text-lg font-semibold">{energy(t.kcal.value)}</dd></div><div><dt className="text-sm text-soft">Obiettivo</dt><dd className="text-lg font-semibold">{energy(budget)}</dd></div></dl>
        <ul className="mt-4 grid gap-1 text-sm">{mealGroups(eaten).map((m) => { const x = eaten.filter((i) => i.meal === m.id); return x.length > 0 && <li key={m.id} className="flex justify-between gap-2"><span className="text-soft">{mealName(m.id)}</span><span className="num">{energy(totalsOf(x, est).kcal.value)}</span></li> })}</ul>
        {settings().addActivity && burned > 0 && <Note>L’obiettivo comprende {energy(burned)} di attività, come hai scelto nelle preferenze.</Note>}
        {coverage(t.kcal) && <Note>{coverage(t.kcal)}: il totale reale è più alto.</Note>}
        {planned > 0 && <Note>{planned} alimenti pianificati non sono ancora contati. <a className="underline" href="#/diario">Aprili nel diario</a></Note>}</>
        : <Empty action={<Button kind="primary" onClick={() => go('profilo')}>Imposta profilo e obiettivi</Button>}>Bastano altezza, peso e attività per calcolare un punto di partenza. Puoi anche scrivere obiettivi tuoi.</Empty>}
    </Card>,
    macro: <Card key="macro" title="Macronutrienti"><Macros totals={t} goal={goal} /></Card>,
    acqua: <Card key="acqua" title="Acqua"><Water day={day} /></Card>,
    digiuno: <Card key="digiuno" title="Digiuno" action={<Button kind="ghost" onClick={() => go('digiuno')}>Apri</Button>}>{fast ? (() => { const p = progress(fast, now); return <div className="grid gap-3"><p className="num text-2xl font-semibold">{hms(p.elapsed)}</p><Bar label="Digiuno" value={p.ratio} goal={1} /><Note>{p.done ? 'Durata raggiunta' : `Restano ${hms(p.remaining)}`} · programma {fast.program}</Note></div> })() : <p className="text-soft">Nessun digiuno in corso.</p>}</Card>,
    attivita: <Card key="attivita" title="Attività" action={<Button kind="ghost" onClick={() => setSport(true)}><Plus size={18} aria-hidden />Aggiungi</Button>}>{acts.length ? <><p className="num text-2xl font-semibold">{steps ? `${fmt(steps)} passi` : `${fmt(acts.reduce((a, x) => a + x.minutes, 0))} min`}</p><ul className="mt-2 text-sm text-soft">{acts.map((a) => <li key={a.id}>{a.name ?? a.type}: {activityText(a)}</li>)}</ul></> : <p className="text-soft">Nessuna attività oggi.</p>}</Card>,
    peso: <Card key="peso" title="Peso" action={<Button kind="ghost" onClick={() => go('progressi?t=corpo')}>Registra</Button>}>{w ? <><p className="num text-2xl font-semibold">{fmt(toUser(w.value, 'kg'), 1)} {unitName('kg')}</p><Note>{fmtDay(w.date)}{before && ` · ${w.value - before.value > 0 ? '+' : ''}${fmt(toUser(w.value - before.value, 'kg'), 1)} dalla misura precedente`}{profile()?.targetWeight && ` · obiettivo ${fmt(toUser(profile()!.targetWeight!, 'kg'), 1)}`}</Note></> : <p className="text-soft">Non hai ancora registrato il peso.</p>}</Card>,
    analisi: <Card key="analisi" title="Analisi di oggi"><Insights list={analyse(eaten, goal, est, true)} /></Card>,
  }
  return (
    <Page title={new Date().toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, (c) => c.toUpperCase())} action={<div className="flex gap-2"><Button onClick={() => go('assistente')}><MessageCircle size={18} aria-hidden />Chiedi</Button><Button kind="primary" onClick={() => setAdding(true)}><Plus size={18} aria-hidden />Aggiungi</Button></div>}>
      <div className="grid gap-4 sm:grid-cols-2">{settings().widgets.map((x) => views[x])}</div>
      {adding && <FoodPicker title={`Aggiungi a ${mealName(currentMeal())}`} onClose={() => setAdding(false)} onAdd={(xs) => addItems(xs, day, currentMeal(), 'mangiato')} />}
      {sport && <Modal title="Nuova attività" onClose={() => setSport(false)}><ActivityForm day={day} onDone={() => setSport(false)} /></Modal>}
    </Page>
  )
}
