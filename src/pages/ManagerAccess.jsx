import { useState } from 'react'
import Icon from '../components/Icon'
import { api } from '../services/api'

export default function ManagerAccess({ onEnter, sessionExpired }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function submit(event) {
    event.preventDefault()
    if (pending) return
    const fields = new FormData(event.currentTarget)
    setError('')
    setPending(true)
    try {
      const session = await api('/auth/login', { method: 'POST', body: {
        email: fields.get('email'), password: fields.get('password'),
      } })
      onEnter(session)
    } catch (failure) {
      setError(failure.message)
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="public-card">
      <span className="tile coral"><Icon name="lock" size={23} /></span>
      <h1>Área do gestor</h1>
      <p>Entre para consultar os feedbacks e acompanhar as ações.</p>
      {sessionExpired && <p role="status">Sua sessão expirou. Entre novamente.</p>}
      <form className="feedback-form" onSubmit={submit} aria-busy={pending}>
        <label>E-mail
          <input name="email" type="email" autoComplete="username" maxLength={254} required readOnly={pending} />
        </label>
        <label>Senha
          <input name="password" type="password" autoComplete="current-password" maxLength={1024} required readOnly={pending} />
        </label>
        {error && <p className="error-message" role="alert">{error}</p>}
        <button type="submit" className="button primary" disabled={pending}>
          {pending ? 'Entrando…' : 'Entrar'} <Icon name="arrow" size={18} />
        </button>
      </form>
    </section>
  )
}
