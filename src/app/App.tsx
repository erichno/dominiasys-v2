import { createElement, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { featureManifests } from './feature-registry'
import {
  LoginPage,
  PANEL_HOME,
  ProtectedRoute,
  RequirePermission,
  SetPasswordPage,
} from '@/features/access-control'
import { INTAKE_PATH, IntakeFormPage } from '@/features/clients'
import { LandingPage } from '@/features/landing'
import { DashboardPage, NotFoundPage, WorkspaceLayout } from '@/features/workspace'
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
      <Routes>
        <Route path="/" element={<LandingPage contactUrl={contactUrl} />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/definir-senha" element={<SetPasswordPage />} />
        {/* Pública: o cliente preenche a ficha cadastral sem login. */}
        <Route path={INTAKE_PATH} element={<IntakeFormPage />} />

        <Route element={<ProtectedRoute />}>
          <Route path={PANEL_HOME} element={<WorkspaceLayout manifests={featureManifests} />}>
            <Route index element={<DashboardPage manifests={featureManifests} />} />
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
