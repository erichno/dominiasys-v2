import { useRef, useState, type DragEvent } from 'react'
import { AttachmentRow } from './AttachmentRow'
import { useBoards } from './boards-context'
import { useLoad } from '@/shared/kernel/use-load'
import { MAX_ATTACHMENT_BYTES, formatFileSize, type CardAttachment } from '../domain/attachment'
import { personName, type Person } from '../domain/person'
import { Alert, Spinner } from '@/shared/ui'

interface AttachmentsSectionProps {
  cardId: string
  people: readonly Person[]
  /** Quem edita os quadros envia e remove; quem só vê (equipe ou convidado) abre e baixa. */
  canEdit: boolean
}

/** Anexos do card: imagens, vídeos, documentos, planilhas e qualquer outro arquivo, até 50 MB cada. */
export function AttachmentsSection({ cardId, people, canEdit }: AttachmentsSectionProps) {
  const { attachments } = useBoards()
  const { state, mutate } = useLoad(() => attachments.list(cardId), [attachments, cardId])
  const [sending, setSending] = useState<string | null>(null)
  const [removing, setRemoving] = useState<string | null>(null)
  const [errors, setErrors] = useState<string[]>([])
  const [dragging, setDragging] = useState(false)
  const picker = useRef<HTMLInputElement>(null)

  if (state.status === 'loading') return <Spinner />
  if (state.status === 'error') return <Alert tone="danger">{state.message}</Alert>
  const items = state.value

  /** Envia um por vez (a ordem da lista e o limite do card dependem do anterior). */
  async function upload(files: readonly File[]) {
    const failures: string[] = []
    let known: readonly CardAttachment[] = items
    for (const file of files) {
      setSending(file.name)
      const result = await attachments.add(cardId, file, known)
      if (result.ok) {
        known = [...known, result.value]
        const created = result.value
        mutate((current) => [...current, created])
      } else failures.push(result.error.message)
    }
    setSending(null)
    setErrors(failures)
  }

  async function remove(attachment: CardAttachment) {
    if (!window.confirm(`Remover “${attachment.fileName}”? Isso não pode ser desfeito.`)) return
    setRemoving(attachment.id)
    const result = await attachments.remove(attachment)
    setRemoving(null)
    if (result.ok) {
      mutate((current) => current.filter((item) => item.id !== attachment.id))
      setErrors([])
    } else setErrors([result.error.message])
  }

  function onDrop(event: DragEvent) {
    event.preventDefault()
    setDragging(false)
    if (canEdit && sending === null) void upload([...event.dataTransfer.files])
  }

  return (
    <section className="bd-section" aria-labelledby={`attachments-${cardId}`}>
      <h3 id={`attachments-${cardId}`}>
        Anexos {items.length > 0 && <span className="bd-muted">{items.length}</span>}
      </h3>

      {canEdit && (
        <div
          className={`bd-attach__drop${dragging ? ' is-dragging' : ''}`}
          onDragOver={(event) => {
            event.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <input
            ref={picker}
            className="sr-only"
            type="file"
            multiple
            tabIndex={-1}
            aria-label="Escolher arquivos para anexar"
            onChange={(event) => {
              const chosen = [...(event.target.files ?? [])]
              event.target.value = ''
              if (chosen.length > 0) void upload(chosen)
            }}
          />
          <button
            type="button"
            className="bd-attach__pick"
            disabled={sending !== null}
            onClick={() => picker.current?.click()}
          >
            {sending ? 'Enviando…' : 'Anexar arquivos'}
          </button>
          <span className="bd-muted">
            {sending
              ? sending
              : `Imagens, vídeos, documentos, planilhas e outros — até ${formatFileSize(MAX_ATTACHMENT_BYTES)} cada. Também dá para arrastar para cá.`}
          </span>
        </div>
      )}

      {errors.map((message) => (
        <Alert key={message} tone="danger">
          {message}
        </Alert>
      ))}

      {items.length === 0 ? (
        <p className="bd-muted">Nenhum anexo.</p>
      ) : (
        <ul className="bd-attach">
          {items.map((attachment) => (
            <AttachmentRow
              key={attachment.id}
              attachment={attachment}
              uploader={personName(people.find((person) => person.id === attachment.uploadedBy))}
              canEdit={canEdit}
              busy={removing === attachment.id}
              onRemove={() => void remove(attachment)}
              onError={(message) => setErrors([message])}
            />
          ))}
        </ul>
      )}
    </section>
  )
}
