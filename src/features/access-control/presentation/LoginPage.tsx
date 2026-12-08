import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { useAuth } from './auth-context'
import { resolvePostLoginPath } from './navigation'
import { GUEST_ROLE } from '../domain/role'
import { Alert, BrandLogo, Button, Card, Spinner, TextField } from '@/shared/ui'

type Mode = 'sign-in' | 'forgot'

export default function LoginPage() {
  const { state, signIn, requestPasswordReset } = useAuth()
  const location = useLocation()
  const [mode, setMode] = useState<Mode>('sign-in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (state.status === 'loading') {
    return (
      <main className="access-fullscreen">
        <Spinner />
      </main>
    )
  }
  // Logado — com acesso carregado ou não. Se o acesso falhou, o painel mostra o erro e oferece "Sair".
  if (state.status === 'authenticated' || state.status === 'access-error') {
    const guest = state.status === 'authenticated' && state.access.profile.role === GUEST_ROLE
    return (
      <Navigate
        to={resolvePostLoginPath((location.state as { from?: unknown } | null)?.from, guest)}
        replace
      />
    )
  }

  const switchMode = (next: Mode) => {
    setMode(next)
    setError(null)
    setNotice(null)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setNotice(null)
    setBusy(true)
    if (mode === 'sign-in') {
      const result = await signIn(email, password)
      if (!result.ok) setError(result.error.message)
      // Sucesso: o AuthProvider detecta a sessão e este componente redireciona.
    } else {
      const result = await requestPasswordReset(email)
      if (result.ok)
        setNotice('Se o e-mail estiver cadastrado, você receberá um link para criar uma nova senha.')
      else setError(result.error.message)
    }
    setBusy(false)
  }

  return (
    <main className="access-auth">
      <Card className="access-auth__card">
        <Link to="/" className="access-auth__brand" aria-label="Voltar à página principal">
          <BrandLogo size={44} />
        </Link>
        <h1>{mode === 'sign-in' ? 'Entrar' : 'Recuperar acesso'}</h1>
        <p className="access-auth__lead">
          {mode === 'sign-in'
            ? 'Acesse a área da equipe Domínia.'
            : 'Informe o e-mail da sua conta para receber o link de nova senha.'}
        </p>

        <form className="access-form" onSubmit={submit} noValidate>
          <TextField
            label="E-mail"
            type="email"
            name="email"
            autoComplete="email"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          {mode === 'sign-in' && (
            <TextField
              label="Senha"
              type="password"
              name="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          )}
          {error && <Alert tone="danger">{error}</Alert>}
          {notice && <Alert tone="success">{notice}</Alert>}
          <Button type="submit" loading={busy}>
            {mode === 'sign-in' ? 'Entrar' : 'Enviar link'}
          </Button>
        </form>

        <div className="access-auth__links">
          {mode === 'sign-in' ? (
            <Button variant="ghost" size="sm" onClick={() => switchMode('forgot')}>
              Esqueci minha senha
            </Button>
          ) : (
            <Button variant="ghost" size="sm" onClick={() => switchMode('sign-in')}>
              Voltar ao login
            </Button>
          )}
        </div>
      </Card>
      <p className="access-auth__legal">Acesso restrito. As contas são criadas por um administrador.</p>
    </main>
  )
}
