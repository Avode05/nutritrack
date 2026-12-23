import { expect, type Page } from '@playwright/test'
export const PW = 'password di prova lunga'
export async function create(page: Page) {
  await page.goto('/')
  await page.getByLabel('Nuova password').fill(PW)
  await page.getByLabel('Ripeti la password').fill(PW)
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Crea il diario' }).click()
  await expect(page.locator('#contenuto h1')).toBeVisible()
}
export async function setProfile(page: Page) {
  await page.goto('/#/profilo')
  await page.getByLabel('Anno di nascita').fill('1990')
  await page.getByLabel('Altezza (cm)').fill('175')
  await page.getByLabel('Peso attuale (kg)').fill('72,5')
  await page.getByRole('button', { name: 'Salva profilo' }).click()
  await expect(page.getByLabel('Calorie (kcal)')).not.toHaveValue('')
}
export async function addFood(page: Page, meal: string, q: string, name: string, grams: string) {
  await page.getByRole('button', { name: `Aggiungi a ${meal}`, exact: true }).click()
  const d = page.getByRole('dialog')
  await d.getByLabel('Cerca un alimento').fill(q)
  await d.getByRole('button', { name: new RegExp(`^${name}`) }).first().click()
  await d.getByLabel('Quantità').fill(grams)
  await d.getByRole('button', { name: 'Aggiungi', exact: true }).click()
  await expect(d).toBeHidden()
}
/** Fallisce se la pagina scorre in orizzontale. */
export const noOverflow = async (page: Page, where: string) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `scorrimento orizzontale: ${where}`).toBeLessThanOrEqual(0)
