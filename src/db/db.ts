import Dexie, { type EntityTable } from 'dexie'
import type { Sealed, Vault } from '../security/crypto'

export type SealedRow = Sealed & { id: string }
/**
 * Su disco esistono solo questi tre archivi. `records` e `photos` contengono testo cifrato:
 * restano visibili solo gli id casuali, il numero e la dimensione dei record.
 */
export class NutriDb extends Dexie {
  vault!: EntityTable<Vault, 'id'>
  records!: EntityTable<SealedRow, 'id'>
  photos!: EntityTable<SealedRow, 'id'>
  constructor(name = 'nutritrack') {
    super(name)
    this.version(1).stores({ vault: 'id', records: 'id', photos: 'id' })
  }
}
