import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { App } from './app/App'
import { composeServices } from './app/composition-root'
import { readConfig } from './app/config'
import { AuthProvider } from '@/features/access-control'
import { AiCenterProvider } from '@/features/ai-center'
import { BoardsProvider } from '@/features/boards'
import { ClientsProvider } from '@/features/clients'
import { CompanyProvider } from '@/features/company'
import { ContractsProvider } from '@/features/contracts'
import { FinanceProvider } from '@/features/finance'
import { NotificationsProvider } from '@/features/notifications'
import { ProposalsProvider } from '@/features/proposals'
import { SiteAnalyticsProvider } from '@/features/site-analytics'
import { TemplateAssistantProvider } from '@/features/template-assistant'
import './shared/ui' // tokens e estilos do design system (provisório)

const container = document.getElementById('root')
if (!container) throw new Error('Elemento #root não encontrado.')
const root = createRoot(container)

const configResult = readConfig(import.meta.env)

if (!configResult.ok) {
  // Falha cedo e dizendo o que falta, em vez de um login que "não faz nada".
  root.render(
    <div className="access-fullscreen" role="alert">
      <h1>Configuração incompleta</h1>
      <p>
        Defina {configResult.missing.join(' e ')} em <code>.env.local</code> (veja <code>.env.example</code>)
        e reinicie o servidor.
      </p>
    </div>,
  )
} else {
  const services = composeServices(configResult.config, window.location.origin)
  root.render(
    <StrictMode>
      <BrowserRouter>
        <AuthProvider services={services.accessControl}>
          <AiCenterProvider services={services.aiCenter}>
            <BoardsProvider services={services.boards}>
              <ClientsProvider services={services.clients}>
                <ProposalsProvider services={services.proposals}>
                  <ContractsProvider services={services.contracts}>
                    <CompanyProvider services={services.company}>
                      <TemplateAssistantProvider services={services.templateAssistant}>
                        <NotificationsProvider services={services.notifications}>
                          <FinanceProvider api={services.finance}>
                            <SiteAnalyticsProvider services={services.siteAnalytics}>
                              <App contactUrl={configResult.config.contactUrl} />
                            </SiteAnalyticsProvider>
                          </FinanceProvider>
                        </NotificationsProvider>
                      </TemplateAssistantProvider>
                    </CompanyProvider>
                  </ContractsProvider>
                </ProposalsProvider>
              </ClientsProvider>
            </BoardsProvider>
          </AiCenterProvider>
        </AuthProvider>
      </BrowserRouter>
    </StrictMode>,
  )
}
