import { useCallback } from 'react'
import { useAiCenter } from './ai-center-context'
import type { Transcript } from '../application/ports'
import { DEFAULT_PURPOSE } from '../domain/ai-center'
import type { Result } from '@/shared/kernel/result'

/**
 * PARA TODA A APLICAÇÃO: fala → texto. O provedor vem da Central de IA (quem transcreve e tem chave);
 * a chamada passa pelo servidor (Edge Function `ai-transcribe`), entra no consumo e respeita o orçamento.
 *
 *   const transcribe = useAiTranscription('reunioes.ata')
 *   const result = await transcribe(audioBlob)
 *   if (result.ok) setTexto(result.value.text)
 */
export function useAiTranscription(
  purpose: string = DEFAULT_PURPOSE,
): (audio: Blob) => Promise<Result<Transcript>> {
  const { transcription } = useAiCenter()
  return useCallback((audio: Blob) => transcription.transcribe(audio, purpose), [transcription, purpose])
}
