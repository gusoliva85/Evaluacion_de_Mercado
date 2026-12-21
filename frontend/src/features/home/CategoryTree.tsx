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
  title: string
  subtitle?: string
}

/** Árbol de categorías como el menú de ML (ver ESTILO.md › Lo más pedido), en tres bloques
 *  separados: niveles de arriba para subir (‹ Todo Argentina, ‹ …) → la categoría elegida (tarjeta en grafito)
 *  → sus subcategorías (lista con sangría y línea; si es la última del árbol, sus hermanas).
 *  Las categorías salen de la caché (7 días). */
export function CategoryTree({ value, onChange, title, subtitle }: Props) {
  const [filter, setFilter] = useState('')
  const roots = useQuery({ queryKey: qk.categories, queryFn: () => mlApi.categories(), staleTime: DAY })
  const detail = useQuery({ queryKey: qk.category(value ?? ''), queryFn: () => mlApi.category(value!), enabled: Boolean(value), staleTime: DAY })
  const path = detail.data?.path ?? []
  const parentId = detail.data?.parent_id ?? null
  const isLeaf = detail.data !== undefined && detail.data.children.length === 0
  const parent = useQuery({ queryKey: qk.category(parentId ?? ''), queryFn: () => mlApi.category(parentId!), enabled: isLeaf && Boolean(parentId), staleTime: DAY })

  let below: Category[] = []
  let belowTitle = 'Categorías'
  if (!value) below = roots.data ?? []
  else if (detail.data && !isLeaf) { below = detail.data.children; belowTitle = 'Subcategorías' }
  else if (isLeaf) {
    below = (parent.data?.children ?? []).filter((c) => c.id !== value)
    belowTitle = parent.data ? `Otras en ${parent.data.name}` : 'Otras'
  }
  const ancestors = path.slice(0, -1)
  const f = filter.trim().toLowerCase()
  const shown = f ? below.filter((c) => c.name.toLowerCase().includes(f)) : below
  const loading = roots.isLoading || detail.isLoading || parent.isLoading
  const pick = (id: string | null) => { setFilter(''); onChange(id) }

  return (
    <>
      <div className="lb-index-head">
        <h2>{title}</h2>
        {subtitle && <span className="muted small">{subtitle}</span>}
      </div>
      <nav className="lb-index-list tree" aria-label="Categorías">
        {value ? (
          <>
            {/* 1 · Migas para subir de nivel. */}
            <div className="tree-up" aria-label="Subir de nivel">
              {[{ id: null as string | null, name: 'Todo Argentina' }, ...ancestors].map((c, i) => (
                <button key={c.id ?? 'all'} className="lb-item tree-up-item" style={{ paddingLeft: 12 + i * 12 }} onClick={() => pick(c.id)}>
                  <span className="lb-item-name"><span className="tree-up-arrow" aria-hidden="true">‹</span>{c.name}</span>
                </button>
              ))}
            </div>
            {/* 2 · La categoría elegida. */}
            <div className="tree-current" aria-current="page">
              <span className="tree-current-label">{ancestors.length ? 'Subcategoría' : 'Categoría'}</span>
              <span className="tree-current-name">{detail.data?.name ?? '…'}</span>
            </div>
          </>
        ) : (
          <button className="lb-item on" aria-current="page">
            <span className="lb-item-name"><span className="dot" />Todo Argentina</span>
          </button>
        )}

        {/* 3 · Lo que hay debajo (o al lado, si es la última del árbol). */}
        {below.length > 0 && (
          <div className="tree-group">
            <div className="tree-group-head">
              <span>{belowTitle}</span>
              <span className="tree-group-n">{below.length}</span>
            </div>
            {below.length > 8 && (
              <input className="input tree-filter" type="search" placeholder={`Filtrar ${belowTitle.toLowerCase()}…`}
                aria-label={`Filtrar ${belowTitle.toLowerCase()}`} value={filter} onChange={(e) => setFilter(e.target.value)} />
            )}
            <div className="tree-children">
              {shown.map((c) => (
                <button key={c.id} className="lb-item" onClick={() => pick(c.id)}>
                  <span className="lb-item-name">{c.name}</span>
                  <span className="lb-item-n" aria-hidden="true">›</span>
                </button>
              ))}
              {f && shown.length === 0 && <div className="lb-index-note muted small">Ninguna coincide con «{filter}».</div>}
            </div>
          </div>
        )}
        {value && isLeaf && parent.data && below.length === 0 && (
          <div className="lb-index-note muted small">Es la última del árbol: no tiene subcategorías.</div>
        )}
        {loading && <div className="lb-index-note"><Spinner label="Cargando categorías…" /></div>}
        <ErrorBox error={roots.error ?? detail.error} />
      </nav>
    </>
  )
}
