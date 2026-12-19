import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { mlApi, qk } from '@/api/endpoints'
import { EmptyState, ErrorBox, Spinner } from '@/components/feedback'
import { PageHeader } from '@/components/PageHeader'
import { CategoryPicker } from '@/features/categories/CategoryPicker'
import { formatMoney, formatNumber } from '@/lib/format'

export function CatalogPage() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const cat = params.get('cat') ?? ''
  const [text, setText] = useState(q)
  const key = qk.catalogSearch({ q, cat })
  const enabled = q.length >= 2 || Boolean(cat)
  const query = { q: q || undefined, category_id: cat || undefined }

  const search = useQuery({ queryKey: key, queryFn: () => mlApi.catalogSearch(query), enabled })
  const qc = useQueryClient()
  const refresh = useMutation({
    mutationFn: () => mlApi.catalogSearch({ ...query, refresh: true }),
    onSuccess: (data) => qc.setQueryData(key, data),
  })

  const update = (patch: Record<string, string>) => {
    const next = { q, cat, ...patch }
    setParams(Object.fromEntries(Object.entries(next).filter(([, v]) => v)))
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    update({ q: text.trim() })
  }
  const d = search.data

  return (
    <>
      <PageHeader
        title="Catálogo"
        subtitle="Fichas de producto del catálogo de Mercado Libre: marca, modelo, atributos y fotos. Se guardan localmente; sólo 'Actualizar' vuelve a consultar."
        actions={enabled && <button className="btn" onClick={() => refresh.mutate()} disabled={search.isFetching || refresh.isPending}>Actualizar desde ML</button>}
      />
      <div className="stack">
        <form className="card stack" onSubmit={submit}>
          <div className="row">
            <input className="input" style={{ flex: 1, minWidth: 240 }} placeholder="Ej.: auriculares bluetooth" value={text} onChange={(e) => setText(e.target.value)} />
            <button className="btn btn-primary" type="submit">Buscar</button>
          </div>
          <CategoryPicker allowEmpty value={cat} onChange={(id) => update({ cat: id })} />
        </form>
        {!enabled && <EmptyState>Escribí un producto o elegí una categoría. Tip: tocá un término en Tendencias.</EmptyState>}
        {(search.isFetching || refresh.isPending) && <Spinner />}
        <ErrorBox error={search.error ?? refresh.error} />
        {d && (
          <>
            <div className="muted small">{formatNumber(d.total)} productos de catálogo · mostrando {d.results.length}. El precio sólo aparece si Mercado Libre lo informa.</div>
            <div className="grid-cards">
              {d.results.map((p) => (
                <Link key={p.id} to={`/catalogo/${p.id}`} className="card product-card">
                  {p.pictures[0] ? <img src={p.pictures[0]} alt="" loading="lazy" /> : <div className="thumb" />}
                  <div className="name">{p.name}</div>
                  <div className="row small">
                    {p.brand && <span className="badge">{p.brand}</span>}
                    {p.model && <span className="badge">{p.model}</span>}
                  </div>
                  {p.price && <div><strong>{formatMoney(p.price, p.currency)}</strong></div>}
                  <div className="muted small"><code>{p.id}</code></div>
                </Link>
              ))}
            </div>
          </>
        )}
      </div>
    </>
  )
}
