import { Navigate, useSearchParams } from 'react-router-dom'

/** /mas-vendidos[?cat=X] (pantalla vieja, por API) → /[?cat=X] (más vendidos cargados a mano) */
export function BestSellersRedirect() {
  const [params] = useSearchParams()
  const cat = params.get('cat')
  return <Navigate to={cat ? `/?cat=${cat}` : '/'} replace />
}
