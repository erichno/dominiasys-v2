// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import FinancePage from './FinancePage'
import { FinanceProvider } from './FinanceProvider'
import HomePayments from './HomePayments'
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

describe('Projetar um lançamento nos próximos meses', () => {
  it('contrato em 5x: projeta as 4 parcelas seguintes e numera o original', async () => {
    const today = todayIso()
    const base = emptyFinData()
    const data: FinData = {
      ...base,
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
          id: 'cat',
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
      ],
      entries: [
        {
          id: 'e1',
          kind: 'entrada',
          description: 'Contrato Acme',
          amount_cents: 200000,
          entry_date: today,
          status: 'recebido',
          category_id: 'cat',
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
    const fake = renderWith(<FinancePage />, data)
    await userEvent.click(await screen.findByRole('tab', { name: 'Lançamentos' }))
    await userEvent.click(await screen.findByTitle('Editar lançamento'))
    await userEvent.click(screen.getByRole('button', { name: 'Projetar…' }))
    const dialog = await screen.findByRole('dialog', { name: 'Projetar lançamento' })
    await userEvent.clear(within(dialog).getByLabelText(/Quantas vezes/))
    await userEvent.type(within(dialog).getByLabelText(/Quantas vezes/), '4')
    await userEvent.click(within(dialog).getByLabelText(/Numerar como parcelas/))
    expect(within(dialog).getByText('Contrato Acme (5/5)')).toBeTruthy()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Projetar 4' }))
    await waitFor(() => expect(fake.calls).toContain('createEntries:4'))
    expect(fake.calls).toContain('saveEntry:Contrato Acme (1/5)')
    expect(fake.data.entries.filter((e) => e.status === 'a_receber')).toHaveLength(4)
  })
})
