import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { mlApi, qk } from '@/api/endpoints'
import { EmptyState, ErrorBox, Spinner } from '@/components/feedback'
import { ListingTable } from '@/components/ListingTable'
import { PageHeader } from '@/components/PageHeader'
import { PriceStatsGrid } from '@/components/PriceStatsGrid'
import { CategoryPicker } from '@/features/categories/CategoryPicker'
import { formatDate } from '@/lib/format'
import type { Listing } from '@/api/types'

export function BestSellersPage() {
  const [params, setParams] = useSearchParams()
  const categoryId = params.get('cat') ?? ''
  const q = useQuery({
    queryKey: qk.bestSellers(categoryId),
    queryFn: () => mlApi.bestSellers(categoryId),
    enabled: Boolean(categoryId),
  })
  const qc = useQueryClient()
  const refresh = useMutation({
    mutationFn: () => mlApi.bestSellers(categoryId, true),
    onSuccess: (data) => qc.setQueryData(qk.bestSellers(categoryId), data),
  })
  const listings = (q.data?.entries.map((e) => e.listing).filter(Boolean) ?? []) as Listing[]

  return (
    <>
      <PageHeader
        title="Más vendidos"
        subtitle="Top 20 por categoría según Mercado Libre. Cada consulta se guarda como captura para armar histórico."
        actions={categoryId && <button className="btn" onClick={() => refresh.mutate()} disabled={q.isFetching || refresh.isPending} title="Consulta nueva a Mercado Libre">Actualizar desde ML</button>}
      />
      <div className="stack">
        <div className="card">
          <CategoryPicker value={categoryId} onChange={(id) => setParams(id ? { cat: id } : {})} />
        </div>
        {!categoryId && <EmptyState>Elegí una categoría para ver su ranking.</EmptyState>}
        {(q.isFetching || refresh.isPending) && <Spinner label="Consultando ranking y detalles…" />}
        <ErrorBox error={q.error ?? refresh.error} />
        {q.data && (
          <>
            <div className="card stack">
              <div className="row muted small">Capturado {formatDate(q.data.captured_at)}{q.data.from_cache ? ' (captura guardada, sin consultar a ML)' : ''} · {q.data.entries.length} posiciones</div>
              <PriceStatsGrid stats={statsFrom(listings)} />
            </div>
            <ListingTable showPosition rows={q.data.entries.map((e) => ({ key: e.entity_id, position: e.position, entityType: e.entity_type, entityId: e.entity_id, listing: e.listing }))} />
          </>
        )}
      </div>
    </>
  )
}

/** Estadística simple en cliente para el Top 20 (el backend la calcula en búsquedas). */
function statsFrom(listings: Listing[]) {
  const v = listings.filter((l) => l.price !== null).map((l) => Number(l.price)).sort((a, b) => a - b)
  const at = (p: number) => (v.length ? String(v[Math.round((v.length - 1) * p)]) : null)
  return {
    count: v.length,
    currency: listings.find((l) => l.currency)?.currency ?? null,
    min: at(0), p25: at(0.25), median: at(0.5), p75: at(0.75), max: at(1),
    mean: v.length ? String(v.reduce((a, b) => a + b, 0) / v.length) : null,
  }
}
