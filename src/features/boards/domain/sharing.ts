import { appError, err, ok, type Result } from '@/shared/kernel/result'

/** Quem participa de um quadro compartilhado, e se já entrou. */
export interface BoardMember {
  readonly userId: string
  readonly name: string | null
  readonly email: string | null
  /** A conta está ativa (convidado bloqueado ao sair do último quadro volta a ser ativo ao ser incluído de novo). */
  readonly active: boolean
  /** Convite por e-mail ainda não aceito (a pessoa não definiu a senha). */
  readonly invitePending: boolean
  readonly addedAt: string
  readonly firstSeenAt: string | null
  readonly lastSeenAt: string | null
  readonly visits: number
}

export type MemberStatus = 'invite-pending' | 'never-entered' | 'entered'

/** Convite pendente > nunca entrou > já entrou: é o que a lista de participantes mostra. */
export function memberStatus(member: BoardMember): MemberStatus {
  if (member.firstSeenAt) return 'entered'
  return member.invitePending ? 'invite-pending' : 'never-entered'
}

export interface ShareInput {
  readonly email: string
  readonly name: string
  /** Vazio = convite por e-mail; preenchido = a pessoa já entra com esta senha. */
  readonly password: string
}

export interface ShareCommand {
  readonly email: string
  readonly name: string | null
  readonly password: string | null
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Espelho da regra do servidor (Supabase exige 10+ caracteres; bcrypt guarda até 72 bytes).
export const SHARE_PASSWORD_MIN = 10
export const SHARE_PASSWORD_MAX_BYTES = 72

export function parsePassword(raw: string): Result<string> {
  if (raw.length < SHARE_PASSWORD_MIN) {
    return err(
      appError('password-too-short', `A senha precisa ter pelo menos ${SHARE_PASSWORD_MIN} caracteres.`),
    )
  }
  if (new TextEncoder().encode(raw).length > SHARE_PASSWORD_MAX_BYTES) {
    return err(
      appError('password-too-long', `A senha pode ter no máximo ${SHARE_PASSWORD_MAX_BYTES} caracteres.`),
    )
  }
  return ok(raw)
}

/** Confere o que a pessoa digitou ao compartilhar. O nome só é exigido para quem ainda não tem conta (o servidor decide). */
export function parseShareInput(input: ShareInput): Result<ShareCommand> {
  const email = input.email.trim().toLowerCase()
  if (!email) return err(appError('email-required', 'Informe o e-mail da pessoa.'))
  if (email.length > 254 || !EMAIL_PATTERN.test(email))
    return err(appError('email-invalid', 'E-mail inválido.'))

  const name = input.name.trim().replace(/\s+/g, ' ')
  if (name !== '' && name.length < 2) return err(appError('name-short', 'O nome é curto demais.'))

  let password: string | null = null
  if (input.password !== '') {
    const parsed = parsePassword(input.password)
    if (!parsed.ok) return parsed
    password = parsed.value
  }
  return ok({ email, name: name === '' ? null : name.slice(0, 120), password })
}

/** Senha forte e fácil de ditar por telefone/WhatsApp: sem caracteres que se confundem (0/O, 1/l/I). */
export function generatePassword(random: (max: number) => number, length = 14): string {
  const alphabet = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  return Array.from({ length }, () => alphabet[random(alphabet.length)]).join('')
}

/** "05/12/2026 14:30" no fuso do navegador (a pessoa quer ver a hora dela, não a do servidor). */
export function formatWhen(iso: string | null): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(date)
}
