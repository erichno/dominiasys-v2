// Pedido de transcrição — validação PURA (sem Deno, sem rede, sem banco), testada com Vitest.
import { AiError, isPurposeKey, MAX_AUDIO_BYTES, type TranscriptionRequest } from '../_shared/ai/domain.ts'

export interface TranscriptionCommand {
  readonly purpose: string
  readonly request: TranscriptionRequest
}

/** Campos do formulário multipart: `audio` (arquivo), `purpose` e, opcional, `language`. */
export async function parseTranscription(form: FormData): Promise<TranscriptionCommand | AiError> {
  const purpose = String(form.get('purpose') ?? 'padrao').trim()
  if (!isPurposeKey(purpose)) return new AiError('Uso de IA inválido.', 400)
  const audio = form.get('audio')
  if (!(audio instanceof Blob) || audio.size === 0) return new AiError('Envie o áudio a transcrever.', 400)
  if (audio.size > MAX_AUDIO_BYTES) return new AiError('O áudio passa de 25 MB. Envie um trecho menor.', 413)
  const language = String(form.get('language') ?? 'pt').trim()
  if (!/^[a-z]{2}$/.test(language)) return new AiError('Idioma inválido (use o código de 2 letras).', 400)
  // "audio/webm;codecs=opus" → "audio/webm"
  const mime = (audio.type || 'audio/webm').split(';')[0]!.trim().toLowerCase()
  return { purpose, request: { audio: new Uint8Array(await audio.arrayBuffer()), mime, language } }
}
