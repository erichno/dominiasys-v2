import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from './auth-context'
import { PASSWORD_MIN_LENGTH } from '../domain/credentials'
import { PANEL_HOME } from './navigation'
import { Alert, BrandLogo, Button, Card, Spinner, TextField } from '@/shared/ui'

/** Destino do link de convite e de recuperação de senha: o Supabase abre a sessão pelo link e a pessoa define a senha. */
export default function SetPasswordPage() {
  const { state, setNewPassword } = useAuth()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    if (password !== confirmation) return setError('As senhas não conferem.')
    setBusy(true)
    const result = await setNewPassword(password)
    setBusy(false)
    if (!result.ok) return setError(result.error.message)
    navigate(PANEL_HOME, { replace: true })
  }

  return (
    <main className="access-auth">
      <Card className="access-auth__card">
        <BrandLogo size={44} />
        <h1>Defina sua senha</h1>
        {state.status === 'loading' && <Spinner />}
        {state.status === 'anonymous' && (
          <>
            <Alert tone="warning">Este link é inválido ou expirou. Peça um novo link na tela de login.</Alert>
            <Link to="/login">Ir para o login</Link>
          </>
        )}
        {(state.status === 'authenticated' || state.status === 'access-error') && (
          <form className="access-form" onSubmit={submit} noValidate>
            <TextField
              label="Nova senha"
              type="password"
              autoComplete="new-password"
              hint={`Mínimo de ${PASSWORD_MIN_LENGTH} caracteres.`}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <TextField
              label="Repita a nova senha"
              type="password"
              autoComplete="new-password"
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value)}
              required
            />
            {error && <Alert tone="danger">{error}</Alert>}
            <Button type="submit" loading={busy}>
              Salvar senha
            </Button>
          </form>
        )}
      </Card>
    </main>
  )
}
