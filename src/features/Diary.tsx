import { ArrowDown, ArrowUp, BarChart3, Check, ChevronLeft, ChevronRight, Copy, Plus, Save, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { addDays, fmtDay, today } from '../domain/dates'
import { analyse, totalsOf } from '../domain/meals'
import { addItems, copyItems, energy, foodById, fmt, goalOn, itemsOf, mealGroups, mealName, pick, refresh, removeRow, settings, store, totalText, useDayParam, useStore } from '../state'
import { Button, Card, Empty, Field, Form, IconButton, Modal, Note, Page, run, Select, show } from '../ui/kit'
import type { Food, MealItem } from '../validation/schemas'
import { MOODS } from '../validation/schemas'
import { FoodPicker, NutrientTable, Quantity, RecipeQuantity } from './food'
import { Insights, Macros, MacroSplit } from './widgets'

export function DayNav({ day, onChange }: { day: string; onChange: (d: string) => void }) {
  return <div className="flex items-center gap-1"><IconButton label="Giorno precedente" onClick={() => onChange(addDays(day, -1))}><ChevronLeft size={20} /></IconButton>
    <label className="relative inline-flex min-h-11 items-center rounded-xl bg-well px-4 font-medium">{day === today() ? 'Oggi' : day === addDays(today(), -1) ? 'Ieri' : fmtDay(day)}<input type="date" aria-label="Scegli il giorno" value={day} onChange={(e) => e.target.value && onChange(e.target.value)} onClick={(e) => e.currentTarget.showPicker?.()} className="absolute inset-0 cursor-pointer opacity-0" /></label>
    <IconButton label="Giorno successivo" onClick={() => onChange(addDays(day, 1))}><ChevronRight size={20} /></IconButton></div>
}

export const amountText = (i: Pick<MealItem, 'qty' | 'unit'>) => `${show(i.qty)} ${i.unit}`
export function ItemRow({ item, onOpen }: { item: MealItem; onOpen: () => void }) {
  return <li className="flex items-center gap-1 border-t border-line">
    <button type="button" onClick={onOpen} className="flex min-h-14 min-w-0 grow items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-well"><span className="min-w-0"><span className="block truncate">{item.name}</span><span className="block truncate text-sm text-soft">{[item.brand, amountText(item), item.status === 'pianificato' && 'pianificato'].filter(Boolean).join(' · ')}</span></span><span className="num shrink-0 text-sm">{totalText('kcal', totalsOf([item], settings().includeEstimates).kcal)}</span></button>
    {item.status === 'pianificato' && <IconButton label={`Segna ${item.name} come mangiato`} onClick={() => void run(() => store.put('mealItems', { ...refresh(item), status: 'mangiato' }), 'Segnato come mangiato')}><Check size={20} /></IconButton>}
  </li>
}

export function ItemDialog({ item, onClose }: { item: MealItem; onClose: () => void }) {
  const [day, setDay] = useState(item.date)
  const [meal, setMeal] = useState(item.meal)
  const recipe = item.recipeId ? store.get('recipes', item.recipeId) : undefined
  // I valori restano quelli fissati quando è stato registrato, anche se l'alimento è cambiato dopo
  const live = item.foodId ? foodById(item.foodId) : undefined
  const food: Food = { id: item.foodId ?? item.id, updatedAt: 0, name: item.name, brand: item.brand, baseUnit: item.baseUnit === 'ml' ? 'ml' : 'g', n: item.base, portions: live?.portions ?? [], categories: [item.category ?? 'altro'], source: live?.source ?? 'personale', acquiredAt: item.date }
  const save = async (i: Partial<MealItem>) => { await store.put('mealItems', { ...item, ...i, date: day, meal }); onClose() }
  const siblings = itemsOf(store, item.date).filter((i) => i.meal === item.meal)
  const at = siblings.findIndex((i) => i.id === item.id)
  const swap = (d: number) => { const o = siblings[at + d]; if (o) void run(() => store.apply([{ table: 'mealItems', row: { ...item, order: o.order } }, { table: 'mealItems', row: { ...o, order: item.order } }])).then(onClose) }
  const where = <div className="grid grid-cols-2 gap-3"><Select label="Pasto" value={meal} onChange={setMeal} options={mealGroups([item]).map((m) => [m.id, m.name] as const)} /><Field label="Giorno" type="date" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} /></div>
  return <Modal title={item.name} onClose={onClose}>
    <div className="mb-4 flex flex-wrap gap-1">
      <Button onClick={() => void addItems([item], day, meal, item.status).then(onClose)}><Copy size={18} aria-hidden />Duplica</Button>
      <IconButton label="Sposta su" disabled={at <= 0} onClick={() => swap(-1)}><ArrowUp size={20} /></IconButton><IconButton label="Sposta giù" disabled={at < 0 || at === siblings.length - 1} onClick={() => swap(1)}><ArrowDown size={20} /></IconButton>
      <Button kind="danger" className="ml-auto" onClick={() => { void removeRow('mealItems', item.id, item.name); onClose() }}><Trash2 size={18} aria-hidden />Elimina</Button>
    </div>
    {item.baseUnit !== 'porzione' ? <Quantity food={food} initial={item} action="Salva" onDone={(i) => save({ qty: i.qty, unit: i.unit, factor: i.factor })}>{where}</Quantity>
      : recipe ? <RecipeQuantity recipe={recipe} initial={item.qty} action="Salva" onDone={(i) => save({ qty: i.qty, base: item.status === 'mangiato' ? item.base : i.base })}>{where}</RecipeQuantity>
      : <Form submit={(f) => save({ qty: Number(String(f.get('qty')).replace(',', '.')) })}><Field label="Porzioni" name="qty" inputMode="decimal" defaultValue={show(item.qty)} hint="La ricetta originale è stata eliminata: i valori restano quelli registrati." />{where}<Button type="submit" kind="primary">Salva</Button></Form>}
  </Modal>
}

function CopyDialog({ day, meal, onClose }: { day: string; meal?: string; onClose: () => void }) {
  return <Modal title={meal ? `Copia ${mealName(meal)}` : 'Copia la giornata'} onClose={onClose}><Form submit={async (f) => { const to = String(f.get('to')); if (!to) throw new Error('Scegli un giorno.'); if (await copyItems(day, to, to > today() ? 'pianificato' : 'mangiato', meal)) onClose() }}><Field label="Copia nel giorno" name="to" type="date" defaultValue={addDays(day, 1)} hint="Nei giorni futuri gli alimenti vengono pianificati, non segnati come mangiati." /><Button type="submit" kind="primary">Copia</Button></Form></Modal>
}

export default function Diary() {
  const s = useStore()
  const [day, setDay] = useDayParam()
  const [adding, setAdding] = useState<string | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const [copy, setCopy] = useState<{ meal?: string } | null>(null)
  const [saving, setSaving] = useState<string | null>(null)
  const [analysis, setAnalysis] = useState<string | null>(null)
  const items = itemsOf(s, day)
  const eaten = items.filter((i) => i.status === 'mangiato')
  const est = settings().includeEstimates
  const totals = totalsOf(eaten, est)
  const goal = goalOn(day)
  const open = items.find((i) => i.id === openId)
  const note = s.all('notes').find((n) => n.date === day)
  return (
    <Page title="Diario" action={<DayNav day={day} onChange={setDay} />}>
      <Card title={totalText('kcal', totals.kcal)} action={<Button kind="ghost" onClick={() => setCopy({})} disabled={!items.length}><Copy size={18} aria-hidden />Copia giornata</Button>}>
        {goal && <p className="-mt-3 mb-4 text-soft">su un obiettivo di {energy(goal.kcal)}</p>}
        <Macros totals={totals} goal={goal} />
      </Card>
      {mealGroups(items).map((m) => {
        const xs = items.filter((i) => i.meal === m.id)
        return <Card key={m.id} title={m.name} action={<span className="num text-soft">{xs.length ? totalText('kcal', totalsOf(xs, est).kcal) : ''}</span>}>
          {xs.length > 0 && <ul className="mb-2">{xs.map((i) => <ItemRow key={i.id} item={i} onOpen={() => setOpenId(i.id)} />)}</ul>}
          <div className="flex flex-wrap items-center gap-1"><Button onClick={() => setAdding(m.id)} aria-label={`Aggiungi a ${m.name}`}><Plus size={18} aria-hidden />Aggiungi</Button>
            {xs.length > 0 && <span className="ml-auto flex"><IconButton label={`Analizza ${m.name}`} onClick={() => setAnalysis(m.id)}><BarChart3 size={20} /></IconButton><IconButton label={`Copia ${m.name}`} onClick={() => setCopy({ meal: m.id })}><Copy size={20} /></IconButton><IconButton label={`Salva ${m.name} come pasto`} onClick={() => setSaving(m.id)}><Save size={20} /></IconButton></span>}</div>
        </Card>
      })}
      <Card title="Note del giorno">
        <Form key={day + (note?.updatedAt ?? '')} submit={async (f) => { const mood = String(f.get('mood')); await store.put('notes', { id: note?.id, date: day, text: String(f.get('text')), mood: (mood || undefined) as 'ottimo' | undefined, symptoms: String(f.get('symptoms')) || undefined }) }}>
          <label className="text-sm font-medium">Appunti<textarea name="text" rows={2} defaultValue={note?.text} className="field mt-1" /></label>
          <div className="grid gap-3 sm:grid-cols-2"><label className="text-sm font-medium">Umore (facoltativo)<select name="mood" defaultValue={note?.mood ?? ''} className="field mt-1"><option value="">Non indicato</option>{MOODS.map((m) => <option key={m}>{m}</option>)}</select></label><Field label="Sensazioni o sintomi (facoltativo)" name="symptoms" defaultValue={note?.symptoms} /></div>
          <Button type="submit" className="justify-self-start">Salva note</Button>
        </Form>
      </Card>
      {adding && <FoodPicker title={`Aggiungi a ${mealName(adding)}`} onClose={() => setAdding(null)} onAdd={(xs) => addItems(xs, day, adding, day > today() ? 'pianificato' : 'mangiato')} />}
      {open && <ItemDialog key={open.id} item={open} onClose={() => setOpenId(null)} />}
      {copy && <CopyDialog day={day} meal={copy.meal} onClose={() => setCopy(null)} />}
      {saving && <Modal title="Salva come pasto" onClose={() => setSaving(null)}><Form submit={async (f) => { const name = String(f.get('name')).trim(); if (!name) throw new Error('Scrivi un nome.'); await store.put('mealTemplates', { name, items: items.filter((i) => i.meal === saving).map(pick) }); setSaving(null) }}><Field label="Nome" name="name" defaultValue={mealName(saving)} hint="Lo ritrovi in Aggiungi → Ricette e pasti." /><Button type="submit" kind="primary">Salva</Button></Form></Modal>}
      {analysis && (() => { const xs = items.filter((i) => i.meal === analysis); const t = totalsOf(xs, est); return <Modal title={`Analisi di ${mealName(analysis)}`} onClose={() => setAnalysis(null)}><div className="grid gap-5"><MacroSplit totals={t} /><Insights list={analyse(xs, goal, est, false)} />{goal && t.kcal.known > 0 && <Note>Questo pasto è il {fmt((t.kcal.value / goal.kcal) * 100)}% delle calorie obiettivo.</Note>}<NutrientTable items={xs} /></div></Modal> })()}
      {!items.length && <Empty>Nessun alimento registrato in questa giornata.</Empty>}
    </Page>
  )
}
