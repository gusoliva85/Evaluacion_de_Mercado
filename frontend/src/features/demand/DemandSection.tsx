import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { mlApi, qk } from '@/api/endpoints'
import type { DemandProduct } from '@/api/types'
import { ErrorBox, Spinner } from '@/components/feedback'
import { Icon } from '@/components/Icon'

const AUDIENCES = ['Hombre', 'Mujer', 'Niños', 'Bebés', 'Unisex', 'General'] as const

/** Rangos de precio (ARS). Se completan solos cuando ML informe precios. */
const PRICE_RANGES: { label: string; max: number }[] = [
  { label: 'Hasta $20.000', max: 20_000 },
  { label: '$20.000 – $60.000', max: 60_000 },
  { label: '$60.000 – $150.000', max: 150_000 },
  { label: 'Más de $150.000', max: Infinity },
]

interface Props {
  /** null = general (todo Argentina) */
  categoryId: string | null
  title: string
  /** Rubro: descargar lo que falte al abrir. General: sólo con el botón. */
  autoFetch?: boolean
}

/** Productos más pedidos: términos más buscados → productos de catálogo de cada término.
 *  Por defecto sólo lee lo guardado (0 llamadas a ML). */
export function DemandSection({ categoryId, title, autoFetch = false }: Props) {
  const qc = useQueryClient()
  const key = qk.demand(categoryId)
  const demand = useQuery({ queryKey: key, queryFn: () => mlApi.demand(categoryId) })
  const build = useMutation({
    mutationFn: () => mlApi.demand(categoryId, true),
    onSuccess: (d) => { qc.setQueryData(key, d); qc.invalidateQueries({ queryKey: qk.overview }) },
    onSettled: () => qc.invalidateQueries({ queryKey: qk.usage }),
  })
  const [audience, setAudience] = useState<string>('Todos')

  const d = demand.data
  const missing = d ? d.terms_total - d.terms_ready : 0
  const incomplete = d !== undefined && (d.status === 'pending' || d.status === 'partial')

  // Rubro abierto: baja una sola vez lo que falte (≈1 llamada por término faltante).
  const tried = useRef(false)
  useEffect(() => {
    if (autoFetch && incomplete && !tried.current) {
      tried.current = true
      build.mutate()
    }
  }, [autoFetch, incomplete, build])

  const askBuild = () => {
    const ok = window.confirm(
      `Se van a pedir a Mercado Libre los productos de ${missing} términos (≈${missing + (d?.status === 'pending' ? 1 : 0)} llamadas, ` +
      `espaciadas). Lo ya guardado no se vuelve a pedir. ¿Continuar?`,
    )
    if (ok) build.mutate()
  }

  const counts = useMemo(() => {
    const c: Record<string, number> = {}
    for (const p of d?.products ?? []) c[p.audience] = (c[p.audience] ?? 0) + 1
    return c
  }, [d])
  const shown = (d?.products ?? []).filter((p) => audience === 'Todos' || p.audience === audience)
  const withPrice = (d?.products ?? []).filter((p) => p.product.price)

  return (
    <section className="card stack-sm">
      <div className="spread">
        <div className="section-title">
          <Icon name="trophy" /><h2>{title}</h2>
          <span className="muted">según lo más buscado · no son ventas</span>
        </div>
        {incomplete && !autoFetch && (
          <button className="btn btn-primary" onClick={askBuild} disabled={build.isPending}>
            <Icon name="download" size={16} /> {build.isPending ? 'Armando lista…' : `Armar lista (~${missing} llamadas)`}
          </button>
        )}
      </div>

      {(demand.isLoading || build.isPending) && <Spinner label={build.isPending ? 'Pidiendo productos a Mercado Libre…' : 'Cargando…'} />}
      <ErrorBox error={demand.error ?? build.error} />

      {d?.status === 'blocked' && (
        <div className="muted">Mercado Libre no habilita las tendencias de búsqueda para este rubro.</div>
      )}
      {d && d.status === 'pending' && !build.isPending && (
        <div className="empty">Todavía no hay productos guardados para esta lista.</div>
      )}

      {d && d.products.length > 0 && (
        <>
          <div className="muted small">
            {d.products.length} productos de {d.terms_ready} de {d.terms_total} términos más buscados
            {d.status === 'partial' && ' · lista incompleta'}. Cada producto muestra el término que lo trajo.
          </div>
          <div className="seg" role="tablist" aria-label="Público">
            {['Todos', ...AUDIENCES].filter((a) => a === 'Todos' || counts[a]).map((a) => (
              <button key={a} role="tab" aria-selected={audience === a} className={`seg-btn${audience === a ? ' on' : ''}`} onClick={() => setAudience(a)}>
                {a} <span className="seg-n">{a === 'Todos' ? d.products.length : counts[a]}</span>
              </button>
            ))}
          </div>
          <div className="grid-cards">
            {shown.map((p, i) => <DemandCard key={p.product.id} p={p} index={i} />)}
          </div>
          <PriceRanges products={withPrice} total={d.products.length} />
        </>
      )}
    </section>
  )
}

function DemandCard({ p, index }: { p: DemandProduct; index: number }) {
  const pic = p.product.pictures[0]
  return (
    <Link to={`/catalogo/${p.product.id}`} className="card product-card demand-card" style={{ animationDelay: `${Math.min(index, 12) * 30}ms` }}>
      <span className="demand-rank" title="Posición del término en lo más buscado">#{p.term_position}</span>
      {pic ? <img src={pic} alt="" loading="lazy" /> : <div className="thumb" />}
      <div className="name">{p.product.name}</div>
      <div className="row small">
        {p.product.brand && <span className="badge">{p.product.brand}</span>}
        {p.audience !== 'General' && <span className="badge">{p.audience}</span>}
      </div>
      <div className="muted small">por la búsqueda «{p.term}»</div>
    </Link>
  )
}

function PriceRanges({ products, total }: { products: DemandProduct[]; total: number }) {
  if (products.length === 0) {
    return (
      <div className="note small">
        <b>Por rango de precio:</b> Mercado Libre no nos informa precios todavía (el catálogo viene sin precio y la
        búsqueda de publicaciones está bloqueada). Los {total} productos se agrupan acá solos cuando lo habiliten.
      </div>
    )
  }
  const groups = PRICE_RANGES.map((r, i) => ({
    ...r,
    items: products.filter((p) => {
      const v = Number(p.product.price ?? 0)
      return v <= r.max && v > (i === 0 ? -Infinity : PRICE_RANGES[i - 1].max)
    }),
  }))
  return (
    <div className="stack-sm">
      <h3>Por rango de precio</h3>
      {groups.map((g) => g.items.length > 0 && (
        <div key={g.label} className="small"><b>{g.label}</b> · {g.items.map((p) => p.product.name).join(' · ')}</div>
      ))}
    </div>
  )
}
