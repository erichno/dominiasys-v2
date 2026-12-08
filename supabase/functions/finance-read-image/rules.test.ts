// Leitura de prints (testes vindos do projeto de referência, mais o pedido).
import { parseReadCommand, readUserMessage, sanitizeRead, toCents } from './rules.ts'

describe('finance-read-image/rules', () => {
  it('valor: número, texto brasileiro, milhar e lixo', () => {
    expect(toCents(1581.26)).toBe(158126)
    expect(toCents('R$ 1.581,26')).toBe(158126)
    expect(toCents('1581.26')).toBe(158126)
    expect(toCents('2.900')).toBe(290000)
    expect(toCents('0,01')).toBe(1)
    expect(toCents('abc')).toBeNull()
  })

  it('conta: entrada positiva, saída negativa, nome composto', () => {
    const r = sanitizeRead(
      {
        lines: [
          {
            date: '2026-10-20',
            type: 'Pix enviado',
            name: 'Portoseg s a credito fina',
            amount: 1581.26,
            direction: 'saida',
            direction_sure: true,
          },
          {
            date: '2026-10-20',
            type: 'Pix recebido',
            name: 'Ana Paula Souza',
            amount: '650,00',
            direction: 'entrada',
          },
          {
            date: '2026-10-20',
            type: 'Remuneracao aplicacao automatica',
            name: null,
            amount: 0.01,
            direction: 'entrada',
          },
          { date: '2026-10-20', type: 'Sem valor', amount: 0, direction: 'saida' },
        ],
        day_balances: [{ date: '2026-10-20', balance: 19.5 }],
      },
      'conta',
      '2026-11-14',
    )
    expect(r.lines.map((l) => [l.description, l.amount_cents])).toEqual([
      ['Pix enviado Portoseg s a credito fina', -158126],
      ['Pix recebido Ana Paula Souza', 65000],
      ['Remuneracao aplicacao automatica', 1],
    ])
    expect(r.dayBalances).toEqual([{ date: '2026-10-20', balance_cents: 1950 }])
  })

  it('cartão: compra positiva, crédito negativo, parcela e vencimento', () => {
    const r = sanitizeRead(
      {
        lines: [
          {
            date: '2026-10-17',
            type: 'Porto Seguro',
            amount: 299.16,
            direction: 'saida',
            installment_no: 2,
            installments_total: 10,
          },
          { date: '2026-10-18', type: 'Pagamento recebido', amount: 500, direction: 'entrada' },
        ],
        due_date: '2026-11-10',
        invoice_total: '1.234,56',
      },
      'cartao',
      '2026-11-14',
    )
    expect(r.lines.map((l) => [l.amount_cents, l.installment_no, l.installments_total])).toEqual([
      [29916, 2, 10],
      [-50000, null, null],
    ])
    expect([r.dueDate, r.invoiceTotal]).toEqual(['2026-11-10', 123456])
  })

  it('data: sem ano vira a mais recente que não passa de hoje; futura volta um ano; lixo vira null', () => {
    const r = sanitizeRead(
      {
        lines: [
          { date: '2026-12-30', type: 'A', amount: 1, direction: 'saida' },
          { date: '2026-10-08', type: 'B', amount: 1, direction: 'saida' },
          { date: 'ontem', type: 'C', amount: 1, direction: 'saida' },
          { date: null, type: 'D', amount: 1, direction: 'saida', direction_sure: false },
        ],
      },
      'conta',
      '2026-11-14',
    )
    expect(r.lines.map((l) => l.date)).toEqual(['2025-12-30', '2026-10-08', null, null])
    expect(r.lines[3]?.direction_sure).toBe(false)
  })

  it('pedido: das 3 primeiras imagens, só as válidas; data do navegador só se perto do servidor; formato no texto', () => {
    const img = { mime: 'image/png', data: 'QUJD' }
    const cmd = parseReadCommand(
      {
        mode: 'cartao',
        images: [img, { mime: 'image/gif', data: 'QUJD' }, img, img, img],
        today: '2026-11-13',
      },
      '2026-11-14',
    )
    expect(typeof cmd === 'string' ? cmd : [cmd.mode, cmd.images.length, cmd.today]).toEqual([
      'cartao',
      2,
      '2026-11-13',
    ])
    const far = parseReadCommand({ images: [img], today: '2020-01-01' }, '2026-11-14')
    expect(typeof far === 'string' ? far : far.today).toBe('2026-11-14')
    expect(parseReadCommand({ images: [] }, '2026-11-14')).toMatch(/Envie o print/)
    if (typeof cmd !== 'string') expect(readUserMessage(cmd)).toContain('"day_balances"')
  })
})
