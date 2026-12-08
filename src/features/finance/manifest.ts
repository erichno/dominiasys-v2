import { lazy } from 'react'
import { defineFeature } from '@/shared/kernel/feature-manifest'

/** "Finanças" no painel. A chave é a mesma de public.features (migration 20261208000000). */
export const financeManifest = defineFeature({
  key: 'financas',
  label: 'Finanças',
  description: 'Caixa da empresa: lançamentos, extratos, cartões, fundos, metas e balanço do ano',
  navGroup: 'Financeiro',
  nav: [{ to: '/painel/financas', label: 'Finanças' }],
  routes: [{ path: 'financas', component: lazy(() => import('./presentation/FinancePage')) }],
  home: [
    { id: 'a-pagar-no-mes', slot: 'kpi', component: lazy(() => import('./presentation/HomeKpiDue')) },
    {
      id: 'pagamentos-do-mes',
      slot: 'pending',
      component: lazy(() => import('./presentation/HomePayments')),
    },
    { id: 'pagamentos-realizados', slot: 'side', component: lazy(() => import('./presentation/HomeMonth')) },
  ],
})
