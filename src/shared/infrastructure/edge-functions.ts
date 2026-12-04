import { FunctionsFetchError, FunctionsHttpError, FunctionsRelayError } from '@supabase/supabase-js'
import type { SupabaseClient } from './supabase-client'
import { appError, err, ok, type AppError, type Result } from '@/shared/kernel/result'

const FALLBACK_ERROR = appError('function-request-failed', 'Não foi possível concluir. Tente novamente.')

/**
 * Chama uma Edge Function do painel e devolve um Result. A mensagem `{ error }` que a função devolve em
 * respostas de erro já vem em português e vai para a tela como está. `FormData` sobe como multipart
 * (arquivos, ex.: áudio).
 */
export async function invokeFunction<T>(
  client: SupabaseClient,
  name: string,
  body: Record<string, unknown> | FormData,
  unreachable: AppError,
): Promise<Result<T>> {
  const { data, error } = await client.functions.invoke(name, { body })
  if (!error) return ok(data as T)
  if (error instanceof FunctionsHttpError) {
    const payload = (await error.context.json().catch(() => null)) as { error?: unknown } | null
    if (typeof payload?.error === 'string')
      return err(appError(`http-${error.context.status}`, payload.error))
  }
  // Sem resposta da função (bloqueio de CORS, função ausente ou fora do ar): não é erro da pessoa.
  if (error instanceof FunctionsFetchError || error instanceof FunctionsRelayError) return err(unreachable)
  return err(FALLBACK_ERROR)
}
