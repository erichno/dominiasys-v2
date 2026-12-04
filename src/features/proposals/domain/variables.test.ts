import { describe, expect, it } from 'vitest'
import { buildProposalValues } from './build-values'
import { STARTER_PROPOSAL_TEMPLATE_BODY } from './starter-template'
import { renderTemplate, unknownVariables } from './variables'
import { clientFromJson, companyFromJson } from '@/shared/kernel/party-values'
import { pendingPlaceholders } from '@/shared/kernel/template'

const client = clientFromJson({ id: 'c1', name: 'Marketing Exemplo Ltda' })
const company = companyFromJson({
  legal_name: 'Domínia Teste Ltda',
  street: 'Rua A',
  number: '1',
  city: 'Taubaté',
  state: 'SP',
})
const context = { title: 'Manutenção', validUntil: '2026-12-31', deliveryNotes: '', paymentTerms: '' }

describe('modelo de proposta de partida', () => {
  it('só usa variáveis do catálogo', () => {
    expect(unknownVariables(STARTER_PROPOSAL_TEMPLATE_BODY)).toEqual([])
  })

  it('preenche com cliente, empresa e parâmetros', () => {
    const values = buildProposalValues(
      client,
      company,
      context,
      { param_hora_adicional: '200', param_horario_atendimento: 'dias úteis, em horário comercial' },
      '2026-12-04',
    )
    const { text } = renderTemplate(STARTER_PROPOSAL_TEMPLATE_BODY, values)
    expect(text).toContain('responsabilidade de Marketing Exemplo Ltda')
    expect(text).toContain('por R$ 200,00 a hora')
    expect(text).toContain('em dias úteis, em horário comercial')
    expect(text).toContain('Domínia Teste Ltda\nRua A, nº 1, Taubaté/SP')
    expect(pendingPlaceholders(text)).toEqual([])
  })

  it('o que falta vira campo a preencher', () => {
    const values = buildProposalValues(
      client,
      company,
      context,
      { param_horario_atendimento: 'dias úteis' },
      '2026-12-04',
    )
    const { text } = renderTemplate(STARTER_PROPOSAL_TEMPLATE_BODY, values)
    expect(pendingPlaceholders(text)).toEqual(['[preencher: Valor da hora adicional]'])
  })
})
