import { PARAMS, type ParamDef } from './variables'
import { formatIsoDate, longDate } from '@/shared/kernel/money'
import {
  clientValues,
  companyValues,
  type ClientSnapshot,
  type CompanySnapshot,
} from '@/shared/kernel/party-values'
import { paramValues } from '@/shared/kernel/template'

/** O que da própria proposta entra nas variáveis do modelo. */
export interface ProposalContext {
  readonly title: string
  readonly validUntil: string
  readonly deliveryNotes: string
  readonly paymentTerms: string
}

/** Valores que preenchem as variáveis do modelo de proposta. `params`: o que a pessoa digitou (chave → texto). */
export function buildProposalValues(
  client: ClientSnapshot,
  company: CompanySnapshot,
  context: ProposalContext,
  params: Readonly<Record<string, string>>,
  today: string,
  catalog: readonly ParamDef[] = PARAMS,
): Record<string, string> {
  return {
    ...clientValues(client),
    ...companyValues(company),
    proposta_titulo: context.title,
    proposta_validade: formatIsoDate(context.validUntil),
    proposta_prazo_entrega: context.deliveryNotes,
    proposta_condicoes_pagamento: context.paymentTerms,
    data_hoje: formatIsoDate(today),
    data_hoje_extenso: longDate(today),
    ...paramValues(catalog, params),
  }
}
