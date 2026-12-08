import { createContext, useContext } from 'react'
import type { FinanceApi } from '../application/finance-api'

export const FinanceContext = createContext<FinanceApi | undefined>(undefined)

export function useFinance(): FinanceApi {
  const api = useContext(FinanceContext)
  if (!api) throw new Error('useFinance deve ser usado dentro de <FinanceProvider>.')
  return api
}
