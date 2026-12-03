import Icon from '../components/Icon'
import FeedbackTable from '../components/FeedbackTable'
import { sentiments, statuses } from '../services/feedbacks'
import useApiQuery from '../services/useApiQuery'

const numberFormat = new Intl.NumberFormat('pt-BR')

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

function StatusChart({ metrics }) {
  return (
    <section className="panel chart-panel">
      <h2>Acompanhamento de ações</h2>
      <p>Andamento dos feedbacks recebidos</p>
      <ul className="status-bars">
        {Object.entries(statuses).map(([status, { label, tone }]) => {
          const count = metrics[status.toLowerCase()]
          return (
            <li key={status}>
              <div><span>{label}</span><strong>{numberFormat.format(count)}</strong></div>
              <div className="bar-track" aria-hidden="true">
                <span className={tone} style={{ width: `${metrics.total ? count / metrics.total * 100 : 0}%` }} />
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export default function Dashboard({ token, revision, onSelect, onUnauthorized, onRetry }) {
  const summary = useApiQuery('/dashboard/metricas', token, revision, onUnauthorized)
  const recent = useApiQuery('/feedbacks?limit=4', token, revision, onUnauthorized)
  const error = summary.error || recent.error
  if (error) {
    return <div className="panel load-error"><p role="alert">{error}</p><button className="button secondary" onClick={onRetry}>Tentar novamente</button></div>
  }
  if (summary.loading || recent.loading) return <p role="status">Carregando o painel…</p>

  const metrics = summary.data
  const breakdown = Object.entries(sentiments).map(([key, item]) => ({
    ...item,
    title: `${item.label}s`,
    count: metrics[key.toLowerCase()],
  }))
  const cards = [{ title: 'Total de feedbacks', tone: 'plum', icon: 'message', count: metrics.total }, ...breakdown]

  return (
    <>
      <div className="page-heading">
        <h1>Visão geral</h1>
        <p>Acompanhe o que seus clientes dizem e o andamento das ações.</p>
      </div>
      <section className="hero">
        <div className="hero-copy">
          <h2>Coleta de feedbacks</h2>
          <p>Abra o formulário público para receber opiniões dos clientes.</p>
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
        <SentimentChart total={metrics.total} breakdown={breakdown} />
        <StatusChart metrics={metrics} />
      </div>
      <section className="panel history-panel">
        <div className="panel-heading">
          <div><h2>Feedbacks recentes</h2><p>Últimas mensagens recebidas</p></div>
          <a className="button secondary" href="#/historico">Ver histórico <Icon name="arrow" size={16} /></a>
        </div>
        <FeedbackTable records={recent.data.items} onSelect={onSelect} label="Feedbacks recentes" emptyMessage="Ainda não há feedbacks registrados." />
      </section>
    </>
  )
}
