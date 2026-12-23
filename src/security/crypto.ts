/**
 * La password deriva (PBKDF2) una chiave che protegge una chiave dati casuale (DEK).
 * La DEK cifra i record con AES-GCM. Cambiare password riscrive solo l'involucro della DEK.
 */
export const ITERATIONS = 600_000 // OWASP per PBKDF2-HMAC-SHA256, letto il 22/12/2026
export const MIN_PASSWORD = 8
type Bytes = Uint8Array<ArrayBuffer>
export type Sealed = { iv: Bytes; data: ArrayBuffer }
export type Vault = { id: 'vault'; version: 1; salt: Bytes; iterations: number; wrapped: Sealed }

const enc = new TextEncoder()
export const random = (n: number): Bytes => crypto.getRandomValues(new Uint8Array(n))

export async function deriveKey(password: string, salt: Bytes, iterations: number) {
  const raw = await crypto.subtle.importKey('raw', enc.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}
/** `context` è autenticato ma non cifrato: impedisce di scambiare un record con un altro. */
export async function seal(key: CryptoKey, bytes: BufferSource, context: string): Promise<Sealed> {
  const iv = random(12)
  return { iv, data: await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(context) }, key, bytes) }
}
export const open = (key: CryptoKey, s: Sealed, context: string) =>
  crypto.subtle.decrypt({ name: 'AES-GCM', iv: s.iv, additionalData: enc.encode(context) }, key, s.data)
export const sealJson = (key: CryptoKey, v: unknown, context: string) => seal(key, enc.encode(JSON.stringify(v)), context)
export const openJson = async (key: CryptoKey, s: Sealed, context: string) =>
  JSON.parse(new TextDecoder().decode(await open(key, s, context))) as unknown

const importDek = (raw: BufferSource) => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])

async function wrap(raw: BufferSource, password: string): Promise<Vault> {
  const salt = random(16)
  return { id: 'vault', version: 1, salt, iterations: ITERATIONS, wrapped: await seal(await deriveKey(password, salt, ITERATIONS), raw, 'dek') }
}
export async function createVault(password: string) {
  const raw = random(32)
  const vault = await wrap(raw, password)
  const key = await importDek(raw)
  raw.fill(0)
  return { vault, key }
}
/** `null` se la password è sbagliata: AES-GCM rifiuta di aprire l'involucro. */
async function unwrap(v: Vault, password: string) {
  const kek = await deriveKey(password, v.salt, v.iterations)
  return open(kek, v.wrapped, 'dek').catch(() => null)
}
export async function unlockVault(v: Vault, password: string) {
  const raw = await unwrap(v, password)
  return raw && importDek(raw)
}
export async function rewrapVault(v: Vault, oldPassword: string, newPassword: string) {
  const raw = await unwrap(v, oldPassword)
  return raw && wrap(raw, newPassword)
}

export function toBase64(buf: ArrayBuffer | Uint8Array) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
  let s = ''
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000))
  return btoa(s)
}
export const fromBase64 = (s: string): Bytes => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
export async function sha256(s: string) {
  return toBase64(await crypto.subtle.digest('SHA-256', enc.encode(s)))
}
