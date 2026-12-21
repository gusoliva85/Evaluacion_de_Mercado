import { Navigate, useSearchParams } from 'react-router-dom'

/** /mas-vendidos[?cat=X] (pantalla vieja, por API) → /[?cat=X] (Lo más pedido de esa categoría) */
export function BestSellersRedirect() {
  const [params] = useSearchParams()
  const cat = params.get('cat')
  return <Navigate to={cat ? `/?cat=${cat}` : '/'} replace />
}
