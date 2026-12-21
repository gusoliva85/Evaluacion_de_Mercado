import { useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import { mlApi, qk } from '@/api/endpoints'
import { Icon } from '@/components/Icon'
import { DemandSection } from '@/features/demand/DemandSection'
import { CategoryTree } from './CategoryTree'

/** Portada · Lo más pedido (ver ESTILO.md › Lo más pedido): a la izquierda el árbol de categorías
 *  (Todo Argentina → categoría → subcategoría); a la derecha, los productos de lo más buscado ahí,
 *  ordenados por cuánto se busca. Abrir una categoría no gasta: descargar o actualizar se pregunta
 *  antes, con el costo y la fecha de los datos. */
export function LoMasPedidoPage() {
  const [params, setParams] = useSearchParams()
  const cat = params.get('cat')
  const detail = useQuery({ queryKey: qk.category(cat ?? ''), queryFn: () => mlApi.category(cat!), enabled: Boolean(cat), staleTime: 24 * 60 * 60_000 })
  const path = detail.data?.path ?? []
  const name = cat ? (detail.data?.name ?? 'Cargando…') : 'Todo Argentina'
  const trail = path.slice(0, -1).map((p) => p.name).join(' › ')

  return (
    <div className="lb">
      <aside className="lb-index" aria-label="Categorías">
        <CategoryTree title="Lo más pedido" subtitle="Elegí una categoría y bajá a sus subcategorías" value={cat} onChange={(id) => setParams(id ? { cat: id } : {})} />
      </aside>
      <section className="lb-detail" aria-live="polite">
        <DemandSection
          key={cat ?? 'general'}
          categoryId={cat}
          eyebrow={`Lo más pedido${trail ? ` · ${trail}` : ' · Mercado Libre Argentina'}`}
          title={name}
          subtitle={cat ? 'Los productos de lo más buscado en esta categoría, del más buscado al menos' : 'Los productos de lo más buscado del país, del más buscado al menos'}
          actions={
            <Link className="btn btn-ghost-dark" to={cat ? `/buscado/${cat}` : '/buscado'}>
              <Icon name="trend" size={16} /> Ver tendencias
            </Link>
          }
        />
      </section>
    </div>
  )
}
