import { appError, err, ok, type Result } from '@/shared/kernel/result'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Alinhado a `minimum_password_length` do Supabase (supabase/config.toml) e ao limite do bcrypt (72 bytes).
export const PASSWORD_MIN_LENGTH = 10
export const PASSWORD_MAX_LENGTH = 72

export function parseEmail(raw: string): Result<string> {
  const email = raw.trim().toLowerCase()
  if (!email) return err(appError('email-required', 'Informe o e-mail.'))
  if (email.length > 254 || !EMAIL_PATTERN.test(email))
    return err(appError('email-invalid', 'E-mail inválido.'))
  return ok(email)
}

export function parsePassword(raw: string): Result<string> {
  if (!raw) return err(appError('password-required', 'Informe a senha.'))
  if (raw.length < PASSWORD_MIN_LENGTH) {
    return err(
      appError('password-too-short', `A senha precisa ter pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`),
    )
  }
  if (new TextEncoder().encode(raw).length > PASSWORD_MAX_LENGTH) {
    return err(appError('password-too-long', `A senha pode ter no máximo ${PASSWORD_MAX_LENGTH} caracteres.`))
  }
  return ok(raw)
}

export function parseFullName(raw: string): Result<string> {
  const name = raw.trim().replace(/\s+/g, ' ')
  if (name.length < 2) return err(appError('name-required', 'Informe o nome.'))
  if (name.length > 120) return err(appError('name-too-long', 'O nome pode ter no máximo 120 caracteres.'))
  return ok(name)
}
