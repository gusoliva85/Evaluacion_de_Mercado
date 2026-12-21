import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { mlApi, qk } from '@/api/endpoints'
import { Icon } from '@/components/Icon'
import { DemandSection } from '@/features/demand/DemandSection'

const today = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date())

/** Portada: lo más pedido del país como vidriera de tarjetas (ver ESTILO.md › Tablero).
 *  Sólo lee lo guardado: abrirla no gasta llamadas a ML. */
export function HomePage() {
  const overview = useQuery({ queryKey: qk.overview, queryFn: mlApi.overview })
  const o = overview.data
  const blocked = o ? o.rubros.length > 0 && o.rubros.every((r) => r.best_sellers_status !== 'available') : false

  return (
    <div className="stack">
      <DemandSection
        categoryId={null}
        eyebrow={`Mercado Libre Argentina · ${today}`}
        title="Lo más pedido hoy"
        subtitle="Los productos que trae cada una de las búsquedas más hechas del país"
        actions={<Link className="btn btn-ghost-dark" to="/buscado"><Icon name="layers" size={16} /> Ver por rubro</Link>}
      />

      {blocked && (
        <div className="note small">
          Mercado Libre todavía no habilita el ranking de <b>más vendidos</b> para la app: esta lista sale de <b>lo más buscado</b>
          (interés, no ventas). Cuando lo habiliten, se reemplaza sola.
        </div>
      )}
    </div>
  )
}
