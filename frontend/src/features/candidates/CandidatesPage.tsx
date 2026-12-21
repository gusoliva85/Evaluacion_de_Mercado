import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { Candidate, CandidateStatus } from '@/api/types'
import { ErrorBox, Spinner } from '@/components/feedback'
import { PageHeader } from '@/components/PageHeader'
import { STATUS_LABEL, useCandidateActions, useCandidates } from '@/lib/candidates'
import { compareStore, useCompare } from '@/lib/compare'
import { formatDate, formatMoney } from '@/lib/format'
import { formatPct, marginTone } from '@/lib/margin'
import { MarginDetail } from './MarginDetail'
import { ParamsPanel } from './ParamsPanel'

const STATUSES = Object.keys(STATUS_LABEL) as CandidateStatus[]

/** Lista compartida de productos a evaluar. Todo sale de nuestra base: 0 llamadas a ML. */
export function CandidatesPage() {
  const list = useCandidates()
  const { update, remove } = useCandidateActions()
  const [filter, setFilter] = useState<CandidateStatus | 'todos'>('todos')
  const items = list.data ?? []
  const count = (s: CandidateStatus) => items.filter((c) => c.status === s).length
  const shown = items.filter((c) => filter === 'todos' || c.status === filter)
  const withMargin = items.filter((c) => c.margin.complete)
  const best = [...withMargin].sort((a, b) => Number(b.margin.margin_pct) - Number(a.margin.margin_pct))[0]

  return (
    <>
      <PageHeader
        eyebrow="Negocio · Candidatos y margen"
        title="Qué evaluamos traer"
        subtitle="Lista compartida entre los dos usuarios. Cargá precio de venta en ML y costo del proveedor: la app calcula cuánto ganás por unidad."
      />
      <div className="stack">
        <ParamsPanel />
        {list.isLoading && <Spinner />}
        <ErrorBox error={list.error ?? update.error ?? remove.error} />

        {list.data && items.length === 0 && (
          <div className="card empty">
            Todavía no hay candidatos. En <Link to="/buscado" style={{ color: 'var(--rocket-data)' }}>Lo más buscado</Link> o en una ficha tocá <b>☆ Candidato</b>.
          </div>
        )}

        {items.length > 0 && (
          <>
            <div className="kpis">
              <Kpi label="Candidatos" value={items.length} sub="productos marcados" />
              <Kpi label="Para traer" value={count('traer')} sub="decididos" tone={count('traer') ? 'good' : undefined} />
              <Kpi label="Con margen calculado" value={withMargin.length} sub={withMargin.length < items.length ? `de ${items.length} · al resto le falta precio o costo` : `de ${items.length} · todos completos`} tone={withMargin.length < items.length ? 'warn' : undefined} />
              <div className="kpi">
                <div className="label">Mejor margen</div>
                <div className={`value ${best ? `tone-${marginTone(best.margin)}` : 'off'}`}>{best ? formatPct(best.margin.margin_pct) : '— %'}</div>
                <div className="sub">{best ? best.product.name : 'cargá precio y costo'}</div>
              </div>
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
                  <th scope="col" className="num">Margen</th>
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
  const [open, setOpen] = useState(false)
  const m = c.margin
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
    <>
    <tr className={open ? 'is-open' : ''}>
      <th scope="row">
        <div className="prod-cell">
          {pic ? <img className="thumb" src={pic} alt="" loading="lazy" /> : <div className="thumb" />}
          <div>
            {p.source === 'relevamiento'
              ? (p.permalink ? <a className="prod-name" href={p.permalink} target="_blank" rel="noreferrer">{p.name} ↗</a> : <span className="prod-name">{p.name}</span>)
              : <Link className="prod-name" to={`/catalogo/${p.id}`}>{p.name}</Link>}
            <div className="cell-sub">{p.source === 'relevamiento' ? 'de Más vendidos (cargado a mano)' : c.term ? <>«{c.term}» · {c.term_position}.º más buscado</> : p.brand ?? p.id}</div>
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
      <td className="num">
        <button className={`margin-cell tone-${marginTone(m)}`} onClick={() => setOpen((o) => !o)} aria-expanded={open}
          title={m.complete ? 'Ver el desglose' : `Falta: ${m.missing.join(', ')}`}>
          <b>{m.complete ? formatPct(m.margin_pct) : 'Cargar costos'}</b>
          <span className="cell-sub">{m.complete ? `${formatMoney(m.profit)} por unidad` : `falta ${m.missing.length} dato${m.missing.length > 1 ? 's' : ''}`} {open ? '▴' : '▾'}</span>
        </button>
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
    {open && (
      <tr className="margin-row">
        <td colSpan={7}><MarginDetail c={c} onSave={save} /></td>
      </tr>
    )}
    </>
  )
}
