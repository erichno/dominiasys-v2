import { useState } from 'react'
import { useAccess, useAuth } from '../auth-context'
import { MemberForm } from './MemberForm'
import { useTeam } from './useTeam'
import { isRole, ROLE_LABELS } from '../../domain/role'
import type { TeamMember } from '../../domain/team-member'
import { canEditMember, canToggleActive } from '../../domain/team-rules'
import { Alert, Badge, Button, Spinner, Table } from '@/shared/ui'
import type { Result } from '@/shared/kernel/result'

type Editing = { kind: 'closed' } | { kind: 'new' } | { kind: 'edit'; member: TeamMember }

const formatDate = (iso: string | null) =>
  iso
    ? new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso))
    : 'Nunca'

/** Usuários e permissões: lista a equipe, convida, altera perfil/acessos, desativa e reenvia senha. */
export default function UsersPage() {
  const access = useAccess()
  const { services, refreshAccess } = useAuth()
  const { state, reload } = useTeam()
  const [editing, setEditing] = useState<Editing>({ kind: 'closed' })
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Convidado de quadro nunca chega aqui (não tem a permissão); na dúvida vale o papel de menor privilégio.
  const actorRole = isRole(access.profile.role) ? access.profile.role : 'staff'
  const canEdit = access.policy.can('usuarios', 2)
  const featuresForMatrix = access.features.filter((f) => !f.superadminOnly)

  async function finish(result: Result<unknown>, success: string, refreshSelf = false) {
    if (!result.ok) return result
    setNotice(success)
    setError(null)
    setEditing({ kind: 'closed' })
    reload()
    if (refreshSelf) refreshAccess()
    return result
  }

  async function runAction(action: () => Promise<Result<unknown>>, success: string) {
    setNotice(null)
    const result = await action()
    if (result.ok) await finish(result, success)
    else setError(result.error.message)
  }

  if (state.status === 'loading') return <Spinner />
  if (state.status === 'error') return <Alert tone="danger">{state.message}</Alert>

  const { members, defaults } = state

  return (
    <div className="users">
      <header className="users__header">
        <div>
          <h1>Usuários e permissões</h1>
          <p>Quem acessa o painel e o que cada pessoa pode fazer.</p>
        </div>
        {canEdit && editing.kind === 'closed' && (
          <Button onClick={() => setEditing({ kind: 'new' })}>Adicionar pessoa</Button>
        )}
      </header>

      {notice && <Alert tone="success">{notice}</Alert>}
      {error && <Alert tone="danger">{error}</Alert>}

      {editing.kind !== 'closed' && (
        <div className="users__editor">
          <MemberForm
            key={editing.kind === 'edit' ? editing.member.id : 'new'}
            member={editing.kind === 'edit' ? editing.member : undefined}
            actorRole={actorRole}
            features={featuresForMatrix}
            defaults={defaults}
            onCancel={() => setEditing({ kind: 'closed' })}
            onSubmit={async (command) => {
              if (editing.kind === 'new') {
                const result = await services.team.inviteMember(actorRole, command)
                return finish(result, command.password ? 'Conta criada.' : 'Convite enviado por e-mail.')
              }
              const member = editing.member
              const result = await services.team.changeMember(actorRole, member, {
                fullName: command.fullName,
                role: member.isMe ? undefined : command.role,
                overrides: command.overrides,
              })
              return finish(result, 'Alterações salvas.', member.isMe)
            }}
          />
          {editing.kind === 'edit' && canEdit && (
            <div className="users__danger-zone">
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  runAction(
                    () => services.team.sendPasswordReset(actorRole, editing.member),
                    'Link de nova senha enviado.',
                  )
                }
              >
                Enviar link de nova senha
              </Button>
            </div>
          )}
        </div>
      )}

      <Table>
        <thead>
          <tr>
            <th>Pessoa</th>
            <th>Perfil</th>
            <th>Situação</th>
            <th>Último acesso</th>
            <th>
              <span className="sr-only">Ações</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {members.map((member) => (
            <tr key={member.id}>
              <td>
                <strong>{member.fullName ?? '—'}</strong>
                {member.isMe && (
                  <>
                    {' '}
                    <Badge tone="brand">você</Badge>
                  </>
                )}
                <div className="users__email">{member.email}</div>
              </td>
              <td>{ROLE_LABELS[member.role]}</td>
              <td>
                {member.active ? (
                  <Badge tone="success">Ativo</Badge>
                ) : (
                  <Badge tone="danger">Desativado</Badge>
                )}
              </td>
              <td>{formatDate(member.lastSignInAt)}</td>
              <td>
                <div className="users__actions">
                  {canEdit && canEditMember(actorRole, member) && (
                    <Button variant="ghost" size="sm" onClick={() => setEditing({ kind: 'edit', member })}>
                      Editar
                    </Button>
                  )}
                  {canEdit && canToggleActive(actorRole, member) && (
                    <Button
                      variant={member.active ? 'danger' : 'secondary'}
                      size="sm"
                      onClick={() =>
                        runAction(
                          () => services.team.setMemberActive(actorRole, member, !member.active),
                          member.active ? 'Acesso desativado.' : 'Acesso reativado.',
                        )
                      }
                    >
                      {member.active ? 'Desativar' : 'Reativar'}
                    </Button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
    </div>
  )
}
