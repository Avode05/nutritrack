import { createVault, open, openJson, rewrapVault, seal, sealJson, unlockVault } from '../security/crypto'
import { parseStored, TABLES, type Row, type Stored, type Table } from '../validation/schemas'
import { NutriDb, type SealedRow } from './db'
import { migrate, SCHEMA } from './migrations'

type Data = { [T in Table]: Map<string, Row<T>> }
/** Esistono una volta sola: id fisso, così l'unione di due dispositivi non li duplica. */
const SINGLE: Partial<Record<Table, string>> = { profile: 'profile', settings: 'settings' }
type Photo = { id: string; bytes: Uint8Array<ArrayBuffer> }
const empty = () => Object.fromEntries(TABLES.map((t) => [t, new Map()])) as unknown as Data
export type Draft<T extends Table> = Omit<Row<T>, 'id' | 'updatedAt'> & { id?: string }
export type Change = { [T in Table]: { table: T; row: Draft<T> } }[Table] | { table: Table; remove: string }

/** I dati decifrati vivono solo qui, in memoria, tra lo sblocco e il blocco. */
export class Store {
  data: Data = empty()
  version = 0
  /** Record che non si sono aperti: restano su disco, mai cancellati. */
  unreadable = 0
  private queue: Promise<unknown> = Promise.resolve()
  private tombs = new Map<string, Stored>()
  /** id del record → id casuale su disco: un id come `off:<codice a barre>` in chiaro direbbe cosa mangi. */
  private disk = new Map<string, string>()
  private key: CryptoKey | null = null
  private listeners = new Set<() => void>()
  private channel: BroadcastChannel | null
  constructor(readonly db = new NutriDb()) {
    this.channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(db.name)
    // Un'altra scheda ha scritto, cambiato password o bloccato
    this.channel?.addEventListener('message', (e) => {
      if (e.data === 'lock') this.lock(false)
      else if (this.key) void this.load().catch(() => this.lock(false))
    })
  }
  get unlocked() { return !!this.key }
  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f) } }
  getVersion = () => this.version
  private emit() { this.version++; this.listeners.forEach((f) => f()) }

  /** Letture e scritture una alla volta: una rilettura non può sovrascrivere una modifica appena fatta. */
  private serial<R>(f: () => Promise<R>): Promise<R> {
    const p = this.queue.then(f)
    this.queue = p.catch(() => undefined)
    return p
  }

  exists = async () => !!(await this.db.vault.get('vault'))
  async create(password: string, rows: Stored[] = [], photos: Photo[] = [], replace = false) {
    if (!replace && (await this.exists())) throw new Error('Esiste già un archivio su questo dispositivo.')
    const { vault, key } = await createVault(password)
    this.disk.clear()
    const sealed = await Promise.all(rows.map((r) => this.sealRow(key, r)))
    const pics = await Promise.all(photos.map(async (p) => ({ id: p.id, ...(await seal(key, p.bytes, `photo:${p.id}`)) })))
    await this.db.transaction('rw', this.db.vault, this.db.records, this.db.photos, async () => {
      await Promise.all([this.db.vault.clear(), this.db.records.clear(), this.db.photos.clear()])
      await this.db.vault.put(vault)
      await this.db.records.bulkPut(sealed)
      await this.db.photos.bulkPut(pics)
    })
    this.channel?.postMessage('lock') // le altre schede hanno ancora la chiave vecchia
    this.key = key
    await this.load()
  }
  async unlock(password: string) {
    const vault = await this.db.vault.get('vault')
    const key = vault && (await unlockVault(vault, password))
    if (!key) return false
    this.key = key
    try { await this.load() } catch (e) { this.lock(false); throw e }
    return true
  }
  lock(broadcast = true) {
    this.key = null
    this.data = empty()
    this.tombs.clear()
    this.disk.clear()
    if (broadcast) this.channel?.postMessage('lock')
    this.emit()
  }
  async verifyPassword(password: string) {
    const vault = await this.db.vault.get('vault')
    return !!vault && !!(await unlockVault(vault, password))
  }
  async changePassword(oldPassword: string, newPassword: string) {
    const vault = await this.db.vault.get('vault')
    const next = vault && (await rewrapVault(vault, oldPassword, newPassword))
    if (!next) return false
    await this.db.vault.put(next)
    return true
  }
  async destroy() {
    await this.db.transaction('rw', this.db.vault, this.db.records, this.db.photos, () =>
      Promise.all([this.db.vault.clear(), this.db.records.clear(), this.db.photos.clear()]))
    this.lock()
  }

  private load = () => this.serial(async () => {
    const key = this.need()
    const rows = await this.db.records.toArray()
    const data = empty()
    const tombs = new Map<string, Stored>()
    const disk = new Map<string, string>()
    const newest = new Map<string, number>()
    let bad = 0
    await Promise.all(rows.map(async (r) => {
      const plain = await openJson(key, r, `record:${r.id}`).catch(() => null)
      if (!plain) { bad++; return }
      const { v, ...raw } = plain as { v: number; table: string; row: Record<string, unknown> }
      const s = migrate(raw, v) as Stored // una versione futura deve fermare tutto
      // Due schede possono creare insieme lo stesso record con id su disco diversi: vale il più recente
      if ((newest.get(s.row.id) ?? -1) >= s.row.updatedAt) return
      newest.set(s.row.id, s.row.updatedAt)
      disk.set(s.row.id, r.id)
      tombs.delete(s.row.id)
      ;(data[s.table] as Map<string, unknown>).delete(s.row.id)
      if (s.deleted) tombs.set(s.row.id, s)
      else (data[s.table] as Map<string, unknown>).set(s.row.id, s.row)
    }))
    if (this.key !== key) return // bloccato durante la lettura
    this.data = data
    this.tombs = tombs
    this.disk = disk
    this.unreadable = bad
    this.emit()
  })
  private need() {
    if (!this.key) throw new Error('Archivio bloccato: accedi di nuovo.')
    return this.key
  }
  private sealRow = async (key: CryptoKey, s: Stored): Promise<SealedRow> => {
    const id = this.disk.get(s.row.id) ?? crypto.randomUUID()
    this.disk.set(s.row.id, id)
    return { id, ...(await sealJson(key, { v: SCHEMA, ...s }, `record:${id}`)) }
  }

  all<T extends Table>(t: T): Row<T>[] { return [...this.data[t].values()] as Row<T>[] }
  get<T extends Table>(t: T, id: string) { return this.data[t].get(id) as Row<T> | undefined }

  /** Tutte le modifiche riescono insieme o nessuna: prima si convalida e si scrive su disco, poi si aggiorna la memoria. */
  async apply(changes: Change[]) {
    const key = this.need()
    const now = Date.now()
    const stored = changes.map((c): Stored => 'remove' in c
      ? { table: c.table, row: { id: c.remove, updatedAt: now }, deleted: true }
      : parseStored({ table: c.table, row: { ...c.row, id: SINGLE[c.table] ?? c.row.id ?? crypto.randomUUID(), updatedAt: now } }))
    await this.write(key, stored)
    return stored.map((s) => s.row.id)
  }
  /** Una foto ha lo stesso id del suo record `photoInfo` e nasce o muore nella stessa transazione. */
  private write = (key: CryptoKey, stored: Stored[], photo?: Photo) => this.serial(async () => {
    const sealed = await Promise.all(stored.map((s) => this.sealRow(key, s)))
    const pic = photo && { id: photo.id, ...(await seal(key, photo.bytes, `photo:${photo.id}`)) }
    const dead = stored.filter((s) => s.deleted && s.table === 'photoInfo').map((s) => s.row.id)
    if (this.key !== key) throw new Error('Archivio bloccato: accedi di nuovo.')
    await this.db.transaction('rw', this.db.records, this.db.photos, async () => {
      await this.db.records.bulkPut(sealed)
      if (pic) await this.db.photos.put(pic)
      await this.db.photos.bulkDelete(dead)
    })
    this.channel?.postMessage('change')
    if (this.key !== key) return
    for (const s of stored) {
      const map = this.data[s.table] as Map<string, unknown>
      if (s.deleted) { map.delete(s.row.id); this.tombs.set(s.row.id, s) } else { map.set(s.row.id, s.row); this.tombs.delete(s.row.id) }
    }
    this.emit()
  })
  put = async <T extends Table>(table: T, row: Draft<T>) => (await this.apply([{ table, row } as unknown as Change]))[0]
  remove = (table: Table, id: string) => this.apply([{ table, remove: id }])

  async addPhoto(info: Draft<'photoInfo'>, bytes: ArrayBuffer) {
    const key = this.need()
    const id = crypto.randomUUID()
    await this.write(key, [parseStored({ table: 'photoInfo', row: { ...info, id, updatedAt: Date.now() } })], { id, bytes: new Uint8Array(bytes) })
    return id
  }
  async getPhoto(id: string) {
    const r = await this.db.photos.get(id)
    return r && open(this.need(), r, `photo:${id}`)
  }

  /** Contenuto completo, segnaposto dei cancellati compresi. */
  dump(): Stored[] {
    return [...TABLES.flatMap((table) => this.all(table).map((row) => ({ table, row }) as unknown as Stored)), ...this.tombs.values()]
  }
  async dumpPhotos() {
    const ids = await this.db.photos.toCollection().primaryKeys()
    return Promise.all(ids.map(async (id) => ({ id, bytes: new Uint8Array((await this.getPhoto(id))!) })))
  }
  /**
   * Sostituisce tutto oppure unisce (vince la modifica più recente), in un'unica transazione.
   * `photos` è null se il backup non le contiene: in quel caso le foto di questo dispositivo restano.
   */
  restore = async (rows: Stored[], photos: Photo[] | null, mode: 'sostituisci' | 'unisci') => {
    const key = this.need()
    const n = await this.serial(async () => {
      const mine = new Map(this.dump().map((s) => [s.row.id, s]))
      const take = mode === 'sostituisci' ? rows : rows.filter((s) => s.row.updatedAt > (mine.get(s.row.id)?.row.updatedAt ?? -1))
      const keep = mode === 'sostituisci' && !photos ? this.dump().filter((s) => s.table === 'photoInfo' && !rows.some((r) => r.row.id === s.row.id)) : []
      const sealed = await Promise.all([...take, ...keep].map((s) => this.sealRow(key, s)))
      const dead = take.filter((s) => s.deleted && s.table === 'photoInfo').map((s) => s.row.id)
      const gone = new Set([...dead, ...(mode === 'unisci' ? [...this.tombs.keys()].filter((id) => !take.some((s) => s.row.id === id)) : [])])
      const pics = await Promise.all((photos ?? []).filter((p) => !gone.has(p.id)).map(async (p) => ({ id: p.id, ...(await seal(key, p.bytes, `photo:${p.id}`)) })))
      await this.db.transaction('rw', this.db.records, this.db.photos, async () => {
        if (mode === 'sostituisci') {
          await this.db.records.clear()
          if (photos) await this.db.photos.clear()
        }
        await this.db.records.bulkPut(sealed)
        await this.db.photos.bulkPut(pics)
        await this.db.photos.bulkDelete(dead)
      })
      return take.length
    })
    this.channel?.postMessage('change')
    await this.load()
    return n
  }
}
