/** Cliente HTTP único hacia NUESTRO backend. Ningún componente usa fetch directamente. */

export const API_BASE = import.meta.env.VITE_API_BASE ?? '/api/v1'

export interface ApiErrorBody {
  code: string
  message: string
  details?: Record<string, unknown>
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details: Record<string, unknown>

  constructor(status: number, body: ApiErrorBody) {
    super(body.message)
    this.status = status
    this.code = body.code
    this.details = body.details ?? {}
  }
}

/** Aviso global: la sesión de la plataforma venció o no existe (lo escucha AuthGate). */
export const SESSION_EXPIRED_EVENT = 'em:session-expired'

type Params = Record<string, string | number | boolean | null | undefined>

function buildUrl(path: string, params?: Params): string {
  const qs = new URLSearchParams()
  for (const [k, v] of Object.entries(params ?? {})) {
    if (v !== undefined && v !== null && v !== '') qs.set(k, String(v))
  }
  const q = qs.toString()
  return `${API_BASE}${path}${q ? `?${q}` : ''}`
}

async function request<T>(method: string, path: string, opts: { params?: Params; body?: unknown } = {}): Promise<T> {
  let res: Response
  try {
    res = await fetch(buildUrl(path, opts.params), {
      method,
      credentials: 'same-origin',
      // Cabecera propia: el backend rechaza pedidos sin ella (protección CSRF).
      headers: { 'X-Requested-With': 'fetch', ...(opts.body ? { 'Content-Type': 'application/json' } : {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    })
  } catch {
    throw new ApiError(0, { code: 'network', message: 'No se pudo contactar al backend. ¿Está corriendo?' })
  }
  if (res.status === 204) return undefined as T
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    if (data?.error?.code === 'session_required') window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT))
    if (data?.error) throw new ApiError(res.status, data.error)
    if (res.status === 422) {
      throw new ApiError(422, { code: 'validation', message: 'Parámetros inválidos.', details: data ?? {} })
    }
    throw new ApiError(res.status, { code: 'http_error', message: `Error HTTP ${res.status}` })
  }
  return data as T
}

export const http = {
  get: <T>(path: string, params?: Params) => request<T>('GET', path, { params }),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, { body }),
  patch: <T>(path: string, body?: unknown) => request<T>('PATCH', path, { body }),
  put: <T>(path: string, body?: unknown) => request<T>('PUT', path, { body }),
  delete: <T>(path: string) => request<T>('DELETE', path),
}
