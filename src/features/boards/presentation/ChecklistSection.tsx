import { useState } from 'react'
import { useBoards } from './boards-context'
import { useLoad } from '@/shared/kernel/use-load'
import { checklistProgress } from '../domain/checklist'
import { Alert, Button, Spinner, TextField } from '@/shared/ui'

export function ChecklistSection({ cardId, canEdit }: { cardId: string; canEdit: boolean }) {
  const { cards } = useBoards()
  const { state, mutate } = useLoad(() => cards.checklist(cardId), [cards, cardId])
  const [title, setTitle] = useState('')
  const [error, setError] = useState<string | null>(null)

  if (state.status === 'loading') return <Spinner />
  if (state.status === 'error') return <Alert tone="danger">{state.message}</Alert>
  const items = state.value
  const progress = checklistProgress(items)

  async function add() {
    if (title.trim() === '') return
    const result = await cards.addChecklistItem(cardId, title, items)
    if (!result.ok) return setError(result.error.message)
    mutate((current) => [...current, result.value])
    setTitle('')
    setError(null)
  }

  async function toggle(id: string, done: boolean) {
    mutate((current) => current.map((item) => (item.id === id ? { ...item, done } : item)))
    const result = await cards.setChecklistItemDone(id, done)
    if (!result.ok) {
      mutate((current) => current.map((item) => (item.id === id ? { ...item, done: !done } : item)))
      setError(result.error.message)
    }
  }

  async function remove(id: string) {
    const result = await cards.removeChecklistItem(id)
    if (result.ok) mutate((current) => current.filter((item) => item.id !== id))
    else setError(result.error.message)
  }

  return (
    <section className="bd-section" aria-labelledby={`checklist-${cardId}`}>
      <h3 id={`checklist-${cardId}`}>
        Checklist{' '}
        {progress.total > 0 && (
          <span className="bd-muted">
            {progress.done}/{progress.total}
          </span>
        )}
      </h3>
      {progress.total > 0 && (
        <div
          className="bd-progress"
          role="progressbar"
          aria-label="Checklist concluído"
          aria-valuenow={progress.percent}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <span style={{ transform: `scaleX(${progress.percent / 100})` }} />
        </div>
      )}
      <ul className="bd-checklist">
        {items.map((item) => (
          <li key={item.id}>
            <label>
              <input
                type="checkbox"
                checked={item.done}
                disabled={!canEdit}
                onChange={(event) => void toggle(item.id, event.target.checked)}
              />
              <span className={item.done ? 'is-done' : undefined}>{item.title}</span>
            </label>
            {canEdit && (
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Remover item ${item.title}`}
                onClick={() => void remove(item.id)}
              >
                ✕
              </Button>
            )}
          </li>
        ))}
      </ul>
      {error && <Alert tone="danger">{error}</Alert>}
      {canEdit && (
        <form
          className="bd-inline-add"
          onSubmit={(event) => {
            event.preventDefault()
            void add()
          }}
        >
          <TextField
            label="Novo item"
            value={title}
            maxLength={200}
            onChange={(event) => setTitle(event.target.value)}
          />
          <Button type="submit" variant="secondary" size="sm">
            Adicionar item
          </Button>
        </form>
      )}
    </section>
  )
}
