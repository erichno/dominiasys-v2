// Leitura de documentos no navegador: texto e páginas de PDF (pdf.js, carregado sob demanda), texto de prints
// por OCR (tesseract.js, idioma português baixado na primeira vez) e imagem reduzida para a IA.
import { PdfPasswordError, PdfUnreadableError, type AiImage, type DocumentReader } from '../application/ports'

/** Abre o PDF. Erros dizem a causa: senha, arquivo ilegível ou leitor que não carregou. */
async function openPdf(file: File, password?: string) {
  let pdfjs: typeof import('pdfjs-dist/legacy/build/pdf.mjs')
  try {
    pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
    pdfjs.GlobalWorkerOptions.workerSrc = (
      await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')
    ).default
  } catch (e) {
    // Aba aberta antes de uma publicação nova: os arquivos do leitor mudaram de nome. Recarregar resolve.
    throw new Error(
      `Não consegui carregar o leitor de PDF (${e instanceof Error ? e.message : 'falha desconhecida'}). Recarregue a página com Ctrl/⌘+Shift+R e tente de novo; se continuar, envie um print ou cole o texto.`,
    )
  }
  try {
    return await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), password }).promise
  } catch (e) {
    const err = e as { name?: string; code?: number }
    if (err.name === 'PasswordException') throw new PdfPasswordError(err.code === 2)
    throw new PdfUnreadableError('Não consegui abrir este PDF (arquivo danificado ou formato não suportado).')
  }
}

export class BrowserDocumentReader implements DocumentReader {
  private readonly prepare: (file: File, maxSide: number) => Promise<AiImage>

  /** `prepare`: reduz e codifica uma imagem para a IA (a Central de IA oferece um pronto). */
  constructor(prepare: (file: File, maxSide: number) => Promise<AiImage>) {
    this.prepare = prepare
  }

  prepareImage(file: File, maxSide: number) {
    return this.prepare(file, maxSide)
  }

  /** Texto do PDF, uma linha por linha visual (itens da mesma altura juntos, da esquerda p/ direita). */
  async extractPdfText(file: File, password?: string): Promise<string> {
    const doc = await openPdf(file, password)
    const out: string[] = []
    for (let p = 1; p <= doc.numPages; p++) {
      const content = await (await doc.getPage(p)).getTextContent()
      const rows: { y: number; items: { x: number; s: string }[] }[] = []
      for (const it of content.items) {
        if (!('str' in it) || !it.str.trim()) continue
        const y = it.transform[5] as number,
          x = it.transform[4] as number
        let row = rows.find((r) => Math.abs(r.y - y) < 3)
        if (!row) rows.push((row = { y, items: [] }))
        row.items.push({ x, s: it.str })
      }
      rows.sort((a, b) => b.y - a.y)
      for (const r of rows)
        out.push(
          r.items
            .sort((a, b) => a.x - b.x)
            .map((i) => i.s.trim())
            .join(' '),
        )
    }
    const text = out.join('\n')
    if (text.replace(/\s/g, '').length < 40)
      throw new PdfUnreadableError('Este PDF não tem texto (parece uma imagem digitalizada).')
    return text
  }

  /** Páginas do PDF como JPEG (lado maior ~2000px), para a IA com visão ler quando o texto não basta. */
  async renderPdfPages(file: File, password?: string, max = 12): Promise<AiImage[]> {
    const doc = await openPdf(file, password)
    const pages: AiImage[] = []
    for (let p = 1; p <= Math.min(doc.numPages, max); p++) {
      const page = await doc.getPage(p)
      const base = page.getViewport({ scale: 1 })
      const viewport = page.getViewport({ scale: Math.min(3, 2000 / Math.max(base.width, base.height)) })
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(viewport.width)
      canvas.height = Math.round(viewport.height)
      await page.render({ canvas, viewport, background: '#ffffff' }).promise
      pages.push({ mime: 'image/jpeg', data: canvas.toDataURL('image/jpeg', 0.85).split(',')[1] ?? '' })
      canvas.width = canvas.height = 0
    }
    return pages
  }

  /** Texto de uma imagem (print do app do banco) por OCR, no navegador. */
  async extractImageText(file: File, onProgress?: (pct: number) => void): Promise<string> {
    const { createWorker } = await import('tesseract.js')
    const worker = await createWorker('por', 1, {
      logger: (m) => {
        if (m.status === 'recognizing text') onProgress?.(Math.round(m.progress * 100))
      },
    })
    try {
      const { data } = await worker.recognize(file)
      if (data.text.replace(/\s/g, '').length < 20)
        throw new Error(
          'Não consegui ler texto nesta imagem. Use um print nítido, com a lista de lançamentos visível.',
        )
      return data.text
    } catch (e) {
      if (e instanceof Error && e.message.startsWith('Não consegui')) throw e
      throw new Error(
        'Não consegui ler a imagem. Verifique a conexão (o leitor baixa o idioma na primeira vez) ou cole o texto.',
      )
    } finally {
      await worker.terminate()
    }
  }
}
