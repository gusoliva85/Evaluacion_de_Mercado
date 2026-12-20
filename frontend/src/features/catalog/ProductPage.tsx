import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { mlApi, qk } from '@/api/endpoints'
import type { CatalogProduct, DemandProduct } from '@/api/types'
import { ErrorBox, Spinner } from '@/components/feedback'
import { CandidateButton } from '@/components/CandidateButton'
import { useCandidates } from '@/lib/candidates'
import { compareStore, useCompare } from '@/lib/compare'
import { formatMoney } from '@/lib/format'
import { gtinOf, groupAttributes, visibleAttributes } from '@/lib/product'

/** Ficha de producto. Si se llega desde "Lo más pedido" usa esos datos (0 llamadas);
 *  si no, la pide al backend (que reutiliza la caché de ML). */
export function ProductPage() {
  const { id = '' } = useParams()
  const qc = useQueryClient()
  const location = useLocation()
  const demand = useQuery({ queryKey: qk.demand(null), queryFn: () => mlApi.demand(null) })
  const fromState = (location.state as { item?: DemandProduct } | null)?.item
  const item = fromState?.product.id === id ? fromState : demand.data?.products.find((p) => p.product.id === id)

  const candidates = useCandidates()
  const candidate = candidates.data?.find((c) => c.product.id === id)
  const snapshot = item?.product ?? candidate?.product

  const product = useQuery({
    queryKey: qk.catalogProduct(id),
    queryFn: () => mlApi.catalogProduct(id),
    initialData: snapshot,
    staleTime: snapshot ? Infinity : 0,
    // Esperar a las lecturas locales (lo más pedido y candidatos): si el producto está ahí, no se pide a ML.
    enabled: Boolean(fromState) || (!demand.isLoading && !candidates.isLoading),
  })
  const refresh = useMutation({
    mutationFn: () => mlApi.catalogProduct(id, true),
    onSuccess: (data) => qc.setQueryData(qk.catalogProduct(id), data),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.usage }),
  })
  const compare = useCompare()
  const [pic, setPic] = useState(0)
  const p = product.data

  if (!p) {
    return (
      <div className="stack">
        {product.isLoading && <Spinner />}
        <ErrorBox error={product.error} />
      </div>
    )
  }

  const inCompare = compare.some((c) => c.product.id === p.id)
  const toggleCompare = () =>
    inCompare ? compareStore.remove(p.id) : compareStore.add({ product: p, term: item?.term, term_position: item?.term_position, match_warning: item?.match_warning })
  const similar = (demand.data?.products ?? [])
    .filter((x) => x.product.id !== p.id && (x.term === item?.term || (p.domain_id && x.product.domain_id === p.domain_id)))
    .slice(0, 3)
  // Precio de venta: el de ML si lo informa; si no, el cargado a mano en Candidatos.
  const salePrice = p.price
    ? { label: 'Precio en ML', value: formatMoney(p.price, p.currency), title: 'Informado por Mercado Libre' }
    : candidate?.sale_price
      ? { label: 'Precio de venta', value: formatMoney(candidate.sale_price, candidate.sale_currency), title: `Cargado a mano por ${candidate.updated_by}` }
      : { label: 'Precio de venta', value: '[cargalo en Candidatos]', title: 'ML no informa precio para este producto' }
  const gtin = gtinOf(p)
  const nAttrs = visibleAttributes(p).length
  const domain = p.domain_id?.replace(/^MLA-/, '').replace(/_/g, ' ')

  return (
    <div className="stack">
      <div className="spread">
        <div className="crumbs"><Link to="/">Lo más pedido</Link> › {domain ?? 'Producto'} › <span style={{ color: 'var(--c-text)' }}>{p.brand ?? p.name}</span></div>
        <div className="row">
          {p.permalink && <a className="btn" href={p.permalink} target="_blank" rel="noreferrer">Ver en Mercado Libre ↗</a>}
          <button className="btn" onClick={() => refresh.mutate()} disabled={refresh.isPending} title="1 llamada a Mercado Libre">
            {refresh.isPending ? 'Actualizando…' : 'Actualizar desde ML'}
          </button>
          <CandidateButton input={{ product: p, term: item?.term, term_position: item?.term_position, match_warning: item?.match_warning }} />
          <button className={`btn${inCompare ? '' : ' btn-primary'}`} onClick={toggleCompare}>{inCompare ? '✓ En comparar' : '+ Comparar'}</button>
        </div>
      </div>
      <ErrorBox error={refresh.error} />

      <section className="product-hero">
        <div className="gallery">
          {p.pictures.length > 1 && (
            <div className="thumbs">
              {p.pictures.slice(0, 6).map((u, i) => (
                <button key={u} className={i === pic ? 'sel' : ''} onClick={() => setPic(i)} aria-label={`Foto ${i + 1}`}><img src={u} alt="" /></button>
              ))}
            </div>
          )}
          <div className="main-pic">{p.pictures.length > 0 ? <img src={p.pictures[pic] ?? p.pictures[0]} alt={p.name} /> : <span className="muted">Sin foto</span>}</div>
        </div>

        <div className="product-info">
          <div>
            <div className="eyebrow">{[p.brand, domain, 'Catálogo ML'].filter(Boolean).join(' · ')}</div>
            <h1>{p.name}</h1>
            {p.main_features.length > 0 && <div className="muted">{p.main_features.slice(0, 3).join(' · ')}</div>}
            {item?.match_warning && <div className="warn-line" style={{ marginTop: 6 }}>⚠ Coincidencia dudosa: {item.match_warning}</div>}
          </div>

          <div className="kpis">
            <div className="kpi">
              <div className="label">Búsqueda</div>
              <div className="value">{item ? `${item.term_position}.º` : '—'}</div>
              <div className="sub">{item ? `«${item.term}»` : 'no está en lo más pedido'}</div>
            </div>
            <div className="kpi">
              <div className="label">En esa búsqueda</div>
              <div className="value">{item ? `${item.rank_in_term}.º` : '—'}</div>
              <div className="sub">orden del catálogo</div>
            </div>
            <div className="kpi">
              <div className="label">Calidad del dato</div>
              <div className={`value${nAttrs >= 15 ? ' good' : nAttrs < 8 ? ' warn' : ''}`}>{nAttrs}</div>
              <div className="sub">atributos{gtin ? ' · con GTIN' : ' · sin GTIN'}</div>
            </div>
          </div>

          <div className="verdict">
            <div className="spread"><b>¿Conviene traerlo?</b><span className="small" style={{ color: 'var(--jet-muted)' }}>se completa con AliExpress y costos</span></div>
            <div className="grid">
              <div title={salePrice.title}>{salePrice.label}<div className="num">{salePrice.value}</div></div>
              <div>Precio afuera<div className="num">[USD —]</div></div>
              <div>Puesto en AR<div className="num">[ARS —]</div></div>
              <div>Margen<div className="num acc">[— %]</div></div>
            </div>
          </div>
        </div>
      </section>

      <section className="spec-grid">
        {groupAttributes(p).map((g) => (
          <div key={g.title} className="spec">
            <h2>{g.title}</h2>
            <table><tbody>
              {g.items.map((a) => <tr key={a.id}><th scope="row">{a.name}</th><td>{a.value}</td></tr>)}
            </tbody></table>
          </div>
        ))}
      </section>
      {p.short_description && <section className="card"><h2>Descripción</h2><p style={{ marginBottom: 0 }}>{p.short_description}</p></section>}

      <section className="stack-sm">
        <div className="spread">
          <h2>Comparar con similares</h2>
          <Link to="/comparar" className="small" style={{ fontWeight: 600, color: 'var(--rocket-data)' }}>Ver comparación ({compare.length}) →</Link>
        </div>
        <div className="sim-row">
          {similar.map((s) => <SimilarCard key={s.product.id} s={s} />)}
          <div className="sim placeholder">Mismo modelo en AliExpress · [pendiente]</div>
        </div>
        {gtin && <div className="muted small">GTIN <code>{gtin}</code> · sirve para buscar exactamente el mismo modelo afuera.</div>}
      </section>
    </div>
  )
}

function SimilarCard({ s }: { s: DemandProduct }) {
  const p: CatalogProduct = s.product
  return (
    <Link className="sim" to={`/catalogo/${p.id}`} state={{ item: s }}>
      {p.pictures[0] ? <img src={p.pictures[0]} alt="" /> : <div className="thumb" />}
      <div className="small"><div style={{ fontWeight: 600 }} className="prod-name">{p.name}</div><div className="muted">«{s.term}» · {s.term_position}.º</div></div>
    </Link>
  )
}
