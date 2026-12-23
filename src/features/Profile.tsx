import { ArrowDown, ArrowUp, Download, Lock, Plus, Trash2, Upload } from 'lucide-react'
import { useEffect, useState } from 'react'
import { exportBackup, readBackup, type Content } from '../db/backup'
import { today, toLocalInput } from '../domain/dates'
import { ACTIVITY, ageOf, bmi, GOALS, MIN_AGE, suggest, type Targets } from '../domain/energy'
import { ics } from '../domain/fasting'
import { download } from '../services/files'
import { askPermission, canNotify } from '../services/notify'
import { ITERATIONS, MIN_PASSWORD } from '../security/crypto'
import { energy, fmt, fromUser, lastWeight, profile, saveSettings, settings, store, toUser, unitName, useRoute, useStore, go } from '../state'
import { Button, Card, Check, Confirm, Field, Form, IconButton, need, Note, optional, Page, run, Select, show, Tabs, toast } from '../ui/kit'
import { WIDGETS, type Goals, type Profile as P, type Settings } from '../validation/schemas'
import { COFID_URL, USDA_URL } from './food'
import { PasswordField, readNewPassword } from './Login'

const TABS = [['obiettivi', 'Profilo e obiettivi'], ['preferenze', 'Preferenze'], ['sicurezza', 'Sicurezza e backup'], ['info', 'Fonti e limiti']] as const
type Tab = (typeof TABS)[number][0]
export default function Profile() {
  const t = useRoute().params.get('t') as Tab
  const tab = TABS.some(([x]) => x === t) ? t : 'obiettivi'
  return <Page title="Profilo"><Tabs label="Sezione" tabs={TABS} value={tab} onChange={(x) => go(`profilo?t=${x}`)} />{{ obiettivi: <Targeting />, preferenze: <Preferences />, sicurezza: <Security />, info: <About /> }[tab]}</Page>
}

function Targeting() {
  const s = useStore()
  const p = profile(), kg = lastWeight()
  const goals = s.all('goals').sort((a, b) => a.validFrom.localeCompare(b.validFrom) || a.updatedAt - b.updatedAt)
  const g = goals.filter((x) => x.validFrom <= today()).at(-1)
  const [proposal, setProposal] = useState<Targets | null>(null)
  const adult = p ? ageOf(p.birthYear) > MIN_AGE : false
  const sug = p && kg && adult ? suggest(p, kg) : null
  const lowWeight = p?.targetWeight && bmi(p.targetWeight, p.height) < 18.5
  return <div className="grid items-start gap-4 lg:grid-cols-2">
    <Card title="Dati personali"><Form key={p?.updatedAt ?? 0} submit={async (f) => {
      const cm = fromUser(need(f, 'height', 'Altezza', 30, 250), 'cm'), w = fromUser(need(f, 'weight', 'Peso attuale', 30, 900), 'kg'), tw = optional(f, 'target', 'Peso obiettivo', 900)
      const row: Omit<P, 'id' | 'updatedAt'> = { birthYear: need(f, 'birth', 'Anno di nascita', 1900, new Date().getFullYear()), sex: f.get('sex') as 'M', height: cm, activity: Number(f.get('activity')), goal: f.get('goal') as 'dimagrire', targetWeight: tw && fromUser(tw, 'kg') }
      const age = ageOf(row.birthYear)
      const changes: Parameters<typeof store.apply>[0] = [{ table: 'profile', row }]
      if (!kg || Math.abs(kg - w) > 0.05) changes.push({ table: 'bodyEntries', row: { date: today(), type: 'Peso', value: w } })
      const next = age > MIN_AGE ? suggest(row, w).targets : null
      if (next && !goals.length) changes.push({ table: 'goals', row: { ...next, validFrom: today() } })
      await store.apply(changes)
      setProposal(goals.length ? next : null)
      toast(next && !goals.length ? 'Profilo salvato, obiettivi calcolati' : 'Profilo salvato')
    }}>
      <div className="grid grid-cols-2 gap-3"><Field label="Anno di nascita" name="birth" inputMode="numeric" defaultValue={p?.birthYear} /><label className="text-sm font-medium">Sesso (per la formula)<select name="sex" defaultValue={p?.sex ?? 'F'} className="field mt-1"><option value="F">Femmina</option><option value="M">Maschio</option></select></label>
        <Field label={`Altezza (${unitName('cm')})`} name="height" inputMode="decimal" defaultValue={p && show(Math.round(toUser(p.height, 'cm') * 10) / 10)} /><Field label={`Peso attuale (${unitName('kg')})`} name="weight" inputMode="decimal" defaultValue={kg && show(Math.round(toUser(kg, 'kg') * 10) / 10)} />
        <Field label={`Peso obiettivo (${unitName('kg')})`} name="target" inputMode="decimal" defaultValue={p?.targetWeight && show(Math.round(toUser(p.targetWeight, 'kg') * 10) / 10)} hint="Facoltativo" /></div>
      <label className="text-sm font-medium">Attività quotidiana<select name="activity" defaultValue={p?.activity ?? 1.4} className="field mt-1">{ACTIVITY.map((a) => <option key={a.value} value={a.value}>{a.label}: {a.hint.toLowerCase()}</option>)}</select></label>
      <label className="text-sm font-medium">Obiettivo<select name="goal" defaultValue={p?.goal ?? 'equilibrio'} className="field mt-1">{Object.entries(GOALS).map(([k, x]) => <option key={k} value={k}>{x.label}</option>)}</select></label>
      <Button type="submit" kind="primary">Salva profilo</Button>
      {lowWeight && <Note tone="warn">Il peso obiettivo corrisponde a un IMC sotto 18,5, cioè sottopeso per un adulto. Parlane con un medico prima di seguirlo.</Note>}
      {p && !adult && <Note tone="warn">La formula vale per gli adulti dai {MIN_AGE} anni. Non calcolo obiettivi automatici: chiedi al pediatra o a un dietista e scrivili qui accanto.</Note>}
    </Form></Card>
    <Card title="Obiettivi giornalieri"><GoalForm key={(g?.updatedAt ?? 0) + (proposal ? 'p' : '')} goal={g} fill={proposal ?? undefined} bmr={sug?.bmr} />
      {sug && !proposal && <Button kind="ghost" className="mt-2" onClick={() => setProposal(sug.targets)}>Ricalcola dai miei dati</Button>}</Card>
    {sug && p && <Card title="Come sono calcolati" className="lg:col-span-2"><div className="grid gap-3">
      <p><strong>Metabolismo a riposo: {energy(sug.bmr)}.</strong> 10 × {fmt(kg!, 1)} kg + 6,25 × {fmt(p.height)} cm − 5 × {ageOf(p.birthYear)} anni {p.sex === 'M' ? '+ 5' : '− 161'}. Formula di Mifflin-St Jeor (1990, <a className="underline" href="https://pubmed.ncbi.nlm.nih.gov/2305711/" target="_blank" rel="noreferrer">PMID 2305711</a>).</p>
      <p><strong>Fabbisogno stimato: {energy(sug.need)}.</strong> Metabolismo × {fmt(p.activity, 2)}, livello di attività scelto entro gli intervalli FAO/OMS (<a className="underline" href="https://www.fao.org/4/y5686e/y5686e07.htm" target="_blank" rel="noreferrer">rapporto 2001</a>).</p>
      <p><strong>{GOALS[p.goal].label}.</strong> {GOALS[p.goal].note} Grassi 30% dell’energia, dentro l’intervallo EFSA 20–35%; il resto carboidrati. Fibre 25 g e acqua {p.sex === 'M' ? '2,5' : '2'} litri: valori EFSA per adulti (l’acqua comprende quella degli alimenti).</p>
      <Note>È una stima di partenza: sulla singola persona può sbagliare di centinaia di kcal. Correggila con l’andamento reale del peso. Non è una prescrizione medica.</Note></div></Card>}
  </div>
}

function GoalForm({ goal, fill, bmr }: { goal?: Goals; fill?: Targets; bmr?: number }) {
  const v = fill ?? goal
  const [k, setK] = useState(show(v?.kcal)), [pr, setP] = useState(show(v?.protein)), [c, setC] = useState(show(v?.carbs)), [fa, setF] = useState(show(v?.fat))
  const n = (x: string) => Number(x.replace(',', '.')) || 0
  const macro = n(pr) * 4 + n(c) * 4 + n(fa) * 9
  return <Form submit={async (f) => {
    const row = { kcal: need(f, 'kcal', 'Calorie', 1, 10000), protein: need(f, 'protein', 'Proteine', 0, 1000), carbs: need(f, 'carbs', 'Carboidrati', 0, 2000), fat: need(f, 'fat', 'Grassi', 0, 1000), fiber: need(f, 'fiber', 'Fibre', 0, 200), water: need(f, 'water', 'Acqua', 0, 10000), weekendKcal: optional(f, 'weekend', 'Calorie nel weekend', 10000) || undefined }
    // I giorni passati mantengono gli obiettivi di allora
    await store.put('goals', { ...row, id: goal?.validFrom === today() ? goal.id : undefined, validFrom: today(), lowDays: goal?.lowDays, lowKcal: goal?.lowKcal })
    toast('Obiettivi salvati da oggi')
  }}>
    {fill && <Note tone="warn">Valori ricalcolati, non ancora salvati.</Note>}
    <div className="grid grid-cols-2 gap-3"><Field label="Calorie (kcal)" name="kcal" inputMode="numeric" value={k} onChange={(e) => setK(e.target.value)} /><Field label="Weekend (kcal)" name="weekend" inputMode="numeric" defaultValue={show(goal?.weekendKcal)} hint="Vuoto: come gli altri giorni" />
      <Field label="Proteine (g)" name="protein" inputMode="numeric" value={pr} onChange={(e) => setP(e.target.value)} /><Field label="Carboidrati (g)" name="carbs" inputMode="numeric" value={c} onChange={(e) => setC(e.target.value)} /><Field label="Grassi (g)" name="fat" inputMode="numeric" value={fa} onChange={(e) => setF(e.target.value)} /><Field label="Fibre (g)" name="fiber" inputMode="numeric" defaultValue={show(v?.fiber ?? 25)} /><Field label="Acqua (ml)" name="water" inputMode="numeric" defaultValue={show(v?.water ?? 2000)} /></div>
    {n(k) > 0 && macro > 0 && Math.abs(macro / n(k) - 1) > 0.05 && <Note tone="warn">I macronutrienti scritti valgono {fmt(macro)} kcal, non {fmt(n(k))}.</Note>}
    {bmr && n(k) > 0 && n(k) < bmr && <Note tone="warn">L’obiettivo è sotto il metabolismo a riposo stimato ({fmt(bmr)} kcal). Seguilo solo con un medico o un dietista.</Note>}
    <Button type="submit" kind="primary">Salva obiettivi</Button>
  </Form>
}

const WIDGET_NAMES: Record<(typeof WIDGETS)[number], string> = { calorie: 'Calorie', macro: 'Macronutrienti', acqua: 'Acqua', digiuno: 'Digiuno', attivita: 'Attività', peso: 'Peso', analisi: 'Analisi' }
const move = <T,>(xs: T[], i: number, d: number) => { const y = [...xs]; [y[i], y[i + d]] = [y[i + d], y[i]]; return y }
function Preferences() {
  useStore()
  const c = settings()
  const set = (x: Partial<Settings>) => void saveSettings(x)
  const notify = async (x: Partial<Settings['notify']>) => { if (Object.values(x)[0] && !(await askPermission())) toast('Il browser ha negato le notifiche. Puoi consentirle dalle impostazioni del sito.', { bad: true }); set({ notify: { ...settings().notify, ...x } }) }
  return <div className="grid items-start gap-4 lg:grid-cols-2">
    <Card title="Aspetto e unità"><div className="grid grid-cols-2 gap-3"><Select label="Tema" value={c.theme} onChange={(v) => set({ theme: v as 'auto' })} options={[['auto', 'Automatico'], ['light', 'Chiaro'], ['dark', 'Scuro']]} /><Select label="Energia" value={c.energy} onChange={(v) => set({ energy: v as 'kcal' })} options={[['kcal', 'kcal'], ['kJ', 'kJ']]} /><Select label="Peso" value={c.weight} onChange={(v) => set({ weight: v as 'kg' })} options={[['kg', 'kg'], ['lb', 'libbre']]} /><Select label="Lunghezza" value={c.length} onChange={(v) => set({ length: v as 'cm' })} options={[['cm', 'cm'], ['in', 'pollici']]} /><Select label="Bicchiere d’acqua" value={c.waterStep} onChange={(v) => set({ waterStep: Number(v) })} options={[100, 150, 200, 250, 300, 330, 500].map((x) => [x, `${x} ml`] as const)} /></div></Card>
    <Card title="Calcoli"><Check label="Includi i valori stimati nei totali" hint="Open Food Facts stima alcuni valori dagli ingredienti. Di solito restano esclusi e segnalati." checked={c.includeEstimates} onChange={(v) => set({ includeEstimates: v })} /><Check label="Aggiungi le calorie dell’attività all’obiettivo" hint="Sconsigliato se il livello di attività nel profilo comprende già lo sport: conteresti due volte." checked={c.addActivity} onChange={(v) => set({ addActivity: v })} /></Card>
    <Card title="Pasti"><ul>{c.meals.map((m, i) => <li key={m.id} className="flex items-center gap-1 py-0.5"><input aria-label={`Nome del pasto ${i + 1}`} defaultValue={m.name} className="field" onBlur={(e) => { const name = e.target.value.trim(); if (!name) e.target.value = m.name; else if (name !== m.name) set({ meals: c.meals.map((x) => (x.id === m.id ? { ...x, name } : x)) }) }} /><IconButton label={`Sposta su ${m.name}`} disabled={!i} onClick={() => set({ meals: move(c.meals, i, -1) })}><ArrowUp size={18} /></IconButton><IconButton label={`Sposta giù ${m.name}`} disabled={i === c.meals.length - 1} onClick={() => set({ meals: move(c.meals, i, 1) })}><ArrowDown size={18} /></IconButton><IconButton label={`Elimina ${m.name}`} disabled={c.meals.length === 1} onClick={() => set({ meals: c.meals.filter((x) => x.id !== m.id) })}><Trash2 size={18} /></IconButton></li>)}</ul>
      <Button className="mt-2" onClick={() => set({ meals: [...c.meals, { id: crypto.randomUUID(), name: 'Nuovo pasto' }] })}><Plus size={18} aria-hidden />Aggiungi pasto</Button><Note>Eliminando un pasto, gli alimenti già registrati restano nel diario sotto “Altro pasto”.</Note></Card>
    <Card title="Schermata Oggi"><ul>{[...c.widgets, ...WIDGETS.filter((w) => !c.widgets.includes(w))].map((w) => { const i = c.widgets.indexOf(w); return <li key={w} className="flex items-center"><div className="grow"><Check label={WIDGET_NAMES[w]} checked={i >= 0} onChange={(v) => set({ widgets: v ? [...c.widgets, w] : c.widgets.filter((x) => x !== w) })} /></div><IconButton label={`Sposta su ${WIDGET_NAMES[w]}`} disabled={i <= 0} onClick={() => set({ widgets: move(c.widgets, i, -1) })}><ArrowUp size={18} /></IconButton><IconButton label={`Sposta giù ${WIDGET_NAMES[w]}`} disabled={i < 0 || i === c.widgets.length - 1} onClick={() => set({ widgets: move(c.widgets, i, 1) })}><ArrowDown size={18} /></IconButton></li> })}</ul></Card>
    <Card title="Avvisi" className="lg:col-span-2">{!canNotify() ? <Note>Questo browser non supporta le notifiche.</Note> : <div className="grid gap-3"><Check label="Fine del digiuno" checked={c.notify.fasting} onChange={(v) => void notify({ fasting: v })} />
      <div className="grid gap-3 sm:grid-cols-2"><Field label="Diario vuoto: avvisami alle" type="time" value={c.notify.diary ?? ''} onChange={(e) => void notify({ diary: e.target.value || undefined })} /><Select label="Acqua: avvisami dopo" value={c.notify.water ?? ''} onChange={(v) => void notify({ water: v ? Number(v) : undefined })} options={[['', 'Mai'], [1, '1 ora'], [2, '2 ore'], [3, '3 ore'], [4, '4 ore']]} /></div></div>}
      <Note>Gli avvisi arrivano solo con l’app aperta e sbloccata. Per un promemoria sempre attivo usa il calendario del telefono.</Note><Button className="mt-2" onClick={() => { const [h, m] = (c.notify.diary ?? '20:30').split(':').map(Number); const d = new Date(); d.setHours(h, m, 0, 0); download('promemoria-diario.ics', ics('Compila il diario alimentare', d, { daily: true }), 'text/calendar') }}><Download size={18} aria-hidden />Promemoria quotidiano per il calendario</Button></Card>
  </div>
}

function Security() {
  const s = useStore()
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const [usage, setUsage] = useState(0)
  const [plain, setPlain] = useState(false)
  useEffect(() => { void navigator.storage?.persisted?.().then(setPersisted); void navigator.storage?.estimate?.().then((e) => setUsage(e.usage ?? 0)) }, [s.version])
  const last = settings().lastBackup
  const save = async (pw: string | null, photos: boolean) => { const text = await exportBackup(store, pw, photos); download(`nutritrack-backup-${toLocalInput(new Date()).replace(/[T:]/g, '-')}${pw === null ? '-NON-CIFRATO' : ''}.json`, text, 'application/json'); await saveSettings({ lastBackup: Date.now() }) }
  return <div className="grid items-start gap-4 lg:grid-cols-2">
    <Card title="Crea un backup"><Form submit={async (f) => { await save(readNewPassword(f), !!f.get('photos')); toast('Backup creato: spostalo in un posto sicuro') }}>
      <p className="text-soft">Ultimo backup: {last ? new Date(last).toLocaleDateString('it-IT', { dateStyle: 'long' }) : 'mai'}.</p>{(!last || Date.now() - last > 14 * 864e5) && <Note tone="warn">Se perdi il dispositivo o cancelli i dati del browser, senza backup il diario è perso.</Note>}
      <PasswordField name="new" label="Password del backup" isNew hint="Scegline una che ricorderai. Può essere diversa da quella dell’app: se le dimentichi entrambe, il backup non si apre." /><PasswordField name="again" label="Ripeti la password" isNew />
      <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="photos" defaultChecked className="size-5 accent-brand" />Includi le foto</label>
      <Button type="submit" kind="primary"><Download size={18} aria-hidden />Scarica backup cifrato</Button><Button kind="ghost" onClick={() => setPlain(true)}>Esporta senza cifratura…</Button></Form></Card>
    <RestoreCard />
    <Card title="Cambia password"><Form submit={async (f) => { const n = readNewPassword(f); if (!(await store.changePassword(String(f.get('old')), n))) throw new Error('La password attuale è errata.'); toast('Password cambiata') }}><PasswordField name="old" label="Password attuale" /><PasswordField name="new" label="Nuova password" isNew hint={`Almeno ${MIN_PASSWORD} caratteri.`} /><PasswordField name="again" label="Ripeti la nuova password" isNew /><Button type="submit" kind="primary">Cambia password</Button><Note>I backup già creati continuano ad aprirsi con la loro password.</Note></Form></Card>
    <Card title="Blocco e archivio"><div className="grid gap-4"><Select label="Blocca dopo inattività" value={settings().lockMinutes} onChange={(v) => void saveSettings({ lockMinutes: Number(v) })} options={[1, 2, 5, 10, 15, 30, 60].map((m) => [m, `${m} ${m === 1 ? 'minuto' : 'minuti'}`] as const)} /><Button onClick={() => store.lock()}><Lock size={18} aria-hidden />Blocca adesso</Button>
      <Note>Spazio usato: circa {fmt(usage / 1e6, 1)} MB. {persisted ? 'Il browser ha promesso di non cancellare i dati da solo.' : 'Il browser potrebbe cancellare i dati se lo spazio finisce: installa l’app e fai backup regolari.'}</Note>{persisted === false && <Button onClick={() => void navigator.storage.persist().then((x) => { setPersisted(x); if (!x) toast('Il browser non lo concede ora. Di solito accetta dopo l’installazione dell’app.') })}>Chiedi di conservare i dati</Button>}
      <Note>Cifratura AES-256-GCM; chiave derivata dalla password con PBKDF2-SHA-256, {fmt(ITERATIONS)} iterazioni. Restano visibili solo numero e dimensione dei record. La protezione non copre un dispositivo già infetto o lasciato sbloccato.</Note></div></Card>
    {plain && <Confirm title="Backup senza cifratura" action="Scarica in chiaro" onClose={() => setPlain(false)} onConfirm={() => void run(() => save(null, false))}>Chiunque apra questo file leggerà pasti, peso, misure e note. Non caricarlo online e non inviarlo per email. Le foto non sono incluse.</Confirm>}
  </div>
}

function RestoreCard() {
  const [c, setC] = useState<Content | null>(null)
  const [mode, setMode] = useState<'unisci' | 'sostituisci'>('unisci')
  const live = c?.rows.filter((r) => !r.deleted) ?? []
  return <Card title="Ripristina o sincronizza">{!c ? <Form submit={async (f) => { const file = f.get('file') as File; if (!file?.size) throw new Error('Scegli il file di backup.'); setC(await readBackup(await file.text(), String(f.get('pw')))) }}><p className="text-soft">Per portare i dati da un dispositivo all’altro, crea un backup sul primo e uniscilo qui.</p><label className="text-sm font-medium">File di backup<input type="file" name="file" accept=".json,application/json" className="field mt-1" /></label><PasswordField name="pw" label="Password del backup" hint="Vuota se il file non è cifrato." /><Button type="submit"><Upload size={18} aria-hidden />Controlla il file</Button></Form>
    : <Form submit={async (f) => {
      if (mode === 'sostituisci') {
        const pw = String(f.get('current'))
        if (!(await store.verifyPassword(pw))) throw new Error('La password dell’app è errata.')
        download(`nutritrack-prima-del-ripristino-${toLocalInput(new Date()).replace(/[T:]/g, '-')}.json`, await exportBackup(store, pw, true), 'application/json')
      }
      const n = await store.restore(c.rows, c.photos, mode)
      setC(null); toast(mode === 'unisci' ? `Unione completata: ${n} record aggiornati` : 'Dati sostituiti. La copia precedente è nei download')
    }}>
      <p>File integro, creato il <strong>{new Date(c.createdAt).toLocaleString('it-IT', { dateStyle: 'long', timeStyle: 'short' })}</strong>: {live.length} record{c.photos ? `, ${c.photos.length} foto` : ', senza foto'}.</p>
      <Select label="Cosa fare" value={mode} onChange={(v) => setMode(v as 'unisci')} options={[['unisci', 'Unisci ai dati presenti'], ['sostituisci', 'Sostituisci tutto']]} />
      {mode === 'unisci' ? <Note>Se lo stesso elemento è cambiato su entrambi i dispositivi, resta la modifica più recente. Serve che data e ora siano corrette su entrambi.</Note> : <><Note tone="warn">I dati attuali verranno rimpiazzati. Prima scarico una copia cifrata con la password dell’app.{!c.photos && ' Il backup è senza foto: quelle su questo dispositivo restano.'}</Note><PasswordField name="current" label="Password dell’app per confermare" /></>}
      <Button type="submit" kind={mode === 'unisci' ? 'primary' : 'danger'}>{mode === 'unisci' ? 'Unisci' : 'Sostituisci i dati'}</Button><Button kind="ghost" onClick={() => setC(null)}>Annulla</Button></Form>}</Card>
}

const SOURCES: [string, string, string][] = [
  ['Prodotti confezionati', '© contributori di Open Food Facts, licenza ODbL', 'https://world.openfoodfacts.org/'],
  ['Alimenti generici', 'Anses, tabella Ciqual 2025, CC BY 4.0. Nomi italiani tradotti e selezione ridotta per l’app', 'https://ciqual.anses.fr/'],
  ['Alimenti generici e valori mancanti in Ciqual', 'CoFID 2021, Public Health England. Contains public sector information licensed under the Open Government Licence v3.0. Dati selezionati, tradotti e convertiti per l’app', COFID_URL],
  ['Alimenti generici e valori mancanti in Ciqual', 'U.S. Department of Agriculture, FoodData Central, SR Legacy, aprile 2018, CC0. Dati selezionati, tradotti e convertiti per l’app', USDA_URL],
  ['Metabolismo a riposo', 'Mifflin e altri, 1990', 'https://pubmed.ncbi.nlm.nih.gov/2305711/'],
  ['Livelli di attività', 'FAO/OMS/UNU, 2001', 'https://www.fao.org/4/y5686e/y5686e07.htm'],
  ['Riferimenti per vitamine e minerali', 'Regolamento UE 1169/2011, allegato XIII', 'https://eur-lex.europa.eu/legal-content/IT/TXT/?uri=CELEX:32011R1169'],
  ['Carboidrati, grassi, fibre e acqua', 'EFSA, 2010', 'https://www.efsa.europa.eu/en/press/news/nda100326'],
  ['Proteine', 'EFSA, 2012', 'https://www.efsa.europa.eu/en/press/news/120209'],
  ['Consumo dell’attività fisica', 'Compendium of Physical Activities, 2024', 'https://pacompendium.com/'],
]
function About() {
  return <><Card title="Limiti"><ul className="grid list-disc gap-2 pl-5"><li>NutriTrack è un diario personale. Non fa diagnosi e non sostituisce medico o dietista.</li><li>Un dato mancante è indicato con “—” e non vale zero. I totali dicono per quanti alimenti il dato è noto.</li><li>I dati di Open Food Facts sono inseriti dagli utenti: controlla l’etichetta.</li><li>Gli alimenti generici sono medie di prodotti francesi, britannici o statunitensi, secondo la tabella indicata accanto a ogni valore.</li><li>Dati e foto restano su questo dispositivo. Escono solo il codice o le parole che cerchi online e i file che esporti tu.</li></ul></Card>
    <Card title="Fonti"><ul>{SOURCES.map(([a, b, u]) => <li key={a} className="border-t border-line py-2 first:border-t-0"><strong className="font-medium">{a}</strong><br /><a className="text-brand underline" href={u} target="_blank" rel="noreferrer">{b}</a></li>)}</ul></Card></>
}
