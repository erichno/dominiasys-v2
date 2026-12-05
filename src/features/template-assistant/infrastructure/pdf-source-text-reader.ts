import type { SourceTextReader } from '../application/ports'
import { assembleLines, joinPages, type TextItem } from '../domain/pdf-lines'
import type { SourceFileKind } from '../domain/template-assistant'
import { appError, err, ok, type Result } from '@/shared/kernel/result'

const UNREADABLE = appError(
  'pdf-unreadable',
  'Não consegui ler este PDF. Se ele estiver protegido por senha, salve uma cópia sem senha ou cole o texto.',
)

/** Pedaço de texto como o pdf.js entrega (os itens de marca/fim de linha não têm `str`). */
interface PdfTextContentItem {
  str?: string
  transform?: number[]
  width?: number
  height?: number
}

/** PDF → texto com o pdf.js, carregado só quando alguém importa um documento (é uma biblioteca grande). */
export class PdfSourceTextReader implements SourceTextReader {
  async read(file: File, kind: SourceFileKind): Promise<Result<string>> {
    if (kind === 'texto') return ok(await file.text())
    try {
      const [pdfjs, worker] = await Promise.all([
        import('pdfjs-dist'),
        import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
      ])
      pdfjs.GlobalWorkerOptions.workerSrc = worker.default
      const document = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
      const pages: string[] = []
      for (let number = 1; number <= document.numPages; number++) {
        const content = await (await document.getPage(number)).getTextContent()
        pages.push(assembleLines(content.items.flatMap((item) => toItem(item as PdfTextContentItem))))
      }
      await document.destroy()
      return ok(joinPages(pages))
    } catch {
      return err(UNREADABLE)
    }
  }
}

function toItem(item: PdfTextContentItem): TextItem[] {
  if (typeof item.str !== 'string' || !item.transform) return []
  return [
    {
      text: item.str,
      x: item.transform[4] ?? 0,
      y: item.transform[5] ?? 0,
      width: item.width ?? 0,
      // `height` pode vir 0 em fontes sem métrica; a escala vertical da matriz serve de reserva.
      height: item.height || Math.abs(item.transform[3] ?? 0) || 10,
    },
  ]
}
