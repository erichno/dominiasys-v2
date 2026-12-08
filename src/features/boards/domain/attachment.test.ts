import { describe, expect, it } from 'vitest'
import {
  attachmentKind,
  attachmentPath,
  canPreviewInline,
  fileBadge,
  formatFileSize,
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENTS_PER_CARD,
  stepIndex,
  storageFileName,
  validateUpload,
} from './attachment'
import { describeActivity } from './activity'

describe('attachmentKind', () => {
  it('usa o tipo informado pelo navegador', () => {
    expect(attachmentKind('foto', 'image/png')).toBe('image')
    expect(attachmentKind('filme', 'video/mp4')).toBe('video')
    expect(attachmentKind('voz', 'audio/mpeg')).toBe('audio')
  })

  it('sem tipo, reconhece pela extensão (maiúsculas incluídas)', () => {
    expect(attachmentKind('Orçamento.XLSX', '')).toBe('spreadsheet')
    expect(attachmentKind('contrato.pdf', 'application/octet-stream')).toBe('pdf')
    expect(attachmentKind('ata.docx', '')).toBe('document')
    expect(attachmentKind('deck.pptx', '')).toBe('presentation')
    expect(attachmentKind('tudo.zip', '')).toBe('archive')
  })

  it('o resto é "arquivo"', () => {
    expect(attachmentKind('script.sh', '')).toBe('other')
    expect(attachmentKind('semextensao', '')).toBe('other')
    expect(attachmentKind('.env', '')).toBe('other')
  })
})

describe('canPreviewInline', () => {
  it('só imagens que o navegador desenha', () => {
    expect(canPreviewInline('a.png', 'image/png')).toBe(true)
    expect(canPreviewInline('a.heic', 'image/heic')).toBe(false)
    expect(canPreviewInline('a.pdf', 'application/pdf')).toBe(false)
  })
})

describe('fileBadge', () => {
  it('usa a extensão, em maiúsculas e com no máximo 4 letras', () => {
    expect(fileBadge('Orçamento.xlsx')).toBe('XLSX')
    expect(fileBadge('demo.mp4')).toBe('MP4')
    expect(fileBadge('a.jpeg.backup')).toBe('BACK')
    expect(fileBadge('LEIAME')).toBe('ARQ')
  })
})

describe('formatFileSize', () => {
  it('escolhe a unidade e usa vírgula', () => {
    expect(formatFileSize(12)).toBe('12 B')
    expect(formatFileSize(2048)).toBe('2 KB')
    expect(formatFileSize(1536)).toBe('1,5 KB')
    expect(formatFileSize(2.4 * 1024 * 1024)).toBe('2,4 MB')
    expect(formatFileSize(MAX_ATTACHMENT_BYTES)).toBe('50 MB')
  })
})

describe('validateUpload', () => {
  it('aceita um arquivo comum', () => {
    expect(validateUpload({ name: 'a.pdf', size: 1000 }, 0)).toEqual({ ok: true, value: undefined })
  })

  it('recusa vazio, grande demais e card cheio', () => {
    expect(validateUpload({ name: 'a.pdf', size: 0 }, 0)).toMatchObject({
      ok: false,
      error: { code: 'file-empty' },
    })
    expect(validateUpload({ name: 'v.mov', size: MAX_ATTACHMENT_BYTES + 1 }, 0)).toMatchObject({
      ok: false,
      error: { code: 'file-too-large' },
    })
    expect(validateUpload({ name: 'a.pdf', size: 10 }, MAX_ATTACHMENTS_PER_CARD)).toMatchObject({
      ok: false,
      error: { code: 'attachments-full' },
    })
  })

  it('o limite exato de tamanho ainda vale', () => {
    expect(validateUpload({ name: 'v.mov', size: MAX_ATTACHMENT_BYTES }, 0).ok).toBe(true)
  })
})

describe('caminho no armazenamento', () => {
  it('tira acentos, espaços e barras; mantém a extensão', () => {
    expect(storageFileName('Relatório final (v2).pdf')).toBe('Relatorio_final_v2_.pdf')
    expect(storageFileName('../../etc/passwd')).toBe('passwd')
    expect(storageFileName('日本語.png')).toBe('_.png')
    expect(storageFileName('....')).toBe('arquivo')
  })

  it('nomes enormes são cortados no fim (a extensão fica)', () => {
    const name = storageFileName(`${'a'.repeat(300)}.xlsx`)
    expect(name.length).toBeLessThanOrEqual(80)
    expect(name.endsWith('.xlsx')).toBe(true)
  })

  it('a "pasta" é o card', () => {
    expect(attachmentPath('card-1', 'att-1', 'Foto 1.jpg')).toBe('card-1/att-1-Foto_1.jpg')
  })
})

describe('histórico de anexos', () => {
  const entry = { id: '1', cardId: 'c', actorId: null, oldValue: null, createdAt: '' }
  it('descreve inclusão e remoção', () => {
    expect(describeActivity({ ...entry, action: 'attachment_added', newValue: 'a.pdf' })).toBe(
      'anexou “a.pdf”',
    )
    expect(describeActivity({ ...entry, action: 'attachment_removed', newValue: 'a.pdf' })).toBe(
      'removeu o anexo “a.pdf”',
    )
  })
})

describe('stepIndex', () => {
  it('avança e volta, dando a volta nas pontas', () => {
    expect(stepIndex(0, 1, 3)).toBe(1)
    expect(stepIndex(2, 1, 3)).toBe(0)
    expect(stepIndex(0, -1, 3)).toBe(2)
    expect(stepIndex(0, 1, 1)).toBe(0)
    expect(stepIndex(0, 1, 0)).toBe(0)
  })
})
