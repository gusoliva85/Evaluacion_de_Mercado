import type { CandidateInput } from '@/api/types'
import { useCandidateActions, useCandidateOf } from '@/lib/candidates'

/** Marca / desmarca un producto como candidato a importar. */
export function CandidateButton({ input, className = 'btn', labels = { off: '☆ Candidato', on: '★ Candidato' }, compact = false }: {
  input: CandidateInput
  className?: string
  labels?: { off: string; on: string }
  /** Botón de sólo ícono (☆/★): agrega un nombre accesible. */
  compact?: boolean
}) {
  const current = useCandidateOf(input.product.id)
  const { add, remove } = useCandidateActions()
  const busy = add.isPending || remove.isPending
  const toggle = () => {
    if (!current) return add.mutate(input)
    const hasWork = current.note || current.status !== 'interesa' || current.sale_price_source === 'manual'
    if (hasWork && !window.confirm('Se borran el estado, la nota y el precio cargado. ¿Quitar de candidatos?')) return
    remove.mutate(current.id)
  }
  return (
    <button
      className={`${className}${current ? ' is-on' : ''}`}
      onClick={toggle}
      disabled={busy}
      aria-pressed={Boolean(current)}
      aria-label={compact ? 'Candidato a importar' : undefined}
      title={current ? 'Quitar de candidatos (se pierden estado y notas)' : 'Guardar como candidato a importar'}
    >
      {current ? labels.on : labels.off}
    </button>
  )
}
