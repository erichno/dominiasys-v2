import {
  checkCreate,
  checkReset,
  checkSetActive,
  checkUpdate,
  parseEmail,
  parseOptionalPassword,
  sanitizePermissions,
  type Actor,
  type Target,
} from './rules.ts'

const superadmin: Actor = { id: 'sa', role: 'superadmin' }
const admin: Actor = { id: 'ad', role: 'admin' }
const staffTarget: Target = { id: 't1', role: 'staff' }
const adminTarget: Target = { id: 't2', role: 'admin' }
const superTarget: Target = { id: 't3', role: 'superadmin' }

describe('users/rules — criação', () => {
  it('admin só cria equipe; superadmin cria qualquer papel', () => {
    expect(checkCreate(admin, 'staff')).toBeNull()
    expect(checkCreate(admin, 'admin')).toMatchObject({ status: 403 })
    expect(checkCreate(admin, 'superadmin')).toMatchObject({ status: 403 })
    expect(checkCreate(superadmin, 'superadmin')).toBeNull()
  })
})

describe('users/rules — atualização', () => {
  it('admin não altera nem promove ninguém a admin', () => {
    expect(checkUpdate({ actor: admin, target: adminTarget, activeSuperadmins: 2 })).toMatchObject({
      status: 403,
    })
    expect(
      checkUpdate({ actor: admin, target: staffTarget, newRole: 'admin', activeSuperadmins: 2 }),
    ).toMatchObject({ status: 403 })
    expect(
      checkUpdate({ actor: admin, target: staffTarget, newRole: 'staff', activeSuperadmins: 2 }),
    ).toBeNull()
  })

  it('ninguém altera o próprio papel', () => {
    const self: Target = { id: superadmin.id, role: 'superadmin' }
    expect(
      checkUpdate({ actor: superadmin, target: self, newRole: 'admin', activeSuperadmins: 2 }),
    ).toMatchObject({ status: 400 })
    expect(
      checkUpdate({ actor: superadmin, target: self, newRole: 'superadmin', activeSuperadmins: 2 }),
    ).toBeNull()
  })

  it('preserva o último superadmin ativo', () => {
    expect(
      checkUpdate({ actor: superadmin, target: superTarget, newRole: 'admin', activeSuperadmins: 1 }),
    ).toMatchObject({ status: 400 })
    expect(
      checkUpdate({ actor: superadmin, target: superTarget, newRole: 'admin', activeSuperadmins: 2 }),
    ).toBeNull()
  })
})

describe('users/rules — desativação e senha', () => {
  it('ninguém desativa a si mesmo', () => {
    const self: Target = { id: admin.id, role: 'admin' }
    expect(checkSetActive({ actor: admin, target: self, active: false, activeSuperadmins: 2 })).toMatchObject(
      { status: 400 },
    )
  })

  it('admin não desativa admin; superadmin sim', () => {
    expect(
      checkSetActive({ actor: admin, target: adminTarget, active: false, activeSuperadmins: 2 }),
    ).toMatchObject({ status: 403 })
    expect(
      checkSetActive({ actor: superadmin, target: adminTarget, active: false, activeSuperadmins: 1 }),
    ).toBeNull()
  })

  it('não desativa o último superadmin ativo, mas reativar é sempre possível', () => {
    expect(
      checkSetActive({ actor: admin, target: superTarget, active: false, activeSuperadmins: 1 }),
    ).toMatchObject({ status: 403 })
    const another: Actor = { id: 'sa2', role: 'superadmin' }
    expect(
      checkSetActive({ actor: another, target: superTarget, active: false, activeSuperadmins: 1 }),
    ).toMatchObject({ status: 400 })
    expect(
      checkSetActive({ actor: another, target: superTarget, active: true, activeSuperadmins: 0 }),
    ).toBeNull()
  })

  it('reset de senha segue a mesma regra de privilégio', () => {
    expect(checkReset(admin, staffTarget)).toBeNull()
    expect(checkReset(admin, adminTarget)).toMatchObject({ status: 403 })
  })
})

describe('users/rules — entrada', () => {
  it('sanitizePermissions só aceita funcionalidades conhecidas e níveis válidos', () => {
    const known = new Set(['consulting', 'solutions'])
    expect(
      sanitizePermissions(
        { consulting: 'edit', solutions: 'root', hacker: 'edit', ['__proto__']: 'edit' },
        known,
      ),
    ).toEqual({ consulting: 'edit' })
    expect(sanitizePermissions(null, known)).toEqual({})
    expect(sanitizePermissions(['edit'], known)).toEqual({})
  })

  it('parseEmail e senha opcional', () => {
    expect(parseEmail(' A@B.com ')).toMatchObject({ ok: true, value: 'a@b.com' })
    expect(parseEmail('x').ok).toBe(false)
    expect(parseOptionalPassword('')).toEqual({ ok: true, value: null })
    expect(parseOptionalPassword('curta').ok).toBe(false)
    expect(parseOptionalPassword('senha-comprida-ok')).toMatchObject({ ok: true })
  })
})
