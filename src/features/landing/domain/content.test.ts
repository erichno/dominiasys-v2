import { describe, expect, it } from 'vitest'
import { contactActionLabel, services } from './content'

describe('contactActionLabel', () => {
  it('diz o que o canal faz', () => {
    expect(contactActionLabel('https://wa.me/5511999999999')).toBe('Chamar no WhatsApp')
    expect(contactActionLabel('https://api.whatsapp.com/send?phone=55')).toBe('Chamar no WhatsApp')
    expect(contactActionLabel('mailto:contato@dominia.com.br')).toBe('Enviar e-mail')
    expect(contactActionLabel('tel:+5511999999999')).toBe('Ligar agora')
    expect(contactActionLabel('https://dominia.com.br/contato')).toBe('Falar agora')
  })
})

describe('serviços', () => {
  it('cada serviço traz um assunto válido para o formulário e tem pontos a mostrar', () => {
    expect(services.items.map((item) => item.interest)).toEqual(['Solutions', 'Consulting', 'Academy'])
    for (const item of services.items) expect(item.points.length).toBeGreaterThan(0)
  })
})
