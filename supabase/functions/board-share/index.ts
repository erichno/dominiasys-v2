// Compartilhar UM quadro com alguém de fora da equipe (cliente, sócio, parceiro).
//
// POST { action: 'list', board_id }                                   → quem participa e se já entrou
// POST { action: 'add', board_id, email, name?, password? }           → cria o login (convite por e-mail ou com
//                                                                        senha) e inclui no quadro; quem já é
//                                                                        convidado só ganha o quadro
// POST { action: 'remove', board_id, user_id }                        → tira do quadro (sem quadros, bloqueia o login)
// POST { action: 'set_password', board_id, user_id, password }        → define/troca a senha na hora (sem e-mail)
// POST { action: 'reset', board_id, user_id }                         → e-mail para criar nova senha
//
// Exige "quadros" nível editar. O convidado nasce `collaborator`: nenhuma funcionalidade do painel; o que ele
// alcança (ver o quadro e comentar) é decidido pelo banco, por `board_members` (migration 20261212).
// Toda inclusão, remoção e troca de senha fica em public.access_audit_log.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { requirePerm, type AuthedCall } from '../_shared/auth.ts'
import { allowedOrigins, corsHeaders } from '../_shared/cors.ts'
import { jsonResponse, readJsonBody } from '../_shared/http.ts'
import { parseShareRequest, planAdd, shouldBlockAfterRemoval } from './rules.ts'

// Mesmo critério da função `users`: banida por ~100 anos no Auth + profiles.active = false.
const BAN_FOREVER = '876000h'

Deno.serve(async (req) => {
  const origin = req.headers.get('Origin') ?? ''
  const cors = corsHeaders(origin)
  const json = (body: unknown, status = 200) => jsonResponse(body, status, cors)

  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Método não permitido.' }, 405)

  try {
    const auth = await requirePerm(req, 'quadros', 2)
    if (!auth) return json({ error: 'Sem permissão.' }, 403)

    const body = await readJsonBody(req)
    if (!body) return json({ error: 'Requisição inválida ou grande demais.' }, 400)
    const command = parseShareRequest(body)
    if (!command.ok) return json({ error: command.error.message }, command.error.status)
    const cmd = command.value

    const { admin } = auth
    const { data: board } = await admin.from('boards').select('id, title').eq('id', cmd.boardId).maybeSingle()
    if (!board) return json({ error: 'Quadro não encontrado.' }, 404)

    const redirectTo = allowedOrigins().includes(origin) ? `${origin}/definir-senha` : undefined

    /** Participante do quadro que é convidado (nunca mexe em conta da equipe por aqui). */
    const memberOf = async (userId: string) => {
      const { data: member } = await admin
        .from('board_members')
        .select('user_id')
        .eq('board_id', cmd.boardId)
        .eq('user_id', userId)
        .maybeSingle()
      if (!member) return null
      const { data: profile } = await admin
        .from('profiles')
        .select('id, role, email, full_name')
        .eq('id', userId)
        .maybeSingle()
      return profile?.role === 'collaborator' ? profile : null
    }

    switch (cmd.action) {
      case 'list':
        return json(await listMembers(admin, cmd.boardId))

      case 'add': {
        // E-mail exato, sem diferenciar maiúsculas e sem curingas do ilike ("_" e "%" valem como texto).
        const { data: found } = await admin
          .from('profiles')
          .select('id, role, full_name, email')
          .ilike('email', cmd.email.replace(/[\\%_]/g, '\\$&'))
          .limit(5)
        const existing = (found ?? []).find((p) => String(p.email ?? '').toLowerCase() === cmd.email) ?? null
        const plan = planAdd(
          existing ? { role: existing.role, fullName: existing.full_name } : null,
          cmd.name,
        )
        if (plan.kind === 'refuse') return json({ error: plan.violation.message }, plan.violation.status)

        let userId: string
        let created = false
        let invited = false
        if (plan.kind === 'reuse' && existing) {
          userId = existing.id
          // Reativa quem foi bloqueado ao sair do último quadro.
          const unban = await admin.auth.admin.updateUserById(userId, { ban_duration: 'none' })
          if (unban.error) throw unban.error
          const reactivate = await admin.from('profiles').update({ active: true }).eq('id', userId)
          if (reactivate.error) throw reactivate.error
        } else if (plan.kind === 'create') {
          const result = cmd.password
            ? await admin.auth.admin.createUser({
                email: cmd.email,
                password: cmd.password,
                email_confirm: true,
                user_metadata: { name: plan.name },
              })
            : await admin.auth.admin.inviteUserByEmail(cmd.email, { data: { name: plan.name }, redirectTo })
          if (result.error || !result.data.user) {
            const message = result.error?.message ?? ''
            return json(
              {
                error: /already|registered/i.test(message)
                  ? 'Já existe um login com este e-mail.'
                  : message || 'Não foi possível criar o login.',
              },
              400,
            )
          }
          userId = result.data.user.id
          created = true
          invited = !cmd.password
          // O perfil nasce como "equipe" (padrão do banco): vira convidado já; se não der, a conta é desfeita.
          const { error } = await admin
            .from('profiles')
            .update({ full_name: plan.name, email: cmd.email, role: 'collaborator', permissions: {} })
            .eq('id', userId)
          if (error) {
            await admin.auth.admin.deleteUser(userId)
            throw error
          }
        } else {
          return json({ error: 'Não foi possível incluir esta pessoa.' }, 400)
        }

        const { error: insertError } = await admin
          .from('board_members')
          .insert({ board_id: cmd.boardId, user_id: userId, added_by: auth.userId })
        if (insertError) {
          if (insertError.code === '23505') return json({ error: 'Esta pessoa já participa do quadro.' }, 409)
          throw insertError
        }
        await audit(
          auth,
          'board.shared',
          { id: userId, email: cmd.email },
          { board: board.title, created, invited },
        )
        return json({ user_id: userId, created, invited })
      }

      case 'remove': {
        const target = await memberOf(cmd.userId)
        if (!target) return json({ error: 'Participante não encontrado.' }, 404)
        const { error } = await admin
          .from('board_members')
          .delete()
          .eq('board_id', cmd.boardId)
          .eq('user_id', target.id)
        if (error) throw error
        const { count } = await admin
          .from('board_members')
          .select('user_id', { count: 'exact', head: true })
          .eq('user_id', target.id)
        const blocked = shouldBlockAfterRemoval(count ?? 0)
        if (blocked) {
          // Corta as permissões ANTES de bloquear o login: em falha parcial, o estado fica seguro.
          const off = await admin.from('profiles').update({ active: false }).eq('id', target.id)
          if (off.error) throw off.error
          const ban = await admin.auth.admin.updateUserById(target.id, { ban_duration: BAN_FOREVER })
          if (ban.error) throw ban.error
        }
        await audit(auth, 'board.unshared', target, { board: board.title, blocked })
        return json({ ok: true, blocked })
      }

      case 'set_password': {
        const target = await memberOf(cmd.userId)
        if (!target) return json({ error: 'Participante não encontrado.' }, 404)
        // email_confirm: quem estava com convite pendente passa a poder entrar com esta senha.
        const { error } = await admin.auth.admin.updateUserById(target.id, {
          password: cmd.password,
          email_confirm: true,
        })
        if (error) return json({ error: error.message }, 400)
        await audit(auth, 'board.password_set', target, { board: board.title })
        return json({ ok: true })
      }

      case 'reset': {
        const target = await memberOf(cmd.userId)
        if (!target?.email) return json({ error: 'Participante não encontrado.' }, 404)
        const { error } = await admin.auth.resetPasswordForEmail(target.email, { redirectTo })
        if (error) return json({ error: error.message }, 400)
        return json({ ok: true })
      }
    }
  } catch (error) {
    console.error('board-share:', error)
    return json({ error: 'Erro interno.' }, 500)
  }
})

async function listMembers(admin: SupabaseClient, boardId: string) {
  const { data: rows, error } = await admin
    .from('board_members')
    .select('user_id, created_at, first_seen_at, last_seen_at, visits')
    .eq('board_id', boardId)
    .order('created_at')
  if (error) throw error
  const ids = (rows ?? []).map((row) => row.user_id)
  const { data: profiles } = ids.length
    ? await admin.from('profiles').select('id, full_name, email, active').in('id', ids)
    : { data: [] }

  return await Promise.all(
    (rows ?? []).map(async (row) => {
      const profile = (profiles ?? []).find((p) => p.id === row.user_id)
      const { data: authUser } = await admin.auth.admin.getUserById(row.user_id)
      return {
        user_id: row.user_id,
        full_name: profile?.full_name ?? null,
        email: profile?.email ?? authUser.user?.email ?? null,
        active: profile?.active ?? false,
        // Convite ainda não aceito = e-mail não confirmado.
        invite_pending: !authUser.user?.email_confirmed_at,
        added_at: row.created_at,
        first_seen_at: row.first_seen_at,
        last_seen_at: row.last_seen_at,
        visits: row.visits,
      }
    }),
  )
}

type AuditAction = 'board.shared' | 'board.unshared' | 'board.password_set'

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
  if (error) console.error('board-share: falha ao gravar auditoria', error)
}
