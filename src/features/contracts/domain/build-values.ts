import type { ClientSnapshot, ProposalSnapshot } from './source'
import { itemTotalCents, proposalValues } from './source'
import { formatCents, formatIsoDate } from '@/shared/kernel/money'

const MONTHS = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
]

/** "2026-12-04" → "4 de dezembro de 2026". */
export function longDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!match) return ''
  return `${Number(match[3])} de ${MONTHS[Number(match[2]) - 1] ?? ''} de ${match[1]}`
}

function maskDocument(digits: string): string {
  if (digits.length === 14) return digits.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5')
  if (digits.length === 11) return digits.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4')
  return digits
}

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

export function clientValues(client: ClientSnapshot): Record<string, string> {
  return {
    cliente_nome: client.name,
    cliente_documento: maskDocument(client.document),
    cliente_tipo_documento:
      client.document.length === 11 ? 'CPF' : client.document.length === 14 ? 'CNPJ' : '',
    cliente_email: client.email,
    cliente_telefone: client.phone,
    cliente_cidade: [client.city, client.state].filter(Boolean).join('/'),
    contato_nome: client.contact?.name ?? '',
    contato_cargo: client.contact?.role ?? '',
    contato_email: client.contact?.email ?? '',
  }
}

export interface ContractTerms {
  readonly startsOn: string
  readonly endsOn: string
  /** Data de hoje, "YYYY-MM-DD". */
  readonly today: string
}

/** Valores que preenchem as variáveis do modelo. Sem proposta (contrato avulso), os campos dela ficam vazios. */
export function buildValues(
  client: ClientSnapshot,
  proposal: ProposalSnapshot | null,
  terms: ContractTerms,
): Record<string, string> {
  const values: Record<string, string> = {
    ...clientValues(client),
    contrato_inicio: formatIsoDate(terms.startsOn),
    contrato_fim: formatIsoDate(terms.endsOn),
    data_hoje: formatIsoDate(terms.today),
    data_hoje_extenso: longDate(terms.today),
  }
  if (!proposal) return values
  const totals = proposalValues(proposal)
  return {
    ...values,
    proposta_numero: `PROP-${String(proposal.number).padStart(4, '0')}`,
    proposta_titulo: proposal.title,
    proposta_escopo: proposal.summary,
    proposta_itens: itemLines(proposal),
    proposta_valor_inicial: formatCents(totals.upfrontCents),
    proposta_desconto: totals.discountCents > 0 ? formatCents(totals.discountCents) : '',
    proposta_valor_total: formatCents(totals.totalCents),
    proposta_valor_mensal: totals.monthlyCents > 0 ? formatCents(totals.monthlyCents) : 'não se aplica',
    proposta_prazo_entrega: proposal.deliveryNotes,
    proposta_condicoes_pagamento: proposal.paymentTerms,
  }
}
