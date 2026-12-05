import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { displayName, PANEL_HOME, ROLE_LABELS, useAccess, useAuth } from '@/features/access-control'
import { NotificationsLink } from '@/features/notifications'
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

/**
 * Menu do celular: abre como gaveta sobre a página; fecha ao navegar, com Esc ou tocando fora. Enquanto
 * aberto, a página não rola e o foco vai para a gaveta (e volta ao botão quando ela fecha).
 */
function useMobileMenu() {
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()
  const toggle = useRef<HTMLButtonElement>(null)
  const drawer = useRef<HTMLElement>(null)
  const wasOpen = useRef(false)

  // Navegou: a gaveta fecha (ajuste de estado durante a renderização, sem efeito extra).
  const [lastPath, setLastPath] = useState(pathname)
  if (pathname !== lastPath) {
    setLastPath(pathname)
    setOpen(false)
  }

  useEffect(() => {
    if (open) {
      drawer.current?.focus()
      const previous = document.body.style.overflow
      document.body.style.overflow = 'hidden'
      const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false)
      document.addEventListener('keydown', onKey)
      wasOpen.current = true
      return () => {
        document.body.style.overflow = previous
        document.removeEventListener('keydown', onKey)
      }
    }
    if (wasOpen.current) {
      wasOpen.current = false
      toggle.current?.focus()
    }
  }, [open])

  return { open, setOpen, toggle, drawer }
}

export function WorkspaceLayout({ manifests }: { manifests: readonly FeatureManifest[] }) {
  const { profile, policy } = useAccess()
  const { signOut } = useAuth()
  const groups = useMemo(
    () => visibleNavGroups(manifests, (feature) => policy.can(feature)),
    [manifests, policy],
  )
  const menu = useMobileMenu()

  return (
    <div className="workspace" data-menu-open={menu.open || undefined}>
      <header className="workspace__topbar ds-no-print">
        <NavLink to={PANEL_HOME} end className="workspace__brand" aria-label="Início do painel">
          <BrandLogo size={32} />
        </NavLink>
        <button
          ref={menu.toggle}
          type="button"
          className="workspace__menu-button"
          aria-expanded={menu.open}
          aria-controls="workspace-menu"
          onClick={() => menu.setOpen(!menu.open)}
        >
          <span className="workspace__menu-icon" aria-hidden="true" />
          Menu
        </button>
      </header>

      <div className="workspace__backdrop" aria-hidden="true" onClick={() => menu.setOpen(false)} />

      <aside
        id="workspace-menu"
        ref={menu.drawer}
        tabIndex={-1}
        className="workspace__sidebar"
        aria-label="Menu do painel"
      >
        <div className="workspace__sidebar-head">
          <NavLink to={PANEL_HOME} end className="workspace__brand" aria-label="Início do painel">
            <BrandLogo size={36} />
          </NavLink>
          <Button variant="ghost" size="sm" className="workspace__close" onClick={() => menu.setOpen(false)}>
            Fechar
          </Button>
        </div>
        <nav aria-label="Principal" className="workspace__nav">
          <NavLink to={PANEL_HOME} end className="workspace__link">
            Início
          </NavLink>
          <NotificationsLink className="workspace__link" />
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
