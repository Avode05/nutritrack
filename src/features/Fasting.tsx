import { CalendarPlus, ChevronLeft, ChevronRight, Pencil, Play, Square, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { addDays, fmtDay, monthEnd, monthStart, range, today, toLocalInput, weekday, WEEKDAYS } from '../domain/dates'
import { fastingStats, hms, hoursLabel, ics, progress, PROGRAMS } from '../domain/fasting'
import { download } from '../services/files'
import { askPermission } from '../services/notify'
import { energy, removeRow, saveSettings, settings, store, useStore } from '../state'
import { Button, Card, Check, Empty, Field, Form, IconButton, Modal, need, Note, Page, run, show, toast } from '../ui/kit'
import type { Fasting as Fast } from '../validation/schemas'
import { useNow } from './Today'

const when = (t: number) => new Date(t).toLocaleString('it-IT', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const customHours = (p: string) => Number(p.split(':')[0]) || 16
export default function Fasting() {
  const s = useStore()
  const all = s.all('fastingSessions').sort((a, b) => b.start - a.start)
  const cur = all.find((f) => !f.end), done = all.filter((f) => f.end)
  const now = useNow(!!cur)
  const program = settings().fastingProgram
  const [edit, setEdit] = useState<Fast | null>(null)
  const [month, setMonth] = useState(monthStart(today()))
  const stats = fastingStats(all)
  const p = cur && progress(cur, now)
  const isCustom = !PROGRAMS.some((x) => x.id === program)
  return (
    <Page title="Digiuno">
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card>
          {cur && p ? <div className="grid justify-items-center gap-4 text-center">
            <p className="text-soft">Programma {cur.program}</p>
            <svg viewBox="0 0 200 200" className="w-56" role="img" aria-label={`Trascorse ${hoursLabel(p.elapsed)}`}><circle cx="100" cy="100" r="88" fill="none" stroke="var(--well)" strokeWidth="12" /><circle className="arc" cx="100" cy="100" r="88" fill="none" stroke={p.done ? 'var(--ok)' : 'var(--brand)'} strokeWidth="12" strokeLinecap="round" strokeDasharray={2 * Math.PI * 88} strokeDashoffset={2 * Math.PI * 88 * (1 - p.ratio)} transform="rotate(-90 100 100)" /><text x="100" y="104" textAnchor="middle" fontSize="32" fontWeight="600" fill="var(--ink)" className="num">{hms(p.elapsed)}</text><text x="100" y="126" textAnchor="middle" fontSize="11" fill="var(--soft)">{p.done ? 'durata raggiunta' : `restano ${hms(p.remaining)}`}</text></svg>
            <dl className="grid w-full grid-cols-2 gap-2"><div><dt className="text-sm text-soft">Inizio</dt><dd>{when(cur.start)}</dd></div><div><dt className="text-sm text-soft">Fine prevista</dt><dd>{when(cur.plannedEnd)}</dd></div></dl>
            <div className="flex flex-wrap justify-center gap-2"><Button kind="primary" onClick={() => void run(() => store.put('fastingSessions', { ...cur, end: Date.now() }), 'Digiuno terminato')}><Square size={18} aria-hidden />Termina</Button><Button onClick={() => setEdit(cur)}><Pencil size={18} aria-hidden />Correggi orario</Button><Button onClick={() => download('fine-digiuno.ics', ics('Fine digiuno', new Date(cur.plannedEnd)), 'text/calendar')}><CalendarPlus size={18} aria-hidden />Promemoria calendario</Button></div>
            <Note>Il conteggio parte dall’orario salvato: resta giusto anche se chiudi l’app. Ad app chiusa o bloccata gli avvisi non arrivano: per averne uno certo aggiungi il promemoria al calendario.</Note>
          </div> : <div className="grid gap-4"><h2 className="text-lg font-semibold">Scegli il programma</h2>
            <div className="grid grid-cols-3 gap-2">{PROGRAMS.map((x) => <Button key={x.id} aria-pressed={program === x.id} kind={program === x.id ? 'primary' : 'soft'} onClick={() => void saveSettings({ fastingProgram: x.id })}>{x.id}</Button>)}<Button aria-pressed={isCustom} kind={isCustom ? 'primary' : 'soft'} onClick={() => void saveSettings({ fastingProgram: '13:11' })}>Altro</Button></div>
            <Form key={program} submit={async (f) => {
              const hours = isCustom ? need(f, 'hours', 'Ore di digiuno', 1, 24) : customHours(program)
              const start = +new Date(String(f.get('start')))
              if (!start || start > Date.now() + 60000) throw new Error('L’inizio non può essere nel futuro.')
              const name = isCustom ? `${show(hours)}:${show(24 - hours)}` : program
              if (settings().notify.fasting) void askPermission()
              await store.put('fastingSessions', { program: name, start: Math.min(start, Date.now()), plannedEnd: start + hours * 36e5 })
              if (isCustom && !PROGRAMS.some((x) => x.id === name)) await saveSettings({ fastingProgram: name })
            }}>
              {isCustom && <Field label="Ore di digiuno" name="hours" inputMode="decimal" defaultValue={customHours(program)} hint="Da 1 a 24 ore." />}
              <Field label="Inizio" name="start" type="datetime-local" defaultValue={toLocalInput(new Date())} />
              <Button type="submit" kind="primary"><Play size={18} aria-hidden />Inizia</Button>
            </Form>
            <Note>Lo strumento misura solo il tempo e non promette effetti sulla salute. Il digiuno non è adatto a tutti: in gravidanza, con diabete, con disturbi alimentari o se prendi farmaci, chiedi prima al medico.</Note></div>}
        </Card>
        <TwoDays />
        <Card title="Calendario" action={<div className="flex"><IconButton label="Mese precedente" onClick={() => setMonth(monthStart(addDays(month, -1)))}><ChevronLeft size={20} /></IconButton><IconButton label="Mese successivo" onClick={() => setMonth(addDays(monthEnd(month), 1))}><ChevronRight size={20} /></IconButton></div>}>
          <p className="mb-2 text-center font-medium">{fmtDay(month, { month: 'long', year: 'numeric' })}</p>
          <div className="num grid grid-cols-7 gap-1 text-center text-sm">{WEEKDAYS.map((d) => <span key={d} className="text-soft">{d}</span>)}{range(month, monthEnd(month)).map((d, i) => { const r = stats.days.get(d); return <span key={d} style={i === 0 ? { gridColumnStart: weekday(d) + 1 } : undefined} aria-label={`${fmtDay(d)}${r === undefined ? '' : r ? ': completato' : ': interrotto prima'}`} className={`grid aspect-square place-items-center rounded-lg ${r ? 'bg-brand text-on-brand' : r === false ? 'border-2 border-brand' : d === today() ? 'bg-well' : ''}`}>{Number(d.slice(8))}</span> })}</div>
          <p className="mt-3 text-sm text-soft">Pieno: durata raggiunta. Bordo: terminato prima.</p>
        </Card>
        <Card title="Statistiche">{stats.count ? <dl className="num grid grid-cols-2 gap-4">{[['Digiuni terminati', stats.count], ['Durata raggiunta', `${stats.reached} su ${stats.count}`], ['Media', hoursLabel(stats.average)], ['Più lungo', hoursLabel(stats.longest)]].map(([a, b]) => <div key={a}><dt className="text-sm text-soft">{a}</dt><dd className="text-xl font-semibold">{b}</dd></div>)}</dl> : <Empty>Le statistiche compaiono dopo il primo digiuno.</Empty>}</Card>
      </div>
      {done.length > 0 && <Card title="Storico"><ul>{done.slice(0, 100).map((f) => <li key={f.id} className="flex items-center gap-2 border-t border-line first:border-t-0"><div className="min-w-0 grow py-2"><p className="num font-medium">{hoursLabel(f.end! - f.start)} <span className="font-normal text-soft">· {f.program}{f.end! >= f.plannedEnd ? ' · completato' : ''}</span></p><p className="text-sm text-soft">{when(f.start)} → {when(f.end!)}</p></div><IconButton label="Modifica" onClick={() => setEdit(f)}><Pencil size={18} /></IconButton><IconButton label="Elimina" onClick={() => void removeRow('fastingSessions', f.id, 'Digiuno')}><Trash2 size={18} /></IconButton></li>)}</ul></Card>}
      {edit && <Modal title="Correggi il digiuno" onClose={() => setEdit(null)}><Form submit={async (f) => {
        const start = +new Date(String(f.get('start'))), end = edit.end ? +new Date(String(f.get('end'))) : undefined
        if (!start || start > Date.now() || (edit.end && (!end || end <= start || end > Date.now() + 60000))) throw new Error('Controlla gli orari: la fine deve seguire l’inizio e non può essere nel futuro.')
        await store.put('fastingSessions', { ...edit, start, end, plannedEnd: start + (edit.plannedEnd - edit.start) }); setEdit(null)
      }}><Field label="Inizio" name="start" type="datetime-local" defaultValue={toLocalInput(new Date(edit.start))} />{edit.end && <Field label="Fine" name="end" type="datetime-local" defaultValue={toLocalInput(new Date(edit.end))} />}<Button type="submit" kind="primary">Salva</Button>{!edit.end && <Button kind="danger" onClick={() => { void removeRow('fastingSessions', edit.id, 'Digiuno'); setEdit(null) }}>Annulla questo digiuno</Button>}</Form></Modal>}
    </Page>
  )
}

/** 5:2 è uno schema settimanale: agisce sugli obiettivi calorici, non sul timer. */
function TwoDays() {
  const s = useStore()
  const g = s.all('goals').sort((a, b) => a.validFrom.localeCompare(b.validFrom) || a.updatedAt - b.updatedAt).filter((x) => x.validFrom <= today()).at(-1)
  const [days, setDays] = useState<number[]>(g?.lowDays ?? [])
  const [on, setOn] = useState(!!g?.lowDays?.length)
  return <Card title="Schema 5:2">{!g ? <Empty>Imposta prima gli obiettivi nel profilo.</Empty> : <Form submit={async (f) => {
    if (on && (days.length < 1 || days.length > 3)) throw new Error('Scegli da uno a tre giorni.')
    const kcal = on ? need(f, 'kcal', 'Calorie nei giorni ridotti', 1, g.kcal) : undefined
    await store.put('goals', { ...g, id: g.validFrom === today() ? g.id : undefined, validFrom: today(), lowDays: on ? days : undefined, lowKcal: kcal })
    toast('Schema salvato')
  }}>
    <Check label="Usa giorni a calorie ridotte" hint="Cinque giorni con l’obiettivo normale e due ridotti. Puoi sceglierne anche uno solo (6:1)." checked={on} onChange={setOn} />
    {on && <><div className="grid grid-cols-7 gap-1">{WEEKDAYS.map((d, i) => <Button key={d} className="!px-0 text-sm" aria-pressed={days.includes(i)} kind={days.includes(i) ? 'primary' : 'soft'} onClick={() => setDays(days.includes(i) ? days.filter((x) => x !== i) : [...days, i])}>{d}</Button>)}</div>
      <Field label="Calorie nei giorni ridotti (kcal)" name="kcal" inputMode="numeric" defaultValue={g.lowKcal ?? Math.round(g.kcal / 40) * 10} hint={`Proposta iniziale: un quarto dell’obiettivo (${energy(g.kcal)}). È una scelta dell’app: cambiala con il parere di un professionista.`} /></>}
    <Button type="submit" className="justify-self-start">Salva schema</Button>
  </Form>}</Card>
}
