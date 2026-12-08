import type { ClientDirectory, ProposalRepository, ProposalSources, TemplateRepository } from './ports'
import { buildProposalValues, type ProposalContext } from '../domain/build-values'
import type { ClientOption, Proposal, ProposalDraft } from '../domain/proposal'
import { splitPlans } from '../domain/pricing'
import { checkSendable, parseProposalDraft } from '../domain/validation'
import { renderTemplate } from '../domain/variables'
import { todayIso } from '@/shared/kernel/money'
import type { CompanySnapshot } from '@/shared/kernel/party-values'
import { appError, err, ok, type Result } from '@/shared/kernel/result'

export interface ApplyTemplateRequest {
  readonly templateId: string
  readonly clientId: string
  readonly context: ProposalContext
  /** Parâmetros digitados (chave → texto). */
  readonly params: Readonly<Record<string, string>>
}

export interface ProposalUseCases {
  list(): Promise<Result<Proposal[]>>
  get(id: string): Promise<Result<Proposal>>
  clientOptions(): Promise<Result<ClientOption[]>>
  /** `id` nulo cria. Devolve o id da proposta salva. */
  save(id: string | null, draft: ProposalDraft): Promise<Result<string>>
  /** Preenche o modelo com os dados do cliente e da Domínia; devolve o texto (ainda editável). */
  applyTemplate(request: ApplyTemplateRequest): Promise<Result<string>>
  /** Dados da Domínia para o rodapé do documento (só quem edita propostas ou vê os dados da empresa lê). */
  companyProfile(): Promise<Result<CompanySnapshot>>
  /** Confere a proposta salva e muda para "enviada". */
  send(id: string): Promise<Result<void>>
  /** `chosenPosition`: plano alternativo aprovado pelo cliente (obrigatório quando a proposta tem planos). */
  approve(id: string, note: string, chosenPosition?: number | null): Promise<Result<void>>
  decline(id: string, note: string): Promise<Result<void>>
  /** Volta a "rascunho" para poder editar (enviada ou recusada). */
  reopen(id: string): Promise<Result<void>>
  remove(id: string): Promise<Result<void>>
}

const NOTE_MAX = 1000

/** Casos de uso das propostas. Validam cedo; a decisão final (RLS e gatilhos) é do banco. */
export function createProposalUseCases(deps: {
  proposals: ProposalRepository
  clients: ClientDirectory
  templates: TemplateRepository
  sources: ProposalSources
  today?: () => string
}): ProposalUseCases {
  const { proposals, clients, templates, sources } = deps
  const today = deps.today ?? todayIso

  const checkNote = (note: string): Result<string> => {
    const trimmed = note.trim()
    return trimmed.length > NOTE_MAX
      ? err(appError('too-long', `A anotação aceita até ${NOTE_MAX} caracteres.`))
      : ok(trimmed)
  }

  return {
    list: () => proposals.list(),
    get: (id) => proposals.get(id),
    clientOptions: () => clients.options(),

    async save(id, draft) {
      const parsed = parseProposalDraft(draft)
      return parsed.ok ? proposals.save(id, parsed.value) : parsed
    },

    async applyTemplate(request) {
      if (request.clientId === '')
        return err(appError('client-required', 'Escolha o cliente antes de aplicar o modelo.'))
      const [template, client, company] = await Promise.all([
        templates.get(request.templateId),
        sources.clientSnapshot(request.clientId),
        sources.companySnapshot(),
      ])
      if (!template.ok) return template
      if (!template.value.active) return err(appError('template-inactive', 'Este modelo está desativado.'))
      if (!client.ok) return client
      if (!company.ok) return company
      const values = buildProposalValues(
        client.value,
        company.value,
        request.context,
        request.params,
        today(),
      )
      const { text, unknown } = renderTemplate(template.value.body, values)
      if (unknown.length > 0)
        return err(
          appError(
            'unknown-variable',
            `O modelo usa variável desconhecida: ${unknown.map((k) => `{{${k}}}`).join(', ')}.`,
          ),
        )
      return ok(text)
    },

    companyProfile: () => sources.companySnapshot(),

    async send(id) {
      const loaded = await proposals.get(id)
      if (!loaded.ok) return loaded
      const sendable = checkSendable(loaded.value)
      return sendable.ok ? proposals.setStatus(id, 'enviada') : sendable
    },

    async approve(id, note, chosenPosition = null) {
      const trimmed = checkNote(note)
      if (!trimmed.ok) return trimmed
      const loaded = await proposals.get(id)
      if (!loaded.ok) return loaded
      const { plans } = splitPlans(loaded.value.items)
      if (plans.length === 0) return proposals.approve(id, trimmed.value, null)
      if (chosenPosition === null || !plans.some((plan) => plan.index === chosenPosition))
        return err(appError('plan-required', 'Escolha qual plano o cliente aprovou.'))
      return proposals.approve(id, trimmed.value, chosenPosition)
    },

    async decline(id, note) {
      const trimmed = checkNote(note)
      return trimmed.ok ? proposals.setStatus(id, 'recusada', trimmed.value) : trimmed
    },

    reopen: (id) => proposals.setStatus(id, 'rascunho'),
    remove: (id) => proposals.remove(id),
  }
}
