// API pública da feature de clientes. Outras features e o App só importam por aqui.
import './presentation/clients.css'

export { ClientsProvider } from './presentation/ClientsProvider'
export { clientsManifest } from './manifest'
export type { ClientsServices } from './application/services'
