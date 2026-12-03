import { useEffect, useState } from 'react'
import Icon from '../components/Icon'
import FeedbackTable from '../components/FeedbackTable'
import { sentiments, statuses } from '../services/feedbacks'
import useApiQuery from '../services/useApiQuery'

const pageSize = 8

export default function History({ token, revision, onSelect, onUnauthorized, onRetry }) {
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  const [sentiment, setSentiment] = useState('')
  const [status, setStatus] = useState('')
  const [pagination, setPagination] = useState({ revision, page: 1 })
  const currentPage = pagination.revision === revision ? pagination.page : 1
  const params = new URLSearchParams({
    page: currentPage, limit: pageSize, busca: search, sentimento: sentiment, status,
  })
  const feed = useApiQuery('/feedbacks?' + params, token, revision, onUnauthorized)
  const total = feed.data?.total || 0
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const start = (currentPage - 1) * pageSize
  const end = Math.min(start + pageSize, total)
  const activeFilters = query || sentiment || status
  const searching = query.trim() !== search

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(query.trim())
      setPagination({ revision, page: 1 })
    }, 300)
    return () => window.clearTimeout(timer)
  }, [query, revision])

  return (
    <>
      <div className="page-heading">
        <h1>Histórico de feedbacks</h1>
        <p>Consulte as mensagens e atualize o status das ações.</p>
      </div>
      <section className="panel history-panel">
        <div className="filters">
          <label className="search-field">
            <span className="sr-only">Buscar no histórico</span>
            <Icon name="search" size={18} />
            <input type="search" placeholder="Buscar por cliente ou mensagem…" value={query} maxLength={200}
              onChange={event => setQuery(event.target.value)} />
          </label>
          <select aria-label="Filtrar por sentimento" value={sentiment}
            onChange={event => { setSentiment(event.target.value); setPagination({ revision, page: 1 }) }}>
            <option value="">Todos os sentimentos</option>
            {Object.entries(sentiments).map(([key, item]) => <option key={key} value={key}>{item.label}</option>)}
          </select>
          <select aria-label="Filtrar por status" value={status}
            onChange={event => { setStatus(event.target.value); setPagination({ revision, page: 1 }) }}>
            <option value="">Todos os status</option>
            {Object.entries(statuses).map(([key, item]) => <option key={key} value={key}>{item.label}</option>)}
          </select>
          {activeFilters && (
            <button className="button secondary" onClick={() => {
              setQuery('')
              setSearch('')
              setSentiment('')
              setStatus('')
              setPagination({ revision, page: 1 })
            }}>Limpar</button>
          )}
        </div>
        {searching || feed.loading ? <p className="empty-state" role="status">Buscando feedbacks…</p> : feed.error ? (
          <div className="load-error"><p role="alert">{feed.error}</p><button className="button secondary" onClick={onRetry}>Tentar novamente</button></div>
        ) : (
          <>
            <FeedbackTable records={feed.data.items} onSelect={onSelect} label="Histórico de feedbacks"
              emptyMessage={activeFilters ? 'Nenhum feedback corresponde aos filtros.' : 'Nenhum feedback nesta página.'} />
            <div className="pagination">
              <span role="status">{feed.data.items.length ? `${start + 1}–${end} de ${total} feedbacks` : `${total} feedbacks`}</span>
              <div className="button-row">
                <button className="icon-button" disabled={currentPage === 1}
                  onClick={() => setPagination({ revision, page: Math.min(currentPage - 1, pages) })}
                  aria-label="Página anterior"><Icon name="left" size={18} /></button>
                <span>{currentPage} / {pages}</span>
                <button className="icon-button" disabled={currentPage >= pages}
                  onClick={() => setPagination({ revision, page: currentPage + 1 })}
                  aria-label="Próxima página"><Icon name="right" size={18} /></button>
              </div>
            </div>
          </>
        )}
      </section>
    </>
  )
}
