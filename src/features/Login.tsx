import { Eye, EyeOff, ShieldCheck } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { starterRecipes } from '../data/starter'
import { readBackup } from '../db/backup'
import { MIN_PASSWORD } from '../security/crypto'
import { store } from '../state'
import { Busy, Button, Check, Form, IconButton, Modal, Note } from '../ui/kit'
import type { Stored } from '../validation/schemas'

export function PasswordField({ name, label, isNew, hint, autoFocus }: { name: string; label: string; isNew?: boolean; hint?: string; autoFocus?: boolean }) {
  const [on, setOn] = useState(false)
  const id = useId()
  return <div><label htmlFor={id} className="mb-1 block text-sm font-medium">{label}</label>
    <div className="relative"><input id={id} name={name} type={on ? 'text' : 'password'} autoComplete={isNew ? 'new-password' : 'current-password'} autoCapitalize="none" spellCheck={false} autoFocus={autoFocus} aria-describedby={hint ? id + 'h' : undefined} className="field !pr-12" />
      <IconButton label={on ? 'Nascondi password' : 'Mostra password'} onClick={() => setOn(!on)} className="!absolute right-0 top-0">{on ? <EyeOff size={20} /> : <Eye size={20} />}</IconButton></div>
    {hint && <p id={id + 'h'} className="mt-1 text-sm text-soft">{hint}</p>}</div>
}
export function readNewPassword(f: FormData, a = 'new', b = 'again') {
  const p = String(f.get(a) ?? '')
  if (p.length < MIN_PASSWORD) throw new Error(`La password deve avere almeno ${MIN_PASSWORD} caratteri.`)
  if (p !== f.get(b)) throw new Error('Le due password non coincidono.')
  return p
}
/** updatedAt bassissimo: nell'unione con un altro dispositivo non vincono mai sulle tue modifiche. */
const starters = (): Stored[] => starterRecipes().map((r, n) => ({ table: 'recipes', row: { ...r, id: `base:${n + 1}`, updatedAt: 1 } }))

export function Login() {
  const [exists, setExists] = useState<boolean | null | 'errore'>(null)
  const [view, setView] = useState<'main' | 'restore' | 'lost'>('main')
  useEffect(() => { store.exists().then(setExists, () => setExists('errore')) }, [view])
  return (
    <div className="grid min-h-dvh place-items-center p-4">
      <main className="w-full max-w-md glass-bar rounded-3xl p-6 sm:p-8">
        <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="mb-4 size-14" />
        <h1 className="glass-text text-3xl font-semibold tracking-tight">NutriTrack</h1>
        {exists === null ? <Busy /> : exists === 'errore' ? <Note tone="bad">Il browser non permette di salvare dati qui. Esci dalla navigazione privata o usa un browser recente.</Note>
          : view === 'restore' ? <Restore back={() => setView('main')} />
          : exists ? <>
            <p className="mb-6 mt-1 text-soft">Inserisci la password per aprire il diario.</p>
            <Form submit={async (f) => { if (!(await store.unlock(String(f.get('password'))))) throw new Error('Password errata.') }}>
              <PasswordField name="password" label="Password" autoFocus />
              <Button type="submit" kind="primary">Entra</Button>
            </Form>
            <Button kind="ghost" className="mt-3 w-full" onClick={() => setView('lost')}>Password dimenticata?</Button>
          </> : <>
            <p className="mb-6 mt-1 text-soft">Il tuo diario alimentare, cifrato e solo su questo dispositivo. Scegli una password per iniziare.</p>
            <Form submit={async (f) => { const p = readNewPassword(f); if (!f.get('ok')) throw new Error('Conferma di aver letto l’avviso sulla password.'); await store.create(p, starters()); void navigator.storage?.persist?.() }}>
              <PasswordField name="new" label="Nuova password" isNew hint={`Almeno ${MIN_PASSWORD} caratteri. Una frase di più parole è facile da ricordare e difficile da indovinare.`} />
              <PasswordField name="again" label="Ripeti la password" isNew />
              <label className="flex gap-3 rounded-xl bg-well p-3 text-sm"><input type="checkbox" name="ok" className="mt-0.5 size-5 shrink-0 accent-brand" /><span>Ho capito: <strong>nessuno può recuperare questa password</strong>. Se la dimentico e non ho un backup che so aprire, i dati sono persi.</span></label>
              <Button type="submit" kind="primary"><ShieldCheck size={20} aria-hidden />Crea il diario</Button>
            </Form>
            <Button kind="ghost" className="mt-3 w-full" onClick={() => setView('restore')}>Ho già un backup</Button>
          </>}
      </main>
      {view === 'lost' && <Lost onClose={() => setView('main')} onRestore={() => setView('restore')} />}
    </div>
  )
}

function Lost({ onClose, onRestore }: { onClose: () => void; onRestore: () => void }) {
  const [erase, setErase] = useState(false)
  return <Modal title="Password dimenticata" onClose={onClose}>
    <div className="grid gap-4">
      <p>La password non è salvata da nessuna parte e non esiste un recupero: è ciò che protegge i tuoi dati se qualcuno prende il dispositivo.</p>
      <p>Se hai un backup di cui conosci la password, puoi eliminare questo archivio e ripartire da lì.</p>
      <Check label="Voglio eliminare l’archivio di questo dispositivo" checked={erase} onChange={setErase} />
      {erase && <Form submit={async (f) => { if (String(f.get('word')).trim().toUpperCase() !== 'ELIMINA') throw new Error('Scrivi ELIMINA per confermare.'); await store.destroy(); onRestore() }}>
        <label className="text-sm font-medium">Scrivi ELIMINA per confermare: l’operazione è definitiva<input name="word" autoComplete="off" className="field mt-1" /></label>
        <Button type="submit" kind="danger">Elimina definitivamente</Button>
      </Form>}
    </div>
  </Modal>
}

function Restore({ back }: { back: () => void }) {
  return <>
    <p className="mb-6 mt-1 text-soft">Scegli il file di backup. La password di questo dispositivo può essere diversa da quella del backup.</p>
    <Form submit={async (f) => {
      const file = f.get('file') as File
      if (!file?.size) throw new Error('Scegli il file di backup.')
      const p = readNewPassword(f)
      const c = await readBackup(await file.text(), String(f.get('backup')))
      await store.create(p, c.rows, c.photos ?? [])
      void navigator.storage?.persist?.()
    }}>
      <label className="text-sm font-medium">File di backup<input type="file" name="file" accept=".json,application/json" className="field mt-1" /></label>
      <PasswordField name="backup" label="Password del backup" hint="Lascia vuoto se il backup non è cifrato." />
      <PasswordField name="new" label="Password per questo dispositivo" isNew hint={`Almeno ${MIN_PASSWORD} caratteri.`} />
      <PasswordField name="again" label="Ripeti la password" isNew />
      <Button type="submit" kind="primary">Ripristina</Button>
      <Button kind="ghost" onClick={back}>Indietro</Button>
    </Form>
  </>
}
