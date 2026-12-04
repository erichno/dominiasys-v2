import { Link, useParams } from 'react-router-dom'
import { BoardView } from './BoardView'
import { useBoardScreen } from './use-board-screen'
import { Alert, Spinner } from '@/shared/ui'

function BoardScreen({ boardId }: { boardId: string }) {
  const { state, problem, actions } = useBoardScreen(boardId)

  if (state.status === 'loading') return <Spinner />
  if (state.status === 'error') {
    return (
      <div className="bd-page">
        <Alert tone="danger">{state.message}</Alert>
        <Link to="/painel/quadros">← Voltar aos quadros</Link>
      </div>
    )
  }
  return <BoardView data={state.data} people={state.people} problem={problem} actions={actions} />
}

/** Rota /painel/quadros/:id. O `key` zera o estado da tela ao trocar de quadro. */
export default function BoardPage() {
  const { id = '' } = useParams()
  return <BoardScreen key={id} boardId={id} />
}
