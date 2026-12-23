import type { Fasting } from '../validation/schemas'
import { toDay } from './dates'

export const PROGRAMS = [
  { id: '12:12', hours: 12 }, { id: '14:10', hours: 14 }, { id: '16:8', hours: 16 }, { id: '18:6', hours: 18 }, { id: '20:4', hours: 20 },
] as const
const H = 36e5
/** Si calcola dall'ora di inizio salvata, quindi resta giusto anche dopo aver chiuso l'app. */
export function progress(f: Pick<Fasting, 'start' | 'plannedEnd' | 'end'>, now: number) {
  const total = f.plannedEnd - f.start
  const elapsed = Math.max(0, (f.end ?? now) - f.start)
  return { elapsed, remaining: Math.max(0, total - elapsed), ratio: Math.min(1, elapsed / total), done: elapsed >= total }
}
export function hms(ms: number) {
  const s = Math.floor(ms / 1000)
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((x) => String(x).padStart(2, '0')).join(':')
}
export const hoursLabel = (ms: number) => `${Math.floor(ms / H)} h ${String(Math.floor((ms % H) / 6e4)).padStart(2, '0')} min`
export function fastingStats(all: Fasting[]) {
  const done = all.filter((f) => f.end)
  const len = done.map((f) => f.end! - f.start)
  return {
    count: done.length,
    average: len.length ? len.reduce((a, b) => a + b, 0) / len.length : 0,
    longest: Math.max(0, ...len),
    reached: done.filter((f) => f.end! >= f.plannedEnd).length,
    days: new Map(done.map((f) => [toDay(new Date(f.end!)), f.end! >= f.plannedEnd])),
  }
}

/** Promemoria per il calendario: unico modo gratuito di avere un avviso certo ad app chiusa. */
export function ics(title: string, start: Date, opts: { daily?: boolean } = {}) {
  const f = (d: Date) => d.toISOString().replace(/[-:]|\.\d+/g, '')
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//NutriTrack//IT', 'BEGIN:VEVENT', `UID:${crypto.randomUUID()}@nutritrack`,
    `DTSTAMP:${f(new Date())}`, `DTSTART:${f(start)}`, 'DURATION:PT5M', `SUMMARY:${title.replace(/([,;\\])/g, '\\$1')}`,
    ...(opts.daily ? ['RRULE:FREQ=DAILY'] : []), 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${title.replace(/([,;\\])/g, '\\$1')}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n')
}
