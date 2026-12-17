import { Link } from 'react-router-dom'
import { ApiError } from '@/api/client'

export function Spinner({ label = 'Cargando…' }: { label?: string }) {
  return (
    <div className="row muted" role="status">
      <div className="spinner" /> {label}
    </div>
  )
}

export function ErrorBox({ error }: { error: unknown }) {
  if (!error) return null
  const api = error instanceof ApiError ? error : null
  const message = api?.message ?? (error instanceof Error ? error.message : 'Error inesperado')
  const hasDetails = api && Object.keys(api.details).length > 0
  return (
    <div className="alert alert-error" role="alert">
      <strong>{message}</strong>
      {api?.code === 'not_authenticated' && (
        <div>
          Andá a <Link to="/conexion">Conexión</Link> para vincular la cuenta.
        </div>
      )}
      {hasDetails && <pre>{JSON.stringify(api.details, null, 2)}</pre>}
    </div>
  )
}

export function Notice({ children }: { children: React.ReactNode }) {
  return <div className="alert alert-warning">{children}</div>
}

export function EmptyState({ children }: { children: React.ReactNode }) {
  return <div className="card muted">{children}</div>
}
