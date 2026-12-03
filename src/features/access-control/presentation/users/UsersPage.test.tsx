// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider } from '../AuthProvider'
import { ProtectedRoute } from '../ProtectedRoute'
import UsersPage from './UsersPage'
import type { Role } from '../../domain/role'
import {
  accessContext,
  FakeAccessRepository,
  FakeAuthGateway,
  FakeTeamGateway,
  fakeServices,
  member,
  session,
} from '../../testing/fakes'

function renderUsers(actorRole: Role, levels: Record<string, number>) {
  const team = new FakeTeamGateway()
  team.members = [
    member({ id: 'me', fullName: 'Eu Mesmo', email: 'eu@d.test', role: actorRole, isMe: true }),
    member({ id: 's1', fullName: 'Equipe Um', email: 's1@d.test', role: 'staff' }),
    member({ id: 'a1', fullName: 'Admin Um', email: 'a1@d.test', role: 'admin' }),
  ]
  const { services } = fakeServices({
    auth: new FakeAuthGateway(session()),
    access: new FakeAccessRepository(accessContext(actorRole, levels)),
    team,
  })
  render(
    <AuthProvider services={services}>
      <MemoryRouter initialEntries={['/painel/usuarios']}>
        <Routes>
          <Route element={<ProtectedRoute />}>
            <Route path="/painel/usuarios" element={<UsersPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  )
  return team
}

const rowOf = async (name: string) => within((await screen.findByText(name)).closest('tr') as HTMLElement)

describe('UsersPage', () => {
  it('admin edita equipe, mas não administradores nem a si mesmo desativando', async () => {
    renderUsers('admin', { usuarios: 2 })
    const staff = await rowOf('Equipe Um')
    expect(staff.getByRole('button', { name: 'Editar' })).toBeInTheDocument()
    expect(staff.getByRole('button', { name: 'Desativar' })).toBeInTheDocument()

    const otherAdmin = await rowOf('Admin Um')
    expect(otherAdmin.queryByRole('button')).not.toBeInTheDocument()

    const self = await rowOf('Eu Mesmo')
    expect(self.queryByRole('button', { name: 'Desativar' })).not.toBeInTheDocument()
  })

  it('superadmin gerencia administradores', async () => {
    renderUsers('superadmin', { usuarios: 2 })
    const otherAdmin = await rowOf('Admin Um')
    expect(otherAdmin.getByRole('button', { name: 'Editar' })).toBeInTheDocument()
    expect(otherAdmin.getByRole('button', { name: 'Desativar' })).toBeInTheDocument()
  })

  it('com acesso só de leitura não mostra nenhuma ação', async () => {
    renderUsers('admin', { usuarios: 1 })
    await screen.findByText('Equipe Um')
    expect(screen.queryByRole('button', { name: 'Adicionar pessoa' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument()
  })

  it('desativar chama o caso de uso e mostra confirmação', async () => {
    const team = renderUsers('admin', { usuarios: 2 })
    await userEvent.click((await rowOf('Equipe Um')).getByRole('button', { name: 'Desativar' }))
    expect(await screen.findByText('Acesso desativado.')).toBeInTheDocument()
    expect(team.calls).toEqual([{ method: 'setMemberActive', args: ['s1', false] }])
  })

  it('convida uma pessoa pelo formulário', async () => {
    const team = renderUsers('admin', { usuarios: 2 })
    await userEvent.click(await screen.findByRole('button', { name: 'Adicionar pessoa' }))
    await userEvent.type(screen.getByLabelText('Nome'), 'Nova Pessoa')
    await userEvent.type(screen.getByLabelText('E-mail'), 'nova@d.test')
    await userEvent.click(screen.getByRole('button', { name: 'Enviar convite' }))
    expect(await screen.findByText('Convite enviado por e-mail.')).toBeInTheDocument()
    expect(team.calls[0]?.method).toBe('createMember')
  })
})
