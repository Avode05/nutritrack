import { z } from 'zod'
import { deriveKey, fromBase64, ITERATIONS, openJson, random, sealJson, sha256, toBase64 } from '../security/crypto'
import { parseStored, type Stored } from '../validation/schemas'
import { migrate, SCHEMA } from './migrations'
import type { Store } from './store'

export type Content = { rows: Stored[]; /** null: il backup è stato fatto senza foto. */
  photos: { id: string; bytes: Uint8Array<ArrayBuffer> }[] | null; createdAt: string }
export class BackupError extends Error {}

const head = { app: z.literal('nutritrack'), format: z.literal(1), schema: z.number().int().positive(), createdAt: z.string() }
const file = z.union([
  z.object({ ...head, salt: z.string(), iterations: z.number().int().min(100_000).max(10_000_000), iv: z.string(), data: z.string() }),
  z.object({ ...head, plain: z.literal(true), sha256: z.string(), content: z.string() }),
])
const body = z.object({ rows: z.array(z.unknown()), photos: z.array(z.object({ id: z.string(), data: z.string() })).nullable() })

/** Con `password` il file è cifrato; senza, è leggibile da chiunque lo apra. */
export async function exportBackup(store: Store, password: string | null, withPhotos: boolean) {
  const photos = withPhotos ? (await store.dumpPhotos()).map((p) => ({ id: p.id, data: toBase64(p.bytes) })) : null
  const content = { rows: store.dump(), photos }
  const meta = { app: 'nutritrack', format: 1, schema: SCHEMA, createdAt: new Date().toISOString() }
  if (password === null) {
    const text = JSON.stringify(content)
    return JSON.stringify({ ...meta, plain: true, sha256: await sha256(text), content: text })
  }
  const salt = random(16)
  const s = await sealJson(await deriveKey(password, salt, ITERATIONS), content, `backup:${meta.schema}:${meta.createdAt}`)
  return JSON.stringify({ ...meta, salt: toBase64(salt), iterations: ITERATIONS, iv: toBase64(s.iv), data: toBase64(s.data) })
}

export function inspectBackup(text: string) {
  let json: unknown
  try { json = JSON.parse(text) } catch { throw new BackupError('Il file non è un backup leggibile: è incompleto o danneggiato.') }
  const p = file.safeParse(json)
  if (!p.success) throw new BackupError('Il file non è un backup di NutriTrack.')
  if (p.data.schema > SCHEMA) throw new BackupError('Il backup viene da una versione più recente dell’app. Aggiorna NutriTrack e riprova.')
  return p.data
}

/** Verifica integrità, versione e ogni singolo record. Non scrive nulla. */
export async function readBackup(text: string, password: string): Promise<Content> {
  const f = inspectBackup(text)
  let raw: unknown
  if ('plain' in f) {
    if ((await sha256(f.content)) !== f.sha256) throw new BackupError('Il contenuto del backup è stato alterato o danneggiato.')
    raw = JSON.parse(f.content)
  } else {
    try {
      const key = await deriveKey(password, fromBase64(f.salt), f.iterations)
      raw = await openJson(key, { iv: fromBase64(f.iv), data: fromBase64(f.data).buffer }, `backup:${f.schema}:${f.createdAt}`)
    } catch { throw new BackupError('Password del backup errata, oppure file danneggiato.') }
  }
  try {
    const c = body.parse(raw)
    return {
      createdAt: f.createdAt,
      rows: c.rows.map((r) => parseStored(migrate(r as Parameters<typeof migrate>[0], f.schema))),
      photos: c.photos && c.photos.map((p) => ({ id: p.id, bytes: fromBase64(p.data) })),
    }
  } catch { throw new BackupError('Il backup contiene dati non validi. Non è stato importato nulla.') }
}
