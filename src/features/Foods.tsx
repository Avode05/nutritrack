import { Barcode, Plus } from 'lucide-react'
import { useState } from 'react'
import { today } from '../domain/dates'
import { isGeneric, searchFoods } from '../services/catalog'
import { addItems, allFoods, go, removeRow, settings, useData } from '../state'
import { Button, Card, Empty, Field, Modal, Page, Select, Tabs } from '../ui/kit'
import type { Food } from '../validation/schemas'
import { FoodDetail, FoodForm, FoodPicker, FoodRow, Quantity } from './food'
import { currentMeal } from './Today'

const FILTERS = [['tutti', 'Tutti'], ['preferiti', 'Preferiti'], ['personale', 'Personali'], ['off', 'Commerciali'], ['generici', 'Generici']] as const
export default function Foods() {
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>('tutti')
  const [cat, setCat] = useState('')
  const [max, setMax] = useState(50)
  const [open, setOpen] = useState<Food | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'use'>('view')
  const [creating, setCreating] = useState(false)
  const [find, setFind] = useState(false)
  const [meal, setMeal] = useState(currentMeal())
  const all = useData(allFoods, [])
  const pool = all.filter((f) => filter === 'tutti' || (filter === 'preferiti' ? f.fav : filter === 'generici' ? isGeneric(f) : f.source === filter))
  const cats = [...new Set(pool.map((f) => f.categories[0]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'it'))
  const list = searchFoods(cat ? pool.filter((f) => f.categories[0] === cat) : pool, q)
  const close = () => { setOpen(null); setMode('view') }
  return (
    <Page title="Alimenti" action={<div className="flex gap-2"><Button onClick={() => setFind(true)}><Barcode size={18} aria-hidden />Online e codice</Button><Button kind="primary" onClick={() => setCreating(true)}><Plus size={18} aria-hidden />Nuovo</Button></div>}>
      <Card><div className="grid gap-4">
        <Tabs label="Filtro" tabs={FILTERS} value={filter} onChange={(v) => { setFilter(v); setCat(''); setMax(50) }} />
        <div className="grid gap-3 sm:grid-cols-2"><Field label="Cerca per nome, marca o codice" type="search" value={q} onChange={(e) => { setQ(e.target.value); setMax(50) }} /><Select label="Categoria" value={cat} onChange={setCat} options={[['', 'Tutte'], ...cats.map((c) => [c, c] as const)]} /></div>
        <p className="text-sm text-soft" role="status">{list.length} alimenti</p>
        {list.length ? <ul>{list.slice(0, max).map((f) => <FoodRow key={f.id} food={f} onPick={() => setOpen(f)} />)}</ul> : <Empty action={<Button onClick={() => setFind(true)}>Cerca online</Button>}>Nessun alimento con questi filtri.</Empty>}
        {list.length > max && <Button onClick={() => setMax(max + 100)}>Mostra altri</Button>}
      </div></Card>
      {open && <Modal title={open.name} onClose={close}>
        {mode === 'edit' ? <FoodForm food={open} onDone={close} />
          : mode === 'use' ? <Quantity food={open} action="Aggiungi al diario di oggi" onDone={async (i) => { await addItems([i], today(), meal, 'mangiato'); close(); go('diario') }}><Select label="Pasto" value={meal} onChange={setMeal} options={settings().meals.map((m) => [m.id, m.name] as const)} /></Quantity>
          : <><Button kind="primary" className="mb-4 w-full" onClick={() => setMode('use')}><Plus size={18} aria-hidden />Aggiungi al diario</Button><FoodDetail food={open} onEdit={() => setMode('edit')} onDelete={!isGeneric(open) ? () => { void removeRow('foods', open.id, open.name); close() } : undefined} /></>}
      </Modal>}
      {creating && <Modal title="Nuovo alimento" onClose={() => setCreating(false)}><FoodForm onDone={(f) => { setCreating(false); setOpen(f) }} /></Modal>}
      {find && <FoodPicker title="Aggiungi al diario di oggi" recipes={false} onClose={() => setFind(false)} onAdd={(xs) => addItems(xs, today(), currentMeal(), 'mangiato')} />}
    </Page>
  )
}
