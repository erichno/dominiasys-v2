import { describe, expect, it } from 'vitest'
import { buildValues, longDate } from './build-values'
import { DEVELOPMENT_CONTRACT, MAINTENANCE_CONTRACT } from './starter-template'
import { pendingPlaceholders, renderTemplate } from './variables'
import { clientSnapshot, companySnapshot, proposalSnapshot } from '../testing/fakes'

const terms = { startsOn: '2027-01-10', endsOn: '2027-12-31', today: '2026-12-04' }
const company = companySnapshot()

describe('buildValues', () => {
  it('preenche cliente, representante, endereço e datas', () => {
    const values = buildValues(clientSnapshot(), company, null, terms)
    expect(values).toMatchObject({
      cliente_nome: 'Acme Ltda',
      cliente_documento: '11.222.333/0001-81',
      cliente_tipo_documento: 'CNPJ',
      cliente_endereco: 'Rua das Flores, nº 249, Centro, CEP 80010-000, Curitiba/PR',
      cliente_representante_nome: 'Maria Exemplo',
      cliente_representante_cpf: '529.982.247-25',
      contato_nome: 'Ana Souza',
      contrato_inicio: '10/01/2027',
      data_hoje_extenso: '4 de dezembro de 2026',
    })
    expect(values.proposta_titulo).toBeUndefined()
  })

  it('parâmetros não informados assumem o padrão; o foro, a cidade da Domínia; em branco explícito fica em branco', () => {
    const values = buildValues(clientSnapshot(), company, null, terms)
    expect(values.param_garantia_dias).toBe('60 (sessenta)')
    expect(values.param_foro).toBe('São José dos Campos')
    const typed = buildValues(clientSnapshot(), company, null, {
      ...terms,
      params: { param_garantia_dias: '90', param_foro: '' },
    })
    expect(typed.param_garantia_dias).toBe('90 (noventa)')
    expect(typed.param_foro).toBe('')
  })

  it('preenche os dados da empresa contratada', () => {
    expect(buildValues(clientSnapshot(), company, null, terms)).toMatchObject({
      empresa_razao_social: 'Domínia Teste Ltda',
      empresa_cnpj: '11.222.333/0001-81',
      empresa_endereco: 'Rua Modelo, nº 51, Sala 104, Centro, CEP 12246-875, São José dos Campos/SP',
      empresa_pix: '11222333000181',
      contrato_cidade: 'São José dos Campos/SP',
    })
  })

  it('calcula valores, valor por extenso e lista os itens da proposta', () => {
    const values = buildValues(clientSnapshot(), company, proposalSnapshot(), terms)
    expect(values).toMatchObject({
      proposta_numero: 'PROP-0007',
      proposta_valor_inicial: 'R$ 5.000,00',
      proposta_desconto: 'R$ 500,00',
      proposta_valor_total: 'R$ 4.500,00',
      proposta_valor_total_extenso: 'quatro mil e quinhentos reais',
      proposta_valor_mensal: 'R$ 900,00',
      proposta_valor_mensal_extenso: 'novecentos reais',
    })
    expect(values.proposta_itens).toBe(
      '- Desenvolvimento: 1 × R$ 5.000,00 = R$ 5.000,00\n- Sustentação: 1 × R$ 900,00/mês = R$ 900,00/mês',
    )
  })

  it('proposta sem mensalidade não deixa pendência', () => {
    const values = buildValues(
      clientSnapshot(),
      company,
      proposalSnapshot({ items: [proposalSnapshot().items[0]!] }),
      terms,
    )
    expect(values.proposta_valor_mensal).toBe('não se aplica')
  })

  it('contrato avulso usa o valor total informado à mão', () => {
    const values = buildValues(clientSnapshot(), company, null, { ...terms, manualTotalCents: 2490000 })
    expect(values.proposta_valor_total).toBe('R$ 24.900,00')
    expect(values.proposta_valor_total_extenso).toBe('vinte e quatro mil e novecentos reais')
  })

  it('divide o valor em parcelas mensais com vencimentos', () => {
    const values = buildValues(clientSnapshot(), company, null, {
      ...terms,
      manualTotalCents: 2490000,
      payment: { installments: 5, firstDueOn: '2026-11-20' },
    })
    expect(values).toMatchObject({
      pagamento_parcelas_qtd: '5 (cinco)',
      pagamento_parcela_valor: 'R$ 4.980,00',
      pagamento_parcela_valor_extenso: 'quatro mil novecentos e oitenta reais',
      pagamento_primeiro_vencimento: '20/11/2026',
      pagamento_ultimo_vencimento: '20/03/2027',
      pagamento_dia_vencimento: '20',
    })
    expect(values.pagamento_parcelas).toBe(
      [
        '- 1ª parcela: 20/11/2026, R$ 4.980,00.',
        '- 2ª parcela: 20/12/2026, R$ 4.980,00.',
        '- 3ª parcela: 20/01/2027, R$ 4.980,00.',
        '- 4ª parcela: 20/02/2027, R$ 4.980,00.',
        '- 5ª parcela: 20/03/2027, R$ 4.980,00.',
      ].join('\n'),
    )
  })

  it('escreve marcos e parâmetros', () => {
    const values = buildValues(clientSnapshot(), company, null, {
      ...terms,
      milestones: [
        { name: 'Fundação', description: 'ambientes e acessos', delivery: 'plataforma navegável' },
        { name: 'Relatórios', description: 'formatos e ajustes', delivery: '' },
      ],
      params: {
        param_garantia_dias: '60',
        param_hora_adicional: '150',
        param_foro: 'São José dos Campos/SP',
      },
    })
    expect(values.marcos_qtd).toBe('2 (dois)')
    expect(values.marcos_resumo).toBe(
      '- **M1 – Fundação:** ambientes e acessos\n- **M2 – Relatórios:** formatos e ajustes',
    )
    expect(values.marcos_detalhe).toBe(
      '**M1 – Fundação:** ambientes e acessos\n\n**Entrega:** plataforma navegável\n\n**M2 – Relatórios:** formatos e ajustes',
    )
    expect(values).toMatchObject({
      param_garantia_dias: '60 (sessenta)',
      param_hora_adicional: 'R$ 150,00',
      param_foro: 'São José dos Campos/SP',
    })
  })

  it('sem dado, o modelo recebe marcador para preencher', () => {
    const values = buildValues(clientSnapshot({ document: '', contact: null }), company, null, terms)
    const { text } = renderTemplate('{{cliente_documento}} / {{contato_nome}}', values)
    expect(text).toBe('[preencher: CNPJ/CPF do cliente] / [preencher: Contato principal]')
  })

  it('data por extenso', () => {
    expect(longDate('2026-03-01')).toBe('1 de março de 2026')
    expect(longDate('')).toBe('')
  })
})

describe('modelos de partida preenchidos', () => {
  const full = buildValues(clientSnapshot(), company, proposalSnapshot({ discountCents: 0 }), {
    ...terms,
    params: {
      param_modalidade: 'B • Funcional',
      param_pagamento_forma: 'PIX',
      param_horas_estimadas: '166',
      param_prazo_execucao: '5 (cinco) meses',
      param_dias_aceite: '5',
      param_dias_regularizacao: '20',
      param_garantia_dias: '60',
      param_aviso_previo_dias: '30',
      param_prazo_saneamento_dias: '30',
      param_hora_adicional: '150',
      param_cessao_codigo: 'cessão dos direitos patrimoniais após a quitação integral',
      param_foro: 'São José dos Campos/SP',
    },
    milestones: [
      {
        name: 'Fundação da Plataforma',
        description: 'ambientes e acessos',
        delivery: 'plataforma navegável',
      },
      { name: 'Homologação e Entrega', description: 'testes finais', delivery: 'MVP homologado' },
    ],
    payment: { installments: 5, firstDueOn: '2026-11-20' },
  })

  it('o contrato de desenvolvimento sai completo, sem nenhum campo pendente', () => {
    const { text, unknown } = renderTemplate(DEVELOPMENT_CONTRACT.body, full)
    expect(unknown).toEqual([])
    expect(pendingPlaceholders(text)).toEqual([])
    expect(text).toContain('**CONTRATANTE:** Acme Ltda, CNPJ 11.222.333/0001-81, com sede em Rua das Flores')
    expect(text).toContain(
      'O investimento total contratado (B • Funcional) é de R$ 5.000,00 (cinco mil reais)',
    )
    expect(text).toContain('em 5 (cinco) parcelas mensais de R$ 1.000,00')
    expect(text).toContain('com vencimentos todo dia 20, de 20/11/2026 a 20/03/2027')
    expect(text).toContain('As 166 (cento e sessenta e seis) horas')
    expect(text).toContain('garantia corretiva pelo prazo de 60 (sessenta) dias')
    expect(text).toContain('**M2 – Homologação e Entrega:** testes finais')
    expect(text).toContain('Foro eleito: São José dos Campos/SP.')
    expect(text).toContain('São José dos Campos/SP, 4 de dezembro de 2026.')
  })

  it('sem marcos nem parcelas, o contrato aponta o que falta', () => {
    const empty = buildValues(clientSnapshot(), company, proposalSnapshot(), terms)
    const { text } = renderTemplate(DEVELOPMENT_CONTRACT.body, empty)
    const pending = pendingPlaceholders(text)
    expect(pending).toContain('[preencher: Resumo dos marcos (lista)]')
    expect(pending).toContain('[preencher: Cronograma de parcelas (lista)]')
    expect(pending).toContain('[preencher: Cenário/modalidade contratada]')
  })

  it('o contrato de manutenção usa o valor mensal do plano escolhido', () => {
    const { text, unknown } = renderTemplate(MAINTENANCE_CONTRACT.body, full)
    expect(unknown).toEqual([])
    expect(text).toContain('O investimento mensal é de R$ 900,00 (novecentos reais)')
    expect(text).toContain('por R$ 150,00 a hora')
  })
})
