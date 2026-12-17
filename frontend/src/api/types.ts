/** Espejo de los schemas del backend (backend/app/schemas). Mantener sincronizado. */

// Los Decimal del backend llegan como string para no perder precisión.
export type Money = string

export interface AuthStatus {
  provider: string
  configured: boolean
  connected: boolean
  external_user_id: string | null
  expires_at: string | null
  scope: string | null
}

export interface AuthorizeResponse {
  authorization_url: string
  state: string
}

export interface Category {
  id: string
  name: string
  parent_id: string | null
}

export interface CategoryDetail extends Category {
  path: Category[]
  children: Category[]
  total_items: number | null
}

export interface Listing {
  source: string
  entity_type: 'ITEM' | 'PRODUCT' | string
  id: string
  title: string | null
  price: Money | null
  currency: string | null
  permalink: string | null
  thumbnail: string | null
  condition: string | null
  category_id: string | null
  seller_id: string | null
  free_shipping: boolean | null
  sold_quantity: number | null
}

export interface HighlightEntry {
  position: number
  entity_type: string
  entity_id: string
  listing: Listing | null
}

export interface BestSellers {
  source: string
  site_id: string
  category_id: string
  captured_at: string
  snapshot_id: number | null
  from_cache: boolean
  entries: HighlightEntry[]
}

export interface TrendKeyword {
  position: number
  keyword: string
  url: string | null
}

export interface Trends {
  source: string
  site_id: string
  category_id: string | null
  captured_at: string
  snapshot_id: number | null
  from_cache: boolean
  keywords: TrendKeyword[]
}

export interface PriceStats {
  count: number
  currency: string | null
  min: Money | null
  max: Money | null
  mean: Money | null
  median: Money | null
  p25: Money | null
  p75: Money | null
}

export interface SearchResult {
  source: string
  query: string | null
  category_id: string | null
  mode: 'listings' | 'catalog'
  total: number | null
  offset: number
  limit: number
  results: Listing[]
  price_stats: PriceStats
  available_sorts: { id: string; name: string }[]
  notice: string | null
}

export interface SnapshotSummary {
  id: number
  kind: 'ranking' | 'trends'
  category_id: string | null
  captured_at: string
  entries: number
}
