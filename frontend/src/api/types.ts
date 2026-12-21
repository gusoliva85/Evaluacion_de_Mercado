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
  total_items: number | null
}

export interface CategoryDetail extends Category {
  path: Category[]
  children: Category[]
  picture: string | null
  permalink: string | null
}

export interface CatalogAttribute {
  id: string
  name: string
  value: string | null
}

export interface CatalogProduct {
  source: string
  id: string
  name: string
  family_name: string | null
  domain_id: string | null
  status: string | null
  brand: string | null
  model: string | null
  permalink: string | null
  pictures: string[]
  attributes: CatalogAttribute[]
  main_features: string[]
  short_description: string | null
  parent_id: string | null
  date_created: string | null
  price: Money | null
  currency: string | null
}

export interface CatalogSearch {
  query: string | null
  category_id: string | null
  total: number | null
  offset: number
  limit: number
  results: CatalogProduct[]
}

export interface RawResponseSummary {
  id: number
  source: string
  path: string
  params: Record<string, unknown>
  status_code: number
  fetched_at: string
  size_bytes: number
}

export interface RawResponse extends RawResponseSummary {
  body: unknown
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

/** Bloques fijos de /trends según ML: 1–10 mayor crecimiento · 11–30 más deseadas (mayor
 *  volumen de búsqueda = lo más buscado) · 31–50 populares (subieron contra 2 semanas antes). */
export type TrendGroup = 'growth' | 'desired' | 'popular'

export interface TrendKeyword {
  /** Posición en la lista cruda de ML (1–50); define el bloque. */
  position: number
  keyword: string
  url: string | null
  group: TrendGroup
  /** Puesto dentro de su bloque, ya descartado lo que no es producto. */
  group_rank: number
}

export interface DiscardedTrend {
  position: number
  keyword: string
  reason: string
}

export interface Trends {
  source: string
  site_id: string
  category_id: string | null
  captured_at: string
  snapshot_id: number | null
  from_cache: boolean
  keywords: TrendKeyword[]
  discarded: DiscardedTrend[]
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

export type DataStatus = 'available' | 'blocked' | 'pending'

export interface RubroSummary {
  id: string
  name: string
  total_items: number | null
  best_sellers_status: DataStatus
  best_sellers_top: HighlightEntry[]
  best_sellers_captured_at: string | null
  trends_status: DataStatus
  /** Bloque "más deseadas" (lo más buscado). */
  trends_top: TrendKeyword[]
  /** Bloque "mayor crecimiento" (en alza esta semana). */
  trends_rising: TrendKeyword[]
  trends_captured_at: string | null
}

export interface Overview {
  general_trends_status: DataStatus
  general_trends: TrendKeyword[]
  general_rising: TrendKeyword[]
  general_trends_captured_at: string | null
  rubros: RubroSummary[]
}

export interface DemandProduct {
  product: CatalogProduct
  term: string
  /** Puesto del término dentro de su bloque (term_group). */
  term_position: number
  term_group: TrendGroup
  rank_in_term: number
  /** Tipo de producto en el que se buscó (predictor de ML), p. ej. «Notebooks». */
  term_domain: string | null
  audience: string
  /** Motivo si el producto quizá no es lo buscado (heurística del backend). */
  match_warning: string | null
}

/** Búsqueda que nombra un tipo de producto sin decir cuál ("celulares"): acceso a su categoría. */
export interface GenericTerm {
  keyword: string
  term_position: number
  term_group: TrendGroup
  domain_name: string | null
  category_id: string | null
  category_name: string | null
}

export interface Demand {
  category_id: string | null
  category_name: string | null
  status: 'available' | 'partial' | 'pending' | 'blocked'
  source: 'searches' | 'best_sellers'
  terms_total: number
  terms_ready: number
  /** Búsquedas de la categoría cuyo tipo de producto es de otro rubro (se omiten). */
  terms_outside: string[]
  /** Llamadas a ML (aprox.) para completar lo que falta / para actualizar todo. */
  calls_to_complete: number
  calls_to_refresh: number
  generic_terms: GenericTerm[]
  terms_captured_at: string | null
  products: DemandProduct[]
  calls_made: number
}

export interface SessionInfo {
  auth_required: boolean
  authenticated: boolean
  username: string | null
}

export interface CallUsage {
  source: string
  day: string
  used: number
  /** 0 = sin tope */
  limit: number
}

export type CandidateStatus = 'interesa' | 'comparando' | 'traer' | 'descartado'

/** Producto marcado para evaluar su importación (compartido entre los usuarios). */
export interface Candidate {
  id: number
  product: CatalogProduct
  term: string | null
  term_position: number | null
  match_warning: string | null
  status: CandidateStatus
  note: string
  sale_price: string | null // Decimal serializado
  sale_currency: string
  sale_price_source: 'manual' | 'mercadolibre' | null
  /** Costos del margen (a mano). null = vacío / usar el valor general. */
  supplier_price_usd: string | null
  supplier_shipping_usd: string | null
  ml_shipping_ars: string | null
  ml_fee_pct: string | null
  import_tax_pct: string | null
  margin: Margin
  created_by: string
  updated_by: string
  created_at: string
  updated_at: string
}

export interface CandidateInput {
  product: CatalogProduct
  term?: string | null
  term_position?: number | null
  match_warning?: string | null
}

export interface CandidatePatch {
  status?: CandidateStatus
  note?: string
  sale_price?: string
  clear_sale_price?: boolean
  /** null borra el valor (los % vuelven al general). */
  supplier_price_usd?: string | null
  supplier_shipping_usd?: string | null
  ml_shipping_ars?: string | null
  ml_fee_pct?: string | null
  import_tax_pct?: string | null
}

/** Desglose por unidad en ARS (calculado en el backend con Decimal). */
export interface Margin {
  complete: boolean
  missing: string[]
  sale_price: string | null
  ml_fee: string | null
  ml_fixed_fee: string | null
  ml_shipping: string | null
  supplier_cost: string | null
  import_taxes: string | null
  total_cost: string | null
  profit: string | null
  margin_pct: string | null
  roi_pct: string | null
  breakeven_price: string | null
  ml_fee_pct: string
  import_tax_pct: string
  fx_ars_per_usd: string | null
}

/** Valores generales de la calculadora (compartidos). */
export interface BusinessParams {
  fx_ars_per_usd: string | null
  ml_fee_pct: string
  ml_fixed_fee_ars: string
  import_tax_pct: string
  updated_by: string
  updated_at: string | null
}

export type BusinessParamsPatch = Partial<Pick<BusinessParams, 'fx_ars_per_usd' | 'ml_fee_pct' | 'ml_fixed_fee_ars' | 'import_tax_pct'>>

/* ---------- Más vendidos cargados a mano (relevamientos) ---------- */
export type Movement = 'new' | 'up' | 'down' | 'same'

export interface SurveyEntryInput {
  title: string
  url?: string | null
  price?: string | null
  sold_approx?: number | null
}

export interface SurveyInput {
  category_id: string
  category_name: string
  entries: SurveyEntryInput[]
}

export interface SurveyEntry {
  position: number
  title: string
  url: string | null
  price: string | null
  currency: string
  /** Ventas aproximadas que muestra ML ("+1000 vendidos"): un piso, no un número exacto. */
  sold_approx: number | null
  match_key: string
  movement: Movement
  previous_position: number | null
  previous_sold_approx: number | null
  weeks_in_top: number
  weeks_window: number
}

export interface SurveySummary {
  id: number
  category_id: string
  category_name: string
  captured_at: string
  created_by: string
  entries: number
}

export interface SurveyView {
  survey: SurveySummary
  previous: SurveySummary | null
  entries: SurveyEntry[]
  dropped: { title: string; url: string | null; previous_position: number }[]
}

export interface CategoryRankings {
  category_id: string
  latest: SurveyView | null
  history: SurveySummary[]
}

/* ---------- Tendencias semana a semana ---------- */
export interface TrendMovement {
  keyword: string
  position: number
  group: TrendGroup
  group_rank: number
  /** first = no hay captura anterior · block = cambió de bloque · up/down/same dentro del bloque */
  movement: 'first' | 'new' | 'block' | 'up' | 'down' | 'same'
  previous_group: TrendGroup | null
  previous_rank: number | null
  weeks_in_list: number
  weeks_window: number
  rising_streak: number
  /** Pasó de "en alza" a "más buscado", o lleva 2+ semanas seguidas en alza. */
  opportunity: boolean
}

export interface TrendHistory {
  category_id: string | null
  weeks: string[]
  terms: TrendMovement[]
  left: { keyword: string; group: TrendGroup; group_rank: number }[]
}

