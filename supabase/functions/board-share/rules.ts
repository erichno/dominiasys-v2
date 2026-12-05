// Compartilhar um quadro com alguém de fora da equipe — regras PURAS (sem Deno, rede ou banco), testadas
// com Vitest (rules.test.ts). O handler (index.ts) só orquestra: lê o estado, chama estas regras e grava.
//
// A pessoa convidada vira `collaborator`: nenhuma funcionalidade do painel; só o que o banco libera por
// `board_members` (ver quadro e comentar). Quem já é da equipe NÃO entra por aqui — ela já vê os quadros
// pelo painel, conforme as permissões dela.
import {
  parseEmail,
  parseName,
  parseOptionalPassword,
  PASSWORD_MAX_BYTES,
  PASSWORD_MIN_LENGTH,
  type Parsed,
  type Violation,
} from '../users/rules.ts'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type ShareCommand =
  | { readonly action: 'list'; readonly boardId: string }
  | {
      readonly action: 'add'
      readonly boardId: string
      readonly email: string
      /** Obrigatório só quando o e-mail ainda não tem conta. */
      readonly name: string | null
      /** Sem senha = convite por e-mail. */
      readonly password: string | null
    }
  | { readonly action: 'remove' | 'reset'; readonly boardId: string; readonly userId: string }
  | {
      readonly action: 'set_password'
      readonly boardId: string
      readonly userId: string
      readonly password: string
    }

const bad = (message: string, status = 400): { ok: false; error: Violation } => ({
  ok: false,
  error: { status, message },
})
const good = <T>(value: T): Parsed<T> => ({ ok: true, value })

const isUuid = (value: unknown): value is string => typeof value === 'string' && UUID.test(value)

export function parseShareRequest(body: Record<string, unknown>): Parsed<ShareCommand> {
  if (!isUuid(body.board_id)) return bad('Quadro inválido.')
  const boardId = body.board_id

  switch (body.action) {
    case 'list':
      return good({ action: 'list', boardId })

    case 'add': {
      const email = parseEmail(body.email)
      if (!email.ok) return email
      const rawName = String(body.name ?? '').trim()
      let name: string | null = null
      if (rawName !== '') {
        const parsed = parseName(rawName)
        if (!parsed.ok) return parsed
        name = parsed.value
      }
      const password = parseOptionalPassword(body.password)
      if (!password.ok) return password
      return good({ action: 'add', boardId, email: email.value, name, password: password.value })
    }

    case 'remove':
    case 'reset': {
      if (!isUuid(body.user_id)) return bad('Participante inválido.')
      return good({ action: body.action, boardId, userId: body.user_id })
    }

    case 'set_password': {
      if (!isUuid(body.user_id)) return bad('Participante inválido.')
      const password = parseOptionalPassword(body.password)
      if (!password.ok) return password
      if (!password.value) {
        return bad(`A senha precisa ter de ${PASSWORD_MIN_LENGTH} a ${PASSWORD_MAX_BYTES} caracteres.`)
      }
      return good({ action: 'set_password', boardId, userId: body.user_id, password: password.value })
    }

    default:
      return bad('Ação desconhecida.')
  }
}

/** O que fazer com o e-mail informado, dado o perfil que já existe com ele (ou nenhum). */
export type AddPlan =
  | { readonly kind: 'create'; readonly name: string }
  | { readonly kind: 'reuse' }
  | { readonly kind: 'refuse'; readonly violation: Violation }

export function planAdd(
  existing: { role: string; fullName: string | null } | null,
  name: string | null,
): AddPlan {
  if (!existing) {
    return name
      ? { kind: 'create', name }
      : { kind: 'refuse', violation: { status: 400, message: 'Informe o nome da pessoa.' } }
  }
  if (existing.role !== 'collaborator') {
    return {
      kind: 'refuse',
      violation: {
        status: 409,
        message: `Este e-mail é de ${existing.fullName ?? 'alguém'}, da equipe. A equipe já vê os quadros pelo painel; para liberar ou limitar, ajuste as permissões em Usuários.`,
      },
    }
  }
  return { kind: 'reuse' }
}

/** Ao tirar o último quadro de um convidado, o login dele é bloqueado (a conta não fica solta no sistema). */
export const shouldBlockAfterRemoval = (remainingBoards: number): boolean => remainingBoards === 0
