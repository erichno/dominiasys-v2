// Dados de Finanças que o início do painel usa em vários blocos (faixa de números, pendências, pagamentos do mês).
// Uma única leitura alimenta todos; marcar como pago atualiza todos de uma vez.
import { useCallback, useEffect, useSyncExternalStore } from 'react'
import type { FinanceApi } from '../application/finance-api'
import { todayIso, type DuePayment, type PaidPayment, type ReceivedSummary } from '../domain/finance'
import { useFinance } from './finance-context'

type State = {
  loaded: boolean
  error: string | null
  due: DuePayment[]
  paid: PaidPayment[]
  /** null = a aplicação não tem módulo de recebimentos de clientes. */
  received: ReceivedSummary | null
  receivedError: string | null
}

let state: State = { loaded: false, error: null, due: [], paid: [], received: null, receivedError: null }
let inflight: Promise<void> | null = null
const listeners = new Set<() => void>()
const emit = (next: Partial<State>) => {
  state = { ...state, ...next }
  listeners.forEach((l) => l())
}
const message = (reason: unknown, fallback: string) => (reason instanceof Error ? reason.message : fallback)

function reloadHomeFinance(fin: FinanceApi): Promise<void> {
  if (inflight) return inflight
  const today = todayIso()
  inflight = (async () => {
    const [due, paid, received] = await Promise.allSettled([
      fin.loadDuePayments(today),
      fin.loadMonthPaid(today),
      fin.loadMonthReceived(today),
    ])
    const failed = [due, paid].find((r) => r.status === 'rejected')
    emit({
      loaded: true,
      error: failed ? message(failed.reason, 'Não foi possível ler os pagamentos.') : null,
      due: due.status === 'fulfilled' ? due.value : state.due,
      paid: paid.status === 'fulfilled' ? paid.value : state.paid,
      received: received.status === 'fulfilled' ? received.value : state.received,
      receivedError:
        received.status === 'rejected'
          ? message(received.reason, 'Não foi possível ler os recebimentos.')
          : null,
    })
  })().finally(() => {
    inflight = null
  })
  return inflight
}

const subscribe = (cb: () => void) => {
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}

export function useHomeFinance() {
  const fin = useFinance()
  const snap = useSyncExternalStore(subscribe, () => state)
  useEffect(() => {
    if (!state.loaded && !inflight) void reloadHomeFinance(fin)
  }, [fin])
  const retry = useCallback(() => reloadHomeFinance(fin), [fin])
  /** Marca como pago e recarrega tudo (o item sai de "a pagar" e entra em "pagos no mês"). Lança erro para a linha mostrar. */
  const payHomeEntry = useCallback(
    async (id: string) => {
      await fin.setEntryStatus(id, 'pago')
      await reloadHomeFinance(fin)
    },
    [fin],
  )
  return { ...snap, retry, payHomeEntry }
}
