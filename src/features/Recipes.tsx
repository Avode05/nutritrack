import { ArrowLeft, ArrowRight, Clock, Copy, Pencil, Play, Plus, Star, Trash2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { today } from '../domain/dates'
import { recipeBase, recipeItem } from '../domain/meals'
import { shrink } from '../services/files'
import { addItems, energy, fmt, go, nutrientText, pick, removeRow, settings, store, useStore } from '../state'
import { Button, Card, Confirm, Empty, Field, Form, IconButton, Modal, need, Note, Page, run, Select, show } from '../ui/kit'
import { RECIPE_TAGS, type Item, type Recipe } from '../validation/schemas'
import { FoodPicker, NutrientTable, RecipeQuantity } from './food'
import { Photo } from './photo'
import { currentMeal } from './Today'
import { amountText } from './Diary'

export default function Recipes() {
  const s = useStore()
  const [q, setQ] = useState('')
  const [tag, setTag] = useState('')
  const [time, setTime] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const [edit, setEdit] = useState<Recipe | 'new' | null>(null)
  const all = s.all('recipes')
  const list = all.filter((r) => (!q || `${r.name} ${r.items.map((i) => i.name).join(' ')}`.toLowerCase().includes(q.toLowerCase())) && (!tag || (tag === 'fav' ? r.fav : r.tags.includes(tag as 'Pranzo'))) && (!time || r.minutes <= Number(time)))
    .sort((a, b) => Number(!!b.fav) - Number(!!a.fav) || a.name.localeCompare(b.name, 'it'))
  const open = openId ? s.get('recipes', openId) : undefined
  return (
    <Page title="Ricette" action={<Button kind="primary" onClick={() => setEdit('new')}><Plus size={18} aria-hidden />Nuova ricetta</Button>}>
      <Card><div className="grid gap-3 sm:grid-cols-3"><Field label="Cerca nome o ingrediente" type="search" value={q} onChange={(e) => setQ(e.target.value)} />
        <Select label="Tipo" value={tag} onChange={setTag} options={[['', 'Tutte'], ['fav', 'Preferite'], ...RECIPE_TAGS.map((t) => [t, t] as const)]} />
        <Select label="Tempo" value={time} onChange={setTime} options={[['', 'Qualsiasi'], ['10', 'Entro 10 minuti'], ['20', 'Entro 20 minuti'], ['30', 'Entro 30 minuti'], ['60', 'Entro un’ora']]} /></div></Card>
      {list.length ? <ul className="grid gap-4 sm:grid-cols-2">{list.map((r) => { const b = recipeBase(r); return (
        <li key={r.id} className="glass relative overflow-hidden rounded-3xl">
          <button type="button" onClick={() => setOpenId(r.id)} className="block h-full w-full text-left hover:bg-well">
            {r.photoId && <Photo id={r.photoId} alt="" className="h-36 w-full object-cover" />}
            <span className="block p-4 pr-14"><span className="block text-lg font-semibold">{r.name}</span><span className="mt-1 flex flex-wrap gap-x-3 text-sm text-soft"><span className="inline-flex items-center gap-1"><Clock size={14} aria-hidden />{fmt(r.minutes)} min</span><span className="num">{b.kcal ? `${energy(b.kcal[0])} a porzione` : 'calorie ignote'}</span>{b.protein && <span className="num">{nutrientText('protein', b.protein[0])} proteine</span>}</span><span className="mt-2 block text-sm text-soft">{r.tags.join(' · ')}</span></span>
          </button>
          <IconButton label={r.fav ? `Togli ${r.name} dalle preferite` : `Aggiungi ${r.name} alle preferite`} aria-pressed={!!r.fav} className="!absolute right-2 top-2 bg-card" onClick={() => void run(() => store.put('recipes', { ...r, fav: !r.fav }))}><Star size={20} className={r.fav ? 'fill-carbs text-carbs' : ''} /></IconButton>
        </li>) })}</ul>
        : <Empty action={<Button onClick={() => setEdit('new')}>Crea una ricetta</Button>}>{all.length ? 'Nessuna ricetta con questi filtri.' : 'Non hai ancora ricette.'}</Empty>}
      {open && !edit && <Detail recipe={open} onClose={() => setOpenId(null)} onEdit={() => setEdit(open)} onOpen={setOpenId} />}
      {edit && <Modal wide title={edit === 'new' ? 'Nuova ricetta' : 'Modifica ricetta'} onClose={() => setEdit(null)}><Editor recipe={edit === 'new' ? undefined : edit} onDone={(id) => { setEdit(null); setOpenId(id) }} /></Modal>}
    </Page>
  )
}

function Detail({ recipe: r, onClose, onEdit, onOpen }: { recipe: Recipe; onClose: () => void; onEdit: () => void; onOpen: (id: string) => void }) {
  const [servings, setServings] = useState(r.servings)
  const [step, setStep] = useState<number | null>(null)
  const [adding, setAdding] = useState(false)
  const [del, setDel] = useState(false)
  const [meal, setMeal] = useState(currentMeal())
  const [day, setDay] = useState(today())
  // Tiene acceso lo schermo mentre si cucina, dove il browser lo permette
  useEffect(() => { if (step === null) return; let lock: WakeLockSentinel | undefined, off = false; navigator.wakeLock?.request('screen').then((l) => { if (off) void l.release(); else lock = l }, () => undefined); return () => { off = true; void lock?.release() } }, [step === null]) // oxlint-disable-line react-hooks/exhaustive-deps
  if (step !== null) return <Modal title={r.name} onClose={() => setStep(null)}><p className="text-soft">Passo {step + 1} di {r.steps.length}</p><p className="my-6 text-2xl leading-relaxed" aria-live="polite">{r.steps[step]}</p>
    <div className="flex justify-between gap-2"><Button disabled={!step} onClick={() => setStep(step - 1)}><ArrowLeft size={18} aria-hidden />Indietro</Button>{step < r.steps.length - 1 ? <Button kind="primary" onClick={() => setStep(step + 1)}>Avanti<ArrowRight size={18} aria-hidden /></Button> : <Button kind="primary" onClick={() => { setStep(null); setAdding(true) }}>Fatto, aggiungi al diario</Button>}</div></Modal>
  if (adding) return <Modal title={`Aggiungi ${r.name}`} onClose={() => setAdding(false)}><RecipeQuantity recipe={r} action="Aggiungi" onDone={async (i) => { await addItems([i], day, meal, day > today() ? 'pianificato' : 'mangiato'); onClose(); go(`diario?d=${day}`) }}><div className="grid grid-cols-2 gap-3"><Select label="Pasto" value={meal} onChange={setMeal} options={settings().meals.map((m) => [m.id, m.name] as const)} /><Field label="Giorno" type="date" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} /></div></RecipeQuantity></Modal>
  return <Modal wide title={r.name} onClose={onClose}><div className="grid gap-5">
    {r.photoId && <Photo id={r.photoId} alt={r.name} className="max-h-72 w-full rounded-2xl object-cover" />}
    <p className="text-soft">{fmt(r.minutes)} min · {r.tags.join(' · ')}</p>
    <div className="flex flex-wrap gap-2"><Button kind="primary" onClick={() => setAdding(true)}><Plus size={18} aria-hidden />Aggiungi al diario</Button>{r.steps.length > 0 && <Button onClick={() => setStep(0)}><Play size={18} aria-hidden />Cucina passo passo</Button>}<Button onClick={onEdit}><Pencil size={18} aria-hidden />Modifica</Button><Button onClick={async () => { const id = await run(() => store.put('recipes', { ...r, id: undefined, name: `${r.name} (copia)`, photoId: undefined, fav: false }), 'Ricetta duplicata'); if (id) onOpen(id) }}><Copy size={18} aria-hidden />Duplica</Button>
      <Button kind="danger" onClick={() => { if (r.photoId) setDel(true); else { void removeRow('recipes', r.id, r.name); onClose() } }}><Trash2 size={18} aria-hidden />Elimina</Button></div>
    <div className="grid gap-5 sm:grid-cols-2">
      <div><div className="mb-2 flex items-center justify-between"><h3 className="font-semibold">Ingredienti</h3><div className="flex items-center"><IconButton label="Meno porzioni" disabled={servings <= 1} onClick={() => setServings(Math.max(1, servings - 1))}>−</IconButton><span className="num">{show(servings)} porz.</span><IconButton label="Più porzioni" onClick={() => setServings(servings + 1)}>+</IconButton></div></div>
        <ul>{r.items.map((i, n) => <li key={n} className="flex justify-between gap-3 border-t border-line py-2"><span>{i.name}</span><span className="num shrink-0 text-soft">{amountText({ qty: Math.round(i.qty * (servings / r.servings) * 10) / 10, unit: i.unit })}</span></li>)}</ul></div>
      <div><h3 className="mb-2 font-semibold">Preparazione</h3>{r.steps.length ? <ol className="grid list-decimal gap-2 pl-5">{r.steps.map((x, n) => <li key={n}>{x}</li>)}</ol> : <Note>Nessun passaggio scritto.</Note>}</div>
    </div>
    {del && <Confirm title="Eliminare ricetta e foto?" action="Elimina" onClose={() => setDel(false)} onConfirm={() => { void run(() => store.apply([{ table: 'recipes', remove: r.id }, { table: 'photoInfo', remove: r.photoId! }]), 'Ricetta eliminata'); onClose() }}>La foto viene cancellata insieme alla ricetta e non si può annullare.</Confirm>}
    <NutrientTable title="Valori per porzione" items={[recipeItem(r, 1)]} />
    <Note>Calcolati sommando gli ingredienti così come pesati. La cottura può ridurre alcune vitamine: qui non è considerata. Se un dato manca anche per un solo ingrediente, il totale è indicato con “—”.</Note>
  </div></Modal>
}

function Editor({ recipe: r, onDone }: { recipe?: Recipe; onDone: (id: string) => void }) {
  const [items, setItems] = useState<Item[]>(r?.items ?? [])
  const [tags, setTags] = useState<Recipe['tags']>(r?.tags ?? [])
  const [photo, setPhoto] = useState<string | undefined>(r?.photoId)
  const [adding, setAdding] = useState(false)
  return <><Form submit={async (f) => {
    const name = String(f.get('name')).trim()
    if (!name) throw new Error('Scrivi il nome della ricetta.')
    if (!items.length) throw new Error('Aggiungi almeno un ingrediente.')
    const file = f.get('photo') as File
    const photoId = file?.size ? await store.addPhoto({ date: today(), kind: 'ricetta' }, await shrink(file)) : photo
    const id = await store.put('recipes', { id: r?.id, name, items: items.map(pick), tags, fav: r?.fav, photoId, minutes: need(f, 'minutes', 'Tempo', 0, 2880), servings: need(f, 'servings', 'Porzioni', 1, 100), steps: String(f.get('steps')).split('\n').map((x) => x.trim()).filter(Boolean) })
    if (r?.photoId && r.photoId !== photoId) await store.remove('photoInfo', r.photoId)
    onDone(id)
  }}>
    <Field label="Nome" name="name" defaultValue={r?.name} />
    <div className="grid grid-cols-2 gap-3"><Field label="Porzioni" name="servings" inputMode="decimal" defaultValue={show(r?.servings ?? 2)} /><Field label="Tempo (minuti)" name="minutes" inputMode="numeric" defaultValue={show(r?.minutes ?? 20)} /></div>
    <div><h3 className="mb-1 font-medium">Ingredienti</h3>{items.length ? <ul>{items.map((i, n) => <li key={n} className="flex items-center gap-2 border-t border-line py-1"><span className="min-w-0 grow truncate">{i.name}</span>
      <input aria-label={`Quantità di ${i.name}`} inputMode="decimal" defaultValue={show(i.qty)} onChange={(e) => { const v = Number(e.target.value.replace(',', '.')); if (v > 0) setItems((xs) => xs.map((x, m) => (m === n ? { ...x, qty: v } : x))) }} className="field !w-20 text-right" /><span className="w-14 truncate text-sm text-soft">{i.unit}</span><IconButton label={`Togli ${i.name}`} onClick={() => setItems(items.filter((_, m) => m !== n))}><X size={18} /></IconButton></li>)}</ul> : <Note>Nessun ingrediente.</Note>}
      <Button className="mt-2" onClick={() => setAdding(true)}><Plus size={18} aria-hidden />Ingrediente</Button></div>
    <label className="text-sm font-medium">Preparazione (un passaggio per riga)<textarea name="steps" rows={5} defaultValue={r?.steps.join('\n')} className="field mt-1" /></label>
    <fieldset><legend className="mb-1 text-sm font-medium">Tipo</legend><div className="flex flex-wrap gap-2">{RECIPE_TAGS.map((t) => <Button key={t} aria-pressed={tags.includes(t)} kind={tags.includes(t) ? 'primary' : 'soft'} onClick={() => setTags(tags.includes(t) ? tags.filter((x) => x !== t) : [...tags, t])}>{t}</Button>)}</div></fieldset>
    <label className="text-sm font-medium">Foto (facoltativa, resta cifrata qui)<input type="file" name="photo" accept="image/*" className="field mt-1" /></label>
    {photo && <Button kind="ghost" className="justify-self-start" onClick={() => setPhoto(undefined)}>Togli la foto attuale</Button>}
    <Button type="submit" kind="primary">Salva ricetta</Button>
  </Form>
    {adding && <FoodPicker title="Aggiungi ingrediente" recipes={false} onClose={() => setAdding(false)} onAdd={async (xs) => setItems([...items, ...xs])} />}</>
}
