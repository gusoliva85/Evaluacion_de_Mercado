import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { mlApi, qk } from '@/api/endpoints'
import { Icon } from '@/components/Icon'

interface Props {
  /** Texto del botón, p. ej. "Actualizar". */
  label: string
  /** Llamadas a ML que cuesta (aprox.). */
  calls: number
  /** Qué se va a pedir, para la pregunta ("las búsquedas de esta semana y sus productos"). */
  what: string
  onConfirm: () => void
  busy?: boolean
  busyLabel?: string
  icon?: string
  /** Sobre fondo grafito (banda) o claro. */
  dark?: boolean
}

/** Botón que gasta llamadas a ML: antes de hacerlo pregunta, con el costo y lo usado hoy
 *  (ver ESTILO.md › Honestidad: nunca gastar sin avisar). */
export function SpendConfirm({ label, calls, what, onConfirm, busy = false, busyLabel, icon = 'refresh', dark = false }: Props) {
  const [asking, setAsking] = useState(false)
  const usage = useQuery({ queryKey: qk.usage, queryFn: mlApi.usage, enabled: asking })
  const u = usage.data
  if (busy) {
    return <button className={`btn ${dark ? 'btn-ghost-dark' : 'btn-dark'}`} disabled><span className="spinner" style={{ width: 14, height: 14 }} /> {busyLabel ?? 'Pidiendo a Mercado Libre…'}</button>
  }
  if (!asking) {
    return (
      <button className={`btn ${dark ? 'btn-ghost-dark' : 'btn-dark'}`} onClick={() => setAsking(true)}>
        <Icon name={icon} size={16} /> {label} <span className="spend-n">{calls === 1 ? '1 llamada' : `≈${calls} llamadas`}</span>
      </button>
    )
  }
  return (
    <div className={`spend-ask${dark ? ' dark' : ''}`} role="group" aria-label={`Confirmar: ${label}`}>
      <span>
        ¿{label}? Se piden a Mercado Libre {what}: <b>{calls === 1 ? '1 llamada' : `≈${calls} llamadas`}</b>
        {u && u.limit > 0 && <> (hoy llevás {u.used} de {u.limit})</>}.
      </span>
      <span className="row">
        <button className="btn btn-primary btn-sm" onClick={() => { setAsking(false); onConfirm() }}>Sí, {label.toLowerCase()}</button>
        <button className={`btn btn-sm ${dark ? 'btn-ghost-dark' : ''}`} onClick={() => setAsking(false)}>Cancelar</button>
      </span>
    </div>
  )
}
