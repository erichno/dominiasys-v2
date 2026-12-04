import {
  CLIENT_KIND_LABELS,
  CLIENT_KINDS,
  CLIENT_STAGE_LABELS,
  CLIENT_STAGES,
  type ClientDraft,
  type ClientKind,
  type ClientStage,
} from '../domain/client'
import { formatDocument, formatZip, onlyDigits } from '@/shared/kernel/document'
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
        <h3 className="cl-subtitle">Endereço</h3>
      </div>
      <TextField
        label="Logradouro"
        value={draft.street}
        maxLength={120}
        placeholder="Rua, avenida…"
        disabled={disabled}
        onChange={(event) => onChange({ street: event.target.value })}
      />
      <TextField
        label="Número"
        value={draft.streetNumber}
        maxLength={20}
        disabled={disabled}
        onChange={(event) => onChange({ streetNumber: event.target.value })}
      />
      <TextField
        label="Complemento"
        value={draft.complement}
        maxLength={80}
        disabled={disabled}
        onChange={(event) => onChange({ complement: event.target.value })}
      />
      <TextField
        label="Bairro"
        value={draft.district}
        maxLength={80}
        disabled={disabled}
        onChange={(event) => onChange({ district: event.target.value })}
      />
      <TextField
        label="CEP"
        value={formatZip(onlyDigits(draft.zip))}
        inputMode="numeric"
        maxLength={9}
        placeholder="00000-000"
        disabled={disabled}
        onChange={(event) => onChange({ zip: onlyDigits(event.target.value) })}
      />
      {isCompany && (
        <>
          <div className="ds-form-grid__wide">
            <h3 className="cl-subtitle">Representante legal (assina o contrato)</h3>
          </div>
          <TextField
            label="Nome do representante"
            value={draft.repName}
            maxLength={120}
            disabled={disabled}
            onChange={(event) => onChange({ repName: event.target.value })}
          />
          <TextField
            label="CPF do representante"
            value={formatDocument(onlyDigits(draft.repDocument))}
            inputMode="numeric"
            maxLength={14}
            placeholder="000.000.000-00"
            disabled={disabled}
            onChange={(event) => onChange({ repDocument: onlyDigits(event.target.value) })}
          />
          <TextField
            label="Cargo do representante"
            value={draft.repRole}
            maxLength={80}
            placeholder="Sócia-administradora"
            disabled={disabled}
            onChange={(event) => onChange({ repRole: event.target.value })}
          />
        </>
      )}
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
