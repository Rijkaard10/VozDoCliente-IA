import Icon from './Icon'
import { sentiments, statuses } from '../services/feedbacks'

const formatDate = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium' })

export function Badge({ item }) {
  const { tone, label } = item ?? { tone: 'muted', label: 'Sem análise' }
  return <span className={`badge ${tone}`}><i aria-hidden="true" /> {label}</span>
}

export default function FeedbackTable({ records, onSelect, label, emptyMessage }) {
  if (!records.length) {
    return <div className="empty-state"><span className="tile coral"><Icon name="message" /></span><p>{emptyMessage}</p></div>
  }

  return (
    <table aria-label={label}>
      <thead><tr><th scope="col">Cliente / feedback</th><th scope="col">Sentimento</th>
        <th scope="col">Status da ação</th><th scope="col">Recebido em</th><th scope="col"><span className="sr-only">Detalhes</span></th></tr></thead>
      <tbody>
        {records.map(record => {
          const client = record.cliente_nome || 'Cliente anônimo'
          const initials = client.split(/\s+/).slice(0, 2).map(part => Array.from(part)[0]).join('').toUpperCase()
          const tone = sentiments[record.sentimento_ia]?.tone || 'muted'
          return (
            <tr key={record.id}>
              <td className="client-cell">
                <div className="client">
                  <span className={`avatar ${tone}`} aria-hidden="true">{initials}</span>
                  <div><strong>{client}</strong><p>{record.texto_original}</p></div>
                </div>
              </td>
              <td><Badge item={sentiments[record.sentimento_ia]} /></td>
              <td><Badge item={statuses[record.status_acao]} /></td>
              <td className="record-date"><time dateTime={record.criado_em}>{formatDate.format(new Date(record.criado_em))}</time></td>
              <td className="record-link"><button className="icon-button" onClick={() => onSelect(record.id)}
                aria-label={`Ver feedback de ${client}`}><Icon name="right" size={18} /></button></td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
