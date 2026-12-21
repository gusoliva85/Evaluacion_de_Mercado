import { useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import { mlApi, qk } from '@/api/endpoints'
import { Icon } from '@/components/Icon'
import { DemandSection } from '@/features/demand/DemandSection'
import { CategoryTree } from './CategoryTree'

/** Portada · Lo más pedido (ver ESTILO.md › Lo más pedido): a la izquierda el árbol de categorías
 *  (Todo Argentina → categoría → subcategoría); a la derecha, los productos de lo más buscado ahí,
 *  ordenados por cuánto se busca. Lo que falta se baja solo al abrir (≈2 llamadas por búsqueda,
 *  guardadas: volver a abrir no gasta). */
export function LoMasPedidoPage() {
  const [params, setParams] = useSearchParams()
  const cat = params.get('cat')
  const detail = useQuery({ queryKey: qk.category(cat ?? ''), queryFn: () => mlApi.category(cat!), enabled: Boolean(cat), staleTime: 24 * 60 * 60_000 })
  const path = detail.data?.path ?? []
  const name = cat ? (detail.data?.name ?? 'Cargando…') : 'Todo Argentina'
  const trail = path.slice(0, -1).map((p) => p.name).join(' › ')
  const rubro = path[0]?.id

  return (
    <div className="lb">
      <aside className="lb-index" aria-label="Categorías">
        <CategoryTree value={cat} onChange={(id) => setParams(id ? { cat: id } : {})} />
      </aside>
      <section className="lb-detail" aria-live="polite">
        <DemandSection
          key={cat ?? 'general'}
          categoryId={cat}
          autoFetch
          eyebrow={`Lo más pedido${trail ? ` · ${trail}` : ' · Mercado Libre Argentina'}`}
          title={name}
          subtitle={cat ? 'Los productos de lo más buscado en esta categoría, del más buscado al menos' : 'Los productos de lo más buscado del país, del más buscado al menos'}
          actions={
            <Link className="btn btn-ghost-dark" to={rubro ? `/buscado/${rubro}` : '/buscado'}>
              <Icon name="trend" size={16} /> Qué sube y qué baja
            </Link>
          }
        />
      </section>
    </div>
  )
}
