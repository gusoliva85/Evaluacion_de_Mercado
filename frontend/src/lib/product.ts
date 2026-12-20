/** Lectura de fichas de catálogo de ML para mostrarlas agrupadas (funciones puras). */
import type { CatalogAttribute, CatalogProduct } from '@/api/types'

/** Atributos internos de ML que no le dicen nada a una persona. */
const HIDDEN = /(_ID$|^SIZE_GRID|GRID_ROW|^ITEM_CONDITION$|^IS_HIGHLIGHT|^SELLER_SKU$|^PRODUCT_DATA_SOURCE$)/

const IDENTITY = new Set(['BRAND', 'MODEL', 'ALPHANUMERIC_MODEL', 'LINE', 'MANUFACTURER', 'COLOR', 'MAIN_COLOR', 'GTIN', 'GENDER', 'AGE_GROUP'])
const MEASURES = /(HEIGHT|WIDTH|LENGTH|DEPTH|WEIGHT|DIAMETER|CAPACITY|VOLUME|SIZE|_DIMENSIONS|^BATTERY)/

export interface AttrGroup { title: string; items: CatalogAttribute[] }

export const visibleAttributes = (p: CatalogProduct) =>
  p.attributes.filter((a) => a.value && !HIDDEN.test(a.id))

export function groupAttributes(p: CatalogProduct): AttrGroup[] {
  const attrs = visibleAttributes(p)
  const identity = attrs.filter((a) => IDENTITY.has(a.id))
  const measures = attrs.filter((a) => !IDENTITY.has(a.id) && MEASURES.test(a.id))
  const rest = attrs.filter((a) => !IDENTITY.has(a.id) && !MEASURES.test(a.id))
  return [
    { title: 'Identificación', items: identity },
    { title: 'Medidas y capacidad', items: measures },
    { title: 'Características', items: rest },
  ].filter((g) => g.items.length > 0)
}

export const gtinOf = (p: CatalogProduct) => p.attributes.find((a) => a.id === 'GTIN')?.value ?? null

/** Hasta `n` atributos que describen el producto (no marca/modelo, que ya están en el título). */
export function keyAttributes(p: CatalogProduct, n = 6): CatalogAttribute[] {
  const skip = new Set(['BRAND', 'MODEL', 'ALPHANUMERIC_MODEL', 'GTIN', 'MAIN_COLOR', 'LINE', 'MANUFACTURER'])
  return visibleAttributes(p).filter((a) => !skip.has(a.id)).slice(0, n)
}

/** Señal de demanda 0–100 a partir del puesto del término (1 = máximo). */
export const demandSignal = (position: number, total = 20) =>
  Math.max(4, Math.round(((total + 1 - position) / total) * 100))
