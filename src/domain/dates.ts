/** Date del diario: stringhe locali AAAA-MM-GG, così il cambio d'ora non sposta i pasti. */
export const toDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const today = () => toDay(new Date())
/** Mezzogiorno locale: evita gli slittamenti quando si sommano giorni. */
export const fromDay = (s: string) => new Date(`${s}T12:00:00`)
export function addDays(s: string, n: number) {
  const d = fromDay(s)
  d.setDate(d.getDate() + n)
  return toDay(d)
}
export const diffDays = (a: string, b: string) => Math.round((+fromDay(b) - +fromDay(a)) / 864e5)
export function range(from: string, to: string) {
  const out: string[] = []
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d)
  return out
}
/** 0 = lunedì … 6 = domenica */
export const weekday = (s: string) => (fromDay(s).getDay() + 6) % 7
export const monday = (s: string) => addDays(s, -weekday(s))
export const monthStart = (s: string) => s.slice(0, 8) + '01'
export function monthEnd(s: string) {
  const d = fromDay(monthStart(s))
  d.setMonth(d.getMonth() + 1, 0)
  return toDay(d)
}
export const fmtDay = (s: string, o: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short', ...(s.slice(0, 4) !== today().slice(0, 4) && { year: 'numeric' }) }) =>
  fromDay(s).toLocaleDateString('it-IT', o)
export const WEEKDAYS = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom']
/** Valore per <input type="datetime-local">, in ora locale. */
export const toLocalInput = (d: Date) =>
  `${toDay(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
