import {
  ACCESS_LEVEL_LABELS,
  ACCESS_LEVEL_NAMES,
  nameOfLevel,
  type AccessLevelName,
} from '../../domain/access-level'
import type { FeatureInfo } from '../../domain/feature'
import type { Role } from '../../domain/role'
import type { PermissionOverrides, RoleDefaults } from '../../domain/team-member'
import { SelectField } from '@/shared/ui'

interface PermissionMatrixProps {
  role: Role
  features: readonly FeatureInfo[]
  defaults: RoleDefaults
  value: PermissionOverrides
  disabled?: boolean
  onChange: (next: PermissionOverrides) => void
}

/** Acesso por funcionalidade: "padrão do perfil" (herdar) ou um nível próprio para esta pessoa. */
export function PermissionMatrix({
  role,
  features,
  defaults,
  value,
  disabled,
  onChange,
}: PermissionMatrixProps) {
  if (role === 'superadmin') {
    return <p className="users-note">O superadmin tem acesso total a todas as funcionalidades.</p>
  }

  const setLevel = (key: string, selected: string) => {
    const { [key]: _removed, ...rest } = value
    onChange(selected === '' ? rest : { ...rest, [key]: selected as AccessLevelName })
  }

  return (
    <fieldset className="users-matrix" disabled={disabled}>
      <legend>Acesso por funcionalidade</legend>
      {features.map((feature) => {
        const inherited = ACCESS_LEVEL_LABELS[nameOfLevel(defaults[role]?.[feature.key] ?? 0)]
        return (
          <SelectField
            key={feature.key}
            label={feature.label}
            hint={feature.hint}
            value={value[feature.key] ?? ''}
            onChange={(e) => setLevel(feature.key, e.target.value)}
          >
            <option value="">Padrão do perfil ({inherited})</option>
            {ACCESS_LEVEL_NAMES.map((name) => (
              <option key={name} value={name}>
                {ACCESS_LEVEL_LABELS[name]}
              </option>
            ))}
          </SelectField>
        )
      })}
    </fieldset>
  )
}
