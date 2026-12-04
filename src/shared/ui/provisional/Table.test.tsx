// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { useState } from 'react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { Table } from './Table'

function Clients() {
  const [rows, setRows] = useState(['Acme'])
  return (
    <>
      <button onClick={() => setRows([...rows, 'Beta'])}>mais</button>
      <Table>
        <thead>
          <tr>
            <th>Cliente</th>
            <th>Situação</th>
            <th>
              <span className="sr-only">Ações</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((name) => (
            <tr key={name}>
              <td>{name}</td>
              <td>Ativo</td>
              <td>
                <button>Editar {name}</button>
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
    </>
  )
}

describe('Table (empilhada no celular)', () => {
  it('cada célula ganha o nome da coluna; cabeçalho oculto não vira rótulo; linhas novas também', async () => {
    render(<Clients />)
    expect(screen.getByRole('table')).toHaveClass('ds-table--stack')
    expect(screen.getByText('Acme').closest('td')).toHaveAttribute('data-label', 'Cliente')
    expect(screen.getAllByText('Ativo')[0]).toHaveAttribute('data-label', 'Situação')
    expect(screen.getByRole('button', { name: 'Editar Acme' }).closest('td')).toHaveAttribute(
      'data-label',
      '',
    )
    await userEvent.click(screen.getByRole('button', { name: 'mais' }))
    expect(screen.getByText('Beta').closest('td')).toHaveAttribute('data-label', 'Cliente')
  })

  it('stack={false} mantém a grade', () => {
    render(
      <Table stack={false}>
        <tbody>
          <tr>
            <td>x</td>
          </tr>
        </tbody>
      </Table>,
    )
    expect(screen.getByRole('table')).not.toHaveClass('ds-table--stack')
    expect(screen.getByText('x')).not.toHaveAttribute('data-label')
  })
})
