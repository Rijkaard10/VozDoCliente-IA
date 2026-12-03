import Icon from '../components/Icon'
import FeedbackTable from '../components/FeedbackTable'
import { sentiments, statuses } from '../services/feedbacks'

const numberFormat = new Intl.NumberFormat('pt-BR')
const pendingAnalysis = { label: 'Sem análise', tone: 'muted' }

function SentimentChart({ total, breakdown }) {
  let offset = 0
  const segments = breakdown.filter(item => item.count).map(item => {
    const start = offset
    offset += item.count / total * 100
    return `var(--chart-${item.tone}) ${start}% ${offset}%`
  })
  const background = total ? `conic-gradient(${segments.join(', ')})` : 'var(--line)'

  return (
    <section className="panel chart-panel">
      <h2>Distribuição de sentimentos</h2>
      <p>Classificação das mensagens recebidas</p>
      <div className="chart-content">
        <div className="donut" style={{ background }} aria-hidden="true">
          <div><strong>{numberFormat.format(total)}</strong><span>feedbacks</span></div>
        </div>
        <ul className="legend">
          {breakdown.map(({ label, tone, count }) => (
            <li key={label}>
              <span><i className={tone} aria-hidden="true" />{label}</span>
              <strong>{total ? Math.round(count / total * 100) : 0}% <small>({numberFormat.format(count)})</small></strong>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

function StatusChart({ records }) {
  return (
    <section className="panel chart-panel">
      <h2>Acompanhamento de ações</h2>
      <p>Andamento dos feedbacks recebidos</p>
      <ul className="status-bars">
        {Object.entries(statuses).map(([status, { label, tone }]) => {
          const count = records.filter(record => record.status_acao === status).length
          return (
            <li key={status}>
              <div><span>{label}</span><strong>{numberFormat.format(count)}</strong></div>
              <div className="bar-track" aria-hidden="true">
                <span className={tone} style={{ width: `${records.length ? count / records.length * 100 : 0}%` }} />
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export default function Dashboard({ records, onSelect }) {
  const breakdown = Object.entries(sentiments).map(([key, item]) => ({
    ...item,
    title: `${item.label}s`,
    count: records.filter(record => record.sentimento_ia === key).length,
  }))
  const withoutAnalysis = records.length - breakdown.reduce((sum, item) => sum + item.count, 0)
  const cards = [{ title: 'Total de feedbacks', tone: 'plum', icon: 'message', count: records.length }, ...breakdown]

  return (
    <>
      <div className="page-heading">
        <h1>Visão geral</h1>
        <p>Acompanhe o que seus clientes dizem e o andamento das ações.</p>
      </div>
      <section className="hero">
        <div className="hero-copy">
          <h2>Coleta de feedbacks</h2>
          <p>Experimente o formulário que os clientes usarão para enviar suas opiniões.</p>
          <a className="button hero-button" href="#/enviar">Abrir formulário <Icon name="arrow" size={17} /></a>
        </div>
        <div className="hero-art" aria-hidden="true">
          <span className="orbit orbit-inner" />
          <span className="orbit orbit-middle" />
          <span className="orbit orbit-outer" />
          <div className="art-bubble art-back"><i /></div>
          <div className="art-bubble art-front"><i /><i /><i /></div>
          <Icon name="spark" size={29} className="art-spark" />
          <Icon name="spark" size={15} className="art-spark art-spark-small" />
        </div>
      </section>
      <div className="metrics" aria-label="Totais de feedback">
        {cards.map(({ title, tone, icon, count }) => (
          <div className="panel metric" key={title}>
            <span className={`tile ${tone}`}><Icon name={icon} size={21} /></span>
            <div><p>{title}</p><strong>{numberFormat.format(count)}</strong></div>
          </div>
        ))}
      </div>
      <div className="charts">
        <SentimentChart total={records.length} breakdown={withoutAnalysis ? [...breakdown, { ...pendingAnalysis, count: withoutAnalysis }] : breakdown} />
        <StatusChart records={records} />
      </div>
      <section className="panel history-panel">
        <div className="panel-heading">
          <div><h2>Feedbacks recentes</h2><p>Últimas mensagens recebidas</p></div>
          <a className="button secondary" href="#/historico">Ver histórico <Icon name="arrow" size={16} /></a>
        </div>
        <FeedbackTable records={records.slice(0, 4)} onSelect={onSelect} label="Feedbacks recentes" emptyMessage="Ainda não há feedbacks registrados." />
      </section>
    </>
  )
}
