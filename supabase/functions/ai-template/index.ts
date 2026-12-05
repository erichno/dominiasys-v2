// Importar proposta/contrato (PDF) como MODELO, com as variáveis nos lugares certos.
//
// POST JSON { kind: 'contrato' | 'proposta', text, catalog: [{ key, label, group }] }
//   → { name, description, body, replacements, review, provider, modelId }
//
// O navegador extrai o texto do PDF. Quem pede precisa poder EDITAR a funcionalidade do documento
// (contratos ou propostas, nível 2). Provedor, modelo e prompt vêm da Central de IA, pelos usos
// `contratos.modelo` e `propostas.modelo`; cada chamada entra no consumo e respeita o orçamento.
import { requirePerm } from '../_shared/auth.ts'
import { corsHeaders } from '../_shared/cors.ts'
import { jsonResponse, readJsonBody } from '../_shared/http.ts'
import { AiError, createAi } from '../_shared/ai/index.ts'
import { buildUserMessage, MAX_BODY_BYTES, parseImportRequest, readSuggestion } from './rules.ts'

/** Um documento inteiro volta reescrito: leva mais que uma resposta curta. */
const MAX_TOKENS = 16_000
const TIMEOUT_MS = 130_000

Deno.serve(async (req) => {
  const cors = corsHeaders(req.headers.get('Origin') ?? '')
  const json = (body: unknown, status = 200) => jsonResponse(body, status, cors)

  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Método não permitido.' }, 405)

  try {
    const body = await readJsonBody(req, MAX_BODY_BYTES)
    if (!body) return json({ error: 'Pedido grande demais ou inválido.' }, 413)

    const command = parseImportRequest(body)
    if (command instanceof AiError) return json({ error: command.message }, command.status)

    const auth = await requirePerm(req, command.feature, 2)
    if (!auth) return json({ error: 'Você não tem permissão para editar estes modelos.' }, 403)

    const ai = createAi(auth.admin)
    const context = { purpose: command.purpose, actorId: auth.userId }
    const ask = (extra = '') =>
      ai.complete(context, {
        user: buildUserMessage(command) + extra,
        maxTokens: MAX_TOKENS,
        timeoutMs: TIMEOUT_MS,
      })

    let result = await ask()
    try {
      return json({ ...readSuggestion(result.text, command), ...answeredBy(result) })
    } catch (first) {
      // Uma segunda chance, dizendo o que estava errado.
      const why = first instanceof Error ? first.message : 'resposta fora do formato'
      result = await ask(
        `\n\nSua resposta anterior foi recusada: ${why}. Responda de novo com TODAS as seções (NOME, DESCRICAO, MODELO, TROCAS, REVISAR) e o documento INTEIRO, sem resumir.`,
      )
      try {
        return json({ ...readSuggestion(result.text, command), ...answeredBy(result) })
      } catch (second) {
        console.error('ai-template: resposta recusada:', second instanceof Error ? second.message : second)
        return json(
          {
            error:
              'A IA não devolveu o modelo completo desta vez. Tente de novo; se repetir, escolha um modelo mais capaz para este uso na Central de IA.',
          },
          422,
        )
      }
    }
  } catch (error) {
    if (error instanceof AiError) return json({ error: error.message }, error.status)
    console.error('ai-template:', error instanceof Error ? error.message : error)
    return json({ error: 'Erro interno. Tente de novo.' }, 500)
  }
})

const answeredBy = (result: { model: { provider: string; modelId: string } }) => ({
  provider: result.model.provider,
  modelId: result.model.modelId,
})
