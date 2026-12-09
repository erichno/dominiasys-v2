// API pública de Acessos. Outras features e o App só importam por aqui.
//
// Mede as visitas ao site público (página principal, login, ficha cadastral) sem cookies e sem IP, e mostra no
// painel quem visita, de onde vem, em que aparelho e quantos viram contato.
import './presentation/site-analytics.css'

export { SiteAnalyticsProvider } from './presentation/SiteAnalyticsProvider'
export { PageTracker } from './presentation/PageTracker'
export { siteAnalyticsManifest } from './manifest'
export type { SiteAnalyticsServices } from './application/services'
