import { useQuery } from '@tanstack/react-query'
import { mlApi, qk } from '@/api/endpoints'
import { ErrorBox } from '@/components/feedback'

interface Props {
  value: string
  onChange: (categoryId: string) => void
  allowEmpty?: boolean
  emptyLabel?: string
}

/** Selector de categoría en dos niveles: raíz + subcategoría opcional. */
export function CategoryPicker({ value, onChange, allowEmpty = false, emptyLabel = 'Todas' }: Props) {
  const roots = useQuery({ queryKey: qk.categories, queryFn: () => mlApi.categories(), staleTime: 60 * 60_000 })
  const detail = useQuery({
    queryKey: qk.category(value),
    queryFn: () => mlApi.category(value),
    enabled: Boolean(value),
    staleTime: 60 * 60_000,
  })

  if (roots.error) return <ErrorBox error={roots.error} />

  const path = detail.data?.path ?? []
  const rootId = path[0]?.id ?? value
  const children = detail.data?.children ?? []
  const parentId = path.length >= 2 ? path[path.length - 2].id : null

  return (
    <div className="row">
      <label className="field">
        Categoría
        <select className="select" value={rootId} onChange={(e) => onChange(e.target.value)} disabled={roots.isLoading}>
          {(allowEmpty || !value) && <option value="">{roots.isLoading ? 'Cargando…' : allowEmpty ? emptyLabel : 'Elegí una categoría'}</option>}
          {roots.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      {value && children.length > 0 && (
        <label className="field">
          Subcategoría
          <select className="select" value="" onChange={(e) => e.target.value && onChange(e.target.value)}>
            <option value="">{path.length > 1 ? path[path.length - 1].name : '(toda la categoría)'}</option>
            {children.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
      )}
      {value && path.length > 1 && (
        <div className="field">
          <span>&nbsp;</span>
          <button className="btn" onClick={() => onChange(parentId ?? '')}>↑ Subir nivel</button>
        </div>
      )}
      {path.length > 1 && <span className="muted small">{path.map((p) => p.name).join(' › ')}</span>}
    </div>
  )
}
