import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { mlApi, qk } from '@/api/endpoints'
import { EmptyState, ErrorBox, Spinner } from '@/components/feedback'
import { PageHeader } from '@/components/PageHeader'
import { formatDate } from '@/lib/format'

export function HistoryPage() {
  const q = useQuery({ queryKey: qk.snapshots(), queryFn: () => mlApi.snapshots() })
  return (
    <>
      <PageHeader title="Histórico de capturas" subtitle="Cada consulta de ranking o tendencias queda guardada con fecha. Es la base para ver evolución." />
      <div className="stack">
        {q.isLoading && <Spinner />}
        <ErrorBox error={q.error} />
        {q.data?.length === 0 && <EmptyState>Todavía no hay capturas. Consultá Más vendidos o Tendencias.</EmptyState>}
        {q.data && q.data.length > 0 && (
          <div className="card" style={{ padding: 0 }}>
            <table className="table">
              <thead><tr><th>Fecha</th><th>Tipo</th><th>Categoría</th><th className="num">Registros</th></tr></thead>
              <tbody>
                {q.data.map((s) => (
                  <tr key={`${s.kind}-${s.id}`}>
                    <td>{formatDate(s.captured_at)}</td>
                    <td><span className="badge">{s.kind === 'ranking' ? 'Más vendidos' : 'Tendencias'}</span></td>
                    <td>{s.category_id ? <Link to={s.kind === 'ranking' ? `/relevamientos?cat=${s.category_id}` : `/buscado/${s.category_id}`}><code>{s.category_id}</code></Link> : <span className="muted">General</span>}</td>
                    <td className="num">{s.entries}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  )
}
