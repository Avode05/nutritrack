import { expect, test } from '@playwright/test'
import { create, PW, setProfile } from './helpers'

/** Modello ONNX minimo scritto a mano (media dei tre canali): prova il motore senza scaricare quello vero. */
function tinyModel() {
  const len = (tag: number, b: number[]) => [(tag << 3) | 2, ...(b.length < 128 ? [b.length] : [(b.length & 127) | 128, b.length >> 7]), ...b]
  const int = (tag: number, v: number) => [tag << 3, ...(v < 128 ? [v] : [(v & 127) | 128, v >> 7])]
  const str = (tag: number, s: string) => len(tag, [...Buffer.from(s)])
  const io = (name: string, dims: number[]) => [...str(1, name), ...len(2, len(1, [...int(1, 1), ...len(2, dims.flatMap((d) => len(1, int(1, d))))]))]
  const graph = [...len(1, [...str(1, 'x'), ...str(2, 'y'), ...str(4, 'GlobalAveragePool')]), ...str(2, 'g'), ...len(11, io('x', [1, 3, 224, 224])), ...len(12, io('y', [1, 3, 1, 1]))]
  return [...int(1, 8), ...len(7, graph), ...len(8, int(2, 13))]
}
test('modulo foto: il motore gira con la CSP attiva e propone nomi da confermare', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  await create(page)
  await page.evaluate(async (bytes) => (await caches.open('nutritrack-model-v1')).put('https://huggingface.co/onnx-community/swin-finetuned-food101-ONNX/resolve/main/onnx/model_q4.onnx', new Response(new Uint8Array(bytes))), tinyModel())
  const red = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!; g.fillStyle = '#f00'; g.fillRect(0, 0, 64, 64); return c.toDataURL('image/png').split(',')[1] })
  await page.goto('/#/diario')
  await page.getByRole('button', { name: 'Aggiungi a Cena', exact: true }).click()
  await page.getByRole('button', { name: 'Da foto' }).click()
  await page.getByLabel('Foto del piatto').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(red, 'base64') })
  const first = page.getByRole('button', { name: /^torta di mele/ })
  await expect(first).toBeVisible({ timeout: 25_000 })
  await first.click()
  await expect(page.getByLabel('Cerca un alimento')).toHaveValue('torta di mele')
  expect(errors).toEqual([])
})

test('cambio password e ripristino che sostituisce, con copia di sicurezza', async ({ page }) => {
  await create(page); await setProfile(page)
  await page.goto('/#/profilo?t=sicurezza')
  const card = (t: string) => page.locator('section').filter({ has: page.getByRole('heading', { name: t }) })
  await card('Crea un backup').getByLabel('Password del backup').fill('password del backup')
  await card('Crea un backup').getByLabel('Ripeti la password').fill('password del backup')
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Scarica backup cifrato' }).click()])
  const path = await file.path()
  await page.goto('/#/oggi')
  await page.getByRole('button', { name: '250 ml' }).click()
  await expect(page.getByText('250 / 2000 ml', { exact: true })).toBeVisible()
  await page.goto('/#/profilo?t=sicurezza')
  await card('Cambia password').getByLabel('Password attuale').fill(PW)
  await card('Cambia password').getByLabel('Nuova password', { exact: true }).fill('la mia nuova password')
  await card('Cambia password').getByLabel('Ripeti la nuova password').fill('la mia nuova password')
  await card('Cambia password').getByRole('button', { name: 'Cambia password' }).click()
  await expect(page.getByText('Password cambiata')).toBeVisible()
  const r = card('Ripristina o sincronizza')
  await r.getByLabel('File di backup').setInputFiles(path)
  await r.getByLabel('Password del backup').fill('password del backup')
  await r.getByRole('button', { name: 'Controlla il file' }).click()
  await r.getByLabel('Cosa fare').selectOption('sostituisci')
  await r.getByLabel('Password dell’app per confermare').fill(PW)
  await r.getByRole('button', { name: 'Sostituisci i dati' }).click()
  await expect(r.getByText('La password dell’app è errata.')).toBeVisible()
  await r.getByLabel('Password dell’app per confermare').fill('la mia nuova password')
  const [copy] = await Promise.all([page.waitForEvent('download'), r.getByRole('button', { name: 'Sostituisci i dati' }).click()])
  expect(copy.suggestedFilename()).toContain('prima-del-ripristino')
  await page.goto('/#/oggi')
  await expect(page.getByText('0 / 2000 ml', { exact: true })).toBeVisible()
})
