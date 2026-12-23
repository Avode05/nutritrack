import { ChevronLeft, ChevronRight, Copy, Plus, ShoppingCart, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { addDays, fmtDay, monday, range, today } from '../domain/dates'
import { groceries, totalsOf } from '../domain/meals'
import { addItems, copyItems, energy, fmt, goalOn, itemsOf, mealGroups, mealName, settings, store, totalText, useStore } from '../state'
import { Bar, Button, Card, Empty, Field, Form, IconButton, Modal, Note, optional, Page, run, Select, Tabs } from '../ui/kit'
import { FoodPicker } from './food'
import { ItemDialog, ItemRow } from './Diary'

export default function Plan() {
  const s = useStore()
  const [tab, setTab] = useState<'settimana' | 'spesa'>('settimana')
  const [start, setStart] = useState(monday(today()))
  const [add, setAdd] = useState<{ day: string; meal: string } | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const [dup, setDup] = useState<string | null>(null)
  const days = range(start, addDays(start, 6))
  const est = settings().includeEstimates
  const open = openId ? s.get('mealItems', openId) : undefined
  return (
    <Page title="Pianificazione" action={<Tabs label="Vista" tabs={[['settimana', 'Settimana'], ['spesa', 'Lista della spesa']]} value={tab} onChange={setTab} />}>
      {tab === 'spesa' ? <Groceries /> : <>
        <div className="flex items-center justify-between"><IconButton label="Settimana precedente" onClick={() => setStart(addDays(start, -7))}><ChevronLeft size={20} /></IconButton><p className="font-medium">{fmtDay(start, { day: 'numeric', month: 'long' })} – {fmtDay(days[6], { day: 'numeric', month: 'long' })}</p><IconButton label="Settimana successiva" onClick={() => setStart(addDays(start, 7))}><ChevronRight size={20} /></IconButton></div>
        <div className="grid items-start gap-4 lg:grid-cols-2">{days.map((d) => {
          const items = itemsOf(s, d), t = totalsOf(items, est), g = goalOn(d)
          return <Card key={d} title={<span className={d === today() ? 'text-brand' : ''}>{fmtDay(d, { weekday: 'long', day: 'numeric', month: 'short' })}{d === today() && ' · oggi'}</span>} action={<IconButton label={`Duplica ${fmtDay(d)}`} disabled={!items.length} onClick={() => setDup(d)}><Copy size={18} /></IconButton>}>
            {items.length > 0 && <div className="mb-3 grid gap-1"><Bar label="Calorie previste" value={t.kcal.value} goal={g?.kcal ?? t.kcal.value} /><p className="num text-sm text-soft">Previste {totalText('kcal', t.kcal)}{g && ` su ${energy(g.kcal)}`} · C {totalText('carbs', t.carbs)} · P {totalText('protein', t.protein)} · G {totalText('fat', t.fat)}</p></div>}
            {mealGroups(items).map((m) => { const xs = items.filter((i) => i.meal === m.id); return <div key={m.id} className="mb-1"><div className="flex items-center justify-between"><h3 className="text-sm font-semibold text-soft">{m.name}</h3><IconButton label={`Aggiungi a ${m.name}, ${fmtDay(d)}`} onClick={() => setAdd({ day: d, meal: m.id })}><Plus size={18} /></IconButton></div>{xs.length > 0 && <ul>{xs.map((i) => <ItemRow key={i.id} item={i} onOpen={() => setOpenId(i.id)} />)}</ul>}</div> })}
          </Card>
        })}</div>
        <Note>Per spostare un alimento, aprilo e cambia pasto o giorno. Gli alimenti pianificati contano nei totali del diario solo quando li segni come mangiati.</Note>
      </>}
      {add && <FoodPicker title={`${mealName(add.meal)}, ${fmtDay(add.day)}`} onClose={() => setAdd(null)} onAdd={(xs) => addItems(xs, add.day, add.meal, add.day < today() ? 'mangiato' : 'pianificato')} />}
      {open && <ItemDialog key={open.id} item={open} onClose={() => setOpenId(null)} />}
      {dup && <Modal title={`Duplica ${fmtDay(dup)}`} onClose={() => setDup(null)}><Form submit={async (f) => { const to = String(f.get('to')); if (!to) throw new Error('Scegli un giorno.'); if (await copyItems(dup, to, 'pianificato')) setDup(null) }}><Field label="Nel giorno" name="to" type="date" defaultValue={addDays(dup, 1)} hint="Gli alimenti si aggiungono a quelli già presenti." /><Button type="submit" kind="primary">Duplica</Button></Form></Modal>}
    </Page>
  )
}

function Groceries() {
  const s = useStore()
  const lists = s.all('groceryLists').sort((a, b) => b.from.localeCompare(a.from) || b.updatedAt - a.updatedAt)
  const [id, setId] = useState('')
  const list = lists.find((l) => l.id === id) ?? lists[0]
  const set = (items: NonNullable<typeof list>['items']) => list && void run(() => store.put('groceryLists', { ...list, items }))
  return <div className="grid items-start gap-4 lg:grid-cols-[1fr_2fr]">
    <Card title="Crea dal piano"><Form submit={async (f) => {
      const from = String(f.get('from')), to = String(f.get('to'))
      if (!from || !to || from > to) throw new Error('Controlla le date: la fine deve seguire l’inizio.')
      const items = s.all('mealItems').filter((i) => i.status === 'pianificato' && i.date >= from && i.date <= to)
      if (!items.length) throw new Error('Non ci sono alimenti pianificati in questi giorni.')
      const old = lists.find((l) => l.from === from && l.to === to)
      const fresh = groceries(items, (x) => s.get('recipes', x))
      // Rigenerando la lista restano le spunte e le voci scritte a mano
      const merged = [...fresh.map((x) => ({ ...x, done: old?.items.find((o) => o.key === x.key)?.done ?? false })), ...(old?.items.filter((o) => o.key.startsWith('mano:')) ?? [])]
      setId(await store.put('groceryLists', { id: old?.id, from, to, items: merged }))
    }}><Field label="Dal" name="from" type="date" defaultValue={today()} /><Field label="Al" name="to" type="date" defaultValue={addDays(today(), 6)} /><Button type="submit" kind="primary"><ShoppingCart size={18} aria-hidden />Crea o aggiorna</Button></Form></Card>
    <Card title="Lista" action={list && <IconButton label="Elimina la lista" onClick={() => void run(() => store.remove('groceryLists', list.id), 'Lista eliminata')}><Trash2 size={18} /></IconButton>}>
      {list ? <div className="grid gap-4">
        {lists.length > 1 && <Select label="Periodo" value={list.id} onChange={setId} options={lists.map((l) => [l.id, `${fmtDay(l.from)} – ${fmtDay(l.to)}`] as const)} />}
        <p className="text-sm text-soft">{list.items.filter((i) => i.done).length} di {list.items.length} presi</p>
        {[...new Set(list.items.map((i) => i.category))].map((c) => <div key={c}><h3 className="text-sm font-semibold text-soft first-letter:uppercase">{c}</h3><ul>{list.items.filter((i) => i.category === c).map((i) => <li key={i.key} className="flex items-center border-t border-line"><label className="flex min-h-12 grow cursor-pointer items-center gap-3"><input type="checkbox" className="size-5 accent-brand" checked={i.done} onChange={() => set(list.items.map((x) => (x.key === i.key ? { ...x, done: !x.done } : x)))} /><span className={`grow ${i.done ? 'text-soft line-through' : ''}`}>{i.name}</span><span className="num text-sm text-soft">{i.amount !== undefined && `${fmt(i.amount)} ${i.unit}`}</span></label><IconButton label={`Togli ${i.name}`} onClick={() => set(list.items.filter((x) => x.key !== i.key))}><Trash2 size={16} /></IconButton></li>)}</ul></div>)}
        <Form key={list.items.length} className="grid grid-cols-[1fr_5rem_auto] items-end gap-2" submit={(f) => { const name = String(f.get('name')).trim(); if (!name) throw new Error('Scrivi cosa aggiungere.'); set([...list.items, { key: `mano:${crypto.randomUUID()}`, name, amount: optional(f, 'amount', 'Quantità'), unit: '', category: 'altro', done: false }]) }}><Field label="Aggiungi voce" name="name" /><Field label="Quantità" name="amount" inputMode="decimal" /><Button type="submit">Aggiungi</Button></Form>
      </div> : <Empty>Pianifica qualche pasto, poi crea la lista: gli ingredienti uguali vengono sommati.</Empty>}
    </Card>
  </div>
}
