import { useQuery } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { mlApi, qk } from '@/api/endpoints'
import { EmptyState, ErrorBox, Notice, Spinner } from '@/components/feedback'
import { ListingTable } from '@/components/ListingTable'
import { PageHeader } from '@/components/PageHeader'
import { PriceStatsGrid } from '@/components/PriceStatsGrid'
import { CategoryPicker } from '@/features/categories/CategoryPicker'
import { formatNumber } from '@/lib/format'

export function SearchPage() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const cat = params.get('cat') ?? ''
  const sort = params.get('sort') ?? ''
  const [text, setText] = useState(q)

  const search = useQuery({
    queryKey: qk.search({ q, cat, sort }),
    queryFn: () => mlApi.search({ q: q || undefined, category_id: cat || undefined, sort: sort || undefined, limit: 50 }),
    enabled: q.length >= 2 || Boolean(cat),
  })

  const update = (patch: Record<string, string>) => {
    const next = { q, cat, sort, ...patch }
    setParams(Object.fromEntries(Object.entries(next).filter(([, v]) => v)))
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    update({ q: text.trim() })
  }
  const d = search.data

  return (
    <>
      <PageHeader title="Búsqueda y precios" subtitle="Rango de precios del mercado argentino para un término y/o categoría." />
      <div className="stack">
        <form className="card stack" onSubmit={submit}>
          <div className="row">
            <input className="input" style={{ flex: 1, minWidth: 240 }} placeholder="Ej.: freidora de aire 5 litros" value={text} onChange={(e) => setText(e.target.value)} />
            <button className="btn btn-primary" type="submit">Buscar</button>
          </div>
          <div className="row">
            <CategoryPicker allowEmpty value={cat} onChange={(id) => update({ cat: id })} />
            {d && d.available_sorts.length > 0 && (
              <label className="field">
                Orden
                <select className="select" value={sort} onChange={(e) => update({ sort: e.target.value })}>
                  <option value="">Relevancia</option>
                  {d.available_sorts.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </label>
            )}
          </div>
        </form>
        {!q && !cat && <EmptyState>Escribí un término o elegí una categoría. Tip: desde Tendencias podés saltar directo acá.</EmptyState>}
        {search.isFetching && <Spinner />}
        <ErrorBox error={search.error} />
        {d && (
          <>
            {d.notice && <Notice>{d.notice}</Notice>}
            <div className="card stack">
              <div className="muted small">{formatNumber(d.total)} resultados en Mercado Libre · mostrando {d.results.length} · modo: {d.mode === 'listings' ? 'publicaciones' : 'catálogo'}</div>
              <PriceStatsGrid stats={d.price_stats} />
            </div>
            <ListingTable rows={d.results.map((l) => ({ key: l.id, entityType: l.entity_type, entityId: l.id, listing: l }))} />
          </>
        )}
      </div>
    </>
  )
}
