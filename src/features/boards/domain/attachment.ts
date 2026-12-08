import { appError, err, ok, type Result } from '@/shared/kernel/result'

/** Arquivo anexado a um card (o conteúdo fica no armazenamento; aqui só o que a tela mostra). */
export interface CardAttachment {
  readonly id: string
  readonly cardId: string
  readonly fileName: string
  readonly mimeType: string
  readonly sizeBytes: number
  /** Caminho no armazenamento. Só a infraestrutura o usa. */
  readonly path: string
  readonly uploadedBy: string | null
  readonly createdAt: string
}

export const MAX_ATTACHMENT_BYTES = 50 * 1024 * 1024
export const MAX_ATTACHMENTS_PER_CARD = 30

export type AttachmentKind =
  'image' | 'video' | 'audio' | 'pdf' | 'document' | 'spreadsheet' | 'presentation' | 'archive' | 'other'

export const ATTACHMENT_KIND_LABELS: Readonly<Record<AttachmentKind, string>> = {
  image: 'Imagem',
  video: 'Vídeo',
  audio: 'Áudio',
  pdf: 'PDF',
  document: 'Documento',
  spreadsheet: 'Planilha',
  presentation: 'Apresentação',
  archive: 'Compactado',
  other: 'Arquivo',
}

const EXTENSION_KINDS: Readonly<Record<string, AttachmentKind>> = {
  png: 'image',
  jpg: 'image',
  jpeg: 'image',
  gif: 'image',
  webp: 'image',
  svg: 'image',
  bmp: 'image',
  heic: 'image',
  heif: 'image',
  avif: 'image',
  mp4: 'video',
  mov: 'video',
  webm: 'video',
  mkv: 'video',
  avi: 'video',
  m4v: 'video',
  mp3: 'audio',
  wav: 'audio',
  m4a: 'audio',
  ogg: 'audio',
  aac: 'audio',
  flac: 'audio',
  pdf: 'pdf',
  doc: 'document',
  docx: 'document',
  odt: 'document',
  rtf: 'document',
  txt: 'document',
  md: 'document',
  xls: 'spreadsheet',
  xlsx: 'spreadsheet',
  xlsm: 'spreadsheet',
  ods: 'spreadsheet',
  csv: 'spreadsheet',
  ppt: 'presentation',
  pptx: 'presentation',
  odp: 'presentation',
  key: 'presentation',
  zip: 'archive',
  rar: 'archive',
  '7z': 'archive',
  gz: 'archive',
  tar: 'archive',
}

const extensionOf = (fileName: string): string => {
  const dot = fileName.lastIndexOf('.')
  return dot > 0 ? fileName.slice(dot + 1).toLowerCase() : ''
}

/** Categoria do arquivo: pelo tipo informado e, quando o navegador não sabe o tipo, pela extensão. */
export function attachmentKind(fileName: string, mimeType: string): AttachmentKind {
  const mime = mimeType.toLowerCase()
  if (mime.startsWith('image/')) return 'image'
  if (mime.startsWith('video/')) return 'video'
  if (mime.startsWith('audio/')) return 'audio'
  return EXTENSION_KINDS[extensionOf(fileName)] ?? 'other'
}

/** Etiqueta curta para o ícone do arquivo: a extensão em maiúsculas ("XLSX", "MP4"), ou "ARQ" se não tiver. */
export function fileBadge(fileName: string): string {
  const extension = extensionOf(fileName).slice(0, 4).toUpperCase()
  return extension === '' ? 'ARQ' : extension
}

/** Imagens que o navegador mostra em miniatura (HEIC e afins não: viram um arquivo comum na lista). */
export const canPreviewInline = (fileName: string, mimeType: string): boolean =>
  attachmentKind(fileName, mimeType) === 'image' && !['heic', 'heif', 'bmp'].includes(extensionOf(fileName))

/** "2,4 MB", "830 KB", "12 B". */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB']
  let value = bytes / 1024
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  const text = value >= 100 || Number.isInteger(value) ? Math.round(value).toString() : value.toFixed(1)
  return `${text.replace('.', ',')} ${units[unit]}`
}

/** O que a validação precisa saber de um arquivo escolhido (o `File` do navegador atende). */
export interface UploadCandidate {
  readonly name: string
  readonly size: number
}

/** Confere o arquivo antes de enviar: não vazio, até 50 MB e com espaço no card. */
export function validateUpload(file: UploadCandidate, currentCount: number): Result<void> {
  if (currentCount >= MAX_ATTACHMENTS_PER_CARD) {
    return err(
      appError(
        'attachments-full',
        `Cada card aceita até ${MAX_ATTACHMENTS_PER_CARD} anexos. Remova algum antes.`,
      ),
    )
  }
  if (file.size === 0) return err(appError('file-empty', `“${file.name}” está vazio.`))
  if (file.size > MAX_ATTACHMENT_BYTES) {
    return err(
      appError(
        'file-too-large',
        `“${file.name}” tem ${formatFileSize(file.size)}; o limite é ${formatFileSize(MAX_ATTACHMENT_BYTES)}.`,
      ),
    )
  }
  return ok(undefined)
}

/**
 * Nome seguro para o caminho no armazenamento: sem acentos, barras nem símbolos (o nome original continua
 * sendo mostrado e usado ao baixar). Mantém a extensão.
 */
export function storageFileName(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop() ?? ''
  const cleaned = base
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9._-]+/g, '_')
    .replace(/^\.+/, '')
    .slice(-80)
  return cleaned === '' ? 'arquivo' : cleaned
}

/** `<card>/<anexo>-<nome>`: a "pasta" é o card, que é o que as regras de acesso do banco conferem. */
export const attachmentPath = (cardId: string, attachmentId: string, fileName: string): string =>
  `${cardId}/${attachmentId}-${storageFileName(fileName)}`

/** Tipo enviado ao armazenamento: o do navegador ou, sem ele, o genérico. */
export const mimeTypeOf = (type: string): string => (type.trim() === '' ? 'application/octet-stream' : type)

/** Próxima posição ao navegar entre as imagens (`delta` = +1 / -1); dá a volta nas pontas. */
export const stepIndex = (current: number, delta: number, length: number): number =>
  length === 0 ? 0 : (((current + delta) % length) + length) % length
