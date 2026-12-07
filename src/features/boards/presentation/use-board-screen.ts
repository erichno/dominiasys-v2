import { useCallback, useEffect, useState } from 'react'
import { useBoards } from './boards-context'
import type { BoardDraft } from '../domain/board'
import {
  withBoard,
  withCardAdded,
  withCardAssignees,
  withCardAttachments,
  withCardChanged,
  withCardLabels,
  withCardMoved,
  withCardRemoved,
  withColumnAdded,
  withColumnChanged,
  withColumnRemoved,
  withLabelAdded,
  type BoardData,
} from '../domain/board-data'
import type { Card, CardChanges, CardType } from '../domain/card'
import type { MovePlan } from '../domain/drag'
import type { BoardLabel } from '../domain/label'
import type { ImportDraft } from '../domain/import-cards'
import type { Person } from '../domain/person'
import { ok, type Result } from '@/shared/kernel/result'

export type BoardScreenState =
  | { readonly status: 'loading' }
  | { readonly status: 'error'; readonly message: string }
  | { readonly status: 'ready'; readonly data: BoardData; readonly people: readonly Person[] }

/**
 * Estado e ações da tela de um quadro. As mudanças são aplicadas na tela por funções puras do domínio e
 * confirmadas pelo servidor; quando o servidor recusa, a tela volta ao que o servidor tem (`reload`).
 */
export function useBoardScreen(boardId: string, options: { trackVisit?: boolean } = {}) {
  const { boards, cards, cardImport } = useBoards()
  const [state, setState] = useState<BoardScreenState>({ status: 'loading' })
  const [problem, setProblem] = useState<string | null>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let active = true
    void Promise.all([boards.load(boardId), boards.people(boardId)]).then(([data, people]) => {
      if (!active) return
      if (!data.ok) return setState({ status: 'error', message: data.error.message })
      // Sem a lista de pessoas o quadro continua útil; só não dá para atribuir responsáveis.
      setState({ status: 'ready', data: data.value, people: people.ok ? people.value : [] })
    })
    return () => {
      active = false
    }
  }, [boards, boardId, tick])

  // Convidado: abrir o quadro registra a entrada (e avisa quem compartilhou). Uma vez por abertura da tela.
  const trackVisit = options.trackVisit ?? false
  useEffect(() => {
    if (trackVisit) void boards.visit(boardId)
  }, [boards, boardId, trackVisit])

  const reload = useCallback(() => setTick((value) => value + 1), [])
  const data = state.status === 'ready' ? state.data : null

  const update = (change: (current: BoardData) => BoardData) =>
    setState((current) => (current.status === 'ready' ? { ...current, data: change(current.data) } : current))

  /** Mostra a falha no topo da tela e devolve o resultado como veio. */
  const report = <T>(result: Result<T>): Result<T> => {
    if (!result.ok) setProblem(result.error.message)
    return result
  }

  const actions = {
    dismissProblem: () => setProblem(null),

    async addCard(
      columnId: string,
      title: string,
      type?: CardType,
      parentId?: string | null,
    ): Promise<Result<Card>> {
      if (!data) return report(await cards.create({ boardId, columnId, title }, []))
      const result = report(await cards.create({ boardId, columnId, title, type, parentId }, data.cards))
      if (result.ok) update((current) => withCardAdded(current, result.value))
      return result
    },

    async moveCard(plan: MovePlan) {
      update((current) => withCardMoved(current, plan, new Date().toISOString()))
      const result = await cards.move(plan)
      if (!report(result).ok) reload()
    },

    /** Sem aviso no topo: quem chama (o painel do card) mostra o erro junto do campo. */
    async changeCard(card: Card, changes: CardChanges): Promise<Result<CardChanges>> {
      const result = await cards.change(card, changes, data?.cards ?? [])
      if (result.ok) update((current) => withCardChanged(current, card.id, result.value))
      return result
    },

    async removeCard(id: string): Promise<Result<void>> {
      const result = await cards.remove(id)
      if (result.ok) update((current) => withCardRemoved(current, id))
      return result
    },

    async toggleLabel(cardId: string, labelId: string) {
      const current = data?.cardLabels[cardId] ?? []
      const on = !current.includes(labelId)
      const next = on ? [...current, labelId] : current.filter((id) => id !== labelId)
      update((snapshot) => withCardLabels(snapshot, cardId, next))
      if (!report(await cards.setLabel(cardId, labelId, on)).ok) reload()
    },

    async assign(cardId: string, next: readonly string[]) {
      const current = data?.cardAssignees[cardId] ?? []
      update((snapshot) => withCardAssignees(snapshot, cardId, next))
      if (!report(await cards.setAssignees(cardId, next, current)).ok) reload()
    },

    /** O painel do card informa quantos anexos ele tem, para o card do quadro mostrar o grampo. */
    setAttachmentCount: (cardId: string, count: number) =>
      update((current) => withCardAttachments(current, cardId, count)),

    async addLabel(name: string, color: string): Promise<Result<BoardLabel>> {
      const result = await boards.addLabel(boardId, name, color)
      if (result.ok) update((current) => withLabelAdded(current, result.value))
      return result
    },

    async addColumn(title: string) {
      const result = report(await boards.addColumn(boardId, title, data?.columns ?? []))
      if (result.ok) update((current) => withColumnAdded(current, result.value))
      return result.ok
    },

    async renameColumn(id: string, title: string) {
      const result = report(await boards.renameColumn(id, title))
      if (result.ok) update((current) => withColumnChanged(current, id, { title: result.value }))
      else reload()
    },

    async setColumnDone(id: string, isDone: boolean) {
      const result = report(await boards.setColumnDone(id, isDone))
      if (result.ok) update((current) => withColumnChanged(current, id, { isDone }))
    },

    async removeColumn(id: string) {
      const result = report(await boards.removeColumn(id))
      if (result.ok) update((current) => withColumnRemoved(current, id))
    },

    /** Cria os cards revisados da importação (tudo ou nada) e recarrega o quadro com eles. */
    async importCards(drafts: readonly ImportDraft[]): Promise<Result<number>> {
      const result = await cardImport.create(boardId, drafts)
      if (result.ok) reload()
      return result
    },

    async saveBoard(draft: BoardDraft): Promise<Result<void>> {
      const result = await boards.update(boardId, draft)
      if (!result.ok) return result
      update((current) => withBoard(current, result.value))
      return ok(undefined)
    },
  }

  return { state, problem, reload, actions }
}

export type BoardScreenActions = ReturnType<typeof useBoardScreen>['actions']
