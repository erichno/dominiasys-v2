// Importar uma lista de pendências como cards de um quadro, com a IA separando e preenchendo.
//
// POST JSON { text, today, columns: [{ id, title, isDone }], people: [{ id, name }], openCards: [{ number, title }] }
//   → { items: [{ title, description, assignees, priority, dueDate, columnId, duplicateOf, source }], provider, modelId }
//
// A função NÃO cria cards: ela só PROPÕE. O painel confere a proposta contra o quadro e a pessoa revisa tudo
// antes de qualquer card ser criado. Quem pode: editar quadros (`quadros` ≥ 2). Modelo e prompt vêm da Central
// de IA (uso `quadros.importar`); cada chamada entra no consumo e respeita o orçamento.
import { requirePerm } from '../_shared/auth.ts'
import { corsHeaders } from '../_shared/cors.ts'
import { jsonResponse, readJsonBody } from '../_shared/http.ts'
import { AiError, createAi } from '../_shared/ai/index.ts'
import { buildUserMessage, MAX_BODY_BYTES, parseImportRequest, PURPOSE, readItems } from './rules.ts'

Deno.serve(async (req) => {
  const cors = corsHeaders(req.headers.get('Origin') ?? '')
  const json = (body: unknown, status = 200) => jsonResponse(body, status, cors)

  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Método não permitido.' }, 405)

  try {
    const auth = await requirePerm(req, 'quadros', 2)
    if (!auth) return json({ error: 'Você não tem permissão para editar quadros.' }, 403)

    const body = await readJsonBody(req, MAX_BODY_BYTES)
    if (!body) return json({ error: 'Pedido grande demais ou inválido.' }, 413)
    const command = parseImportRequest(body)
    if (command instanceof AiError) return json({ error: command.message }, command.status)

    const ai = createAi(auth.admin)
    const ask = (extra = '') =>
      ai.complete(
        { purpose: PURPOSE, actorId: auth.userId },
        { user: buildUserMessage(command) + extra, maxTokens: 8192, timeoutMs: 90_000 },
      )

    let result = await ask()
    try {
      return json({ items: readItems(result.text), ...answeredBy(result) })
    } catch (first) {
      const why = first instanceof Error ? first.message : 'resposta fora do formato'
      result = await ask(
        `\n\nSua resposta anterior foi recusada: ${why}. Responda SOMENTE com o objeto JSON do formato pedido.`,
      )
      try {
        return json({ items: readItems(result.text), ...answeredBy(result) })
      } catch (second) {
        console.error(
          'ai-board-import: resposta recusada:',
          second instanceof Error ? second.message : second,
        )
        return json(
          {
            error: 'A IA devolveu uma resposta que não consegui ler. Tente de novo ou use “Separar sem IA”.',
          },
          422,
        )
      }
    }
  } catch (error) {
    if (error instanceof AiError) return json({ error: error.message }, error.status)
    console.error('ai-board-import:', error instanceof Error ? error.message : error)
    return json({ error: 'Erro interno. Tente de novo.' }, 500)
  }
})

const answeredBy = (result: { model: { provider: string; modelId: string } }) => ({
  provider: result.model.provider,
  modelId: result.model.modelId,
})
