import { NavLink } from 'react-router-dom'
import type { Notice } from './use-center-screen'
import { Alert, PageHeader } from '@/shared/ui'

export const PROVIDERS_PATH = '/painel/ia/provedores'
export const MODELS_PATH = '/painel/ia/modelos'
export const PROMPTS_PATH = '/painel/ia/prompts'
export const CONSUMPTION_PATH = '/painel/ia/consumo'
export const PRICES_PATH = '/painel/ia/precos'

const AREAS = [
  { to: PROVIDERS_PATH, label: 'Provedores e chaves' },
  { to: MODELS_PATH, label: 'Modelos' },
  { to: PROMPTS_PATH, label: 'Prompts' },
  { to: CONSUMPTION_PATH, label: 'Consumo' },
  { to: PRICES_PATH, label: 'Preços' },
] as const

/** Cabeçalho comum das áreas da Central de IA, com a troca entre elas e o aviso da última ação. */
export function AiCenterHeader({ description, notice }: { description: string; notice: Notice | null }) {
  return (
    <>
      <PageHeader title="Central de IA" description={description} />
      <nav className="ai-tabs ds-no-print" aria-label="Áreas da Central de IA">
        {AREAS.map((area) => (
          <NavLink key={area.to} to={area.to} className="ai-tabs__link">
            {area.label}
          </NavLink>
        ))}
      </nav>
      {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
    </>
  )
}
