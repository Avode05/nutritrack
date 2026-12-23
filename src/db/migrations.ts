/**
 * Migrazioni del contenuto cifrato. Dexie non può vederlo, quindi ogni record porta la propria versione `v`
 * e si aggiorna all'apertura. Per cambiare schema: aumenta SCHEMA e aggiungi il passo in STEPS.
 */
export const SCHEMA = 1
type Raw = { table: string; row: Record<string, unknown>; deleted?: boolean }
/** STEPS[n] porta un record dalla versione n alla n+1. */
const STEPS: Record<number, (r: Raw) => Raw> = {}

export function migrate(r: Raw, from: number, steps = STEPS, target = SCHEMA): Raw {
  if (from > target) throw new Error('Dati creati da una versione più recente dell’app: aggiorna NutriTrack.')
  for (let v = from; v < target; v++) {
    if (!steps[v]) throw new Error(`Migrazione mancante dalla versione ${v}.`)
    r = steps[v](r)
  }
  return r
}
