// API pública da feature de clientes. Outras features e o App só importam por aqui.
import './presentation/clients.css'

import { lazy } from 'react'

export { ClientsProvider } from './presentation/ClientsProvider'
export { clientsManifest } from './manifest'
export type { ClientsServices } from './application/services'

/** Ficha cadastral pública (rota fora do painel, sem login). */
export const IntakeFormPage = lazy(() => import('./presentation/IntakeFormPage'))
export { INTAKE_PATH } from './domain/intake'
