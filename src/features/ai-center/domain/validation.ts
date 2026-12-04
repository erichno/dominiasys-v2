import { isUsable, purposesUsing, type AiCenter, type ModelRef } from './ai-center'
import { appError, err, ok, okVoid, type Result } from '@/shared/kernel/result'

/** Chave de API colada: sem espaços nem caracteres de controle (mesma regra da Edge Function). */
export function parseApiKey(raw: string): Result<string> {
  const key = raw.trim()
  if (!key) return err(appError('api-key-required', 'Cole a chave de API do provedor.'))
  if (!/^[\x21-\x7E]{8,400}$/.test(key)) {
    return err(
      appError('api-key-invalid', 'A chave tem espaços ou caracteres estranhos. Copie de novo, sem sobras.'),
    )
  }
  return ok(key)
}

/** Desabilitar um modelo escolhido por algum uso é recusado (o banco também recusa). */
export function checkDisable(center: AiCenter, ref: ModelRef): Result<void> {
  const users = purposesUsing(center, ref)
  if (users.length === 0) return okVoid
  return err(
    appError(
      'model-in-use',
      `Este modelo está em uso em: ${users.map((p) => p.label).join(', ')}. Escolha outro modelo para esses usos antes de desabilitá-lo.`,
    ),
  )
}

/** Só se escolhe modelo habilitado, de provedor conectado. */
export function checkAssignable(center: AiCenter, ref: ModelRef): Result<void> {
  return isUsable(center, ref)
    ? okVoid
    : err(appError('model-unavailable', 'Este modelo não está disponível. Habilite-o ou conecte o provedor.'))
}
