import { Download, Plus, Trash2 } from 'lucide-react'
import { Suspense, useState } from 'react'
import { addDays, diffDays, fmtDay, today } from '../domain/dates'
import { bmi } from '../domain/energy'
import { KEYS, MACRO_KEYS, MICRO_KEYS, NUTRIENTS, refOf, type NutrientKey, type Totals } from '../domain/nutrients'
import { averages, bucket, consistency, csv, dailyTotals, meanBy, previous, streak } from '../domain/stats'
import { download, shrink } from '../services/files'
import { energyValue, fmt, fromUser, goalOn, history, measures, measureUnit, mealName, nutrientText, profile, removeRow, settings, store, toUser, Trend, unitName, useData, useRoute, useStore, go } from '../state'
import { Bar, Busy, Button, Card, Confirm, Empty, Field, Form, IconButton, Modal, need, Note, Page, run, Select, show, Tabs } from '../ui/kit'
import { Photo } from './photo'
import { ActivityForm, activityText } from './water'
import { MacroSplit } from './widgets'

type Range = { from: string; to: string }
const PERIODS = [['7', '7 giorni'], ['30', '30 giorni'], ['90', '3 mesi'], ['365', '1 anno'], ['730', '2 anni'], ['tutto', 'Tutto'], ['altro', 'Scegli le date']] as const
function usePeriod() {
  const s = useStore()
  const [p, setP] = useState('30')
  const [c, setC] = useState<Range>({ from: addDays(today(), -13), to: today() })
  const first = p === 'tutto' ? s.all('mealItems').concat(s.all('bodyEntries') as never).reduce((a, x) => (x.date < a ? x.date : a), today()) : today()
  const range = p === 'altro' ? c : { from: p === 'tutto' ? first : addDays(today(), 1 - Number(p)), to: today() }
  const ui = <div className="grid grid-cols-2 gap-3 sm:grid-cols-3"><Select label="Periodo" value={p} onChange={setP} options={PERIODS} />{p === 'altro' && <><Field label="Dal" type="date" value={c.from} max={c.to} onChange={(e) => e.target.value && e.target.value <= c.to && setC({ ...c, from: e.target.value })} /><Field label="Al" type="date" value={c.to} min={c.from} onChange={(e) => e.target.value && e.target.value >= c.from && setC({ ...c, to: e.target.value })} /></>}</div>
  return { ...range, ui }
}
const Chart = (p: React.ComponentProps<typeof Trend>) => <Suspense fallback={<Busy />}><Trend {...p} /></Suspense>
const TABS = [['nutrizione', 'Nutrizione'], ['confronti', 'Confronti'], ['corpo', 'Corpo'], ['acqua', 'Acqua'], ['attivita', 'Attività'], ['esporta', 'Esporta']] as const
type Tab = (typeof TABS)[number][0]

export default function Progress() {
  const { params } = useRoute()
  const t = params.get('t') as Tab
  const tab = TABS.some(([x]) => x === t) ? t : 'nutrizione'
  return <Page title="Progressi"><Tabs label="Sezione" tabs={TABS} value={tab} onChange={(x) => go(`progressi?t=${x}`)} />
    {{ nutrizione: <Nutrition />, confronti: <Compare />, corpo: <Body />, acqua: <WaterStats />, attivita: <Sport />, esporta: <Export /> }[tab]}</Page>
}
const Stat = ({ label, value, hint }: { label: string; value: string; hint?: string }) => <div><dt className="text-sm text-soft">{label}</dt><dd className="num text-xl font-semibold">{value}</dd>{hint && <dd className="text-sm text-soft">{hint}</dd>}</div>

function Nutrition() {
  const { from, to, ui } = usePeriod()
  const [k, setK] = useState<NutrientKey>('kcal')
  const est = settings().includeEstimates
  const { days, avg, cons, run: str } = useData((s) => { const days = dailyTotals(s.all('mealItems'), from, to, est); return { days, avg: averages(days), cons: consistency(days, s.all('goals'), from, to), run: streak(new Set(s.all('mealItems').filter((i) => i.status === 'mangiato').map((i) => i.date)), today()) } }, [from, to, est])
  const goal = goalOn(to)
  const target = (x: NutrientKey) => (goal && x in goal ? goal[x as 'kcal'] : undefined)
  const conv = (v: number) => (k === 'kcal' ? energyValue(v) : v)
  const b = bucket(days.filter((d) => d.totals[k].known).map((d) => ({ date: d.date, value: conv(d.totals[k].value) })), from, to)
  const COLORS: Partial<Record<NutrientKey, string>> = { protein: 'var(--protein)', carbs: 'var(--carbs)', fat: 'var(--fat)', fiber: 'var(--fiber)' }
  const mean = Object.fromEntries(KEYS.map((x) => [x, { value: avg[x]?.value ?? 0, known: avg[x] ? 1 : 0, items: 1 }])) as Totals
  const row = (x: NutrientKey) => { const a = avg[x], g = target(x) ?? refOf(x), own = target(x) !== undefined; return <tr key={x} className="border-t border-line align-top"><th scope="row" className="py-2 pr-2 text-left font-normal">{NUTRIENTS[x].label}{a && a.known < a.items && <span className="block text-sm text-soft">noto per {a.known} voci su {a.items}</span>}</th><td className="num py-2 text-right">{a ? nutrientText(x, a.value) : '—'}</td><td className="w-2/5 py-2 pl-3">{a && g ? <><Bar label={NUTRIENTS[x].label} value={a.value} goal={g} color={COLORS[x]} /><span className="num text-sm text-soft">{fmt((a.value / g) * 100)}% {own ? 'del tuo obiettivo' : 'del riferimento UE'}</span></> : null}</td></tr> }
  return <><Card>{ui}</Card>{!days.length ? <Empty>Nessun alimento registrato in questo periodo.</Empty> : <>
    <Card><dl className="grid grid-cols-2 gap-4 sm:grid-cols-4"><Stat label="Media calorie" value={avg.kcal ? nutrientText('kcal', avg.kcal.value) : '—'} hint={`su ${days.length} giorni`} /><Stat label="Giorni registrati" value={`${cons.logged} su ${cons.total}`} hint={`${fmt((cons.logged / cons.total) * 100)}%`} /><Stat label="Calorie entro ±10%" value={`${cons.hit} giorni`} hint={`${fmt((cons.hit / days.length) * 100)}% dei registrati`} /><Stat label="Giorni di fila" value={fmt(str)} /></dl></Card>
    <Card title="Andamento"><Select label="Nutriente" className="mb-4 max-w-xs" value={k} onChange={(v) => setK(v as NutrientKey)} options={KEYS.map((x) => [x, NUTRIENTS[x].label] as const)} /><Chart points={b.points} by={b.unit} label={`Andamento: ${NUTRIENTS[k].label}`} unit={k === 'kcal' ? settings().energy : NUTRIENTS[k].unit} goal={target(k) !== undefined ? conv(target(k)!) : undefined} color={COLORS[k]} />{b.unit !== 'giorno' && <Note>Ogni barra è la media dei giorni registrati in quel {b.unit === 'mese' ? 'mese' : 'periodo di sette giorni'}.</Note>}</Card>
    <Card title="Distribuzione media dell’energia"><MacroSplit totals={mean} /></Card>
    <Card title="Medie giornaliere"><table className="w-full"><tbody>{MACRO_KEYS.map(row)}</tbody></table><details><summary className="min-h-11 py-2 text-brand">Vitamine e minerali</summary><table className="w-full"><tbody>{MICRO_KEYS.map(row)}</tbody></table></details><Note>Le medie usano solo i giorni con dati. Dove il dato manca per alcune voci, il valore reale è più alto. Riferimenti: Reg. UE 1169/2011, allegato XIII, adulti.</Note></Card>
  </>}</>
}

function Compare() {
  const s = useStore()
  const [mode, setMode] = useState('settimana')
  const n = today()
  const [a, setA] = useState<Range>({ from: addDays(n, -6), to: n })
  const [bx, setB] = useState<Range>({ from: addDays(n, -13), to: addDays(n, -7) })
  const cur = mode === 'libero' ? a : { from: addDays(n, mode === 'settimana' ? -6 : -29), to: n }
  const prev = mode === 'libero' ? bx : previous(cur.from, cur.to)
  const est = settings().includeEstimates
  const calc = (r: Range) => {
    const inR = <T extends { date: string }>(xs: T[]) => xs.filter((x) => x.date >= r.from && x.date <= r.to)
    const perDay = (xs: { date: string; v: number }[]) => { const m = new Map<string, number>(); xs.forEach((x) => m.set(x.date, (m.get(x.date) ?? 0) + x.v)); return meanBy([...m.values()], (x) => x) }
    const days = dailyTotals(s.all('mealItems'), r.from, r.to, est), avg = averages(days), c = consistency(days, s.all('goals'), r.from, r.to)
    return { avg, water: perDay(inR(s.all('waterEntries')).map((w) => ({ date: w.date, v: w.ml }))), weight: meanBy(inR(history(s, 'Peso')), (x) => x.value), min: inR(s.all('activities')).reduce((x, y) => x + y.minutes, 0), logged: (c.logged / c.total) * 100, hit: days.length ? (c.hit / days.length) * 100 : null }
  }
  const A = calc(cur), B = calc(prev)
  const rows: [string, number | null, number | null, (v: number) => string][] = [
    ...(['kcal', 'protein', 'carbs', 'fat', 'fiber', 'sugars', 'salt'] as const).map((k) => [NUTRIENTS[k].label, A.avg[k]?.value ?? null, B.avg[k]?.value ?? null, (v: number) => nutrientText(k, v)] as [string, number | null, number | null, (v: number) => string]),
    ['Acqua al giorno', A.water, B.water, (v) => `${fmt(v)} ml`], ['Peso medio', A.weight, B.weight, (v) => `${fmt(toUser(v, 'kg'), 1)} ${unitName('kg')}`], ['Attività totale', A.min, B.min, (v) => `${fmt(v)} min`], ['Giorni registrati', A.logged, B.logged, (v) => `${fmt(v)}%`], ['Calorie entro ±10%', A.hit, B.hit, (v) => `${fmt(v)}%`],
  ]
  const label = (r: Range) => `${fmtDay(r.from, { day: 'numeric', month: 'short' })} – ${fmtDay(r.to, { day: 'numeric', month: 'short' })}`
  const dates = (t: string, r: Range, set: (r: Range) => void) => <fieldset className="grid grid-cols-2 gap-3"><legend className="mb-1 font-medium">{t}</legend><Field label="Dal" type="date" value={r.from} onChange={(e) => e.target.value && e.target.value <= r.to && set({ ...r, from: e.target.value })} /><Field label="Al" type="date" value={r.to} onChange={(e) => e.target.value && e.target.value >= r.from && set({ ...r, to: e.target.value })} /></fieldset>
  return <><Card><div className="grid gap-4"><Select label="Confronto" value={mode} onChange={setMode} options={[['settimana', 'Ultimi 7 giorni e i 7 precedenti'], ['mese', 'Ultimi 30 giorni e i 30 precedenti'], ['libero', 'Due periodi a scelta']]} />{mode === 'libero' && <div className="grid gap-4 sm:grid-cols-2">{dates('Periodo A', a, setA)}{dates('Periodo B', bx, setB)}</div>}</div></Card>
    <Card><div className="overflow-x-auto"><table className="num w-full"><thead><tr className="text-sm text-soft"><th className="text-left font-medium">Medie</th><th className="px-2 text-right font-medium">{label(cur)}</th><th className="px-2 text-right font-medium">{label(prev)}</th><th className="text-right font-medium">Differenza</th></tr></thead><tbody>{rows.map(([l, x, y, f]) => <tr key={l} className="border-t border-line"><th scope="row" className="py-2 text-left font-normal">{l}</th><td className="px-2 text-right">{x === null ? '—' : f(x)}</td><td className="px-2 text-right text-soft">{y === null ? '—' : f(y)}</td><td className="text-right">{x === null || y === null ? '—' : `${x - y > 0 ? '+' : x < y ? '−' : ''}${f(Math.abs(x - y))}`}</td></tr>)}</tbody></table></div></Card></>
}

function Body() {
  const s = useStore()
  const { from, to, ui } = usePeriod()
  const [type, setType] = useState('Peso')
  const unit = measureUnit(type), all = history(s, type), h = all.filter((x) => x.date >= from && x.date <= to)
  const p = profile(), target = type === 'Peso' && p?.targetWeight ? toUser(p.targetWeight, 'kg') : undefined
  const last = all.at(-1), first = h[0], end = h.at(-1)
  const b = bucket(h.map((x) => ({ date: x.date, value: toUser(x.value, unit) })), from, to)
  const photos = s.all('photoInfo').filter((x) => x.kind === 'progresso').sort((a, c) => a.date.localeCompare(c.date))
  const [cmp, setCmp] = useState<[string, string]>(['', ''])
  const [del, setDel] = useState<string | null>(null)
  const pics = [photos.find((x) => x.id === cmp[0]) ?? photos[0], photos.find((x) => x.id === cmp[1]) ?? photos.at(-1)]
  const T = (v: number) => `${fmt(v, 1)} ${unitName(unit)}`
  return <div className="grid items-start gap-4 lg:grid-cols-2">
    <Card title="Nuova misura"><Form key={all.length + type} submit={async (f) => { const v = need(f, 'value', type, 0.1, 1000); await store.put('bodyEntries', { date: String(f.get('date')) || today(), type, value: fromUser(v, unit), note: String(f.get('note')).trim() || undefined }) }}>
      <Select label="Misura" value={type} onChange={setType} options={measures().map((m) => [m, m] as const)} />
      <div className="grid grid-cols-2 gap-3"><Field label={`Valore (${unitName(unit)})`} name="value" inputMode="decimal" defaultValue={last && type !== 'Peso' ? '' : undefined} placeholder={last && show(Math.round(toUser(last.value, unit) * 10) / 10)} /><Field label="Giorno" name="date" type="date" defaultValue={today()} max={today()} /></div><Field label="Nota (facoltativa)" name="note" /><Button type="submit" kind="primary">Registra</Button></Form>
      <details className="mt-3"><summary className="min-h-11 py-2 text-brand">Aggiungi un tipo di misura</summary><Form className="grid grid-cols-[1fr_auto] items-end gap-2" submit={async (f) => { const m = String(f.get('m')).trim(); if (!m || measures().includes(m)) throw new Error('Scrivi un nome nuovo.'); await store.put('settings', { ...settings(), customMeasures: [...settings().customMeasures, m] }); setType(m) }}><Field label="Nome (in cm)" name="m" placeholder="Polpaccio" /><Button type="submit">Aggiungi</Button></Form></details></Card>
    <Card title={type}>{last ? <dl className="grid grid-cols-2 gap-4"><Stat label="Ultimo valore" value={T(toUser(last.value, unit))} hint={fmtDay(last.date)} />{first && end && first !== end && <Stat label="Variazione nel periodo" value={`${end.value > first.value ? '+' : ''}${T(toUser(end.value - first.value, unit))}`} hint={`dal ${fmtDay(first.date)}`} />}{target !== undefined && <Stat label="Obiettivo" value={T(target)} hint={`differenza ${T(toUser(last.value, 'kg') - target)}`} />}{type === 'Peso' && p && <Stat label="IMC" value={fmt(bmi(last.value, p.height), 1)} hint="18,5–24,9 è l’intervallo per adulti. Non distingue muscoli e grasso." />}</dl> : <Empty>Nessuna misura di questo tipo.</Empty>}</Card>
    <Card className="lg:col-span-2" title="Andamento"><div className="grid gap-4">{ui}{h.length ? <Chart kind="line" points={b.points} by={b.unit} unit={unitName(unit)} goal={target} label={`Andamento: ${type}`} /> : <Empty>Nessun dato nel periodo.</Empty>}</div></Card>
    {all.length > 0 && <Card title="Storico" className="lg:col-span-2"><ul>{[...all].reverse().slice(0, 100).map((x) => <li key={x.id} className="flex items-center border-t border-line first:border-t-0"><span className="grow py-2">{fmtDay(x.date, { day: 'numeric', month: 'short', year: 'numeric' })}{x.note && <span className="block text-sm text-soft">{x.note}</span>}</span><span className="num">{T(toUser(x.value, unit))}</span><IconButton label={`Elimina la misura del ${fmtDay(x.date)}`} onClick={() => void removeRow('bodyEntries', x.id, 'Misura')}><Trash2 size={18} /></IconButton></li>)}</ul></Card>}
    <Card title="Foto dei progressi" className="lg:col-span-2"><div className="grid gap-4"><Note>Facoltative. Vengono cifrate, restano su questo dispositivo e perdono i dati di posizione.</Note>
      <label className="text-sm font-medium">Aggiungi una foto di oggi<input type="file" accept="image/*" className="field mt-1" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void run(async () => store.addPhoto({ date: today(), kind: 'progresso' }, await shrink(f)), 'Foto salvata') }} /></label>
      {photos.length > 0 && <div className="grid grid-cols-2 gap-3">{pics.map((x, i) => x && <div key={i} className="grid gap-2"><Select label={i ? 'Dopo' : 'Prima'} value={x.id} onChange={(v) => setCmp(i ? [pics[0]!.id, v] : [v, pics[1]!.id])} options={photos.map((f) => [f.id, fmtDay(f.date, { day: 'numeric', month: 'short', year: 'numeric' })] as const)} /><Photo id={x.id} alt={`Foto del ${fmtDay(x.date)}`} className="aspect-[3/4] w-full rounded-xl object-cover" /><Button kind="danger" onClick={() => setDel(x.id)}>Elimina</Button></div>)}</div>}</div></Card>
    {del && <Confirm title="Eliminare la foto?" action="Elimina" onClose={() => setDel(null)} onConfirm={() => void run(() => store.remove('photoInfo', del), 'Foto eliminata')}>Non si può annullare. Resta solo negli eventuali backup che la contengono.</Confirm>}
  </div>
}

function WaterStats() {
  const s = useStore()
  const { from, to, ui } = usePeriod()
  const xs = s.all('waterEntries').filter((w) => w.date >= from && w.date <= to)
  const m = new Map<string, number>(); xs.forEach((w) => m.set(w.date, (m.get(w.date) ?? 0) + w.ml))
  const pts = [...m].map(([date, value]) => ({ date, value })), b = bucket(pts, from, to), goal = goalOn(to)?.water
  return <><Card>{ui}</Card>{pts.length ? <><Card><dl className="grid grid-cols-2 gap-4"><Stat label="Media nei giorni registrati" value={`${fmt(meanBy(pts, (x) => x.value)!)} ml`} />{goal && <Stat label="Obiettivo raggiunto" value={`${pts.filter((x) => x.value >= (goalOn(x.date)?.water ?? goal)).length} giorni`} hint={`su ${pts.length} registrati`} />}</dl></Card><Card title="Acqua"><Chart points={b.points} by={b.unit} unit="ml" goal={goal} color="var(--protein)" label="Acqua bevuta" /></Card>
    <Card title="Registrazioni"><ul>{[...xs].sort((a, c) => c.updatedAt - a.updatedAt).slice(0, 60).map((w) => <li key={w.id} className="flex items-center border-t border-line first:border-t-0"><span className="grow">{fmtDay(w.date)}</span><span className="num">{fmt(w.ml)} ml</span><IconButton label="Elimina" onClick={() => void removeRow('waterEntries', w.id, 'Registrazione')}><Trash2 size={18} /></IconButton></li>)}</ul></Card></> : <Empty>Nessuna registrazione d’acqua nel periodo.</Empty>}
    <Card title="Aggiungi una quantità precisa"><Form key={xs.length} className="grid items-end gap-3 sm:grid-cols-3" submit={(f) => store.put('waterEntries', { date: String(f.get('date')) || today(), ml: need(f, 'ml', 'Acqua', 1, 10000) })}><Field label="Acqua (ml)" name="ml" inputMode="numeric" /><Field label="Giorno" name="date" type="date" defaultValue={today()} /><Button type="submit" kind="primary">Aggiungi</Button></Form></Card></>
}

function Sport() {
  const s = useStore()
  const { from, to, ui } = usePeriod()
  const [adding, setAdding] = useState(false)
  const [what, setWhat] = useState<'minutes' | 'steps' | 'kcal'>('minutes')
  const xs = s.all('activities').filter((a) => a.date >= from && a.date <= to).sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt - a.updatedAt)
  const m = new Map<string, number>(); xs.forEach((a) => { const v = a[what]; if (v) m.set(a.date, (m.get(a.date) ?? 0) + v) })
  const b = bucket([...m].map(([date, value]) => ({ date, value })), from, to), sumOf = (k: typeof what) => xs.reduce((a, x) => a + (x[k] ?? 0), 0)
  return <><Card action={<Button kind="primary" onClick={() => setAdding(true)}><Plus size={18} aria-hidden />Nuova attività</Button>} title="Attività">{ui}</Card>
    {xs.length ? <><Card><dl className="grid grid-cols-3 gap-4"><Stat label="Minuti" value={fmt(sumOf('minutes'))} /><Stat label="Passi" value={fmt(sumOf('steps'))} /><Stat label="Calorie" value={fmt(sumOf('kcal'))} hint={xs.some((x) => x.estimated) ? 'in parte stimate' : undefined} /></dl></Card>
      <Card title="Andamento"><Tabs label="Dato" value={what} onChange={setWhat} tabs={[['minutes', 'Minuti'], ['steps', 'Passi'], ['kcal', 'Calorie']]} /><div className="mt-4">{m.size ? <Chart points={b.points} by={b.unit} unit={{ minutes: 'min', steps: 'passi', kcal: 'kcal' }[what]} label="Andamento attività" /> : <Empty>Nessun dato di questo tipo.</Empty>}</div></Card>
      <Card title="Storico"><ul>{xs.slice(0, 100).map((a) => <li key={a.id} className="flex items-center border-t border-line first:border-t-0"><span className="grow py-2">{a.name ?? a.type}<span className="block text-sm text-soft">{fmtDay(a.date)} · {activityText(a)}</span></span><IconButton label={`Elimina ${a.name ?? a.type}`} onClick={() => void removeRow('activities', a.id, 'Attività')}><Trash2 size={18} /></IconButton></li>)}</ul></Card></> : <Empty>Nessuna attività nel periodo.</Empty>}
    {adding && <Modal title="Nuova attività" onClose={() => setAdding(false)}><ActivityForm day={today()} onDone={() => setAdding(false)} /></Modal>}</>
}

function Export() {
  const s = useStore()
  const { from, to, ui } = usePeriod()
  const [json, setJson] = useState(false)
  const inR = <T extends { date: string }>(xs: T[]) => xs.filter((x) => x.date >= from && x.date <= to).sort((a, b) => a.date.localeCompare(b.date))
  const save = (name: string, rows: (string | number | undefined)[][]) => download(`nutritrack-${name}-${from}-${to}.csv`, csv(rows), 'text/csv')
  const diary = () => save('diario', [['Data', 'Pasto', 'Stato', 'Alimento', 'Marca', 'Quantità', 'Unità', ...KEYS.flatMap((k) => [`${NUTRIENTS[k].label} (${NUTRIENTS[k].unit})`, `Fonte ${NUTRIENTS[k].label}`])], ...inR(s.all('mealItems')).map((i) => [i.date, mealName(i.meal), i.status, i.name, i.brand, i.qty, i.unit, ...KEYS.flatMap((k) => { const n = i.base[k]; return n ? [(n[0] * i.qty * i.factor) / (i.baseUnit === 'porzione' ? 1 : 100), n[1]] : [undefined, undefined] })])])
  return <><Card><div className="grid gap-4">{ui}<Note tone="warn">I file esportati qui non sono cifrati: chi li apre vede i tuoi dati. Per mettere al sicuro il diario usa il backup nel Profilo.</Note>
    <div className="flex flex-wrap gap-2"><Button onClick={diary}><Download size={18} aria-hidden />Diario (CSV)</Button>
      <Button onClick={() => save('corpo', [['Data', 'Misura', 'Valore', 'Unità', 'Nota'], ...inR(s.all('bodyEntries')).map((x) => [x.date, x.type, x.value, measureUnit(x.type), x.note])])}><Download size={18} aria-hidden />Corpo (CSV)</Button>
      <Button onClick={() => save('acqua-attivita', [['Data', 'Tipo', 'Minuti', 'Passi', 'kcal', 'ml', 'Stimato'], ...inR(s.all('waterEntries')).map((w) => [w.date, 'Acqua', undefined, undefined, undefined, w.ml, undefined]), ...inR(s.all('activities')).map((a) => [a.date, a.name ?? a.type, a.minutes, a.steps, a.kcal, undefined, a.estimated ? 'sì' : 'no'])])}><Download size={18} aria-hidden />Acqua e attività (CSV)</Button>
      <Button onClick={() => setJson(true)}><Download size={18} aria-hidden />Tutto il periodo (JSON)</Button></div>
    <Note>Periodo: {diffDays(from, to) + 1} giorni.</Note></div></Card>
    {json && <Confirm title="Esportare dati leggibili?" action="Esporta senza cifratura" onClose={() => setJson(false)} onConfirm={() => download(`nutritrack-${from}-${to}.json`, JSON.stringify({ from, to, exportedAt: new Date().toISOString(), diario: inR(s.all('mealItems')), corpo: inR(s.all('bodyEntries')), acqua: inR(s.all('waterEntries')), attivita: inR(s.all('activities')), note: inR(s.all('notes')), digiuni: s.all('fastingSessions') }, null, 2), 'application/json')}>Il file JSON contiene pasti, misure, attività, note e digiuni in chiaro. Conservalo in un luogo sicuro e cancellalo quando non serve più.</Confirm>}</>
}
