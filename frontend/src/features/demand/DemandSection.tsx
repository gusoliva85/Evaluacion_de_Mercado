import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { mlApi, qk } from '@/api/endpoints'
import type { DemandProduct } from '@/api/types'
import { CandidateButton } from '@/components/CandidateButton'
import { ErrorBox, Spinner } from '@/components/feedback'
import { Icon } from '@/components/Icon'
import { compareStore, useCompare } from '@/lib/compare'
import { formatDate, formatMoney } from '@/lib/format'
import { demandSignal } from '@/lib/product'
import { trendBadge } from '@/lib/trends'

const AUDIENCES = ['Hombre', 'Mujer', 'Niños', 'Bebés', 'Unisex', 'General'] as const
type Sort = 'rank' | 'term'

interface Props {
  /** null = general (todo Argentina) */
  categoryId: string | null
  title: string
  eyebrow?: string
  subtitle?: string
  /** Acciones extra en la banda de encabezado (p. ej. "Ver por rubro"). */
  actions?: ReactNode
  /** Rubro: descargar lo que falte al abrir. General: sólo con el botón. */
  autoFetch?: boolean
  /** false: sin la banda en grafito (la pone la pantalla que lo contiene, p. ej. Lo más buscado). */
  hero?: boolean
  /** false: sin los chips de "Búsquedas del momento" (cuando la pantalla ya muestra el ranking). */
  showTerms?: boolean
  /** Búsqueda elegida desde afuera (controlado); si se omite, la maneja la sección. */
  term?: string | null
  onTermChange?: (term: string | null) => void
}

/** Lo más pedido como **vidriera** (estilo tarjetas de Mercado Libre, ver ESTILO.md › Tablero):
 *  banda en grafito con los números del día → búsquedas del momento (filtran) → filtros → grilla de tarjetas.
 *  Por defecto sólo lee lo guardado (0 llamadas a ML). */
export function DemandSection({
  categoryId, title, eyebrow, subtitle, actions, autoFetch = false, hero = true, showTerms = true,
  term: termProp, onTermChange,
}: Props) {
  const qc = useQueryClient()
  const key = qk.demand(categoryId)
  const demand = useQuery({ queryKey: key, queryFn: () => mlApi.demand(categoryId) })
  const build = useMutation({
    mutationFn: () => mlApi.demand(categoryId, true),
    onSuccess: (d) => { qc.setQueryData(key, d); qc.invalidateQueries({ queryKey: qk.overview }) },
    onSettled: () => qc.invalidateQueries({ queryKey: qk.usage }),
  })
  const [audience, setAudience] = useState<string>('Todos')
  const [hideDoubtful, setHideDoubtful] = useState(false)
  const [onePerTerm, setOnePerTerm] = useState(categoryId === null)
  const [termState, setTermState] = useState<string | null>(null)
  const controlled = termProp !== undefined
  const term = controlled ? termProp : termState
  const setTerm = (t: string | null) => (controlled ? onTermChange?.(t) : setTermState(t))
  const [sort, setSort] = useState<Sort>('rank')
  const gridRef = useRef<HTMLDivElement>(null)
  // En la portada el título es el h1 de la página; dentro de un rubro, un h2.
  const Heading = eyebrow ? 'h1' : 'h2'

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
      `Se van a pedir a Mercado Libre los productos de ${missing} términos (≈${missing * 2 + (d?.status === 'pending' ? 1 : 0)} llamadas, ` +
      `espaciadas). Lo ya guardado no se vuelve a pedir. ¿Continuar?`,
    )
    if (ok) build.mutate()
  }

  const products = useMemo(() => d?.products ?? [], [d])
  const counts = useMemo(() => {
    const c: Record<string, number> = {}
    for (const p of products) c[p.audience] = (c[p.audience] ?? 0) + 1
    return c
  }, [products])
  // Búsquedas del momento: una por término, en el orden de lo más buscado.
  const terms = useMemo(() => {
    const seen = new Map<string, number>()
    for (const p of products) if (!seen.has(p.term)) seen.set(p.term, p.term_position)
    return [...seen].map(([t, pos]) => ({ term: t, pos })).sort((a, b) => a.pos - b.pos)
  }, [products])

  const doubtful = products.filter((p) => p.match_warning).length
  const withPrice = products.filter((p) => p.product.price).length
  const base = products.filter((p) => (audience === 'Todos' || p.audience === audience) && !(hideDoubtful && p.match_warning))
  const perTerm = (t: string) => base.filter((p) => p.term === t).length
  let shown = term ? base.filter((p) => p.term === term) : base
  if (!term && onePerTerm) {
    const best = new Map<string, DemandProduct>()
    for (const p of shown) {
      const cur = best.get(p.term)
      if (!cur || p.rank_in_term < cur.rank_in_term) best.set(p.term, p)
    }
    shown = [...best.values()]
  }
  shown = [...shown].sort((a, b) =>
    sort === 'term'
      ? a.term.localeCompare(b.term, 'es') || a.rank_in_term - b.rank_in_term
      : a.term_position - b.term_position || a.rank_in_term - b.rank_in_term,
  )

  const pickTerm = (t: string | null) => {
    setTerm(t)
    if (t) gridRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <section className="stack">
      {/* 1 · Banda de encabezado en grafito con los números del día. */}
      {hero && <header className="vt-hero">
        <div className="vt-hero-text">
          {eyebrow && <div className="vt-eyebrow">{eyebrow}</div>}
          <Heading>{title}</Heading>
          <p>
            {subtitle ?? 'Los productos que trae cada una de las búsquedas con más volumen de la semana'} · búsquedas, no ventas
            {d?.terms_captured_at && <> · datos de ML del {formatDate(d.terms_captured_at)}</>}
          </p>
          {(actions || (incomplete && !autoFetch)) && (
            <div className="row vt-hero-actions">
              {incomplete && !autoFetch && (
                <button className="btn btn-primary" onClick={askBuild} disabled={build.isPending}>
                  <Icon name="download" size={16} /> {build.isPending ? 'Armando lista…' : `Armar lista (~${missing * 2} llamadas)`}
                </button>
              )}
              {actions}
            </div>
          )}
        </div>
        {d && products.length > 0 && (
          <dl className="vt-kpis">
            <div><dd>{d.terms_ready}</dd><dt>búsquedas{d.terms_ready < d.terms_total ? ` de ${d.terms_total}` : ''}</dt></div>
            <div><dd>{products.length}</dd><dt>productos</dt></div>
            <div><dd className={doubtful ? 'warn' : ''}>{doubtful}</dd><dt>dudosos</dt></div>
            {withPrice > 0 && <div><dd>{withPrice}</dd><dt>con precio</dt></div>}
          </dl>
        )}
      </header>}
      {!hero && incomplete && !autoFetch && (
        <div className="note row">
          Faltan productos de {missing} {missing === 1 ? 'búsqueda' : 'búsquedas'}.
          <button className="btn btn-primary btn-sm" onClick={askBuild} disabled={build.isPending}>
            <Icon name="download" size={14} /> {build.isPending ? 'Armando lista…' : `Armar lista (~${missing * 2} llamadas)`}
          </button>
        </div>
      )}

      {(demand.isLoading || build.isPending) && <Spinner label={build.isPending ? 'Pidiendo productos a Mercado Libre…' : 'Cargando…'} />}
      <ErrorBox error={demand.error ?? build.error} />
      {d?.status === 'blocked' && <div className="note">Mercado Libre no habilita las tendencias de búsqueda para este rubro.</div>}
      {d && d.status === 'pending' && !build.isPending && (
        <div className="card empty">Todavía no hay productos guardados para esta lista.</div>
      )}

      {d && products.length > 0 && (
        <>
          {/* 2 · Búsquedas del momento: cada chip filtra la grilla a esa búsqueda. */}
          {showTerms && <section className="vt-terms" aria-label="Búsquedas del momento">
            <div className="spread">
              <h2>Búsquedas del momento</h2>
              {categoryId === null && <Link className="panel-link" to="/buscado">Ver los 50 →</Link>}
            </div>
            <div className="vt-chips">
              <button className={`vt-chip${term === null ? ' on' : ''}`} aria-pressed={term === null} onClick={() => pickTerm(null)}>Todas</button>
              {terms.map((t) => (
                <button key={t.term} className={`vt-chip${term === t.term ? ' on' : ''}`} aria-pressed={term === t.term} onClick={() => pickTerm(term === t.term ? null : t.term)}>
                  <span className="n">{t.pos}</span>{t.term}
                </button>
              ))}
            </div>
          </section>}

          {/* 3 · Filtros. */}
          <div className="vt-filters">
            <div className="seg" role="tablist" aria-label="Público">
              {['Todos', ...AUDIENCES].filter((a) => a === 'Todos' || counts[a]).map((a) => (
                <button key={a} role="tab" aria-selected={audience === a} className={`seg-btn${audience === a ? ' on' : ''}`} onClick={() => setAudience(a)}>
                  {a} <span className="seg-n">{a === 'Todos' ? products.length : counts[a]}</span>
                </button>
              ))}
            </div>
            <div className="row vt-filter-opts">
              <label className="vt-check"><input type="checkbox" checked={onePerTerm} disabled={term !== null} onChange={(e) => setOnePerTerm(e.target.checked)} /> Uno por búsqueda</label>
              {doubtful > 0 && <label className="vt-check"><input type="checkbox" checked={hideDoubtful} onChange={(e) => setHideDoubtful(e.target.checked)} /> Ocultar dudosos</label>}
              <label className="vt-check">Ordenar por
                <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                  <option value="rank">Más buscado</option>
                  <option value="term">Búsqueda (A–Z)</option>
                </select>
              </label>
            </div>
          </div>

          {/* 4 · Grilla de tarjetas. */}
          <div className="vt-grid" ref={gridRef}>
            {shown.map((p) => (
              <Card key={p.product.id} p={p} total={d.terms_total} more={term || !onePerTerm ? 0 : perTerm(p.term)} onMore={() => pickTerm(p.term)} />
            ))}
          </div>
          {shown.length === 0 && <div className="card empty">No hay productos con estos filtros.</div>}

          {d.terms_outside.length > 0 && (
            <p className="muted small">
              Se omitieron {d.terms_outside.length} búsquedas que ML lista en esta categoría pero son de otros rubros: {d.terms_outside.map((t) => `«${t}»`).join(', ')}.
            </p>
          )}

          <div className="vt-foot">
            {term ? (
              <>«{term}» · {shown.length} {shown.length === 1 ? 'producto' : 'productos'} · <button className="link-btn panel-link" onClick={() => pickTerm(null)}>Ver todas las búsquedas</button></>
            ) : onePerTerm ? (
              <>Mostrando el mejor resultado de {shown.length} búsquedas · <button className="link-btn panel-link" onClick={() => setOnePerTerm(false)}>Mostrar los {base.length} productos</button></>
            ) : (
              <>Mostrando {shown.length} productos · <button className="link-btn panel-link" onClick={() => setOnePerTerm(true)}>Uno por búsqueda</button></>
            )}
          </div>
        </>
      )}
    </section>
  )
}

/** Tarjeta de la vidriera: foto con cartel del puesto, búsqueda, nombre, precio, aviso de dudoso,
 *  barra de demanda y acciones (ver todos los de la búsqueda, comparar, candidato). */
function Card({ p, total, more, onMore }: { p: DemandProduct; total: number; more: number; onMore: () => void }) {
  const compare = useCompare()
  const inCompare = compare.some((c) => c.product.id === p.product.id)
  const pic = p.product.pictures[0]
  const to = `/catalogo/${p.product.id}`
  return (
    <article className="vt-card">
      <Link to={to} state={{ item: p }} className="vt-pic" tabIndex={-1} aria-hidden="true">
        {pic ? <img src={pic} alt="" loading="lazy" /> : <span className="muted small">Sin foto</span>}
        <span className={`vt-badge${p.term_position <= 3 ? ' top' : ''}`}>{trendBadge(p.term_position, p.term_group)}</span>
      </Link>
      <div className="vt-body">
        <span className="vt-meta" title={p.term_domain ? `Buscado dentro de «${p.term_domain}»` : 'Buscado por texto'}>«{p.term}»{p.term_domain ? ` · ${p.term_domain}` : ''}{p.audience !== 'General' ? ` · ${p.audience}` : ''}</span>
        <h3><Link to={to} state={{ item: p }}>{p.product.name}</Link></h3>
        {p.product.price && <span className="vt-price">{formatMoney(p.product.price, p.product.currency)}</span>}
        {p.match_warning && <span className="vt-warn">⚠ {p.match_warning}</span>}
        <div className="vt-bottom">
          <div className={`signal${p.match_warning ? ' dim' : ''}`} title={`Búsqueda n.º ${p.term_position} de ${total} · el orden dentro de la búsqueda es la relevancia de ML, no ventas`}>
            <div style={{ width: `${demandSignal(p.term_position, total)}%` }} />
          </div>
          <div className="vt-actions">
            {more > 1 ? <button className="link-btn panel-link" onClick={onMore}>Ver los {more}</button> : <span />}
            <span className="row">
              <button className={`btn btn-icon${inCompare ? ' is-on' : ''}`} aria-pressed={inCompare} aria-label="Comparar" title={inCompare ? 'Quitar de comparar' : 'Agregar a comparar'}
                onClick={() => (inCompare ? compareStore.remove(p.product.id) : compareStore.add(p))}>
                {inCompare ? '✓' : '+'}
              </button>
              <CandidateButton compact className="btn btn-icon" labels={{ off: '☆', on: '★' }}
                input={{ product: p.product, term: p.term, term_position: p.term_position, match_warning: p.match_warning }} />
            </span>
          </div>
        </div>
      </div>
    </article>
  )
}
