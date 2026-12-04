import { useBoards } from './boards-context'
import { useLoad } from '@/shared/kernel/use-load'
import { describeActivity } from '../domain/activity'
import { personName, type Person } from '../domain/person'
import { Alert, Spinner } from '@/shared/ui'

/** Histórico do card: quem mudou o quê e quando (gravado pelo banco, não pelo navegador). */
export function ActivityTab({ cardId, people }: { cardId: string; people: readonly Person[] }) {
  const { cards } = useBoards()
  const { state } = useLoad(() => cards.activity(cardId), [cards, cardId])

  if (state.status === 'loading') return <Spinner />
  if (state.status === 'error') return <Alert tone="danger">{state.message}</Alert>
  if (state.value.length === 0) return <p className="bd-muted">Sem histórico.</p>

  return (
    <ul className="bd-activity">
      {state.value.map((entry) => (
        <li key={entry.id}>
          <strong>{personName(people.find((person) => person.id === entry.actorId))}</strong>{' '}
          {describeActivity(entry)}
          <time dateTime={entry.createdAt}>{new Date(entry.createdAt).toLocaleString('pt-BR')}</time>
        </li>
      ))}
    </ul>
  )
}
