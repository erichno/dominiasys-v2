import { createFakeFinance, emptyFinData } from '../testing/fakes'
import type { FinData } from '../domain/finance'

const withAccount = (): FinData => ({
  ...emptyFinData(),
  accounts: [
    {
      id: 'acc',
      name: 'Conta PJ',
      kind: 'conta',
      last4: null,
      opening_balance_cents: 0,
      opening_date: '2026-01-01',
      closing_day: null,
      due_day: null,
      limit_cents: null,
      color: null,
      position: 0,
      archived_at: null,
    },
  ],
  categories: [
    {
      id: 'soft',
      kind: 'saida',
      name: 'Softwares',
      counts_revenue: true,
      settles_card: false,
      is_aporte: false,
      is_extra: false,
      counts_payroll: false,
      cost_nature: null,
      cost_fixed_bps: null,
      position: 0,
      archived_at: null,
    },
  ],
})

describe('casos de uso de Finanças', () => {
  it('categorias sugeridas: só cria as que faltam (linhas da Domínia e tipos de custo)', async () => {
    const { api, data } = createFakeFinance(withAccount())
    const n = await api.seedSuggestedCategories(data.categories)
    expect(n).toBe(data.categories.length - 1)
    expect(data.categories.filter((c) => c.name === 'Softwares')).toHaveLength(1)
    expect(data.categories.find((c) => c.name === 'Venda extra')?.is_extra).toBe(true)
    expect(data.categories.find((c) => c.name === 'Aporte extra')).toMatchObject({
      is_aporte: true,
      counts_revenue: false,
    })
    expect(data.categories.find((c) => c.name === 'Cartões')?.settles_card).toBe(true)
    expect(await api.seedSuggestedCategories(data.categories)).toBe(0)
  })

  it('importar extrato aplica as regras ativas na hora (linha fora da faixa segue para revisão)', async () => {
    const { api, rules, calls } = createFakeFinance(withAccount())
    rules.push({
      id: 'r1',
      dir: 's',
      counterparty: 'adobe systems',
      action: 'criar',
      category_id: 'soft',
      title: 'Adobe',
      min_cents: 39900,
      max_cents: 39900,
      active: true,
      created_at: '2026-01-01',
    })
    const lines = await api.parseStatementFile(
      new File(
        ['Data;Descrição;Valor\n03/12/2026;ADOBE SYSTEMS;-399,00\n04/12/2026;ADOBE SYSTEMS;-1.990,00\n'],
        'extrato.csv',
      ),
    )
    const res = await api.importStatementWithRules('acc', 'extrato.csv', lines)
    expect(res).toEqual({ added: 2, skipped: 0, auto: 1 })
    expect(calls).toContain('approveLines:create')
  })

  it('sem módulo de recebimentos nem catálogo: nada para importar, e o início não mostra recebidos', async () => {
    const { api } = createFakeFinance(withAccount())
    expect(api.receiptsAvailable).toBe(false)
    expect(api.catalogAvailable).toBe(false)
    expect(await api.pendingSystemReceipts([])).toEqual([])
    expect(await api.importMixFromProducts([])).toBe(0)
    expect(await api.loadMonthReceived('2026-12-08')).toBeNull()
  })

  it('IA indisponível não quebra a tela: responde "não"', async () => {
    const { api } = createFakeFinance()
    expect(await api.financeAiAvailable()).toBe(false)
    expect(await api.visionAvailable()).toBe(false)
  })
})
