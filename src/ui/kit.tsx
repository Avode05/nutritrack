import { X } from 'lucide-react'
import { useEffect, useId, useRef, useState, useSyncExternalStore, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react'

const STYLE = {
  primary: 'btn-glow bg-brand text-on-brand hover:brightness-110', soft: 'btn-glass text-ink hover:bg-tint', ghost: 'text-brand hover:bg-tint', danger: 'border border-bad text-bad hover:bg-well',
}
export function Button({ kind = 'soft', className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: keyof typeof STYLE }) {
  return <button type="button" {...p} className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 py-2 font-medium transition ${STYLE[kind]} ${className}`} />
}
export function IconButton({ label, className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return <button type="button" aria-label={label} title={label} {...p} className={`inline-grid size-11 shrink-0 place-items-center rounded-full text-soft transition hover:bg-well hover:text-ink ${className}`} />
}
export function Card({ title, action, children, className = '' }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`glass min-w-0 rounded-3xl p-4 sm:p-5 ${className}`}>
      {(title || action) && <div className="mb-3 flex min-h-8 items-center justify-between gap-2">{title && <h2 className="text-lg font-semibold">{title}</h2>}{action}</div>}
      {children}
    </section>
  )
}
export function Page({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  useEffect(() => { document.title = `${title} · NutriTrack` }, [title])
  return <><header className="mb-5 flex flex-wrap items-center justify-between gap-3"><h1 className="glass-text text-3xl font-semibold tracking-tight">{title}</h1>{action}</header><div className="grid gap-4">{children}</div></>
}
export function Field({ label, hint, className = '', ...p }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: ReactNode }) {
  const id = useId()
  return <div className={className}><label htmlFor={id} className="mb-1 block text-sm font-medium">{label}</label><input id={id} autoComplete="off" aria-describedby={hint ? id + 'h' : undefined} {...p} className="field" />{hint && <p id={id + 'h'} className="mt-1 text-sm text-soft">{hint}</p>}</div>
}
export function Select({ label, options, className = '', value, onChange }: { label: string; options: readonly (readonly [string | number, string])[]; className?: string; value: string | number; onChange: (v: string) => void }) {
  const id = useId()
  return <div className={className}><label htmlFor={id} className="mb-1 block text-sm font-medium">{label}</label><select id={id} value={value} onChange={(e) => onChange(e.target.value)} className="field">{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
}
export function Check({ label, hint, checked, onChange }: { label: string; hint?: ReactNode; checked: boolean; onChange: (v: boolean) => void }) {
  return <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2"><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="switch" /><span>{label}{hint && <span className="block text-sm text-soft">{hint}</span>}</span></label>
}
export function Tabs<T extends string>({ label, tabs, value, onChange }: { label: string; tabs: readonly (readonly [T, string])[]; value: T; onChange: (v: T) => void }) {
  return <div role="group" aria-label={label} className="btn-glass flex flex-wrap gap-1 rounded-3xl p-1">{tabs.map(([id, l]) => <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)} className={`min-h-10 grow whitespace-nowrap rounded-full px-3 text-sm font-medium transition ${value === id ? 'pill-on text-brand' : 'text-soft hover:text-ink'}`}>{l}</button>)}</div>
}
export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal() }, [])
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { if (e.target === ref.current) { e.preventDefault(); onClose() } }} onClick={(e) => { if (e.target === ref.current) onClose() }}
      className={`fixed inset-x-0 bottom-0 top-auto m-0 max-h-[92dvh] w-full max-w-none overflow-y-auto glass-sheet rounded-t-3xl text-ink sm:inset-0 sm:m-auto sm:h-fit sm:rounded-3xl ${wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'}`}>
      <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="mb-4 flex items-center justify-between gap-3"><h2 id={id} className="text-xl font-semibold">{title}</h2><IconButton label="Chiudi" onClick={onClose}><X size={20} /></IconButton></div>
        {children}
      </div>
    </dialog>
  )
}
export function Confirm({ title, children, action, onConfirm, onClose }: { title: string; children: ReactNode; action: string; onConfirm: () => void; onClose: () => void }) {
  return <Modal title={title} onClose={onClose}><div className="text-soft">{children}</div><div className="mt-5 flex flex-wrap justify-end gap-2"><Button onClick={onClose}>Annulla</Button><Button kind="danger" onClick={() => { onConfirm(); onClose() }}>{action}</Button></div></Modal>
}
export function Bar({ value, goal, color = 'var(--brand)', label }: { value: number; goal: number; color?: string; label: string }) {
  const r = goal > 0 ? value / goal : 0
  return <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round(r * 100))} aria-valuetext={`${Math.round(r * 100)}%`} className="h-2 overflow-hidden rounded-full bg-well"><div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${Math.min(100, r * 100)}%`, background: color }} /></div>
}
export const Empty = ({ children, action }: { children: ReactNode; action?: ReactNode }) => <div className="grid justify-items-center gap-3 rounded-xl bg-well px-4 py-8 text-center text-soft"><p className="max-w-prose">{children}</p>{action}</div>
export const Note = ({ children, tone = 'soft' }: { children: ReactNode; tone?: 'soft' | 'warn' | 'bad' }) => <p role={tone === 'bad' ? 'alert' : undefined} className={`text-sm ${{ soft: 'text-soft', warn: 'text-warn', bad: 'text-bad' }[tone]}`}>{children}</p>
export const Busy = ({ children = 'Caricamento…' }: { children?: ReactNode }) => <p role="status" className="animate-pulse py-6 text-center text-soft">{children}</p>

// Messaggi temporanei
type Toast = { id: number; text: string; bad?: boolean; action?: { label: string; run: () => void }; sticky?: boolean }
let toasts: Toast[] = []
const subs = new Set<() => void>()
const setToasts = (t: Toast[]) => { toasts = t; subs.forEach((f) => f()) }
export function toast(text: string, o: Omit<Toast, 'id' | 'text'> = {}) {
  const id = Date.now() + Math.random()
  setToasts([...toasts.filter((t) => t.sticky), { id, text, ...o }])
  if (!o.sticky) setTimeout(() => setToasts(toasts.filter((t) => t.id !== id)), o.action || o.bad ? 8000 : 3500)
}
export function Toasts() {
  const list = useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f) } }, () => toasts)
  const ref = useRef<HTMLDivElement>(null)
  // Il livello "popover" tiene i messaggi sopra le finestre modali
  useEffect(() => { const el = ref.current; if (!el?.showPopover) return; if (el.matches(':popover-open')) el.hidePopover(); if (list.length) el.showPopover() }, [list])
  return (
    <div ref={ref} popover="manual" role="status" className="fixed inset-x-0 bottom-24 top-auto m-0 mx-auto w-fit max-w-[92vw] bg-transparent p-0 md:bottom-6">
      <div className="grid gap-2">{list.map((t) => (
        <div key={t.id} className={`flex items-center gap-3 rounded-3xl px-4 py-2 shadow-lg ${t.bad ? 'bg-bad text-card' : 'bg-ink text-bg'}`}><span className="py-1">{t.text}</span>
          {t.action && <button type="button" className="min-h-10 px-2 font-semibold underline" onClick={() => { t.action!.run(); setToasts(toasts.filter((x) => x.id !== t.id)) }}>{t.action.label}</button>}
          {t.sticky && <button type="button" aria-label="Chiudi" className="min-h-10 px-1" onClick={() => setToasts(toasts.filter((x) => x.id !== t.id))}><X size={18} /></button>}
        </div>))}</div>
    </div>
  )
}
/** Esegue un'azione asincrona mostrando l'eventuale errore. Restituisce `undefined` se è fallita. */
export async function run<T>(f: () => Promise<T>, ok?: string): Promise<T | undefined> {
  try { const r = await f(); if (ok) toast(ok); return r } catch (e) { toast(messageOf(e), { bad: true }); return undefined }
}
export function messageOf(e: unknown) {
  const x = e as Error
  if (x?.name === 'ZodError') return 'Alcuni valori non sono validi. Controlla i campi e riprova.'
  if (x?.name === 'QuotaExceededError') return 'Spazio esaurito sul dispositivo: la modifica non è stata salvata.'
  return x?.message || 'Operazione non riuscita.'
}
/** Numero scritto all'italiana. `undefined` se vuoto, NaN se non è un numero. */
export function num(s: FormDataEntryValue | null | undefined) {
  const t = String(s ?? '').trim()
  if (!t) return undefined
  return /^\d+([.,]\d+)?$/.test(t) ? Number(t.replace(',', '.')) : NaN
}
export const show = (v: number | undefined) => (v === undefined ? '' : String(Math.round(v * 1000) / 1000).replace('.', ','))
/** Form non controllato: `submit` riceve i campi e può lanciare un errore da mostrare. */
export function Form({ submit, children, className = 'grid gap-4' }: { submit: (f: FormData) => Promise<unknown> | unknown; children: ReactNode; className?: string }) {
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <form noValidate className={className} onSubmit={async (e) => { e.preventDefault(); e.stopPropagation(); if (busy) return; setErr(''); setBusy(true); try { await submit(new FormData(e.currentTarget)) } catch (x) { setErr(messageOf(x)) } finally { setBusy(false) } }}>
      <fieldset disabled={busy} className="contents">{children}</fieldset>
      {err && <Note tone="bad">{err}</Note>}
    </form>
  )
}
/** Legge un numero obbligatorio tra min e max, con un messaggio chiaro. */
export function need(f: FormData, name: string, label: string, min: number, max: number) {
  const v = num(f.get(name))
  if (v === undefined || Number.isNaN(v) || v < min || v > max) throw new Error(`${label}: inserisci un numero tra ${show(min)} e ${show(max)}.`)
  return v
}
export function optional(f: FormData, name: string, label: string, max = 1e6) {
  const v = num(f.get(name))
  if (v !== undefined && (Number.isNaN(v) || v > max)) throw new Error(`${label}: valore non valido.`)
  return v
}
