import type { ReactNode } from 'react'
import { FinanceContext } from './finance-context'
import type { FinanceApi } from '../application/finance-api'

/** Entrega os casos de uso de Finanças às telas. A raiz de composição (src/app) fornece a `api`. */
export function FinanceProvider({ api, children }: { api: FinanceApi; children: ReactNode }) {
  return <FinanceContext.Provider value={api}>{children}</FinanceContext.Provider>
}
