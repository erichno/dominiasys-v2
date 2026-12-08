import { useState, type FormEvent } from 'react'
import { useClients } from './clients-context'
import {
  CONTACT_INTERESTS,
  EMPTY_CONTACT_REQUEST,
  type ContactInterest,
  type ContactRequestDraft,
} from '../domain/contact-request'
import { Alert, Button, SelectField, TextAreaField, TextField } from '@/shared/ui'

interface ContactRequestFormProps {
  /** Linha escolhida (a página principal preenche ao clicar num serviço). Vazio = nenhuma. */
  interest: ContactInterest | ''
  onInterestChange: (interest: ContactInterest | '') => void
}

/**
 * Pedido de contato da página principal (sem login): nome, e-mail e o que a pessoa quer transformar. Cai na
 * fila de fichas e avisa a equipe. O campo "website" é a armadilha para robôs: fica fora da tela.
 */
export function ContactRequestForm({ interest, onInterestChange }: ContactRequestFormProps) {
  const { intake } = useClients()
  const [draft, setDraft] = useState<ContactRequestDraft>(EMPTY_CONTACT_REQUEST)
  const [honeypot, setHoneypot] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const set = (patch: Partial<ContactRequestDraft>) => setDraft((current) => ({ ...current, ...patch }))

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setSending(true)
    const result = await intake.submitContact({ ...draft, interest }, honeypot)
    setSending(false)
    if (result.ok) setSent(true)
    else setError(result.error.message)
  }

  if (sent)
    return (
      <div className="cl-contact cl-contact--sent" role="status">
        <h3>Recebemos sua mensagem</h3>
        <p>Obrigado! A equipe da Domínia vai retornar pelo e-mail que você informou.</p>
      </div>
    )

  return (
    <form className="cl-contact" onSubmit={(event) => void submit(event)} noValidate>
      <TextField
        label="Seu nome *"
        value={draft.name}
        maxLength={120}
        autoComplete="name"
        onChange={(event) => set({ name: event.target.value })}
      />
      <div className="cl-contact__pair">
        <TextField
          label="E-mail *"
          type="email"
          value={draft.email}
          autoComplete="email"
          onChange={(event) => set({ email: event.target.value })}
        />
        <TextField
          label="Telefone ou WhatsApp"
          type="tel"
          value={draft.phone}
          maxLength={30}
          autoComplete="tel"
          onChange={(event) => set({ phone: event.target.value })}
        />
      </div>
      <div className="cl-contact__pair">
        <TextField
          label="Empresa"
          value={draft.company}
          maxLength={120}
          autoComplete="organization"
          onChange={(event) => set({ company: event.target.value })}
        />
        <SelectField
          label="Assunto"
          value={interest}
          onChange={(event) => onInterestChange(event.target.value as ContactInterest | '')}
        >
          <option value="">Escolha (opcional)</option>
          {CONTACT_INTERESTS.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </SelectField>
      </div>
      <TextAreaField
        label="O que você quer transformar? *"
        value={draft.message}
        rows={4}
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
      <Button type="submit" loading={sending}>
        Enviar mensagem
      </Button>
    </form>
  )
}
