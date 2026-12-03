import { useState } from 'react'
import Icon from '../components/Icon'
import FeedbackTable from '../components/FeedbackTable'
import { sentiments, statuses } from '../services/feedbacks'

const pageSize = 8

function searchText(value) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR')
}

export default function History({ records, onSelect }) {
  const [query, setQuery] = useState('')
  const [sentiment, setSentiment] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const term = searchText(query.trim())
  const filtered = records.filter(record =>
    (!sentiment || sentiment === (record.sentimento_ia ?? 'SEM_ANALISE')) &&
    (!status || status === record.status_acao) &&
    (!term || searchText(`${record.cliente_nome || 'Cliente anônimo'} ${record.texto_original}`).includes(term)),
  )
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const currentPage = Math.min(page, pages)
  const start = (currentPage - 1) * pageSize
  const end = Math.min(start + pageSize, filtered.length)
  const activeFilters = query || sentiment || status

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
            <input type="search" placeholder="Buscar por cliente ou mensagem…" value={query}
              onChange={event => { setQuery(event.target.value); setPage(1) }} />
          </label>
          <select aria-label="Filtrar por sentimento" value={sentiment} onChange={event => { setSentiment(event.target.value); setPage(1) }}>
            <option value="">Todos os sentimentos</option>
            {Object.entries(sentiments).map(([key, item]) => <option key={key} value={key}>{item.label}</option>)}
            <option value="SEM_ANALISE">Sem análise</option>
          </select>
          <select aria-label="Filtrar por status" value={status} onChange={event => { setStatus(event.target.value); setPage(1) }}>
            <option value="">Todos os status</option>
            {Object.entries(statuses).map(([key, item]) => <option key={key} value={key}>{item.label}</option>)}
          </select>
          {activeFilters && (
            <button className="button secondary" onClick={() => { setQuery(''); setSentiment(''); setStatus(''); setPage(1) }}>Limpar</button>
          )}
        </div>
        <FeedbackTable records={filtered.slice(start, end)} onSelect={onSelect} label="Histórico de feedbacks"
          emptyMessage={activeFilters ? 'Nenhum feedback corresponde aos filtros.' : 'Ainda não há feedbacks registrados.'} />
        <div className="pagination">
          <span role="status">{filtered.length ? `${start + 1}–${end} de ${filtered.length} feedbacks` : '0 feedbacks'}</span>
          <div className="button-row">
            <button className="icon-button" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}
              aria-label="Página anterior"><Icon name="left" size={18} /></button>
            <span>{currentPage} / {pages}</span>
            <button className="icon-button" disabled={currentPage === pages} onClick={() => setPage(currentPage + 1)}
              aria-label="Próxima página"><Icon name="right" size={18} /></button>
          </div>
        </div>
      </section>
    </>
  )
}
