import { createElement, Suspense } from 'react'
import { Link } from 'react-router-dom'
import { displayName, useAccess } from '@/features/access-control'
import { useValuesPrivacy } from '@/shared/kernel/privacy'
import type { FeatureHomeBlock, FeatureManifest } from '@/shared/kernel/feature-manifest'
import { Alert, Card, Spinner } from '@/shared/ui'

/** Blocos de um espaço do início, das features que a pessoa pode ver, na ordem do registro. */
function blocksOf(manifests: readonly FeatureManifest[], slot: FeatureHomeBlock['slot']) {
  return manifests.flatMap((manifest) =>
    (manifest.home ?? [])
      .filter((block) => block.slot === slot)
      .map((block) => ({ key: `${manifest.key}:${block.id}`, block })),
  )
}

function Blocks({ items }: { items: ReturnType<typeof blocksOf> }) {
  return (
    <>
      {items.map(({ key, block }) => (
        <Suspense key={key} fallback={<Spinner />}>
          {createElement(block.component)}
        </Suspense>
      ))}
    </>
  )
}

function EyeIcon({ off }: { off: boolean }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
      {off && <path d="M3 3l18 18" />}
    </svg>
  )
}

export function DashboardPage({ manifests }: { manifests: readonly FeatureManifest[] }) {
  const { profile, policy } = useAccess()
  const available = manifests.filter((manifest) => policy.can(manifest.key))
  const kpis = blocksOf(available, 'kpi')
  const pending = blocksOf(available, 'pending')
  const side = blocksOf(available, 'side')
  const { hidden, toggle } = useValuesPrivacy()
  const hasValues = kpis.length + pending.length + side.length > 0

  return (
    <div className="dashboard">
      <header className="dashboard__head">
        <div>
          <h1>Olá, {displayName(profile).split(' ')[0]}</h1>
          <p className="dashboard__lead">Inteligência que transforma. Resultados que dominam.</p>
        </div>
        {hasValues && (
          <button
            type="button"
            className="dashboard__eye"
            onClick={toggle}
            aria-pressed={hidden}
            aria-label={hidden ? 'Mostrar valores' : 'Ocultar valores'}
            title={hidden ? 'Mostrar valores' : 'Ocultar valores (para mostrar a tela sem expor números)'}
          >
            <EyeIcon off={hidden} />
          </button>
        )}
      </header>

      {kpis.length > 0 && (
        <section className="dashboard__kpis" aria-label="Números do mês">
          <Blocks items={kpis} />
        </section>
      )}

      {(pending.length > 0 || side.length > 0) && (
        <div className="dashboard__home">
          {pending.length > 0 && (
            <section className="dashboard__attention" aria-labelledby="dashboard-attention">
              <h2 id="dashboard-attention">Precisa da sua atenção</h2>
              <Blocks items={pending} />
            </section>
          )}
          {side.length > 0 && (
            <div className="dashboard__side">
              <Blocks items={side} />
            </div>
          )}
        </div>
      )}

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
