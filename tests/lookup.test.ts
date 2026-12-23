import { expect, test } from 'vitest'
import { readNewPassword } from '../src/features/Login'
import { lookup } from '../src/features/food'
import { store } from '../src/state'

test('scansione: la versione corretta da te vince sull’originale salvato', async () => {
  await store.create('password di prova')
  const f = { barcode: '8000000000019', baseUnit: 'g' as const, n: {}, portions: [], categories: [], acquiredAt: '2026-12-23' }
  await store.put('foods', { ...f, id: 'off:8000000000019', name: 'Originale', source: 'off' })
  await store.put('foods', { ...f, name: 'Corretto', source: 'personale' })
  expect((await lookup('8000000000019'))?.name).toBe('Corretto')
})

test('password: minimo 8 caratteri', () => {
  const form = (p: string) => { const f = new FormData(); f.set('new', p); f.set('again', p); return f }
  expect(() => readNewPassword(form('1234567'))).toThrow(/almeno 8/)
  expect(readNewPassword(form('12345678'))).toBe('12345678')
})
