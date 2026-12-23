import { Camera, Plus, Search, Star, Trash2, Utensils } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { today } from '../domain/dates'
import { recipeItem, totalsOf } from '../domain/meals'
import { completeness, KEYS, MACRO_KEYS, MICRO_KEYS, NUTRIENTS, type NutrientKey, type Nutrients, type Source } from '../domain/nutrients'
import { isGeneric, searchFoods } from '../services/catalog'
import { fetchProduct, OFF_URL, searchProducts, type Hit } from '../services/off'
import { allFoods, energy, fmt, foodById, nutrientText, saveFood, settings, store, totalText, useData, useStore } from '../state'
import { Busy, Button, Empty, Field, Form, IconButton, messageOf, Modal, need, Note, num, optional, run, Select, show, Tabs, toast } from '../ui/kit'
import type { Food, Item, Recipe } from '../validation/schemas'

export const SOURCE_LABEL: Record<Source, string> = { etichetta: 'etichetta', tabella: 'tabella Ciqual', cofid: 'tabella CoFID', usda: 'tabella USDA', misto: 'più fonti', utente: 'inserito da te', stimato: 'stimato', tracce: 'tracce', sconosciuta: 'fonte non indicata' }
const ORIGIN = { off: 'Commerciale · Open Food Facts', ciqual: 'Generico · Ciqual 2025', cofid: 'Generico · CoFID 2021', usda: 'Generico · USDA SR Legacy 2018', personale: 'Personale' }

export const COFID_URL = 'https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid'
export const USDA_URL = 'https://fdc.nal.usda.gov/'

export function Attribution({ source }: { source: Food['source'] }) {
  return source === 'off' ? <Note>Dati © contributori di <a className="underline" href={OFF_URL} target="_blank" rel="noreferrer">Open Food Facts</a>, licenza <a className="underline" href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noreferrer">ODbL</a>. Chiunque può modificarli: confronta con l’etichetta.</Note>
    : source === 'ciqual' ? <Note>Fonte: <a className="underline" href="https://ciqual.anses.fr/" target="_blank" rel="noreferrer">Anses, tabella Ciqual 2025</a> (CC BY 4.0). Valori medi francesi; nome italiano tradotto per l’app. I valori segnati CoFID o USDA vengono da un alimento equivalente di quelle tabelle.</Note>
    : source === 'cofid' ? <Note>Fonte: <a className="underline" href={COFID_URL} target="_blank" rel="noreferrer">CoFID 2021, Public Health England</a> (<a className="underline" href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/" target="_blank" rel="noreferrer">Open Government Licence v3.0</a>). Valori medi britannici; carboidrati ricalcolati per l’app.</Note>
    : source === 'usda' ? <Note>Fonte: <a className="underline" href={USDA_URL} target="_blank" rel="noreferrer">USDA FoodData Central, SR Legacy</a> (CC0). Valori medi statunitensi; carboidrati senza fibre calcolati per l’app.</Note> : null
}

export function FoodRow({ food, onPick }: { food: Food; onPick: () => void }) {
  return (
    <li className="flex items-center gap-1 border-t border-line first:border-t-0">
      <button type="button" onClick={onPick} className="flex min-h-14 min-w-0 grow items-center justify-between gap-3 rounded-lg px-2 py-2 text-left hover:bg-well">
        <span className="min-w-0"><span className="block truncate font-medium">{food.name}</span><span className="block truncate text-sm text-soft">{food.brand || (isGeneric(food) ? 'Generico' : food.source === 'personale' ? 'Personale' : 'Commerciale')} · {food.categories[0] ?? 'senza categoria'}</span></span>
        <span className="num shrink-0 text-right text-sm">{food.n.kcal ? energy(food.n.kcal[0]) : '—'}<span className="block text-soft">per 100 {food.baseUnit}</span></span>
      </button>
      <IconButton label={food.fav ? `Togli ${food.name} dai preferiti` : `Aggiungi ${food.name} ai preferiti`} aria-pressed={!!food.fav} onClick={() => void run(() => saveFood({ ...food, fav: !food.fav }))}><Star size={20} className={food.fav ? 'fill-carbs text-carbs' : ''} /></IconButton>
    </li>
  )
}

export function NutrientTable({ items, title }: { items: Pick<Item, 'qty' | 'factor' | 'base' | 'baseUnit'>[]; title?: string }) {
  const t = totalsOf(items, settings().includeEstimates)
  const row = (k: NutrientKey) => {
    const src = items.length === 1 ? items[0].base[k]?.[1] : undefined
    const hidden = src === 'stimato' && !settings().includeEstimates
    return <tr key={k} className="border-t border-line"><th scope="row" className="py-1.5 text-left font-normal">{NUTRIENTS[k].label}</th>
      <td className="num text-right">{hidden ? <span className="text-soft">≈ {nutrientText(k, totalsOf(items, true)[k].value)}</span> : totalText(k, t[k])}</td>
      <td className="pl-3 text-right text-sm text-soft">{src ? SOURCE_LABEL[src] : t[k].known < t[k].items ? (t[k].known ? `${t[k].known} su ${t[k].items}` : 'ignoto') : ''}</td></tr>
  }
  return <div><table className="w-full">{title && <caption className="pb-1 text-left font-medium">{title}</caption>}<tbody>{MACRO_KEYS.map(row)}</tbody></table>
    <details><summary className="min-h-11 py-2 text-brand">Vitamine e minerali</summary><table className="w-full"><tbody>{MICRO_KEYS.map(row)}</tbody></table></details></div>
}

/** Scelta della quantità, con anteprima dei valori. */
export function Quantity({ food, initial, action, onDone, children }: { food: Food; initial?: Item; action: string; onDone: (i: Item) => Promise<unknown> | void; children?: ReactNode }) {
  const units = [{ name: food.baseUnit as string, amount: 1 }, ...food.portions]
  if (initial && !units.some((u) => u.name === initial.unit)) units.push({ name: initial.unit, amount: initial.factor })
  const start = Math.max(0, units.findIndex((u) => u.name === (initial?.unit ?? (food.portions[0]?.name || food.baseUnit))))
  const [unit, setUnit] = useState(start)
  const [qty, setQty] = useState(initial ? show(initial.qty) : start === 0 ? '100' : '1')
  const [adding, setAdding] = useState(false)
  const u = units[unit] ?? units[0]
  const q = num(qty)
  const item: Item = { name: food.name, brand: food.brand, foodId: food.id, category: food.categories[0], qty: q || 0, unit: u.name, factor: u.amount, baseUnit: food.baseUnit, base: food.n }
  return (
    <div className="grid gap-4">
      <Form submit={async (f) => { await onDone({ ...item, qty: need(f, 'qty', 'Quantità', 0.01, 100000) }) }}>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Quantità" name="qty" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} onFocus={(e) => e.target.select()} />
          <Select label="Unità" value={unit} onChange={(v) => setUnit(Number(v))} options={units.map((x, i) => [i, i === 0 ? x.name : `${x.name} (${show(x.amount)} ${food.baseUnit})`] as const)} />
        </div>
        {children}
        <Button type="submit" kind="primary">{action}</Button>
      </Form>
      {adding ? <Form className="grid grid-cols-[1fr_1fr_auto] items-end gap-2" submit={async (f) => {
        const name = String(f.get('pname')).trim()
        if (!name) throw new Error('Scrivi il nome dell’unità, per esempio “fetta”.')
        const portions = [...food.portions.filter((p) => p.name !== name), { name, amount: need(f, 'pamount', 'Peso', 0.1, 10000) }]
        food.portions = portions
        // Dal diario `food` è una copia parziale: si aggiorna l'alimento completo
        await saveFood({ ...(foodById(food.id) ?? food), portions })
        setUnit(portions.length); setQty('1'); setAdding(false)
      }}><Field label="Nome unità" name="pname" placeholder="fetta" /><Field label={`Vale (${food.baseUnit})`} name="pamount" inputMode="decimal" /><Button type="submit">Salva</Button></Form>
        : (!initial || foodById(food.id)) && <Button kind="ghost" className="justify-self-start" onClick={() => setAdding(true)}><Plus size={18} aria-hidden />Aggiungi un’unità (fetta, tazza…)</Button>}
      <NutrientTable items={[item]} />
      <Attribution source={food.source} />
    </div>
  )
}

/** Creazione e modifica di un alimento personale. */
export function FoodForm({ food, barcode, onDone }: { food?: Food; barcode?: string; onDone: (f: Food) => void }) {
  const [unit, setUnit] = useState<string>(food?.baseUnit ?? 'g')
  const own = food?.source === 'personale'
  return (
    <Form submit={async (f) => {
      const n: Nutrients = {}
      for (const k of KEYS) {
        const v = optional(f, k, NUTRIENTS[k].label)
        if (v === undefined) continue
        if (NUTRIENTS[k].unit === 'g' && v > 100) throw new Error(`${NUTRIENTS[k].label}: non può superare 100 g per 100 ${unit}.`)
        const old = food?.n[k]
        n[k] = old && show(old[0]) === show(v) ? old : [v, 'utente']
      }
      const over = (a: NutrientKey, b: NutrientKey) => n[a] && n[b] && n[a][0] > n[b][0] + 0.5
      if (over('sugars', 'carbs')) throw new Error('Gli zuccheri non possono superare i carboidrati.')
      if (over('satFat', 'fat')) throw new Error('I grassi saturi non possono superare i grassi.')
      const name = String(f.get('name')).trim()
      if (!name) throw new Error('Scrivi il nome dell’alimento.')
      const code = String(f.get('barcode')).trim()
      if (code && !/^\d{6,14}$/.test(code)) throw new Error('Il codice a barre deve avere da 6 a 14 cifre.')
      const portion = optional(f, 'portion', 'Porzione', 10000)
      const id = await saveFood({
        id: own ? food.id : undefined, name, brand: String(f.get('brand')).trim() || undefined, barcode: code || undefined, baseUnit: unit as 'g', n, source: 'personale', acquiredAt: today(), fav: food?.fav, ingredients: food?.ingredients, usedAt: food?.usedAt,
        portions: [...(portion ? [{ name: 'porzione', amount: portion }] : []), ...(food?.portions.filter((p) => p.name !== 'porzione') ?? [])], categories: [String(f.get('category')).trim() || 'altro'],
      })
      toast('Alimento salvato')
      onDone(store.get('foods', id)!)
    }}>
      {food && !own && <Note>Creerai una copia personale: l’originale resta com’è.</Note>}
      <Field label="Nome" name="name" defaultValue={food?.name} />
      <div className="grid grid-cols-2 gap-3"><Field label="Marca" name="brand" defaultValue={food?.brand} /><Field label="Categoria" name="category" defaultValue={food?.categories[0]} />
        <Field label="Codice a barre" name="barcode" inputMode="numeric" defaultValue={food?.barcode ?? barcode} /><Field label={`Una porzione (${unit})`} name="portion" inputMode="decimal" defaultValue={show(food?.portions.find((p) => p.name === 'porzione')?.amount)} /></div>
      <Select label="Valori riferiti a" value={unit} onChange={setUnit} options={[['g', '100 g'], ['ml', '100 ml']]} />
      <Note>Lascia vuoto ciò che non conosci: un campo vuoto è “ignoto”, non zero.</Note>
      <div className="grid grid-cols-2 gap-3">{MACRO_KEYS.map((k) => <Field key={k} label={`${NUTRIENTS[k].label} (${NUTRIENTS[k].unit})`} name={k} inputMode="decimal" defaultValue={show(food?.n[k]?.[0])} />)}</div>
      <details><summary className="min-h-11 py-2 text-brand">Vitamine e minerali</summary><div className="grid grid-cols-2 gap-3">{MICRO_KEYS.map((k) => <Field key={k} label={`${NUTRIENTS[k].label} (${NUTRIENTS[k].unit})`} name={k} inputMode="decimal" defaultValue={show(food?.n[k]?.[0])} />)}</div></details>
      <Button type="submit" kind="primary">Salva alimento</Button>
    </Form>
  )
}

export function FoodDetail({ food, onEdit, onDelete }: { food: Food; onEdit?: () => void; onDelete?: () => void }) {
  return <div className="grid gap-4">
    <div className="text-sm text-soft"><p>{ORIGIN[food.source]}{food.brand && ` · ${food.brand}`}{food.barcode && ` · ${food.barcode}`}</p>
      {food.original && <p>Nome originale: “{food.original}”{food.doubtful && ' · corrispondenza italiana incerta'}</p>}
      <p>{isGeneric(food) ? 'Tabella pubblicata il' : 'Acquisito il'} {food.acquiredAt.split('-').reverse().join('/')} · valori principali completi al {fmt(completeness(food.n) * 100)}%</p></div>
    <NutrientTable title={`Valori per 100 ${food.baseUnit}`} items={[{ qty: 100, factor: 1, base: food.n, baseUnit: food.baseUnit }]} />
    {food.ingredients && <p className="text-sm"><strong>Ingredienti:</strong> {food.ingredients.replaceAll('_', '')}</p>}
    <Attribution source={food.source} />
    {(onEdit || onDelete) && <div className="flex flex-wrap gap-2">{onEdit && <Button onClick={onEdit}>{food.source === 'personale' ? 'Modifica' : 'Crea copia modificabile'}</Button>}{onDelete && <Button kind="danger" onClick={onDelete}><Trash2 size={18} aria-hidden />Elimina</Button>}</div>}
  </div>
}

/** Prodotto dal codice: prima la tua versione corretta, poi quella salvata, poi Open Food Facts. */
export async function lookup(code: string): Promise<Food | null> {
  const saved = store.all('foods').filter((f) => f.barcode === code)
  return saved.find((f) => f.source === 'personale') ?? saved[0] ?? fetchProduct(code)
}

export function Scanner({ onCode }: { onCode: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [err, setErr] = useState('')
  const [on, setOn] = useState(false)
  const cb = useRef(onCode)
  useEffect(() => { cb.current = onCode })
  useEffect(() => {
    if (!on) return
    let stop: (() => void) | undefined, gone = false
    import('../services/scanner').then(async (m) => {
      try { const s = await m.startScan(video.current!, (c) => { navigator.vibrate?.(60); setOn(false); cb.current(c) }); if (gone) s(); else stop = s } catch (e) { setErr(m.cameraError(e)); setOn(false) }
    }, () => { setErr('Lettore non disponibile.'); setOn(false) })
    return () => { gone = true; stop?.() }
  }, [on])
  const fromPhoto = async (file?: File) => {
    if (!file) return
    setErr('')
    try { const m = await import('../services/scanner'); const c = await m.detect(await createImageBitmap(file)); if (c) cb.current(c); else setErr('Nessun codice leggibile nella foto. Avvicinati e riprova, oppure scrivi le cifre.') } catch { setErr('Questa immagine non si può leggere.') }
  }
  return <div className="grid gap-4">
    {on ? <div className="relative overflow-hidden rounded-2xl bg-black"><video ref={video} muted playsInline className="aspect-[4/3] w-full object-cover" /><div className="absolute inset-x-8 top-1/2 h-0.5 bg-white/80" aria-hidden /></div>
      : <Button kind="primary" onClick={() => { setErr(''); setOn(true) }}><Camera size={20} aria-hidden />Usa la fotocamera</Button>}
    {err && <Note tone="bad">{err}</Note>}
    <label className="text-sm font-medium">Oppure scegli una foto del codice<input type="file" accept="image/*" className="field mt-1" onChange={(e) => { void fromPhoto(e.target.files?.[0]); e.target.value = '' }} /></label>
    <Form className="grid grid-cols-[1fr_auto] items-end gap-2" submit={(f) => { const c = String(f.get('code')).replace(/\s/g, ''); if (!/^\d{6,14}$/.test(c)) throw new Error('Il codice a barre deve avere da 6 a 14 cifre.'); onCode(c) }}><Field label="Scrivi il codice" name="code" inputMode="numeric" /><Button type="submit">Cerca</Button></Form>
  </div>
}

function Online({ onPick }: { onPick: (f: Food) => void }) {
  const [hits, setHits] = useState<Hit[] | null>(null)
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const open = async (h: Hit) => { setBusy(h.code); setErr(''); try { const f = await lookup(h.code); if (f) onPick(f); else setErr('Questo prodotto non è più disponibile.') } catch (e) { setErr(messageOf(e)) } finally { setBusy('') } }
  return <div className="grid gap-3">
    <Form className="grid grid-cols-[1fr_auto] items-end gap-2" submit={async (f) => { const q = String(f.get('q')).trim(); if (q.length < 2) throw new Error('Scrivi almeno due lettere.'); setErr(''); setHits(await searchProducts(q)) }}><Field label="Nome o marca" name="q" type="search" /><Button type="submit" kind="primary"><Search size={18} aria-hidden />Cerca</Button></Form>
    <Note>La ricerca invia solo queste parole a Open Food Facts.</Note>
    {err && <Note tone="bad">{err}</Note>}
    {hits && (hits.length ? <ul>{hits.map((h) => <li key={h.code} className="border-t border-line first:border-t-0"><button type="button" disabled={!!busy} onClick={() => void open(h)} className="flex min-h-14 w-full items-center justify-between gap-3 rounded-lg px-2 py-2 text-left hover:bg-well"><span className="min-w-0"><span className="block truncate font-medium">{h.name}</span><span className="block text-sm text-soft">{h.brand || 'marca non indicata'} · {h.code}</span></span><span className="num shrink-0 text-sm">{busy === h.code ? 'Apro…' : h.kcal === undefined ? '—' : energy(h.kcal)}</span></button></li>)}</ul> : <Empty>Nessun prodotto trovato. Prova con meno parole o inseriscilo a mano.</Empty>)}
    <Attribution source="off" />
  </div>
}

function PhotoHelper({ onGuess }: { onGuess: (label: string) => void }) {
  const [state, setState] = useState<'wait' | 'missing' | 'ready' | 'busy'>('wait')
  const [ratio, setRatio] = useState(0)
  const [err, setErr] = useState('')
  const [list, setList] = useState<{ label: string; score: number }[]>([])
  useEffect(() => { void import('../services/vision').then((v) => v.modelReady()).then((r) => setState(r ? 'ready' : 'missing'), () => setErr('Modulo non disponibile offline.')) }, [])
  return <div className="grid gap-4">
    <Note tone="warn">Sperimentale. Riconosce 101 piatti, spesso di cucina internazionale, e può sbagliare. Propone solo un nome da cercare: alimenti e quantità li scegli tu.</Note>
    {state === 'missing' && <><p>Il riconoscimento avviene sul dispositivo e la foto non viene inviata. Prima serve scaricare un modello di circa 60 MB da Hugging Face, più 15 MB per farlo funzionare.</p>
      <Button kind="primary" onClick={async () => { setErr(''); setState('busy'); try { await (await import('../services/vision')).downloadModel(setRatio); setState('ready') } catch { setErr('Download non riuscito. Controlla la connessione e lo spazio libero.'); setState('missing') } }}>Scarica il modello</Button></>}
    {state === 'busy' && <Busy>{ratio < 1 ? `Scarico… ${Math.round(ratio * 100)}%` : 'Analizzo la foto…'}</Busy>}
    {state === 'ready' && <><label className="text-sm font-medium">Foto del piatto<input type="file" accept="image/*" capture="environment" className="field mt-1" onChange={async (e) => {
      const file = e.target.files?.[0]; if (!file) return
      setErr(''); setRatio(1); setState('busy')
      try { setList(await (await import('../services/vision')).recognise(file)) } catch { setErr('Non sono riuscito ad analizzare la foto su questo dispositivo.') } finally { setState('ready') }
    }} /></label><Button kind="ghost" className="justify-self-start" onClick={async () => { await (await import('../services/vision')).removeModel(); setList([]); setState('missing') }}>Elimina il modello</Button></>}
    {err && <Note tone="bad">{err}</Note>}
    {list.length > 0 && <div><p className="mb-2 font-medium">Potrebbe essere:</p><div className="grid gap-2">{list.map((x) => <Button key={x.label} className="!justify-between" onClick={() => onGuess(x.label)}><span>{x.label}</span><span className="num text-sm text-soft">{fmt(x.score * 100)}%</span></Button>)}</div></div>}
  </div>
}

type Tab = 'cerca' | 'online' | 'codice' | 'ricette' | 'nuovo' | 'foto'
/** Finestra unica per aggiungere alimenti a diario, piano e ricette. */
export function FoodPicker({ title, onAdd, onClose, recipes = true }: { title: string; onAdd: (items: Item[]) => Promise<unknown>; onClose: () => void; recipes?: boolean }) {
  const s = useStore()
  const [tab, setTab] = useState<Tab>('cerca')
  const [q, setQ] = useState('')
  const [food, setFood] = useState<Food | null>(null)
  const [recipe, setRecipe] = useState<Recipe | null>(null)
  const [code, setCode] = useState('')
  const [missing, setMissing] = useState(false)
  const [busy, setBusy] = useState(false)
  const foods = useData(allFoods, [])
  const list = useData((x) => { const all = allFoods(x); return q.trim() ? searchFoods(all, q).slice(0, 60) : all.filter((f) => f.fav || f.usedAt).sort((a, b) => (b.usedAt ?? 0) - (a.usedAt ?? 0)).slice(0, 40) }, [q])
  // Un prodotto online si salva insieme alla voce, così resta disponibile offline
  const add = async (i: Item) => { if (food && food.source === 'off') await saveFood({ ...food }); await onAdd([i]); onClose() }
  const byCode = async (c: string) => { setBusy(true); setMissing(false); setCode(c); try { const f = await lookup(c); if (f) setFood(f); else setMissing(true) } catch (e) { toast(messageOf(e), { bad: true }) } finally { setBusy(false) } }
  const tabs: [Tab, string][] = [['cerca', 'I miei e generici'], ['online', 'Online'], ['codice', 'Codice a barre'], ...(recipes ? [['ricette', 'Ricette e pasti'] as [Tab, string]] : []), ['nuovo', 'Nuovo'], ['foto', 'Da foto']]
  if (food) return <Modal title={food.name} onClose={onClose}><Button kind="ghost" className="-ml-4 mb-2" onClick={() => setFood(null)}>← Torna alla ricerca</Button><Quantity key={food.id} food={food} action="Aggiungi" onDone={add} /></Modal>
  if (recipe) return <Modal title={recipe.name} onClose={onClose}><Button kind="ghost" className="-ml-4 mb-2" onClick={() => setRecipe(null)}>← Torna alle ricette</Button><RecipeQuantity recipe={recipe} action="Aggiungi" onDone={async (i) => { await onAdd([i]); onClose() }} /></Modal>
  return (
    <Modal title={title} onClose={onClose}>
      <div className="grid gap-4">
        <Tabs label="Modo di inserimento" tabs={tabs} value={tab} onChange={setTab} />
        {tab === 'cerca' && <><Field label="Cerca un alimento" type="search" value={q} onChange={(e) => setQ(e.target.value)} hint={q.trim() ? undefined : `Recenti e preferiti. ${foods.length} alimenti disponibili offline.`} />
          {list.length ? <ul>{list.map((f) => <FoodRow key={f.id} food={f} onPick={() => setFood(f)} />)}</ul> : <Empty action={q && <Button onClick={() => setTab('online')}>Cerca online</Button>}>{q ? 'Nessun risultato tra gli alimenti salvati.' : 'Qui compariranno gli alimenti usati di recente e i preferiti. Scrivi un nome per cercare.'}</Empty>}</>}
        {tab === 'online' && <Online onPick={setFood} />}
        {tab === 'codice' && (busy ? <Busy>Cerco {code}…</Busy> : missing ? <Empty action={<div className="flex flex-wrap justify-center gap-2"><Button kind="primary" onClick={() => setTab('nuovo')}>Inseriscilo a mano</Button><Button onClick={() => setMissing(false)}>Riprova</Button></div>}>Il codice {code} non è in Open Food Facts.</Empty> : <Scanner onCode={(c) => void byCode(c)} />)}
        {tab === 'ricette' && <><h3 className="font-semibold">Pasti salvati</h3>
          {s.all('mealTemplates').length ? <ul>{s.all('mealTemplates').map((t) => <li key={t.id} className="flex items-center border-t border-line first:border-t-0"><button type="button" className="min-h-12 grow rounded-lg px-2 text-left hover:bg-well" onClick={async () => { await onAdd(t.items); onClose() }}><span className="font-medium">{t.name}</span><span className="block text-sm text-soft">{t.items.length} alimenti · {totalText('kcal', totalsOf(t.items).kcal)}</span></button><IconButton label={`Elimina ${t.name}`} onClick={() => void run(() => store.remove('mealTemplates', t.id), 'Pasto salvato eliminato')}><Trash2 size={18} /></IconButton></li>)}</ul> : <Note>Nel diario puoi salvare un pasto intero per riusarlo.</Note>}
          <h3 className="font-semibold">Ricette</h3>
          {s.all('recipes').length ? <ul>{s.all('recipes').sort((a, b) => Number(!!b.fav) - Number(!!a.fav) || a.name.localeCompare(b.name, 'it')).map((r) => <li key={r.id} className="border-t border-line first:border-t-0"><button type="button" className="flex min-h-12 w-full items-center gap-3 rounded-lg px-2 text-left hover:bg-well" onClick={() => setRecipe(r)}><Utensils size={18} className="shrink-0 text-soft" aria-hidden />{r.name}</button></li>)}</ul> : <Note>Non hai ancora ricette.</Note>}</>}
        {tab === 'nuovo' && <FoodForm barcode={missing ? code : undefined} onDone={setFood} />}
        {tab === 'foto' && <PhotoHelper onGuess={(l) => { setQ(l); setTab('cerca') }} />}
      </div>
    </Modal>
  )
}
export function RecipeQuantity({ recipe, initial, action, onDone, children }: { recipe: Recipe; initial?: number; action: string; onDone: (i: Item) => Promise<unknown>; children?: ReactNode }) {
  const [qty, setQty] = useState(show(initial ?? 1))
  return <div className="grid gap-4"><Form submit={(f) => onDone(recipeItem(recipe, need(f, 'qty', 'Porzioni', 0.1, 100)))}><Field label="Porzioni" name="qty" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} hint={`La ricetta è per ${show(recipe.servings)}.`} />{children}<Button type="submit" kind="primary">{action}</Button></Form><NutrientTable items={[recipeItem(recipe, num(qty) || 0)]} /></div>
}
