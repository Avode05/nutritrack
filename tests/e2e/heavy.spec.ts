import { chromium, expect, test } from '@playwright/test'
import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { create, noOverflow, PW } from './helpers'

/** Backup in chiaro con due anni di diario: 20 voci al giorno, circa 15.000 record. Dati inventati, solo per la prova. */
function twoYears() {
  const rows: unknown[] = [], d = new Date(), base = { kcal: [150, 'tabella'], protein: [8, 'tabella'], carbs: [18, 'tabella'], fat: [5, 'tabella'], fiber: [2, 'tabella'], iron: [1, 'tabella'] }
  for (let i = 0; i < 730; i++) {
    const day = new Date(d.getFullYear(), d.getMonth(), d.getDate() - i, 12).toLocaleDateString('sv-SE')
    for (let j = 0; j < 20; j++) rows.push({ table: 'mealItems', row: { id: `m${i}-${j}`, updatedAt: 1, name: `Alimento ${j}`, qty: 60 + ((i * 7 + j) % 40), unit: 'g', factor: 1, baseUnit: 'g', base, date: day, meal: ['colazione', 'pranzo', 'cena', 'spuntini'][j % 4], status: 'mangiato', order: j } })
    rows.push({ table: 'waterEntries', row: { id: `w${i}`, updatedAt: 1, date: day, ml: 1500 + ((i * 37) % 800) } })
    if (i % 7 === 0) rows.push({ table: 'bodyEntries', row: { id: `b${i}`, updatedAt: 1, date: day, type: 'Peso', value: 70 + i / 100 + Math.sin(i / 9) } })
  }
  rows.push({ table: 'goals', row: { id: 'g', updatedAt: 1, validFrom: '2020-01-01', kcal: 2300, protein: 110, carbs: 280, fat: 75, fiber: 28, water: 2000 } })
  const content = JSON.stringify({ rows, photos: null })
  return JSON.stringify({ app: 'nutritrack', format: 1, schema: 1, createdAt: new Date().toISOString(), plain: true, sha256: createHash('sha256').update(content).digest('base64'), content })
}

test('due anni di dati: sblocco, statistiche e salvataggio restano rapidi', async ({ page }, info) => {
  test.setTimeout(90_000)
  const file = join(tmpdir(), `nutritrack-prova-${info.project.name}.json`) // percorso corto: oltre 260 caratteri Chromium su Windows non apre il file
  writeFileSync(file, twoYears())
  await page.goto('/')
  await page.getByRole('button', { name: 'Ho già un backup' }).click()
  await page.getByLabel('File di backup').setInputFiles(file)
  await page.getByLabel('Password per questo dispositivo').fill(PW)
  await page.getByLabel('Ripeti la password').fill(PW)
  await page.getByRole('button', { name: 'Ripristina' }).click()
  await expect(page.locator('#contenuto h1')).toBeVisible({ timeout: 60_000 })
  const cdp = await page.context().newCDPSession(page)
  if (info.project.name === 'telefono') await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  const time = async (f: () => Promise<unknown>) => { const t = Date.now(); await f(); return Date.now() - t }
  await page.reload()
  await page.getByLabel('Password', { exact: true }).fill(PW)
  const unlock = await time(async () => { await page.getByRole('button', { name: 'Entra' }).click(); await expect(page.locator('#contenuto h1')).toBeVisible({ timeout: 40_000 }) })
  await page.goto('/#/progressi')
  const stats = await time(async () => { await page.getByLabel('Periodo').selectOption('730'); await expect(page.getByText('730 su 730')).toBeVisible({ timeout: 30_000 }) })
  await expect(page.locator('.recharts-bar-rectangle').first()).toBeVisible()
  await noOverflow(page, 'progressi')
  await page.screenshot({ path: `test-results/shots/${info.project.name}-grande-nutrizione.png`, fullPage: true })
  await page.goto('/#/progressi?t=corpo')
  await page.getByLabel('Periodo').selectOption('365')
  await expect(page.locator('.recharts-line-curve')).toBeVisible()
  await page.screenshot({ path: `test-results/shots/${info.project.name}-grande-corpo.png`, fullPage: true })
  await page.goto('/#/oggi')
  const water = await time(async () => { await page.getByRole('button', { name: '250 ml' }).click(); await expect(page.getByText('1750')).toBeVisible() })
  console.log(`TEMPI ${info.project.name}: sblocco ${unlock} ms, statistiche 2 anni ${stats} ms, acqua ${water} ms`)
  expect(unlock).toBeLessThan(15_000)
  expect(stats).toBeLessThan(8_000)
})

/** Video y4m con un EAN-13 disegnato secondo lo standard: Chromium lo usa come fotocamera. */
function barcodeVideo(code: string) {
  const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'], P = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL']
  const R = (d: number) => [...L[d]].map((b) => (b === '1' ? '0' : '1')).join('')
  const G = (d: number) => [...R(d)].reverse().join('')
  const bits = '101' + [1, 2, 3, 4, 5, 6].map((i) => (P[+code[0]][i - 1] === 'L' ? L[+code[i]] : G(+code[i]))).join('') + '01010' + [7, 8, 9, 10, 11, 12].map((i) => R(+code[i])).join('') + '101'
  const W = 640, H = 480, y = Buffer.alloc(W * H, 235)
  for (let r = 120; r < 360; r++) for (let i = 0; i < bits.length; i++) if (bits[i] === '1') y.fill(16, r * W + 130 + i * 4, r * W + 134 + i * 4)
  const frame = Buffer.concat([Buffer.from('FRAME\n'), y, Buffer.alloc((W * H) / 2, 128)])
  return Buffer.concat([Buffer.from(`YUV4MPEG2 W${W} H${H} F10:1 Ip A1:1 C420mpeg2\n`), ...Array(10).fill(frame)])
}
test('fotocamera: legge il codice inquadrato e apre il prodotto', async ({ baseURL }, info) => {
  test.skip(info.project.name !== 'desktop')
  const video = join(tmpdir(), 'nutritrack-prova.y4m')
  writeFileSync(video, barcodeVideo('8076800195057'))
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${video}`] })
  try {
    const page = await (await b.newContext({ baseURL, permissions: ['camera'] })).newPage()
    await page.route('https://world.openfoodfacts.org/**', (r) => r.fulfill({ json: { product: { code: '8076800195057', product_name: 'Spaghetti di prova' } } }))
    await create(page)
    await page.goto('/#/diario')
    await page.getByRole('button', { name: 'Aggiungi a Pranzo', exact: true }).click()
    await page.getByRole('button', { name: 'Codice a barre' }).click()
    await page.getByRole('button', { name: 'Usa la fotocamera' }).click()
    await expect(page.getByRole('heading', { name: 'Spaghetti di prova' })).toBeVisible({ timeout: 15_000 })
  } finally { await b.close() }
})
