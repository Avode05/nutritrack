import { z } from 'zod'
import { KEYS, SOURCES, type NutrientKey, type NutrientValue } from '../domain/nutrients'

/** Unica definizione dei dati: da qui derivano i tipi TypeScript e la convalida dei backup. */
const day = z.string().regex(/^\d{4}-\d\d-\d\d$/)
const pos = z.number().finite().nonnegative()
const text = z.string().max(20000)
export const nutrients = z.partialRecord(
  z.enum(KEYS as [NutrientKey, ...NutrientKey[]]),
  z.tuple([pos, z.enum(SOURCES)]) as unknown as z.ZodType<NutrientValue>,
)
const base = { id: z.string().min(1).max(100), updatedAt: z.number() }

const portion = z.object({ name: text.min(1), amount: z.number().positive() })
const baseUnit = z.enum(['g', 'ml'])
/** Quantità inserita dall'utente: `qty` × `factor` = quantità in `baseUnit` (g, ml o porzioni di ricetta). */
const quantity = {
  qty: z.number().positive(), unit: text, factor: z.number().positive(),
  baseUnit: z.enum(['g', 'ml', 'porzione']), base: nutrients,
}
const item = z.object({ ...quantity, name: text.min(1), brand: text.optional(), foodId: z.string().optional(), recipeId: z.string().optional(), category: text.optional() })

export const MOODS = ['ottimo', 'buono', 'neutro', 'basso', 'pessimo'] as const
export const RECIPE_TAGS = ['Colazione', 'Pranzo', 'Cena', 'Spuntino', 'Proteica', 'Vegetariana', 'Vegana', 'Low carb'] as const
export const ACTIVITY_TYPES = ['Passi', 'Camminata', 'Corsa', 'Ciclismo', 'Palestra', 'Altro'] as const
export const WIDGETS = ['calorie', 'macro', 'acqua', 'attivita', 'peso', 'digiuno', 'analisi'] as const

export const schemas = {
  profile: z.object({ ...base, birthYear: z.number().int().min(1900).max(2100), sex: z.enum(['M', 'F']), height: z.number().min(100).max(250), targetWeight: z.number().min(30).max(400).optional(), activity: z.number().min(1.2).max(2.4), goal: z.enum(['dimagrire', 'mantenere', 'massa', 'equilibrio']) }),
  goals: z.object({ ...base, validFrom: day, kcal: z.number().positive(), protein: pos, carbs: pos, fat: pos, fiber: pos, water: pos, weekendKcal: z.number().positive().optional(), lowDays: z.array(z.number().int().min(0).max(6)).optional(), lowKcal: z.number().positive().optional() }),
  foods: z.object({ ...base, name: text.min(1), brand: text.optional(), barcode: text.optional(), baseUnit, n: nutrients, portions: z.array(portion), ingredients: text.optional(), categories: z.array(text), source: z.enum(['personale', 'off', 'ciqual', 'cofid', 'usda']), original: text.optional(), doubtful: z.boolean().optional(), fav: z.boolean().optional(), acquiredAt: day, usedAt: z.number().optional() }),
  mealItems: item.extend({ ...base, date: day, meal: z.string(), status: z.enum(['mangiato', 'pianificato']), order: z.number() }),
  mealTemplates: z.object({ ...base, name: text.min(1), items: z.array(item) }),
  recipes: z.object({ ...base, name: text.min(1), items: z.array(item), steps: z.array(text), minutes: pos, servings: z.number().positive(), tags: z.array(z.enum(RECIPE_TAGS)), fav: z.boolean().optional(), photoId: z.string().optional() }),
  groceryLists: z.object({ ...base, from: day, to: day, items: z.array(z.object({ key: z.string(), name: text, amount: pos.optional(), unit: text, category: text, done: z.boolean() })) }),
  bodyEntries: z.object({ ...base, date: day, type: text.min(1), value: z.number().positive(), note: text.optional() }),
  waterEntries: z.object({ ...base, date: day, ml: z.number().positive() }),
  activities: z.object({ ...base, date: day, type: z.enum(ACTIVITY_TYPES), name: text.optional(), minutes: pos, steps: pos.optional(), kcal: pos.optional(), estimated: z.boolean() }),
  fastingSessions: z.object({ ...base, program: text, start: z.number(), plannedEnd: z.number(), end: z.number().optional() }),
  notes: z.object({ ...base, date: day, text, mood: z.enum(MOODS).optional(), symptoms: text.optional() }),
  photoInfo: z.object({ ...base, date: day, kind: z.enum(['progresso', 'ricetta']), note: text.optional() }),
  settings: z.object({
    ...base, theme: z.enum(['auto', 'light', 'dark']), meals: z.array(z.object({ id: z.string(), name: text.min(1) })).min(1),
    widgets: z.array(z.enum(WIDGETS)), energy: z.enum(['kcal', 'kJ']), weight: z.enum(['kg', 'lb']), length: z.enum(['cm', 'in']),
    includeEstimates: z.boolean(), addActivity: z.boolean(), lockMinutes: z.number().min(1).max(120), waterStep: z.number().positive(),
    notify: z.object({ fasting: z.boolean(), diary: z.string().optional(), water: pos.optional() }),
    customMeasures: z.array(text), fastingProgram: text, lastBackup: z.number().optional(),
  }),
}
export type Table = keyof typeof schemas
export type Row<T extends Table> = z.infer<(typeof schemas)[T]>
export const TABLES = Object.keys(schemas) as Table[]

export type Food = Row<'foods'>
export type MealItem = Row<'mealItems'>
export type Item = z.infer<typeof item>
export type Recipe = Row<'recipes'>
export type Goals = Row<'goals'>
export type Profile = Row<'profile'>
export type Settings = Row<'settings'>
export type Fasting = Row<'fastingSessions'>

/** Record salvato: i cancellati restano come segnaposto, per poter unire i backup di due dispositivi. */
export type Stored = { table: Table; row: { id: string; updatedAt: number } & Record<string, unknown>; deleted?: boolean }
export function parseStored(x: unknown): Stored {
  const s = z.object({ table: z.enum(TABLES as [Table, ...Table[]]), row: z.looseObject(base), deleted: z.boolean().optional() }).parse(x)
  if (s.deleted) return { table: s.table, row: { id: s.row.id, updatedAt: s.row.updatedAt }, deleted: true }
  return { table: s.table, row: schemas[s.table].parse(s.row) as Stored['row'] }
}
