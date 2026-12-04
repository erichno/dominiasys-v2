import { useState } from 'react'
import { canHaveChildren, parentCandidates, type Card } from '../domain/card'
import { Alert, Button, SelectField, TextField } from '@/shared/ui'

interface StorySectionProps {
  card: Card
  boardCards: readonly Card[]
  canEdit: boolean
  onSetParent: (parentId: string | null) => void
  onAddChild: (title: string) => Promise<{ ok: boolean; message?: string }>
  onOpenCard: (id: string) => void
}

/** Hierarquia de 2 níveis: uma história tem cards filhos; os demais podem pertencer a uma história. */
export function StorySection({
  card,
  boardCards,
  canEdit,
  onSetParent,
  onAddChild,
  onOpenCard,
}: StorySectionProps) {
  const [title, setTitle] = useState('')
  const [error, setError] = useState<string | null>(null)

  if (card.type === 'historia') {
    const children = boardCards.filter((other) => other.parentId === card.id)

    async function add() {
      if (title.trim() === '') return
      const result = await onAddChild(title)
      if (result.ok) {
        setTitle('')
        setError(null)
      } else setError(result.message ?? null)
    }

    return (
      <section className="bd-section" aria-label="Cards desta história">
        <h3>Cards desta história</h3>
        {children.length === 0 && <p className="bd-muted">Nenhum card filho ainda.</p>}
        <ul className="bd-children">
          {children.map((child) => (
            <li key={child.id}>
              <button type="button" onClick={() => onOpenCard(child.id)}>
                #{child.number} {child.title}
              </button>
            </li>
          ))}
        </ul>
        {error && <Alert tone="danger">{error}</Alert>}
        {canEdit && canHaveChildren(card) && (
          <form
            className="bd-inline-add"
            onSubmit={(event) => {
              event.preventDefault()
              void add()
            }}
          >
            <TextField
              label="Novo card filho"
              value={title}
              maxLength={200}
              onChange={(event) => setTitle(event.target.value)}
            />
            <Button type="submit" variant="secondary" size="sm">
              Adicionar card filho
            </Button>
          </form>
        )}
      </section>
    )
  }

  const candidates = parentCandidates(card, boardCards)
  if (candidates.length === 0 && card.parentId === null) return null
  return (
    <SelectField
      label="História"
      value={card.parentId ?? ''}
      disabled={!canEdit}
      onChange={(event) => onSetParent(event.target.value || null)}
    >
      <option value="">Nenhuma</option>
      {candidates.map((story) => (
        <option key={story.id} value={story.id}>
          #{story.number} {story.title}
        </option>
      ))}
    </SelectField>
  )
}
