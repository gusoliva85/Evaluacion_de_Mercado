import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router-dom'
import { authApi, forgetDataExceptSession, mlApi, qk, sessionApi } from '@/api/endpoints'
import { Icon } from '@/components/Icon'
import { useCandidates } from '@/lib/candidates'
import { useCompare } from '@/lib/compare'

const NAV: { section: string; items: { to: string; label: string; icon: string; end?: boolean; tag?: string; count?: 'compare' | 'candidates'; also?: string }[] }[] = [
  {
    section: 'Demanda',
    items: [
      { to: '/', label: 'Lo más pedido', icon: 'flame', end: true, also: '/producto/' },
      { to: '/buscado', label: 'Tendencias', icon: 'trend' },
    ],
  },
  {
    section: 'Negocio',
    items: [
      { to: '/candidatos', label: 'Candidatos y margen', icon: 'star', count: 'candidates' },
      { to: '/comparar', label: 'Comparar', icon: 'grid', count: 'compare' },
      { to: '/catalogo', label: 'Catálogo', icon: 'box' },
    ],
  },
  {
    section: 'Datos',
    items: [
      { to: '/categorias', label: 'Categorías', icon: 'search' },
      { to: '/historico', label: 'Histórico', icon: 'clock' },
      { to: '/relevamientos', label: 'Relevamientos a mano', icon: 'download' },
      { to: '/datos', label: 'Datos crudos', icon: 'code' },
      { to: '/conexion', label: 'Conexión', icon: 'link' },
    ],
  },
]

export function Layout() {
  const qc = useQueryClient()
  const location = useLocation()
  const status = useQuery({ queryKey: qk.authStatus, queryFn: authApi.status })
  const session = useQuery({ queryKey: qk.session, queryFn: sessionApi.current, staleTime: Infinity })
  // Se refresca al navegar (cada página puede haber gastado llamadas).
  const usage = useQuery({ queryKey: qk.usage, queryFn: mlApi.usage, staleTime: 0 })
  const logout = useMutation({
    mutationFn: sessionApi.logout,
    onSuccess: (s) => { qc.setQueryData(qk.session, s); forgetDataExceptSession(qc) },
  })
  const u = usage.data
  useEffect(() => { qc.invalidateQueries({ queryKey: qk.usage }) }, [location.pathname, qc])
  const connected = status.data?.connected
  const compareCount = useCompare().length
  const candidateCount = useCandidates().data?.length ?? 0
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
              <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `nav-link${isActive || (n.also && location.pathname.startsWith(n.also)) ? ' active' : ''}`}>
                <span className="ico"><Icon name={n.icon} /></span>
                {n.label}
                {n.tag && <span className="nav-tag">{n.tag}</span>}
                {n.count === 'compare' && compareCount > 0 && <span className="nav-count">{compareCount}</span>}
                {n.count === 'candidates' && candidateCount > 0 && <span className="nav-count">{candidateCount}</span>}
              </NavLink>
            ))}
          </div>
        ))}
        <div className="sidebar-footer">
          {u && (
            <div className="usage" title="Llamadas reales a Mercado Libre hoy (UTC). Lo que sale de la caché no cuenta.">
              <span>Llamadas a ML hoy: <b style={{ color: 'var(--jet-text)' }}>{u.used}</b>{u.limit > 0 && ` / ${u.limit}`}</span>
              {u.limit > 0 && <div className="usage-bar"><div style={{ width: `${Math.min(100, (u.used / u.limit) * 100)}%` }} /></div>}
            </div>
          )}
          {status.data && (
            <NavLink to="/conexion" className={`badge ${connected ? 'badge-ok' : 'badge-off'}`}>
              <span className="dot" />
              {connected ? 'Mercado Libre conectado' : 'Mercado Libre sin conectar'}
            </NavLink>
          )}
          {session.data?.auth_required && (
            <button className="logout" onClick={() => logout.mutate()} disabled={logout.isPending}>
              {session.data.username} · Cerrar sesión
            </button>
          )}
        </div>
      </aside>
      <main className="main">
        {/* key = ruta: cada cambio de página dispara la animación de entrada */}
        <div className="page" key={location.pathname}>
          <Outlet />
          {/* Cada pantalla nueva arranca arriba; al volver atrás recupera la posición. */}
          <ScrollRestoration />
        </div>
      </main>
    </div>
  )
}
