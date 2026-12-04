import { checkImageFile, DEFAULT_MAX_SIDE, fitWithin, fromDataUrl, type AiImage } from '../domain/images'
import { appError, err, type Result } from '@/shared/kernel/result'

/**
 * PARA TODA A APLICAÇÃO: arquivo de imagem → imagem pronta para a IA (JPEG reduzido, fundo branco onde
 * havia transparência). Mande o resultado à sua Edge Function e repasse em `images` de `ai.complete`.
 *
 *   const image = await prepareImageForAi(file)
 *   if (image.ok) await chamarMinhaFuncao({ images: [image.value] })
 *
 * `maxSide` maior ajuda a ler números miúdos (prints de celular: ~2400); menor deixa o pedido mais leve.
 */
export async function prepareImageForAi(
  file: File,
  { maxSide = DEFAULT_MAX_SIDE, quality = 0.85 }: { maxSide?: number; quality?: number } = {},
): Promise<Result<AiImage>> {
  const allowed = checkImageFile(file)
  if (!allowed.ok) return allowed
  const bitmap = await createImageBitmap(file).catch(() => null)
  if (!bitmap)
    return err(appError('image-open', `Não foi possível abrir “${file.name}”. Tente outra imagem.`))
  try {
    const size = fitWithin(bitmap.width, bitmap.height, maxSide)
    const canvas = document.createElement('canvas')
    canvas.width = size.width
    canvas.height = size.height
    const context = canvas.getContext('2d')
    if (!context) return err(appError('image-encode', 'Este navegador não conseguiu preparar a imagem.'))
    context.fillStyle = '#fff'
    context.fillRect(0, 0, size.width, size.height)
    context.drawImage(bitmap, 0, 0, size.width, size.height)
    return fromDataUrl(canvas.toDataURL('image/jpeg', quality))
  } finally {
    bitmap.close()
  }
}
