import { useState, type FormEvent } from 'react'
import { useClients } from './clients-context'
import { EMPTY_INTAKE_DRAFT, type IntakeDraft } from '../domain/intake'
import { formatDocument, formatZip, onlyDigits } from '@/shared/kernel/document'
import { Alert, BrandLogo, Button, Card, SelectField, TextAreaField, TextField } from '@/shared/ui'

/**
 * Ficha cadastral PÚBLICA (sem login): o cliente preenche os próprios dados e a equipe da Domínia revisa.
 * Não mostra nada do sistema; só envia. O campo "website" é uma armadilha para robôs: fica fora da tela e
 * pessoas não o preenchem.
 */
export default function IntakeFormPage() {
  const { intake } = useClients()
  const [draft, setDraft] = useState<IntakeDraft>(EMPTY_INTAKE_DRAFT)
  const [honeypot, setHoneypot] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const set = (patch: Partial<IntakeDraft>) => setDraft((current) => ({ ...current, ...patch }))
  const isCompany = draft.kind === 'empresa'

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setSending(true)
    const result = await intake.submit(draft, honeypot)
    setSending(false)
    if (result.ok) setSent(true)
    else setError(result.error.message)
  }

  if (sent)
    return (
      <main className="cl-public">
        <Card className="cl-public__card">
          <BrandLogo size={44} />
          <h1>Recebemos seus dados</h1>
          <p>
            Obrigado! A equipe da Domínia vai conferir as informações e dar sequência à sua proposta. Se
            precisarmos de algo, falamos com você pelo e-mail informado.
          </p>
        </Card>
      </main>
    )

  return (
    <main className="cl-public">
      <Card className="cl-public__card">
        <BrandLogo size={44} />
        <h1>Ficha cadastral</h1>
        <p className="ds-muted">
          Preencha os dados abaixo para prepararmos sua proposta e seu contrato. Os campos marcados com * são
          necessários.
        </p>
        <form className="cl-public__form" onSubmit={(event) => void submit(event)} noValidate>
          <div className="ds-form-grid">
            <SelectField
              label="Você é"
              value={draft.kind}
              onChange={(event) => set({ kind: event.target.value === 'pessoa' ? 'pessoa' : 'empresa' })}
            >
              <option value="empresa">Uma empresa</option>
              <option value="pessoa">Pessoa física</option>
            </SelectField>
            <TextField
              label={isCompany ? 'Razão social *' : 'Nome completo *'}
              value={draft.name}
              maxLength={120}
              autoComplete="organization"
              onChange={(event) => set({ name: event.target.value })}
            />
            <TextField
              label={isCompany ? 'CNPJ *' : 'CPF *'}
              value={formatDocument(onlyDigits(draft.document))}
              inputMode="numeric"
              maxLength={18}
              placeholder={isCompany ? '00.000.000/0000-00' : '000.000.000-00'}
              onChange={(event) => set({ document: onlyDigits(event.target.value) })}
            />
            <TextField
              label="E-mail *"
              type="email"
              value={draft.email}
              autoComplete="email"
              onChange={(event) => set({ email: event.target.value })}
            />
            <TextField
              label="Telefone"
              value={draft.phone}
              maxLength={30}
              autoComplete="tel"
              onChange={(event) => set({ phone: event.target.value })}
            />
          </div>

          <h2>Endereço</h2>
          <div className="ds-form-grid">
            <TextField
              label="Logradouro"
              value={draft.street}
              maxLength={120}
              autoComplete="address-line1"
              onChange={(event) => set({ street: event.target.value })}
            />
            <TextField
              label="Número"
              value={draft.streetNumber}
              maxLength={20}
              onChange={(event) => set({ streetNumber: event.target.value })}
            />
            <TextField
              label="Complemento"
              value={draft.complement}
              maxLength={80}
              onChange={(event) => set({ complement: event.target.value })}
            />
            <TextField
              label="Bairro"
              value={draft.district}
              maxLength={80}
              onChange={(event) => set({ district: event.target.value })}
            />
            <TextField
              label="CEP"
              value={formatZip(onlyDigits(draft.zip))}
              inputMode="numeric"
              maxLength={9}
              placeholder="00000-000"
              autoComplete="postal-code"
              onChange={(event) => set({ zip: onlyDigits(event.target.value) })}
            />
            <TextField
              label="Cidade"
              value={draft.city}
              maxLength={80}
              onChange={(event) => set({ city: event.target.value })}
            />
            <TextField
              label="UF"
              value={draft.state}
              maxLength={2}
              placeholder="SP"
              onChange={(event) => set({ state: event.target.value.toUpperCase() })}
            />
          </div>

          {isCompany && (
            <>
              <h2>Representante legal</h2>
              <p className="ds-muted">Quem assina o contrato pela empresa.</p>
              <div className="ds-form-grid">
                <TextField
                  label="Nome completo *"
                  name="rep-name"
                  value={draft.repName}
                  maxLength={120}
                  onChange={(event) => set({ repName: event.target.value })}
                />
                <TextField
                  label="CPF *"
                  name="rep-document"
                  value={formatDocument(onlyDigits(draft.repDocument))}
                  inputMode="numeric"
                  maxLength={14}
                  placeholder="000.000.000-00"
                  onChange={(event) => set({ repDocument: onlyDigits(event.target.value) })}
                />
                <TextField
                  label="Cargo"
                  name="rep-role"
                  value={draft.repRole}
                  maxLength={80}
                  placeholder="Sócio-administrador"
                  onChange={(event) => set({ repRole: event.target.value })}
                />
              </div>
            </>
          )}

          <h2>Contato para o projeto</h2>
          <p className="ds-muted">Se for outra pessoa além do representante.</p>
          <div className="ds-form-grid">
            <TextField
              label="Nome"
              name="contact-name"
              value={draft.contactName}
              maxLength={120}
              onChange={(event) => set({ contactName: event.target.value })}
            />
            <TextField
              label="Cargo"
              name="contact-role"
              value={draft.contactRole}
              maxLength={80}
              onChange={(event) => set({ contactRole: event.target.value })}
            />
            <TextField
              label="E-mail do contato"
              type="email"
              value={draft.contactEmail}
              onChange={(event) => set({ contactEmail: event.target.value })}
            />
            <TextField
              label="Telefone do contato"
              value={draft.contactPhone}
              maxLength={30}
              onChange={(event) => set({ contactPhone: event.target.value })}
            />
          </div>

          <TextAreaField
            label="Quer nos contar algo?"
            value={draft.message}
            rows={3}
            maxLength={2000}
            onChange={(event) => set({ message: event.target.value })}
          />

          {/* Armadilha para robôs: fora da tela, fora da ordem de tabulação, ignorada por leitores de tela. */}
          <div className="cl-public__trap" aria-hidden="true">
            <label>
              Não preencha este campo
              <input
                type="text"
                name="website"
                tabIndex={-1}
                autoComplete="off"
                value={honeypot}
                onChange={(event) => setHoneypot(event.target.value)}
              />
            </label>
          </div>

          {error && <Alert tone="danger">{error}</Alert>}
          <div className="ds-actions ds-actions--end">
            <Button type="submit" loading={sending}>
              Enviar ficha
            </Button>
          </div>
        </form>
      </Card>
    </main>
  )
}
