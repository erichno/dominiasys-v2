// Google Gemini: `/v1beta/models` paginado e `:generateContent`.
import { AiError, type ModelInfo } from '../domain.ts'
import type { HttpTransport, ProviderAdapter } from '../ports.ts'
import { asArray, asCount, asString, explainFailure, nonEmpty, pick, toBase64, TRUNCATED } from './http.ts'

const MAX_PAGES = 5
/** Modelos que não respondem texto (embeddings, imagem, vídeo, áudio…). */
const NOT_TEXT = /embed|aqa|imagen|veo|tts|image|audio|robotics|live/i
/** Ouve o áudio quando o modelo do uso não serve (os "lite"/"nano" não transcrevem bem). */
const LISTENING_MODEL = 'gemini-2.5-flash'

const textOf = (body: unknown) =>
  asArray(pick(body, 'candidates', 0, 'content', 'parts'))
    .filter((part) => pick(part, 'thought') !== true)
    .map((part) => asString(pick(part, 'text')))
    .join('')

export function gemini(
  http: HttpTransport,
  baseUrl = 'https://generativelanguage.googleapis.com',
): ProviderAdapter {
  const headers = (apiKey: string) => ({ 'x-goog-api-key': apiKey })

  return {
    id: 'gemini',

    async listModels(apiKey) {
      const models: ModelInfo[] = []
      let token = ''
      for (let page = 0; page < MAX_PAGES; page++) {
        const query = `pageSize=200${token ? `&pageToken=${encodeURIComponent(token)}` : ''}`
        const response = await http(`${baseUrl}/v1beta/models?${query}`, { headers: headers(apiKey) })
        if (!response.ok) throw explainFailure(response.status, response.body, apiKey)
        for (const row of asArray(pick(response.body, 'models'))) {
          const id = asString(pick(row, 'name')).replace(/^models\//, '')
          const methods = asArray(pick(row, 'supportedGenerationMethods'))
          if (!id || !methods.includes('generateContent') || NOT_TEXT.test(id)) continue
          const name = asString(pick(row, 'displayName'))
          models.push({ id, label: name ? `${name} (${id})` : id })
        }
        token = asString(pick(response.body, 'nextPageToken'))
        if (!token) break
      }
      return models
    },

    async complete(apiKey, model, request) {
      const response = await http(`${baseUrl}/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        timeoutMs: request.timeoutMs,
        headers: headers(apiKey),
        body: {
          systemInstruction: { parts: [{ text: request.system }] },
          contents: [
            {
              role: 'user',
              parts: [
                { text: request.user },
                ...(request.images ?? []).map((image) => ({
                  inline_data: { mime_type: image.mime, data: image.data },
                })),
              ],
            },
          ],
          // Modelos com "raciocínio" gastam parte do limite pensando: dobra para sobrar texto.
          generationConfig: { maxOutputTokens: (request.maxTokens ?? 0) * 2 || undefined },
        },
      })
      if (!response.ok) throw explainFailure(response.status, response.body, apiKey)
      if (pick(response.body, 'promptFeedback', 'blockReason')) {
        throw new AiError('O provedor bloqueou este pedido. Reescreva e tente de novo.', 422)
      }
      const candidate = pick(response.body, 'candidates', 0)
      if (pick(candidate, 'finishReason') === 'MAX_TOKENS') throw new AiError(TRUNCATED, 422)
      const text = textOf(response.body)
      // Tokens de raciocínio são cobrados como saída.
      const input = asCount(pick(response.body, 'usageMetadata', 'promptTokenCount'))
      const output = asCount(pick(response.body, 'usageMetadata', 'candidatesTokenCount'))
      const thoughts = asCount(pick(response.body, 'usageMetadata', 'thoughtsTokenCount')) ?? 0
      return {
        text: nonEmpty(text),
        usage:
          input === null && output === null ? null : { input: input ?? 0, output: (output ?? 0) + thoughts },
      }
    },

    // Gemini ouve o áudio direto no generateContent.
    async transcribe(apiKey, request, preferredModel) {
      const model = preferredModel && !/lite|nano/i.test(preferredModel) ? preferredModel : LISTENING_MODEL
      const response = await http(`${baseUrl}/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        timeoutMs: request.timeoutMs,
        headers: headers(apiKey),
        body: {
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: `Transcreva este áudio (idioma: ${request.language ?? 'pt'}) palavra por palavra, sem resumir nem comentar. Devolva só o texto falado.`,
                },
                { inline_data: { mime_type: request.mime, data: toBase64(request.audio) } },
              ],
            },
          ],
        },
      })
      if (!response.ok) throw explainFailure(response.status, response.body, apiKey)
      return { text: nonEmpty(textOf(response.body)), model }
    },
  }
}
