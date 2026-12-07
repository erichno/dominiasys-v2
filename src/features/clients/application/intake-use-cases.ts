import type { IntakeQueue, IntakeSubmitter } from './ports'
import { parseContactRequest, type ContactRequestDraft } from '../domain/contact-request'
import type { Intake, IntakeDraft } from '../domain/intake'
import { parseIntakeDraft } from '../domain/intake-validation'
import { appError, err, type Result } from '@/shared/kernel/result'

export interface IntakeUseCases {
  /** Envio público da ficha. Confere antes de mandar; o servidor confere de novo. */
  submit(draft: IntakeDraft, honeypot: string): Promise<Result<void>>
  /** Pedido de contato da página principal (sem login). Confere antes de mandar. */
  submitContact(draft: ContactRequestDraft, honeypot: string): Promise<Result<void>>
  list(): Promise<Result<Intake[]>>
  convert(id: string): Promise<Result<string>>
  discard(id: string, reason: string): Promise<Result<void>>
}

export function createIntakeUseCases(deps: {
  submitter: IntakeSubmitter
  queue: IntakeQueue
}): IntakeUseCases {
  const { submitter, queue } = deps
  return {
    async submit(draft, honeypot) {
      const parsed = parseIntakeDraft(draft)
      return parsed.ok ? submitter.submit(parsed.value, honeypot) : parsed
    },
    async submitContact(draft, honeypot) {
      const parsed = parseContactRequest(draft)
      return parsed.ok ? submitter.submitContact(parsed.value, honeypot) : parsed
    },
    list: () => queue.list(),
    convert: (id) => queue.convert(id),
    async discard(id, reason) {
      const trimmed = reason.trim()
      if (trimmed.length > 1000) return err(appError('too-long', 'O motivo aceita até 1000 caracteres.'))
      return queue.discard(id, trimmed)
    },
  }
}
