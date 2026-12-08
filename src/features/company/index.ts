// API pública da feature de dados da empresa. Outras features e o App só importam por aqui.
import './presentation/company.css'

export { CompanyProvider } from './presentation/CompanyProvider'
export { companyManifest } from './manifest'
export type { CompanyServices } from './application/services'
