import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { mlApi, qk } from '@/api/endpoints'
import type { Overview, RubroSummary, TrendKeyword } from '@/api/types'
import { ErrorBox, Spinner } from '@/components/feedback'
import { Icon } from '@/components/Icon'
import { DemandSection } from '@/features/demand/DemandSection'
import { formatCompact, formatMoney, formatNumber } from '@/lib/format'

const CALLS_PER_RUBRO = 3
const PAUSE_MS = 1000

/** Lo más buscado (ver ESTILO.md › Lo más buscado): índice de rubros a la izquierda y, a la derecha,
 *  el rubro elegido: banda en grafito, ranking de búsquedas, resumen y vidriera de productos.
 *  Sin rubro elegido muestra "Todo Argentina". Lee lo guardado; descargar un rubro cuesta ~3 llamadas. */
export function BuscadoPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const qc = useQueryClient()
  const overview = useQuery({ queryKey: qk.overview, queryFn: mlApi.overview })
  const [filter, setFilter] = useState('')
  const [downloading, setDownloading] = useState<Set<string>>(new Set())
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)

  const o = overview.data
  const rubros = useMemo(() => o?.rubros ?? [], [o])
  const hasData = (r: RubroSummary) => r.trends_status === 'available' || r.best_sellers_status === 'available'
  const f = filter.trim().toLowerCase()
  const match = (r: RubroSummary) => r.name.toLowerCase().includes(f)
  const withData = rubros.filter((r) => hasData(r) && match(r)).sort((a, b) => (b.total_items ?? 0) - (a.total_items ?? 0))
  const pending = rubros.filter((r) => !hasData(r))
  const pendingShown = pending.filter(match).sort((a, b) => a.name.localeCompare(b.name, 'es'))
  const selected = id ? rubros.find((r) => r.id === id) : undefined

  const merge = (s: RubroSummary) =>
    qc.setQueryData<Overview>(qk.overview, (prev) => prev && { ...prev, rubros: prev.rubros.map((r) => (r.id === s.id ? s : r)) })
  const download = async (rid: string) => {
    setDownloading((d) => new Set(d).add(rid))
    try {
      merge(await mlApi.downloadRubro(rid))
    } finally {
      setDownloading((d) => { const n = new Set(d); n.delete(rid); return n })
      qc.invalidateQueries({ queryKey: qk.usage })
    }
  }
  const downloadAll = async () => {
    const ok = window.confirm(
      `Se van a descargar ${pending.length} rubros: hasta ~${pending.length * CALLS_PER_RUBRO} llamadas a Mercado Libre, ` +
      'una por segundo. Lo ya guardado no se vuelve a pedir. ¿Continuar?',
    )
    if (!ok) return
    setProgress({ done: 0, total: pending.length })
    for (const [i, r] of pending.entries()) {
      try { await download(r.id) } catch { /* el rubro queda pendiente */ }
      setProgress({ done: i + 1, total: pending.length })
      if (i < pending.length - 1) await new Promise((res) => setTimeout(res, PAUSE_MS))
    }
    setProgress(null)
    qc.invalidateQueries({ queryKey: qk.overview })
  }

  return (
    <div className="lb">
      {/* 1 · Índice de rubros (como el menú de categorías de ML). */}
      <aside className="lb-index" aria-label="Rubros">
        <div className="lb-index-head">
          <h1>Lo más buscado</h1>
          <span className="muted small">Elegí un rubro · búsquedas, no ventas</span>
          <input className="input" type="search" placeholder="Buscar rubro…" aria-label="Buscar rubro" value={filter} onChange={(e) => setFilter(e.target.value)} />
        </div>
        <nav className="lb-index-list">
          <button className={`lb-item${!id ? ' on' : ''}`} onClick={() => navigate('/buscado')} aria-current={!id ? 'page' : undefined}>
            <span className="lb-item-name"><span className="dot" />Todo Argentina</span>
          </button>
          {withData.map((r) => (
            <button key={r.id} className={`lb-item${id === r.id ? ' on' : ''}`} onClick={() => navigate(`/buscado/${r.id}`)} aria-current={id === r.id ? 'page' : undefined}>
              <span className="lb-item-name"><span className="dot" />{r.name}</span>
              {r.total_items !== null && <span className="lb-item-n">{formatCompact(r.total_items)}</span>}
            </button>
          ))}
          {overview.isLoading && <div className="lb-index-note"><Spinner label="Cargando rubros…" /></div>}
          {pending.length > 0 && (
            <>
              <div className="lb-index-sep">Sin descargar · {pending.length}</div>
              {pendingShown.map((r) => (
                <button key={r.id} className={`lb-item pending${id === r.id ? ' on' : ''}`} onClick={() => navigate(`/buscado/${r.id}`)} aria-current={id === r.id ? 'page' : undefined}>
                  <span className="lb-item-name"><span className="dot" />{r.name}</span>
                  {downloading.has(r.id) ? <span className="spinner" style={{ width: 12, height: 12 }} /> : <Icon name="download" size={13} />}
                </button>
              ))}
              <div className="lb-index-foot">
                {progress ? (
                  <>
                    <div className="muted small">Descargando {progress.done} / {progress.total}…</div>
                    <div className="progress"><div style={{ width: `${(progress.done / progress.total) * 100}%` }} /></div>
                  </>
                ) : (
                  <button className="btn btn-dark btn-sm" onClick={downloadAll}>
                    <Icon name="download" size={14} /> Descargar los {pending.length} (~{pending.length * CALLS_PER_RUBRO} llamadas)
                  </button>
                )}
              </div>
            </>
          )}
        </nav>
      </aside>

      {/* 2 · Detalle del rubro elegido. */}
      <section className="lb-detail" aria-live="polite">
        <ErrorBox error={overview.error} />
        {!id && <Detail key="general" categoryId={null} name="Todo Argentina" terms={o?.general_trends ?? []} />}
        {id && selected && (hasData(selected)
          ? <Detail key={id} categoryId={id} name={selected.name} rubro={selected} terms={selected.trends_top} />
          : <Pending key={id} rubro={selected} busy={downloading.has(id)} onDownload={() => download(id)} />)}
        {/* Subcategoría (p. ej. desde Categorías): no está en el índice; se muestran sus términos y su vidriera. */}
        {id && o && !selected && (
          <Detail key={id} categoryId={id} name={(location.state as { name?: string } | null)?.name ?? id} terms={[]} loadAllTerms />
        )}
      </section>
    </div>
  )
}

/** Rubro (o Todo Argentina) con datos: banda, ranking de búsquedas, resumen y vidriera. */
function Detail({ categoryId, name, rubro, terms, loadAllTerms = false }: {
  categoryId: string | null
  name: string
  rubro?: RubroSummary
  terms: TrendKeyword[]
  /** Pedir la lista completa de términos al abrir (subcategorías, que no traen top en el resumen). */
  loadAllTerms?: boolean
}) {
  const qc = useQueryClient()
  const demand = useQuery({ queryKey: qk.demand(categoryId), queryFn: () => mlApi.demand(categoryId) })
  const [term, setTerm] = useState<string | null>(null)
  const [allTerms, setAllTerms] = useState(loadAllTerms)
  const shopRef = useRef<HTMLDivElement>(null)
  const full = useQuery({
    queryKey: qk.trends(categoryId ?? undefined),
    queryFn: () => mlApi.trends(categoryId ?? undefined),
    enabled: allTerms,
  })
  const refresh = useMutation({
    mutationFn: async () => {
      if (!categoryId) return
      await Promise.allSettled([mlApi.bestSellers(categoryId, true), mlApi.trends(categoryId, true)])
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: qk.overview })
      qc.invalidateQueries({ queryKey: qk.usage })
    },
  })

  const d = demand.data
  const products = d?.products ?? []
  const doubtful = products.filter((p) => p.match_warning).length
  const withPrice = products.filter((p) => p.product.price).length
  const shownTerms = allTerms && full.data ? full.data.keywords : terms
  const max = Math.max(1, shownTerms.length)
  const inShop = new Set(products.map((p) => p.term))

  const pick = (t: string) => {
    setTerm(t)
    shopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <>
      <header className="lb-hero">
        <div className="lb-hero-text">
          <div className="vt-eyebrow">{categoryId ? 'Rubro' : 'General'}</div>
          <h2>{name}</h2>
          <p>
            {rubro && rubro.total_items !== null ? `${formatNumber(rubro.total_items)} publicaciones activas · ` : categoryId ? '' : 'Las búsquedas más hechas del país · '}
            {rubro?.best_sellers_status === 'available' ? 'ranking de ventas disponible'
              : rubro?.best_sellers_status === 'blocked' ? 'ranking de ventas bloqueado por ML'
                : 'búsquedas, no ventas'}
          </p>
        </div>
        <div className="row">
          {categoryId && <Link className="btn btn-ghost-dark" to={`/catalogo?cat=${categoryId}`}><Icon name="box" size={16} /> Catálogo</Link>}
          {categoryId && (
            <button className="btn btn-ghost-dark" onClick={() => refresh.mutate()} disabled={refresh.isPending} title="Pide de nuevo ranking y búsquedas del rubro">
              <Icon name="refresh" size={16} /> {refresh.isPending ? 'Actualizando…' : 'Actualizar (~2 llamadas)'}
            </button>
          )}
        </div>
      </header>
      <ErrorBox error={refresh.error ?? full.error} />

      <div className="lb-cols">
        {/* Ranking de búsquedas: número grande + barra; "ver productos" filtra la vidriera. */}
        <section className="lb-panel">
          <h3>Búsquedas más hechas</h3>
          {shownTerms.length === 0 && <p className="muted small">Mercado Libre no devolvió búsquedas para este rubro.</p>}
          <ol className="lb-rank">
            {shownTerms.map((t, i) => (
              <li key={t.keyword}>
                <span className={`lb-rank-n${t.position <= 3 ? ' top' : ''}`}>{t.position}</span>
                <div className="lb-rank-body">
                  <div className="lb-rank-line">
                    <span>{t.keyword}</span>
                    {inShop.has(t.keyword)
                      ? <button className="link-btn panel-link" onClick={() => pick(t.keyword)}>ver productos</button>
                      : <Link className="panel-link" to={`/catalogo?q=${encodeURIComponent(t.keyword)}${categoryId ? `&cat=${categoryId}` : ''}`}>buscar en catálogo</Link>}
                  </div>
                  <div className="lb-rank-bar"><div style={{ width: `${Math.max(6, Math.round(((max - i) / max) * 100))}%` }} /></div>
                </div>
              </li>
            ))}
          </ol>
          {!allTerms && (
            <button className="link-btn panel-link" onClick={() => setAllTerms(true)} title="Usa la lista guardada; si venció, 1 llamada a ML">
              Ver todos los términos →
            </button>
          )}
          {allTerms && full.isFetching && <Spinner label="Cargando términos…" />}
        </section>

        {/* Resumen: qué aparece al buscar. */}
        <section className="lb-panel">
          <h3>Qué aparece al buscar</h3>
          {demand.isLoading ? <Spinner /> : (
            <dl className="lb-stats">
              <div><dd>{products.length}</dd><dt>productos de catálogo</dt></div>
              <div><dd>{d ? `${d.terms_ready}` : '—'}</dd><dt>búsquedas analizadas{d && d.terms_ready < d.terms_total ? ` de ${d.terms_total}` : ''}</dt></div>
              <div><dd className={withPrice ? '' : 'off'}>{withPrice}</dd><dt>con precio en ML</dt></div>
              <div className={doubtful ? 'warn' : ''}><dd>{doubtful}</dd><dt>coincidencias dudosas</dt></div>
            </dl>
          )}
          {rubro?.best_sellers_status === 'available' && rubro.best_sellers_top.length > 0 && (
            <div className="lb-best">
              <div className="mini-label">Más vendidos</div>
              <ol>
                {rubro.best_sellers_top.slice(0, 3).map((e) => (
                  <li key={e.entity_id}>
                    <span className="n">{e.position}</span>
                    <span className="t">{e.listing?.title ?? e.entity_id}</span>
                    {e.listing?.price && <span className="muted small">{formatMoney(e.listing.price, e.listing.currency)}</span>}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </section>
      </div>

      {/* Vidriera del rubro: la misma de Lo más pedido, sin su banda ni sus chips. */}
      <div ref={shopRef} className="lb-shop">
        <div className="spread">
          <h3>Productos {categoryId ? 'del rubro' : 'de lo más buscado'}</h3>
          {term && <button className="link-btn panel-link" onClick={() => setTerm(null)}>Ver todas las búsquedas</button>}
        </div>
        <DemandSection categoryId={categoryId} title={name} hero={false} showTerms={false} term={term} onTermChange={setTerm} />
      </div>
    </>
  )
}

/** Rubro todavía sin descargar: explica qué trae la descarga y cuánto cuesta. */
function Pending({ rubro, busy, onDownload }: { rubro: RubroSummary; busy: boolean; onDownload: () => void }) {
  return (
    <>
      <header className="lb-hero">
        <div className="lb-hero-text">
          <div className="vt-eyebrow">Rubro</div>
          <h2>{rubro.name}</h2>
          <p>Todavía no descargado</p>
        </div>
      </header>
      <section className="lb-panel lb-pending">
        <Icon name="download" size={28} />
        <div>
          <h3>Este rubro todavía no se descargó</h3>
          <p className="muted small">
            Se piden a Mercado Libre sus búsquedas más hechas, el ranking de ventas (si lo habilitan) y el detalle del rubro:
            ~{CALLS_PER_RUBRO} llamadas, una sola vez. Después se puede armar la vidriera de productos.
          </p>
        </div>
        <button className="btn btn-primary" onClick={onDownload} disabled={busy}>
          {busy ? 'Descargando…' : `Descargar (~${CALLS_PER_RUBRO} llamadas)`}
        </button>
      </section>
    </>
  )
}
