import { useEffect, useState } from 'react'
import { useBoards } from './boards-context'
import {
  ATTACHMENT_KIND_LABELS,
  attachmentKind,
  canPreviewInline,
  fileBadge,
  formatFileSize,
  type CardAttachment,
} from '../domain/attachment'
import { Button } from '@/shared/ui'

interface AttachmentRowProps {
  attachment: CardAttachment
  /** Quem enviou, já com o nome para mostrar. */
  uploader: string
  canEdit: boolean
  busy: boolean
  onRemove: () => void
  onError: (message: string) => void
}

/** Uma linha da lista de anexos: miniatura (imagens) ou etiqueta do tipo, nome, tamanho e ações. */
export function AttachmentRow({
  attachment,
  uploader,
  canEdit,
  busy,
  onRemove,
  onError,
}: AttachmentRowProps) {
  const { attachments } = useBoards()
  const { fileName, mimeType } = attachment
  const kind = attachmentKind(fileName, mimeType)
  const [thumbnail, setThumbnail] = useState<string | null>(null)

  useEffect(() => {
    if (!canPreviewInline(fileName, mimeType)) return
    let active = true
    void attachments.link(attachment, 'open').then((result) => {
      if (active && result.ok) setThumbnail(result.value)
    })
    return () => {
      active = false
    }
  }, [attachments, attachment, fileName, mimeType])

  /**
   * Abrir: a aba é aberta na hora do toque (o navegador do celular bloqueia janelas abertas depois de uma
   * espera) e só então recebe o endereço assinado.
   */
  async function open() {
    const tab = window.open('', '_blank')
    const result = await attachments.link(attachment, 'open')
    if (!result.ok) {
      tab?.close()
      return onError(result.error.message)
    }
    if (tab) {
      tab.opener = null
      tab.location.href = result.value
    } else window.location.href = result.value
  }

  async function download() {
    const result = await attachments.link(attachment, 'download')
    if (result.ok) window.location.href = result.value
    else onError(result.error.message)
  }

  return (
    <li className="bd-attach__item">
      <span className={`bd-attach__thumb bd-attach__thumb--${kind}`} aria-hidden="true">
        {thumbnail ? <img src={thumbnail} alt="" loading="lazy" /> : fileBadge(fileName)}
      </span>
      <div className="bd-attach__info">
        <strong className="bd-attach__name">{fileName}</strong>
        <span className="bd-muted">
          {ATTACHMENT_KIND_LABELS[kind]} · {formatFileSize(attachment.sizeBytes)} · {uploader} ·{' '}
          <time dateTime={attachment.createdAt}>
            {new Date(attachment.createdAt).toLocaleDateString('pt-BR')}
          </time>
        </span>
      </div>
      <div className="bd-attach__actions">
        <Button variant="secondary" size="sm" onClick={() => void open()} aria-label={`Abrir ${fileName}`}>
          Abrir
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => void download()}
          aria-label={`Baixar ${fileName}`}
        >
          Baixar
        </Button>
        {canEdit && (
          <Button
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={onRemove}
            aria-label={`Remover ${fileName}`}
          >
            Remover
          </Button>
        )}
      </div>
    </li>
  )
}
