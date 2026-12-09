// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import FinancePage from './FinancePage'
import { FinanceProvider } from './FinanceProvider'
import HomePayments from './HomePayments'
import { setValuesHidden } from '@/shared/kernel/privacy'
import { todayIso, type FinData } from '../domain/finance'
import { createFakeFinance, emptyFinData } from '../testing/fakes'

vi.mock('@/features/access-control', () => ({
  useAccess: () => ({ profile: { role: 'admin' }, policy: { can: () => true } }),
}))

function renderWith(node: React.ReactNode, data?: FinData) {
  const fake = createFakeFinance(data)
  render(
    <FinanceProvider api={fake.api}>
      <MemoryRouter initialEntries={['/painel/financas']}>{node}</MemoryRouter>
    </FinanceProvider>,
  )
  return fake
}

describe('Finanças — primeiro acesso', () => {
  it('cadastra a conta corrente e as categorias sugeridas e abre a Visão geral', async () => {
    const fake = renderWith(<FinancePage />)
    await screen.findByText('Vamos configurar as Finanças')
    await userEvent.click(screen.getByRole('button', { name: '2. Usar categorias sugeridas' }))
    await screen.findByText('Categorias sugeridas adicionadas.')
    await userEvent.click(screen.getByRole('button', { name: '1. Cadastrar conta corrente' }))
    const dialog = screen.getByRole('dialog')
    await userEvent.type(within(dialog).getByLabelText(/Nome/), 'Conta PJ')
    fireEvent.change(within(dialog).getByLabelText(/Saldo vale desde/), { target: { value: '2026-11-01' } })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await screen.findByText('Nenhum lançamento ainda')
    expect(fake.calls).toContain('saveAccount:Conta PJ')
    expect(fake.data.categories.some((c) => c.name === 'Consulting')).toBe(true)
  })
})

describe('Início do painel — a pagar no mês', () => {
  it('esconde os valores quando a pessoa pede para ocultar', async () => {
    const today = todayIso()
    const data = {
      ...emptyFinData(),
      accounts: [
        {
          id: 'acc',
          name: 'Conta PJ',
          kind: 'conta',
          opening_balance_cents: 0,
          opening_date: '2020-01-01',
          position: 0,
        },
      ],
      entries: [
        {
          id: 'e1',
          kind: 'saida',
          description: 'Aluguel escritório',
          amount_cents: 350000,
          entry_date: today,
          status: 'em_aberto',
          account_id: 'acc',
          personal: false,
        },
      ],
    } as unknown as FinData
    renderWith(<HomePayments />, data)
    await screen.findByText('Aluguel escritório')
    expect(screen.getAllByText(/3\.500,00/).length).toBeGreaterThan(0)
    act(() => setValuesHidden(true))
    expect(screen.queryByText(/3\.500,00/)).toBeNull()
    expect(screen.getAllByText('R$ ••••••').length).toBeGreaterThan(0)
    expect(screen.getByText('Aluguel escritório')).toBeTruthy()
    act(() => setValuesHidden(false))
  })

  it('lista o que falta pagar e marca como pago ali mesmo', async () => {
    const today = todayIso()
    const data: FinData = {
      ...emptyFinData(),
      accounts: [
        {
          id: 'acc',
          name: 'Conta PJ',
          kind: 'conta',
          last4: null,
          opening_balance_cents: 0,
          opening_date: '2020-01-01',
          closing_day: null,
          due_day: null,
          limit_cents: null,
          color: null,
          position: 0,
          archived_at: null,
        },
      ],
      entries: [
        {
          id: 'e1',
          kind: 'saida',
          description: 'Aluguel escritório',
          amount_cents: 350000,
          entry_date: today,
          status: 'em_aberto',
          category_id: null,
          account_id: 'acc',
          payment_method: null,
          installment_no: null,
          installments_total: null,
          invoice_issued: null,
          personal: false,
          notes: null,
          source_kind: null,
          source_ref: null,
        },
      ],
    }
    const fake = renderWith(<HomePayments />, data)
    await screen.findByText('Aluguel escritório')
    await userEvent.click(screen.getByRole('button', { name: 'Marcar como pago: Aluguel escritório' }))
    await waitFor(() => expect(fake.calls).toContain('setEntryStatus:e1:pago'))
    await screen.findByText(/Nenhum pagamento pendente ou programado/)
  })
})

function baseData(entries: Partial<FinData['entries'][number]>[]): FinData {
  const today = todayIso()
  return {
    ...emptyFinData(),
    accounts: [
      {
        id: 'acc',
        name: 'Conta PJ',
        kind: 'conta',
        last4: null,
        opening_balance_cents: 0,
        opening_date: '2020-01-01',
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
        id: 'cat-in',
        kind: 'entrada',
        name: 'Consulting',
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
      {
        id: 'cat-out',
        kind: 'saida',
        name: 'Infraestrutura',
        counts_revenue: false,
        settles_card: false,
        is_aporte: false,
        is_extra: false,
        counts_payroll: false,
        cost_nature: null,
        cost_fixed_bps: null,
        position: 1,
        archived_at: null,
      },
    ],
    entries: entries.map((e, i) => ({
      id: `e${i + 1}`,
      kind: 'entrada',
      description: 'Contrato Acme',
      amount_cents: 200000,
      entry_date: today,
      status: 'recebido',
      category_id: 'cat-in',
      account_id: 'acc',
      payment_method: null,
      installment_no: null,
      installments_total: null,
      invoice_issued: null,
      personal: false,
      notes: null,
      source_kind: null,
      source_ref: null,
      ...e,
    })),
  } as FinData
}

async function openFirstEntry(name?: RegExp) {
  await userEvent.click(await screen.findByRole('tab', { name: 'Lançamentos' }))
  if (name) await userEvent.click(await screen.findByText(name))
  else await userEvent.click(await screen.findByTitle('Editar lançamento'))
}

describe('Parcelar e projetar lançamentos já feitos', () => {
  it('pagamento já lançado vira a parcela 1 de 5 e as outras 4 são criadas', async () => {
    const fake = renderWith(<FinancePage />, baseData([{}]))
    await openFirstEntry()
    const dialog = await screen.findByRole('dialog', { name: 'Editar lançamento' })
    await userEvent.type(within(dialog).getByLabelText('Parcela nº'), '1')
    await userEvent.type(within(dialog).getByLabelText('De quantas parcelas'), '5')
    expect(within(dialog).getByText(/Cria 4:/)).toBeTruthy()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(fake.calls).toContain('createEntries:4'))
    expect(fake.calls).toContain('saveEntry:Contrato Acme (1/5)')
    const parcelas = fake.data.entries.filter((e) => e.installments_total === 5)
    expect(parcelas.map((e) => e.installment_no).sort()).toEqual([1, 2, 3, 4, 5])
    expect(fake.data.entries.filter((e) => e.status === 'a_receber')).toHaveLength(4)
  })

  it('corrige de 5 para 6 parcelas: cria a 6/6 e renomeia as demais', async () => {
    const mk = (n: number) => ({
      description: `Contrato Acme (${n}/5)`,
      installment_no: n,
      installments_total: 5,
      status: n === 1 ? 'recebido' : 'a_receber',
    })
    const fake = renderWith(<FinancePage />, baseData([1, 2, 3, 4, 5].map(mk) as never))
    await openFirstEntry(/Contrato Acme \(1\/5\)/)
    const dialog = await screen.findByRole('dialog', { name: 'Editar lançamento' })
    const total = within(dialog).getByLabelText('De quantas parcelas')
    await userEvent.clear(total)
    await userEvent.type(total, '6')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(fake.calls).toContain('createEntries:1'))
    expect(fake.data.entries.filter((e) => e.installments_total === 6)).toHaveLength(6)
    expect(fake.data.entries.some((e) => e.installments_total === 5)).toBe(false)
  })

  it('conta de internet de um mês: projeta nos 12 meses seguintes, sem numerar', async () => {
    const fake = renderWith(
      <FinancePage />,
      baseData([{ kind: 'saida', description: 'Internet', category_id: 'cat-out', status: 'pago' }]),
    )
    await openFirstEntry()
    await userEvent.click(screen.getByRole('button', { name: 'Projetar…' }))
    const dialog = await screen.findByRole('dialog', { name: 'Projetar lançamento' })
    expect(within(dialog).getByRole('button', { name: 'Projetar 12' })).toBeTruthy()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Projetar 12' }))
    await waitFor(() => expect(fake.calls).toContain('createEntries:12'))
    const novas = fake.data.entries.filter((e) => e.status === 'programado')
    expect(novas).toHaveLength(12)
    expect(novas.every((e) => e.description === 'Internet' && e.installment_no === null)).toBe(true)
  })

  it('daqui a 6 meses: repetir a cada 6, uma vez', async () => {
    const fake = renderWith(<FinancePage />, baseData([{}]))
    await openFirstEntry()
    await userEvent.click(screen.getByRole('button', { name: 'Projetar…' }))
    const dialog = await screen.findByRole('dialog', { name: 'Projetar lançamento' })
    const every = within(dialog).getByLabelText(/Repetir a cada/)
    await userEvent.clear(every)
    await userEvent.type(every, '6')
    // a sugestão de quantidade acompanha o intervalo: 6 meses = 2 vezes; o pedido é 1
    const count = within(dialog).getByLabelText(/Quantas vezes/)
    await userEvent.clear(count)
    await userEvent.type(count, '1')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Projetar 1' }))
    await waitFor(() => expect(fake.calls).toContain('createEntries:1'))
  })
})
