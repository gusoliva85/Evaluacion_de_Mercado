/** Etiquetas de los bloques de tendencias de Mercado Libre (ver TrendGroup en api/types.ts). */
import type { TrendGroup } from '@/api/types'

export const TREND_GROUP: Record<TrendGroup, { title: string; badge: string; hint: string }> = {
  desired: { title: 'Lo más buscado', badge: 'MÁS BUSCADO', hint: 'Mayor volumen de búsqueda de la semana' },
  growth: { title: 'En alza esta semana', badge: 'EN ALZA', hint: 'Lo que más creció en la última semana (picos, no volumen)' },
  popular: { title: 'Ganando búsquedas', badge: 'GANANDO BÚSQUEDAS', hint: 'Subió contra dos semanas atrás' },
}

/** "3.º MÁS BUSCADO" / "2.º EN ALZA"; sin bloque (datos viejos) se asume más buscado. */
export const trendBadge = (rank: number, group?: TrendGroup) => `${rank}.º ${TREND_GROUP[group ?? 'desired'].badge}`
