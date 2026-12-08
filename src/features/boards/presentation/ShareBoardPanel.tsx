import { useState } from 'react'
import { useBoards } from './boards-context'
import { formatWhen, generatePassword, memberStatus, type BoardMember } from '../domain/sharing'
import { useLoad } from '@/shared/kernel/use-load'
import { Alert, Badge, Button, Card, Spinner, TextField } from '@/shared/ui'

const randomIndex = (max: number) => crypto.getRandomValues(new Uint32Array(1))[0]! % max

function MemberRow({
  boardId,
  member,
  onChanged,
  onNotice,
}: {
  boardId: string
  member: BoardMember
  onChanged: () => void
  onNotice: (message: string) => void
}) {
  const { sharing } = useBoards()
  const [settingPassword, setSettingPassword] = useState(false)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const status = memberStatus(member)
  const who = member.name ?? member.email ?? 'esta pessoa'

  async function run(
    action: () => Promise<{ ok: true } | { ok: false; error: { message: string } }>,
    done: () => void,
  ) {
    setBusy(true)
    setError(null)
    const result = await action()
    setBusy(false)
    if (result.ok) done()
    else setError(result.error.message)
  }

  return (
    <li className="bd-share__member">
      <div className="bd-share__who">
        <strong>{member.name ?? member.email}</strong>
        {member.name && member.email && <span className="bd-muted">{member.email}</span>}
        {status === 'entered' && <Badge tone="success">Já entrou</Badge>}
        {status === 'never-entered' && <Badge tone="neutral">Ainda não entrou</Badge>}
        {status === 'invite-pending' && <Badge tone="warning">Convite pendente</Badge>}
      </div>
      <p className="bd-muted bd-share__seen">
        {status === 'entered' ? (
          <>
            Entrou pela primeira vez em <strong>{formatWhen(member.firstSeenAt)}</strong> · último acesso{' '}
            <strong>{formatWhen(member.lastSeenAt)}</strong> · {member.visits}{' '}
            {member.visits === 1 ? 'acesso' : 'acessos'}
          </>
        ) : status === 'invite-pending' ? (
          'Recebeu o convite por e-mail, mas ainda não definiu a senha.'
        ) : (
          'Ainda não abriu o quadro.'
        )}
      </p>

      {settingPassword && (
        <form
          className="bd-share__password"
          onSubmit={(event) => {
            event.preventDefault()
            void run(
              () => sharing.setPassword(boardId, member.userId, password),
              () => {
                setSettingPassword(false)
                setPassword('')
                onNotice(`Senha de ${who} definida. Avise a pessoa: ela já pode entrar.`)
                onChanged()
              },
            )
          }}
        >
          <TextField
            label="Nova senha"
            value={password}
            autoComplete="off"
            onChange={(event) => setPassword(event.target.value)}
          />
          <Button variant="ghost" size="sm" onClick={() => setPassword(generatePassword(randomIndex))}>
            Gerar senha
          </Button>
          <Button size="sm" type="submit" loading={busy} disabled={password === ''}>
            Salvar senha
          </Button>
        </form>
      )}
      {error && <Alert tone="danger">{error}</Alert>}

      <div className="ds-actions">
        <Button variant="ghost" size="sm" onClick={() => setSettingPassword((open) => !open)}>
          Definir senha
        </Button>
        {member.email && (
          <Button
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={() =>
              void run(
                () => sharing.sendPasswordReset(boardId, member.userId),
                () => onNotice(`Link para criar nova senha enviado a ${member.email}.`),
              )
            }
          >
            Enviar link de senha
          </Button>
        )}
        <Button
          variant="danger"
          size="sm"
          disabled={busy}
          onClick={() => {
            if (!window.confirm(`Tirar ${who} deste quadro? Ela deixa de ver o quadro na hora.`)) return
            void run(
              () => sharing.unshare(boardId, member.userId),
              () => {
                onNotice(`${who} não vê mais este quadro.`)
                onChanged()
              },
            )
          }}
        >
          Remover
        </Button>
      </div>
    </li>
  )
}

/**
 * "Compartilhar": dá a uma pessoa de fora da equipe acesso a ESTE quadro — ela só vê esse quadro e pode comentar.
 * Mostra quem já participa, se entrou e quando. Quem compartilhou recebe uma notificação a cada entrada e comentário.
 */
export function ShareBoardPanel({ boardId, onClose }: { boardId: string; onClose: () => void }) {
  const { sharing } = useBoards()
  const { state, reload } = useLoad(() => sharing.members(boardId), [sharing, boardId])
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const link = `${window.location.origin}/quadros`

  async function share() {
    setBusy(true)
    setError(null)
    setNotice(null)
    const result = await sharing.share(boardId, { email, name, password })
    const shown = email.trim().toLowerCase()
    setBusy(false)
    if (!result.ok) return setError(result.error.message)
    setNotice(
      result.value.invited
        ? `Convite enviado para ${shown}. A pessoa define a senha pelo link do e-mail.`
        : `${shown} já pode entrar com a senha definida. Envie a ela o link abaixo e a senha.`,
    )
    setEmail('')
    setName('')
    setPassword('')
    reload()
  }

  return (
    <Card className="bd-share" role="region" aria-label="Compartilhar quadro">
      <div className="bd-import__head">
        <h2>Compartilhar quadro</h2>
        <Button variant="ghost" size="sm" onClick={onClose}>
          Fechar
        </Button>
      </div>
      <p className="bd-muted">
        A pessoa entra com login próprio e vê <strong>somente este quadro</strong> — nada do resto do sistema.
        Ela acompanha os cards e pode <strong>comentar</strong>; não cria nem altera cards. Você é avisado
        quando ela entra e a cada comentário.
      </p>

      <form
        className="bd-share__form"
        onSubmit={(event) => {
          event.preventDefault()
          void share()
        }}
        noValidate
      >
        <TextField
          label="E-mail da pessoa"
          type="email"
          autoComplete="off"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <TextField
          label="Nome"
          autoComplete="off"
          value={name}
          onChange={(event) => setName(event.target.value)}
          hint="Obrigatório para quem ainda não tem conta."
        />
        <div className="bd-share__pass">
          <TextField
            label="Senha (opcional)"
            autoComplete="off"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            hint="Sem senha, a pessoa recebe um convite por e-mail para criar a dela."
          />
          <Button variant="ghost" size="sm" onClick={() => setPassword(generatePassword(randomIndex))}>
            Gerar senha
          </Button>
        </div>
        {error && <Alert tone="danger">{error}</Alert>}
        <div className="ds-actions ds-actions--end">
          <Button type="submit" loading={busy} disabled={email.trim() === ''}>
            {password === '' ? 'Convidar por e-mail' : 'Compartilhar com esta senha'}
          </Button>
        </div>
      </form>

      {notice && <Alert tone="success">{notice}</Alert>}

      <section aria-label="Quem tem acesso">
        <h3>Quem tem acesso</h3>
        <p className="bd-muted">
          Link para entrar: <code>{link}</code>{' '}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void navigator.clipboard?.writeText(link).then(() => setNotice('Link copiado.'))}
          >
            Copiar link
          </Button>
        </p>
        {state.status === 'loading' && <Spinner />}
        {state.status === 'error' && <Alert tone="danger">{state.message}</Alert>}
        {state.status === 'ready' &&
          (state.value.length === 0 ? (
            <p className="bd-muted">Ninguém de fora da equipe tem acesso a este quadro ainda.</p>
          ) : (
            <ul className="bd-share__list">
              {state.value.map((member) => (
                <MemberRow
                  key={member.userId}
                  boardId={boardId}
                  member={member}
                  onChanged={reload}
                  onNotice={setNotice}
                />
              ))}
            </ul>
          ))}
      </section>
    </Card>
  )
}
