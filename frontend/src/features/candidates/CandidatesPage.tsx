import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { Candidate, CandidateStatus } from '@/api/types'
import { ErrorBox, Spinner } from '@/components/feedback'
import { PageHeader } from '@/components/PageHeader'
import { STATUS_LABEL, useCandidateActions, useCandidates } from '@/lib/candidates'
import { compareStore, useCompare } from '@/lib/compare'
import { formatDate, formatMoney } from '@/lib/format'

const STATUSES = Object.keys(STATUS_LABEL) as CandidateStatus[]

/** Lista compartida de productos a evaluar. Todo sale de nuestra base: 0 llamadas a ML. */
export function CandidatesPage() {
  const list = useCandidates()
  const { update, remove } = useCandidateActions()
  const [filter, setFilter] = useState<CandidateStatus | 'todos'>('todos')
  const items = list.data ?? []
  const count = (s: CandidateStatus) => items.filter((c) => c.status === s).length
  const shown = items.filter((c) => filter === 'todos' || c.status === filter)
  const withPrice = items.filter((c) => c.sale_price).length

  return (
    <>
      <PageHeader
        eyebrow="Productos · Candidatos"
        title="Qué evaluamos traer"
        subtitle="Lista compartida entre los dos usuarios. El precio de venta lo toma de Mercado Libre cuando lo informa; si no, cargalo a mano."
      />
      <div className="stack">
        {list.isLoading && <Spinner />}
        <ErrorBox error={list.error ?? update.error ?? remove.error} />

        {list.data && items.length === 0 && (
          <div className="card empty">
            Todavía no hay candidatos. En <Link to="/" style={{ color: 'var(--rocket-data)' }}>Lo más pedido</Link> o en una ficha tocá <b>☆ Candidato</b>.
          </div>
        )}

        {items.length > 0 && (
          <>
            <div className="kpis">
              <Kpi label="Candidatos" value={items.length} sub="productos marcados" />
              <Kpi label="Para traer" value={count('traer')} sub="decididos" tone={count('traer') ? 'good' : undefined} />
              <Kpi label="Comparando" value={count('comparando')} sub="en evaluación" />
              <Kpi label="Con precio de venta" value={withPrice} sub={`de ${items.length} · ML o manual`} tone={withPrice < items.length ? 'warn' : undefined} />
            </div>

            <div className="seg" role="tablist" aria-label="Estado">
              {(['todos', ...STATUSES] as const).map((s) => (
                <button key={s} role="tab" aria-selected={filter === s} className={`seg-btn${filter === s ? ' on' : ''}`} onClick={() => setFilter(s)}>
                  {s === 'todos' ? 'Todos' : STATUS_LABEL[s]} <span className="seg-n">{s === 'todos' ? items.length : count(s)}</span>
                </button>
              ))}
            </div>

            <div className="table-card">
              <table className="table candidates-table">
                <thead><tr>
                  <th scope="col">Producto</th>
                  <th scope="col">Estado</th>
                  <th scope="col" className="num">Precio de venta</th>
                  <th scope="col">Nota</th>
                  <th scope="col">Última edición</th>
                  <th scope="col"><span className="sr-only">Acciones</span></th>
                </tr></thead>
                <tbody>
                  {shown.map((c) => <CandidateRow key={c.id} c={c} />)}
                </tbody>
              </table>
              {shown.length === 0 && <div className="empty">No hay candidatos con ese estado.</div>}
            </div>
          </>
        )}
      </div>
    </>
  )
}

function Kpi({ label, value, sub, tone }: { label: string; value: number; sub: string; tone?: 'warn' | 'good' }) {
  return (
    <div className="kpi">
      <div className="label">{label}</div>
      <div className={`value${tone ? ` ${tone}` : ''}`}>{value}</div>
      <div className="sub">{sub}</div>
    </div>
  )
}

function CandidateRow({ c }: { c: Candidate }) {
  const { update, remove } = useCandidateActions()
  const compare = useCompare()
  const inCompare = compare.some((x) => x.product.id === c.product.id)
  const [note, setNote] = useState(c.note)
  const [price, setPrice] = useState(c.sale_price_source === 'manual' ? Number(c.sale_price).toString() : '')
  const p = c.product
  const pic = p.pictures[0]
  const fromMl = c.sale_price_source === 'mercadolibre'
  const save = (data: Parameters<typeof update.mutate>[0]['data']) => update.mutate({ id: c.id, data })

  const savePrice = () => {
    const clean = price.replace(/\./g, '').replace(',', '.').trim()
    if (clean === '') return c.sale_price_source === 'manual' && save({ clear_sale_price: true })
    const n = Number(clean)
    if (!Number.isFinite(n) || n < 0) return setPrice('')
    if (n !== Number(c.sale_price)) save({ sale_price: n.toFixed(2) })
  }
  const askRemove = () => {
    if (window.confirm(`¿Quitar «${p.name}» de candidatos? Se borran estado, nota y precio.`)) remove.mutate(c.id)
  }

  return (
    <tr>
      <th scope="row">
        <div className="prod-cell">
          {pic ? <img className="thumb" src={pic} alt="" loading="lazy" /> : <div className="thumb" />}
          <div>
            <Link className="prod-name" to={`/catalogo/${p.id}`}>{p.name}</Link>
            <div className="cell-sub">{c.term ? <>«{c.term}» · {c.term_position}.º más buscado</> : p.brand ?? p.id}</div>
            {c.match_warning && <div className="warn-line">Dudoso: {c.match_warning}</div>}
          </div>
        </div>
      </th>
      <td>
        <select className={`select status-${c.status}`} value={c.status} aria-label="Estado"
          onChange={(e) => save({ status: e.target.value as CandidateStatus })}>
          {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
      </td>
      <td className="num">
        {fromMl ? (
          <>{formatMoney(c.sale_price, c.sale_currency)}<div className="cell-sub">Mercado Libre</div></>
        ) : (
          <>
            <input className="input price-input" inputMode="decimal" placeholder="$ a mano" aria-label="Precio de venta en ARS"
              value={price} onChange={(e) => setPrice(e.target.value)} onBlur={savePrice}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
            <div className="cell-sub">{c.sale_price ? 'manual · ARS' : 'ML no lo informa'}</div>
          </>
        )}
      </td>
      <td>
        <input className="input note-input" placeholder="Agregar nota…" aria-label="Nota" maxLength={4000}
          value={note} onChange={(e) => setNote(e.target.value)}
          onBlur={() => note.trim() !== c.note && save({ note })}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
      </td>
      <td className="small">
        {c.updated_by}<div className="cell-sub">{formatDate(c.updated_at)}</div>
      </td>
      <td>
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <button className="btn btn-sm" onClick={() => (inCompare ? compareStore.remove(p.id) : compareStore.add({ product: p, term: c.term ?? undefined, term_position: c.term_position ?? undefined, match_warning: c.match_warning }))}>
            {inCompare ? '✓ Comparar' : '+ Comparar'}
          </button>
          <button className="btn btn-sm" onClick={askRemove} disabled={remove.isPending} aria-label={`Quitar ${p.name}`}>Quitar</button>
        </div>
      </td>
    </tr>
  )
}
