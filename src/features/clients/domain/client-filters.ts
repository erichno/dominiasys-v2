import type { Client, ClientStage } from './client'
import { onlyDigits } from '@/shared/kernel/document'

export interface ClientFilter {
  readonly query: string
  /** `''` = todas as situações. */
  readonly stage: ClientStage | ''
  readonly showArchived: boolean
}

export const NO_CLIENT_FILTER: ClientFilter = { query: '', stage: '', showArchived: false }

/** Minúsculas e sem acento: "Itaú" encontra "itau". */
const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

export function filterClients(clients: readonly Client[], filter: ClientFilter): Client[] {
  const query = fold(filter.query.trim())
  const digits = onlyDigits(filter.query)
  return clients.filter((client) => {
    if (client.archived && !filter.showArchived) return false
    if (filter.stage && client.stage !== filter.stage) return false
    if (query === '') return true
    const haystack = fold([client.name, client.email, client.segment, client.city].join(' '))
    return haystack.includes(query) || (digits.length >= 3 && client.document.includes(digits))
  })
}
