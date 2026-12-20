import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { forgetDataExceptSession, qk, sessionApi } from '@/api/endpoints'
import { ErrorBox } from '@/components/feedback'
import { Icon } from '@/components/Icon'

export function LoginPage() {
  const qc = useQueryClient()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const login = useMutation({
    mutationFn: () => sessionApi.login(username, password),
    onSuccess: (s) => {
      // Empezar limpio: nada de datos de otra sesión en memoria.
      forgetDataExceptSession(qc)
      qc.setQueryData(qk.session, s)
    },
  })

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (username && password) login.mutate()
  }

  return (
    <div className="login-wrap">
      <form className="login-card hero" onSubmit={submit}>
        <div className="brand-mark">EM</div>
        <div>
          <div className="login-eyebrow">Evaluación de Mercado</div>
          <h1>Ingresá a la <em>plataforma</em></h1>
          <p>Acceso privado. Los datos de Mercado Libre y la conexión de la cuenta sólo se ven con sesión iniciada.</p>
        </div>
        <label className="login-field">
          <span>Usuario</span>
          <input className="input" autoComplete="username" autoFocus value={username} onChange={(e) => setUsername(e.target.value)} />
        </label>
        <label className="login-field">
          <span>Contraseña</span>
          <input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <ErrorBox error={login.error} />
        <button className="btn btn-primary" type="submit" disabled={login.isPending || !username || !password}>
          <Icon name="lock" size={16} /> {login.isPending ? 'Ingresando…' : 'Ingresar'}
        </button>
      </form>
    </div>
  )
}
