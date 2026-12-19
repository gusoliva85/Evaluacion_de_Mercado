import { useQuery } from '@tanstack/react-query'
import { NavLink, Outlet } from 'react-router-dom'
import { authApi, qk } from '@/api/endpoints'

const NAV = [
  { to: '/tendencias', label: 'Tendencias' },
  { to: '/catalogo', label: 'Catálogo' },
  { to: '/categorias', label: 'Categorías' },
  { to: '/mas-vendidos', label: 'Más vendidos' },
  { to: '/busqueda', label: 'Búsqueda y precios' },
  { to: '/historico', label: 'Histórico' },
  { to: '/datos', label: 'Datos crudos' },
  { to: '/conexion', label: 'Conexión' },
]

export function Layout() {
  const status = useQuery({ queryKey: qk.authStatus, queryFn: authApi.status })
  const connected = status.data?.connected
  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">
          Evaluación de Mercado
          <small>Mercado Libre Argentina</small>
        </div>
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
            {n.label}
          </NavLink>
        ))}
        <div className="sidebar-footer">
          {status.data && (
            <NavLink to="/conexion" className={`badge ${connected ? 'badge-ok' : 'badge-off'}`}>
              <span className="dot" />
              {connected ? 'ML conectado' : 'ML sin conectar'}
            </NavLink>
          )}
        </div>
      </aside>
      <main className="main">
        <Outlet />
      </main>
    </div>
  )
}
