import { useState } from 'react'
import { amountText, parseAmount } from '@/lib/margin'

/** Campo numérico que guarda al salir (o con Enter). Acepta "1.234,56". Vacío → null. */
export function NumField({ value, onCommit, label, placeholder, prefix, suffix, className = '' }: {
  value: string | null
  onCommit: (v: string | null) => void
  label: string
  placeholder?: string
  prefix?: string
  suffix?: string
  className?: string
}) {
  const [text, setText] = useState(amountText(value))
  // Si el valor cambia desde afuera (lo editó el otro usuario o volvió del backend), se muestra.
  const [seen, setSeen] = useState(value)
  if (seen !== value) {
    setSeen(value)
    setText(amountText(value))
  }
  const commit = () => {
    const parsed = parseAmount(text)
    if (parsed === undefined) return setText(amountText(value)) // inválido: vuelve al anterior
    const prev = value === null ? null : Number(value).toFixed(2)
    if (parsed !== prev) onCommit(parsed)
  }
  return (
    <span className={`num-field ${className}`}>
      {prefix && <span className="num-affix">{prefix}</span>}
      <input className="input" inputMode="decimal" aria-label={label} placeholder={placeholder} value={text}
        onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
      {suffix && <span className="num-affix">{suffix}</span>}
    </span>
  )
}
