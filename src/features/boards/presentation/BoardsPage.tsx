import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BoardForm } from './BoardForm'
import { useBoards } from './boards-context'
import { useLoad } from '@/shared/kernel/use-load'
import { BOARD_TYPE_LABELS, EMPTY_BOARD_DRAFT, type BoardDraft, type BoardSummary } from '../domain/board'
import { useAccess } from '@/features/access-control'
import { Alert, Button, buttonClassName, Card, Spinner } from '@/shared/ui'

function NewBoard({ onCancel }: { onCancel: () => void }) {
  const { boards } = useBoards()
  const navigate = useNavigate()
  const [draft, setDraft] = useState<BoardDraft>(EMPTY_BOARD_DRAFT)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function create() {
    setSaving(true)
    setError(null)
    const result = await boards.create(draft)
    setSaving(false)
    if (result.ok) navigate(`/painel/quadros/${result.value}`)
    else setError(result.error.message)
  }

  return (
    <Card className="bd-new">
      <h2>Novo quadro</h2>
      <BoardForm draft={draft} onChange={(patch) => setDraft((current) => ({ ...current, ...patch }))} />
      {error && <Alert tone="danger">{error}</Alert>}
      <div className="bd-actions">
        <Button variant="ghost" onClick={onCancel} disabled={saving}>
          Cancelar
        </Button>
        <Button onClick={() => void create()} loading={saving}>
          Criar quadro
        </Button>
      </div>
    </Card>
  )
}

function BoardTile({
  board,
  canEdit,
  onArchive,
}: {
  board: BoardSummary
  canEdit: boolean
  onArchive: () => void
}) {
  const percent = board.cardCount === 0 ? 0 : Math.round((board.doneCount / board.cardCount) * 100)
  return (
    <li>
      <Card className="bd-board-tile" style={{ '--board-color': board.color } as React.CSSProperties}>
        <div className="bd-board-tile__head">
          <span className="bd-board-tile__type">{BOARD_TYPE_LABELS[board.type]}</span>
          {canEdit && (
            <Button variant="ghost" size="sm" onClick={onArchive} aria-label={`Arquivar ${board.title}`}>
              Arquivar
            </Button>
          )}
        </div>
        <h2>
          <Link to={`/painel/quadros/${board.id}`}>{board.title}</Link>
        </h2>
        {board.description && <p className="bd-muted">{board.description}</p>}
        <div
          className="bd-progress"
          role="progressbar"
          aria-label="Cards concluídos"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <span style={{ transform: `scaleX(${percent / 100})` }} />
        </div>
        <p className="bd-muted">
          {board.doneCount} de {board.cardCount} concluídos
        </p>
      </Card>
    </li>
  )
}

export default function BoardsPage() {
  const { boards } = useBoards()
  const { policy } = useAccess()
  const canEdit = policy.can('quadros', 2)
  const { state, reload } = useLoad(() => boards.list(), [boards])
  const [creating, setCreating] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  async function archive(board: BoardSummary) {
    if (!window.confirm(`Arquivar “${board.title}”? Ele some da lista, mas nada é apagado.`)) return
    const result = await boards.archive(board.id)
    if (result.ok) reload()
    else setProblem(result.error.message)
  }

  return (
    <div className="bd-page">
      <header className="bd-page__head">
        <div>
          <h1>Quadros</h1>
          <p className="bd-muted">Kanban e Scrum para organizar o trabalho da equipe.</p>
        </div>
        <div className="ds-actions">
          <Link to="/painel/quadros/todos" className={buttonClassName('secondary')}>
            Todos os cards
          </Link>
          {canEdit && !creating && <Button onClick={() => setCreating(true)}>Novo quadro</Button>}
        </div>
      </header>

      {problem && <Alert tone="danger">{problem}</Alert>}
      {creating && <NewBoard onCancel={() => setCreating(false)} />}

      {state.status === 'loading' && <Spinner />}
      {state.status === 'error' && <Alert tone="danger">{state.message}</Alert>}
      {state.status === 'ready' &&
        (state.value.length === 0 ? (
          !creating && (
            <Card className="bd-empty">
              <h2>Nenhum quadro ainda</h2>
              <p className="bd-muted">
                {canEdit
                  ? 'Crie o primeiro quadro para organizar tarefas e acompanhar o andamento.'
                  : 'Quando um quadro for criado, ele aparece aqui.'}
              </p>
            </Card>
          )
        ) : (
          <ul className="bd-board-grid">
            {state.value.map((board) => (
              <BoardTile
                key={board.id}
                board={board}
                canEdit={canEdit}
                onArchive={() => void archive(board)}
              />
            ))}
          </ul>
        ))}
    </div>
  )
}
