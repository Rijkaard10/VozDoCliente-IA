import { useEffect, useRef, useState } from 'react'
import { Badge } from './FeedbackTable'
import Icon from './Icon'
import { sentiments, statuses } from '../services/feedbacks'

export default function FeedbackDetail({ record, onClose, onSave, onDelete }) {
  const dialog = useRef(null)
  const cancelDelete = useRef(null)
  const [status, setStatus] = useState(record.status_acao)
  const [savedStatus, setSavedStatus] = useState(record.status_acao)
  const [pending, setPending] = useState(false)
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

  async function save() {
    setError('')
    setPending(true)
    try {
      const saved = await onSave(record.id, status)
      setSavedStatus(saved.status_acao)
      setNotice('Status atualizado.')
    } catch (failure) {
      setError(failure.message || 'Não foi possível atualizar o status.')
    } finally {
      setPending(false)
    }
  }

  async function remove() {
    setError('')
    setPending(true)
    try {
      await onDelete(record.id)
    } catch (failure) {
      setError(failure.message || 'Não foi possível excluir o feedback.')
    } finally {
      setPending(false)
    }
  }

  return (
    <dialog ref={dialog} className="detail-dialog" aria-labelledby="detail-title"
      onCancel={event => { event.preventDefault(); if (!pending) onClose() }}>
      <div className="detail-heading">
        <div><p className="eyebrow">Detalhes do feedback</p><h2 id="detail-title">{record.cliente_nome || 'Cliente anônimo'}</h2></div>
        <button className="icon-button" onClick={onClose} disabled={pending} aria-label="Fechar detalhes"><Icon name="close" /></button>
      </div>
      <div className="detail-body" aria-busy={pending}>
        <Badge item={sentiments[record.sentimento_ia]} />
        <blockquote>{record.texto_original}</blockquote>
        <div className="action-suggestion">
          <h3><Icon name="spark" size={18} /> Sugestão de ação</h3>
          <p>{record.plano_acao_ia || 'Este feedback ainda não tem uma análise.'}</p>
        </div>
        <div className="status-editor">
          <label>Status da ação
            <select value={status} disabled={pending} onChange={event => { setStatus(event.target.value); setNotice(''); setError('') }}>
              {Object.entries(statuses).map(([key, value]) => <option key={key} value={key}>{value.label}</option>)}
            </select>
          </label>
          <button className="button primary" disabled={pending || status === savedStatus || confirming} onClick={save}>Salvar status</button>
        </div>
        {notice && <p className="notice" role="status">{notice}</p>}
        {error && <p className="error-message" role="alert">{error}</p>}
        {confirming ? (
          <div className="delete-box">
            <p>Excluir este feedback do histórico? A exclusão é permanente.</p>
            <div className="button-row">
              <button ref={cancelDelete} className="button secondary" disabled={pending} onClick={() => setConfirming(false)}>Cancelar</button>
              <button className="button danger" disabled={pending} onClick={remove}>{pending ? 'Excluindo…' : 'Confirmar exclusão'}</button>
            </div>
          </div>
        ) : <button className="text-danger" disabled={pending} onClick={() => { setConfirming(true); setNotice(''); setError('') }}>Excluir feedback</button>}
      </div>
    </dialog>
  )
}
