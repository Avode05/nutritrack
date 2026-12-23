import { useEffect } from 'react'
import { toDay } from '../domain/dates'
import { notify } from '../services/notify'
import { settings, store } from '../state'

/** Conta il tempo dall'ultima attività, non un timer: Android sospende i timer in secondo piano. */
export function useAutoLock() {
  useEffect(() => {
    let last = Date.now()
    const check = () => { if (Date.now() - last > settings().lockMinutes * 60_000) store.lock() }
    const touch = () => { check(); last = Date.now() }
    const visible = () => { if (document.visibilityState === 'visible') check() }
    const events = ['pointerdown', 'keydown', 'wheel', 'touchmove'] as const
    events.forEach((e) => addEventListener(e, touch, { passive: true, capture: true }))
    document.addEventListener('visibilitychange', visible)
    const t = setInterval(check, 10_000)
    return () => { events.forEach((e) => removeEventListener(e, touch, { capture: true })); document.removeEventListener('visibilitychange', visible); clearInterval(t) }
  }, [])
}

/** Avvisi locali: solo con l'app aperta e sbloccata. */
export function useReminders() {
  useEffect(() => {
    const sent = new Set<string>()
    let lastWater = Date.now()
    const started = Date.now()
    const tick = () => {
      if (!store.unlocked) return
      const n = settings().notify, now = new Date(), day = toDay(now)
      const once = (key: string, title: string, body: string) => { if (!sent.has(key)) { sent.add(key); void notify(title, body, key.split('|')[0]) } }
      const f = store.all('fastingSessions').find((x) => !x.end)
      if (n.fasting && f && f.plannedEnd <= +now && f.plannedEnd > started) once(`digiuno|${f.id}`, 'Digiuno completato', 'Hai raggiunto la durata che avevi scelto.')
      const hhmm = now.toTimeString().slice(0, 5)
      if (n.diary && hhmm >= n.diary && !store.all('mealItems').some((i) => i.date === day && i.status === 'mangiato')) once(`diario|${day}`, 'Diario vuoto', 'Oggi non hai ancora registrato nulla.')
      if (n.water && now.getHours() >= 8 && now.getHours() < 22) {
        const drunk = Math.max(lastWater, ...store.all('waterEntries').filter((w) => w.date === day).map((w) => w.updatedAt))
        if (+now - drunk > n.water * 36e5) { lastWater = +now; void notify('Acqua', `Sono passate ${n.water} ore dall’ultima registrazione.`, 'acqua') }
      }
    }
    const t = setInterval(tick, 15_000)
    return () => clearInterval(t)
  }, [])
}
