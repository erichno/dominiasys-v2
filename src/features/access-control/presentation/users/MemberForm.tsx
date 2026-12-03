import { useState, type FormEvent } from 'react'
import { ROLE_LABELS, ROLES, type Role } from '../../domain/role'
import type { FeatureInfo } from '../../domain/feature'
import type { PermissionOverrides, RoleDefaults, TeamMember } from '../../domain/team-member'
import { assignableRoles, canChangeRoleOf } from '../../domain/team-rules'
import { PermissionMatrix } from './PermissionMatrix'
import type { InviteMemberCommand } from '../../application/team-use-cases'
import { Alert, Button, SelectField, TextField } from '@/shared/ui'
import type { Result } from '@/shared/kernel/result'

interface MemberFormProps {
  /** Pessoa em edição; ausente = adicionar. */
  member?: TeamMember
  actorRole: Role
  features: readonly FeatureInfo[]
  defaults: RoleDefaults
  onSubmit: (command: InviteMemberCommand) => Promise<Result<unknown>>
  onCancel: () => void
}

export function MemberForm({ member, actorRole, features, defaults, onSubmit, onCancel }: MemberFormProps) {
  const [fullName, setFullName] = useState(member?.fullName ?? '')
  const [email, setEmail] = useState(member?.email ?? '')
  const [role, setRole] = useState<Role>(member?.role ?? 'staff')
  const [password, setPassword] = useState('')
  const [overrides, setOverrides] = useState<PermissionOverrides>(member?.overrides ?? {})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const roleOptions = assignableRoles(actorRole, ROLES)
  const roleLocked = member ? !canChangeRoleOf(actorRole, member) : false

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setBusy(true)
    const result = await onSubmit({ fullName, email, role, password: password || undefined, overrides })
    setBusy(false)
    if (!result.ok) setError(result.error.message)
  }

  return (
    <form className="access-form users-form" onSubmit={submit} noValidate>
      <h2>{member ? 'Editar pessoa' : 'Adicionar pessoa'}</h2>
      <TextField
        label="Nome"
        value={fullName}
        onChange={(e) => setFullName(e.target.value)}
        autoComplete="off"
        required
      />
      <TextField
        label="E-mail"
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        disabled={Boolean(member)}
        autoComplete="off"
        required
      />
      <SelectField
        label="Perfil"
        value={role}
        onChange={(e) => setRole(e.target.value as Role)}
        disabled={roleLocked}
        hint={roleLocked && member?.isMe ? 'Você não pode alterar o próprio perfil.' : undefined}
      >
        {(roleLocked && member ? [member.role] : roleOptions).map((value) => (
          <option key={value} value={value}>
            {ROLE_LABELS[value]}
          </option>
        ))}
      </SelectField>
      {!member && (
        <TextField
          label="Senha inicial (opcional)"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="new-password"
          hint="Deixe em branco para enviar um convite por e-mail, onde a pessoa cria a própria senha."
        />
      )}
      <PermissionMatrix
        role={role}
        features={features}
        defaults={defaults}
        value={overrides}
        onChange={setOverrides}
      />
      {error && <Alert tone="danger">{error}</Alert>}
      <div className="users-form__actions">
        <Button type="submit" loading={busy}>
          {member ? 'Salvar' : password ? 'Criar conta' : 'Enviar convite'}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </form>
  )
}
