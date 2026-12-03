import Icon from '../components/Icon'

export default function ManagerAccess({ onEnter }) {
  return (
    <section className="public-card">
      <span className="tile coral"><Icon name="lock" size={23} /></span>
      <h1>Área do gestor</h1>
      <p>Explore o painel com feedbacks fictícios e teste o acompanhamento das ações.</p>
      <button className="button primary" onClick={onEnter}>Entrar na demonstração <Icon name="arrow" size={18} /></button>
      <p className="public-note"><Icon name="info" size={16} /> A autenticação depende da integração com o Firebase.</p>
    </section>
  )
}
