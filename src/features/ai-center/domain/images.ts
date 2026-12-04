// Imagens para a IA — regras PURAS (mesmos limites da Edge Function: supabase/functions/_shared/ai/domain.ts).
import { appError, err, ok, okVoid, type Result } from '@/shared/kernel/result'

/** Imagem pronta para o pedido: base64 sem o prefixo `data:`. */
export interface AiImage {
  readonly mime: 'image/jpeg' | 'image/png' | 'image/webp'
  readonly data: string
}

/** Por pedido: até 6 imagens. */
export const MAX_AI_IMAGES = 6

/** Lado maior padrão depois de reduzir: legível para texto e números, e leve para enviar. */
export const DEFAULT_MAX_SIDE = 1600

/** Arquivo original aceito (antes de reduzir). */
const MAX_SOURCE_BYTES = 40 * 1024 * 1024

/** O arquivo escolhido pode virar imagem para a IA? (só os metadados; abrir é com o navegador) */
export function checkImageFile(file: { name: string; type: string; size: number }): Result<void> {
  if (/heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name)) {
    return err(
      appError(
        'image-heic',
        `“${file.name}”: fotos HEIC do iPhone não abrem no navegador. Envie como JPG ou uma captura de tela.`,
      ),
    )
  }
  if (!file.type.startsWith('image/')) {
    return err(appError('image-type', `“${file.name}” não é uma imagem. Use JPG, PNG ou WebP.`))
  }
  if (file.size > MAX_SOURCE_BYTES) {
    return err(appError('image-too-big', `“${file.name}” passa de 40 MB. Escolha uma imagem menor.`))
  }
  return okVoid
}

/** Até quantas imagens cabem num pedido. */
export function checkImageCount(count: number): Result<void> {
  return count <= MAX_AI_IMAGES
    ? okVoid
    : err(appError('image-count', `Envie no máximo ${MAX_AI_IMAGES} imagens por vez.`))
}

/** Tamanho final mantendo a proporção, sem nunca aumentar a imagem. */
export function fitWithin(width: number, height: number, maxSide: number): { width: number; height: number } {
  const scale = Math.min(1, maxSide / Math.max(width, height, 1))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

/** `data:image/jpeg;base64,AAAA` → AiImage. */
export function fromDataUrl(url: string): Result<AiImage> {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(url)
  return match
    ? ok({ mime: match[1] as AiImage['mime'], data: match[2]! })
    : err(appError('image-encode', 'Não foi possível preparar a imagem. Tente outra.'))
}
