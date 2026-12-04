import { useState } from 'react'
import { useClients } from './clients-context'
import { EMPTY_CONTACT_DRAFT, type ClientContact, type ContactDraft } from '../domain/client'
import { Alert, Badge, Button, Card, TextField } from '@/shared/ui'

function ContactForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial: ContactDraft
  submitLabel: string
  onSubmit: (draft: ContactDraft) => Promise<string | null>
  onCancel?: () => void
}) {
  const [draft, setDraft] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const set = (patch: Partial<ContactDraft>) => setDraft((current) => ({ ...current, ...patch }))

  async function submit() {
    setSaving(true)
    setError(null)
    const problem = await onSubmit(draft)
    setSaving(false)
    if (problem) setError(problem)
    else if (!onCancel) setDraft(EMPTY_CONTACT_DRAFT)
  }

  return (
    <div className="cl-contact-form">
      <div className="ds-form-grid">
        <TextField
          label="Nome"
          value={draft.name}
          maxLength={120}
          onChange={(e) => set({ name: e.target.value })}
        />
        <TextField
          label="Cargo"
          value={draft.role}
          maxLength={80}
          onChange={(e) => set({ role: e.target.value })}
        />
        <TextField
          label="E-mail"
          type="email"
          value={draft.email}
          onChange={(e) => set({ email: e.target.value })}
        />
        <TextField
          label="Telefone"
          value={draft.phone}
          maxLength={30}
          onChange={(e) => set({ phone: e.target.value })}
        />
      </div>
      <label className="ds-check">
        <input type="checkbox" checked={draft.primary} onChange={(e) => set({ primary: e.target.checked })} />
        Contato principal
      </label>
      {error && <Alert tone="danger">{error}</Alert>}
      <div className="ds-actions ds-actions--end">
        {onCancel && (
          <Button variant="ghost" onClick={onCancel} disabled={saving}>
            Cancelar
          </Button>
        )}
        <Button onClick={() => void submit()} loading={saving}>
          {submitLabel}
        </Button>
      </div>
    </div>
  )
}

function ContactItem({
  contact,
  canEdit,
  onChanged,
}: {
  contact: ClientContact
  canEdit: boolean
  onChanged: () => void
}) {
  const { clients } = useClients()
  const [editing, setEditing] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  async function remove() {
    if (!window.confirm(`Remover o contato ${contact.name}?`)) return
    const result = await clients.removeContact(contact.id)
    if (result.ok) onChanged()
    else setProblem(result.error.message)
  }

  if (editing) {
    return (
      <li>
        <ContactForm
          initial={{
            name: contact.name,
            role: contact.role,
            email: contact.email,
            phone: contact.phone,
            primary: contact.primary,
          }}
          submitLabel="Salvar contato"
          onCancel={() => setEditing(false)}
          onSubmit={async (draft) => {
            const result = await clients.updateContact(contact.id, draft)
            if (!result.ok) return result.error.message
            setEditing(false)
            onChanged()
            return null
          }}
        />
      </li>
    )
  }

  return (
    <li className="cl-contact">
      <div>
        <strong>{contact.name}</strong> {contact.primary && <Badge tone="brand">Principal</Badge>}
        <div className="ds-muted">
          {[contact.role, contact.email, contact.phone].filter(Boolean).join(' · ') || 'Sem dados de contato'}
        </div>
        {problem && <Alert tone="danger">{problem}</Alert>}
      </div>
      {canEdit && (
        <div className="ds-actions">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setEditing(true)}
            aria-label={`Editar ${contact.name}`}
          >
            Editar
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void remove()}
            aria-label={`Remover ${contact.name}`}
          >
            Remover
          </Button>
        </div>
      )}
    </li>
  )
}

/** Contatos do cliente: lista, edição e novo contato. */
export function ContactsSection({
  clientId,
  contacts,
  canEdit,
  onChanged,
}: {
  clientId: string
  contacts: readonly ClientContact[]
  canEdit: boolean
  onChanged: () => void
}) {
  const { clients } = useClients()
  return (
    <Card className="cl-section">
      <h2>Contatos</h2>
      {contacts.length === 0 ? (
        <p className="ds-muted">Nenhum contato cadastrado.</p>
      ) : (
        <ul className="cl-contacts">
          {contacts.map((contact) => (
            <ContactItem key={contact.id} contact={contact} canEdit={canEdit} onChanged={onChanged} />
          ))}
        </ul>
      )}
      {canEdit && (
        <details className="cl-add-contact">
          <summary>Adicionar contato</summary>
          <ContactForm
            initial={{ ...EMPTY_CONTACT_DRAFT, primary: contacts.length === 0 }}
            submitLabel="Adicionar contato"
            onSubmit={async (draft) => {
              const result = await clients.addContact(clientId, draft)
              if (!result.ok) return result.error.message
              onChanged()
              return null
            }}
          />
        </details>
      )}
    </Card>
  )
}
