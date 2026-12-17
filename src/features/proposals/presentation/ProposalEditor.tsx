import { useMemo, useState } from 'react'
import { blankItem, cloneItem, toInputs, totalsOf, type ItemInput } from './item-inputs'
import { ProposalItemRow } from './ProposalItemRow'
import { ProposalTextSection } from './ProposalTextSection'
import { ProposalTotalsSummary } from './ProposalTotalsSummary'
import type { ClientOption, ProposalDraft } from '../domain/proposal'
import type { ProposalTemplate } from '../domain/template'
import { itemFromInput } from '../domain/validation'
import { centsToInput, parseMoneyToCents } from '@/shared/kernel/money'
import { Alert, Button, Card, SelectField, TextAreaField, TextField } from '@/shared/ui'

/**
 * Formulário da proposta (cabeçalho + itens). Devolve o rascunho já em tipos do domínio; a validação e o
 * salvamento ficam com quem o usa (`onSubmit` devolve a mensagem de erro, ou null se deu certo).
 */
export function ProposalEditor({
  initial,
  clients,
  templates,
  onSubmit,
}: {
  initial: ProposalDraft
  clients: readonly ClientOption[]
  templates: readonly ProposalTemplate[]
  onSubmit: (draft: ProposalDraft, send: boolean) => Promise<string | null>
}) {
  const [draft, setDraft] = useState(initial)
  const [rows, setRows] = useState<ItemInput[]>(() => toInputs(initial))
  const [discount, setDiscount] = useState(() =>
    initial.discountCents ? centsToInput(initial.discountCents) : '',
  )
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState<'save' | 'send' | null>(null)
  const set = (patch: Partial<ProposalDraft>) => setDraft((current) => ({ ...current, ...patch }))

  const choices = clients.filter((client) => !client.archived || client.id === draft.clientId)
  const totals = useMemo(() => totalsOf(rows, discount), [rows, discount])

  async function submit(send: boolean) {
    setError(null)
    setNotice(null)
    const discountCents = parseMoneyToCents(discount)
    if (discountCents === null) return setError('Desconto inválido. Use o formato 1.500,00.')
    const items = []
    for (const [index, row] of rows.entries()) {
      const parsed = itemFromInput(row)
      if (!parsed.ok) return setError(`Item ${index + 1}: ${parsed.error.message}`)
      items.push(parsed.value)
    }
    setBusy(send ? 'send' : 'save')
    const problem = await onSubmit({ ...draft, items, discountCents }, send)
    setBusy(null)
    if (problem) setError(problem)
    else if (!send) setNotice('Rascunho salvo.')
  }

  const patchRow = (key: number, patch: Partial<ItemInput>) =>
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)))
  const moveRow = (from: number, delta: -1 | 1) =>
    setRows((current) => {
      const to = from + delta
      if (to < 0 || to >= current.length) return current
      const next = [...current]
      const [moved] = next.splice(from, 1)
      if (moved) next.splice(to, 0, moved)
      return next
    })
  const duplicateRow = (from: number) =>
    setRows((current) => {
      const source = current[from]
      return source ? [...current.slice(0, from + 1), cloneItem(source), ...current.slice(from + 1)] : current
    })

  return (
    <div className="pr-editor">
      <Card className="pr-section">
        <h2>Dados da proposta</h2>
        <div className="ds-form-grid">
          <SelectField
            label="Cliente"
            value={draft.clientId}
            onChange={(event) => set({ clientId: event.target.value })}
          >
            <option value="">Escolha o cliente…</option>
            {choices.map((client) => (
              <option key={client.id} value={client.id}>
                {client.name}
              </option>
            ))}
          </SelectField>
          <TextField
            label="Válida até"
            type="date"
            value={draft.validUntil}
            hint="Deixe em branco se não tiver prazo de validade."
            onChange={(event) => set({ validUntil: event.target.value })}
          />
          <div className="ds-form-grid__wide">
            <TextField
              label="Título"
              value={draft.title}
              maxLength={140}
              placeholder="Ex.: Portal do cliente e integração com o ERP"
              onChange={(event) => set({ title: event.target.value })}
            />
          </div>
          <div className="ds-form-grid__wide">
            <TextAreaField
              label="Objetivo e escopo"
              value={draft.summary}
              rows={5}
              maxLength={5000}
              hint="O que será feito e por quê. Aparece no início do documento."
              onChange={(event) => set({ summary: event.target.value })}
            />
          </div>
        </div>
      </Card>

      <Card className="pr-section">
        <h2>Itens</h2>
        {rows.length === 0 && (
          <p className="ds-muted">Nenhum item. Adicione os serviços e produtos da proposta.</p>
        )}
        <ol className="pr-items">
          {rows.map((row, index) => (
            <ProposalItemRow
              key={row.key}
              index={index}
              count={rows.length}
              row={row}
              onChange={(patch) => patchRow(row.key, patch)}
              onMove={(delta) => moveRow(index, delta)}
              onDuplicate={() => duplicateRow(index)}
              onRemove={() => setRows((current) => current.filter((r) => r.key !== row.key))}
            />
          ))}
        </ol>
        <div>
          <Button variant="secondary" onClick={() => setRows((current) => [...current, blankItem()])}>
            Adicionar item
          </Button>
        </div>
      </Card>

      <ProposalTextSection
        draft={draft}
        templates={templates}
        onBodyChange={(body) => set({ body })}
        onError={setError}
        onNotice={setNotice}
      />

      <Card className="pr-section">
        <h2>Condições</h2>
        <div className="ds-form-grid">
          <TextField
            label="Desconto"
            value={discount}
            inputMode="decimal"
            placeholder="0,00"
            hint="Aplicado ao valor inicial (único + por hora)."
            onChange={(event) => setDiscount(event.target.value)}
          />
          <TextField
            label="Prazo de entrega"
            value={draft.deliveryNotes}
            maxLength={1000}
            placeholder="Ex.: 8 semanas após o aceite"
            onChange={(event) => set({ deliveryNotes: event.target.value })}
          />
          <div className="ds-form-grid__wide">
            <TextAreaField
              label="Condições de pagamento"
              value={draft.paymentTerms}
              rows={3}
              maxLength={2000}
              placeholder="Ex.: 50% no aceite e 50% na entrega, via PIX ou boleto."
              onChange={(event) => set({ paymentTerms: event.target.value })}
            />
          </div>
        </div>
        {rows.some((row) => row.alternative) && (
          <p className="ds-muted">
            Os planos alternativos não entram na soma abaixo: o cliente escolhe um e o valor passa a valer na
            aprovação.
          </p>
        )}
        <ProposalTotalsSummary totals={totals} />
      </Card>

      {error && <Alert tone="danger">{error}</Alert>}
      {notice && <Alert tone="success">{notice}</Alert>}
      <div className="ds-actions ds-actions--end">
        <Button
          variant="secondary"
          onClick={() => void submit(false)}
          loading={busy === 'save'}
          disabled={busy !== null}
        >
          Salvar rascunho
        </Button>
        <Button onClick={() => void submit(true)} loading={busy === 'send'} disabled={busy !== null}>
          Salvar e enviar
        </Button>
      </div>
    </div>
  )
}
