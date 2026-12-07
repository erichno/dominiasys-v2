import type { AttachmentRepository } from '../application/ports'
import { attachmentPath, mimeTypeOf, type CardAttachment } from '../domain/attachment'
import { appError, err, ok, type Result } from '@/shared/kernel/result'
import { fromQuery, fromWrite } from '@/shared/infrastructure/postgrest'
import type { SupabaseClient } from '@/shared/infrastructure/supabase-client'

const BUCKET = 'card-attachments'
const COLUMNS = 'id, card_id, file_name, mime_type, size_bytes, storage_path, uploaded_by, created_at'
/** Os links assinados valem por 1 hora: dá para abrir, baixar e voltar, sem ficarem circulando para sempre. */
const LINK_SECONDS = 3600

interface AttachmentRow {
  id: string
  card_id: string
  file_name: string
  mime_type: string
  size_bytes: number
  storage_path: string
  uploaded_by: string | null
  created_at: string
}

const toAttachment = (row: AttachmentRow): CardAttachment => ({
  id: row.id,
  cardId: row.card_id,
  fileName: row.file_name,
  mimeType: row.mime_type,
  sizeBytes: Number(row.size_bytes),
  path: row.storage_path,
  uploadedBy: row.uploaded_by,
  createdAt: row.created_at,
})

const storageFailure = () =>
  err(appError('storage-failed', 'Não foi possível concluir o envio do arquivo. Tente novamente.'))

export class SupabaseAttachmentRepository implements AttachmentRepository {
  private readonly client: SupabaseClient

  constructor(client: SupabaseClient) {
    this.client = client
  }

  async list(cardId: string): Promise<Result<CardAttachment[]>> {
    const rows = fromQuery(
      await this.client
        .from('card_attachments')
        .select(COLUMNS)
        .eq('card_id', cardId)
        .order('created_at')
        .returns<AttachmentRow[]>(),
    )
    return rows.ok ? ok(rows.value.map(toAttachment)) : rows
  }

  async upload(cardId: string, file: File): Promise<Result<CardAttachment>> {
    const id = crypto.randomUUID()
    const path = attachmentPath(cardId, id, file.name)
    const mimeType = mimeTypeOf(file.type)

    const sent = await this.client.storage
      .from(BUCKET)
      .upload(path, file, { contentType: mimeType, upsert: false })
    if (sent.error) return storageFailure()

    const created = fromQuery(
      await this.client
        .from('card_attachments')
        .insert({
          id,
          card_id: cardId,
          file_name: file.name,
          mime_type: mimeType,
          size_bytes: file.size,
          storage_path: path,
        })
        .select(COLUMNS)
        .single<AttachmentRow>(),
    )
    if (!created.ok) {
      // O registro não entrou (sem permissão, limite de 30…): não deixa o arquivo órfão no armazenamento.
      await this.client.storage.from(BUCKET).remove([path])
      return created
    }
    return ok(toAttachment(created.value))
  }

  async remove(attachment: CardAttachment): Promise<Result<void>> {
    // Primeiro o registro (o banco confere a permissão); o arquivo só sai depois.
    const removed = fromWrite(
      await this.client.from('card_attachments').delete().eq('id', attachment.id).select('id'),
    )
    if (removed.ok) await this.discardFiles([attachment])
    return removed
  }

  async link(attachment: CardAttachment, mode: 'open' | 'download'): Promise<Result<string>> {
    const signed = await this.client.storage
      .from(BUCKET)
      .createSignedUrl(
        attachment.path,
        LINK_SECONDS,
        mode === 'download' ? { download: attachment.fileName } : undefined,
      )
    return signed.error || !signed.data
      ? err(appError('link-failed', 'Não foi possível abrir o arquivo. Tente novamente.'))
      : ok(signed.data.signedUrl)
  }

  async discardFiles(attachments: readonly CardAttachment[]): Promise<void> {
    if (attachments.length === 0) return
    await this.client.storage.from(BUCKET).remove(attachments.map((attachment) => attachment.path))
  }
}
