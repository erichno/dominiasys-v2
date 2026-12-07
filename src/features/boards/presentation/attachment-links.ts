import type { AttachmentUseCases } from '../application/attachment-use-cases'
import type { CardAttachment } from '../domain/attachment'

/**
 * Abrir: a aba é aberta na hora do toque (o navegador do celular bloqueia janelas abertas depois de uma
 * espera) e só então recebe o endereço assinado. Devolve a mensagem de erro, se houver.
 */
export async function openAttachment(
  attachments: AttachmentUseCases,
  attachment: CardAttachment,
): Promise<string | null> {
  const tab = window.open('', '_blank')
  const result = await attachments.link(attachment, 'open')
  if (!result.ok) {
    tab?.close()
    return result.error.message
  }
  if (tab) {
    tab.opener = null
    tab.location.href = result.value
  } else window.location.href = result.value
  return null
}

/** Baixa com o nome original (o endereço assinado vem com "anexo" no cabeçalho). */
export async function downloadAttachment(
  attachments: AttachmentUseCases,
  attachment: CardAttachment,
): Promise<string | null> {
  const result = await attachments.link(attachment, 'download')
  if (!result.ok) return result.error.message
  window.location.href = result.value
  return null
}
