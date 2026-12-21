import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHeader } from '@/components/PageHeader'
import { useCandidates } from '@/lib/candidates'
import { formatPct, marginTone } from '@/lib/margin'
import { compareStore, useCompare, type CompareItem } from '@/lib/compare'
import { formatMoney } from '@/lib/format'
import { visibleAttributes } from '@/lib/product'

interface Row { label: string; values: (string | null)[]; differs: boolean }

/** Comparación lado a lado de los productos elegidos. Usa las fichas guardadas al
 *  agregarlos (0 llamadas a ML). La columna de AliExpress queda reservada. */
export function ComparePage() {
  const items = useCompare()
  const candidates = useCandidates().data ?? []
  const [onlyDiff, setOnlyDiff] = useState(false)
  const [highlight, setHighlight] = useState(true)

  const rows = useMemo<Row[]>(() => {
    // Atributos en el orden en que aparecen, empezando por los que tienen más productos.
    const freq = new Map<string, { name: string; n: number; first: number }>()
    items.forEach((it) => visibleAttributes(it.product).forEach((a, i) => {
      const f = freq.get(a.id)
      if (f) f.n += 1
      else freq.set(a.id, { name: a.name, n: 1, first: i })
    }))
    const ids = [...freq.entries()].sort((a, b) => b[1].n - a[1].n || a[1].first - b[1].first).map(([id]) => id)
    return ids.map((id) => {
      const values = items.map((it) => it.product.attributes.find((a) => a.id === id)?.value ?? null)
      const known = values.filter(Boolean).map((v) => v!.toLowerCase())
      return { label: freq.get(id)!.name, values, differs: new Set(known).size > 1 || known.length < values.length }
    })
  }, [items])

  if (items.length === 0) {
    return (
      <>
        <PageHeader eyebrow="Productos" title="Comparar" />
        <div className="card empty">
          Todavía no elegiste productos. En <Link to="/candidatos" style={{ color: 'var(--rocket-data)' }}>Candidatos</Link> o en una ficha tocá <b>+ Comparar</b> (hasta 4).
        </div>
      </>
    )
  }

  const best = [...items].filter((i) => i.term_position).sort((a, b) => a.term_position! - b.term_position!)[0]
  const topMargin = candidates
    .filter((c) => c.margin.complete && items.some((it) => it.product.id === c.product.id))
    .sort((a, b) => Number(b.margin.margin_pct) - Number(a.margin.margin_pct))[0]
  const richest = [...items].sort((a, b) => visibleAttributes(b.product).length - visibleAttributes(a.product).length)[0]
  const shown = rows.filter((r) => !onlyDiff || r.differs)

  return (
    <>
      <PageHeader
        eyebrow="Productos · Comparar"
        title="¿Cuál conviene traer?"
        actions={
          <>
            <label className="check"><input type="checkbox" checked={highlight} onChange={(e) => setHighlight(e.target.checked)} /> Resaltar diferencias</label>
            <label className="check"><input type="checkbox" checked={onlyDiff} onChange={(e) => setOnlyDiff(e.target.checked)} /> Ocultar iguales</label>
            <button className="btn" onClick={() => compareStore.clear()}>Vaciar</button>
          </>
        }
      />
      <div className="stack">
        <div className="table-card">
          <table className="table compare-table">
            <thead><tr>
              <th scope="col" style={{ width: '20%' }}>Características</th>
              {items.map((it) => <th key={it.product.id} scope="col"><ColHead it={it} /></th>)}
              <th scope="col">
                <div className="col-head"><div className="pic ph">Oferta de AliExpress</div><div>[Mismo modelo afuera]</div><div className="sub">se busca por GTIN o modelo</div></div>
              </th>
            </tr></thead>
            <tbody>
              <tr>
                <th scope="row">Precio de venta</th>
                {items.map((it) => {
                  const manual = candidates.find((c) => c.product.id === it.product.id && c.sale_price_source === 'manual')
                  if (it.product.price) return <td key={it.product.id}>{formatMoney(it.product.price, it.product.currency)}<div className="cell-sub">Mercado Libre</div></td>
                  if (manual?.sale_price) return <td key={it.product.id}>{formatMoney(manual.sale_price, manual.sale_currency)}<div className="cell-sub">cargado por {manual.updated_by}</div></td>
                  return <td key={it.product.id} className="ph">sin dato · cargalo en Candidatos</td>
                })}
                <td className="ph">[USD —]</td>
              </tr>
              <tr>
                <th scope="row">Margen</th>
                {items.map((it) => {
                  const m = candidates.find((c) => c.product.id === it.product.id)?.margin
                  if (!m) return <td key={it.product.id} className="ph">no es candidato</td>
                  if (!m.complete) return <td key={it.product.id} className="ph">falta: {m.missing.join(', ')}</td>
                  return <td key={it.product.id} className={`tone-${marginTone(m)}`}><b>{formatPct(m.margin_pct)}</b><div className="cell-sub">{formatMoney(m.profit)} por unidad</div></td>
                })}
                <td className="ph">—</td>
              </tr>
              <tr>
                <th scope="row">Búsqueda</th>
                {items.map((it) => <td key={it.product.id}>{it.term ? <>«{it.term}» · {it.term_position}.º</> : '—'}{it.match_warning && <div className="warn-line">Dudoso: {it.match_warning}</div>}</td>)}
                <td className="ph">—</td>
              </tr>
              <tr>
                <th scope="row">Atributos informados</th>
                {items.map((it) => <td key={it.product.id}>{visibleAttributes(it.product).length}</td>)}
                <td className="ph">—</td>
              </tr>
              {shown.map((r) => (
                <tr key={r.label}>
                  <th scope="row">{r.label}</th>
                  {r.values.map((v, i) => <td key={items[i].product.id} className={highlight && r.differs ? 'diff' : ''}>{v ?? <span className="muted">—</span>}</td>)}
                  <td className="ph">[—]</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <section className="kpis">
          <div className="kpi"><div className="label">Más buscado</div><div className="value" style={{ fontSize: 20 }}>{best ? short(best) : '—'}</div><div className="sub">{best ? `«${best.term}» · puesto ${best.term_position}` : 'sin datos de búsqueda'}</div></div>
          <div className="kpi"><div className="label">Ficha más completa</div><div className="value good" style={{ fontSize: 20 }}>{short(richest)}</div><div className="sub">{visibleAttributes(richest.product).length} atributos informados</div></div>
          <div className="kpi"><div className="label">Mayor margen</div>
            {topMargin
              ? <><div className={`value tone-${marginTone(topMargin.margin)}`} style={{ fontSize: 20 }}>{formatPct(topMargin.margin.margin_pct)}</div><div className="sub">{topMargin.product.name}</div></>
              : <><div className="value off" style={{ fontSize: 20 }}>— %</div><div className="sub">cargá precio y costo en Candidatos</div></>}
          </div>
        </section>
      </div>
    </>
  )
}

const short = (it: CompareItem) => it.product.brand ?? it.product.name.split(' ').slice(0, 3).join(' ')

function ColHead({ it }: { it: CompareItem }) {
  const p = it.product
  return (
    <div className="col-head">
      <div className="pic">{p.pictures[0] ? <img src={p.pictures[0]} alt={p.name} /> : <span className="muted">Sin foto</span>}</div>
      <Link to={`/catalogo/${p.id}`} className="prod-name" style={{ fontWeight: 600 }}>{p.name}</Link>
      <button className="btn btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => compareStore.remove(p.id)}>Quitar</button>
    </div>
  )
}
