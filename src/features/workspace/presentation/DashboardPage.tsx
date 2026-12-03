import { Link } from 'react-router-dom'
import { displayName, useAccess } from '@/features/access-control'
import type { FeatureManifest } from '@/shared/kernel/feature-manifest'
import { Alert, Card } from '@/shared/ui'

export function DashboardPage({ manifests }: { manifests: readonly FeatureManifest[] }) {
  const { profile, policy } = useAccess()
  const available = manifests.filter((manifest) => policy.can(manifest.key))

  return (
    <div className="dashboard">
      <header>
        <h1>Olá, {displayName(profile).split(' ')[0]}</h1>
        <p className="dashboard__lead">Inteligência que transforma. Resultados que dominam.</p>
      </header>

      {available.length === 0 ? (
        <Alert tone="info">
          Seu acesso ainda não inclui nenhuma área. Peça a um administrador para liberar o que você precisa.
        </Alert>
      ) : (
        <ul className="dashboard__grid">
          {available.map((manifest) => (
            <li key={manifest.key}>
              <Card className="dashboard__card">
                <h2>
                  <Link to={manifest.nav[0]?.to ?? '/painel'}>{manifest.label}</Link>
                </h2>
                <p>{manifest.description}</p>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
