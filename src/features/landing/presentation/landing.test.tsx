// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { LandingPage } from './LandingPage'
import { ClientsProvider } from '@/features/clients'
import { createFakeClients } from '@/features/clients/testing/fakes'

function renderLanding(contactUrl: string | null = null) {
  const fake = createFakeClients()
  render(
    <ClientsProvider services={fake.services}>
      <MemoryRouter>
        <LandingPage contactUrl={contactUrl} />
      </MemoryRouter>
    </ClientsProvider>,
  )
  return fake
}

describe('página principal', () => {
  it('é enxuta: promessa, três serviços, quem está por trás e contato', () => {
    renderLanding()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Inteligência que transforma.')
    const services = within(screen.getByRole('region', { name: /A tecnologia certa/ }))
    expect(services.getAllByRole('heading', { level: 3 })).toHaveLength(3)
    expect(screen.getByRole('region', { name: /visão de negócio/ })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'O que você quer transformar?' })).toBeInTheDocument()
    // Não apresenta como oferta o que o material diz estar "em validação".
    expect(screen.queryByText(/RodaHub/)).not.toBeInTheDocument()
  })

  it('o contato está no cabeçalho, no início e no rodapé, mesmo sem canal configurado', () => {
    renderLanding()
    for (const name of ['Fale conosco', 'Fale com a Domínia', 'Contato']) {
      const links = screen.getAllByRole('link', { name })
      expect(links.some((link) => link.getAttribute('href') === '#contato')).toBe(true)
    }
    expect(screen.queryByRole('link', { name: /WhatsApp|e-mail|Falar agora/i })).not.toBeInTheDocument()
  })

  it('com canal direto configurado, mostra o botão certo para o tipo de link', () => {
    renderLanding('https://wa.me/5511999999999')
    expect(screen.getByRole('link', { name: 'Chamar no WhatsApp' })).toHaveAttribute(
      'href',
      'https://wa.me/5511999999999',
    )
  })

  it('escolher um serviço preenche o assunto do formulário', async () => {
    renderLanding()
    await userEvent.click(screen.getByRole('link', { name: 'Falar sobre Academy' }))
    expect(screen.getByLabelText('Assunto')).toHaveValue('Academy')
  })

  it('envia o pedido de contato e confirma', async () => {
    const fake = renderLanding()
    await userEvent.type(screen.getByLabelText('Seu nome *'), 'Ana Souza')
    await userEvent.type(screen.getByLabelText('E-mail *'), 'ana@exemplo.com')
    await userEvent.type(screen.getByLabelText('O que você quer transformar? *'), 'Automatizar o atendimento')
    await userEvent.click(screen.getByRole('button', { name: 'Enviar mensagem' }))
    expect(await screen.findByText('Recebemos sua mensagem')).toBeInTheDocument()
    expect(fake.intake.contacts).toHaveLength(1)
    expect(fake.intake.contacts[0]).toMatchObject({
      draft: { name: 'Ana Souza', email: 'ana@exemplo.com', message: 'Automatizar o atendimento' },
      honeypot: '',
    })
  })

  it('mostra o motivo quando falta algo e não envia', async () => {
    const fake = renderLanding()
    await userEvent.type(screen.getByLabelText('Seu nome *'), 'Ana')
    await userEvent.click(screen.getByRole('button', { name: 'Enviar mensagem' }))
    expect(await screen.findByText('Informe o e-mail.')).toBeInTheDocument()
    expect(fake.intake.contacts).toHaveLength(0)
  })

  it('robô que preenche o campo-armadilha tem o envio marcado (o servidor descarta)', async () => {
    const fake = renderLanding()
    await userEvent.type(screen.getByLabelText('Seu nome *'), 'Bot')
    await userEvent.type(screen.getByLabelText('E-mail *'), 'bot@spam.com')
    await userEvent.type(screen.getByLabelText('O que você quer transformar? *'), 'spam')
    await userEvent.type(document.querySelector('input[name=website]') as HTMLElement, 'http://spam')
    await userEvent.click(screen.getByRole('button', { name: 'Enviar mensagem' }))
    expect(fake.intake.contacts[0]?.honeypot).toBe('http://spam')
  })
})
