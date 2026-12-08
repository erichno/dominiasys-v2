import type { ImportDraft } from '../domain/import-cards'

/** Item em revisão: a proposta + o que a pessoa decidiu (criar ou não). */
export interface ImportRow extends ImportDraft {
  readonly key: number
  readonly include: boolean
}

let rowKey = 0

/** Propostas viram linhas de revisão; repetida de um card que já existe começa desmarcada (a pessoa decide). */
export const toRows = (drafts: readonly ImportDraft[]): ImportRow[] =>
  drafts.map((draft) => ({ ...draft, key: ++rowKey, include: draft.duplicateOf === null }))

export const blankRow = (columnId: string): ImportRow => ({
  key: ++rowKey,
  include: true,
  title: '',
  description: '',
  assigneeIds: [],
  assigneeHints: [],
  assigneeNotes: [],
  priority: 'medium',
  dueDate: null,
  columnId,
  duplicateOf: null,
  source: '',
})
