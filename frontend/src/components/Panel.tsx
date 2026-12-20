import type { ReactNode } from 'react'

/** Bloque estándar de contenido: encabezado (título + dato chico + acción) y cuerpo.
 *  Todas las secciones de una ficha usan este componente para verse iguales. */
export function Panel({ title, meta, action, tone, children }: {
  title: string
  meta?: string
  action?: ReactNode
  tone?: 'dark'
  children: ReactNode
}) {
  return (
    <section className={`panel${tone === 'dark' ? ' panel-dark' : ''}`}>
      <header className="panel-head">
        <h2>{title}</h2>
        {meta && <span className="panel-meta">{meta}</span>}
        {action && <span className="panel-action">{action}</span>}
      </header>
      <div className="panel-body">{children}</div>
    </section>
  )
}

/** Filas etiqueta / valor, siempre con la misma alineación. `cols={2}` las reparte en dos columnas. */
export function KV({ rows, cols = 1, dark }: { rows: { k: ReactNode; v: ReactNode }[]; cols?: 1 | 2; dark?: boolean }) {
  return (
    <dl className={`kv${cols === 2 ? ' kv-2' : ''}${dark ? ' kv-dark' : ''}`}>
      {rows.map(({ k, v }, i) => (
        <div key={i} className="kv-row">
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  )
}
