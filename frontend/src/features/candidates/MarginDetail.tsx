import type { ReactNode } from 'react'
import type { Candidate, CandidatePatch } from '@/api/types'
import { NumField } from '@/components/NumField'
import { formatMoney } from '@/lib/format'
import { formatPct, marginTone } from '@/lib/margin'

/** Costos de un candidato (editables) y desglose del margen por unidad. */
export function MarginDetail({ c, onSave, salePriceEditor }: {
  c: Candidate
  onSave: (d: CandidatePatch) => void
  /** Campo del precio de venta (lo maneja quien lo usa: puede venir de ML). */
  salePriceEditor?: ReactNode
}) {
  const m = c.margin
  const minus = (v: string | null) => (v === null ? '—' : `− ${formatMoney(v)}`)
  const tone = marginTone(m)
  return (
    <div className="margin-detail">
      <div className="margin-inputs">
        {salePriceEditor && <label><span>Precio de venta en ML</span>{salePriceEditor}</label>}
        <label>
          <span>Precio del proveedor</span>
          <NumField label="Precio del proveedor en USD" prefix="USD" placeholder="a mano" value={c.supplier_price_usd}
            onCommit={(v) => onSave({ supplier_price_usd: v })} className={c.supplier_price_usd ? '' : 'needs'} />
        </label>
        <label>
          <span>Flete internacional</span>
          <NumField label="Flete internacional en USD" prefix="USD" placeholder="0" value={c.supplier_shipping_usd}
            onCommit={(v) => onSave({ supplier_shipping_usd: v })} />
        </label>
        <label>
          <span>Envío que pagás en ML</span>
          <NumField label="Envío a cargo del vendedor en pesos" prefix="$" placeholder="0" value={c.ml_shipping_ars}
            onCommit={(v) => onSave({ ml_shipping_ars: v })} />
        </label>
        <label>
          <span>Comisión de ML</span>
          <NumField label="Comisión de ML para este producto en %" suffix="%" placeholder={`${Number(m.ml_fee_pct)} (general)`}
            value={c.ml_fee_pct} onCommit={(v) => onSave({ ml_fee_pct: v })} />
        </label>
        <label>
          <span>Impuestos</span>
          <NumField label="Impuestos de importación para este producto en %" suffix="%" placeholder={`${Number(m.import_tax_pct)} (general)`}
            value={c.import_tax_pct} onCommit={(v) => onSave({ import_tax_pct: v })} />
        </label>
      </div>

      <dl className="margin-break">
        <div><dt>Precio de venta</dt><dd>{formatMoney(m.sale_price)}</dd></div>
        <div><dt>Comisión ML ({formatPct(m.ml_fee_pct)})</dt><dd>{minus(m.ml_fee)}</dd></div>
        <div><dt>Costo fijo ML</dt><dd>{minus(m.ml_fixed_fee)}</dd></div>
        <div><dt>Envío</dt><dd>{minus(m.ml_shipping)}</dd></div>
        <div><dt>Producto + flete{m.fx_ars_per_usd ? ` × $ ${Number(m.fx_ars_per_usd).toLocaleString('es-AR')}` : ''}</dt><dd>{minus(m.supplier_cost)}</dd></div>
        <div><dt>Impuestos ({formatPct(m.import_tax_pct)})</dt><dd>{minus(m.import_taxes)}</dd></div>
        <div className={`total tone-${tone}`}><dt>Ganancia por unidad</dt><dd>{formatMoney(m.profit)}</dd></div>
        <div className={`tone-${tone}`}><dt>Margen sobre el precio</dt><dd>{formatPct(m.margin_pct)}</dd></div>
        <div><dt>Retorno sobre lo invertido</dt><dd>{formatPct(m.roi_pct)}</dd></div>
        <div><dt>Precio mínimo para no perder</dt><dd>{formatMoney(m.breakeven_price)}</dd></div>
      </dl>
      {!m.complete && <p className="warn-line">Falta: {m.missing.join(', ')}.</p>}
    </div>
  )
}
