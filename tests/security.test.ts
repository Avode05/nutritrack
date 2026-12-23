// @vitest-environment node
import { expect, test } from 'vitest'
import { BackupError, exportBackup, readBackup } from '../src/db/backup'
import { NutriDb } from '../src/db/db'
import { migrate, SCHEMA } from '../src/db/migrations'
import { Store } from '../src/db/store'
import { createVault, ITERATIONS, openJson, sealJson, unlockVault } from '../src/security/crypto'

const PW = 'una password lunga'
let n = 0
const fresh = async (pw = PW) => { const s = new Store(new NutriDb(`t${n++}`)); await s.create(pw); return s }
const PIC = { date: '2026-12-23', kind: 'progresso' as const }
const water = (ml: number) => ({ date: '2026-12-23', ml })

test('involucro: parametri, password errata, IV sempre diverso, contesto autenticato', async () => {
  const { vault, key } = await createVault(PW)
  expect(vault.iterations).toBe(ITERATIONS)
  expect(await unlockVault(vault, 'sbagliata sbagliata')).toBeNull()
  expect(await unlockVault(vault, PW)).toBeTruthy()
  const a = await sealJson(key, 1, 'x'), b = await sealJson(key, 1, 'x')
  expect([...a.iv]).not.toEqual([...b.iv])
  await expect(openJson(key, a, 'y')).rejects.toThrow()
  await expect(crypto.subtle.exportKey('raw', key)).rejects.toThrow()
})

test('su disco non resta nulla in chiaro, nemmeno la password o il nome della tabella', async () => {
  const s = await fresh()
  await s.put('notes', { date: '2026-12-23', text: 'SEGRETO' })
  await s.put('foods', { id: 'off:8076800195057', name: 'X', baseUnit: 'g', n: {}, portions: [], categories: [], source: 'off', acquiredAt: '2026-12-23' })
  await s.put('foods', { ...s.get('foods', 'off:8076800195057')!, fav: true })
  expect(await s.db.records.count()).toBe(2)
  const foto = await s.addPhoto(PIC, new TextEncoder().encode('SEGRETO').buffer)
  const raw = JSON.stringify([await s.db.vault.toArray(), await s.db.records.toArray(), await s.db.photos.toArray()], (_, v) =>
    v instanceof ArrayBuffer ? Buffer.from(v).toString('latin1') : ArrayBuffer.isView(v) ? Buffer.from(v as Uint8Array).toString('latin1') : v)
  for (const w of ['SEGRETO', 'notes', '2026-12-23', '8076800195057', PW]) expect(raw).not.toContain(w)
  expect(new TextDecoder().decode(await s.getPhoto(foto))).toBe('SEGRETO')
})

test('blocco, sblocco e cambio password conservano i dati', async () => {
  const s = await fresh()
  await s.put('waterEntries', water(250))
  s.lock()
  expect(s.all('waterEntries')).toEqual([])
  await expect(s.put('waterEntries', water(1))).rejects.toThrow(/bloccato/)
  expect(await s.unlock('password sbagliata')).toBe(false)
  expect(await s.unlock(PW)).toBe(true)
  expect(await s.changePassword('password sbagliata', 'nuova password lunga')).toBe(false)
  expect(await s.changePassword(PW, 'nuova password lunga')).toBe(true)
  s.lock()
  expect(await s.unlock(PW)).toBe(false)
  expect(await s.unlock('nuova password lunga')).toBe(true)
  expect(s.all('waterEntries')[0].ml).toBe(250)
})

test('una modifica non valida non scrive nulla', async () => {
  const s = await fresh()
  await expect(s.apply([{ table: 'waterEntries', row: water(100) }, { table: 'waterEntries', row: water(-1) }])).rejects.toThrow()
  expect(await s.db.records.count()).toBe(0)
})

test('backup cifrato: andata e ritorno, foto comprese', async () => {
  const s = await fresh()
  await s.put('waterEntries', water(300))
  const p = await s.addPhoto(PIC, new Uint8Array([1, 2, 3]).buffer)
  const text = await exportBackup(s, 'password del backup', true)
  expect(text).not.toContain('waterEntries')
  await expect(readBackup(text, 'altra password')).rejects.toThrow(BackupError)
  const c = await readBackup(text, 'password del backup')
  const other = new Store(new NutriDb(`t${n++}`))
  await other.create('password altro telefono', c.rows, c.photos!)
  expect(other.all('waterEntries')[0].ml).toBe(300)
  expect([...new Uint8Array((await other.getPhoto(p))!)]).toEqual([1, 2, 3])
})

test('backup danneggiato, di altra app, di versione futura o con record non validi: errore e nessuna scrittura', async () => {
  const s = await fresh()
  await s.put('waterEntries', water(300))
  const f = JSON.parse(await exportBackup(s, 'password del backup', false))
  await expect(readBackup(JSON.stringify({ ...f, data: 'AAAA' + f.data.slice(4) }), 'password del backup')).rejects.toThrow(/danneggiato/)
  await expect(readBackup(JSON.stringify({ ...f, schema: SCHEMA + 1 }), 'x')).rejects.toThrow(/più recente/)
  await expect(readBackup('{"a":1}', 'x')).rejects.toThrow(/non è un backup/)
  await expect(readBackup('{"a":', 'x')).rejects.toThrow(/leggibile/)
  const p = JSON.parse(await exportBackup(s, null, false))
  await expect(readBackup(JSON.stringify({ ...p, content: p.content.replace('300', '301') }), '')).rejects.toThrow(/alterato/)
  expect((await readBackup(JSON.stringify(p), '')).rows).toHaveLength(1)
})

test('unione: vince la modifica più recente e le cancellazioni si propagano', async () => {
  const a = await fresh()
  const id = await a.put('waterEntries', water(100))
  const gone = await a.put('waterEntries', water(50))
  const c1 = await readBackup(await exportBackup(a, null, false), '')
  const b = new Store(new NutriDb(`t${n++}`))
  await b.create('password altro telefono', c1.rows)
  await new Promise((r) => setTimeout(r, 5))
  await a.put('waterEntries', { id, ...water(999) })
  await a.remove('waterEntries', gone)
  await b.put('waterEntries', water(7))
  const c2 = await readBackup(await exportBackup(a, null, false), '')
  expect(await b.restore(c2.rows, [], 'unisci')).toBe(2)
  expect(b.all('waterEntries').map((w) => w.ml).sort()).toEqual([7, 999])
  await b.restore(c1.rows, [], 'sostituisci')
  expect(b.all('waterEntries').map((w) => w.ml).sort()).toEqual([100, 50])
})

test('foto: un ripristino senza foto non le cancella, una foto eliminata non ritorna', async () => {
  const s = await fresh()
  const id = await s.addPhoto(PIC, new Uint8Array([1]).buffer)
  const without = await readBackup(await exportBackup(s, null, false), '')
  const withPics = await readBackup(await exportBackup(s, null, true), '')
  expect(without.photos).toBeNull()
  const later = await s.addPhoto(PIC, new Uint8Array([2]).buffer)
  await s.restore(without.rows, without.photos, 'sostituisci')
  expect(await s.getPhoto(id)).toBeTruthy()
  expect(await s.getPhoto(later)).toBeTruthy()
  expect(s.get('photoInfo', later)).toBeTruthy()
  await new Promise((r) => setTimeout(r, 3))
  await s.remove('photoInfo', id)
  expect(await s.getPhoto(id)).toBeUndefined()
  await s.restore(withPics.rows, withPics.photos, 'unisci')
  expect(await s.getPhoto(id)).toBeUndefined()
  expect(s.get('photoInfo', id)).toBeUndefined()
})

test('profilo unico dopo l’unione di due dispositivi', async () => {
  const p = { birthYear: 1990, sex: 'M' as const, height: 180, activity: 1.4, goal: 'mantenere' as const }
  const [a, b] = [await fresh(), await fresh()]
  await a.put('profile', p)
  await new Promise((r) => setTimeout(r, 3))
  await b.put('profile', { ...p, height: 181 })
  const c = await readBackup(await exportBackup(b, null, true), '')
  await a.restore(c.rows, c.photos, 'unisci')
  expect(a.all('profile').map((x) => x.height)).toEqual([181])
})

test('un record illeggibile non blocca gli altri e resta su disco; un archivio esistente non si sovrascrive', async () => {
  const s = await fresh()
  await s.put('waterEntries', water(1))
  const [row] = await s.db.records.toArray()
  await s.put('waterEntries', water(2))
  await s.db.records.put({ ...row, data: new Uint8Array(40).buffer })
  s.lock()
  expect(await s.unlock(PW)).toBe(true)
  expect([s.unreadable, s.all('waterEntries').length, await s.db.records.count()]).toEqual([1, 1, 2])
  await expect(s.create('un’altra password lunga')).rejects.toThrow(/Esiste già/)
})

test('scritture ravvicinate: nessuna si perde', async () => {
  const s = await fresh()
  await Promise.all(Array.from({ length: 30 }, (_, i) => s.put('waterEntries', water(i + 1))))
  expect(s.all('waterEntries')).toHaveLength(30)
  s.lock(); await s.unlock(PW)
  expect(s.all('waterEntries')).toHaveLength(30)
})

test('migrazioni: applicate in ordine, versione futura rifiutata', () => {
  const r = { table: 'x', row: { a: 1 } }
  const steps = { 1: (x: typeof r) => ({ ...x, row: { a: x.row.a + 1 } }), 2: (x: typeof r) => ({ ...x, row: { a: x.row.a * 10 } }) } as never
  expect(migrate(r, 1, steps, 3).row).toEqual({ a: 20 })
  expect(() => migrate(r, 4, steps, 3)).toThrow(/recente/)
  expect(() => migrate(r, 1, {}, 2)).toThrow(/mancante/)
})
