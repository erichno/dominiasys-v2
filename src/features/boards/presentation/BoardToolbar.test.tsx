// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { BoardToolbar } from './BoardToolbar'

const filter = { search: '', assigneeId: '', type: '', labelId: '', hideSubtasks: false } as const

function renderToolbar(overrides = {}) {
  render(
    <BoardToolbar
      filter={{ ...filter, ...overrides }}
      onFilter={vi.fn()}
      people={[]}
      labels={[]}
      myId="me"
      showLabelText={false}
      onToggleLabelText={vi.fn()}
      onToggleSubtasks={vi.fn()}
    />,
  )
  return screen.getByRole('button', { name: /^Filtros/ })
}

describe('filtros do quadro no celular', () => {
  it('ficam recolhidos atrás de "Filtros", que abre e fecha', async () => {
    const toggle = renderToolbar()
    const toolbar = screen.getByRole('search', { name: 'Filtros do quadro' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(toolbar).not.toHaveAttribute('data-expanded')
    await userEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(toolbar).toHaveAttribute('data-expanded')
    expect(document.getElementById(toggle.getAttribute('aria-controls')!)).toContainElement(
      screen.getByLabelText('Tipo'),
    )
  })

  it('mostra quantos filtros estão ativos', () => {
    expect(renderToolbar({ type: 'bug', hideSubtasks: true })).toHaveTextContent('Filtros (2)')
  })
})
