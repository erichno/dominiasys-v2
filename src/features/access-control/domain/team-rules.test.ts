import { member } from '../testing/fakes'
import { assignableRoles, canChangeRoleOf, canEditMember, canManageRole } from './team-rules'
import { ROLES } from './role'

describe('regras de equipe (espelho do servidor)', () => {
  it('só o superadmin gerencia admins e superadmins', () => {
    expect(canManageRole('superadmin', 'admin')).toBe(true)
    expect(canManageRole('admin', 'admin')).toBe(false)
    expect(canManageRole('admin', 'superadmin')).toBe(false)
    expect(canManageRole('admin', 'staff')).toBe(true)
  })

  it('admin só pode atribuir o papel de equipe', () => {
    expect(assignableRoles('admin', ROLES)).toEqual(['staff'])
    expect(assignableRoles('superadmin', ROLES)).toEqual([...ROLES])
  })

  it('ninguém altera o próprio papel', () => {
    const me = member({ role: 'admin', isMe: true })
    expect(canEditMember('superadmin', me)).toBe(true)
    expect(canChangeRoleOf('superadmin', me)).toBe(false)
  })
})
