// API pública da feature de propostas. Outras features e o App só importam por aqui.
import './presentation/proposals.css'

export { ProposalsProvider } from './presentation/ProposalsProvider'
export { proposalsManifest } from './manifest'
export type { ProposalsServices } from './application/services'
