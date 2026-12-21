import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { mlApi, qk } from '@/api/endpoints'
import type { Category } from '@/api/types'
import { ErrorBox, Spinner } from '@/components/feedback'

const DAY = 24 * 60 * 60_000

interface Props {
  /** null = Todo Argentina */
  value: string | null
  onChange: (categoryId: string | null) => void
}

/** Árbol de categorías como el menú de ML (ver ESTILO.md › Lo más pedido): Todo Argentina →
 *  categoría → subcategorías. Muestra el camino hasta la elegida y, debajo, sus subcategorías
 *  (si es la última del árbol, sus hermanas). Las categorías salen de la caché (7 días). */
export function CategoryTree({ value, onChange }: Props) {
  const [filter, setFilter] = useState('')
  const roots = useQuery({ queryKey: qk.categories, queryFn: () => mlApi.categories(), staleTime: DAY })
  const detail = useQuery({ queryKey: qk.category(value ?? ''), queryFn: () => mlApi.category(value!), enabled: Boolean(value), staleTime: DAY })
  const path = detail.data?.path ?? []
  const parentId = detail.data?.parent_id ?? null
  const isLeaf = detail.data !== undefined && detail.data.children.length === 0
  const parent = useQuery({ queryKey: qk.category(parentId ?? ''), queryFn: () => mlApi.category(parentId!), enabled: isLeaf && Boolean(parentId), staleTime: DAY })

  // Debajo del camino: las subcategorías de la elegida, o sus hermanas si no tiene.
  let below: Category[] = []
  let depth = 0
  if (!value) below = roots.data ?? []
  else if (detail.data && !isLeaf) { below = detail.data.children; depth = path.length }
  else if (isLeaf) { below = parent.data?.children ?? []; depth = path.length - 1 }
  const ancestors = isLeaf ? path.slice(0, -1) : path
  const f = filter.trim().toLowerCase()
  const shown = f ? below.filter((c) => c.name.toLowerCase().includes(f)) : below
  const loading = roots.isLoading || detail.isLoading || parent.isLoading

  const pick = (id: string | null) => { setFilter(''); onChange(id) }

  return (
    <>
      <div className="lb-index-head">
        <h2>Lo más pedido</h2>
        <span className="muted small">Elegí una categoría y bajá a sus subcategorías</span>
        <input className="input" type="search" placeholder={value ? 'Filtrar subcategorías…' : 'Filtrar categorías…'}
          aria-label="Filtrar categorías" value={filter} onChange={(e) => setFilter(e.target.value)} />
      </div>
      <nav className="lb-index-list tree" aria-label="Categorías">
        <button className={`lb-item${!value ? ' on' : ''}`} onClick={() => pick(null)} aria-current={!value ? 'page' : undefined}>
          <span className="lb-item-name"><span className="dot" />Todo Argentina</span>
        </button>
        {ancestors.map((c, i) => {
          const on = c.id === value
          return (
            <button key={c.id} className={`lb-item tree-path${on ? ' on' : ''}`} style={{ paddingLeft: 12 + i * 14 }}
              onClick={() => pick(c.id)} aria-current={on ? 'page' : undefined}>
              <span className="lb-item-name"><span className="tree-caret" aria-hidden="true">▾</span>{c.name}</span>
            </button>
          )
        })}
        {value && below.length > 0 && <div className="lb-index-sep" style={{ paddingLeft: 12 + depth * 14 }}>{isLeaf ? 'En la misma categoría' : 'Subcategorías'}</div>}
        {shown.map((c) => {
          const on = c.id === value
          return (
            <button key={c.id} className={`lb-item${on ? ' on' : ''}`} style={{ paddingLeft: 12 + depth * 14 }}
              onClick={() => pick(c.id)} aria-current={on ? 'page' : undefined}>
              <span className="lb-item-name">{c.name}</span>
              {!on && <span className="lb-item-n" aria-hidden="true">›</span>}
            </button>
          )
        })}
        {loading && <div className="lb-index-note"><Spinner label="Cargando categorías…" /></div>}
        {f && shown.length === 0 && <div className="lb-index-note muted small">Ninguna coincide con «{filter}».</div>}
        <ErrorBox error={roots.error ?? detail.error} />
      </nav>
    </>
  )
}
