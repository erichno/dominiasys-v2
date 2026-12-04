import {
  installmentLines,
  installmentSchedule,
  installmentValueText,
  milestoneCount,
  milestoneDetail,
  milestoneSummary,
} from './schedule'
import type { Milestone, PaymentPlan } from './schedule'
import type { ClientSnapshot, ProposalSnapshot } from './source'
import { itemTotalCents, proposalValues } from './source'
import { PARAMS } from './variables'
import { formatCents, formatIsoDate, longDate } from '@/shared/kernel/money'
import { clientValues, companyValues, type CompanySnapshot } from '@/shared/kernel/party-values'
import { paramValues } from '@/shared/kernel/template'
import { centsToWords, countInWords } from '@/shared/kernel/words'

export { longDate }

const UNIT_BY_BILLING = { unico: '', mensal: '/mês', hora: '/hora' } as const

/** Cada item numa linha: "- Título (Solutions): 1 × R$ 5.000,00 = R$ 5.000,00". */
function itemLines(proposal: ProposalSnapshot): string {
  return proposal.items
    .map((item) => {
      const quantity = String(item.quantity).replace('.', ',')
      const unit = UNIT_BY_BILLING[item.billing]
      return `- ${item.title}: ${quantity} × ${formatCents(item.unitCents)}${unit} = ${formatCents(itemTotalCents(item))}${unit}`
    })
    .join('\n')
}

export interface ContractTerms {
  readonly startsOn: string
  readonly endsOn: string
  /** Data de hoje, "YYYY-MM-DD". */
  readonly today: string
  /** Parâmetros digitados (chave → texto), do formulário de geração. */
  readonly params?: Readonly<Record<string, string>>
  readonly milestones?: readonly Milestone[]
  readonly payment?: PaymentPlan | null
  /** Valor total informado à mão (contrato avulso, sem proposta). */
  readonly manualTotalCents?: number
}

/** Parâmetros não informados assumem o padrão do catálogo (o foro, a cidade da Domínia). Em branco explícito fica em branco. */
function withDefaults(
  typed: Readonly<Record<string, string>>,
  company: CompanySnapshot,
): Record<string, string> {
  const defaults = Object.fromEntries(
    PARAMS.map((param) => [param.key, param.key === 'param_foro' ? company.city : param.defaultValue]),
  )
  return { ...defaults, ...typed }
}

const whenKnown = (cents: number, text: (c: number) => string) => (cents > 0 ? text(cents) : '')

/**
 * Valores que preenchem as variáveis do modelo. Sem proposta (contrato avulso), os campos dela ficam vazios e o
 * valor total vem de `manualTotalCents`.
 */
export function buildValues(
  client: ClientSnapshot,
  company: CompanySnapshot,
  proposal: ProposalSnapshot | null,
  terms: ContractTerms,
): Record<string, string> {
  const totals = proposal ? proposalValues(proposal) : null
  const totalCents = totals ? totals.totalCents : (terms.manualTotalCents ?? 0)
  const monthlyCents = totals?.monthlyCents ?? 0
  const milestones = terms.milestones ?? []
  const schedule = terms.payment ? installmentSchedule(totalCents, terms.payment) : []
  const first = schedule[0]
  const last = schedule[schedule.length - 1]

  const values: Record<string, string> = {
    ...clientValues(client),
    ...companyValues(company),
    contrato_inicio: formatIsoDate(terms.startsOn),
    contrato_fim: formatIsoDate(terms.endsOn),
    contrato_cidade: company.city && company.state ? `${company.city}/${company.state}` : company.city,
    data_hoje: formatIsoDate(terms.today),
    data_hoje_extenso: longDate(terms.today),
    proposta_valor_total: whenKnown(totalCents, formatCents),
    proposta_valor_total_extenso: whenKnown(totalCents, centsToWords),
    proposta_valor_mensal: proposal ? (monthlyCents > 0 ? formatCents(monthlyCents) : 'não se aplica') : '',
    proposta_valor_mensal_extenso: whenKnown(monthlyCents, centsToWords),
    pagamento_parcelas_qtd: schedule.length > 0 ? countInWords(schedule.length) : '',
    pagamento_parcela_valor: installmentValueText(schedule),
    pagamento_parcela_valor_extenso: first ? centsToWords(first.cents) : '',
    pagamento_primeiro_vencimento: first ? formatIsoDate(first.dueOn) : '',
    pagamento_ultimo_vencimento: last ? formatIsoDate(last.dueOn) : '',
    pagamento_dia_vencimento: first ? String(Number(first.dueOn.slice(8, 10))) : '',
    pagamento_parcelas: installmentLines(schedule),
    marcos_qtd: milestoneCount(milestones),
    marcos_resumo: milestoneSummary(milestones),
    marcos_detalhe: milestoneDetail(milestones),
    ...paramValues(PARAMS, withDefaults(terms.params ?? {}, company)),
  }
  if (!proposal || !totals) return values
  return {
    ...values,
    proposta_numero: `PROP-${String(proposal.number).padStart(4, '0')}`,
    proposta_titulo: proposal.title,
    proposta_escopo: proposal.summary,
    proposta_itens: itemLines(proposal),
    proposta_valor_inicial: formatCents(totals.upfrontCents),
    proposta_desconto: totals.discountCents > 0 ? formatCents(totals.discountCents) : '',
    proposta_prazo_entrega: proposal.deliveryNotes,
    proposta_condicoes_pagamento: proposal.paymentTerms,
  }
}
