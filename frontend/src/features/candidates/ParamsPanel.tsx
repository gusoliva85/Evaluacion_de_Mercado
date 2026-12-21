import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { candidatesApi, qk } from '@/api/endpoints'
import type { BusinessParamsPatch } from '@/api/types'
import { ErrorBox } from '@/components/feedback'
import { NumField } from '@/components/NumField'
import { formatDate } from '@/lib/format'

/** Valores generales de la calculadora de margen, compartidos por los dos usuarios.
 *  Cada candidato puede pisar la comisión y los impuestos. */
export function ParamsPanel() {
  const qc = useQueryClient()
  const params = useQuery({ queryKey: qk.params, queryFn: candidatesApi.params })
  const save = useMutation({
    mutationFn: (d: BusinessParamsPatch) => candidatesApi.updateParams(d),
    onSuccess: (p) => {
      qc.setQueryData(qk.params, p)
      qc.invalidateQueries({ queryKey: qk.candidates }) // el margen de todos cambia
    },
  })
  const p = params.data
  if (!p) return <ErrorBox error={params.error} />
  return (
    <section className="card params-panel" aria-labelledby="params-title">
      <div className="spread">
        <h2 id="params-title">Valores para calcular el margen</h2>
        <span className="muted small">Compartidos · {p.updated_at ? `${p.updated_by}, ${formatDate(p.updated_at)}` : 'sin editar'}</span>
      </div>
      <div className="params-grid">
        <label>
          <span>Dólar</span>
          <NumField label="Dólar en pesos" prefix="$" placeholder="cargalo" value={p.fx_ars_per_usd}
            onCommit={(v) => save.mutate({ fx_ars_per_usd: v })} className={p.fx_ars_per_usd ? '' : 'needs'} />
          <small>pesos por USD · a mano</small>
        </label>
        <label>
          <span>Comisión de ML</span>
          <NumField label="Comisión de Mercado Libre en %" suffix="%" value={p.ml_fee_pct}
            onCommit={(v) => v !== null && save.mutate({ ml_fee_pct: v })} />
          <small>% del precio · depende de la categoría y del tipo de publicación</small>
        </label>
        <label>
          <span>Costo fijo de ML</span>
          <NumField label="Costo fijo por venta en pesos" prefix="$" value={p.ml_fixed_fee_ars}
            onCommit={(v) => v !== null && save.mutate({ ml_fixed_fee_ars: v })} />
          <small>por unidad · ML lo cobra en productos baratos</small>
        </label>
        <label>
          <span>Impuestos de importación</span>
          <NumField label="Impuestos de importación en %" suffix="%" value={p.import_tax_pct}
            onCommit={(v) => v !== null && save.mutate({ import_tax_pct: v })} />
          <small>% sobre producto + flete · <b>estimado</b>: confirmalo con tu courier o despachante</small>
        </label>
      </div>
      <ErrorBox error={save.error} />
    </section>
  )
}
