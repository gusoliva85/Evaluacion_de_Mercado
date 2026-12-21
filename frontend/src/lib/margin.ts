/** Ayudas de la calculadora de margen (las cuentas las hace el backend con Decimal). */
import type { Margin } from '@/api/types'

/** "1.234,56" / "1.200" / "12,5" / "12.5" / "1234" → número con 2 decimales. Vacío → null.
 *  Inválido → undefined. Como en Argentina: el punto separa miles y la coma es el decimal;
 *  un punto sólo se toma como decimal si no forma grupos de 3 cifras ("12.5" = 12,5). */
export function parseAmount(raw: string): string | null | undefined {
  const s = raw.replace(/[$\s%]/g, '').trim()
  if (s === '') return null
  const clean = s.includes(',')
    ? s.replace(/\./g, '').replace(',', '.')
    : /^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, '') : s
  const n = Number(clean)
  return Number.isFinite(n) && n >= 0 ? n.toFixed(2) : undefined
}

/** Texto inicial de un campo: "1234.50" → "1234,5"; null → "". */
export const amountText = (v: string | null | undefined) => (v === null || v === undefined ? '' : String(Number(v)).replace('.', ','))

export const formatPct = (v: string | null | undefined) =>
  v === null || v === undefined ? '— %' : `${Number(v).toLocaleString('es-AR', { maximumFractionDigits: 1 })} %`

/** Semáforo del margen: < 0 pierde, < 20 % justo, ≥ 20 % bien (umbral orientativo). */
export function marginTone(m: Margin): 'bad' | 'warn' | 'good' | 'off' {
  if (!m.complete || m.margin_pct === null) return 'off'
  const v = Number(m.margin_pct)
  return v < 0 ? 'bad' : v < 20 ? 'warn' : 'good'
}
