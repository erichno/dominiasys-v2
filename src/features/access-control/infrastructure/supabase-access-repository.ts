import type { AccessRepository } from '../application/ports'
import type { AccessContext } from '../domain/access-context'
import { AccessPolicy } from '../domain/access-policy'
import type { FeatureInfo } from '../domain/feature'
import { isProfileRole, type ProfileRole } from '../domain/role'
import type { SupabaseClient } from '@/shared/infrastructure/supabase-client'
import { appError, err, ok } from '@/shared/kernel/result'

interface ProfileRow {
  id: string
  full_name: string | null
  email: string | null
  role: string
  active: boolean
}

interface MyPermissionsPayload {
  role?: string | null
  perms?: Record<string, unknown> | null
  features?: { key: string; label: string; hint: string; position: number; superadmin_only: boolean }[] | null
}

const loadFailed = () => err(appError('access-load-failed', 'Não foi possível carregar o seu acesso.'))

export class SupabaseAccessRepository implements AccessRepository {
  private readonly client: SupabaseClient

  constructor(client: SupabaseClient) {
    this.client = client
  }

  async loadAccessContext() {
    const { data: sessionData } = await this.client.auth.getSession()
    const userId = sessionData.session?.user.id
    if (!userId) return err(appError('no-session', 'Sessão expirada. Entre novamente.'))

    const [profileResult, permissionsResult] = await Promise.all([
      this.client
        .from('profiles')
        .select('id, full_name, email, role, active')
        .eq('id', userId)
        .maybeSingle<ProfileRow>(),
      this.client.rpc('my_permissions'),
    ])

    const row = profileResult.data
    const payload = permissionsResult.data as MyPermissionsPayload | null
    if (profileResult.error || permissionsResult.error || !row || !payload) return loadFailed()
    if (!isProfileRole(row.role)) return loadFailed()

    const role: ProfileRole = row.role
    const features: FeatureInfo[] = (payload.features ?? []).map((f) => ({
      key: f.key,
      label: f.label,
      hint: f.hint,
      position: f.position,
      superadminOnly: f.superadmin_only,
    }))

    const context: AccessContext = {
      profile: { id: row.id, fullName: row.full_name, email: row.email, role, active: row.active },
      policy: new AccessPolicy(role, payload.perms ?? {}),
      features,
    }
    return ok(context)
  }
}
