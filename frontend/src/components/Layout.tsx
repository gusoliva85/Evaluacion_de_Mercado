import { useQuery } from '@tanstack/react-query'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { authApi, qk } from '@/api/endpoints'
import { Icon } from '@/components/Icon'

const NAV: { section: string; items: { to: string; label: string; icon: string; end?: boolean; tag?: string }[] }[] = [
  {
    section: 'Foco',
    items: [
      { to: '/', label: 'Lo más vendido', icon: 'flame', end: true },
      { to: '/tendencias', label: 'Lo más buscado', icon: 'trend' },
    ],
  },
  {
    section: 'Explorar',
    items: [
      { to: '/catalogo', label: 'Catálogo', icon: 'box' },
      { to: '/categorias', label: 'Categorías', icon: 'layers' },
      { to: '/busqueda', label: 'Búsqueda y precios', icon: 'search', tag: 'sin precios' },
    ],
  },
  {
    section: 'Datos',
    items: [
      { to: '/historico', label: 'Histórico', icon: 'clock' },
      { to: '/datos', label: 'Datos crudos', icon: 'code' },
      { to: '/conexion', label: 'Conexión', icon: 'link' },
    ],
  },
]

export function Layout() {
  const status = useQuery({ queryKey: qk.authStatus, queryFn: authApi.status })
  const location = useLocation()
  const connected = status.data?.connected
  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">EM</div>
          <div className="brand-text">
            Evaluación de Mercado
            <small>Mercado Libre · AR</small>
          </div>
        </div>
        {NAV.map((s) => (
          <div key={s.section}>
            <div className="nav-section">{s.section}</div>
            {s.items.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
                <span className="ico"><Icon name={n.icon} /></span>
                {n.label}
                {n.tag && <span className="nav-tag">{n.tag}</span>}
              </NavLink>
            ))}
          </div>
        ))}
        <div className="sidebar-footer">
          {status.data && (
            <NavLink to="/conexion" className={`badge ${connected ? 'badge-ok' : 'badge-off'}`}>
              <span className="dot" />
              {connected ? 'Mercado Libre conectado' : 'Mercado Libre sin conectar'}
            </NavLink>
          )}
        </div>
      </aside>
      <main className="main">
        {/* key = ruta: cada cambio de página dispara la animación de entrada */}
        <div className="page" key={location.pathname}>
          <Outlet />
        </div>
      </main>
    </div>
  )
}
