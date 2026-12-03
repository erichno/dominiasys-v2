// @vitest-environment jsdom
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { appError, err } from '@/shared/kernel/result'
import { accessContext, FakeAccessRepository, FakeAuthGateway, fakeServices, session } from '../testing/fakes'
import { AuthProvider } from './AuthProvider'
import LoginPage from './LoginPage'
import { ProtectedRoute } from './ProtectedRoute'
import { RequirePermission } from './RequirePermission'

function renderApp(options: Parameters<typeof fakeServices>[0], initialPath: string) {
  const fakes = fakeServices(options)
  render(
    <AuthProvider services={fakes.services}>
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<ProtectedRoute />}>
            <Route path="/painel" element={<p>Painel</p>} />
            <Route
              path="/painel/usuarios"
              element={
                <RequirePermission feature="usuarios">
                  <p>Tela de usuários</p>
                </RequirePermission>
              }
            />
            <Route
              path="/painel/edicao"
              element={
                <RequirePermission feature="consulting">
                  <p>Tela de edição</p>
                </RequirePermission>
              }
            />
          </Route>
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  )
  return fakes
}

describe('rota protegida', () => {
  it('manda quem não está logado para o login', async () => {
    renderApp({}, '/painel')
    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument()
    expect(screen.queryByText('Painel')).not.toBeInTheDocument()
  })

  it('libera quem está logado e tem conta ativa', async () => {
    renderApp(
      { auth: new FakeAuthGateway(session()), access: new FakeAccessRepository(accessContext('staff')) },
      '/painel',
    )
    expect(await screen.findByText('Painel')).toBeInTheDocument()
  })

  it('bloqueia conta desativada, mesmo com sessão válida', async () => {
    const access = new FakeAccessRepository(accessContext('admin', {}, { active: false }))
    renderApp({ auth: new FakeAuthGateway(session()), access }, '/painel')
    expect(await screen.findByRole('alert')).toHaveTextContent('desativada')
    expect(screen.queryByText('Painel')).not.toBeInTheDocument()
  })

  it('falha ao carregar o acesso mostra o erro (e "Tentar novamente"), inclusive vindo do login', async () => {
    const access = new FakeAccessRepository(accessContext('staff'))
    access.loadAccessContext = async () =>
      err(appError('access-load-failed', 'Não foi possível carregar o seu acesso.'))
    renderApp({ auth: new FakeAuthGateway(session()), access }, '/login')
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar o seu acesso.')
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sair' })).toBeInTheDocument()
  })

  it('sem permissão na funcionalidade mostra "Sem permissão"', async () => {
    const access = new FakeAccessRepository(accessContext('staff', { usuarios: 0 }))
    renderApp({ auth: new FakeAuthGateway(session()), access }, '/painel/usuarios')
    expect(await screen.findByText('Sem permissão')).toBeInTheDocument()
    expect(screen.queryByText('Tela de usuários')).not.toBeInTheDocument()
  })

  it('com nível só de leitura abre a tela com aviso', async () => {
    const access = new FakeAccessRepository(accessContext('staff', { consulting: 1 }))
    renderApp({ auth: new FakeAuthGateway(session()), access }, '/painel/edicao')
    expect(await screen.findByText('Você tem acesso só para visualizar esta área.')).toBeInTheDocument()
  })

  it('sair devolve ao login', async () => {
    const auth = new FakeAuthGateway(session())
    renderApp({ auth, access: new FakeAccessRepository(accessContext('staff')) }, '/painel')
    await screen.findByText('Painel')
    await act(() => auth.signOut())
    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument()
  })

  it('renovar o token não recarrega o acesso; trocar de pessoa recarrega', async () => {
    const auth = new FakeAuthGateway(session('u1'))
    const access = new FakeAccessRepository(accessContext('staff'))
    renderApp({ auth, access }, '/painel')
    await screen.findByText('Painel')
    expect(access.loads).toBe(1)

    act(() => auth.emit({ ...session('u1'), email: 'mesmo@dominia.test' })) // token renovado
    expect(access.loads).toBe(1)

    act(() => auth.emit(session('u2'))) // outra pessoa
    await waitFor(() => expect(access.loads).toBe(2))
  })
})

describe('login', () => {
  it('mostra o erro do backend sem entrar', async () => {
    const auth = new FakeAuthGateway()
    auth.signInResult = err(appError('invalid-credentials', 'E-mail ou senha incorretos.'))
    renderApp({ auth }, '/login')
    await userEvent.type(await screen.findByLabelText('E-mail'), 'maria@dominia.test')
    await userEvent.type(screen.getByLabelText('Senha'), 'errada-errada')
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('E-mail ou senha incorretos.')
  })

  it('entra e volta para a rota que a pessoa tentou abrir', async () => {
    const fakes = renderApp({ access: new FakeAccessRepository(accessContext('staff')) }, '/painel/edicao')
    await userEvent.type(await screen.findByLabelText('E-mail'), 'maria@dominia.test')
    await userEvent.type(screen.getByLabelText('Senha'), 'senha-correta-1')
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    // staff sem permissão em "consulting": chegou na rota certa (e foi barrada por permissão, não pelo login).
    expect(await screen.findByText('Sem permissão')).toBeInTheDocument()
    expect(fakes.auth.calls[0]).toBe('signIn:maria@dominia.test:senha-correta-1')
  })

  it('recuperar senha confirma sem revelar se o e-mail existe', async () => {
    renderApp({}, '/login')
    await userEvent.click(await screen.findByRole('button', { name: 'Esqueci minha senha' }))
    await userEvent.type(screen.getByLabelText('E-mail'), 'alguem@dominia.test')
    await userEvent.click(screen.getByRole('button', { name: 'Enviar link' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Se o e-mail estiver cadastrado')
  })
})
