import { useBoards } from './boards-context'
import {
  ATTACHMENT_KIND_LABELS,
  attachmentKind,
  fileBadge,
  formatFileSize,
  type CardAttachment,
} from '../domain/attachment'
import { downloadAttachment, openAttachment } from './attachment-links'
import { Button } from '@/shared/ui'

interface AttachmentRowProps {
  attachment: CardAttachment
  /** Quem enviou, já com o nome para mostrar. */
  uploader: string
  /** Endereço da miniatura (só imagens), quando já chegou. */
  thumbnail: string | undefined
  /** Presente só nas imagens que podem ser ampliadas. */
  onPreview: (() => void) | undefined
  canEdit: boolean
  busy: boolean
  onRemove: () => void
  onError: (message: string) => void
}

/** Uma linha da lista de anexos: miniatura (imagens) ou etiqueta do tipo, nome, tamanho e ações. */
export function AttachmentRow({
  attachment,
  uploader,
  thumbnail,
  onPreview,
  canEdit,
  busy,
  onRemove,
  onError,
}: AttachmentRowProps) {
  const { attachments } = useBoards()
  const { fileName, mimeType } = attachment
  const kind = attachmentKind(fileName, mimeType)

  async function run(action: typeof openAttachment) {
    const message = await action(attachments, attachment)
    if (message) onError(message)
  }

  return (
    <li className="bd-attach__item">
      {thumbnail && onPreview ? (
        <button
          type="button"
          className="bd-attach__thumb bd-attach__thumb--image"
          onClick={onPreview}
          aria-label={`Ampliar ${fileName}`}
        >
          <img src={thumbnail} alt="" loading="lazy" />
        </button>
      ) : (
        <span className={`bd-attach__thumb bd-attach__thumb--${kind}`} aria-hidden="true">
          {fileBadge(fileName)}
        </span>
      )}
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
        <Button
          variant="secondary"
          size="sm"
          onClick={() => void run(openAttachment)}
          aria-label={`Abrir ${fileName}`}
        >
          Abrir
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => void run(downloadAttachment)}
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
