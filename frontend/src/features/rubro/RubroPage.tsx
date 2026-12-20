import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ApiError } from '@/api/client'
import { mlApi, qk } from '@/api/endpoints'
import { ErrorBox, Spinner } from '@/components/feedback'
import { Icon } from '@/components/Icon'
import { PageHeader } from '@/components/PageHeader'
import { DemandSection } from '@/features/demand/DemandSection'
import { formatCompact, formatDate, formatMoney, formatNumber } from '@/lib/format'

/** Detalle de un rubro: ranking de más vendidos, lo más buscado y subrubros.
 *  La primera visita descarga lo que falte (≈3 llamadas); después lee de la caché local. */
export function RubroPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const detail = useQuery({ queryKey: qk.category(id), queryFn: () => mlApi.category(id) })
  const best = useQuery({ queryKey: qk.bestSellers(id), queryFn: () => mlApi.bestSellers(id) })
  const trends = useQuery({ queryKey: qk.trends(id), queryFn: () => mlApi.trends(id) })
  const refresh = useMutation({
    mutationFn: async () => {
      const [b, t] = await Promise.allSettled([mlApi.bestSellers(id, true), mlApi.trends(id, true)])
      if (b.status === 'fulfilled') qc.setQueryData(qk.bestSellers(id), b.value)
      if (t.status === 'fulfilled') qc.setQueryData(qk.trends(id), t.value)
    },
    onSettled: () => { best.refetch(); qc.invalidateQueries({ queryKey: qk.overview }) },
  })

  const d = detail.data
  const blocked = best.error instanceof ApiError && best.error.code === 'upstream_forbidden'
  const children = [...(d?.children ?? [])].sort((a, b) => (b.total_items ?? 0) - (a.total_items ?? 0))
  const max = Math.max(1, ...children.map((c) => c.total_items ?? 0))

  return (
    <>
      <PageHeader
        eyebrow="Rubro"
        title={d?.name ?? id}
        subtitle={
          <span className="row small">
            <button className="btn btn-sm" onClick={() => navigate('/rubros')}><Icon name="back" size={14} /> Todos los rubros</button>
            {d?.path.slice(0, -1).map((p) => <Link key={p.id} to={`/rubros/${p.id}`}>{p.name} ›</Link>)}
            {d && <span className="muted">{formatNumber(d.total_items)} publicaciones activas</span>}
          </span>
        }
        actions={
          <>
            <Link className="btn" to={`/catalogo?cat=${id}`}><Icon name="box" size={16} /> Catálogo</Link>
            <button className="btn btn-primary" onClick={() => refresh.mutate()} disabled={refresh.isPending}>
              <Icon name="refresh" size={16} /> {refresh.isPending ? 'Actualizando…' : 'Actualizar desde ML'}
            </button>
          </>
        }
      />
      <div className="stack">
        <ErrorBox error={detail.error} />

        <section className="card stack-sm">
          <div className="section-title"><Icon name="trophy" /><h2>Más vendidos</h2>{best.data && <span className="muted">captura {formatDate(best.data.captured_at)}</span>}</div>
          {best.isLoading && <Spinner label="Cargando ranking…" />}
          {blocked && (
            <div className="lock">
              <span className="ico"><Icon name="lock" /></span>
              <div>
                <strong style={{ color: 'var(--c-text)' }}>Mercado Libre no habilita todavía el ranking de este rubro para nuestra app.</strong>
                <div>Mientras tanto, abajo está lo más buscado del rubro. El estado se guarda 24 h para no insistir con llamadas.</div>
              </div>
            </div>
          )}
          {best.error && !blocked && <ErrorBox error={best.error} />}
          {best.data && (
            <ol className="rank-list">
              {best.data.entries.map((e, i) => (
                <li key={e.entity_id} className="rank-item" style={{ ['--i' as string]: i }}>
                  <span className="rank-num">{e.position}</span>
                  {e.listing?.thumbnail ? <img className="thumb" src={e.listing.thumbnail} alt="" loading="lazy" /> : <div className="thumb" />}
                  <div>
                    <div className="rank-title">{e.listing?.title ?? <span className="muted">Sin detalle</span>}</div>
                    <div className="muted small">{e.entity_type === 'PRODUCT' ? 'Producto de catálogo' : 'Publicación'} · <code>{e.entity_id}</code></div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontWeight: 700 }}>{formatMoney(e.listing?.price, e.listing?.currency)}</div>
                    {e.listing?.permalink && <a className="small" href={e.listing.permalink} target="_blank" rel="noreferrer">Ver en ML ↗</a>}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>

        <DemandSection key={id} categoryId={id} title="Productos más pedidos del rubro" autoFetch />

        <section className="card stack-sm">
          <div className="section-title"><Icon name="trend" /><h2>Lo más buscado en el rubro</h2><span className="muted">búsquedas, no ventas · clic para ver en catálogo</span></div>
          {trends.isLoading && <Spinner />}
          <ErrorBox error={trends.error} />
          {trends.data && (
            <ol className="kw-list">
              {trends.data.keywords.map((k, i) => (
                <li key={k.keyword} className="kw-item" style={{ ['--i' as string]: i }} onClick={() => navigate(`/catalogo?q=${encodeURIComponent(k.keyword)}&cat=${id}`)}>
                  <span className="n">{k.position}</span>{k.keyword}
                </li>
              ))}
            </ol>
          )}
        </section>

        {children.length > 0 && (
          <section className="card stack-sm">
            <div className="section-title"><Icon name="layers" /><h2>Subrubros</h2><span className="muted">publicaciones activas (tamaño de la oferta, no ventas)</span></div>
            <div>
              {children.map((c, i) => (
                <div className="bar-row" key={c.id} style={{ ['--i' as string]: i }}>
                  <button onClick={() => navigate(`/rubros/${c.id}`)}>{c.name}</button>
                  <div className="bar-wrap"><div className="bar" style={{ width: `${((c.total_items ?? 0) / max) * 100}%`, ['--i' as string]: i }} /></div>
                  <div className="bar-value">{formatCompact(c.total_items)}</div>
                  <div className="tooltip">{c.name}: {formatNumber(c.total_items)} publicaciones</div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </>
  )
}
