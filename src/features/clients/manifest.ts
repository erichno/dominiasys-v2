import { lazy } from 'react'
import { defineFeature } from '@/shared/kernel/feature-manifest'

/** "Clientes" no painel. A chave é a mesma de public.features (migration 20261205000000). */
export const clientsManifest = defineFeature({
  key: 'clientes',
  label: 'Clientes',
  description: 'Cadastro de empresas, pessoas e contatos',
  navGroup: 'Comercial',
  nav: [{ to: '/painel/clientes', label: 'Clientes' }],
  routes: [
    { path: 'clientes', component: lazy(() => import('./presentation/ClientsPage')) },
    { path: 'clientes/fichas', component: lazy(() => import('./presentation/IntakesPage')) },
    { path: 'clientes/:id', component: lazy(() => import('./presentation/ClientPage')) },
  ],
})
