import type { ContractOrigin } from '../application/contract-use-cases'
import type { ContractsServices } from '../application/services'
import type { ClientOption, ContractTemplate } from '../domain/contract'
import type { ProposalOption } from '../domain/source'
import type { CompanySnapshot } from '@/shared/kernel/party-values'
import type { Result } from '@/shared/kernel/result'

export type OriginKind = 'proposal' | 'client'

export interface FormData {
  proposals: ProposalOption[]
  clients: ClientOption[]
  templates: ContractTemplate[]
  /** `null` quando não foi possível ler o perfil (o aviso de dados faltando só não aparece). */
  company: CompanySnapshot | null
}

/** Dados da Domínia que o contrato sempre usa; se faltam, o texto sai com “preencher”. */
export function missingCompanyData(company: CompanySnapshot): string[] {
  const missing: string[] = []
  if (!company.legalName) missing.push('razão social')
  if (!company.document) missing.push('CNPJ')
  if (!company.street) missing.push('endereço')
  if (!company.repName || !company.repDocument) missing.push('representante legal')
  return missing
}

/** A origem escolhida na tela; `null` quando ainda falta escolher a proposta ou o cliente. */
export function resolveOrigin(kind: OriginKind, proposalId: string, clientId: string): ContractOrigin | null {
  if (kind === 'proposal') return proposalId ? { kind: 'proposal', proposalId } : null
  return clientId ? { kind: 'client', clientId } : null
}

export async function loadFormData(services: ContractsServices): Promise<Result<FormData>> {
  const { contracts, templates } = services
  const [proposals, clients, list, company] = await Promise.all([
    contracts.pendingProposals(),
    contracts.clientOptions(),
    templates.list(),
    contracts.companyProfile(),
  ])
  if (!proposals.ok) return proposals
  if (!clients.ok) return clients
  if (!list.ok) return list
  return {
    ok: true,
    value: {
      proposals: proposals.value,
      clients: clients.value,
      templates: list.value.filter((t) => t.active),
      company: company.ok ? company.value : null,
    },
  }
}
