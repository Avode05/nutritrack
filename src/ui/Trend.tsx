import { Bar, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { fmtDay } from '../domain/dates'
import { fmt } from '../state'

export type Point = { date: string; value: number | null }
/** Un solo asse e una sola serie: due misure diverse vanno in due grafici. */
export default function Trend({ points, unit, goal, color = 'var(--brand)', kind = 'bar', by = 'giorno', label }: { points: Point[]; unit: string; goal?: number; color?: string; kind?: 'bar' | 'line'; by?: string; label: string }) {
  const name = (d: string) => (by === 'mese' ? fmtDay(d, { month: 'short', year: '2-digit' }) : fmtDay(d, { day: 'numeric', month: 'short' }))
  const known = points.filter((p) => p.value !== null)
  return (
    <figure aria-label={label}>
      {goal !== undefined && <p className="num mb-1 flex items-center gap-2 text-sm text-soft"><span className="w-6 border-t-2 border-dashed border-ink" aria-hidden />Obiettivo {fmt(goal, 1)} {unit}</p>}
      <div className="h-56" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} accessibilityLayer={false}>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="date" tickFormatter={name} tick={{ fill: 'var(--soft)', fontSize: 12 }} axisLine={{ stroke: 'var(--line)' }} tickLine={false} minTickGap={28} />
            <YAxis tick={{ fill: 'var(--soft)', fontSize: 12 }} axisLine={false} tickLine={false} width={46} tickFormatter={(v: number) => fmt(v)} domain={kind === 'line' ? ['auto', 'auto'] : [0, 'auto']} />
            <Tooltip cursor={{ fill: 'var(--well)', stroke: 'var(--line)' }} content={({ active, payload }) => {
              const p = payload?.[0]?.payload as Point | undefined
              return active && p && p.value !== null ? <div className="rounded-lg border border-line bg-card px-3 py-2 text-sm shadow"><div className="text-soft">{by === 'settimana' ? 'Settimana dal ' : ''}{name(p.date)}</div><div className="num font-semibold">{fmt(p.value, 1)} {unit}</div></div> : null
            }} />
            {goal !== undefined && <ReferenceLine y={goal} ifOverflow="extendDomain" stroke="var(--ink)" strokeDasharray="4 4" />}
            {kind === 'bar' ? <Bar dataKey="value" fill={color} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
              : <Line dataKey="value" stroke={color} strokeWidth={2} dot={known.length < 40 ? { r: 4, fill: color, stroke: 'var(--card)', strokeWidth: 2 } : false} connectNulls isAnimationActive={false} />}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-2 text-sm"><summary className="min-h-8 text-soft">Mostra i dati in tabella{by !== 'giorno' && ` (medie per ${by})`}</summary>
        <div className="max-h-60 overflow-auto"><table className="num w-full"><thead className="text-left text-soft"><tr><th className="py-1 font-medium">Data</th><th className="text-right font-medium">{unit}</th></tr></thead><tbody>{known.map((p) => <tr key={p.date} className="border-t border-line"><td className="py-1">{name(p.date)}</td><td className="text-right">{fmt(p.value!, 1)}</td></tr>)}</tbody></table></div>
      </details>
    </figure>
  )
}
