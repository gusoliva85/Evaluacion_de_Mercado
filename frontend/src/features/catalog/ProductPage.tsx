import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type ReactNode, useId, useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { mlApi, qk } from '@/api/endpoints'
import type { CatalogProduct, DemandProduct } from '@/api/types'
import { CandidateButton } from '@/components/CandidateButton'
import { ErrorBox, Spinner } from '@/components/feedback'
import { KV } from '@/components/Panel'
import { STATUS_LABEL, useCandidates } from '@/lib/candidates'
import { compareStore, useCompare } from '@/lib/compare'
import { formatDate, formatMoney } from '@/lib/format'
import { demandSignal, gtinOf, groupAttributes, knowHighlights, visibleAttributes } from '@/lib/product'
import { formatPct, marginTone } from '@/lib/margin'
import { trendBadge } from '@/lib/trends'

/** Ficha de producto con la distribución de Mercado Libre (ver ESTILO.md › Ficha):
 *  migas · bloque principal (fotos | datos y "lo que tenés que saber") · pestañas
 *  (Características / Descripción / Datos del registro) · columna lateral fija
 *  (caja "¿Conviene traerlo?" en grafito + similares).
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
  const tabsRef = useRef<HTMLElement>(null)
  const [tab, setTab] = useState<Tab>('specs')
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
  const gtin = gtinOf(p)
  const attrs = visibleAttributes(p)
  const groups = groupAttributes(p)
  const domain = p.domain_id?.replace(/^MLA-/, '').replace(/_/g, ' ').toLowerCase()
  const total = demand.data?.terms_total ?? 20
  const quality = attrs.length >= 15 ? 'Completa' : attrs.length >= 8 ? 'Aceptable' : 'Pobre'
  const color = p.attributes.find((a) => a.id === 'COLOR')?.value ?? p.attributes.find((a) => a.id === 'MAIN_COLOR')?.value
  // "Lo que tenés que saber": los puntos de ML si los informa; si no, los atributos clave.
  const highlights = p.main_features.length > 0
    ? p.main_features.slice(0, 6)
    : knowHighlights(p, 6)
  const candidateInput = { product: p, term: item?.term, term_position: item?.term_position, match_warning: item?.match_warning }

  // Precio de venta: el de ML si lo informa; si no, el cargado a mano en Candidatos.
  const sale = p.price
    ? { value: formatMoney(p.price, p.currency), note: 'precio en Mercado Libre' }
    : candidate?.sale_price
      ? { value: formatMoney(candidate.sale_price, candidate.sale_currency), note: `cargado a mano · ${candidate.updated_by}` }
      : null

  const openSpecs = () => {
    setTab('specs')
    tabsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="pd">
      <div className="crumbs"><Link to="/buscado">Volver a Tendencias</Link> <span className="sep">|</span> <span className="cap">{domain ?? 'producto'}</span></div>

      <div className="pd-grid">
        {/* 1 · Bloque principal: fotos | datos (como la ficha de ML). */}
        <section className="pd-hero" aria-label="Producto">
          <Gallery pictures={p.pictures} name={p.name} />

          <div className="pd-info">
            <div className="pd-info-top">
              <span>Catálogo ML · Calidad <b className={`q q-${quality.toLowerCase()}`}>{quality}</b></span>
              {p.permalink && <a href={p.permalink} target="_blank" rel="noreferrer">Ver en ML ↗</a>}
            </div>
            {item && <span className="pd-badge">{trendBadge(item.term_position, item.term_group)} en «{item.term}»</span>}
            <h1>{p.name}</h1>
            {item?.match_warning && <div className="warn-line">⚠ Coincidencia dudosa: {item.match_warning}</div>}
            {(p.brand || p.model) && (
              <div className="pd-brand">
                {p.brand && <>Marca: <b>{p.brand}</b></>}
                {p.brand && p.model && ' · '}
                {p.model && <>Modelo: {p.model}</>}
              </div>
            )}

            <div className="pd-price">
              {sale ? (
                <>
                  <span className="pd-price-value">{sale.value}</span>
                  <span className="pd-price-note">{sale.note}</span>
                </>
              ) : (
                <>
                  <span className="pd-price-value ph">$ —</span>
                  <span className="pd-price-note">ML no informa precio · <Link to="/candidatos">cargalo en Candidatos</Link></span>
                </>
              )}
            </div>

            {color && <div className="pd-color"><span>Color:</span> <b>{color}</b></div>}

            {highlights.length > 0 && (
              <div className="pd-know">
                <h2>Lo que tenés que saber de este producto</h2>
                <ul>
                  {highlights.map((h) => (
                    <li key={h}>
                      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M5 12l5 5 9-10" /></svg>
                      {h}
                    </li>
                  ))}
                </ul>
                <button className="link-btn panel-link" onClick={openSpecs}>Ver características</button>
              </div>
            )}
          </div>
        </section>

        {/* 2 · Pestañas: características, descripción y datos del registro. */}
        <section className="pd-tabs" ref={tabsRef} aria-label="Detalle">
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { id: 'specs', label: `Características (${attrs.length})` },
              { id: 'desc', label: 'Descripción' },
              { id: 'record', label: 'Datos del registro' },
            ]}
          >
            {tab === 'specs' && (
              groups.length === 0
                ? <p className="muted">Mercado Libre no informa características para este producto.</p>
                : (
                  <div className="pd-spec-groups">
                    {groups.map((g) => (
                      <section key={g.title} className="pd-spec-group">
                        <h3>{g.title}</h3>
                        <table className="pd-spec">
                          <tbody>
                            {g.items.map((a) => (
                              <tr key={a.id}><th scope="row">{a.name}</th><td>{a.value}</td></tr>
                            ))}
                          </tbody>
                        </table>
                      </section>
                    ))}
                  </div>
                )
            )}
            {tab === 'desc' && (
              p.short_description || p.main_features.length > 0 ? (
                <>
                  {p.main_features.length > 0 && <ul className="pd-features">{p.main_features.map((f) => <li key={f}>{f}</li>)}</ul>}
                  {p.short_description && <Description text={p.short_description} />}
                </>
              ) : <p className="muted">Mercado Libre no informa descripción para este producto de catálogo.</p>
            )}
            {tab === 'record' && (
              <div className="pd-record">
                <KV rows={[
                  { k: 'Calidad de la ficha', v: <span className={`q q-${quality.toLowerCase()}`}>{quality} · {attrs.length} atributos</span> },
                  { k: 'GTIN', v: gtin ? <code>{gtin}</code> : <span className="ph">sin GTIN</span> },
                  { k: 'ID de ML', v: <code>{p.id}</code> },
                  { k: 'Alta en ML', v: p.date_created ? formatDate(p.date_created) : '—' },
                ]} />
              </div>
            )}
          </Tabs>
        </section>

        {/* 3 · Columna lateral (en el lugar de la caja de compra de ML). Fija al hacer scroll. */}
        <aside className="pd-side">
          <section className="pd-decide" aria-labelledby="pd-decide-title">
            <h2 id="pd-decide-title">¿Conviene traerlo?</h2>

            <div className="pd-demand">
              {item ? (
                <>
                  <div className="pd-demand-head"><span>Demanda</span><b>{item.term_position}.º de {total}</b></div>
                  <div className={`signal signal-dark${item.match_warning ? ' dim' : ''}`}><div style={{ width: `${demandSignal(item.term_position, total)}%` }} /></div>
                  <span className="pd-demand-note">«{item.term}» · {item.rank_in_term}.º resultado · público {item.audience}</span>
                  <span className="pd-demand-note">según lo más buscado · no son ventas</span>
                </>
              ) : <span className="pd-demand-note">No está entre lo más pedido de hoy.</span>}
            </div>

            <dl className="pd-figures">
              <div><dt>Precio de venta</dt><dd className={sale ? '' : 'ph'}>{sale ? sale.value : 'sin dato'}</dd></div>
              <div><dt>Precio afuera</dt><dd className={candidate?.supplier_price_usd ? '' : 'ph'}>{candidate?.supplier_price_usd ? `USD ${Number(candidate.supplier_price_usd).toLocaleString('es-AR')}` : 'USD —'}</dd></div>
              <div><dt>Ganancia por unidad</dt><dd className={candidate?.margin.complete ? '' : 'ph'}>{candidate?.margin.complete ? formatMoney(candidate.margin.profit) : '$ —'}</dd></div>
              <div><dt>Margen</dt><dd className={`acc tone-${candidate ? marginTone(candidate.margin) : 'off'}`}>{formatPct(candidate?.margin.margin_pct)}</dd></div>
            </dl>
            <span className="pd-demand-note">
              {!candidate ? 'Agregalo a candidatos para cargar costos y calcular el margen.'
                : candidate.margin.complete ? <>Detalle y costos en <Link to="/candidatos">Candidatos</Link>.</>
                  : <>Falta: {candidate.margin.missing.join(', ')} · cargalo en <Link to="/candidatos">Candidatos</Link>.</>}
            </span>
            {candidate && <div className="pd-cand">Candidato · <b>{STATUS_LABEL[candidate.status]}</b>{candidate.note && <> · {candidate.note}</>}</div>}

            <CandidateButton className="btn btn-primary btn-block" input={candidateInput} labels={{ off: 'Agregar a candidatos', on: '★ En candidatos' }} />
            <button className={`btn btn-ghost-dark btn-block${inCompare ? ' is-on' : ''}`} onClick={toggleCompare}>{inCompare ? '✓ En comparar' : '+ Comparar'}</button>
            <button className="link-btn pd-refresh" onClick={() => refresh.mutate()} disabled={refresh.isPending} title="Gasta 1 llamada a Mercado Libre">
              {refresh.isPending ? 'Actualizando…' : 'Actualizar datos (1 llamada)'}
            </button>
            <ErrorBox error={refresh.error} />
          </section>

          <section className="pd-similar" aria-labelledby="pd-similar-title">
            <h2 id="pd-similar-title">Similares</h2>
            {similar.map((s) => <SimilarCard key={s.product.id} s={s} />)}
            {similar.length === 0 && <div className="muted small">No hay otros productos parecidos en lo más pedido.</div>}
            <div className="pd-similar-ph">Mismo modelo en AliExpress · pendiente de acceso</div>
            <Link to="/comparar" className="panel-link">Ver comparación ({compare.length}) →</Link>
          </section>
        </aside>
      </div>
    </div>
  )
}

type Tab = 'specs' | 'desc' | 'record'

/** Pestañas accesibles (flechas izquierda/derecha para moverse). */
function Tabs({ value, onChange, items, children }: {
  value: Tab
  onChange: (t: Tab) => void
  items: { id: Tab; label: string }[]
  children: ReactNode
}) {
  const uid = useId()
  const move = (dir: number) => {
    const i = items.findIndex((t) => t.id === value)
    const next = items[(i + dir + items.length) % items.length]
    onChange(next.id)
    document.getElementById(`${uid}-${next.id}`)?.focus()
  }
  return (
    <>
      <div role="tablist" className="pd-tablist" onKeyDown={(e) => {
        if (e.key === 'ArrowRight') move(1)
        if (e.key === 'ArrowLeft') move(-1)
      }}>
        {items.map((t) => (
          <button
            key={t.id}
            id={`${uid}-${t.id}`}
            role="tab"
            aria-selected={t.id === value}
            aria-controls={`${uid}-panel`}
            tabIndex={t.id === value ? 0 : -1}
            className={t.id === value ? 'sel' : ''}
            onClick={() => onChange(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${uid}-panel`} aria-labelledby={`${uid}-${value}`} className="pd-tabpanel">{children}</div>
    </>
  )
}

function Gallery({ pictures, name }: { pictures: string[]; name: string }) {
  const [sel, setSel] = useState(0)
  if (pictures.length === 0) return <div className="pd-gallery"><div className="pd-pic muted">Sin fotos</div></div>
  return (
    <div className="pd-gallery">
      {pictures.length > 1 && (
        <div className="pd-thumbs">
          {pictures.slice(0, 8).map((u, i) => (
            <button key={u} className={i === sel ? 'sel' : ''} onClick={() => setSel(i)} onMouseEnter={() => setSel(i)} aria-label={`Foto ${i + 1}`}><img src={u} alt="" /></button>
          ))}
        </div>
      )}
      <div className="pd-pic"><img src={pictures[sel] ?? pictures[0]} alt={name} /></div>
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

function SimilarCard({ s }: { s: DemandProduct }) {
  const p: CatalogProduct = s.product
  return (
    <Link className="pd-similar-card" to={`/catalogo/${p.id}`} state={{ item: s }}>
      <span className="pic">{p.pictures[0] ? <img src={p.pictures[0]} alt="" /> : <span className="muted small">Sin foto</span>}</span>
      <span className="prod-name">{p.name}</span>
      <span className="muted small">«{s.term}» · {s.rank_in_term}.º resultado</span>
    </Link>
  )
}
