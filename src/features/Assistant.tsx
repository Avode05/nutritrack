import { Send } from 'lucide-react'
import { useState } from 'react'
import { answer, EXAMPLES, type Answer } from '../domain/assistant'
import { today } from '../domain/dates'
import { allFoods, history, settings, useStore } from '../state'
import { Button, Card, Field, Form, Note, Page } from '../ui/kit'

export default function Assistant() {
  const s = useStore()
  const [log, setLog] = useState<{ q: string; a: Answer }[]>([])
  const ask = (q: string) => setLog((l) => [{ q, a: answer(q, { today: today(), items: s.all('mealItems'), goals: s.all('goals'), foods: allFoods(s), estimates: settings().includeEstimates, water: s.all('waterEntries'), weights: history(s, 'Peso'), fasting: s.all('fastingSessions').find((f) => !f.end) ?? null }) }, ...l].slice(0, 30))
  return <Page title="Assistente">
    <Card><Note>Risponde con regole fisse sui dati di questo dispositivo: niente intelligenza artificiale, niente invii. Se un dato non c’è, lo dice.</Note>
      <Form key={log.length} className="mt-4 grid grid-cols-[1fr_auto] items-end gap-2" submit={(f) => { const q = String(f.get('q')).trim(); if (!q) throw new Error('Scrivi una domanda.'); ask(q) }}><Field label="La tua domanda" name="q" /><Button type="submit" kind="primary"><Send size={18} aria-hidden />Chiedi</Button></Form>
      <div className="mt-4 flex flex-wrap gap-2">{EXAMPLES.map((e) => <Button key={e} className="text-sm" onClick={() => ask(e)}>{e}</Button>)}</div></Card>
    <div aria-live="polite" className="grid gap-3">{log.map((x, i) => <Card key={log.length - i}><p className="text-sm text-soft">{x.q}</p><p className="mt-1">{x.a.text}</p>{x.a.data && <Note>{x.a.data}</Note>}</Card>)}</div>
  </Page>
}
