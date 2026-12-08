import { useState } from 'react'
import { useBoards } from './boards-context'
import { ImportReviewRow } from './ImportReviewRow'
import { blankRow, toRows, type ImportRow } from './import-rows'
import { ImportTextStep } from './ImportTextStep'
import type { BoardData } from '../domain/board-data'
import { defaultColumnId, IMPORT_PURPOSE, type ImportContext, type ImportDraft } from '../domain/import-cards'
import type { Person } from '../domain/person'
import { useAiAvailable } from '@/features/ai-center'
import { Alert, Button, Card } from '@/shared/ui'

/**
 * "Importar lista": a pessoa cola pendências (uma por linha, anotações de reunião, mensagens…), a IA — ou uma
 * separação simples — propõe os cards, e ela REVISA tudo antes de criar: corrige título, responsável, coluna e
 * prazo, desmarca ou remove o que não quiser. Nada é criado antes de "Criar cards".
 */
export function ImportCardsPanel({
  data,
  people,
  today,
  onCreate,
  onClose,
}: {
  data: BoardData
  people: readonly Person[]
  today: string
  onCreate: (
    drafts: readonly ImportDraft[],
  ) => Promise<{ ok: true; count: number } | { ok: false; message: string }>
  onClose: () => void
}) {
  const { cardImport } = useBoards()
  const ai = useAiAvailable(IMPORT_PURPOSE)
  const [step, setStep] = useState<'text' | 'review'>('text')
  const [text, setText] = useState('')
  const [rows, setRows] = useState<ImportRow[]>([])
  const [usedAi, setUsedAi] = useState(false)
  const [busy, setBusy] = useState<'ai' | 'local' | 'create' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [blank, setBlank] = useState<ReadonlySet<number>>(new Set())

  const context: ImportContext = {
    columns: data.columns,
    people,
    openCards: data.cards.filter((card) => card.completedAt === null),
    today,
  }
  const included = rows.filter((row) => row.include)
  const columnId = defaultColumnId(data.columns)

  function review(drafts: readonly ImportDraft[], withAi: boolean) {
    setRows(toRows(drafts))
    setUsedAi(withAi)
    setBlank(new Set())
    setStep('review')
  }

  async function splitWithAi() {
    setError(null)
    setBusy('ai')
    const result = await cardImport.splitWithAi(text, context)
    setBusy(null)
    if (result.ok) review(result.value, true)
    else setError(`${result.error.message} Seu texto continua aqui.`)
  }

  function splitLocal() {
    setError(null)
    const result = cardImport.splitLocal(text, context)
    if (result.ok) review(result.value, false)
    else setError(result.error.message)
  }

  const patch = (key: number, changes: Partial<ImportRow>) => {
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...changes } : row)))
    if (changes.title?.trim()) setBlank((current) => new Set([...current].filter((k) => k !== key)))
  }

  const addBlank = () => setRows((current) => [...current, blankRow(columnId)])

  async function create() {
    setError(null)
    const empty = included.filter((row) => row.title.trim() === '')
    setBlank(new Set(empty.map((row) => row.key)))
    setBusy('create')
    const result = await onCreate(included)
    setBusy(null)
    if (!result.ok) setError(`${result.message} Nada foi criado: revise e tente de novo.`)
  }

  return (
    <Card className="bd-import" role="region" aria-label="Importar lista">
      <div className="bd-import__head">
        <h2>Importar lista</h2>
        <Button variant="ghost" size="sm" onClick={onClose} disabled={busy === 'create'}>
          Fechar
        </Button>
      </div>

      {step === 'text' ? (
        <ImportTextStep
          text={text}
          onTextChange={setText}
          ai={ai}
          busy={busy}
          error={error}
          onSplitWithAi={() => void splitWithAi()}
          onSplitLocal={splitLocal}
          onClose={onClose}
        />
      ) : (
        <>
          <p className="bd-muted" role="status">
            {usedAi ? 'A IA separou' : 'Separei'} <strong>{rows.length}</strong> pendência
            {rows.length === 1 ? '' : 's'}. <strong>Revise</strong>: ajuste título, responsável, coluna e
            prazo; desmarque ou remova o que não quiser. Nada foi criado ainda.
          </p>
          {error && <Alert tone="danger">{error}</Alert>}
          <ul className="bd-import__list">
            {rows.map((row, index) => (
              <ImportReviewRow
                key={row.key}
                row={row}
                index={index}
                columns={data.columns}
                people={people}
                titleMissing={blank.has(row.key)}
                onChange={(changes) => patch(row.key, changes)}
                onRemove={() => setRows((current) => current.filter((other) => other.key !== row.key))}
              />
            ))}
          </ul>
          <div className="ds-actions">
            <Button variant="ghost" size="sm" onClick={addBlank}>
              + Adicionar um item
            </Button>
          </div>
          <div className="ds-actions ds-actions--end">
            <Button
              variant="ghost"
              onClick={() => {
                setStep('text')
                setError(null)
              }}
              disabled={busy !== null}
            >
              Voltar ao texto
            </Button>
            <Button
              onClick={() => void create()}
              loading={busy === 'create'}
              disabled={included.length === 0}
            >
              {`Criar ${included.length} card${included.length === 1 ? '' : 's'}`}
            </Button>
          </div>
        </>
      )}
    </Card>
  )
}
