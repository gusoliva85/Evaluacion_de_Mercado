import type { QueryClient } from '@tanstack/react-query'
import { http } from './client'
import type {
  AuthStatus, AuthorizeResponse, BusinessParams, BusinessParamsPatch, Candidate, CandidateInput, CandidatePatch, BestSellers, CallUsage, SessionInfo, CatalogProduct, CatalogSearch, Category,
  CategoryDetail, CategoryRankings, Demand, SurveyInput, SurveySummary, Overview, RawResponse, RubroSummary, RawResponseSummary, SearchResult, SnapshotSummary, TrendHistory, Trends,
} from './types'

export const sessionApi = {
  current: () => http.get<SessionInfo>('/session'),
  login: (username: string, password: string) => http.post<SessionInfo>('/session/login', { username, password }),
  logout: () => http.post<SessionInfo>('/session/logout'),
}

export const authApi = {
  status: () => http.get<AuthStatus>('/auth/mercadolibre/status'),
  authorize: () => http.post<AuthorizeResponse>('/auth/mercadolibre/authorize'),
  manual: (redirected_url: string) => http.post<AuthStatus>('/auth/mercadolibre/manual', { redirected_url }),
  complete: (code: string, state: string) => http.post<AuthStatus>('/auth/mercadolibre/manual', { code, state }),
  disconnect: () => http.delete<void>('/auth/mercadolibre'),
}

export const mlApi = {
  /** Portada: sólo datos ya descargados (el backend no llama a ML). */
  overview: () => http.get<Overview>('/mercadolibre/overview'),
  /** Llamadas reales a ML usadas hoy y tope diario (no llama a ML). */
  usage: () => http.get<CallUsage>('/mercadolibre/usage'),
  /** Lo más pedido a nivel producto. 'saved': sólo lo guardado, aunque sea viejo (0 llamadas) ·
   *  'complete': baja lo que falta · 'refresh': vuelve a pedir búsquedas de la semana y productos. */
  demand: (categoryId: string | null, mode: 'saved' | 'complete' | 'refresh' = 'saved') =>
    http.get<Demand>('/mercadolibre/demand', {
      ...(categoryId ? { category_id: categoryId } : {}), fetch: mode === 'complete', refresh: mode === 'refresh',
    }),
  /** Baja lo que falte de un rubro (~3 llamadas la primera vez; lo guardado no se repide). */
  downloadRubro: (id: string) => http.post<RubroSummary>(`/mercadolibre/rubros/${id}/download`),
  categories: (refresh = false) => http.get<Category[]>('/mercadolibre/categories', { refresh }),
  category: (id: string, refresh = false) => http.get<CategoryDetail>(`/mercadolibre/categories/${id}`, { refresh }),
  catalogSearch: (p: { q?: string; category_id?: string; offset?: number; refresh?: boolean }) =>
    http.get<CatalogSearch>('/mercadolibre/catalog/search', { limit: 20, ...p }),
  catalogProduct: (id: string, refresh = false) =>
    http.get<CatalogProduct>(`/mercadolibre/catalog/products/${id}`, { refresh }),
  /** refresh=false reutiliza la última captura reciente del backend (no gasta llamadas a ML). */
  bestSellers: (categoryId: string, refresh = false) =>
    http.get<BestSellers>('/mercadolibre/best-sellers', { category_id: categoryId, refresh }),
  /** Tendencias semana a semana con lo guardado (0 llamadas). */
  trendsHistory: (categoryId?: string) =>
    http.get<TrendHistory>('/mercadolibre/trends/history', { category_id: categoryId }),
  /** saved=true: sólo la última captura guardada (0 llamadas; 409 si no hay ninguna). */
  trends: (categoryId?: string, refresh = false, saved = false) =>
    http.get<Trends>('/mercadolibre/trends', { category_id: categoryId, refresh, saved }),
  search: (p: { q?: string; category_id?: string; sort?: string; limit?: number; offset?: number }) =>
    http.get<SearchResult>('/mercadolibre/search', p),
  snapshots: (categoryId?: string) => http.get<SnapshotSummary[]>('/mercadolibre/snapshots', { category_id: categoryId }),
}

/** Candidatos a importar: datos propios, nunca llaman a Mercado Libre. */
export const rankingsApi = {
  index: () => http.get<SurveySummary[]>('/manual-rankings'),
  category: (categoryId: string) => http.get<CategoryRankings>(`/manual-rankings/${categoryId}`),
  add: (data: SurveyInput) => http.post<CategoryRankings>('/manual-rankings', data),
  remove: (surveyId: number) => http.delete<void>(`/manual-rankings/surveys/${surveyId}`),
}

export const candidatesApi = {
  list: () => http.get<Candidate[]>('/candidates'),
  add: (data: CandidateInput) => http.post<Candidate>('/candidates', data),
  update: (id: number, data: CandidatePatch) => http.patch<Candidate>(`/candidates/${id}`, data),
  remove: (id: number) => http.delete<void>(`/candidates/${id}`),
  params: () => http.get<BusinessParams>('/candidates/params'),
  updateParams: (data: BusinessParamsPatch) => http.put<BusinessParams>('/candidates/params', data),
}

/** Claves de cache de React Query centralizadas (evita strings sueltos). */
export const dataApi = {
  responses: (path?: string) => http.get<RawResponseSummary[]>('/data/responses', { path }),
  response: (id: number) => http.get<RawResponse>(`/data/responses/${id}`),
}

/** Borra de memoria todo lo cargado salvo la sesión (al entrar o salir de la plataforma).
 *  No usar `clear()`: desconectaría la consulta de sesión que mira AuthGate. */
export const forgetDataExceptSession = (qc: QueryClient) =>
  qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'session' })

export const qk = {
  overview: ['ml', 'overview'] as const,
  session: ['session'] as const,
  candidates: ['candidates'] as const,
  params: ['candidates', 'params'] as const,
  rankings: ['rankings'] as const,
  ranking: (categoryId: string) => ['rankings', categoryId] as const,
  usage: ['ml', 'usage'] as const,
  demand: (categoryId: string | null) => ['ml', 'demand', categoryId ?? 'general'] as const,
  catalogSearch: (p: object) => ['ml', 'catalog', 'search', p] as const,
  catalogProduct: (id: string) => ['ml', 'catalog', 'product', id] as const,
  rawResponses: (path?: string) => ['data', 'responses', path ?? ''] as const,
  rawResponse: (id: number) => ['data', 'response', id] as const,
  authStatus: ['auth', 'ml', 'status'] as const,
  categories: ['ml', 'categories'] as const,
  category: (id: string) => ['ml', 'category', id] as const,
  bestSellers: (id: string) => ['ml', 'best-sellers', id] as const,
  trends: (id?: string) => ['ml', 'trends', id ?? 'all'] as const,
  trendsHistory: (id?: string) => ['ml', 'trends-history', id ?? 'all'] as const,
  search: (p: object) => ['ml', 'search', p] as const,
  snapshots: (id?: string) => ['ml', 'snapshots', id ?? 'all'] as const,
}
