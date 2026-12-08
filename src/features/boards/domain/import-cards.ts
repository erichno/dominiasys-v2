// Importar uma lista de pendências como cards: a lista vira PROPOSTAS (por IA ou por regras simples) que a
// pessoa revisa na tela; só depois disso os cards são criados. Tudo aqui é puro.
import type { Card, CardPriority } from './card'
import { PRIORITIES } from './card'
import type { BoardColumn } from './column'
import type { Person } from './person'
import { hintText, matchPerson, norm, splitNames } from './person-match'
import { appError, err, ok, type Result } from '@/shared/kernel/result'

export const MAX_IMPORT_TEXT = 15_000
export const MAX_IMPORT_ITEMS = 100
const TITLE_MAX = 120

/** Uso registrado na Central de IA (migration 20261211000000). */
export const IMPORT_PURPOSE = 'quadros.importar'

/** O que o quadro já tem, para a IA/regras reconhecerem colunas, pessoas e pendências repetidas. */
export interface ImportContext {
  readonly columns: readonly BoardColumn[]
  readonly people: readonly Person[]
  readonly openCards: readonly Pick<Card, 'number' | 'title'>[]
  /** AAAA-MM-DD. Prazo no passado não é aceito como prazo. */
  readonly today: string
}

/** Card proposto, editável na revisão. */
export interface ImportDraft {
  readonly title: string
  readonly description: string
  readonly assigneeIds: readonly string[]
  /** Nomes citados no texto que não deu para saber quem são: a tela pede a escolha. */
  readonly assigneeHints: readonly string[]
  /** Nomes reconhecidos por aproximação ("cavichi" → Milena Cavichi): a tela mostra para conferir. */
  readonly assigneeNotes: readonly string[]
  readonly priority: CardPriority
  readonly dueDate: string | null
  readonly columnId: string
  /** Número de um card aberto que parece ser a mesma pendência. */
  readonly duplicateOf: number | null
  /** Trecho do texto original, para conferir. */
  readonly source: string
}

export function checkImportText(raw: string): Result<string> {
  const text = raw.replace(/\r/g, '').trim()
  if (text.length < 3) return err(appError('import-empty', 'Cole a lista de pendências.'))
  if (text.length > MAX_IMPORT_TEXT) {
    return err(
      appError(
        'import-too-long',
        `A lista passou de ${MAX_IMPORT_TEXT.toLocaleString('pt-BR')} caracteres. Divida em partes.`,
      ),
    )
  }
  return ok(text)
}

/** Coluna onde os cards entram quando a proposta não indica: a primeira que não é de concluídos. */
export const defaultColumnId = (columns: readonly BoardColumn[]): string =>
  (columns.find((column) => !column.isDone) ?? columns[0])?.id ?? ''

/** Data de calendário real em AAAA-MM-DD (rejeita 2026-02-31). */
export function validIsoDate(value: unknown): string | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : value
}

const clean = (value: unknown, max: number): string =>
  typeof value === 'string' || typeof value === 'number'
    ? String(value)
        .replace(/[ \t]+/g, ' ')
        .trim()
        .slice(0, max)
    : ''

interface Assignees {
  readonly ids: string[]
  readonly hints: string[]
  readonly notes: string[]
  /** Todos os nomes foram reconhecidos. */
  readonly all: boolean
  /** Nomes sem nenhuma pessoa parecida (não dá nem para sugerir). */
  readonly unknown: number
}

/** Cada nome de uma lista ("Mariana e Erich") reconhecido ou anotado como aviso. */
function resolveNames(names: readonly string[], people: readonly Person[]): Assignees {
  const ids: string[] = []
  const hints: string[] = []
  const notes: string[] = []
  let all = true
  let unknown = 0
  for (const name of names) {
    const match = matchPerson(name, people)
    if (match.person) {
      if (!ids.includes(match.person.id)) ids.push(match.person.id)
      if (match.kind === 'part' || match.kind === 'approx') {
        notes.push(`“${name}” → ${match.person.fullName ?? '—'}`)
      }
    } else {
      all = false
      if (match.candidates.length < 2) unknown++
      hints.push(hintText(name, match.candidates))
    }
  }
  return { ids, hints, notes, all, unknown }
}

/**
 * Valida o que a IA devolveu contra o quadro. Nada é confiado: coluna e pessoa precisam existir, prioridade e
 * prazo são conferidos, nome que a IA escreveu no lugar de um id é reconhecido por aproximação (e se ficar
 * ambíguo vira aviso, nunca um palpite). Título vazio é descartado.
 */
export function resolveAiItems(raw: unknown, context: ImportContext): ImportDraft[] {
  if (!Array.isArray(raw)) return []
  const peopleIds = new Set(context.people.map((p) => p.id))
  const columnIds = new Set(context.columns.map((c) => c.id))
  const openNumbers = new Set(context.openCards.map((c) => c.number))
  const fallback = defaultColumnId(context.columns)
  const drafts: ImportDraft[] = []
  for (const entry of raw.slice(0, MAX_IMPORT_ITEMS)) {
    if (!entry || typeof entry !== 'object') continue
    const item = entry as Record<string, unknown>
    const title = clean(item.title, TITLE_MAX)
    if (!title) continue

    const written = Array.isArray(item.assignees) ? item.assignees.slice(0, 10) : []
    const ids: string[] = []
    const names: string[] = []
    for (const value of written) {
      if (typeof value !== 'string') continue
      if (peopleIds.has(value)) {
        if (!ids.includes(value)) ids.push(value)
      } else if (/^[\p{L}][\p{L}'’. ]{1,59}$/u.test(value.trim())) names.push(...splitNames(clean(value, 80)))
      // O que não é id do quadro nem parece nome (um id inventado) é descartado.
    }
    const resolved = resolveNames(names, context.people)
    for (const id of resolved.ids) if (!ids.includes(id)) ids.push(id)

    const due = validIsoDate(item.dueDate)
    const duplicate = Number(item.duplicateOf)
    drafts.push({
      title,
      description: String(item.description ?? '')
        .replace(/\r/g, '')
        .trim()
        .slice(0, 1500),
      assigneeIds: ids,
      assigneeHints: resolved.hints,
      assigneeNotes: resolved.notes,
      priority: (PRIORITIES as readonly unknown[]).includes(item.priority)
        ? (item.priority as CardPriority)
        : 'medium',
      dueDate: due && due >= context.today ? due : null,
      columnId: typeof item.columnId === 'string' && columnIds.has(item.columnId) ? item.columnId : fallback,
      duplicateOf: Number.isInteger(duplicate) && openNumbers.has(duplicate) ? duplicate : null,
      source: clean(item.source, 200),
    })
  }
  return drafts
}

function isoOf(year: number, month: number, day: number): string | null {
  return validIsoDate(
    `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
  )
}

/**
 * "25/11" ou "25/11/2026" → AAAA-MM-DD, sempre hoje ou depois (dia e mês sem ano que já passaram valem no ano
 * seguinte). Sem ano, só vale com uma palavra de data antes ("até 25/11") ou dia > 12 — senão "1/2 xícara"
 * viraria data.
 */
export function parseDueDate(text: string, today: string): { due: string; match: string } | null {
  const found = /(?<![\d/])(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?(?![\d/])/.exec(text)
  if (!found) return null
  const day = Number(found[1])
  const month = Number(found[2])
  const before = text.slice(0, found.index)
  if (!found[3] && day <= 12 && !/(?:^|\s)(?:até|ate|dia|para|prazo|em|no|data)\s*$/i.test(before))
    return null
  let year = found[3]
    ? found[3].length === 2
      ? 2000 + Number(found[3])
      : Number(found[3])
    : Number(today.slice(0, 4))
  let due = isoOf(year, month, day)
  if (due && !found[3] && due < today) {
    year += 1
    due = isoOf(year, month, day)
  }
  return due && due >= today ? { due, match: found[0] } : null
}

const BULLET = /^\s*(?:[-*•–—]|\d+[.)]|\[[ xX]?\])\s*(?:\[[ xX]?\]\s*)?/
const NAME = "[\\p{L}][\\p{L}.'’ ,&+/]{0,60}?"

function shortTitle(text: string): { title: string; cut: boolean } {
  const first = (text.split(/(?<=[.;!?])\s+|\s[—–]\s|\s-\s/)[0] ?? '').replace(/[.;,:\s]+$/, '')
  let title = first || text
  let cut = title.length < text.replace(/[.;,:\s]+$/, '').length
  if (title.length > 60) {
    const slice = title.slice(0, 60)
    title = slice.slice(0, Math.max(slice.lastIndexOf(' '), 20)).replace(/[,;:\s]+$/, '') + '…'
    cut = true
  }
  return { title: title.charAt(0).toUpperCase() + title.slice(1), cut }
}

/**
 * Separa a lista SEM IA, por regras previsíveis: uma linha = uma pendência; "Nome:", "@nome", "(Nome)" e
 * "responsável: Nome" indicam o responsável ("Mariana:" sozinha numa linha vale para os itens abaixo);
 * "urgente" sobe a prioridade; "25/11" vira prazo.
 */
export function parseListLocal(text: string, context: ImportContext): ImportDraft[] {
  const drafts: ImportDraft[] = []
  const open = new Map(context.openCards.map((c) => [norm(c.title), c.number]))
  const column = defaultColumnId(context.columns)
  let section: string[] = []

  for (const rawLine of text.replace(/\r/g, '').split('\n')) {
    const source = rawLine.trim()
    let line = rawLine.replace(BULLET, '').trim()
    if (line.length < 3) continue

    const header = /^(.{1,60}?):$/.exec(line)
    if (header) {
      const named = resolveNames(splitNames(header[1] ?? ''), context.people)
      section = named.all && named.ids.length > 0 ? named.ids : []
      continue
    }

    const found = { ids: [] as string[], hints: [] as string[], notes: [] as string[] }
    const merge = (r: Pick<Assignees, 'ids' | 'hints' | 'notes'>) => {
      for (const id of r.ids) if (!found.ids.includes(id)) found.ids.push(id)
      found.hints.push(...r.hints)
      found.notes.push(...r.notes)
    }
    // Forte (@, "responsável:"): o que não for reconhecido vira aviso. Fraco: só vale se TODOS os nomes forem
    // reconhecidos (senão é parte do título, ex.: "Ligar para o fornecedor - urgente").
    const take = (pattern: RegExp, strong: boolean) => {
      const m = pattern.exec(line)
      if (!m) return
      const named = resolveNames(splitNames(m[1] ?? ''), context.people)
      if ((named.all && named.ids.length > 0) || (!strong && named.unknown === 0 && named.hints.length > 0)) {
        merge(named)
      } else if (strong) merge(named)
      else return
      line = line.replace(m[0], ' ')
    }
    take(new RegExp(`^(${NAME})\\s*[:\\-–—]\\s+`, 'u'), false)
    for (const m of line.matchAll(/@([\p{L}][\p{L}.'’-]*)/gu)) {
      merge(resolveNames([m[1] ?? ''], context.people))
      line = line.replace(m[0], ' ')
    }
    take(/\(\s*([^()]{1,60}?)\s*\)/u, false)
    take(
      new RegExp(
        `\\b(?:respons[aá]veis|respons[aá]vel|resp\\b\\.?)\\s*[:\\-]?\\s*(${NAME})(?=\\s*(?:[-–—:.;]|$))`,
        'iu',
      ),
      true,
    )

    let priority: CardPriority = 'medium'
    if (/\burgent[ea]s?\b|\burg[êe]ncia\b/i.test(line)) priority = 'urgent'
    else if (/\bprioridade\b|\bpriorit[aá]ri[oa]\b|\bimportante\b/i.test(line)) priority = 'high'

    const due = parseDueDate(line, context.today)
    line = line
      .replace(/\s+/g, ' ')
      .replace(/^[\s:,;–—-]+|[\s,;–—-]+$/g, '')
      .trim()
    if (line.length < 3) continue

    const { title, cut } = shortTitle(line)
    drafts.push({
      title,
      description: cut ? line : '',
      assigneeIds: found.ids.length > 0 ? found.ids : section,
      assigneeHints: found.hints,
      assigneeNotes: found.ids.length > 0 ? found.notes : [],
      priority,
      dueDate: due?.due ?? null,
      columnId: column,
      duplicateOf: open.get(norm(title)) ?? null,
      source: source.slice(0, 200),
    })
    if (drafts.length >= MAX_IMPORT_ITEMS) break
  }
  return drafts
}

/** Dados de um card a criar, como a aplicação os entrega ao repositório. */
export interface NewImportedCard {
  readonly columnId: string
  readonly title: string
  readonly description: string
  readonly priority: CardPriority
  readonly dueDate: string | null
  readonly assigneeIds: readonly string[]
}

/** Confere os itens marcados para criar. Título em branco bloqueia (a tela destaca quais). */
export function toNewCards(drafts: readonly ImportDraft[]): Result<NewImportedCard[]> {
  if (drafts.length === 0) return err(appError('import-none', 'Marque pelo menos uma pendência para criar.'))
  if (drafts.length > MAX_IMPORT_ITEMS) {
    return err(appError('import-too-many', `Crie no máximo ${MAX_IMPORT_ITEMS} cards de cada vez.`))
  }
  const blank = drafts.filter((d) => d.title.trim() === '').length
  if (blank > 0) {
    return err(
      appError(
        'import-title-required',
        `${blank === 1 ? 'Há 1 pendência marcada' : `Há ${blank} pendências marcadas`} sem título. Preencha ou desmarque.`,
      ),
    )
  }
  return ok(
    drafts.map((d) => ({
      columnId: d.columnId,
      title: d.title.trim().slice(0, 200),
      description: d.description.trim(),
      priority: d.priority,
      dueDate: d.dueDate,
      assigneeIds: d.assigneeIds,
    })),
  )
}
