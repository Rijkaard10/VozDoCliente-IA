import Icon from './Icon'

export default function Brand({ href = '#/painel' }) {
  return (
    <a className="brand" href={href}>
      <span className="brand-mark"><Icon name="message" size={24} /></span>
      <span>VozDoCliente <b>IA</b></span>
    </a>
  )
}
