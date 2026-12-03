import { Suspense, useMemo } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { displayName, PANEL_HOME, ROLE_LABELS, useAccess, useAuth } from '@/features/access-control'
import type { FeatureManifest } from '@/shared/kernel/feature-manifest'
import { Badge, BrandLogo, Button, Spinner } from '@/shared/ui'

/** Agrupa os itens de menu das features que a pessoa pode ver, preservando a ordem dos manifests. */
function visibleNavGroups(manifests: readonly FeatureManifest[], can: (feature: string) => boolean) {
  const groups = new Map<string, { to: string; label: string }[]>()
  for (const manifest of manifests) {
    if (!can(manifest.key)) continue
    groups.set(manifest.navGroup, [...(groups.get(manifest.navGroup) ?? []), ...manifest.nav])
  }
  return [...groups.entries()]
}

export function WorkspaceLayout({ manifests }: { manifests: readonly FeatureManifest[] }) {
  const { profile, policy } = useAccess()
  const { signOut } = useAuth()
  const groups = useMemo(
    () => visibleNavGroups(manifests, (feature) => policy.can(feature)),
    [manifests, policy],
  )

  return (
    <div className="workspace">
      <aside className="workspace__sidebar">
        <NavLink to={PANEL_HOME} end className="workspace__brand" aria-label="Início do painel">
          <BrandLogo size={36} />
        </NavLink>
        <nav aria-label="Principal" className="workspace__nav">
          <NavLink to={PANEL_HOME} end className="workspace__link">
            Início
          </NavLink>
          {groups.map(([group, items]) => (
            <div key={group} className="workspace__group">
              <p className="workspace__group-title">{group}</p>
              {items.map((item) => (
                <NavLink key={item.to} to={item.to} className="workspace__link">
                  {item.label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="workspace__user">
          <div>
            <strong>{displayName(profile)}</strong>
            <div>
              <Badge tone="brand">{ROLE_LABELS[profile.role]}</Badge>
            </div>
          </div>
          <Button variant="ghost" size="sm" onClick={() => void signOut()}>
            Sair
          </Button>
        </div>
      </aside>
      <main className="workspace__content">
        <Suspense fallback={<Spinner />}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  )
}
