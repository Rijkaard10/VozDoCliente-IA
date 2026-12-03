import { useState } from 'react'
import Icon from '../components/Icon'
import { submitFeedback } from '../services/feedbacks'

export default function FeedbackForm() {
  const [name, setName] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  function submit(event) {
    event.preventDefault()
    setError('')
    if (message.trim().length < 10) {
      setError('Escreva pelo menos 10 caracteres no seu feedback.')
      event.currentTarget.elements.texto.focus()
      return
    }
    try {
      submitFeedback({ nome: name, texto: message })
      setSent(true)
    } catch {
      setError('Não foi possível registrar o feedback neste navegador. Tente novamente.')
    }
  }

  if (sent) {
    return (
      <section className="public-card success-card" aria-live="polite">
        <span className="tile green"><Icon name="check" size={25} /></span>
        <h1>Feedback registrado</h1>
        <p>Seu feedback foi salvo neste navegador para a demonstração.</p>
        <button className="button primary" onClick={() => { setName(''); setMessage(''); setSent(false) }}>
          Enviar outro feedback
        </button>
      </section>
    )
  }

  return (
    <section className="public-card">
      <span className="tile coral"><Icon name="message" size={24} /></span>
      <h1>Como foi sua experiência?</h1>
      <p>Conte o que funcionou bem e o que podemos melhorar.</p>
      <form className="feedback-form" onSubmit={submit}>
        <label>Seu nome <span className="optional">(opcional)</span>
          <input name="nome" autoComplete="name" placeholder="Como podemos chamar você?" value={name}
            maxLength={80} onChange={event => setName(event.target.value)} />
        </label>
        <label>Seu feedback
          <textarea name="texto" placeholder="Escreva aqui sua mensagem…" value={message}
            maxLength={2000} rows={6} aria-describedby={error ? 'text-limits form-error' : 'text-limits'}
            onChange={event => { setMessage(event.target.value); setError('') }} />
        </label>
        <div className="form-hint" id="text-limits"><span>Mínimo de 10 caracteres</span><span>{message.length} / 2000</span></div>
        {error && <p id="form-error" className="error-message" role="alert">{error}</p>}
        <button type="submit" className="button primary">Enviar feedback <Icon name="arrow" size={18} /></button>
      </form>
      <p className="public-note"><Icon name="info" size={16} /> Formulário de demonstração. Use dados fictícios.</p>
    </section>
  )
}
