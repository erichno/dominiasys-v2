// Finanças · IA pela Central de IA (quem vê Finanças analisa; quem edita classifica).
//
// POST { action: 'classify', lines: [{ id, description, amount_cents, date, examples[] }] }
//   → { items: [{ id, action, category_id, title, confidence, reason }] }      uso 'financas.classificar'
// POST { action: 'insights', data, question? } → { summary, insights[] }      uso 'financas.analise'
//
// O painel já sugere sozinho pelo histórico (domain/learn.ts); a IA cobre o que ele não conhece. Ela nunca grava
// nada. Modelo, chave e prompt vêm da Central de IA; cada chamada entra no consumo e respeita o orçamento.
import { requirePerm } from '../_shared/auth.ts'
import { corsHeaders } from '../_shared/cors.ts'
import { jsonResponse, readJsonBody } from '../_shared/http.ts'
import { parseJson } from '../_shared/json.ts'
import { AiError, createAi } from '../_shared/ai/index.ts'
import {
  acceptClassify,
  acceptInsights,
  classifyUserMessage,
  cleanData,
  insightsUserMessage,
  parseClassifyLines,
  type Category,
} from './rules.ts'

const UNREADABLE = 'A IA devolveu uma resposta que não consegui ler. Tente de novo.'

Deno.serve(async (req) => {
  const cors = corsHeaders(req.headers.get('Origin') ?? '')
  const json = (body: unknown, status = 200) => jsonResponse(body, status, cors)

  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Método não permitido.' }, 405)

  try {
    const auth = await requirePerm(req, 'financas', 1)
    if (!auth) return json({ error: 'Sem permissão para Finanças.' }, 403)
    const body = await readJsonBody(req, 96_000)
    if (!body) return json({ error: 'Requisição inválida ou grande demais.' }, 413)
    const ai = createAi(auth.admin)
    const ctx = (purpose: string) => ({ purpose, actorId: auth.userId })
    const allowed = async (key: string, max: number) =>
      (await auth.admin.rpc('rate_hit', { p_key: `${key}:${auth.userId}`, p_max: max, p_seconds: 3600 }))
        .data === true

    if (body.action === 'insights') {
      const data = cleanData(body.data)
      if (!data || typeof data !== 'object') return json({ error: 'Sem dados para analisar.' }, 400)
      if (!(await allowed('finance-insights', 15)))
        return json({ error: 'Muitos pedidos de análise na última hora. Aguarde um pouco.' }, 429)
      const question =
        typeof body.question === 'string' ? body.question.replace(/\s+/g, ' ').trim().slice(0, 300) : ''
      const result = await ai.complete(ctx('financas.analise'), {
        user: insightsUserMessage(data, question),
        maxTokens: 2500,
        timeoutMs: 90_000,
      })
      try {
        return json(acceptInsights(parseJson(result.text)))
      } catch {
        return json({ error: UNREADABLE }, 422)
      }
    }

    if (body.action !== 'classify') return json({ error: 'Ação desconhecida.' }, 400)
    if ((await auth.asUser.rpc('has_perm', { p_feature: 'financas', p_level: 2 })).data !== true)
      return json({ error: 'Sem permissão para classificar o extrato.' }, 403)
    const lines = parseClassifyLines(body)
    if (!lines.length) return json({ error: 'Nenhuma linha para classificar.' }, 400)
    if (!(await allowed('finance-classify', 20)))
      return json(
        { error: 'Muitos pedidos à IA na última hora. Aguarde um pouco ou classifique à mão.' },
        429,
      )

    const { data: cats } = await auth.admin
      .from('fin_categories')
      .select('id, kind, name')
      .is('archived_at', null)
      .order('position')
      .limit(80)
    const categories = (cats ?? []) as Category[]
    if (!categories.length) return json({ error: 'Não há categorias cadastradas. Crie em Cadastros.' }, 400)

    const result = await ai.complete(ctx('financas.classificar'), {
      user: classifyUserMessage(categories, lines),
      maxTokens: 4096,
      timeoutMs: 60_000,
    })
    try {
      return json({ items: acceptClassify(parseJson(result.text), lines, categories) })
    } catch {
      return json({ error: `${UNREADABLE} Ou classifique à mão.` }, 422)
    }
  } catch (error) {
    if (error instanceof AiError) return json({ error: error.message }, error.status)
    console.error('finance-ai:', error instanceof Error ? error.message : error)
    return json({ error: 'Erro inesperado ao consultar a IA. Tente de novo.' }, 500)
  }
})
