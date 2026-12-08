// Gestão de usuários do painel.
//
// POST { action: 'list' }                                        → equipe (exige "usuarios" nível ver)
// POST { action: 'create', email, name, role, password?, permissions? } → cria (com senha) ou convida (sem senha)
// POST { action: 'update', id, name?, role?, permissions? }      → perfil e permissões por funcionalidade
// POST { action: 'set_active', id, active }                      → desativa/reativa o acesso
// POST { action: 'reset', id }                                   → envia link para criar nova senha
// (as quatro últimas exigem "usuarios" nível editar)
//
// Regras de governança em ./rules.ts. Toda mudança fica em public.access_audit_log.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { hasPerm, requirePerm, type AuthedCall } from '../_shared/auth.ts'
import { allowedOrigins, corsHeaders } from '../_shared/cors.ts'
import { jsonResponse, readJsonBody } from '../_shared/http.ts'
import {
  checkCreate,
  checkReset,
  checkSetActive,
  checkUpdate,
  parseEmail,
  parseName,
  parseOptionalPassword,
  parseRole,
  sanitizePermissions,
  type Actor,
  type Role,
  type Target,
  isRole,
  ROLES,
} from './rules.ts'

// Conta "desativada" = banida por ~100 anos no Auth (impede novo login e renovação do token)
// + profiles.active = false (corta as permissões na hora, sem esperar o token expirar).
const BAN_FOREVER = '876000h'

Deno.serve(async (req) => {
  const origin = req.headers.get('Origin') ?? ''
  const cors = corsHeaders(origin)
  const json = (body: unknown, status = 200) => jsonResponse(body, status, cors)

  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Método não permitido.' }, 405)

  try {
    const auth = await requirePerm(req, 'usuarios', 1)
    if (!auth) return json({ error: 'Sem permissão.' }, 403)

    const body = await readJsonBody(req)
    if (!body) return json({ error: 'Requisição inválida ou grande demais.' }, 400)

    if (body.action === 'list') return json(await listMembers(auth))

    // Daqui em diante só quem EDITA "usuarios".
    if (!(await hasPerm(auth.asUser, 'usuarios', 2))) return json({ error: 'Sem permissão.' }, 403)

    const { data: actorRow } = await auth.admin.from('profiles').select('role').eq('id', auth.userId).single()
    if (!actorRow || !isRole(actorRow.role)) return json({ error: 'Sem permissão.' }, 403)
    const actor: Actor = { id: auth.userId, role: actorRow.role }
    const redirectTo = allowedOrigins().includes(origin) ? `${origin}/definir-senha` : undefined

    switch (body.action) {
      case 'create':
        return await createMember(auth, actor, body, redirectTo, json)
      case 'update':
        return await updateMember(auth, actor, body, json)
      case 'set_active':
        return await setActive(auth, actor, body, json)
      case 'reset':
        return await resetPassword(auth, actor, body, redirectTo, json)
      default:
        return json({ error: 'Ação desconhecida.' }, 400)
    }
  } catch (error) {
    console.error('users:', error)
    return json({ error: 'Erro interno.' }, 500)
  }
})

type Json = (body: unknown, status?: number) => Response

async function listMembers({ admin, userId }: AuthedCall) {
  const { data: profiles, error } = await admin
    .from('profiles')
    .select('id, full_name, email, role, permissions, active, created_at')
    // Convidados de quadros (collaborator) não são equipe: aparecem no compartilhamento do quadro, não aqui.
    .in('role', ROLES)
    .order('role')
    .order('full_name')
  if (error) throw error
  const { data: authUsers, error: listError } = await admin.auth.admin.listUsers({ perPage: 1000 })
  if (listError) throw listError
  const lastSignIn = new Map(authUsers.users.map((u) => [u.id, u.last_sign_in_at ?? null]))
  return (profiles ?? []).map((p) => ({
    ...p,
    last_sign_in_at: lastSignIn.get(p.id) ?? null,
    is_me: p.id === userId,
  }))
}

async function loadTarget(
  admin: SupabaseClient,
  id: unknown,
): Promise<(Target & { email: string | null }) | null> {
  if (typeof id !== 'string') return null
  const { data } = await admin.from('profiles').select('id, role, email').eq('id', id).maybeSingle()
  return data && isRole(data.role) ? { id: data.id, role: data.role, email: data.email } : null
}

async function countActiveSuperadmins(admin: SupabaseClient): Promise<number> {
  const { count } = await admin
    .from('profiles')
    .select('id', { count: 'exact', head: true })
    .eq('role', 'superadmin')
    .eq('active', true)
  return count ?? 0
}

async function knownFeatures(admin: SupabaseClient): Promise<Set<string>> {
  const { data, error } = await admin.from('features').select('key').eq('superadmin_only', false)
  if (error) throw error
  return new Set((data ?? []).map((f: { key: string }) => f.key))
}

type AuditAction =
  | 'user.created'
  | 'user.invited'
  | 'user.role_changed'
  | 'user.permissions_changed'
  | 'user.name_changed'
  | 'user.deactivated'
  | 'user.reactivated'
  | 'user.password_reset_sent'

/** Auditoria é gravada depois da ação; se falhar, registra no log da função (a ação já valeu). */
async function audit(
  { admin, userId, email }: AuthedCall,
  action: AuditAction,
  target: { id: string; email: string | null },
  details: Record<string, unknown> = {},
) {
  const { error } = await admin.from('access_audit_log').insert({
    actor_id: userId,
    actor_email: email,
    action,
    target_id: target.id,
    target_email: target.email,
    details,
  })
  if (error) console.error('users: falha ao gravar auditoria', error)
}

async function createMember(
  auth: AuthedCall,
  actor: Actor,
  body: Record<string, unknown>,
  redirectTo: string | undefined,
  json: Json,
) {
  const email = parseEmail(body.email)
  if (!email.ok) return json({ error: email.error.message }, email.error.status)
  const name = parseName(body.name)
  if (!name.ok) return json({ error: name.error.message }, name.error.status)
  const role = parseRole(body.role)
  if (!role.ok) return json({ error: role.error.message }, role.error.status)
  const password = parseOptionalPassword(body.password)
  if (!password.ok) return json({ error: password.error.message }, password.error.status)
  const denied = checkCreate(actor, role.value)
  if (denied) return json({ error: denied.message }, denied.status)

  const { admin } = auth
  const { data: exists } = await admin.from('profiles').select('id').ilike('email', email.value).maybeSingle()
  if (exists)
    return json({ error: 'Já existe um usuário com este e-mail. Altere o perfil dele na lista.' }, 409)

  const created = password.value
    ? await admin.auth.admin.createUser({
        email: email.value,
        password: password.value,
        email_confirm: true,
        user_metadata: { name: name.value },
      })
    : await admin.auth.admin.inviteUserByEmail(email.value, { data: { name: name.value }, redirectTo })
  if (created.error || !created.data.user)
    return json({ error: created.error?.message ?? 'Não foi possível criar o usuário.' }, 400)
  const userId = created.data.user.id

  const permissions = sanitizePermissions(body.permissions, await knownFeatures(admin))
  const { error } = await admin
    .from('profiles')
    .update({ full_name: name.value, email: email.value, role: role.value, permissions })
    .eq('id', userId)
  if (error) {
    // Não deixa uma conta "meio criada" (com o papel padrão no lugar do pedido).
    await admin.auth.admin.deleteUser(userId)
    throw error
  }

  await audit(
    auth,
    password.value ? 'user.created' : 'user.invited',
    { id: userId, email: email.value },
    { role: role.value, permissions },
  )
  return json({ id: userId, invited: !password.value })
}

async function updateMember(auth: AuthedCall, actor: Actor, body: Record<string, unknown>, json: Json) {
  const { admin } = auth
  const target = await loadTarget(admin, body.id)
  if (!target) return json({ error: 'Usuário não encontrado.' }, 404)

  let newRole: Role | undefined
  if (body.role !== undefined) {
    const parsed = parseRole(body.role)
    if (!parsed.ok) return json({ error: parsed.error.message }, parsed.error.status)
    newRole = parsed.value
  }
  const denied = checkUpdate({
    actor,
    target,
    newRole,
    activeSuperadmins: await countActiveSuperadmins(admin),
  })
  if (denied) return json({ error: denied.message }, denied.status)

  const patch: Record<string, unknown> = {}
  if (newRole && newRole !== target.role) patch.role = newRole
  if (body.name !== undefined) {
    const name = parseName(body.name)
    if (!name.ok) return json({ error: name.error.message }, name.error.status)
    patch.full_name = name.value
  }
  if (body.permissions !== undefined)
    patch.permissions = sanitizePermissions(body.permissions, await knownFeatures(admin))
  if (Object.keys(patch).length === 0) return json({ ok: true })

  const { error } = await admin.from('profiles').update(patch).eq('id', target.id)
  if (error) {
    // O gatilho do banco recusa rebaixar o último superadmin: devolve a mensagem dele.
    if (error.code === 'P0001') return json({ error: error.message }, 400)
    throw error
  }

  if ('role' in patch) await audit(auth, 'user.role_changed', target, { from: target.role, to: patch.role })
  if ('permissions' in patch)
    await audit(auth, 'user.permissions_changed', target, { permissions: patch.permissions })
  if ('full_name' in patch) await audit(auth, 'user.name_changed', target, { name: patch.full_name })
  return json({ ok: true })
}

async function setActive(auth: AuthedCall, actor: Actor, body: Record<string, unknown>, json: Json) {
  const { admin } = auth
  if (typeof body.active !== 'boolean') return json({ error: 'Informe active (verdadeiro ou falso).' }, 400)
  const target = await loadTarget(admin, body.id)
  if (!target) return json({ error: 'Usuário não encontrado.' }, 404)
  const denied = checkSetActive({
    actor,
    target,
    active: body.active,
    activeSuperadmins: await countActiveSuperadmins(admin),
  })
  if (denied) return json({ error: denied.message }, denied.status)

  const setProfile = () => admin.from('profiles').update({ active: body.active }).eq('id', target.id)
  const setBan = () =>
    admin.auth.admin.updateUserById(target.id, { ban_duration: body.active ? 'none' : BAN_FOREVER })
  // Desativar: corta as permissões ANTES; reativar: libera o login ANTES. Em falha parcial, o estado fica seguro.
  const steps = body.active ? [setBan, setProfile] : [setProfile, setBan]
  for (const step of steps) {
    const { error } = await step()
    if (error) throw error
  }

  await audit(auth, body.active ? 'user.reactivated' : 'user.deactivated', target)
  return json({ ok: true })
}

async function resetPassword(
  auth: AuthedCall,
  actor: Actor,
  body: Record<string, unknown>,
  redirectTo: string | undefined,
  json: Json,
) {
  const target = await loadTarget(auth.admin, body.id)
  if (!target?.email) return json({ error: 'Usuário não encontrado.' }, 404)
  const denied = checkReset(actor, target)
  if (denied) return json({ error: denied.message }, denied.status)

  const { error } = await auth.admin.auth.resetPasswordForEmail(target.email, { redirectTo })
  if (error) return json({ error: error.message }, 400)
  await audit(auth, 'user.password_reset_sent', target)
  return json({ ok: true })
}
