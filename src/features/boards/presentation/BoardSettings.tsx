import { useState } from 'react'
import { BoardForm } from './BoardForm'
import type { Board, BoardDraft } from '../domain/board'
import type { Result } from '@/shared/kernel/result'
import { Alert, Button, Card } from '@/shared/ui'

/** Configurações do quadro (nome, tipo, cor, link). Só quem edita chega aqui. */
export function BoardSettings({
  board,
  onSave,
  onClose,
}: {
  board: Board
  onSave: (draft: BoardDraft) => Promise<Result<void>>
  onClose: () => void
}) {
  const [draft, setDraft] = useState<BoardDraft>({
    title: board.title,
    description: board.description,
    type: board.type,
    color: board.color,
    accessLink: board.accessLink,
  })
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function save() {
    setSaving(true)
    setError(null)
    const result = await onSave(draft)
    setSaving(false)
    if (result.ok) onClose()
    else setError(result.error.message)
  }

  return (
    <Card className="bd-new">
      <h2>Configurações do quadro</h2>
      <BoardForm draft={draft} onChange={(patch) => setDraft((current) => ({ ...current, ...patch }))} />
      {error && <Alert tone="danger">{error}</Alert>}
      <div className="bd-actions">
        <Button variant="ghost" onClick={onClose} disabled={saving}>
          Cancelar
        </Button>
        <Button onClick={() => void save()} loading={saving}>
          Salvar
        </Button>
      </div>
    </Card>
  )
}
