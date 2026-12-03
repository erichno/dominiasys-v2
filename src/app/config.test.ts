import { readConfig } from './config'

describe('readConfig', () => {
  it('aceita a configuração completa e trata o contato como opcional', () => {
    const result = readConfig({ VITE_SUPABASE_URL: ' http://x ', VITE_SUPABASE_ANON_KEY: 'k' })
    expect(result).toEqual({
      ok: true,
      config: { supabaseUrl: 'http://x', supabaseAnonKey: 'k', contactUrl: null },
    })
  })

  it('lê o canal de contato quando informado', () => {
    const result = readConfig({
      VITE_SUPABASE_URL: 'u',
      VITE_SUPABASE_ANON_KEY: 'k',
      VITE_CONTACT_URL: 'mailto:a@b.com',
    })
    expect(result.ok && result.config.contactUrl).toBe('mailto:a@b.com')
  })

  it('diz exatamente o que falta', () => {
    expect(readConfig({})).toEqual({ ok: false, missing: ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY'] })
    expect(readConfig({ VITE_SUPABASE_URL: 'u', VITE_SUPABASE_ANON_KEY: '  ' })).toEqual({
      ok: false,
      missing: ['VITE_SUPABASE_ANON_KEY'],
    })
  })
})
