import { Navigate, useParams, useSearchParams } from 'react-router-dom'

/** /rubros/:id (pantalla vieja) → /buscado/:id */
export function RubroRedirect() {
  const { id = '' } = useParams()
  return <Navigate to={`/buscado/${id}`} replace />
}

/** /tendencias[?cat=X] (pantalla vieja) → /buscado[/X] */
export function TrendsRedirect() {
  const [params] = useSearchParams()
  const cat = params.get('cat')
  return <Navigate to={cat ? `/buscado/${cat}` : '/buscado'} replace />
}
