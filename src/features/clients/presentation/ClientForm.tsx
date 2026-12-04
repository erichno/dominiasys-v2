import {
  CLIENT_KIND_LABELS,
  CLIENT_KINDS,
  CLIENT_STAGE_LABELS,
  CLIENT_STAGES,
  type ClientDraft,
  type ClientKind,
  type ClientStage,
} from '../domain/client'
import { formatDocument, onlyDigits } from '../domain/document'
import { SelectField, TextAreaField, TextField } from '@/shared/ui'

/** Campos de um cliente — usados no cadastro (lista) e na ficha. `disabled` = só leitura. */
export function ClientForm({
  draft,
  onChange,
  disabled = false,
}: {
  draft: ClientDraft
  onChange: (patch: Partial<ClientDraft>) => void
  disabled?: boolean
}) {
  const isCompany = draft.kind === 'empresa'
  return (
    <div className="ds-form-grid">
      <SelectField
        label="Tipo"
        value={draft.kind}
        disabled={disabled}
        onChange={(event) => onChange({ kind: event.target.value as ClientKind })}
      >
        {CLIENT_KINDS.map((kind) => (
          <option key={kind} value={kind}>
            {CLIENT_KIND_LABELS[kind]}
          </option>
        ))}
      </SelectField>
      <SelectField
        label="Situação"
        value={draft.stage}
        disabled={disabled}
        onChange={(event) => onChange({ stage: event.target.value as ClientStage })}
      >
        {CLIENT_STAGES.map((stage) => (
          <option key={stage} value={stage}>
            {CLIENT_STAGE_LABELS[stage]}
          </option>
        ))}
      </SelectField>
      <TextField
        label={isCompany ? 'Razão social ou nome fantasia' : 'Nome completo'}
        value={draft.name}
        maxLength={120}
        disabled={disabled}
        onChange={(event) => onChange({ name: event.target.value })}
      />
      <TextField
        label={isCompany ? 'CNPJ' : 'CPF'}
        value={formatDocument(onlyDigits(draft.document))}
        inputMode="numeric"
        maxLength={18}
        placeholder={isCompany ? '00.000.000/0000-00' : '000.000.000-00'}
        disabled={disabled}
        onChange={(event) => onChange({ document: onlyDigits(event.target.value) })}
      />
      <TextField
        label="E-mail"
        type="email"
        value={draft.email}
        disabled={disabled}
        onChange={(event) => onChange({ email: event.target.value })}
      />
      <TextField
        label="Telefone"
        value={draft.phone}
        maxLength={30}
        disabled={disabled}
        onChange={(event) => onChange({ phone: event.target.value })}
      />
      <TextField
        label="Site"
        value={draft.website}
        placeholder="acme.com.br"
        disabled={disabled}
        onChange={(event) => onChange({ website: event.target.value })}
      />
      <TextField
        label="Segmento"
        value={draft.segment}
        maxLength={80}
        placeholder="Ex.: Varejo, Saúde, Educação"
        disabled={disabled}
        onChange={(event) => onChange({ segment: event.target.value })}
      />
      <TextField
        label="Cidade"
        value={draft.city}
        maxLength={80}
        disabled={disabled}
        onChange={(event) => onChange({ city: event.target.value })}
      />
      <TextField
        label="UF"
        value={draft.state}
        maxLength={2}
        placeholder="SP"
        disabled={disabled}
        onChange={(event) => onChange({ state: event.target.value.toUpperCase() })}
      />
      <div className="ds-form-grid__wide">
        <TextAreaField
          label="Observações"
          value={draft.notes}
          rows={3}
          maxLength={5000}
          disabled={disabled}
          onChange={(event) => onChange({ notes: event.target.value })}
        />
      </div>
    </div>
  )
}
