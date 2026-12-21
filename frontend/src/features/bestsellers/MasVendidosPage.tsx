import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { mlApi, qk, rankingsApi } from '@/api/endpoints'
import type { SurveyEntry } from '@/api/types'
import { CandidateButton } from '@/components/CandidateButton'
import { ErrorBox, Spinner } from '@/components/feedback'
import { Icon } from '@/components/Icon'
import { CategoryPicker } from '@/features/categories/CategoryPicker'
import { formatDate, formatMoney } from '@/lib/format'
import { formatSold, mlBestSellersUrl, surveyProduct } from '@/lib/survey'
import { SurveyForm } from './SurveyForm'

const STALE_DAYS = 7

const daysSince = (iso: string) => Math.floor((Date.now() - new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`).getTime()) / 86_400_000)

/** Más vendidos (ver ESTILO.md › Más vendidos): el ranking público de ML, cargado a mano una vez
 *  por semana por categoría. La API de este ranking es sólo para integradores certificados; la app
 *  nunca lee las páginas de ML: un usuario las mira y carga lo que ve. 0 llamadas a ML. */
export function MasVendidosPage() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const cat = params.get('cat') ?? ''
  const index = useQuery({ queryKey: qk.rankings, queryFn: rankingsApi.index })
  const [picking, setPicking] = useState('')
  const surveyed = index.data ?? []

  return (
    <div className="lb">
      <aside className="lb-index" aria-label="Categorías relevadas">
        <div className="lb-index-head">
          <h1>Más vendidos</h1>
          <span className="muted small">Ranking real de ML · lo cargan ustedes, una vez por semana</span>
        </div>
        <nav className="lb-index-list">
          {index.isLoading && <div className="lb-index-note"><Spinner label="Cargando…" /></div>}
          {surveyed.map((s) => {
            const old = daysSince(s.captured_at) >= STALE_DAYS
            return (
              <button key={s.category_id} className={`lb-item${cat === s.category_id ? ' on' : ''}`} onClick={() => setParams({ cat: s.category_id })}
                aria-current={cat === s.category_id ? 'page' : undefined} title={old ? 'Hace más de una semana: conviene relevar de nuevo' : undefined}>
                <span className="lb-item-name"><span className="dot" />{s.category_name}</span>
                <span className={`lb-item-n${old ? ' stale' : ''}`}>{old ? `${daysSince(s.captured_at)} d` : `${s.entries}`}</span>
              </button>
            )
          })}
          {index.data && surveyed.length === 0 && <div className="lb-index-note muted small">Todavía no relevaron ninguna categoría.</div>}
          <div className="lb-index-sep">Relevar otra categoría</div>
          <div className="lb-index-foot">
            <CategoryPicker value={picking} onChange={setPicking} />
            <button className="btn btn-dark btn-sm" disabled={!picking} onClick={() => { setParams({ cat: picking }); setPicking('') }}>
              Ir a esta categoría
            </button>
            <span className="muted small">ML arma el ranking en las categorías más chicas (sin subcategorías).</span>
          </div>
        </nav>
      </aside>

      <section className="lb-detail" aria-live="polite">
        <ErrorBox error={index.error} />
        {cat ? <Detail key={cat} categoryId={cat} onDeleted={() => navigate('/')} /> : <Intro />}
      </section>
    </div>
  )
}

function Intro() {
  return (
    <>
      <header className="lb-hero">
        <div className="lb-hero-text">
          <div className="vt-eyebrow">Demanda real</div>
          <h2>Lo que de verdad se vende</h2>
          <p>El top 20 de Mercado Libre por categoría, foto a foto: qué entra, qué sale, qué sube y qué baja.</p>
        </div>
      </header>
      <section className="lb-panel">
        <h3>Cómo se usa</h3>
        <ol className="steps">
          <li>Elegí una categoría a la izquierda (o una nueva, abajo).</li>
          <li><b>Abrí Más vendidos en ML</b>: se abre la página pública en tu navegador.</li>
          <li>Cargá lo que ves (pegando una línea por producto). Con dos relevamientos la app marca movimientos; con cuatro, las semanas en el top ≈ el mes.</li>
          <li>Lo que te interese, mandalo a <b>Candidatos</b> y calculá el margen.</li>
        </ol>
        <p className="muted small">Por qué a mano: Mercado Libre reserva este ranking por API a integradores certificados. La app no lee sus páginas; sólo guarda lo que ustedes cargan.</p>
      </section>
    </>
  )
}

function Detail({ categoryId, onDeleted }: { categoryId: string; onDeleted: () => void }) {
  const qc = useQueryClient()
  const data = useQuery({ queryKey: qk.ranking(categoryId), queryFn: () => rankingsApi.category(categoryId) })
  // El nombre sale del relevamiento; si todavía no hay, del detalle de la categoría (caché de ML).
  const cat = useQuery({ queryKey: qk.category(categoryId), queryFn: () => mlApi.category(categoryId), staleTime: 60 * 60_000, enabled: data.data?.latest === null })
  const [adding, setAdding] = useState(false)
  const remove = useMutation({
    mutationFn: (id: number) => rankingsApi.remove(id),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: qk.rankings })
      const fresh = await qc.fetchQuery({ queryKey: qk.ranking(categoryId), queryFn: () => rankingsApi.category(categoryId) })
      if (!fresh.latest) onDeleted()
    },
  })
  const v = data.data?.latest
  const name = v?.survey.category_name ?? cat.data?.name ?? categoryId
  const age = v ? daysSince(v.survey.captured_at) : null
  const showForm = adding || (data.data && !v)

  return (
    <>
      <header className="lb-hero">
        <div className="lb-hero-text">
          <div className="vt-eyebrow">Más vendidos · {categoryId}</div>
          <h2>{name}</h2>
          <p>
            {v ? <>Relevado el {formatDate(v.survey.captured_at)} por {v.survey.created_by}{v.previous && <> · comparado con el {formatDate(v.previous.captured_at)}</>}</> : 'Todavía sin relevar'}
          </p>
        </div>
        <div className="row">
          <a className="btn btn-ghost-dark" href={mlBestSellersUrl(categoryId)} target="_blank" rel="noreferrer"><Icon name="trend" size={16} /> Abrir en ML ↗</a>
          {v && !adding && <button className="btn btn-primary" onClick={() => setAdding(true)}><Icon name="download" size={16} /> Nuevo relevamiento</button>}
        </div>
      </header>
      <ErrorBox error={data.error ?? remove.error} />
      {data.isLoading && <Spinner />}
      {age !== null && age >= STALE_DAYS && !adding && (
        <div className="alert alert-warning">El último relevamiento tiene {age} días. Conviene cargar uno nuevo para ver qué cambió esta semana.</div>
      )}

      {showForm && <SurveyForm categoryId={categoryId} categoryName={name} onDone={() => setAdding(false)} />}

      {v && (
        <>
          <dl className="lb-stats bs-stats">
            <div><dd>{v.entries.filter((e) => e.movement === 'new').length}</dd><dt>{v.previous ? 'entraron al top' : 'productos (primer relevamiento)'}</dt></div>
            <div><dd>{v.entries.filter((e) => e.movement === 'up').length}</dd><dt>subieron</dt></div>
            <div><dd>{v.entries.filter((e) => e.movement === 'down').length}</dd><dt>bajaron</dt></div>
            <div><dd>{v.dropped.length}</dd><dt>salieron del top</dt></div>
          </dl>

          <div className="table-card">
            <table className="table bs-table">
              <thead><tr>
                <th scope="col" className="num">Puesto</th>
                <th scope="col">Movimiento</th>
                <th scope="col">Producto</th>
                <th scope="col" className="num">Precio</th>
                <th scope="col" className="num" title="Lo que muestra ML: es un piso, no un número exacto">Vendidos (aprox.)</th>
                <th scope="col" className="num" title={`En cuántos de los últimos ${v.entries[0]?.weeks_window ?? 0} relevamientos aparece`}>En el top</th>
                <th scope="col"><span className="sr-only">Acciones</span></th>
              </tr></thead>
              <tbody>{v.entries.map((e) => <EntryRow key={e.match_key} e={e} />)}</tbody>
            </table>
          </div>

          {v.dropped.length > 0 && (
            <section className="lb-panel">
              <h3>Salieron del top</h3>
              <ul className="bs-dropped">
                {v.dropped.map((d) => <li key={d.title}><span className="bs-mono muted">era {d.previous_position}.º</span> {d.url ? <a href={d.url} target="_blank" rel="noreferrer">{d.title} ↗</a> : d.title}</li>)}
              </ul>
            </section>
          )}

          <section className="lb-panel">
            <h3>Relevamientos de esta categoría</h3>
            <ul className="bs-history">
              {data.data!.history.map((s) => (
                <li key={s.id}>
                  <span>{formatDate(s.captured_at)} · {s.created_by} · {s.entries} productos</span>
                  <button className="link-btn panel-link" disabled={remove.isPending}
                    onClick={() => window.confirm(`¿Borrar el relevamiento del ${formatDate(s.captured_at)}?`) && remove.mutate(s.id)}>Borrar</button>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </>
  )
}

function EntryRow({ e }: { e: SurveyEntry }) {
  const product = surveyProduct(e)
  const grew = e.sold_approx !== null && e.previous_sold_approx !== null && e.sold_approx > e.previous_sold_approx
  return (
    <tr>
      <td className="num"><span className={`bs-pos${e.position <= 3 ? ' top' : ''}`}>{e.position}</span></td>
      <td><MovementBadge e={e} /></td>
      <th scope="row">{e.url ? <a className="prod-name" href={e.url} target="_blank" rel="noreferrer">{e.title} ↗</a> : <span className="prod-name">{e.title}</span>}</th>
      <td className="num">{formatMoney(e.price, e.currency)}</td>
      <td className="num">
        {formatSold(e.sold_approx)}
        {grew && <div className="cell-sub tone-good">antes {formatSold(e.previous_sold_approx)}</div>}
      </td>
      <td className="num"><span className="bs-mono">{e.weeks_in_top}/{e.weeks_window}</span></td>
      <td><CandidateButton className="btn btn-sm" input={{ product }} /></td>
    </tr>
  )
}

function MovementBadge({ e }: { e: SurveyEntry }) {
  if (e.movement === 'new') return <span className="mv mv-new">NUEVO</span>
  const diff = Math.abs((e.previous_position ?? e.position) - e.position)
  if (e.movement === 'up') return <span className="mv mv-up" title={`Estaba ${e.previous_position}.º`}>▲ {diff}</span>
  if (e.movement === 'down') return <span className="mv mv-down" title={`Estaba ${e.previous_position}.º`}>▼ {diff}</span>
  return <span className="mv mv-same">= igual</span>
}
