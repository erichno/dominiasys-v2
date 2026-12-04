import { useMemo, useState } from 'react'
import { useProposals } from './proposals-context'
import {
  BILLING_LABELS,
  BILLING_UNIT_LABELS,
  BILLINGS,
  BUSINESS_LINE_LABELS,
  BUSINESS_LINES,
  type Billing,
  type BusinessLine,
  type ClientOption,
  type ProposalDraft,
} from '../domain/proposal'
import { itemTotalCents, proposalTotals } from '../domain/pricing'
import type { ProposalTemplate } from '../domain/template'
import { itemFromInput } from '../domain/validation'
import { PARAMS, paramsUsedBy } from '../domain/variables'
import { centsToInput, formatCents, parseMoneyToCents } from '@/shared/kernel/money'
import { Alert, Button, Card, SelectField, TextAreaField, TextField } from '@/shared/ui'

/** Linha do editor: tudo como texto digitado; vira número só ao salvar. */
interface ItemInput {
  key: number
  line: BusinessLine
  billing: Billing
  title: string
  description: string
  quantity: string
  unitPrice: string
  alternative: boolean
}

let nextKey = 1
const newKey = () => nextKey++

const blankItem = (): ItemInput => ({
  key: newKey(),
  line: 'solutions',
  billing: 'unico',
  title: '',
  description: '',
  quantity: '1',
  unitPrice: '',
  alternative: false,
})

const toInputs = (draft: ProposalDraft): ItemInput[] =>
  draft.items.map((item) => ({
    key: newKey(),
    line: item.line,
    billing: item.billing,
    title: item.title,
    description: item.description,
    quantity: String(item.quantity).replace('.', ','),
    unitPrice: centsToInput(item.unitCents),
    alternative: item.alternative,
  }))

/** Total da linha para mostrar na tela; valor ainda inválido conta como 0 (a validação é ao salvar). */
function rowTotal(row: ItemInput): number {
  const parsed = itemFromInput(row)
  return parsed.ok && Number.isFinite(parsed.value.quantity) ? itemTotalCents(parsed.value) : 0
}

function ItemRow({
  index,
  row,
  onChange,
  onRemove,
}: {
  index: number
  row: ItemInput
  onChange: (patch: Partial<ItemInput>) => void
  onRemove: () => void
}) {
  return (
    <li className="pr-item">
      <div className="pr-item__head">
        <strong>Item {index + 1}</strong>
        <span className="pr-item__total">{formatCents(rowTotal(row))}</span>
        <Button variant="ghost" size="sm" onClick={onRemove} aria-label={`Remover item ${index + 1}`}>
          Remover
        </Button>
      </div>
      <div className="ds-form-grid">
        <SelectField
          label={`Linha de negócio (item ${index + 1})`}
          value={row.line}
          onChange={(event) => onChange({ line: event.target.value as BusinessLine })}
        >
          {BUSINESS_LINES.map((line) => (
            <option key={line} value={line}>
              {BUSINESS_LINE_LABELS[line]}
            </option>
          ))}
        </SelectField>
        <SelectField
          label={`Cobrança (item ${index + 1})`}
          value={row.billing}
          onChange={(event) => onChange({ billing: event.target.value as Billing })}
        >
          {BILLINGS.map((billing) => (
            <option key={billing} value={billing}>
              {BILLING_LABELS[billing]}
            </option>
          ))}
        </SelectField>
        <div className="ds-form-grid__wide">
          <TextField
            label={`Nome do item ${index + 1}`}
            value={row.title}
            maxLength={160}
            placeholder="Ex.: Desenvolvimento do portal"
            onChange={(event) => onChange({ title: event.target.value })}
          />
        </div>
        <TextField
          label={`Quantidade (item ${index + 1})`}
          value={row.quantity}
          inputMode="decimal"
          hint={BILLING_UNIT_LABELS[row.billing]}
          onChange={(event) => onChange({ quantity: event.target.value })}
        />
        <TextField
          label={`Valor unitário (item ${index + 1})`}
          value={row.unitPrice}
          inputMode="decimal"
          placeholder="0,00"
          onChange={(event) => onChange({ unitPrice: event.target.value })}
        />
        <div className="ds-form-grid__wide">
          <label className="ds-check">
            <input
              type="checkbox"
              checked={row.alternative}
              aria-label={`Plano alternativo (item ${index + 1})`}
              onChange={(event) => onChange({ alternative: event.target.checked })}
            />
            Plano alternativo — o cliente escolhe um entre os alternativos (não entra na soma até a escolha)
          </label>
        </div>
        <div className="ds-form-grid__wide">
          <TextAreaField
            label={`Descrição do item ${index + 1} (opcional)`}
            value={row.description}
            rows={row.alternative ? 6 : 2}
            maxLength={2000}
            hint={
              row.alternative
                ? 'Aceita “- ” para listas e **negrito**. Ex.: “Indicado para: …” e “Inclui:” seguido dos itens.'
                : undefined
            }
            onChange={(event) => onChange({ description: event.target.value })}
          />
        </div>
      </div>
    </li>
  )
}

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
  const { proposals } = useProposals()
  const [draft, setDraft] = useState(initial)
  const [rows, setRows] = useState<ItemInput[]>(() => toInputs(initial))
  const [discount, setDiscount] = useState(() =>
    initial.discountCents ? centsToInput(initial.discountCents) : '',
  )
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState<'save' | 'send' | null>(null)
  const [templateId, setTemplateId] = useState('')
  const [params, setParams] = useState<Record<string, string>>(() =>
    Object.fromEntries(PARAMS.map((param) => [param.key, param.defaultValue])),
  )
  const [applying, setApplying] = useState(false)
  const set = (patch: Partial<ProposalDraft>) => setDraft((current) => ({ ...current, ...patch }))

  const activeTemplates = templates.filter((template) => template.active)
  const chosenTemplate = activeTemplates.find((template) => template.id === templateId)
  const usedParams = chosenTemplate ? paramsUsedBy(chosenTemplate.body) : []

  async function applyTemplate() {
    setError(null)
    setNotice(null)
    if (draft.body.trim() !== '' && !window.confirm('Substituir o texto atual da proposta pelo modelo?'))
      return
    setApplying(true)
    const result = await proposals.applyTemplate({
      templateId,
      clientId: draft.clientId,
      context: {
        title: draft.title,
        validUntil: draft.validUntil,
        deliveryNotes: draft.deliveryNotes,
        paymentTerms: draft.paymentTerms,
      },
      params,
    })
    setApplying(false)
    if (result.ok) {
      set({ body: result.value })
      setNotice('Texto gerado do modelo. Revise e ajuste o que precisar.')
    } else setError(result.error.message)
  }

  const choices = clients.filter((client) => !client.archived || client.id === draft.clientId)
  const totals = useMemo(() => {
    const items = rows.flatMap((row) => {
      const parsed = itemFromInput(row)
      return parsed.ok && Number.isFinite(parsed.value.quantity) ? [parsed.value] : []
    })
    return proposalTotals(items, parseMoneyToCents(discount) ?? 0)
  }, [rows, discount])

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
            <ItemRow
              key={row.key}
              index={index}
              row={row}
              onChange={(patch) => patchRow(row.key, patch)}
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

      <Card className="pr-section">
        <h2>Texto da proposta</h2>
        <p className="ds-muted">
          Condições gerais, limites do serviço, contratação… Parta de um modelo (preenchido com os dados do
          cliente e da Domínia) ou escreva à mão.
        </p>
        {activeTemplates.length > 0 && (
          <div className="ds-form-grid">
            <SelectField
              label="Modelo de texto"
              value={templateId}
              onChange={(event) => setTemplateId(event.target.value)}
            >
              <option value="">Escolha um modelo…</option>
              {activeTemplates.map((template) => (
                <option key={template.id} value={template.id}>
                  {template.name}
                </option>
              ))}
            </SelectField>
            {usedParams.map((param) => (
              <TextField
                key={param.key}
                label={param.label}
                value={params[param.key] ?? ''}
                hint={param.hint}
                inputMode={param.kind === 'money' ? 'decimal' : undefined}
                onChange={(event) =>
                  setParams((current) => ({ ...current, [param.key]: event.target.value }))
                }
              />
            ))}
          </div>
        )}
        {activeTemplates.length > 0 && (
          <div>
            <Button
              variant="secondary"
              onClick={() => void applyTemplate()}
              disabled={templateId === '' || draft.clientId === ''}
              loading={applying}
            >
              Gerar texto do modelo
            </Button>
            {templateId !== '' && draft.clientId === '' && (
              <span className="ds-muted"> Escolha o cliente primeiro.</span>
            )}
          </div>
        )}
        <TextAreaField
          label="Texto"
          value={draft.body}
          rows={14}
          maxLength={100000}
          hint="Linha com “# ” vira título de seção (numerada); “- ” vira item de lista; **negrito**. Trechos [preencher: …] bloqueiam o envio até serem resolvidos."
          onChange={(event) => set({ body: event.target.value })}
        />
      </Card>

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
        <dl className="pr-totals" aria-label="Resumo de valores">
          <div>
            <dt>Valor inicial</dt>
            <dd>{formatCents(totals.upfrontCents)}</dd>
          </div>
          {totals.discountCents > 0 && (
            <div>
              <dt>Desconto</dt>
              <dd>− {formatCents(totals.discountCents)}</dd>
            </div>
          )}
          <div className="pr-totals__total">
            <dt>Total inicial</dt>
            <dd>{formatCents(totals.totalCents)}</dd>
          </div>
          {totals.monthlyCents > 0 && (
            <div>
              <dt>Recorrente</dt>
              <dd>{formatCents(totals.monthlyCents)}/mês</dd>
            </div>
          )}
        </dl>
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
