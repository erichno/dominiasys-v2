// OpenAI, Groq e NVIDIA falam o mesmo protocolo (`/models` e `/chat/completions`).
import { AiError, type AiProviderId, type ModelInfo } from '../domain.ts'
import type { HttpTransport, ProviderAdapter } from '../ports.ts'
import {
  asArray,
  asCount,
  asString,
  audioFileName,
  explainFailure,
  nonEmpty,
  pick,
  TRUNCATED,
} from './http.ts'

export interface OpenAiCompatibleOptions {
  readonly id: AiProviderId
  readonly baseUrl: string
  /** Modelos novos da OpenAI exigem `max_completion_tokens`; os demais usam `max_tokens`. */
  readonly tokenParam: 'max_tokens' | 'max_completion_tokens'
  /** Ids que não são de texto (embeddings, áudio, imagem, moderação…). */
  readonly skip: RegExp
  /** Modelo do endpoint `/audio/transcriptions`, se o provedor transcreve. */
  readonly transcribeModel?: string
}

export function openAiCompatible(http: HttpTransport, options: OpenAiCompatibleOptions): ProviderAdapter {
  const { id, baseUrl, tokenParam, skip, transcribeModel } = options
  const auth = (apiKey: string) => ({ Authorization: `Bearer ${apiKey}` })

  const transcribe: ProviderAdapter['transcribe'] = transcribeModel
    ? async (apiKey, request) => {
        const form = new FormData()
        form.append(
          'file',
          new Blob([request.audio as BlobPart], { type: request.mime }),
          audioFileName(request.mime),
        )
        form.append('model', transcribeModel)
        form.append('response_format', 'json')
        if (request.language) form.append('language', request.language)
        const response = await http(`${baseUrl}/audio/transcriptions`, {
          method: 'POST',
          timeoutMs: request.timeoutMs,
          headers: auth(apiKey),
          form,
        })
        if (!response.ok) throw explainFailure(response.status, response.body, apiKey)
        return { text: nonEmpty(asString(pick(response.body, 'text'))), model: transcribeModel }
      }
    : undefined

  return {
    ...(transcribe ? { transcribe } : {}),
    id,

    async listModels(apiKey) {
      const response = await http(`${baseUrl}/models`, { headers: auth(apiKey) })
      if (!response.ok) throw explainFailure(response.status, response.body, apiKey)
      return asArray(pick(response.body, 'data'))
        .map((row) => ({ id: asString(pick(row, 'id')), created: asCount(pick(row, 'created')) ?? 0 }))
        .filter((row) => row.id && !skip.test(row.id))
        .sort((a, b) => b.created - a.created || a.id.localeCompare(b.id))
        .map((row): ModelInfo => ({ id: row.id, label: row.id }))
    },

    async complete(apiKey, model, request) {
      const response = await http(`${baseUrl}/chat/completions`, {
        method: 'POST',
        timeoutMs: request.timeoutMs,
        headers: auth(apiKey),
        body: {
          model,
          messages: [
            { role: 'system', content: request.system },
            {
              role: 'user',
              content: request.images?.length
                ? [
                    { type: 'text', text: request.user },
                    ...request.images.map((image) => ({
                      type: 'image_url',
                      image_url: { url: `data:${image.mime};base64,${image.data}` },
                    })),
                  ]
                : request.user,
            },
          ],
          [tokenParam]: request.maxTokens,
        },
      })
      if (!response.ok) throw explainFailure(response.status, response.body, apiKey)
      const choice = pick(response.body, 'choices', 0)
      if (pick(choice, 'finish_reason') === 'length') throw new AiError(TRUNCATED, 422)
      const input = asCount(pick(response.body, 'usage', 'prompt_tokens'))
      const output = asCount(pick(response.body, 'usage', 'completion_tokens'))
      return {
        text: nonEmpty(asString(pick(choice, 'message', 'content'))),
        usage: input === null && output === null ? null : { input: input ?? 0, output: output ?? 0 },
      }
    },
  }
}
