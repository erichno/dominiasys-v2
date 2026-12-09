import { createElement, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { featureManifests } from './feature-registry'
import {
  GUEST_HOME,
  LoginPage,
  PANEL_HOME,
  ProtectedRoute,
  RequireAudience,
  RequirePermission,
  SetPasswordPage,
} from '@/features/access-control'
import { GuestBoardPage, GuestBoardsPage } from '@/features/boards'
import { INTAKE_PATH, IntakeFormPage } from '@/features/clients'
import { LandingPage } from '@/features/landing'
import { NotificationsPage } from '@/features/notifications'
import { PageTracker } from '@/features/site-analytics'
import { DashboardPage, GuestLayout, NotFoundPage, WorkspaceLayout } from '@/features/workspace'
import { Spinner } from '@/shared/ui'

export function App({ contactUrl }: { contactUrl: string | null }) {
  return (
    <Suspense
      fallback={
        <div className="access-fullscreen">
          <Spinner />
        </div>
      }
    >
      <PageTracker />
      <Routes>
        <Route path="/" element={<LandingPage contactUrl={contactUrl} />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/definir-senha" element={<SetPasswordPage />} />
        {/* Pública: o cliente preenche a ficha cadastral sem login. */}
        <Route path={INTAKE_PATH} element={<IntakeFormPage />} />

        <Route element={<ProtectedRoute />}>
          {/* Quadros compartilhados: a área de quem não é da equipe. */}
          <Route
            path={GUEST_HOME}
            element={
              <RequireAudience audience="guest">
                <GuestLayout />
              </RequireAudience>
            }
          >
            <Route index element={<GuestBoardsPage />} />
            <Route path=":id" element={<GuestBoardPage />} />
            <Route path="*" element={<Navigate to={GUEST_HOME} replace />} />
          </Route>

          <Route
            path={PANEL_HOME}
            element={
              <RequireAudience audience="team">
                <WorkspaceLayout manifests={featureManifests} />
              </RequireAudience>
            }
          >
            <Route index element={<DashboardPage manifests={featureManifests} />} />
            <Route path="notificacoes" element={<NotificationsPage />} />
            {featureManifests.flatMap((manifest) =>
              manifest.routes.map((route) => (
                <Route
                  key={`${manifest.key}:${route.path}`}
                  path={route.path}
                  element={
                    <RequirePermission feature={manifest.key}>
                      {createElement(route.component)}
                    </RequirePermission>
                  }
                />
              )),
            )}
            <Route path="*" element={<Navigate to={PANEL_HOME} replace />} />
          </Route>
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  )
}
