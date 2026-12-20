import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { mlApi, qk } from '@/api/endpoints'
import type { CatalogProduct, DemandProduct } from '@/api/types'
import { CandidateButton } from '@/components/CandidateButton'
import { ErrorBox, Spinner } from '@/components/feedback'
import { KV, Panel } from '@/components/Panel'
import { STATUS_LABEL, useCandidates } from '@/lib/candidates'
import { compareStore, useCompare } from '@/lib/compare'
import { formatDate, formatMoney } from '@/lib/format'
import { demandSignal, gtinOf, groupAttributes, visibleAttributes } from '@/lib/product'

/** Ficha de producto. Estructura fija (ver ESTILO.md › Ficha):
 *  encabezado · columna principal (fotos, características, descripción, similares)
 *  · columna lateral fija (decisión, demanda, datos del registro).
 *  Si se llega desde "Lo más pedido" o Candidatos usa esos datos (0 llamadas). */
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
    .slice(0, 4)
  const gtin = gtinOf(p)
  const attrs = visibleAttributes(p)
  const groups = groupAttributes(p)
  const domain = p.domain_id?.replace(/^MLA-/, '').replace(/_/g, ' ').toLowerCase()
  const total = demand.data?.terms_total ?? 20
  const quality = attrs.length >= 15 ? 'Completa' : attrs.length >= 8 ? 'Aceptable' : 'Pobre'

  // Precio de venta: el de ML si lo informa; si no, el cargado a mano en Candidatos.
  const sale = p.price
    ? { value: formatMoney(p.price, p.currency), note: 'Mercado Libre' }
    : candidate?.sale_price
      ? { value: formatMoney(candidate.sale_price, candidate.sale_currency), note: `manual · ${candidate.updated_by}` }
      : null

  return (
    <div className="pd">
      {/* 1 · Encabezado: ubicación, nombre y acciones. Igual en todas las fichas. */}
      <header className="pd-head">
        <div className="crumbs"><Link to="/">Lo más pedido</Link> › <span className="cap">{domain ?? 'producto'}</span></div>
        <div className="pd-title">
          <div>
            <div className="eyebrow">{[p.brand, 'Catálogo Mercado Libre'].filter(Boolean).join(' · ')}</div>
            <h1>{p.name}</h1>
            {item?.match_warning && <div className="warn-line">⚠ Coincidencia dudosa: {item.match_warning}</div>}
          </div>
          <div className="row pd-actions">
            <CandidateButton input={{ product: p, term: item?.term, term_position: item?.term_position, match_warning: item?.match_warning }} />
            <button className={`btn${inCompare ? ' is-on' : ' btn-primary'}`} onClick={toggleCompare}>{inCompare ? '✓ En comparar' : '+ Comparar'}</button>
          </div>
        </div>
        <ErrorBox error={refresh.error} />
      </header>

      <div className="pd-grid">
        {/* 2 · Columna principal: qué es el producto. */}
        <div className="pd-main">
          <Panel title="Fotos" meta={`${p.pictures.length} ${p.pictures.length === 1 ? 'foto' : 'fotos'}`}>
            <Gallery pictures={p.pictures} name={p.name} />
          </Panel>

          <Panel title="Características" meta={`${attrs.length} atributos`}>
            {groups.length === 0 && <div className="muted">Mercado Libre no informa características para este producto.</div>}
            {groups.map((g) => (
              <section key={g.title} className="pd-group">
                <h3>{g.title}</h3>
                <KV cols={2} rows={g.items.map((a) => ({ k: a.name, v: a.value }))} />
              </section>
            ))}
          </Panel>

          {(p.short_description || p.main_features.length > 0) && (
            <Panel title="Descripción" meta="texto de la ficha de ML">
              {p.main_features.length > 0 && <ul className="pd-features">{p.main_features.map((f) => <li key={f}>{f}</li>)}</ul>}
              {p.short_description && <Description text={p.short_description} />}
            </Panel>
          )}

          <Panel title="Similares" meta={item ? 'misma búsqueda o tipo de producto' : 'del mismo tipo de producto'}
            action={<Link to="/comparar" className="panel-link">Ver comparación ({compare.length}) →</Link>}>
            <div className="pd-similar">
              {similar.map((s) => <SimilarRow key={s.product.id} s={s} />)}
              {similar.length === 0 && <div className="muted small">No hay otros productos parecidos en lo más pedido.</div>}
              <div className="pd-similar-ph">Mismo modelo en AliExpress · pendiente de acceso</div>
            </div>
          </Panel>
        </div>

        {/* 3 · Columna lateral: decisión y datos duros. Fija al hacer scroll. */}
        <aside className="pd-side">
          <Panel tone="dark" title="¿Conviene traerlo?" meta="falta AliExpress y costos">
            <KV dark rows={[
              { k: 'Precio de venta', v: sale ? <>{sale.value}<small>{sale.note}</small></> : <span className="ph">sin dato · cargalo en Candidatos</span> },
              { k: 'Precio afuera', v: <span className="ph">USD —</span> },
              { k: 'Puesto en AR', v: <span className="ph">ARS —</span> },
              { k: 'Margen', v: <span className="ph acc">— %</span> },
            ]} />
            {candidate && <div className="pd-cand">Candidato · <b>{STATUS_LABEL[candidate.status]}</b>{candidate.note && <> · {candidate.note}</>}</div>}
          </Panel>

          <Panel title="Demanda" meta="por búsquedas, no ventas">
            {item ? (
              <>
                <div className="pd-signal">
                  <div className="signal"><div style={{ width: `${demandSignal(item.term_position, total)}%` }} /></div>
                  <span>{item.term_position}.º de {total}</span>
                </div>
                <KV rows={[
                  { k: 'Búsqueda', v: `«${item.term}»` },
                  { k: 'Puesto', v: `${item.term_position}.º más buscada` },
                  { k: 'En la búsqueda', v: `${item.rank_in_term}.º resultado` },
                  { k: 'Público', v: item.audience },
                ]} />
              </>
            ) : <div className="muted small">No está entre lo más pedido de hoy.</div>}
          </Panel>

          <Panel title="Datos del registro">
            <KV rows={[
              { k: 'Calidad', v: <span className={`q q-${quality.toLowerCase()}`}>{quality} · {attrs.length}</span> },
              { k: 'GTIN', v: gtin ? <code>{gtin}</code> : <span className="ph">sin GTIN</span> },
              { k: 'ID de ML', v: <code>{p.id}</code> },
              { k: 'Alta en ML', v: p.date_created ? formatDate(p.date_created) : '—' },
            ]} />
            <div className="pd-side-actions">
              {p.permalink && <a className="btn btn-sm" href={p.permalink} target="_blank" rel="noreferrer">Ver en ML ↗</a>}
              <button className="btn btn-sm" onClick={() => refresh.mutate()} disabled={refresh.isPending} title="Gasta 1 llamada a Mercado Libre">
                {refresh.isPending ? 'Actualizando…' : 'Actualizar (1 llamada)'}
              </button>
            </div>
          </Panel>
        </aside>
      </div>
    </div>
  )
}

function Gallery({ pictures, name }: { pictures: string[]; name: string }) {
  const [sel, setSel] = useState(0)
  if (pictures.length === 0) return <div className="pd-pic muted">Sin fotos</div>
  return (
    <div className="pd-gallery">
      <div className="pd-pic"><img src={pictures[sel] ?? pictures[0]} alt={name} /></div>
      {pictures.length > 1 && (
        <div className="pd-thumbs">
          {pictures.slice(0, 8).map((u, i) => (
            <button key={u} className={i === sel ? 'sel' : ''} onClick={() => setSel(i)} aria-label={`Foto ${i + 1}`}><img src={u} alt="" /></button>
          ))}
        </div>
      )}
    </div>
  )
}

function Description({ text }: { text: string }) {
  const [open, setOpen] = useState(false)
  const long = text.length > 500
  return (
    <>
      <p className={`pd-desc${long && !open ? ' clamp' : ''}`}>{text}</p>
      {long && <button className="link-btn panel-link" onClick={() => setOpen(!open)}>{open ? 'Ver menos' : 'Ver descripción completa'}</button>}
    </>
  )
}

function SimilarRow({ s }: { s: DemandProduct }) {
  const p: CatalogProduct = s.product
  return (
    <Link className="pd-similar-row" to={`/catalogo/${p.id}`} state={{ item: s }}>
      {p.pictures[0] ? <img src={p.pictures[0]} alt="" /> : <div className="thumb" />}
      <span className="prod-name">{p.name}</span>
      <span className="muted small">«{s.term}» · {s.term_position}.º</span>
    </Link>
  )
}
