import { describe, expect, it } from 'vitest'
import {
  bounceRate,
  conversionRate,
  heatGrid,
  pagesPerSession,
  parseReport,
  pctChange,
  peakSlot,
  rangeFor,
  returningVisitors,
  shares,
} from './report'

const totals = { views: 120, visitors: 40, sessions: 50, bounced: 20, newVisitors: 30, contacts: 2 }

describe('relatório de acessos', () => {
  it('lê o JSON do banco sem quebrar quando falta campo ou vem tipo errado', () => {
    const r = parseReport({
      current: { views: '12', visitors: 5 },
      daily: [{ day: '2026-12-01', views: 3 }, 'lixo'],
      pages: null,
    })
    expect(r.current.views).toBe(0)
    expect(r.current.visitors).toBe(5)
    expect(r.daily).toEqual([{ day: '2026-12-01', views: 3, visitors: 0, contacts: 0 }])
    expect(r.pages).toEqual([])
    expect(parseReport(undefined).live).toBe(0)
  })

  it('períodos terminam hoje e contam hoje como um dos dias', () => {
    const today = new Date(2026, 11, 9)
    expect(rangeFor('7d', today)).toEqual({ from: '2026-12-03', to: '2026-12-09' })
    expect(rangeFor('30d', today)).toEqual({ from: '2026-11-10', to: '2026-12-09' })
    expect(rangeFor('12m', today).from).toBe('2025-12-10')
  })

  it('variação contra o período anterior; sem base não inventa percentual', () => {
    expect(pctChange(150, 100)).toBe(50)
    expect(pctChange(50, 100)).toBe(-50)
    expect(pctChange(10, 0)).toBeNull()
  })

  it('taxas', () => {
    expect(bounceRate(totals)).toBe(40)
    expect(pagesPerSession(totals)).toBe(2.4)
    expect(conversionRate(totals)).toBe(5)
    expect(returningVisitors(totals)).toBe(10)
    expect(bounceRate({ ...totals, sessions: 0 })).toBe(0)
  })

  it('participação de cada item', () => {
    const out = shares([{ visitors: 30 }, { visitors: 10 }])
    expect(out.map((s) => s.pct)).toEqual([75, 25])
    expect(shares([])).toEqual([])
  })

  it('mapa de calor: grade segunda a domingo × 24 horas e o horário de pico', () => {
    const cells = [
      { dow: 2, hour: 14, views: 9 },
      { dow: 7, hour: 0, views: 3 },
      { dow: 9, hour: 40, views: 99 },
    ]
    const { grid, max } = heatGrid(cells)
    expect(grid[1]![14]).toBe(9)
    expect(grid[6]![0]).toBe(3)
    expect(max).toBe(9)
    expect(peakSlot(cells.slice(0, 2))).toEqual({ dow: 2, hour: 14, views: 9 })
    expect(peakSlot([])).toBeNull()
  })
})
