import type { ReactNode } from 'react'

interface PageHeaderProps {
  title: string
  description?: ReactNode
  /** Link de volta, acima do título. */
  back?: ReactNode
  /** Ações da página (botões), à direita. */
  actions?: ReactNode
}

export function PageHeader({ title, description, back, actions }: PageHeaderProps) {
  return (
    <header className="ds-page-head ds-no-print">
      <div>
        {back && <div className="ds-page-head__back">{back}</div>}
        <h1>{title}</h1>
        {description && <p className="ds-muted">{description}</p>}
      </div>
      {actions && <div className="ds-actions">{actions}</div>}
    </header>
  )
}
