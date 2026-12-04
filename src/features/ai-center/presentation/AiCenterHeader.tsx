import { NavLink } from 'react-router-dom'
import type { Notice } from './use-center-screen'
import { Alert, PageHeader } from '@/shared/ui'

export const PROVIDERS_PATH = '/painel/ia/provedores'
export const MODELS_PATH = '/painel/ia/modelos'

/** Cabeçalho comum das duas áreas da Central de IA, com a troca entre elas e o aviso da última ação. */
export function AiCenterHeader({ description, notice }: { description: string; notice: Notice | null }) {
  return (
    <>
      <PageHeader title="Central de IA" description={description} />
      <nav className="ai-tabs ds-no-print" aria-label="Áreas da Central de IA">
        <NavLink to={PROVIDERS_PATH} className="ai-tabs__link">
          Provedores e chaves
        </NavLink>
        <NavLink to={MODELS_PATH} className="ai-tabs__link">
          Modelos
        </NavLink>
      </nav>
      {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
    </>
  )
}
