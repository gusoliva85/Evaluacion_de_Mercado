import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { mlApi, qk } from '@/api/endpoints'
import type { Overview, RubroSummary, TrendGroup, TrendKeyword, TrendMovement } from '@/api/types'
import { ErrorBox, Spinner } from '@/components/feedback'
import { Icon } from '@/components/Icon'
import { DemandSection } from '@/features/demand/DemandSection'
import { daysSince, formatCompact, formatDate, formatMoney, formatNumber } from '@/lib/format'
import { TREND_GROUP } from '@/lib/trends'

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
        {!id && <Detail key="general" categoryId={null} name="Todo Argentina" terms={o?.general_trends ?? []}
          rising={o?.general_rising ?? []} capturedAt={o?.general_trends_captured_at ?? null} />}
        {id && selected && (hasData(selected)
          ? <Detail key={id} categoryId={id} name={selected.name} rubro={selected} terms={selected.trends_top}
              rising={selected.trends_rising} capturedAt={selected.trends_captured_at} />
          : <Pending key={id} rubro={selected} busy={downloading.has(id)} onDownload={() => download(id)} />)}
        {/* Subcategoría (p. ej. desde Categorías): no está en el índice; se muestran sus términos y su vidriera. */}
        {id && o && !selected && (
          <Detail key={id} categoryId={id} name={(location.state as { name?: string } | null)?.name ?? id} terms={[]} rising={[]} capturedAt={null} loadAllTerms />
        )}
      </section>
    </div>
  )
}

/** Rubro (o Todo Argentina) con datos: banda, ranking de búsquedas, resumen y vidriera.
 *  El ranking es el bloque "más deseadas" de ML (mayor volumen); "en alza" y "ganando búsquedas"
 *  son otros bloques de la misma lista y se muestran aparte, con su nombre. */
function Detail({ categoryId, name, rubro, terms, rising, capturedAt, loadAllTerms = false }: {
  categoryId: string | null
  name: string
  rubro?: RubroSummary
  /** Bloque "más deseadas" (top del resumen). */
  terms: TrendKeyword[]
  /** Bloque "mayor crecimiento" (top del resumen). */
  rising: TrendKeyword[]
  capturedAt: string | null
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
  const history = useQuery({ queryKey: qk.trendsHistory(categoryId ?? undefined), queryFn: () => mlApi.trendsHistory(categoryId ?? undefined) })
  // Sólo tendencias: "más vendidos" por API está bloqueado para la app (sería una llamada perdida).
  const refresh = useMutation({
    mutationFn: () => mlApi.trends(categoryId ?? undefined, true),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: qk.overview })
      qc.invalidateQueries({ queryKey: qk.usage })
      qc.invalidateQueries({ queryKey: qk.trends(categoryId ?? undefined) })
      qc.invalidateQueries({ queryKey: qk.trendsHistory(categoryId ?? undefined) })
    },
  })
  const moves = new Map((history.data?.terms ?? []).map((m) => [m.keyword, m]))
  const opportunities = (history.data?.terms ?? []).filter((m) => m.opportunity)
  const weeks = history.data?.weeks.length ?? 0

  const d = demand.data
  const products = d?.products ?? []
  const doubtful = products.filter((p) => p.match_warning).length
  const withPrice = products.filter((p) => p.product.price).length
  const all = allTerms && full.data ? full.data.keywords : null
  const block = (g: TrendGroup) => (all ?? []).filter((t) => t.group === g)
  // Lista corta sin bloque "más deseadas": se muestra lo que haya, con su bloque real.
  const shownTerms = all ? (block('desired').length ? block('desired') : all) : terms
  const shownRising = all ? block('growth') : rising
  const shownPopular = all ? block('popular') : []
  const discarded = full.data && allTerms ? full.data.discarded : []
  const dataDate = (allTerms && full.data?.captured_at) || capturedAt
  const age = dataDate ? daysSince(dataDate) : null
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
            búsquedas de la semana, no ventas · las ventas están en <Link to={categoryId ? `/?cat=${categoryId}` : '/'} className="lb-hero-link">Más vendidos</Link>
          </p>
        </div>
        <div className="row">
          {categoryId && <Link className="btn btn-ghost-dark" to={`/catalogo?cat=${categoryId}`}><Icon name="box" size={16} /> Catálogo</Link>}
          <button className="btn btn-ghost-dark" onClick={() => refresh.mutate()} disabled={refresh.isPending} title="Pide a ML la lista de esta semana y la guarda como captura">
            <Icon name="refresh" size={16} /> {refresh.isPending ? 'Actualizando…' : 'Actualizar tendencias (1 llamada)'}
          </button>
        </div>
      </header>
      <ErrorBox error={refresh.error ?? full.error ?? history.error} />
      {age !== null && age >= 7 && (
        <div className="alert alert-warning">Las tendencias tienen {age} días. ML las renueva cada semana: tocá <b>Actualizar tendencias</b> para sumar la captura de esta semana (1 llamada).</div>
      )}
      <section className="lb-panel lb-opps" aria-labelledby="opps-title">
        <div className="spread">
          <h3 id="opps-title">Oportunidades tempranas</h3>
          <span className="muted small">{weeks} captura{weeks === 1 ? '' : 's'} semanal{weeks === 1 ? '' : 'es'} guardada{weeks === 1 ? '' : 's'} · hasta 4 ≈ un mes</span>
        </div>
        {weeks < 2 ? (
          <p className="muted small">Hace falta la captura de la semana que viene para comparar. Con dos o más, acá aparecen las búsquedas que pasaron de "en alza" a "más buscado" o que llevan 2+ semanas en alza.</p>
        ) : opportunities.length === 0 ? (
          <p className="muted small">Esta semana no hay búsquedas que hayan pasado de "en alza" a "más buscado" ni que lleven 2+ semanas en alza.</p>
        ) : (
          <div className="vt-chips">
            {opportunities.map((m) => (
              <Link key={m.keyword} className="vt-chip opp" to={`/catalogo?q=${encodeURIComponent(m.keyword)}${categoryId ? `&cat=${categoryId}` : ''}`}
                title={m.movement === 'block' ? 'Pasó de en alza a más buscado' : `${m.rising_streak} semanas seguidas en alza`}>
                ★ {m.keyword} <span className="muted small">{m.movement === 'block' ? 'ahora más buscado' : `${m.rising_streak} sem. en alza`}</span>
              </Link>
            ))}
          </div>
        )}
        {history.data && history.data.left.length > 0 && (
          <p className="muted small">Dejaron de estar entre las más buscadas: {history.data.left.map((l) => `«${l.keyword}»`).join(', ')}.</p>
        )}
      </section>

      <div className="lb-cols">
        {/* Ranking de búsquedas: número grande + barra; "ver productos" filtra la vidriera. */}
        <section className="lb-panel">
          <div>
            <h3>{TREND_GROUP.desired.title}</h3>
            <span className="muted small">
              {TREND_GROUP.desired.hint}, en el orden que da ML{dataDate && <> · datos del {formatDate(dataDate)}</>}
            </span>
          </div>
          {shownTerms.length === 0 && <p className="muted small">Mercado Libre no devolvió búsquedas para este rubro.</p>}
          <ol className="lb-rank">
            {shownTerms.map((t, i) => (
              <li key={t.keyword}>
                <span className={`lb-rank-n${t.group_rank <= 3 ? ' top' : ''}`} title={t.group === 'desired' ? undefined : TREND_GROUP[t.group].title}>{t.group_rank}</span>
                <div className="lb-rank-body">
                  <div className="lb-rank-line">
                    <span>{t.keyword}</span>
                    {inShop.has(t.keyword)
                      ? <button className="link-btn panel-link" onClick={() => pick(t.keyword)}>ver productos</button>
                      : <Link className="panel-link" to={`/catalogo?q=${encodeURIComponent(t.keyword)}${categoryId ? `&cat=${categoryId}` : ''}`}>buscar en catálogo</Link>}
                  </div>
                  <MoveBadge m={moves.get(t.keyword)} />
                  <div className="lb-rank-bar"><div style={{ width: `${Math.max(6, Math.round(((max - i) / max) * 100))}%` }} /></div>
                </div>
              </li>
            ))}
          </ol>
          <TermChips group="growth" terms={shownRising} categoryId={categoryId} />
          <TermChips group="popular" terms={shownPopular} categoryId={categoryId} />
          {discarded.length > 0 && (
            <details className="lb-discarded">
              <summary className="muted small">{discarded.length} búsquedas descartadas: no son productos</summary>
              <ul>{discarded.map((x) => <li key={x.position}>«{x.keyword}» · {x.reason}</li>)}</ul>
            </details>
          )}
          {!allTerms && (
            <button className="link-btn panel-link" onClick={() => setAllTerms(true)} title="Usa la lista guardada; si venció, 1 llamada a ML">
              Ver la lista completa de ML (los 3 bloques) →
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

/** Movimiento de una búsqueda contra la captura de ~una semana antes. */
function MoveBadge({ m }: { m?: TrendMovement }) {
  if (!m || m.movement === 'first') return null
  const weeks = <span className="mv-weeks" title={`Aparece en ${m.weeks_in_list} de las últimas ${m.weeks_window} capturas semanales`}>{m.weeks_in_list}/{m.weeks_window} semanas</span>
  const diff = Math.abs((m.previous_rank ?? m.group_rank) - m.group_rank)
  const badge = m.movement === 'new' ? <span className="mv mv-new">NUEVA</span>
    : m.movement === 'block' ? <span className="mv mv-up" title={`La semana pasada estaba en ${TREND_GROUP[m.previous_group!].title.toLowerCase()}`}>↑ {m.previous_group === 'growth' ? 'venía en alza' : 'cambió de bloque'}</span>
      : m.movement === 'up' ? <span className="mv mv-up" title={`Estaba ${m.previous_rank}.ª`}>▲ {diff}</span>
        : m.movement === 'down' ? <span className="mv mv-down" title={`Estaba ${m.previous_rank}.ª`}>▼ {diff}</span>
          : <span className="mv mv-same">= igual</span>
  return <div className="lb-rank-meta">{badge} {weeks}</div>
}

/** Otro bloque de la lista de ML (en alza / ganando búsquedas), como chips que llevan al catálogo. */
function TermChips({ group, terms, categoryId }: { group: TrendGroup; terms: TrendKeyword[]; categoryId: string | null }) {
  if (terms.length === 0) return null
  return (
    <div className="lb-block">
      <div className="mini-label" title={TREND_GROUP[group].hint}>{TREND_GROUP[group].title}</div>
      <span className="muted small">{TREND_GROUP[group].hint}</span>
      <div className="vt-chips">
        {terms.map((t) => (
          <Link key={t.keyword} className="vt-chip" to={`/catalogo?q=${encodeURIComponent(t.keyword)}${categoryId ? `&cat=${categoryId}` : ''}`}>
            {t.keyword}
          </Link>
        ))}
      </div>
    </div>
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
