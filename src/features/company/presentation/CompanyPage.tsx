import { useState } from 'react'
import { useCompany } from './company-context'
import type { CompanyProfile } from '../domain/company'
import { useAccess } from '@/features/access-control'
import { formatDocument, formatZip, onlyDigits } from '@/shared/kernel/document'
import { formatCnae } from '@/shared/kernel/party-values'
import { useLoad } from '@/shared/kernel/use-load'
import { Alert, Button, Card, PageHeader, Spinner, TextField } from '@/shared/ui'

function CompanyForm({ initial }: { initial: CompanyProfile }) {
  const { company } = useCompany()
  const { policy } = useAccess()
  const canEdit = policy.can('empresa', 2)
  const [draft, setDraft] = useState<CompanyProfile>(initial)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null)
  const set = (patch: Partial<CompanyProfile>) => setDraft((current) => ({ ...current, ...patch }))

  async function save() {
    setSaving(true)
    setMessage(null)
    const result = await company.save(draft)
    setSaving(false)
    setMessage(
      result.ok
        ? { tone: 'success', text: 'Dados da empresa salvos.' }
        : { tone: 'danger', text: result.error.message },
    )
  }

  return (
    <>
      <Card className="co-section">
        <h2>Identificação</h2>
        <div className="ds-form-grid">
          <TextField
            label="Razão social"
            value={draft.legalName}
            maxLength={160}
            disabled={!canEdit}
            onChange={(event) => set({ legalName: event.target.value })}
          />
          <TextField
            label="CNPJ"
            value={formatDocument(onlyDigits(draft.document))}
            inputMode="numeric"
            maxLength={18}
            placeholder="00.000.000/0000-00"
            disabled={!canEdit}
            onChange={(event) => set({ document: onlyDigits(event.target.value) })}
          />
          <TextField
            label="Telefone"
            value={draft.phone}
            maxLength={30}
            disabled={!canEdit}
            onChange={(event) => set({ phone: event.target.value })}
          />
          <TextField
            label="E-mail"
            type="email"
            value={draft.email}
            disabled={!canEdit}
            onChange={(event) => set({ email: event.target.value })}
          />
        </div>
      </Card>

      <Card className="co-section">
        <h2>Dados fiscais (NFS-e)</h2>
        <div className="ds-form-grid">
          <TextField
            label="Inscrição municipal"
            value={draft.municipalRegistration}
            maxLength={30}
            disabled={!canEdit}
            onChange={(event) => set({ municipalRegistration: event.target.value })}
          />
          <TextField
            label="CNAE"
            value={formatCnae(onlyDigits(draft.cnae))}
            inputMode="numeric"
            maxLength={9}
            placeholder="0000-0/00"
            hint="A atividade da nota fiscal (ex.: 6204-0/00, consultoria em TI)."
            disabled={!canEdit}
            onChange={(event) => set({ cnae: onlyDigits(event.target.value).slice(0, 7) })}
          />
          <TextField
            label="Código do serviço"
            value={draft.serviceCode}
            maxLength={10}
            placeholder="01.06"
            hint="Item da lista de serviços da NFS-e."
            disabled={!canEdit}
            onChange={(event) => set({ serviceCode: event.target.value })}
          />
          <TextField
            label="Descrição do serviço"
            value={draft.serviceDescription}
            maxLength={160}
            disabled={!canEdit}
            onChange={(event) => set({ serviceDescription: event.target.value })}
          />
        </div>
      </Card>

      <Card className="co-section">
        <h2>Endereço</h2>
        <div className="ds-form-grid">
          <TextField
            label="Logradouro"
            value={draft.street}
            maxLength={120}
            disabled={!canEdit}
            onChange={(event) => set({ street: event.target.value })}
          />
          <TextField
            label="Número"
            value={draft.streetNumber}
            maxLength={20}
            disabled={!canEdit}
            onChange={(event) => set({ streetNumber: event.target.value })}
          />
          <TextField
            label="Complemento"
            value={draft.complement}
            maxLength={80}
            disabled={!canEdit}
            onChange={(event) => set({ complement: event.target.value })}
          />
          <TextField
            label="Bairro"
            value={draft.district}
            maxLength={80}
            disabled={!canEdit}
            onChange={(event) => set({ district: event.target.value })}
          />
          <TextField
            label="CEP"
            value={formatZip(onlyDigits(draft.zip))}
            inputMode="numeric"
            maxLength={9}
            placeholder="00000-000"
            disabled={!canEdit}
            onChange={(event) => set({ zip: onlyDigits(event.target.value) })}
          />
          <TextField
            label="Cidade"
            value={draft.city}
            maxLength={80}
            disabled={!canEdit}
            onChange={(event) => set({ city: event.target.value })}
          />
          <TextField
            label="UF"
            value={draft.state}
            maxLength={2}
            placeholder="SP"
            disabled={!canEdit}
            onChange={(event) => set({ state: event.target.value.toUpperCase() })}
          />
        </div>
      </Card>

      <Card className="co-section">
        <h2>Representante legal (assina os contratos)</h2>
        <div className="ds-form-grid">
          <TextField
            label="Nome"
            value={draft.repName}
            maxLength={120}
            disabled={!canEdit}
            onChange={(event) => set({ repName: event.target.value })}
          />
          <TextField
            label="CPF"
            value={formatDocument(onlyDigits(draft.repDocument))}
            inputMode="numeric"
            maxLength={14}
            placeholder="000.000.000-00"
            disabled={!canEdit}
            onChange={(event) => set({ repDocument: onlyDigits(event.target.value) })}
          />
          <TextField
            label="Cargo"
            value={draft.repRole}
            maxLength={80}
            disabled={!canEdit}
            onChange={(event) => set({ repRole: event.target.value })}
          />
        </div>
      </Card>

      <Card className="co-section">
        <h2>Recebimento</h2>
        <div className="ds-form-grid">
          <TextField
            label="Chave PIX"
            value={draft.pixKey}
            maxLength={120}
            disabled={!canEdit}
            onChange={(event) => set({ pixKey: event.target.value })}
          />
          <TextField
            label="Banco"
            value={draft.bank}
            maxLength={80}
            disabled={!canEdit}
            onChange={(event) => set({ bank: event.target.value })}
          />
          <TextField
            label="Favorecido"
            value={draft.beneficiary}
            maxLength={160}
            disabled={!canEdit}
            onChange={(event) => set({ beneficiary: event.target.value })}
          />
        </div>
      </Card>

      {message && <Alert tone={message.tone}>{message.text}</Alert>}
      {canEdit && (
        <div className="ds-actions ds-actions--end">
          <Button onClick={() => void save()} loading={saving}>
            Salvar
          </Button>
        </div>
      )}
    </>
  )
}

export default function CompanyPage() {
  const services = useCompany()
  const { state } = useLoad(() => services.company.get(), [services])

  return (
    <div className="ds-page">
      <PageHeader
        title="Dados da empresa"
        description="Os dados da Domínia entram sozinhos nas propostas e nos contratos (razão social, CNPJ, endereço, representante e PIX)."
      />
      {state.status === 'loading' && <Spinner />}
      {state.status === 'error' && <Alert tone="danger">{state.message}</Alert>}
      {state.status === 'ready' && <CompanyForm initial={state.value} />}
    </div>
  )
}
