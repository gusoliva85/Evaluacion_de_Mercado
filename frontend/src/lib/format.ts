const moneyFmt = new Map<string, Intl.NumberFormat>()

export function formatMoney(value: string | number | null | undefined, currency?: string | null): string {
  if (value === null || value === undefined || value === '') return '—'
  const cur = currency || 'ARS'
  if (!moneyFmt.has(cur)) {
    moneyFmt.set(cur, new Intl.NumberFormat('es-AR', { style: 'currency', currency: cur, maximumFractionDigits: 0 }))
  }
  return moneyFmt.get(cur)!.format(Number(value))
}

const dateFmt = new Intl.DateTimeFormat('es-AR', { dateStyle: 'short', timeStyle: 'short' })

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  // El backend guarda UTC; si llega sin zona, la tratamos como UTC.
  const d = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`)
  return dateFmt.format(d)
}

/** Días completos desde una fecha UTC del backend (para avisar cuándo conviene actualizar). */
export function daysSince(iso: string): number {
  const d = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`)
  return Math.floor((Date.now() - d.getTime()) / 86_400_000)
}

const compactFmt = new Intl.NumberFormat('es-AR', { notation: 'compact', maximumFractionDigits: 1 })

export function formatCompact(n: number | null | undefined): string {
  return n === null || n === undefined ? '—' : compactFmt.format(n)
}

export function formatNumber(n: number | null | undefined): string {
  return n === null || n === undefined ? '—' : new Intl.NumberFormat('es-AR').format(n)
}
