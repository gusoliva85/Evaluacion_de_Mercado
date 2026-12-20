import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'
import { mlApi, qk } from '@/api/endpoints'
import { Icon } from '@/components/Icon'
import { DemandSection } from '@/features/demand/DemandSection'

const today = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date())

/** Portada (tablero): lo más pedido del país con vista rápida, y los términos más buscados.
 *  Sólo lee lo guardado: abrirla no gasta llamadas a ML. */
export function HomePage() {
  const navigate = useNavigate()
  const overview = useQuery({ queryKey: qk.overview, queryFn: mlApi.overview })
  const o = overview.data
  const blocked = o ? o.rubros.length > 0 && o.rubros.every((r) => r.best_sellers_status !== 'available') : false

  return (
    <div className="stack">
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <div className="eyebrow">Mercado Libre Argentina · {today}</div>
          <h1>Lo más pedido hoy</h1>
        </div>
        <Link className="btn" to="/rubros"><Icon name="layers" size={16} /> Ver por rubro</Link>
      </header>

      {blocked && (
        <div className="note small">
          Mercado Libre todavía no habilita el ranking de <b>más vendidos</b> para la app: esta lista sale de <b>lo más buscado</b>
          (interés, no ventas). Cuando lo habiliten, se reemplaza sola.
        </div>
      )}

      <DemandSection categoryId={null} title="Productos" />

      {o && o.general_trends.length > 0 && (
        <section className="card stack-sm">
          <div className="spread">
            <div className="section-title"><h2>Términos más buscados</h2><span className="muted">general · búsquedas, no ventas</span></div>
            <button className="btn btn-sm" onClick={() => navigate('/tendencias')}>Ver los 50 <Icon name="arrow" size={14} /></button>
          </div>
          <ol className="kw-list">
            {o.general_trends.map((k, i) => (
              <li key={k.keyword} className="kw-item" style={{ ['--i' as string]: i }}>
                <span className="n">{k.position}</span>
                <Link className="link-btn" to={`/catalogo?q=${encodeURIComponent(k.keyword)}`}>{k.keyword}</Link>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  )
}
