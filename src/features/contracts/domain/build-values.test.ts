import { describe, expect, it } from 'vitest'
import { buildValues, longDate } from './build-values'
import { renderTemplate } from './variables'
import { clientSnapshot, proposalSnapshot } from '../testing/fakes'

const terms = { startsOn: '2027-01-10', endsOn: '2027-12-31', today: '2026-12-04' }

describe('buildValues', () => {
  it('preenche os dados do cliente e as datas', () => {
    const values = buildValues(clientSnapshot(), null, terms)
    expect(values).toMatchObject({
      cliente_nome: 'Acme Ltda',
      cliente_documento: '11.222.333/0001-81',
      cliente_tipo_documento: 'CNPJ',
      cliente_cidade: 'Curitiba/PR',
      contato_nome: 'Ana Souza',
      contrato_inicio: '10/01/2027',
      data_hoje_extenso: '4 de dezembro de 2026',
    })
    expect(values.proposta_titulo).toBeUndefined()
  })

  it('calcula valores e lista os itens da proposta', () => {
    const values = buildValues(clientSnapshot(), proposalSnapshot(), terms)
    expect(values).toMatchObject({
      proposta_numero: 'PROP-0007',
      proposta_valor_inicial: 'R$ 5.000,00',
      proposta_desconto: 'R$ 500,00',
      proposta_valor_total: 'R$ 4.500,00',
      proposta_valor_mensal: 'R$ 900,00',
    })
    expect(values.proposta_itens).toBe(
      '- Desenvolvimento: 1 × R$ 5.000,00 = R$ 5.000,00\n- Sustentação: 1 × R$ 900,00/mês = R$ 900,00/mês',
    )
  })

  it('proposta sem mensalidade não deixa pendência', () => {
    const values = buildValues(
      clientSnapshot(),
      proposalSnapshot({ items: [proposalSnapshot().items[0]!] }),
      terms,
    )
    expect(values.proposta_valor_mensal).toBe('não se aplica')
  })

  it('sem dado, o modelo recebe marcador para preencher', () => {
    const values = buildValues(clientSnapshot({ document: '', contact: null }), null, terms)
    const { text } = renderTemplate('{{cliente_documento}} / {{contato_nome}}', values)
    expect(text).toBe('[preencher: CNPJ/CPF do cliente] / [preencher: Contato principal]')
  })

  it('data por extenso', () => {
    expect(longDate('2026-03-01')).toBe('1 de março de 2026')
    expect(longDate('')).toBe('')
  })
})
