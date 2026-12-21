import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type ReactNode, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { mlApi, qk } from '@/api/endpoints'
import type { DemandProduct, GenericTerm } from '@/api/types'
import { CandidateButton } from '@/components/CandidateButton'
import { ErrorBox, Spinner } from '@/components/feedback'
import { Icon } from '@/components/Icon'
import { SpendConfirm } from '@/components/SpendConfirm'
import { compareStore, useCompare } from '@/lib/compare'
import { daysSince, formatDate, formatMoney } from '@/lib/format'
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
  /** Acciones extra en la banda de encabezado (p. ej. "Qué sube y qué baja"). */
  actions?: ReactNode
}

/** Lo más pedido como **vidriera** (estilo tarjetas de Mercado Libre, ver ESTILO.md › Lo más pedido):
 *  banda en grafito (fecha de los datos + Actualizar) → filtros → grilla de tarjetas.
 *  Abrirla sólo lee lo guardado (0 llamadas): descargar, completar o actualizar se pregunta antes. */
export function DemandSection({ categoryId, title, eyebrow, subtitle, actions }: Props) {
  const qc = useQueryClient()
  const key = qk.demand(categoryId)
  const demand = useQuery({ queryKey: key, queryFn: () => mlApi.demand(categoryId) })
  const build = useMutation({
    mutationFn: (mode: 'complete' | 'refresh') => mlApi.demand(categoryId, mode),
    // Lo pedido vuelve "en modo guardado" para que la estimación de lo que falta quede al día.
    onSuccess: async () => { qc.setQueryData(key, await mlApi.demand(categoryId)) },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: qk.usage })
      qc.invalidateQueries({ queryKey: qk.trendsHistory(categoryId ?? undefined) })
    },
  })
  const [audience, setAudience] = useState<string>('Todos')
  const [hideDoubtful, setHideDoubtful] = useState(false)
  const [onePerTerm, setOnePerTerm] = useState(categoryId === null)
  const [term, setTerm] = useState<string | null>(null)
  const [sort, setSort] = useState<Sort>('rank')
  const gridRef = useRef<HTMLDivElement>(null)

  const d = demand.data
  const products = useMemo(() => d?.products ?? [], [d])
  const counts = useMemo(() => {
    const c: Record<string, number> = {}
    for (const p of products) c[p.audience] = (c[p.audience] ?? 0) + 1
    return c
  }, [products])
  const empty = d !== undefined && products.length === 0 && d.status !== 'blocked'
  const partial = d !== undefined && products.length > 0 && d.calls_to_complete > 0
  const age = d?.terms_captured_at ? daysSince(d.terms_captured_at) : null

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

  // Búsquedas genéricas ("celulares"): tarjeta de categoría intercalada por puesto, no productos.
  const generic = audience === 'Todos' && !term && sort === 'rank' ? (d?.generic_terms ?? []) : []
  type Tile = { kind: 'product'; pos: number; p: DemandProduct } | { kind: 'generic'; pos: number; g: GenericTerm }
  const tiles: Tile[] = [
    ...shown.map((p): Tile => ({ kind: 'product', pos: p.term_position, p })),
    ...generic.map((g): Tile => ({ kind: 'generic', pos: g.term_position, g })),
  ].sort((a, b) => (sort === 'rank' ? a.pos - b.pos : 0))

  const pickTerm = (t: string | null) => {
    setTerm(t)
    gridRef.current?.parentElement?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <section className="stack">
      {/* 1 · Banda en grafito: qué es, de cuándo son los datos y Actualizar (pregunta antes). */}
      <header className="vt-hero">
        <div className="vt-hero-text">
          {eyebrow && <div className="vt-eyebrow">{eyebrow}</div>}
          <h1>{title}</h1>
          <p>{subtitle ?? 'Los productos de lo más buscado'} · búsquedas, no ventas</p>
          {d && (
            <div className={`vt-updated${age !== null && age >= 7 ? ' old' : ''}`}>
              <Icon name="clock" size={14} />
              {d.terms_captured_at && !empty
                ? <>Actualizado el {formatDate(d.terms_captured_at)} · {age === 0 ? 'hoy' : age === 1 ? 'hace 1 día' : `hace ${age} días`}{age !== null && age >= 7 && ' · ML renueva las búsquedas cada semana'}</>
                : 'Sin productos guardados'}
            </div>
          )}
          <div className="row vt-hero-actions">
            {d && !empty && d.status !== 'blocked' && (
              <SpendConfirm dark label="Actualizar" calls={d.calls_to_refresh} what="las búsquedas de esta semana y sus productos"
                onConfirm={() => build.mutate('refresh')} busy={build.isPending} busyLabel="Actualizando…" />
            )}
            {actions}
          </div>
        </div>
        {d && products.length > 0 && (
          <dl className="vt-kpis">
            <div><dd>{d.terms_ready}</dd><dt>búsquedas{d.terms_ready < d.terms_total ? ` de ${d.terms_total}` : ''}</dt></div>
            <div><dd>{products.length}</dd><dt>productos</dt></div>
            <div><dd className={doubtful ? 'warn' : ''}>{doubtful}</dd><dt>dudosos</dt></div>
            {withPrice > 0 && <div><dd>{withPrice}</dd><dt>con precio</dt></div>}
          </dl>
        )}
      </header>

      {demand.isLoading && <Spinner label="Cargando lo guardado…" />}
      <ErrorBox error={demand.error ?? build.error} />
      {d?.status === 'blocked' && <div className="note">Mercado Libre no habilita las tendencias de búsqueda para esta categoría.</div>}

      {/* 2 · Sin datos: la pregunta, con el costo. Nada se pide solo. */}
      {empty && (
        <section className="ask-card">
          <Icon name="download" size={28} />
          <div>
            <h2>Todavía no hay datos guardados de {title}</h2>
            <p className="muted">
              Descargar el listado pide a Mercado Libre las búsquedas más hechas de {categoryId ? 'esta categoría' : 'todo el país'} y
              sus productos: <b>≈{d.calls_to_complete} llamadas</b>. Después queda guardado y volver a entrar no gasta nada.
            </p>
          </div>
          <button className="btn btn-primary" onClick={() => build.mutate('complete')} disabled={build.isPending}>
            {build.isPending ? <><span className="spinner" style={{ width: 14, height: 14 }} /> Descargando…</> : <><Icon name="download" size={16} /> Descargar listado (≈{d.calls_to_complete} llamadas)</>}
          </button>
        </section>
      )}
      {partial && (
        <div className="note row spread">
          <span>Faltan productos de {d.terms_total - d.terms_ready} {d.terms_total - d.terms_ready === 1 ? 'búsqueda' : 'búsquedas'} de esta lista.</span>
          <SpendConfirm label="Completar" icon="download" calls={d.calls_to_complete} what="los productos que faltan"
            onConfirm={() => build.mutate('complete')} busy={build.isPending} busyLabel="Completando…" />
        </div>
      )}

      {d && products.length > 0 && (
        <>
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

          {term && (
            <div className="vt-term-bar">
              <button className="btn btn-dark" onClick={() => pickTerm(null)}>← Volver a todas las búsquedas</button>
              <span>Los {shown.length} productos de la búsqueda «{term}»</span>
            </div>
          )}

          {/* 4 · Grilla de tarjetas. */}
          <div className="vt-grid" ref={gridRef}>
            {tiles.map((t) => t.kind === 'generic'
              ? <GenericCard key={`g-${t.g.keyword}`} g={t.g} here={categoryId} />
              : <Card key={t.p.product.id} p={t.p} total={d.terms_total} more={term || !onePerTerm ? 0 : perTerm(t.p.term)} onMore={() => pickTerm(t.p.term)} />)}
          </div>
          {tiles.length === 0 && <div className="card empty">No hay productos con estos filtros.</div>}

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

/** Búsqueda genérica ("celulares"): ML no dice qué modelo y su buscador sólo traería fichas con esa
 *  palabra en el nombre ("Celulares LG"). Se muestra como acceso a la categoría, no como producto. */
function GenericCard({ g, here }: { g: GenericTerm; here: string | null }) {
  const elsewhere = g.category_id && g.category_id !== here
  return (
    <article className="vt-card vt-generic">
      <div className="vt-pic vt-generic-pic">
        <span className={`vt-badge${g.term_position <= 3 ? ' top' : ''}`}>{trendBadge(g.term_position, g.term_group)}</span>
        <Icon name="layers" size={34} />
        <span className="vt-generic-kw">«{g.keyword}»</span>
      </div>
      <div className="vt-body">
        <span className="vt-meta">Búsqueda genérica · {g.category_name ?? g.domain_name}</span>
        <p className="vt-generic-text">La gente busca el tipo de producto, sin marca ni modelo. Los modelos más buscados están en su categoría.</p>
        <div className="vt-bottom">
          {elsewhere
            ? <Link className="btn btn-dark btn-sm" to={`/?cat=${g.category_id}`}>Ver {g.category_name} →</Link>
            : <span className="muted small">Los modelos de esta categoría están en las otras tarjetas.</span>}
        </div>
      </div>
    </article>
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
            {more > 1 ? <button className="link-btn panel-link" onClick={onMore} title={`Cada tarjeta es una búsqueda: muestra su mejor resultado`}>Ver los {more} productos</button> : <span />}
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
