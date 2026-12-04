// Anthropic (Claude): `/v1/models` paginado e `/v1/messages`.
import { AiError, type ModelInfo } from '../domain.ts'
import type { HttpTransport, ProviderAdapter } from '../ports.ts'
import { asArray, asCount, asString, explainFailure, nonEmpty, pick, TRUNCATED } from './http.ts'

const API_VERSION = '2023-06-01'
const MAX_PAGES = 5

export function anthropic(http: HttpTransport, baseUrl = 'https://api.anthropic.com'): ProviderAdapter {
  const headers = (apiKey: string) => ({ 'x-api-key': apiKey, 'anthropic-version': API_VERSION })

  return {
    id: 'anthropic',

    async listModels(apiKey) {
      const models: ModelInfo[] = []
      let after = ''
      for (let page = 0; page < MAX_PAGES; page++) {
        const query = `limit=1000${after ? `&after_id=${encodeURIComponent(after)}` : ''}`
        const response = await http(`${baseUrl}/v1/models?${query}`, { headers: headers(apiKey) })
        if (!response.ok) throw explainFailure(response.status, response.body, apiKey)
        for (const row of asArray(pick(response.body, 'data'))) {
          const id = asString(pick(row, 'id'))
          const name = asString(pick(row, 'display_name'))
          if (id) models.push({ id, label: name ? `${name} (${id})` : id })
        }
        const last = asString(pick(response.body, 'last_id'))
        if (pick(response.body, 'has_more') !== true || !last || last === after) break
        after = last
      }
      return models
    },

    async complete(apiKey, model, request) {
      const response = await http(`${baseUrl}/v1/messages`, {
        method: 'POST',
        timeoutMs: request.timeoutMs,
        headers: headers(apiKey),
        body: {
          model,
          max_tokens: request.maxTokens,
          system: request.system,
          messages: [
            {
              role: 'user',
              // Com imagens, a Anthropic recomenda as imagens antes do texto.
              content: request.images?.length
                ? [
                    ...request.images.map((image) => ({
                      type: 'image',
                      source: { type: 'base64', media_type: image.mime, data: image.data },
                    })),
                    { type: 'text', text: request.user },
                  ]
                : request.user,
            },
          ],
        },
      })
      if (!response.ok) throw explainFailure(response.status, response.body, apiKey)
      if (pick(response.body, 'stop_reason') === 'max_tokens') throw new AiError(TRUNCATED, 422)
      const text = asArray(pick(response.body, 'content'))
        .filter((block) => pick(block, 'type') === 'text')
        .map((block) => asString(pick(block, 'text')))
        .join('')
      const input = asCount(pick(response.body, 'usage', 'input_tokens'))
      const output = asCount(pick(response.body, 'usage', 'output_tokens'))
      return {
        text: nonEmpty(text),
        usage: input === null && output === null ? null : { input: input ?? 0, output: output ?? 0 },
      }
    },
  }
}
