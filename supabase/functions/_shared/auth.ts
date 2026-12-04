// Autenticação e permissão das Edge Functions do painel, no MESMO critério do banco (public.has_perm).
//
//   const auth = await requirePerm(req, 'usuarios', 1)
//   if (!auth) return json({ error: 'Sem permissão' }, 403)
//   // auth.userId · auth.asUser (cliente com o token de quem chamou: respeita RLS) · auth.admin (chave de serviço)
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'

export interface AuthedCall {
  userId: string
  email: string | null
  asUser: SupabaseClient
  admin: SupabaseClient
}

const env = (key: string) => Deno.env.get(key)!

/** Quem chama precisa estar logado e ter pelo menos `level` (1 ver, 2 editar) na funcionalidade. */
export async function requirePerm(
  req: Request,
  feature: string,
  level: 1 | 2 = 2,
): Promise<AuthedCall | null> {
  const asUser = userClient(req)
  const { data: me } = await asUser.auth.getUser()
  if (!me.user) return null
  if (!(await hasPerm(asUser, feature, level))) return null
  return { userId: me.user.id, email: me.user.email ?? null, asUser, admin: adminClient() }
}

/** Qualquer pessoa logada com perfil ativo (recursos oferecidos a todo o painel, como a transcrição). */
export async function requireActiveUser(req: Request): Promise<AuthedCall | null> {
  const asUser = userClient(req)
  const { data: me } = await asUser.auth.getUser()
  if (!me.user) return null
  const admin = adminClient()
  const { data: profile } = await admin.from('profiles').select('active').eq('id', me.user.id).maybeSingle()
  if (profile?.active !== true) return null
  return { userId: me.user.id, email: me.user.email ?? null, asUser, admin }
}

function userClient(req: Request): SupabaseClient {
  return createClient(env('SUPABASE_URL'), env('SUPABASE_ANON_KEY'), {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false },
  })
}

function adminClient(): SupabaseClient {
  return createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false },
  })
}

export async function hasPerm(asUser: SupabaseClient, feature: string, level: 1 | 2): Promise<boolean> {
  const { data } = await asUser.rpc('has_perm', { p_feature: feature, p_level: level })
  return data === true
}
