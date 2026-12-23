import type { Draft } from '../db/store'
import { generic } from '../services/catalog'
import type { Item, RECIPE_TAGS } from '../validation/schemas'

/** Ricette originali scritte per l'app. I valori non sono qui: si calcolano dagli ingredienti Ciqual. */
type Tag = (typeof RECIPE_TAGS)[number]
const R: [name: string, minutes: number, servings: number, tags: Tag[], items: [code: string, grams: number][], steps: string[]][] = [
  ['Porridge di avena, banana e noci', 10, 1, ['Colazione', 'Vegetariana'], [['32140', 50], ['19041', 200], ['13005', 100], ['15005', 15]], ['Scalda il latte con i fiocchi d’avena a fuoco basso, mescolando, per 5–6 minuti.', 'Versa in una ciotola e aggiungi la banana a fette e le noci spezzate.']],
  ['Yogurt greco con mirtilli e mandorle', 5, 1, ['Colazione', 'Spuntino', 'Vegetariana'], [['19860', 170], ['13028', 80], ['15000', 15], ['31008', 8]], ['Metti lo yogurt in una ciotola.', 'Aggiungi mirtilli, mandorle tritate e miele.']],
  ['Pasta integrale con ceci e rosmarino', 30, 2, ['Pranzo', 'Vegetariana', 'Vegana'], [['9870', 160], ['20532', 240], ['20170', 150], ['17270', 20], ['11000', 4], ['11068', 2]], ['Scalda l’olio con aglio e rosmarino per un minuto.', 'Unisci ceci e passata e cuoci 10 minuti; schiaccia un terzo dei ceci.', 'Lessa la pasta, scolala al dente e finisci la cottura nel sugo.']],
  ['Insalata di farro, ceci e pomodorini', 35, 2, ['Pranzo', 'Vegetariana', 'Vegana'], [['9001', 140], ['20532', 200], ['20172', 200], ['20019', 100], ['17270', 20], ['11033', 5]], ['Lessa il farro per il tempo indicato sulla confezione, scolalo e lascialo intiepidire.', 'Aggiungi ceci, pomodorini a metà, cetriolo a cubetti, basilico e olio.']],
  ['Petto di pollo con zucchine e limone', 20, 2, ['Cena', 'Proteica', 'Low carb'], [['36017', 320], ['20020', 400], ['17270', 20], ['13009', 40]], ['Rosola le zucchine a rondelle in metà olio per 8 minuti e mettile da parte.', 'Cuoci il pollo a fettine nell’olio rimasto finché non è ben cotto all’interno.', 'Riunisci tutto e condisci con il limone.']],
  ['Salmone al forno con broccoli', 25, 2, ['Cena', 'Proteica', 'Low carb'], [['26036', 300], ['20057', 400], ['17270', 15], ['13009', 40]], ['Scalda il forno a 200 °C.', 'Disponi salmone e broccoli su una teglia, condisci con olio e limone.', 'Cuoci 15–18 minuti, finché il salmone si sfalda.']],
  ['Zuppa di lenticchie rosse e carote', 30, 3, ['Cena', 'Vegetariana', 'Vegana'], [['20535', 210], ['20009', 200], ['20034', 80], ['20170', 200], ['17270', 20]], ['Soffriggi cipolla e carote a cubetti nell’olio per 5 minuti.', 'Aggiungi lenticchie sciacquate, passata e 800 ml di acqua.', 'Cuoci 20 minuti a fuoco basso, mescolando ogni tanto.']],
  ['Frittata al forno con spinaci', 25, 2, ['Cena', 'Pranzo', 'Low carb'], [['22000', 240], ['20059', 200], ['12123', 30], ['17270', 10]], ['Appassisci gli spinaci in padella e strizzali.', 'Sbatti le uova con il Grana, unisci gli spinaci.', 'Versa in una teglia unta e cuoci a 180 °C per 15–18 minuti.']],
]
export const starterRecipes = (): Draft<'recipes'>[] => R.map(([name, minutes, servings, tags, items, steps]) => ({
  name, minutes, servings, tags, steps,
  items: items.map(([code, g]): Item => { const f = generic(`cq:${code}`)!; return { name: f.name, foodId: f.id, category: f.categories[0], qty: g, unit: 'g', factor: 1, baseUnit: 'g', base: f.n } }),
}))
