import type { ContractRepository, ContractSources } from './ports'
import type { TemplateRepository } from './ports'
import { buildValues } from '../domain/build-values'
import type { ClientOption, Contract, ContractDraft } from '../domain/contract'
import type { ClientSnapshot, ProposalOption, ProposalSnapshot } from '../domain/source'
import { proposalValues } from '../domain/source'
import { checkSendable, parseCancelReason, parseContractDraft, parseSignature } from '../domain/validation'
import { renderTemplate } from '../domain/variables'
import { todayIso } from '@/shared/kernel/money'
import { appError, err, type Result } from '@/shared/kernel/result'

export type ContractOrigin =
  | { readonly kind: 'proposal'; readonly proposalId: string }
  | { readonly kind: 'client'; readonly clientId: string }

export interface NewContractRequest {
  readonly origin: ContractOrigin
  readonly templateId: string
  /** Em branco: usa "Contrato — nome do cliente". */
  readonly title: string
  readonly startsOn: string
  readonly endsOn: string
}

export interface ContractUseCases {
  list(): Promise<Result<Contract[]>>
  get(id: string): Promise<Result<Contract>>
  clientOptions(): Promise<Result<ClientOption[]>>
  pendingProposals(): Promise<Result<ProposalOption[]>>
  /** Gera o contrato (rascunho) preenchendo o modelo com os dados do cliente e da proposta. Devolve o id. */
  create(request: NewContractRequest): Promise<Result<string>>
  update(id: string, draft: ContractDraft): Promise<Result<void>>
  /** Confere o texto salvo (sem campos `[preencher: …]`) e envia para assinatura. */
  send(id: string): Promise<Result<void>>
  reopen(id: string): Promise<Result<void>>
  sign(id: string, input: { signedBy: string; signedOn: string }): Promise<Result<void>>
  cancel(id: string, reason: string): Promise<Result<void>>
}

/** Casos de uso dos contratos. Validam cedo; a decisão final (RLS e gatilhos) é do banco. */
export function createContractUseCases(deps: {
  contracts: ContractRepository
  templates: TemplateRepository
  sources: ContractSources
  today?: () => string
}): ContractUseCases {
  const { contracts, templates, sources } = deps
  const today = deps.today ?? todayIso

  async function loadOrigin(
    origin: ContractOrigin,
  ): Promise<Result<{ client: ClientSnapshot; proposal: ProposalSnapshot | null }>> {
    if (origin.kind === 'client') {
      const client = await sources.client(origin.clientId)
      return client.ok ? { ok: true, value: { client: client.value, proposal: null } } : client
    }
    const proposal = await sources.proposal(origin.proposalId)
    return proposal.ok
      ? { ok: true, value: { client: proposal.value.client, proposal: proposal.value } }
      : proposal
  }

  return {
    list: () => contracts.list(),
    get: (id) => contracts.get(id),
    clientOptions: () => sources.clientOptions(),
    pendingProposals: () => sources.pendingProposals(),

    async create(request) {
      const template = await templates.get(request.templateId)
      if (!template.ok) return template
      if (!template.value.active) return err(appError('template-inactive', 'Este modelo está desativado.'))
      const origin = await loadOrigin(request.origin)
      if (!origin.ok) return origin
      const { client, proposal } = origin.value

      const values = buildValues(client, proposal, {
        startsOn: request.startsOn,
        endsOn: request.endsOn,
        today: today(),
      })
      const { text, unknown } = renderTemplate(template.value.body, values)
      if (unknown.length > 0)
        return err(
          appError(
            'unknown-variable',
            `O modelo usa variável desconhecida: ${unknown.map((k) => `{{${k}}}`).join(', ')}.`,
          ),
        )

      const totals = proposal ? proposalValues(proposal) : { totalCents: 0, monthlyCents: 0 }
      const draft: ContractDraft = {
        clientId: client.id,
        title: request.title.trim() === '' ? `Contrato — ${client.name}` : request.title,
        body: text,
        valueCents: totals.totalCents,
        monthlyCents: totals.monthlyCents,
        startsOn: request.startsOn,
        endsOn: request.endsOn,
      }
      const parsed = parseContractDraft(draft)
      if (!parsed.ok) return parsed
      return contracts.create({
        ...parsed.value,
        proposalId: proposal?.id ?? null,
        templateId: template.value.id,
      })
    },

    async update(id, draft) {
      const parsed = parseContractDraft(draft)
      return parsed.ok ? contracts.update(id, parsed.value) : parsed
    },

    async send(id) {
      const loaded = await contracts.get(id)
      if (!loaded.ok) return loaded
      const sendable = checkSendable(loaded.value.body)
      return sendable.ok ? contracts.setStatus(id, { status: 'enviado' }) : sendable
    },

    reopen: (id) => contracts.setStatus(id, { status: 'rascunho' }),

    async sign(id, input) {
      const parsed = parseSignature(input)
      return parsed.ok ? contracts.setStatus(id, { status: 'assinado', ...parsed.value }) : parsed
    },

    async cancel(id, reason) {
      const parsed = parseCancelReason(reason)
      return parsed.ok ? contracts.setStatus(id, { status: 'cancelado', cancelReason: parsed.value }) : parsed
    },
  }
}
