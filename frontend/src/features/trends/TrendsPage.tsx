import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { mlApi, qk } from '@/api/endpoints'
import { ErrorBox, Notice, Spinner } from '@/components/feedback'
import { PageHeader } from '@/components/PageHeader'
import { CategoryPicker } from '@/features/categories/CategoryPicker'
import { formatDate } from '@/lib/format'

export function TrendsPage() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const categoryId = params.get('cat') ?? ''
  const qc = useQueryClient()
  const refresh = useMutation({
    mutationFn: () => mlApi.trends(categoryId || undefined, true),
    onSuccess: (data) => qc.setQueryData(qk.trends(categoryId || undefined), data),
  })
  const q = useQuery({ queryKey: qk.trends(categoryId || undefined), queryFn: () => mlApi.trends(categoryId || undefined) })

  return (
    <>
      <PageHeader
        title="Tendencias de búsqueda"
        subtitle="Lo más buscado y lo que más crece (actualización semanal de Mercado Libre). Tendencia ≠ ventas."
        actions={<button className="btn" onClick={() => refresh.mutate()} disabled={q.isFetching || refresh.isPending} title="Consulta nueva a Mercado Libre">Actualizar desde ML</button>}
      />
      <div className="stack">
        <div className="card">
          <CategoryPicker allowEmpty emptyLabel="Todo Argentina" value={categoryId} onChange={(id) => setParams(id ? { cat: id } : {})} />
        </div>
        {(q.isFetching || refresh.isPending) && <Spinner />}
        <ErrorBox error={q.error ?? refresh.error} />
        {q.data && (
          <div className="card stack">
            <div className="muted small">Capturado {formatDate(q.data.captured_at)}{q.data.from_cache ? ' (captura guardada)' : ''} · {q.data.keywords.length} términos · clic en un término para verlo en el catálogo</div>
            {q.data.keywords.length === 0 ? (
              <Notice>Mercado Libre no devolvió tendencias para esta categoría.</Notice>
            ) : (
              <div className="chips">
                {q.data.keywords.map((k) => (
                  <button key={k.position} className="chip" onClick={() => navigate(`/catalogo?q=${encodeURIComponent(k.keyword)}${categoryId ? `&cat=${categoryId}` : ''}`)}>
                    <span className="n">#{k.position}</span>{k.keyword}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </>
  )
}
