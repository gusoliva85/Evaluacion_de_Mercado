import type { Listing } from '@/api/types'
import { formatMoney } from '@/lib/format'

export interface ListingRow {
  key: string
  position?: number
  entityType: string
  entityId: string
  listing: Listing | null
}

export function ListingTable({ rows, showPosition = false }: { rows: ListingRow[]; showPosition?: boolean }) {
  return (
    <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
      <table className="table">
        <thead>
          <tr>
            {showPosition && <th>#</th>}
            <th />
            <th>Producto</th>
            <th>Tipo</th>
            <th className="num">Precio</th>
            <th>Envío</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const l = r.listing
            return (
              <tr key={r.key}>
                {showPosition && <td className="pos">{r.position}</td>}
                <td>{l?.thumbnail ? <img className="thumb" src={l.thumbnail} alt="" loading="lazy" /> : <div className="thumb" />}</td>
                <td>
                  <div>{l?.title ?? <span className="muted">Sin detalle disponible</span>}</div>
                  <div className="muted small"><code>{r.entityId}</code></div>
                </td>
                <td><span className="badge">{r.entityType === 'PRODUCT' ? 'Catálogo' : 'Publicación'}</span></td>
                <td className="num">{formatMoney(l?.price, l?.currency)}</td>
                <td>{l?.free_shipping ? <span className="badge badge-ok">Gratis</span> : <span className="muted">—</span>}</td>
                <td>{l?.permalink && <a href={l.permalink} target="_blank" rel="noreferrer">Ver ↗</a>}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
