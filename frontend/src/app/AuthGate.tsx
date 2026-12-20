import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, type ReactNode } from 'react'
import { SESSION_EXPIRED_EVENT } from '@/api/client'
import { qk, sessionApi } from '@/api/endpoints'
import { ErrorBox, Spinner } from '@/components/feedback'
import { LoginPage } from '@/features/session/LoginPage'

/** Muestra el login si la plataforma lo exige y no hay sesión. En desarrollo (sin usuarios
 *  configurados) deja pasar directo. */
export function AuthGate({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const session = useQuery({ queryKey: qk.session, queryFn: sessionApi.current, staleTime: Infinity })

  useEffect(() => {
    const onExpired = () => {
      qc.setQueryData(qk.session, (s: typeof session.data) => s && { ...s, authenticated: false, username: null })
    }
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired)
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired)
  }, [qc, session.data])

  if (session.isLoading) return <div className="gate-center"><Spinner label="Cargando…" /></div>
  if (session.error) return <div className="gate-center"><ErrorBox error={session.error} /></div>
  if (session.data?.auth_required && !session.data.authenticated) return <LoginPage />
  return <>{children}</>
}
