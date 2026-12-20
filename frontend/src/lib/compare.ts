/** Lista de productos para comparar: se guarda en el navegador con la ficha completa,
 *  así la pantalla Comparar no necesita pedir nada a Mercado Libre. */
import { useSyncExternalStore } from 'react'
import type { CatalogProduct } from '@/api/types'

export interface CompareItem {
  product: CatalogProduct
  term?: string
  term_position?: number
  match_warning?: string | null
}

const KEY = 'em:compare'
export const COMPARE_MAX = 4
const listeners = new Set<() => void>()
let cache: CompareItem[] | null = null

function read(): CompareItem[] {
  if (cache) return cache
  try {
    cache = JSON.parse(localStorage.getItem(KEY) ?? '[]') as CompareItem[]
  } catch {
    cache = []
  }
  return cache
}

function write(items: CompareItem[]) {
  cache = items
  localStorage.setItem(KEY, JSON.stringify(items))
  listeners.forEach((l) => l())
}

export const compareStore = {
  has: (id: string) => read().some((i) => i.product.id === id),
  /** Agrega (o actualiza) un producto; si ya hay COMPARE_MAX, sale el más viejo. */
  add: (item: CompareItem) => {
    const rest = read().filter((i) => i.product.id !== item.product.id)
    write([...rest, item].slice(-COMPARE_MAX))
  },
  remove: (id: string) => write(read().filter((i) => i.product.id !== id)),
  clear: () => write([]),
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => { listeners.delete(l) }
}

export const useCompare = () => useSyncExternalStore(subscribe, read, () => [])
