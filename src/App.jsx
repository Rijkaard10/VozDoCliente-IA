import { useCallback, useEffect, useState } from 'react'
import Brand from './components/Brand'
import FeedbackDetail from './components/FeedbackDetail'
import Icon from './components/Icon'
import Dashboard from './pages/Dashboard'
import FeedbackForm from './pages/FeedbackForm'
import History from './pages/History'
import ManagerAccess from './pages/ManagerAccess'
import { api, readToken, writeSession } from './services/api'
import useApiQuery from './services/useApiQuery'
import './App.css'

const pages = {
  '/painel': 'Visão geral',
  '/historico': 'Histórico',
  '/enviar': 'Enviar feedback',
  '/gestor': 'Área do gestor',
}

function readPage() {
  const candidate = window.location.hash.slice(1)
  return Object.hasOwn(pages, candidate) ? candidate : '/painel'
}

function Manager({ page, token, onLogout, onUnauthorized }) {
  const [revision, setRevision] = useState(0)
  const [selectedId, setSelectedId] = useState(null)
  const [detailRevision, setDetailRevision] = useState(0)
  const detail = useApiQuery(selectedId ? `/feedbacks/${selectedId}` : null, token, detailRevision, onUnauthorized)
  const View = page === '/historico' ? History : Dashboard

  function select(id) {
    setSelectedId(id)
    setDetailRevision(value => value + 1)
  }

  function refresh() {
    setRevision(value => value + 1)
  }

  async function mutate(path, options) {
    try {
      const result = await api(path, { ...options, token })
      refresh()
      return result
    } catch (error) {
      if (error.status === 401) onUnauthorized()
      throw error
    }
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Brand />
        <nav aria-label="Navegação do gestor">
          <p className="nav-label">GERENCIAMENTO</p>
          <a href="#/painel" aria-current={page === '/painel' ? 'page' : undefined}><Icon name="dashboard" /> Visão geral</a>
          <a href="#/historico" aria-current={page === '/historico' ? 'page' : undefined}><Icon name="message" /> Histórico</a>
          <p className="nav-label nav-section">COLETA</p>
          <a href="#/enviar"><Icon name="form" /> Formulário público <Icon className="nav-external" name="external" size={14} /></a>
        </nav>
        <div className="sidebar-footer">
          <a className="profile" href="#/gestor" onClick={onLogout} aria-label="Sair da área do gestor">
            <span className="avatar profile-avatar">G</span>
            <span><strong>Área do gestor</strong><small>Sair</small></span>
            <Icon name="logout" size={17} />
          </a>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="breadcrumb"><span>Painel do gestor</span><Icon name="right" size={14} /><strong>{pages[page]}</strong></div>
        </header>
        <main className="content" id="conteudo" tabIndex={-1}>
          {detail.loading && <p className="detail-notice" role="status">Carregando detalhes…</p>}
          {detail.error && (
            <div className="panel load-error detail-notice">
              <p role="alert">{detail.error}</p>
              <div className="button-row">
                <button className="button secondary" onClick={() => setSelectedId(null)}>Fechar</button>
                <button className="button secondary" onClick={() => select(selectedId)}>Tentar novamente</button>
              </div>
            </div>
          )}
          <View token={token} revision={revision} onSelect={select} onUnauthorized={onUnauthorized} onRetry={refresh} />
        </main>
      </div>
      {detail.data && (
        <FeedbackDetail key={detail.data.id} record={detail.data} onClose={() => setSelectedId(null)}
          onSave={(id, status) => mutate(`/feedbacks/${id}/status`, { method: 'PATCH', body: { status_acao: status } })}
          onDelete={async id => {
            await mutate(`/feedbacks/${id}`, { method: 'DELETE' })
            setSelectedId(null)
          }} />
      )}
    </div>
  )
}

export default function App() {
  const [page, setPage] = useState(readPage)
  const [token, setToken] = useState(readToken)
  const [sessionExpired, setSessionExpired] = useState(false)

  function logout() {
    setToken(null)
    writeSession(null)
    setSessionExpired(false)
  }

  const invalidateSession = useCallback(() => {
    setToken(null)
    writeSession(null)
    setSessionExpired(true)
  }, [])

  useEffect(() => {
    function navigate() {
      setPage(readPage())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [])

  useEffect(() => {
    const title = page === '/enviar' || token ? pages[page] : pages['/gestor']
    document.title = `${title} · VozDoCliente IA`
  }, [page, token])

  const isForm = page === '/enviar'
  const showManager = !isForm && page !== '/gestor' && token

  function enter(session) {
    writeSession(session)
    setToken(session.token)
    setSessionExpired(false)
    if (readPage() === '/gestor') window.location.hash = '/painel'
  }

  return (
    <>
      <a className="skip-link" href="#conteudo" onClick={event => {
        event.preventDefault()
        document.getElementById('conteudo')?.focus()
      }}>Ir para o conteúdo</a>
      {showManager ? <Manager key={page} page={page} token={token} onLogout={logout} onUnauthorized={invalidateSession} /> : (
        <div className="public-layout">
          <header className="public-header">
            <Brand href={isForm ? '#/enviar' : '#/gestor'} />
            <a className="button secondary" href={isForm ? (token ? '#/painel' : '#/gestor') : '#/enviar'}>
              {isForm ? 'Área do gestor' : 'Formulário público'} <Icon name={isForm ? 'lock' : 'form'} size={16} />
            </a>
          </header>
          <main className="public-content" id="conteudo" tabIndex={-1}>
            {isForm ? <FeedbackForm /> : <ManagerAccess onEnter={enter} sessionExpired={sessionExpired} />}
          </main>
          <footer className="public-footer">VozDoCliente IA · Projeto acadêmico</footer>
        </div>
      )}
    </>
  )
}
