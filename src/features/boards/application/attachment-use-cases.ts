import type { AttachmentRepository } from './ports'
import { validateUpload, type CardAttachment } from '../domain/attachment'
import type { Result } from '@/shared/kernel/result'

export interface AttachmentUseCases {
  list(cardId: string): Promise<Result<CardAttachment[]>>
  /** `current` são os anexos já no card (limite por card). Confere o arquivo antes de enviar. */
  add(cardId: string, file: File, current: readonly CardAttachment[]): Promise<Result<CardAttachment>>
  remove(attachment: CardAttachment): Promise<Result<void>>
  /** Link temporário para abrir ou baixar. */
  link(attachment: CardAttachment, mode: 'open' | 'download'): Promise<Result<string>>
}

export function createAttachmentUseCases(deps: { attachments: AttachmentRepository }): AttachmentUseCases {
  const { attachments } = deps
  return {
    list: (cardId) => attachments.list(cardId),

    async add(cardId, file, current) {
      const valid = validateUpload(file, current.length)
      if (!valid.ok) return valid
      return attachments.upload(cardId, file)
    },

    remove: (attachment) => attachments.remove(attachment),
    link: (attachment, mode) => attachments.link(attachment, mode),
  }
}
