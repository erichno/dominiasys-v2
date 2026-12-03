import { lazy } from 'react'
import { defineFeature } from '@/shared/kernel/feature-manifest'

/** "Usuários e permissões" no painel. A chave é a mesma de public.features (migration 20261203000100). */
export const accessControlManifest = defineFeature({
  key: 'usuarios',
  label: 'Usuários e permissões',
  description: 'Criar equipe e definir acessos',
  navGroup: 'Administração',
  nav: [{ to: '/painel/usuarios', label: 'Usuários' }],
  routes: [{ path: 'usuarios', component: lazy(() => import('./presentation/users/UsersPage')) }],
})
