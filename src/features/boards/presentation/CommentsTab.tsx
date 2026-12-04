import { useState } from 'react'
import { useBoards } from './boards-context'
import { useLoad } from '@/shared/kernel/use-load'
import { personName, type Person } from '../domain/person'
import { useAccess } from '@/features/access-control'
import { Alert, Button, Spinner, TextAreaField } from '@/shared/ui'

/** Comentários do card. Quem só vê os quadros também pode comentar (regra do banco). */
export function CommentsTab({
  cardId,
  people,
  canEdit,
}: {
  cardId: string
  people: readonly Person[]
  canEdit: boolean
}) {
  const { cards } = useBoards()
  const { profile } = useAccess()
  const { state, mutate } = useLoad(() => cards.comments(cardId), [cards, cardId])
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)

  if (state.status === 'loading') return <Spinner />
  if (state.status === 'error') return <Alert tone="danger">{state.message}</Alert>

  async function add() {
    const result = await cards.addComment(cardId, text)
    if (!result.ok) return setError(result.error.message)
    mutate((current) => [...current, result.value])
    setText('')
    setError(null)
  }

  async function remove(id: string) {
    const result = await cards.removeComment(id)
    if (result.ok) mutate((current) => current.filter((comment) => comment.id !== id))
    else setError(result.error.message)
  }

  return (
    <div className="bd-comments">
      {state.value.length === 0 && <p className="bd-muted">Nenhum comentário ainda.</p>}
      <ul>
        {state.value.map((comment) => (
          <li key={comment.id}>
            <p className="bd-comments__who">
              <strong>{personName(people.find((person) => person.id === comment.authorId))}</strong>
              <time dateTime={comment.createdAt}>{new Date(comment.createdAt).toLocaleString('pt-BR')}</time>
            </p>
            <p className="bd-comments__text">{comment.content}</p>
            {(comment.authorId === profile.id || canEdit) && (
              <Button variant="ghost" size="sm" onClick={() => void remove(comment.id)}>
                Excluir comentário
              </Button>
            )}
          </li>
        ))}
      </ul>
      {error && <Alert tone="danger">{error}</Alert>}
      <form
        onSubmit={(event) => {
          event.preventDefault()
          void add()
        }}
      >
        <TextAreaField
          label="Novo comentário"
          rows={3}
          maxLength={2000}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <Button type="submit" size="sm">
          Comentar
        </Button>
      </form>
    </div>
  )
}
