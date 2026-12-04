import type { BoardDraft } from './board'
import { BOARD_TYPES } from './board'
import { appError, err, ok, type Result } from '@/shared/kernel/result'

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/
const HTTP_URL = /^https?:\/\/\S+$/i

function text(value: string, label: string, max: number, required = true): Result<string> {
  const trimmed = value.trim()
  if (required && trimmed === '') return err(appError('required', `Informe ${label}.`))
  if (trimmed.length > max)
    return err(
      appError('too-long', `${label.charAt(0).toUpperCase()}${label.slice(1)} aceita até ${max} caracteres.`),
    )
  return ok(trimmed)
}

export const parseBoardTitle = (value: string) => text(value, 'o nome do quadro', 80)
export const parseColumnTitle = (value: string) => text(value, 'o nome da coluna', 60)
export const parseCardTitle = (value: string) => text(value, 'o título do card', 200)
export const parseCardDescription = (value: string) => text(value, 'a descrição', 10000, false)
export const parseChecklistTitle = (value: string) => text(value, 'o item', 200)
export const parseComment = (value: string) => text(value, 'o comentário', 2000)

export function parseColor(value: string): Result<string> {
  return HEX_COLOR.test(value) ? ok(value.toLowerCase()) : err(appError('color-invalid', 'Cor inválida.'))
}

export function parseLabel(name: string, color: string): Result<{ name: string; color: string }> {
  const parsedName = text(name, 'o nome do rótulo', 40)
  if (!parsedName.ok) return parsedName
  const parsedColor = parseColor(color)
  if (!parsedColor.ok) return parsedColor
  return ok({ name: parsedName.value, color: parsedColor.value })
}

/** Valida e normaliza o formulário do quadro. Link vazio vira `null`. */
export function parseBoardDraft(draft: BoardDraft): Result<BoardDraft> {
  const title = parseBoardTitle(draft.title)
  if (!title.ok) return title
  const description = text(draft.description, 'a descrição', 500, false)
  if (!description.ok) return description
  const color = parseColor(draft.color)
  if (!color.ok) return color
  if (!BOARD_TYPES.includes(draft.type)) return err(appError('type-invalid', 'Tipo de quadro inválido.'))
  const link = (draft.accessLink ?? '').trim()
  if (link !== '' && !HTTP_URL.test(link)) {
    return err(appError('link-invalid', 'O link de acesso precisa começar com http:// ou https://.'))
  }
  return ok({
    title: title.value,
    description: description.value,
    type: draft.type,
    color: color.value,
    accessLink: link === '' ? null : link,
  })
}
