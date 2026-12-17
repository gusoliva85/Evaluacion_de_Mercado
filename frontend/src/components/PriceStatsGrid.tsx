import type { PriceStats } from '@/api/types'
import { formatMoney } from '@/lib/format'

export function PriceStatsGrid({ stats }: { stats: PriceStats }) {
  if (stats.count === 0) return <p className="muted">Sin precios para calcular estadísticas.</p>
  const cur = stats.currency
  const items: [string, string][] = [
    ['Con precio', String(stats.count)],
    ['Mínimo', formatMoney(stats.min, cur)],
    ['Percentil 25', formatMoney(stats.p25, cur)],
    ['Mediana', formatMoney(stats.median, cur)],
    ['Promedio', formatMoney(stats.mean, cur)],
    ['Percentil 75', formatMoney(stats.p75, cur)],
    ['Máximo', formatMoney(stats.max, cur)],
  ]
  return (
    <div className="stats">
      {items.map(([label, value]) => (
        <div className="stat" key={label}>
          <div className="label">{label}</div>
          <div className="value">{value}</div>
        </div>
      ))}
    </div>
  )
}
