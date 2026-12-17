import { http } from './client'
import type {
  AuthStatus, AuthorizeResponse, BestSellers, Category, CategoryDetail, SearchResult,
  SnapshotSummary, Trends,
} from './types'

export const authApi = {
  status: () => http.get<AuthStatus>('/auth/mercadolibre/status'),
  authorize: () => http.post<AuthorizeResponse>('/auth/mercadolibre/authorize'),
  manual: (redirected_url: string) => http.post<AuthStatus>('/auth/mercadolibre/manual', { redirected_url }),
  complete: (code: string, state: string) => http.post<AuthStatus>('/auth/mercadolibre/manual', { code, state }),
  disconnect: () => http.delete<void>('/auth/mercadolibre'),
}

export const mlApi = {
  categories: (refresh = false) => http.get<Category[]>('/mercadolibre/categories', { refresh }),
  category: (id: string) => http.get<CategoryDetail>(`/mercadolibre/categories/${id}`),
  /** refresh=false reutiliza la última captura reciente del backend (no gasta llamadas a ML). */
  bestSellers: (categoryId: string, refresh = false) =>
    http.get<BestSellers>('/mercadolibre/best-sellers', { category_id: categoryId, refresh }),
  trends: (categoryId?: string, refresh = false) =>
    http.get<Trends>('/mercadolibre/trends', { category_id: categoryId, refresh }),
  search: (p: { q?: string; category_id?: string; sort?: string; limit?: number; offset?: number }) =>
    http.get<SearchResult>('/mercadolibre/search', p),
  snapshots: (categoryId?: string) => http.get<SnapshotSummary[]>('/mercadolibre/snapshots', { category_id: categoryId }),
}

/** Claves de cache de React Query centralizadas (evita strings sueltos). */
export const qk = {
  authStatus: ['auth', 'ml', 'status'] as const,
  categories: ['ml', 'categories'] as const,
  category: (id: string) => ['ml', 'category', id] as const,
  bestSellers: (id: string) => ['ml', 'best-sellers', id] as const,
  trends: (id?: string) => ['ml', 'trends', id ?? 'all'] as const,
  search: (p: object) => ['ml', 'search', p] as const,
  snapshots: (id?: string) => ['ml', 'snapshots', id ?? 'all'] as const,
}
