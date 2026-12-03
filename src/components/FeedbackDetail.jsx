import { useEffect, useRef, useState } from 'react'
import { Badge } from './FeedbackTable'
import Icon from './Icon'
import { sentiments, statuses } from '../services/feedbacks'

export default function FeedbackDetail({ record, onClose, onSave, onDelete }) {
  const dialog = useRef(null)
  const cancelDelete = useRef(null)
  const [status, setStatus] = useState(record.status_acao)
  const [confirming, setConfirming] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    const modal = dialog.current
    modal.showModal()
    return () => modal.close()
  }, [])

  useEffect(() => {
    if (confirming) cancelDelete.current?.focus()
  }, [confirming])

  function save() {
    setError('')
    try {
      onSave(record.id, status)
      setNotice('Status atualizado.')
    } catch (failure) {
      setError(failure.message || 'Não foi possível atualizar o status.')
    }
  }

  function remove() {
    setError('')
    try {
      onDelete(record.id)
    } catch {
      setError('Não foi possível excluir o feedback.')
    }
  }

  return (
    <dialog ref={dialog} className="detail-dialog" aria-labelledby="detail-title"
      onCancel={event => { event.preventDefault(); onClose() }}>
      <div className="detail-heading">
        <div><p className="eyebrow">Detalhes do feedback</p><h2 id="detail-title">{record.cliente_nome || 'Cliente anônimo'}</h2></div>
        <button className="icon-button" onClick={onClose} aria-label="Fechar detalhes"><Icon name="close" /></button>
      </div>
      <div className="detail-body">
        <Badge item={sentiments[record.sentimento_ia]} />
        <blockquote>{record.texto_original}</blockquote>
        <div className="action-suggestion">
          <h3><Icon name="spark" size={18} /> Sugestão de ação</h3>
          <p>{record.plano_acao_ia || 'Este feedback ainda não tem uma análise.'}</p>
        </div>
        <div className="status-editor">
          <label>Status da ação
            <select value={status} onChange={event => { setStatus(event.target.value); setNotice(''); setError('') }}>
              {Object.entries(statuses).map(([key, value]) => <option key={key} value={key}>{value.label}</option>)}
            </select>
          </label>
          <button className="button primary" disabled={status === record.status_acao || confirming} onClick={save}>Salvar status</button>
        </div>
        {notice && <p className="notice" role="status">{notice}</p>}
        {error && <p className="error-message" role="alert">{error}</p>}
        {confirming ? (
          <div className="delete-box">
            <p>Excluir este feedback do histórico? A exclusão é permanente nesta demonstração.</p>
            <div className="button-row">
              <button ref={cancelDelete} className="button secondary" onClick={() => setConfirming(false)}>Cancelar</button>
              <button className="button danger" onClick={remove}>Confirmar exclusão</button>
            </div>
          </div>
        ) : <button className="text-danger" onClick={() => { setConfirming(true); setNotice(''); setError('') }}>Excluir feedback</button>}
      </div>
    </dialog>
  )
}
