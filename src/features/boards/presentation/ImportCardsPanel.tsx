import { useState } from 'react'
import { AssigneePicker } from './AssigneePicker'
import { useBoards } from './boards-context'
import type { BoardData } from '../domain/board-data'
import { PRIORITIES, PRIORITY_LABELS, type CardPriority } from '../domain/card'
import {
  defaultColumnId,
  IMPORT_PURPOSE,
  MAX_IMPORT_TEXT,
  type ImportContext,
  type ImportDraft,
} from '../domain/import-cards'
import type { Person } from '../domain/person'
import { useAiAvailable } from '@/features/ai-center'
import { Alert, Button, Card, SelectField, TextAreaField, TextField } from '@/shared/ui'

/** Item em revisão: a proposta + o que a pessoa decidiu (criar ou não). */
interface Row extends ImportDraft {
  readonly key: number
  readonly include: boolean
}

let rowKey = 0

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
  const [rows, setRows] = useState<Row[]>([])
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
    // Repetida de um card que já existe começa desmarcada: a pessoa decide.
    setRows(drafts.map((draft) => ({ ...draft, key: ++rowKey, include: draft.duplicateOf === null })))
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

  const patch = (key: number, changes: Partial<Row>) => {
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...changes } : row)))
    if (changes.title?.trim()) setBlank((current) => new Set([...current].filter((k) => k !== key)))
  }

  function addBlank() {
    setRows((current) => [
      ...current,
      {
        key: ++rowKey,
        include: true,
        title: '',
        description: '',
        assigneeIds: [],
        assigneeHints: [],
        assigneeNotes: [],
        priority: 'medium',
        dueDate: null,
        columnId,
        duplicateOf: null,
        source: '',
      },
    ])
  }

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
        <>
          <p className="bd-muted">
            Cole a lista de pendências (uma por linha, anotações de reunião, mensagens…). Cada pendência vira
            um card com título breve e a ação na descrição; se o texto citar alguém do quadro (“Mariana: …”,
            “@Erich”), já vai como responsável. <strong>Você revisa tudo antes de criar.</strong>
          </p>
          <TextAreaField
            label="Lista de pendências"
            rows={9}
            value={text}
            onChange={(event) => setText(event.target.value.slice(0, MAX_IMPORT_TEXT))}
            hint={`${text.length.toLocaleString('pt-BR')} / ${MAX_IMPORT_TEXT.toLocaleString('pt-BR')} caracteres`}
          />
          {error && <Alert tone="danger">{error}</Alert>}
          <div className="ds-actions ds-actions--end">
            <Button variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button
              variant="secondary"
              onClick={splitLocal}
              disabled={text.trim().length < 3 || busy !== null}
            >
              Separar sem IA
            </Button>
            <Button
              onClick={() => void splitWithAi()}
              loading={busy === 'ai'}
              disabled={text.trim().length < 3 || busy !== null || ai !== 'available'}
              title={
                ai === 'unavailable'
                  ? 'A IA não está configurada para este uso. Use “Separar sem IA” ou peça ao administrador para escolher um modelo na Central de IA.'
                  : undefined
              }
            >
              {busy === 'ai' ? 'Separando com IA…' : 'Separar com IA'}
            </Button>
          </div>
          {ai === 'unavailable' && (
            <p className="bd-muted">
              A IA ainda não está ativada para importar listas. “Separar sem IA” separa por linha e reconhece
              “Nome:”, “@nome”, prazos como 25/11 e “urgente”.
            </p>
          )}
        </>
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
              <li key={row.key} className="bd-import__row" data-off={!row.include || undefined}>
                <div className="bd-import__top">
                  <label className="ds-check">
                    <input
                      type="checkbox"
                      checked={row.include}
                      aria-label={`Criar o card ${index + 1}`}
                      onChange={(event) => patch(row.key, { include: event.target.checked })}
                    />
                  </label>
                  <TextField
                    label={`Título do card ${index + 1}`}
                    value={row.title}
                    maxLength={200}
                    error={blank.has(row.key) ? 'Dê um título a este card.' : null}
                    onChange={(event) => patch(row.key, { title: event.target.value })}
                  />
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Remover o item ${index + 1}`}
                    onClick={() => setRows((current) => current.filter((other) => other.key !== row.key))}
                  >
                    Remover
                  </Button>
                </div>
                <TextAreaField
                  label={`Descrição do card ${index + 1}`}
                  rows={2}
                  value={row.description}
                  onChange={(event) => patch(row.key, { description: event.target.value })}
                />
                <div className="bd-import__grid">
                  <SelectField
                    label="Prioridade"
                    value={row.priority}
                    onChange={(event) => patch(row.key, { priority: event.target.value as CardPriority })}
                  >
                    {PRIORITIES.map((priority) => (
                      <option key={priority} value={priority}>
                        {PRIORITY_LABELS[priority]}
                      </option>
                    ))}
                  </SelectField>
                  <SelectField
                    label="Coluna"
                    value={row.columnId}
                    onChange={(event) => patch(row.key, { columnId: event.target.value })}
                  >
                    {data.columns.map((column) => (
                      <option key={column.id} value={column.id}>
                        {column.title}
                      </option>
                    ))}
                  </SelectField>
                  <TextField
                    label="Prazo"
                    type="date"
                    value={row.dueDate ?? ''}
                    onChange={(event) => patch(row.key, { dueDate: event.target.value || null })}
                  />
                </div>
                <AssigneePicker
                  people={people}
                  value={row.assigneeIds}
                  onChange={(assigneeIds) => patch(row.key, { assigneeIds })}
                />
                {row.assigneeNotes.length > 0 && row.assigneeIds.length > 0 && (
                  <p className="bd-import__note">
                    Responsável reconhecido pelo nome: {row.assigneeNotes.join('; ')}. Confira.
                  </p>
                )}
                {row.assigneeHints.map((hint) => (
                  <p key={hint} className="bd-import__note bd-import__note--warn">
                    “{hint}” aparece no texto, mas não deu para saber quem é entre as pessoas do quadro.
                    Escolha o responsável acima ou deixe sem.
                  </p>
                ))}
                {row.duplicateOf !== null && (
                  <p className="bd-import__note bd-import__note--warn">
                    Parece a mesma pendência do card #{row.duplicateOf}, que já existe
                    {row.include ? '' : ' — por isso veio desmarcada'}. Marque se quiser criar mesmo assim.
                  </p>
                )}
                {row.source && <p className="bd-import__note">Do texto: “{row.source}”</p>}
              </li>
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
