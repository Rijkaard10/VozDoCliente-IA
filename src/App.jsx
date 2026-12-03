import { useEffect, useState } from 'react'
import Brand from './components/Brand'
import FeedbackDetail from './components/FeedbackDetail'
import Icon from './components/Icon'
import Dashboard from './pages/Dashboard'
import FeedbackForm from './pages/FeedbackForm'
import History from './pages/History'
import ManagerAccess from './pages/ManagerAccess'
import { deleteFeedback, listFeedbacks, updateFeedbackStatus } from './services/feedbacks'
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

function loadFeedbacks() {
  try {
    return { records: listFeedbacks(), error: '' }
  } catch {
    return { records: [], error: 'Não foi possível carregar os feedbacks deste navegador.' }
  }
}

function Manager({ page }) {
  const [{ records, error }, setSnapshot] = useState(loadFeedbacks)
  const [selectedId, setSelectedId] = useState(null)

  function setRecords(updated) {
    setSnapshot({ records: updated, error: '' })
  }

  function refresh() {
    setSnapshot(loadFeedbacks())
  }

  useEffect(() => {
    window.addEventListener('storage', refresh)
    return () => window.removeEventListener('storage', refresh)
  }, [])

  const selected = records.find(record => record.id === selectedId)
  const activePage = page === '/historico' ? <History records={records} onSelect={setSelectedId} /> :
    <Dashboard records={records} onSelect={setSelectedId} />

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
          <a className="profile" href="#/gestor" aria-label="Área do gestor, sair do painel">
            <span className="avatar profile-avatar">G</span>
            <span><strong>Área do gestor</strong><small>Acesso de demonstração</small></span>
            <Icon name="logout" size={17} />
          </a>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="breadcrumb"><span>Painel do gestor</span><Icon name="right" size={14} /><strong>{pages[page]}</strong></div>
          <span className="demo-label"><i aria-hidden="true" /> Demonstração</span>
        </header>
        <main className="content" id="conteudo" tabIndex={-1}>
          {error ? (
            <div className="panel load-error"><p role="alert">{error}</p><button className="button secondary" onClick={refresh}>Tentar novamente</button></div>
          ) : activePage}
        </main>
      </div>
      {selected && (
        <FeedbackDetail key={selected.id} record={selected} onClose={() => setSelectedId(null)}
          onSave={(id, status) => setRecords(updateFeedbackStatus(id, status))}
          onDelete={id => { setRecords(deleteFeedback(id)); setSelectedId(null) }} />
      )}
    </div>
  )
}

export default function App() {
  const [page, setPage] = useState(readPage)
  const [demoAccess, setDemoAccess] = useState(() => {
    if (readPage() === '/gestor') return false
    try {
      return sessionStorage.getItem('vozdocliente.demo') !== 'closed'
    } catch {
      return true
    }
  })

  useEffect(() => {
    function navigate() {
      const nextPage = readPage()
      if (nextPage === '/gestor') {
        setDemoAccess(false)
        try { sessionStorage.setItem('vozdocliente.demo', 'closed') } catch { /* Keep the current tab state. */ }
      }
      setPage(nextPage)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [])

  useEffect(() => {
    document.title = `${pages[page]} · VozDoCliente IA`
  }, [page])

  const isForm = page === '/enviar'
  const showManager = !isForm && page !== '/gestor' && demoAccess

  function enterDemo() {
    setDemoAccess(true)
    try { sessionStorage.removeItem('vozdocliente.demo') } catch { /* Keep the current tab state. */ }
    if (page === '/gestor') window.location.hash = '/painel'
  }

  return (
    <>
      <a className="skip-link" href="#conteudo" onClick={event => {
        event.preventDefault()
        document.getElementById('conteudo')?.focus()
      }}>Ir para o conteúdo</a>
      {showManager ? <Manager key={page} page={page} /> : (
        <div className="public-layout">
          <header className="public-header">
            <Brand href={isForm ? '#/enviar' : '#/gestor'} />
            <a className="button secondary" href={isForm ? '#/gestor' : '#/enviar'}>
              {isForm ? 'Área do gestor' : 'Formulário público'} <Icon name={isForm ? 'lock' : 'form'} size={16} />
            </a>
          </header>
          <main className="public-content" id="conteudo" tabIndex={-1}>
            {isForm ? <FeedbackForm /> : <ManagerAccess onEnter={enterDemo} />}
          </main>
          <footer className="public-footer">VozDoCliente IA · Projeto acadêmico</footer>
        </div>
      )}
    </>
  )
}
