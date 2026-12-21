import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ApiError } from '@/api/client'
import { mlApi, qk } from '@/api/endpoints'
import type { TrendKeyword, TrendMovement } from '@/api/types'
import { ErrorBox, Spinner } from '@/components/feedback'
import { Icon } from '@/components/Icon'
import { SpendConfirm } from '@/components/SpendConfirm'
import { CategoryTree } from '@/features/home/CategoryTree'
import { daysSince, formatDate } from '@/lib/format'
import { TREND_GROUP } from '@/lib/trends'

const DAY = 24 * 60 * 60_000

/** Tendencias (ver ESTILO.md › Tendencias): **qué se mueve**, no qué productos hay (eso es Lo más
 *  pedido). Árbol de categorías a la izquierda; a la derecha, lo que crece, las oportunidades, los
 *  movimientos contra la semana anterior y el ranking de lo más buscado. Abrir no gasta: lee la
 *  última captura guardada; descargar o actualizar (1 llamada) se pregunta antes. */
export function BuscadoPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const cat = id ?? null
  const detail = useQuery({ queryKey: qk.category(cat ?? ''), queryFn: () => mlApi.category(cat!), enabled: Boolean(cat), staleTime: DAY })
  const path = detail.data?.path ?? []
  const name = cat ? (detail.data?.name ?? 'Cargando…') : 'Todo Argentina'
  const trail = path.slice(0, -1).map((p) => p.name).join(' › ')

  return (
    <div className="lb">
      <aside className="lb-index" aria-label="Categorías">
        <CategoryTree title="Tendencias" subtitle="Qué búsquedas suben y bajan, por categoría" value={cat}
          onChange={(c) => navigate(c ? `/buscado/${c}` : '/buscado')} />
      </aside>
      <section className="lb-detail" aria-live="polite">
        <Detail key={cat ?? 'general'} categoryId={cat} name={name} trail={trail} />
      </section>
    </div>
  )
}

function Detail({ categoryId, name, trail }: { categoryId: string | null; name: string; trail: string }) {
  const qc = useQueryClient()
  const catKey = categoryId ?? undefined
  const savedKey = [...qk.trends(catKey), 'saved'] as const
  const trends = useQuery({
    queryKey: savedKey,
    queryFn: async () => {
      try { return await mlApi.trends(catKey, false, true) } catch (e) {
        if (e instanceof ApiError && e.code === 'not_cached') return null  // nada guardado todavía
        throw e
      }
    },
  })
  const history = useQuery({ queryKey: qk.trendsHistory(catKey), queryFn: () => mlApi.trendsHistory(catKey) })
  const update = useMutation({
    mutationFn: () => mlApi.trends(catKey, true),
    onSuccess: (t) => qc.setQueryData(savedKey, t),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: qk.usage })
      qc.invalidateQueries({ queryKey: qk.trendsHistory(catKey) })
      qc.invalidateQueries({ queryKey: qk.overview })
    },
  })

  const t = trends.data
  const all = t?.keywords ?? []
  const growth = all.filter((k) => k.group === 'growth')
  const desired = all.filter((k) => k.group === 'desired')
  const popular = all.filter((k) => k.group === 'popular')
  const moves = new Map((history.data?.terms ?? []).map((m) => [m.keyword, m]))
  const weeks = history.data?.weeks.length ?? 0
  const compared = weeks >= 2
  const terms = history.data?.terms ?? []
  const entered = terms.filter((m) => m.movement === 'new')
  const up = terms.filter((m) => m.movement === 'up' || m.movement === 'block')
  const down = terms.filter((m) => m.movement === 'down')
  const left = history.data?.left ?? []
  const opportunities = terms.filter((m) => m.opportunity)
  const age = t ? daysSince(t.captured_at) : null
  const catalog = (q: string) => `/catalogo?q=${encodeURIComponent(q)}${categoryId ? `&cat=${categoryId}` : ''}`

  return (
    <div className="stack">
      {/* 1 · Banda: qué es, de cuándo son los datos, Actualizar (pregunta). */}
      <header className="vt-hero">
        <div className="vt-hero-text">
          <div className="vt-eyebrow">Tendencias{trail ? ` · ${trail}` : ' · Mercado Libre Argentina'}</div>
          <h1>{name}</h1>
          <p>Qué búsquedas crecen, suben y bajan semana a semana · búsquedas, no ventas</p>
          {trends.data !== undefined && (
            <div className={`vt-updated${age !== null && age >= 7 ? ' old' : ''}`}>
              <Icon name="clock" size={14} />
              {t ? <>Captura del {formatDate(t.captured_at)} · {age === 0 ? 'hoy' : age === 1 ? 'hace 1 día' : `hace ${age} días`}{age !== null && age >= 7 && ' · ya hay una semana nueva en ML'}</> : 'Sin datos guardados'}
            </div>
          )}
          <div className="row vt-hero-actions">
            {t && <SpendConfirm dark label="Actualizar" calls={1} what="las búsquedas de esta semana" onConfirm={() => update.mutate()} busy={update.isPending} busyLabel="Actualizando…" />}
            <Link className="btn btn-ghost-dark" to={categoryId ? `/?cat=${categoryId}` : '/'}><Icon name="flame" size={16} /> Ver sus productos</Link>
          </div>
        </div>
        {t && (
          <dl className="vt-kpis">
            <div><dd>{growth.length}</dd><dt>en alza</dt></div>
            <div><dd className={compared ? '' : 'off'}>{compared ? entered.length : '—'}</dd><dt>nuevas</dt></div>
            <div><dd className={compared ? 'good' : 'off'}>{compared ? up.length : '—'}</dd><dt>suben</dt></div>
            <div><dd className={compared ? 'bad' : 'off'}>{compared ? down.length : '—'}</dd><dt>bajan</dt></div>
          </dl>
        )}
      </header>

      {trends.isLoading && <Spinner label="Cargando lo guardado…" />}
      <ErrorBox error={trends.error ?? update.error ?? history.error} />

      {trends.data === null && (
        <section className="ask-card">
          <Icon name="download" size={28} />
          <div>
            <h2>Todavía no hay tendencias guardadas de {name}</h2>
            <p className="muted">Descargarlas pide a Mercado Libre las búsquedas de esta semana: <b>1 llamada</b>. Queda guardada como la primera captura; con la de la semana que viene ya se ve qué sube y qué baja.</p>
          </div>
          <button className="btn btn-primary" onClick={() => update.mutate()} disabled={update.isPending}>
            {update.isPending ? 'Descargando…' : <><Icon name="download" size={16} /> Descargar tendencias (1 llamada)</>}
          </button>
        </section>
      )}

      {t && (
        <>
          {/* 2 · Lo que está creciendo: tarjetas grandes, lo primero que se mira. */}
          <section className="tr-section" aria-labelledby="tr-growth">
            <div className="tr-head">
              <h2 id="tr-growth">Lo que está creciendo</h2>
              <span className="muted small">{TREND_GROUP.growth.hint}</span>
            </div>
            {growth.length === 0 ? <p className="muted small">ML no informó búsquedas en alza para esta categoría.</p> : (
              <div className="tr-grid">
                {growth.map((k) => <GrowthCard key={k.keyword} k={k} m={moves.get(k.keyword)} to={catalog(k.keyword)} />)}
              </div>
            )}
          </section>

          {/* 3 · Oportunidades tempranas. */}
          <section className={`tr-opps${opportunities.length ? ' on' : ''}`} aria-labelledby="tr-opps">
            <div className="tr-head">
              <h2 id="tr-opps"><span aria-hidden="true">★</span> Oportunidades tempranas</h2>
              <span className="muted small">Pasaron de "en alza" a "más buscado", o llevan 2+ semanas en alza</span>
            </div>
            {!compared ? (
              <p className="muted small">Aparecen cuando haya dos capturas semanales (hoy hay {weeks}). Tocá <b>Actualizar</b> la semana que viene.</p>
            ) : opportunities.length === 0 ? (
              <p className="muted small">Esta semana ninguna búsqueda cumple la condición.</p>
            ) : (
              <div className="tr-opp-list">
                {opportunities.map((m) => (
                  <Link key={m.keyword} className="tr-opp" to={catalog(m.keyword)}>
                    <b>{m.keyword}</b>
                    <span>{m.movement === 'block' ? 'ahora entre las más buscadas' : `${m.rising_streak} semanas seguidas en alza`}</span>
                  </Link>
                ))}
              </div>
            )}
          </section>

          {/* 4 · Movimientos contra la semana anterior. */}
          <section className="tr-section" aria-labelledby="tr-moves">
            <div className="tr-head">
              <h2 id="tr-moves">Movimientos de la semana</h2>
              <span className="muted small">{compared ? `Contra la captura del ${formatDate(history.data!.weeks[1])}` : 'Comparación semana a semana'}</span>
            </div>
            {!compared ? (
              <div className="lb-panel"><p className="muted small">Hace falta la captura de la semana que viene: con dos, acá se ve qué entra, qué sube, qué baja y qué sale de la lista.</p></div>
            ) : (
              <div className="tr-moves">
                <MoveColumn title="Entraron" tone="new" items={entered.map((m) => ({ k: m.keyword, note: TREND_GROUP[m.group].title.toLowerCase() }))} />
                <MoveColumn title="Suben" tone="up" items={up.map((m) => ({ k: m.keyword, note: m.movement === 'block' ? 'cambió de bloque' : `▲ ${(m.previous_rank ?? m.group_rank) - m.group_rank}` }))} />
                <MoveColumn title="Bajan" tone="down" items={down.map((m) => ({ k: m.keyword, note: `▼ ${m.group_rank - (m.previous_rank ?? m.group_rank)}` }))} />
                <MoveColumn title="Salieron" tone="left" items={left.map((l) => ({ k: l.keyword, note: `era ${l.group_rank}.ª` }))} />
              </div>
            )}
          </section>

          {/* 5 · Ranking de lo más buscado (volumen) + los otros bloques. */}
          <section className="tr-section" aria-labelledby="tr-rank">
            <div className="tr-head">
              <h2 id="tr-rank">{TREND_GROUP.desired.title}</h2>
              <span className="muted small">{TREND_GROUP.desired.hint}, en el orden de ML</span>
            </div>
            <div className="lb-panel">
              <ol className="tr-rank">
                {desired.map((k) => (
                  <li key={k.keyword}>
                    <span className={`tr-rank-n${k.group_rank <= 3 ? ' top' : ''}`}>{k.group_rank}</span>
                    <Link to={catalog(k.keyword)} className="tr-rank-k">{k.keyword}</Link>
                    <MoveBadge m={moves.get(k.keyword)} />
                  </li>
                ))}
              </ol>
              {popular.length > 0 && (
                <div className="lb-block">
                  <div className="mini-label">{TREND_GROUP.popular.title}</div>
                  <span className="muted small">{TREND_GROUP.popular.hint}</span>
                  <div className="vt-chips">
                    {popular.map((k) => <Link key={k.keyword} className="vt-chip" to={catalog(k.keyword)}>{k.keyword}</Link>)}
                  </div>
                </div>
              )}
              {t.discarded.length > 0 && (
                <details className="lb-discarded">
                  <summary className="muted small">{t.discarded.length} búsquedas descartadas: no son productos</summary>
                  <ul>{t.discarded.map((x) => <li key={x.position}>«{x.keyword}» · {x.reason}</li>)}</ul>
                </details>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  )
}

/** Tarjeta de una búsqueda en alza: puesto grande, término, movimiento y acceso al catálogo. */
function GrowthCard({ k, m, to }: { k: TrendKeyword; m?: TrendMovement; to: string }) {
  const streak = m && m.rising_streak >= 2 ? `${m.rising_streak} semanas en alza` : null
  return (
    <Link className={`tr-card${k.group_rank <= 3 ? ' top' : ''}`} to={to}>
      <span className="tr-card-n">{k.group_rank}</span>
      <span className="tr-card-k">{k.keyword}</span>
      <span className="tr-card-meta">
        {m?.movement === 'new' ? <span className="mv mv-new">NUEVA</span> : streak ? <span className="mv mv-up">{streak}</span> : <span className="muted small">en alza esta semana</span>}
        <span className="tr-card-go" aria-hidden="true">→</span>
      </span>
    </Link>
  )
}

function MoveColumn({ title, tone, items }: { title: string; tone: 'new' | 'up' | 'down' | 'left'; items: { k: string; note: string }[] }) {
  return (
    <div className={`tr-move tr-move-${tone}`}>
      <div className="tr-move-head"><span>{title}</span><span className="tr-move-n">{items.length}</span></div>
      {items.length === 0 ? <p className="muted small">Ninguna</p> : (
        <ul>{items.map((i) => <li key={i.k}><span>{i.k}</span><span className="muted small">{i.note}</span></li>)}</ul>
      )}
    </div>
  )
}

/** Movimiento de una búsqueda contra la captura de ~una semana antes. */
function MoveBadge({ m }: { m?: TrendMovement }) {
  if (!m || m.movement === 'first') return <span />
  const diff = Math.abs((m.previous_rank ?? m.group_rank) - m.group_rank)
  if (m.movement === 'new') return <span className="mv mv-new">NUEVA</span>
  if (m.movement === 'block') return <span className="mv mv-up" title="La semana pasada estaba en otro bloque">↑ subió de bloque</span>
  if (m.movement === 'up') return <span className="mv mv-up" title={`Estaba ${m.previous_rank}.ª`}>▲ {diff}</span>
  if (m.movement === 'down') return <span className="mv mv-down" title={`Estaba ${m.previous_rank}.ª`}>▼ {diff}</span>
  return <span className="mv mv-same">=</span>
}
