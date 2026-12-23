import { Apple, BarChart3, BookOpen, CalendarDays, ChefHat, Lock, Menu, MessageCircle, Sun, Timer, User } from 'lucide-react'
import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { COFID_URL, USDA_URL } from './features/food'
import { Login } from './features/Login'
import { useAutoLock, useReminders } from './features/background'
import { go, settings, store, useRoute, useStore } from './state'
import { Busy, Button, Modal, Note, toast, Toasts } from './ui/kit'

const PAGES = {
  oggi: ['Oggi', Sun, lazy(() => import('./features/Today'))],
  diario: ['Diario', BookOpen, lazy(() => import('./features/Diary'))],
  alimenti: ['Alimenti', Apple, lazy(() => import('./features/Foods'))],
  ricette: ['Ricette', ChefHat, lazy(() => import('./features/Recipes'))],
  piano: ['Pianificazione', CalendarDays, lazy(() => import('./features/Plan'))],
  digiuno: ['Digiuno', Timer, lazy(() => import('./features/Fasting'))],
  progressi: ['Progressi', BarChart3, lazy(() => import('./features/Progress'))],
  profilo: ['Profilo', User, lazy(() => import('./features/Profile'))],
  assistente: ['Assistente', MessageCircle, lazy(() => import('./features/Assistant'))],
} as const
type PageId = keyof typeof PAGES
const IDS = Object.keys(PAGES) as PageId[]
const MOBILE: PageId[] = ['oggi', 'diario', 'alimenti', 'progressi']

class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    return this.state.failed ? <div className="mx-auto grid max-w-md gap-4 p-8 text-center"><h1 className="text-2xl font-semibold">Questa schermata non si è aperta</h1><p className="text-soft">I tuoi dati sono al sicuro nell’archivio. Ricarica l’app per continuare.</p><Button kind="primary" onClick={() => location.reload()}>Ricarica</Button></div> : this.props.children
  }
}

function useTheme() {
  const theme = store.unlocked ? settings().theme : 'dark'
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const set = () => { document.documentElement.dataset.theme = theme === 'auto' ? (mq.matches ? 'dark' : 'light') : theme }
    set()
    mq.addEventListener('change', set)
    return () => mq.removeEventListener('change', set)
  }, [theme])
}

export function App() {
  const s = useStore()
  useTheme()
  const { needRefresh: [update], updateServiceWorker } = useRegisterSW()
  useEffect(() => { if (update) toast('È pronta una nuova versione.', { sticky: true, action: { label: 'Aggiorna', run: () => void updateServiceWorker(true) } }) }, [update, updateServiceWorker])
  return <Guard>{s.unlocked ? <Shell /> : <Login />}<Toasts /></Guard>
}

function NavLink({ id, on, compact, onClick }: { id: PageId; on: boolean; compact?: boolean; onClick?: () => void }) {
  const [label, Icon] = PAGES[id]
  return compact
    ? <a href={`#/${id}`} aria-current={on ? 'page' : undefined} className={`grid min-h-14 content-center justify-items-center gap-0.5 rounded-full text-xs font-medium ${on ? 'pill-on text-brand' : 'text-soft'}`}><Icon size={22} aria-hidden /><span>{label}</span></a>
    : <a href={`#/${id}`} onClick={onClick} aria-current={on ? 'page' : undefined} className={`flex min-h-11 items-center gap-3 rounded-xl px-3 font-medium transition ${on ? 'pill-on text-brand' : 'text-soft hover:bg-well hover:text-ink'}`}><Icon size={20} aria-hidden />{label}</a>
}

function Shell() {
  const { page } = useRoute()
  const id = (page in PAGES ? page : 'oggi') as PageId
  const View = PAGES[id][2]
  const [more, setMore] = useState(false)
  useAutoLock()
  useReminders()
  useEffect(() => { setMore(false); scrollTo(0, 0) }, [id])
  return (
    <div className="md:grid md:grid-cols-[15rem_1fr]">
      <a href="#contenuto" onClick={(e) => { e.preventDefault(); document.getElementById('contenuto')?.focus() }} className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-card focus:p-3">Vai al contenuto</a>
      <nav aria-label="Principale" className="glass-bar sticky top-3 m-3 mr-0 hidden h-[calc(100dvh-1.5rem)] flex-col gap-1 overflow-y-auto rounded-3xl p-4 md:flex">
        <a href="#/oggi" className="mb-5 flex items-center gap-3 px-2 pt-1 text-xl font-semibold"><img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="size-9" /><span className="glass-text">NutriTrack</span></a>
        {IDS.map((x) => <NavLink key={x} id={x} on={x === id} />)}
        <button type="button" onClick={() => store.lock()} className="mt-auto flex min-h-11 items-center gap-3 rounded-xl px-3 font-medium text-soft hover:bg-well hover:text-ink"><Lock size={20} aria-hidden />Blocca</button>
      </nav>
      <main id="contenuto" tabIndex={-1} className="mx-auto w-full min-w-0 max-w-5xl px-4 pb-32 pt-5 outline-none md:px-8 md:pb-10 md:pt-8">
        {unreadable()}
        <Suspense fallback={<Busy />}><View /></Suspense>
        <footer className="mt-8 text-sm text-soft">Prodotti: © contributori di <a className="underline" href="https://world.openfoodfacts.org/" target="_blank" rel="noreferrer">Open Food Facts</a> (<a className="underline" href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noreferrer">ODbL</a>). Alimenti generici: <a className="underline" href="https://ciqual.anses.fr/" target="_blank" rel="noreferrer">Anses, Ciqual 2025</a> (CC BY 4.0), <a className="underline" href={COFID_URL} target="_blank" rel="noreferrer">CoFID 2021</a> (OGL v3.0), <a className="underline" href={USDA_URL} target="_blank" rel="noreferrer">USDA</a> (CC0).</footer>
      </main>
      <nav aria-label="Principale" className="glass-bar fixed inset-x-3 bottom-[calc(10px+env(safe-area-inset-bottom))] z-10 mx-auto grid max-w-xl grid-cols-5 rounded-full p-1 md:hidden">
        {MOBILE.map((x) => <NavLink key={x} id={x} on={x === id} compact />)}
        <button type="button" onClick={() => setMore(true)} aria-haspopup="dialog" className={`grid min-h-14 content-center justify-items-center gap-0.5 rounded-full text-xs font-medium ${MOBILE.includes(id) ? 'text-soft' : 'pill-on text-brand'}`}><Menu size={22} aria-hidden /><span>Altro</span></button>
      </nav>
      {more && <Modal title="Altro" onClose={() => setMore(false)}>
        <div className="grid grid-cols-2 gap-2">
          {IDS.filter((x) => !MOBILE.includes(x)).map((x) => { const [label, Icon] = PAGES[x]; return <Button key={x} className="!justify-start" onClick={() => { setMore(false); go(x) }}><Icon size={20} aria-hidden />{label}</Button> })}
          <Button className="!justify-start" onClick={() => store.lock()}><Lock size={20} aria-hidden />Blocca</Button>
        </div>
      </Modal>}
    </div>
  )
}
const unreadable = () => store.unreadable > 0 && <div className="mb-4 rounded-xl border border-warn p-3"><Note tone="warn">{store.unreadable} record non si aprono e non compaiono nell’app. Non sono stati cancellati. Se hai un backup, ripristinalo dal Profilo.</Note></div>
