import { appError, err, ok, type AppError, type Result } from '@/shared/kernel/result'

/** Erro como o PostgREST/Postgres devolve (o que o supabase-js entrega em `error`). */
export interface PgError {
  readonly code?: string
  readonly message: string
}

interface PgResponse<T> {
  readonly data: T | null
  readonly error: PgError | null
}

/**
 * Traduz o erro do banco para uma mensagem de tela. As regras que o banco impõe com `raise exception`
 * (P0001) já vêm em português e são mostradas como estão; o resto vira texto genérico (sem vazar detalhes).
 */
export function toAppError(error: PgError): AppError {
  switch (error.code) {
    case 'P0001':
      return appError('rule-violation', error.message)
    case '42501':
      return appError('forbidden', 'Você não tem permissão para esta ação.')
    case '23503':
      return appError('reference-missing', 'O item relacionado não existe mais. Atualize a página.')
    case '23505':
      return appError('duplicate', 'Este item já existe.')
    case '23514':
    case '22P02':
      return appError('invalid-value', 'Algum valor informado é inválido.')
    default:
      return appError('request-failed', 'Não foi possível concluir. Tente novamente.')
  }
}

/** Resultado de uma consulta que devolve dados. */
export function fromQuery<T>({ data, error }: PgResponse<T>): Result<T> {
  if (error) return err(toAppError(error))
  return ok(data as T)
}

/**
 * Resultado de uma escrita que pede as linhas afetadas (`.select('id')`). Com RLS, uma escrita sem
 * permissão NÃO dá erro: simplesmente não afeta nenhuma linha — por isso "nenhuma linha" é tratado como falha.
 */
export function fromWrite({ data, error }: PgResponse<readonly unknown[]>): Result<void> {
  if (error) return err(toAppError(error))
  if (!data || data.length === 0) {
    return err(
      appError('not-affected', 'Não foi possível salvar: o item não existe mais ou você não tem permissão.'),
    )
  }
  return ok(undefined)
}

/** O servidor corta cada resposta em 1000 linhas: lê tudo de uma tabela em páginas. */
export async function readAll<T>(
  page: (from: number, to: number) => PromiseLike<PgResponse<T[]>>,
): Promise<Result<T[]>> {
  const size = 1000
  const rows: T[] = []
  for (let from = 0; ; from += size) {
    const chunk = await page(from, from + size - 1)
    if (chunk.error) return err(toAppError(chunk.error))
    const data = chunk.data ?? []
    rows.push(...data)
    if (data.length < size) return ok(rows)
  }
}
