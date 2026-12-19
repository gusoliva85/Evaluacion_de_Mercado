import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { dataApi, qk } from '@/api/endpoints'
import { EmptyState, ErrorBox, Spinner } from '@/components/feedback'
import { PageHeader } from '@/components/PageHeader'
import { formatDate, formatNumber } from '@/lib/format'

/** Todo lo que devolvió Mercado Libre, tal cual. Lee sólo de la base local: 0 llamadas a ML. */
export function RawDataPage() {
  const [params, setParams] = useSearchParams()
  const selected = Number(params.get('id')) || null
  const [filter, setFilter] = useState('')
  const list = useQuery({ queryKey: qk.rawResponses(), queryFn: () => dataApi.responses() })
  const detail = useQuery({
    queryKey: qk.rawResponse(selected ?? 0),
    queryFn: () => dataApi.response(selected!),
    enabled: selected !== null,
  })
  const rows = (list.data ?? []).filter((r) => r.path.toLowerCase().includes(filter.toLowerCase()))

  return (
    <>
      <PageHeader
        title="Datos crudos"
        subtitle="Cada respuesta de Mercado Libre guardada localmente, tal cual llegó. Sirve para decidir qué datos usar. Esta pantalla no consulta a Mercado Libre."
      />
      <div className="stack">
        <input className="input" placeholder="Filtrar por recurso (ej.: trends, products)" value={filter} onChange={(e) => setFilter(e.target.value)} />
        {list.isLoading && <Spinner />}
        <ErrorBox error={list.error} />
        {list.data?.length === 0 && <EmptyState>Todavía no hay respuestas guardadas.</EmptyState>}
        {rows.length > 0 && (
          <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
            <table className="table">
              <thead><tr><th>Recurso</th><th>Parámetros</th><th>Estado</th><th>Obtenido</th><th className="num">Tamaño</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className={`clickable${r.id === selected ? ' sel' : ''}`} onClick={() => setParams({ id: String(r.id) })}>
                    <td><code>{r.path}</code></td>
                    <td className="small muted">{Object.keys(r.params).length ? JSON.stringify(r.params) : '—'}</td>
                    <td className={r.status_code < 400 ? 'status-ok' : 'status-err'}>{r.status_code}</td>
                    <td className="small">{formatDate(r.fetched_at)}</td>
                    <td className="num small">{formatNumber(Math.round(r.size_bytes / 1024))} KB</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {selected !== null && (
          <div className="card stack">
            {detail.isLoading && <Spinner />}
            <ErrorBox error={detail.error} />
            {detail.data && (
              <>
                <div className="row">
                  <strong><code>{detail.data.path}</code></strong>
                  <span className={detail.data.status_code < 400 ? 'status-ok' : 'status-err'}>{detail.data.status_code}</span>
                  <button className="btn" onClick={() => navigator.clipboard.writeText(JSON.stringify(detail.data.body, null, 2))}>Copiar JSON</button>
                </div>
                <div className="json">{JSON.stringify(detail.data.body, null, 2)}</div>
              </>
            )}
          </div>
        )}
      </div>
    </>
  )
}
