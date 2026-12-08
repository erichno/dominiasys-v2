import { Link, Navigate, useParams } from 'react-router-dom'
import { BoardView } from './BoardView'
import { useBoards } from './boards-context'
import { useBoardScreen } from './use-board-screen'
import { BOARD_TYPE_LABELS } from '../domain/board'
import { GUEST_HOME } from '@/features/access-control'
import { useLoad } from '@/shared/kernel/use-load'
import { Alert, Card, Spinner } from '@/shared/ui'

/** Lista dos quadros compartilhados com a pessoa. Com um só, abre direto nele. */
export function GuestBoardsPage() {
  const { boards } = useBoards()
  const { state } = useLoad(() => boards.list(), [boards])

  if (state.status === 'loading') return <Spinner />
  if (state.status === 'error') return <Alert tone="danger">{state.message}</Alert>
  if (state.value.length === 1) return <Navigate to={`${GUEST_HOME}/${state.value[0]!.id}`} replace />

  return (
    <div className="bd-page">
      <header className="bd-page__head">
        <div>
          <h1>Quadros compartilhados com você</h1>
          <p className="bd-muted">Você acompanha os cards e pode comentar neles.</p>
        </div>
      </header>
      {state.value.length === 0 ? (
        <Card className="bd-empty">
          <h2>Nenhum quadro compartilhado</h2>
          <p className="bd-muted">
            Nenhum quadro foi compartilhado com você ainda. Fale com quem te convidou.
          </p>
        </Card>
      ) : (
        <ul className="bd-board-grid">
          {state.value.map((board) => (
            <li key={board.id}>
              <Card className="bd-board-tile" style={{ '--board-color': board.color } as React.CSSProperties}>
                <div className="bd-board-tile__head">
                  <span className="bd-board-tile__type">{BOARD_TYPE_LABELS[board.type]}</span>
                </div>
                <h2>
                  <Link to={`${GUEST_HOME}/${board.id}`}>{board.title}</Link>
                </h2>
                {board.description && <p className="bd-muted">{board.description}</p>}
                <p className="bd-muted">
                  {board.doneCount} de {board.cardCount} concluídos
                </p>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function GuestBoardScreen({ boardId }: { boardId: string }) {
  const { state, problem, actions } = useBoardScreen(boardId, { trackVisit: true })
  const { boards } = useBoards()
  // Só para saber se há para onde voltar: com um único quadro compartilhado, não há.
  const { state: list } = useLoad(() => boards.list(), [boards])
  const several = list.status === 'ready' && list.value.length > 1

  if (state.status === 'loading') return <Spinner />
  if (state.status === 'error') {
    return (
      <div className="bd-page">
        <Alert tone="danger">Este quadro não existe ou não foi compartilhado com você.</Alert>
        <Link to={GUEST_HOME}>← Meus quadros</Link>
      </div>
    )
  }
  return (
    <BoardView
      data={state.data}
      people={state.people}
      problem={problem}
      actions={actions}
      basePath={GUEST_HOME}
      showBack={several}
    />
  )
}

/** Um quadro compartilhado: a pessoa vê tudo dele e comenta nos cards. O `key` zera o estado ao trocar de quadro. */
export function GuestBoardPage() {
  const { id = '' } = useParams()
  return <GuestBoardScreen key={id} boardId={id} />
}
