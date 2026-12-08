import { useEffect, useRef, useState, type DragEvent } from 'react'
import { AttachmentRow } from './AttachmentRow'
import { downloadAttachment } from './attachment-links'
import { ImageViewer } from './ImageViewer'
import { useImageUrls } from './use-image-urls'
import { useBoards } from './boards-context'
import { useLoad } from '@/shared/kernel/use-load'
import {
  MAX_ATTACHMENT_BYTES,
  canPreviewInline,
  formatFileSize,
  type CardAttachment,
} from '../domain/attachment'
import { personName, type Person } from '../domain/person'
import { Alert, Spinner } from '@/shared/ui'

const NONE: readonly CardAttachment[] = []

interface AttachmentsSectionProps {
  cardId: string
  people: readonly Person[]
  /** Quem edita os quadros envia e remove; quem só vê (equipe ou convidado) abre e baixa. */
  canEdit: boolean
  /** Avisa quantos anexos o card tem (carga, envio, remoção): o card do quadro mostra o grampo. */
  onCountChange: (count: number) => void
}

/** Anexos do card: imagens, vídeos, documentos, planilhas e qualquer outro arquivo, até 50 MB cada. */
export function AttachmentsSection({ cardId, people, canEdit, onCountChange }: AttachmentsSectionProps) {
  const { attachments } = useBoards()
  const { state, mutate } = useLoad(() => attachments.list(cardId), [attachments, cardId])
  const [sending, setSending] = useState<string | null>(null)
  const [removing, setRemoving] = useState<string | null>(null)
  const [errors, setErrors] = useState<string[]>([])
  const [dragging, setDragging] = useState(false)
  const [viewing, setViewing] = useState<number | null>(null)
  const picker = useRef<HTMLInputElement>(null)
  const imageUrls = useImageUrls(state.status === 'ready' ? state.value : NONE)

  const count = state.status === 'ready' ? state.value.length : null
  useEffect(() => {
    if (count !== null) onCountChange(count)
    // `onCountChange` é recriado a cada render; só importa quando a contagem muda.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count])

  if (state.status === 'loading') return <Spinner />
  if (state.status === 'error') return <Alert tone="danger">{state.message}</Alert>
  const items = state.value
  const images = items.filter((item) => canPreviewInline(item.fileName, item.mimeType))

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

  async function download(id: string) {
    const attachment = items.find((item) => item.id === id)
    const message = attachment ? await downloadAttachment(attachments, attachment) : null
    if (message) setErrors([message])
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
              thumbnail={imageUrls[attachment.id]}
              onPreview={
                images.some((image) => image.id === attachment.id)
                  ? () => setViewing(images.findIndex((image) => image.id === attachment.id))
                  : undefined
              }
              uploader={personName(people.find((person) => person.id === attachment.uploadedBy))}
              canEdit={canEdit}
              busy={removing === attachment.id}
              onRemove={() => void remove(attachment)}
              onError={(message) => setErrors([message])}
            />
          ))}
        </ul>
      )}

      {viewing !== null && images.length > 0 && (
        <ImageViewer
          images={images.map((image) => ({ id: image.id, name: image.fileName, url: imageUrls[image.id] }))}
          index={Math.min(viewing, images.length - 1)}
          onIndexChange={setViewing}
          onClose={() => setViewing(null)}
          onDownload={(id) => void download(id)}
        />
      )}
    </section>
  )
}
