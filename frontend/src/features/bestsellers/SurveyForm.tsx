import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { qk, rankingsApi } from '@/api/endpoints'
import type { SurveyEntryInput } from '@/api/types'
import { ErrorBox } from '@/components/feedback'
import { NumField } from '@/components/NumField'
import { mlBestSellersUrl, parseLines } from '@/lib/survey'

const EMPTY: SurveyEntryInput = { title: '', url: null, price: null, sold_approx: null }

/** Carga de un relevamiento: pegar una línea por producto (o completar fila por fila),
 *  revisar y guardar. El orden es el puesto. */
export function SurveyForm({ categoryId, categoryName, onDone }: { categoryId: string; categoryName: string; onDone: () => void }) {
  const qc = useQueryClient()
  const [text, setText] = useState('')
  const [rows, setRows] = useState<SurveyEntryInput[]>([])
  const save = useMutation({
    mutationFn: () => rankingsApi.add({ category_id: categoryId, category_name: categoryName, entries: rows.filter((r) => r.title.trim().length >= 2) }),
    onSuccess: (data) => {
      qc.setQueryData(qk.ranking(categoryId), data)
      qc.invalidateQueries({ queryKey: qk.rankings })
      onDone()
    },
  })
  const set = (i: number, patch: Partial<SurveyEntryInput>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  const move = (i: number, d: -1 | 1) => setRows((rs) => {
    const j = i + d
    if (j < 0 || j >= rs.length) return rs
    const next = [...rs]
    ;[next[i], next[j]] = [next[j], next[i]]
    return next
  })
  const valid = rows.filter((r) => r.title.trim().length >= 2).length

  return (
    <section className="lb-panel survey-form" aria-labelledby="survey-form-title">
      <div className="spread">
        <h3 id="survey-form-title">Nuevo relevamiento · {categoryName}</h3>
        <a className="panel-link" href={mlBestSellersUrl(categoryId)} target="_blank" rel="noreferrer">Abrir Más vendidos en ML ↗</a>
      </div>
      <ol className="steps small">
        <li>Abrí la página de Más vendidos de ML (enlace de arriba) en tu navegador.</li>
        <li>Pegá abajo <b>una línea por producto</b>, en el orden del ranking: título y, si querés, precio (<code>$ 12.345</code>), ventas (<code>+1000 vendidos</code>) y enlace. Separá con <code>|</code> o tab.</li>
        <li>Revisá las filas y guardá. También podés cargarlas una por una.</li>
      </ol>
      <textarea className="textarea" rows={5} value={text} onChange={(e) => setText(e.target.value)} aria-label="Productos pegados, uno por línea"
        placeholder={'Samsung Galaxy A15 128gb | $ 289.999 | +5mil vendidos | https://www.mercadolibre.com.ar/...\nMotorola Moto G24 | $ 199.999 | +1000 vendidos'} />
      <div className="row">
        <button className="btn" onClick={() => { setRows((rs) => [...rs, ...parseLines(text)]); setText('') }} disabled={!text.trim()}>Pasar a filas</button>
        <button className="btn" onClick={() => setRows((rs) => [...rs, { ...EMPTY }])}>+ Fila vacía</button>
      </div>

      {rows.length > 0 && (
        <div className="table-card">
          <table className="table survey-rows">
            <thead><tr>
              <th scope="col" className="num">Puesto</th><th scope="col">Producto</th><th scope="col" className="num">Precio</th>
              <th scope="col" className="num">Vendidos (aprox.)</th><th scope="col">Enlace</th><th scope="col"><span className="sr-only">Acciones</span></th>
            </tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td className="num bs-mono">{i + 1}</td>
                  <td><input className="input" value={r.title} aria-label={`Título del puesto ${i + 1}`} maxLength={300} onChange={(e) => set(i, { title: e.target.value })} /></td>
                  <td className="num"><NumField label={`Precio del puesto ${i + 1}`} prefix="$" value={r.price ?? null} onCommit={(v) => set(i, { price: v })} /></td>
                  <td className="num"><NumField label={`Ventas aproximadas del puesto ${i + 1}`} prefix="+" value={r.sold_approx === null || r.sold_approx === undefined ? null : String(r.sold_approx)}
                    onCommit={(v) => set(i, { sold_approx: v === null ? null : Math.round(Number(v)) })} /></td>
                  <td><input className="input" value={r.url ?? ''} placeholder="https://…" aria-label={`Enlace del puesto ${i + 1}`} onChange={(e) => set(i, { url: e.target.value || null })} /></td>
                  <td>
                    <div className="row" style={{ flexWrap: 'nowrap' }}>
                      <button className="btn btn-icon" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Subir un puesto">↑</button>
                      <button className="btn btn-icon" onClick={() => move(i, 1)} disabled={i === rows.length - 1} aria-label="Bajar un puesto">↓</button>
                      <button className="btn btn-icon" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))} aria-label="Quitar fila">×</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ErrorBox error={save.error} />
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn" onClick={onDone}>Cancelar</button>
        <button className="btn btn-primary" onClick={() => save.mutate()} disabled={!valid || save.isPending}>
          {save.isPending ? 'Guardando…' : `Guardar relevamiento (${valid} producto${valid === 1 ? '' : 's'})`}
        </button>
      </div>
    </section>
  )
}
