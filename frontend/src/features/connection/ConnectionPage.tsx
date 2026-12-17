import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { authApi, qk } from '@/api/endpoints'
import { ErrorBox, Notice, Spinner } from '@/components/feedback'
import { PageHeader } from '@/components/PageHeader'
import { formatDate } from '@/lib/format'

export function ConnectionPage() {
  const qc = useQueryClient()
  const [params] = useSearchParams()
  const [pasted, setPasted] = useState('')
  const status = useQuery({ queryKey: qk.authStatus, queryFn: authApi.status })

  const authorize = useMutation({
    mutationFn: authApi.authorize,
    onSuccess: (r) => window.open(r.authorization_url, '_blank', 'noopener'),
  })
  const manual = useMutation({
    mutationFn: authApi.manual,
    onSuccess: () => {
      setPasted('')
      qc.invalidateQueries()
    },
  })
  const disconnect = useMutation({ mutationFn: authApi.disconnect, onSuccess: () => qc.invalidateQueries() })

  const s = status.data
  return (
    <>
      <PageHeader title="Conexión con Mercado Libre" subtitle="Autorización OAuth de sólo lectura. Los tokens quedan cifrados en el backend." />
      <div className="stack">
        {params.get('ok') && <Notice>Cuenta conectada correctamente.</Notice>}
        {params.get('error') && <ErrorBox error={new Error(`La autorización falló (${params.get('error')}).`)} />}
        {status.isLoading && <Spinner />}
        <ErrorBox error={status.error} />

        {s && (
          <div className="card stack">
            <div className="row">
              <span className={`badge ${s.connected ? 'badge-ok' : 'badge-off'}`}><span className="dot" />{s.connected ? 'Conectado' : 'No conectado'}</span>
              {s.connected && <span className="muted">Usuario ML <code>{s.external_user_id}</code> · token vence {formatDate(s.expires_at)} (se renueva solo) · scopes: {s.scope ?? '—'}</span>}
            </div>
            {!s.configured && (
              <Notice>
                Falta configurar <code>ML_CLIENT_ID</code>, <code>ML_CLIENT_SECRET</code> y <code>ML_REDIRECT_URI</code> en <code>backend/.env</code>.
                Ver <code>documentacion/DOCUMENTACION.md</code> §3.
              </Notice>
            )}
            {s.configured && (
              <>
                <ol className="steps">
                  <li>
                    <button className="btn btn-primary" onClick={() => authorize.mutate()} disabled={authorize.isPending}>
                      {s.connected ? 'Reconectar' : 'Conectar'} con Mercado Libre ↗
                    </button>{' '}
                    <span className="muted">Se abre una pestaña; iniciá sesión y aceptá.</span>
                  </li>
                  <li>
                    Si el <code>redirect_uri</code> no apunta a este backend, Mercado Libre te deja en otra página: copiá la URL completa de la barra de direcciones (contiene <code>?code=…&amp;state=…</code>) y pegala acá:
                    <div className="row" style={{ marginTop: 8 }}>
                      <textarea className="textarea" placeholder="https://…?code=TG-…&state=…" value={pasted} onChange={(e) => setPasted(e.target.value)} />
                      <button className="btn btn-primary" disabled={!pasted || manual.isPending} onClick={() => manual.mutate(pasted)}>Confirmar</button>
                    </div>
                  </li>
                </ol>
                <ErrorBox error={authorize.error ?? manual.error} />
              </>
            )}
            {s.connected && (
              <div>
                <button className="btn btn-danger" onClick={() => disconnect.mutate()}>Desconectar</button>
              </div>
            )}
          </div>
        )}
      </div>
    </>
  )
}
