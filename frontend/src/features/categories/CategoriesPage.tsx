import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import { mlApi, qk } from '@/api/endpoints'
import { ErrorBox, Spinner } from '@/components/feedback'
import { PageHeader } from '@/components/PageHeader'
import { formatNumber } from '@/lib/format'

export function CategoriesPage() {
  const [params, setParams] = useSearchParams()
  const cat = params.get('cat') ?? ''
  const qc = useQueryClient()
  const roots = useQuery({ queryKey: qk.categories, queryFn: () => mlApi.categories() })
  const detail = useQuery({ queryKey: qk.category(cat), queryFn: () => mlApi.category(cat), enabled: Boolean(cat) })
  const refresh = useMutation({
    mutationFn: () => mlApi.category(cat, true),
    onSuccess: (data) => qc.setQueryData(qk.category(cat), data),
  })
  const go = (id: string) => setParams(id ? { cat: id } : {})
  const d = detail.data
  const max = Math.max(1, ...(d?.children.map((c) => c.total_items ?? 0) ?? [1]))
  const children = [...(d?.children ?? [])].sort((a, b) => (b.total_items ?? 0) - (a.total_items ?? 0))

  return (
    <>
      <PageHeader
        title="Categorías"
        subtitle="Árbol de categorías de Mercado Libre Argentina y cantidad de publicaciones activas en cada una (indicador de tamaño de oferta, no de ventas)."
        actions={cat && <button className="btn" onClick={() => refresh.mutate()} disabled={refresh.isPending}>Actualizar desde ML</button>}
      />
      <div className="stack">
        <ErrorBox error={roots.error ?? detail.error ?? refresh.error} />
        {!cat && (
          <div className="card">
            {roots.isLoading && <Spinner />}
            <div className="chips">
              {roots.data?.map((c) => <button key={c.id} className="chip" onClick={() => go(c.id)}>{c.name}</button>)}
            </div>
          </div>
        )}
        {cat && (detail.isLoading || refresh.isPending) && <Spinner />}
        {d && (
          <>
            <div className="card stack">
              <div className="row small">
                <button className="btn" onClick={() => go('')}>Todas</button>
                {d.path.map((p, i) => (
                  <span key={p.id}>{i > 0 && '› '}{p.id === d.id ? <strong>{p.name}</strong> : <a href="#" onClick={(e) => { e.preventDefault(); go(p.id) }}>{p.name}</a>}</span>
                ))}
              </div>
              <div className="row">
                {d.picture && <img className="thumb" src={d.picture} alt="" />}
                <div>
                  <h2>{d.name}</h2>
                  <div className="muted"><strong>{formatNumber(d.total_items)}</strong> publicaciones activas · <code>{d.id}</code></div>
                </div>
              </div>
              <div className="row">
                <Link className="btn" to={`/buscado/${d.id}`} state={{ name: d.name }}>Lo más buscado</Link>
                <Link className="btn" to={`/catalogo?cat=${d.id}`}>Ver catálogo</Link>
                <Link className="btn" to={`/mas-vendidos?cat=${d.id}`}>Más vendidos</Link>
                {d.permalink && <a className="btn" href={d.permalink} target="_blank" rel="noreferrer">Abrir en ML ↗</a>}
              </div>
            </div>
            {children.length > 0 && (
              <div className="card">
                <h3 style={{ marginBottom: 12 }}>Subcategorías ({children.length}) por cantidad de publicaciones</h3>
                {children.map((c) => (
                  <div className="bar-row" key={c.id}>
                    <button onClick={() => go(c.id)}>{c.name}</button>
                    <div className="bar-wrap"><div className="bar" style={{ width: `${((c.total_items ?? 0) / max) * 100}%` }} /></div>
                    <div className="num small" style={{ textAlign: 'right' }}>{formatNumber(c.total_items)}</div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </>
  )
}
