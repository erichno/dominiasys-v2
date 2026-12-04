// API pública da feature de contratos. Outras features e o App só importam por aqui.
import './presentation/contracts.css'

export { ContractsProvider } from './presentation/ContractsProvider'
export { contractsManifest } from './manifest'
export type { ContractsServices } from './application/services'
