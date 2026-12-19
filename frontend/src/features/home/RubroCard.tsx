import type { RubroSummary } from '@/api/types'
import { Icon } from '@/components/Icon'
import { formatCompact, formatMoney } from '@/lib/format'

const STATUS = {
  available: { label: 'Ranking disponible', cls: 'badge-rocket' },
  blocked: { label: 'Ranking bloqueado por ML', cls: '' },
  pending: { label: 'Sin descargar', cls: 'badge-dark' },
} as const

interface Props {
  rubro: RubroSummary
  index: number
  downloading: boolean
  onOpen: () => void
  onDownload: () => void
}

export function RubroCard({ rubro: r, index, downloading, onOpen, onDownload }: Props) {
  const st = STATUS[r.best_sellers_status]
  const needsDownload = r.best_sellers_status === 'pending' || r.trends_status === 'pending'
  return (
    <article className="card card-hover rubro-card" style={{ ['--i' as string]: index }} onClick={onOpen}
      role="link" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onOpen()}>
      <div className="spread">
        <h3>{r.name}</h3>
        <Icon name="arrow" size={16} />
      </div>
      <div className="row">
        <span className={`badge ${st.cls}`}>{r.best_sellers_status === 'blocked' && <Icon name="lock" size={12} />}{st.label}</span>
        {r.total_items !== null && <span className="rubro-meta">{formatCompact(r.total_items)} publicaciones</span>}
      </div>

      {r.best_sellers_status === 'available' && (
        <div className="stack-sm">
          <div className="mini-label">Más vendidos</div>
          <ul className="mini-list">
            {r.best_sellers_top.slice(0, 3).map((e) => (
              <li key={e.entity_id}>
                <span className="n">{e.position}</span>
                <span className="t">{e.listing?.title ?? e.entity_id}</span>
                {e.listing?.price && <span className="muted small" style={{ marginLeft: 'auto' }}>{formatMoney(e.listing.price, e.listing.currency)}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}

      {r.best_sellers_status !== 'available' && r.trends_top.length > 0 && (
        <div className="stack-sm">
          <div className="mini-label">Más buscado (búsquedas, no ventas)</div>
          <ul className="mini-list">
            {r.trends_top.slice(0, 3).map((k) => (
              <li key={k.keyword}><span className="n">{k.position}</span><span className="t">{k.keyword}</span></li>
            ))}
          </ul>
        </div>
      )}

      {needsDownload && (
        <button className="btn btn-sm" style={{ alignSelf: 'flex-start', marginTop: 'auto' }} disabled={downloading}
          onClick={(e) => { e.stopPropagation(); onDownload() }}>
          {downloading ? <><span className="spinner" style={{ width: 14, height: 14 }} /> Descargando…</> : <><Icon name="download" size={14} /> Descargar (~3 llamadas)</>}
        </button>
      )}
    </article>
  )
}
