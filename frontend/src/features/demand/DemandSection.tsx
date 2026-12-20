import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { mlApi, qk } from '@/api/endpoints'
import type { DemandProduct } from '@/api/types'
import { ErrorBox, Spinner } from '@/components/feedback'
import { Icon } from '@/components/Icon'
import { CandidateButton } from '@/components/CandidateButton'
import { KV } from '@/components/Panel'
import { formatMoney } from '@/lib/format'
import { compareStore, useCompare } from '@/lib/compare'
import { demandSignal, keyAttributes } from '@/lib/product'

const AUDIENCES = ['Hombre', 'Mujer', 'Niños', 'Bebés', 'Unisex', 'General'] as const

interface Props {
  /** null = general (todo Argentina) */
  categoryId: string | null
  title: string
  /** Rubro: descargar lo que falte al abrir. General: sólo con el botón. */
  autoFetch?: boolean
}

/** Lo más pedido: términos más buscados → productos de catálogo, en tabla con vista rápida.
 *  Por defecto sólo lee lo guardado (0 llamadas a ML). */
export function DemandSection({ categoryId, title, autoFetch = false }: Props) {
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
  const [selectedId, setSelectedId] = useState<string | null>(null)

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
      `Se van a pedir a Mercado Libre los productos de ${missing} términos (≈${missing + (d?.status === 'pending' ? 1 : 0)} llamadas, ` +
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
  const doubtful = products.filter((p) => p.match_warning).length
  const shown = products.filter((p) => (audience === 'Todos' || p.audience === audience) && !(hideDoubtful && p.match_warning))
  const selected = shown.find((p) => p.product.id === selectedId) ?? shown[0]
  const withPrice = products.filter((p) => p.product.price).length

  return (
    <section className="stack">
      <div className="spread">
        <div className="section-title"><h2>{title}</h2><span className="muted">según lo más buscado · no son ventas</span></div>
        <div className="row">
          {products.length > 0 && (
            <>
              <div className="seg" role="tablist" aria-label="Público">
                {['Todos', ...AUDIENCES].filter((a) => a === 'Todos' || counts[a]).map((a) => (
                  <button key={a} role="tab" aria-selected={audience === a} className={`seg-btn${audience === a ? ' on' : ''}`} onClick={() => setAudience(a)}>
                    {a} <span className="seg-n">{a === 'Todos' ? products.length : counts[a]}</span>
                  </button>
                ))}
              </div>
              {doubtful > 0 && (
                <label className="check"><input type="checkbox" checked={hideDoubtful} onChange={(e) => setHideDoubtful(e.target.checked)} /> Ocultar dudosos</label>
              )}
            </>
          )}
          {incomplete && !autoFetch && (
            <button className="btn btn-primary" onClick={askBuild} disabled={build.isPending}>
              <Icon name="download" size={16} /> {build.isPending ? 'Armando lista…' : `Armar lista (~${missing} llamadas)`}
            </button>
          )}
        </div>
      </div>

      {(demand.isLoading || build.isPending) && <Spinner label={build.isPending ? 'Pidiendo productos a Mercado Libre…' : 'Cargando…'} />}
      <ErrorBox error={demand.error ?? build.error} />
      {d?.status === 'blocked' && <div className="note">Mercado Libre no habilita las tendencias de búsqueda para este rubro.</div>}
      {d && d.status === 'pending' && !build.isPending && (
        <div className="card empty">Todavía no hay productos guardados para esta lista.</div>
      )}

      {d && products.length > 0 && (
        <>
          <div className="kpis">
            <Kpi label="Búsquedas analizadas" value={`${d.terms_ready}`} sub={`de ${d.terms_total} más buscadas`} />
            <Kpi label="Productos de catálogo" value={`${products.length}`} sub="sin repetidos" />
            <Kpi label="Coincidencia dudosa" value={`${doubtful}`} sub="la búsqueda trajo otra cosa" tone={doubtful ? 'warn' : undefined} />
            <Kpi label="Precio de venta" value={withPrice ? `${withPrice}` : '—'} sub={withPrice ? 'productos con precio' : 'ML no lo informa todavía'} tone={withPrice ? undefined : 'off'} />
          </div>

          <div className="board">
            <div className="board-main table-card">
              <table className="table">
                <thead><tr>
                  <th scope="col">#</th>
                  <th scope="col">Producto</th>
                  <th scope="col">Búsqueda que lo trae</th>
                  <th scope="col">Público</th>
                  <th scope="col">Señal de demanda</th>
                </tr></thead>
                <tbody>
                  {shown.map((p) => (
                    <Row key={p.product.id} p={p} total={d.terms_total} selected={p === selected} onSelect={() => setSelectedId(p.product.id)} />
                  ))}
                </tbody>
              </table>
            </div>
            {selected && <QuickView p={selected} />}
          </div>
        </>
      )}
    </section>
  )
}

function Kpi({ label, value, sub, tone }: { label: string; value: string; sub: string; tone?: 'warn' | 'good' | 'off' }) {
  return (
    <div className="kpi">
      <div className="label">{label}</div>
      <div className={`value${tone ? ` ${tone}` : ''}`}>{value}</div>
      <div className="sub">{sub}</div>
    </div>
  )
}

function Row({ p, total, selected, onSelect }: { p: DemandProduct; total: number; selected: boolean; onSelect: () => void }) {
  const navigate = useNavigate()
  const pic = p.product.pictures[0]
  return (
    <tr className={`clickable${selected ? ' sel' : ''}`} onClick={onSelect}
      onDoubleClick={() => navigate(`/catalogo/${p.product.id}`, { state: { item: p } })}>
      <td className="pos-cell">{String(p.term_position).padStart(2, '0')}</td>
      <th scope="row">
        <div className="prod-cell">
          {pic ? <img className="thumb" src={pic} alt="" loading="lazy" /> : <div className="thumb" />}
          <div>
            <button className="link-btn prod-name" onClick={onSelect} aria-pressed={selected}>{p.product.name}</button>
            {p.match_warning && <div className="warn-line">Dudoso: {p.match_warning}</div>}
          </div>
        </div>
      </th>
      <td>{p.term}</td>
      <td>{p.audience}</td>
      <td><div className={`signal${p.match_warning ? ' dim' : ''}`} title={`Término n.º ${p.term_position} de ${total}`}><div style={{ width: `${demandSignal(p.term_position, total)}%` }} /></div></td>
    </tr>
  )
}

function QuickView({ p }: { p: DemandProduct }) {
  const compare = useCompare()
  const inCompare = compare.some((c) => c.product.id === p.product.id)
  const pic = p.product.pictures[0]
  const attrs = keyAttributes(p.product, 6)
  return (
    <aside className="quick" aria-label="Vista rápida">
      <div className="eyebrow-row"><span>Vista rápida</span><span>{p.product.domain_id?.replace(/^MLA-/, '').replace(/_/g, ' ') ?? ''}</span></div>
      <div className="pic">{pic ? <img src={pic} alt={p.product.name} /> : <span className="muted">Sin foto</span>}</div>
      <h3>{p.product.name}</h3>
      {p.match_warning && <div className="warn-line">⚠ {p.match_warning}</div>}
      <div className="quick-actions">
        <Link className="btn btn-primary" to={`/catalogo/${p.product.id}`} state={{ item: p }}>Abrir ficha</Link>
        <button className="btn btn-ghost-dark" onClick={() => (inCompare ? compareStore.remove(p.product.id) : compareStore.add(p))}>
          {inCompare ? '✓ Comparar' : '+ Comparar'}
        </button>
        <CandidateButton className="btn btn-ghost-dark" input={{ product: p.product, term: p.term, term_position: p.term_position, match_warning: p.match_warning }} />
      </div>
      <KV dark rows={[
        { k: 'Búsqueda', v: <>«{p.term}» <small>{p.term_position}.º más buscada</small></> },
        { k: 'Precio en ML', v: p.product.price ? formatMoney(p.product.price, p.product.currency) : <span className="ph">sin dato</span> },
        { k: 'Costo importado', v: <span className="ph">falta AliExpress</span> },
      ]} />
      {attrs.length > 0 && (
        <div className="cells">
          {attrs.map((a) => <div key={a.id}><div className="k">{a.name}</div><div className="v" title={a.value ?? ''}>{a.value}</div></div>)}
        </div>
      )}
    </aside>
  )
}
