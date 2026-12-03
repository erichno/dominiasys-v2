import { FakeTeamGateway, fakeServices, member } from '../testing/fakes'

const setup = () => fakeServices({ team: new FakeTeamGateway() })

const command = { email: 'Nova@Dominia.com', fullName: ' Nova  Pessoa ', role: 'staff', overrides: {} }

describe('casos de uso da equipe', () => {
  it('convida normalizando os dados', async () => {
    const { services, team } = setup()
    const result = await services.team.inviteMember('admin', command)
    expect(result.ok).toBe(true)
    expect(team.calls[0]).toEqual({
      method: 'createMember',
      args: [
        {
          email: 'nova@dominia.com',
          fullName: 'Nova Pessoa',
          role: 'staff',
          password: undefined,
          overrides: {},
        },
      ],
    })
  })

  it('admin não cria administrador (o servidor também recusaria)', async () => {
    const { services, team } = setup()
    const result = await services.team.inviteMember('admin', { ...command, role: 'admin' })
    expect(result.ok).toBe(false)
    expect(team.calls).toEqual([])
  })

  it('superadmin cria administrador', async () => {
    const { services } = setup()
    expect((await services.team.inviteMember('superadmin', { ...command, role: 'admin' })).ok).toBe(true)
  })

  it('recusa papel inventado e senha fraca', async () => {
    const { services } = setup()
    expect((await services.team.inviteMember('superadmin', { ...command, role: 'root' })).ok).toBe(false)
    expect((await services.team.inviteMember('superadmin', { ...command, password: 'curta' })).ok).toBe(false)
  })

  it('ninguém altera o próprio papel', async () => {
    const { services, team } = setup()
    const me = member({ id: 'eu', role: 'admin', isMe: true })
    const result = await services.team.changeMember('superadmin', me, { role: 'staff' })
    expect(result).toMatchObject({ ok: false, error: { code: 'self-role-change' } })
    expect(team.calls).toEqual([])
  })

  it('manter o mesmo papel e mudar só o nome da própria conta é permitido', async () => {
    const { services, team } = setup()
    const me = member({ id: 'eu', role: 'superadmin', isMe: true })
    expect(
      (await services.team.changeMember('superadmin', me, { fullName: 'Novo Nome', role: 'superadmin' })).ok,
    ).toBe(true)
    expect(team.calls[0]?.args).toEqual(['eu', { fullName: 'Novo Nome', role: 'superadmin' }])
  })

  it('admin não edita outro admin', async () => {
    const { services, team } = setup()
    const result = await services.team.changeMember('admin', member({ role: 'admin' }), {
      fullName: 'Outro Nome',
    })
    expect(result.ok).toBe(false)
    expect(team.calls).toEqual([])
  })

  it('sem alterações não chama o backend', async () => {
    const { services, team } = setup()
    expect((await services.team.changeMember('admin', member(), {})).ok).toBe(true)
    expect(team.calls).toEqual([])
  })

  it('ninguém desativa a si mesmo', async () => {
    const { services, team } = setup()
    const result = await services.team.setMemberActive('superadmin', member({ isMe: true }), false)
    expect(result).toMatchObject({ ok: false, error: { code: 'self-deactivate' } })
    expect(team.calls).toEqual([])
  })

  it('desativa e reativa quem pode gerenciar', async () => {
    const { services, team } = setup()
    await services.team.setMemberActive('admin', member(), false)
    await services.team.setMemberActive('admin', member(), true)
    expect(team.calls.map((c) => c.args)).toEqual([
      ['member-1', false],
      ['member-1', true],
    ])
  })
})
