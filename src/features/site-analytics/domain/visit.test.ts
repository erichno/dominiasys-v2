import { describe, expect, it } from 'vitest'
import {
  SESSION_IDLE_MS,
  classifyDevice,
  detectBrowser,
  detectOs,
  isTrackedPath,
  looksLikeBot,
  nextSession,
  referrerHost,
  utmOf,
} from './visit'

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
const ANDROID =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36'
const ANDROID_TABLET =
  'Mozilla/5.0 (Linux; Android 13; SM-X700) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'
const WINDOWS_EDGE =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36 Edg/120.0'
const MAC_SAFARI =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15'
const FIREFOX = 'Mozilla/5.0 (X11; Linux x86_64; rv:121.0) Gecko/20100101 Firefox/121.0'

describe('aparelho, navegador e sistema', () => {
  it('separa celular, tablet e computador', () => {
    expect(classifyDevice(IPHONE, 390)).toBe('mobile')
    expect(classifyDevice(ANDROID, 412)).toBe('mobile')
    expect(classifyDevice(ANDROID_TABLET, 800)).toBe('tablet')
    expect(classifyDevice(WINDOWS_EDGE, 1440)).toBe('desktop')
    expect(classifyDevice('', 380)).toBe('mobile')
  })

  it('reconhece o navegador (Edge antes do Chrome, Chrome antes do Safari)', () => {
    expect(detectBrowser(WINDOWS_EDGE)).toBe('Edge')
    expect(detectBrowser(ANDROID)).toBe('Chrome')
    expect(detectBrowser(MAC_SAFARI)).toBe('Safari')
    expect(detectBrowser(FIREFOX)).toBe('Firefox')
    expect(detectBrowser('estranho')).toBe('Outro')
  })

  it('reconhece o sistema', () => {
    expect(detectOs(IPHONE)).toBe('iOS')
    expect(detectOs(ANDROID)).toBe('Android')
    expect(detectOs(WINDOWS_EDGE)).toBe('Windows')
    expect(detectOs(MAC_SAFARI)).toBe('macOS')
    expect(detectOs(FIREFOX)).toBe('Linux')
  })
})

describe('o que não é visitante', () => {
  it('robôs, navegador automatizado e agente vazio', () => {
    expect(looksLikeBot('Googlebot/2.1 (+http://www.google.com/bot.html)', false)).toBe(true)
    expect(looksLikeBot('Mozilla/5.0 HeadlessChrome/120', false)).toBe(true)
    expect(looksLikeBot(WINDOWS_EDGE, true)).toBe(true)
    expect(looksLikeBot('', false)).toBe(true)
    expect(looksLikeBot(WINDOWS_EDGE, false)).toBe(false)
  })

  it('só as páginas públicas são medidas', () => {
    expect(isTrackedPath('/')).toBe(true)
    expect(isTrackedPath('/login')).toBe(true)
    expect(isTrackedPath('/ficha-cadastral')).toBe(true)
    expect(isTrackedPath('/painel/financas')).toBe(false)
    expect(isTrackedPath('/convidado/abc')).toBe(false)
  })
})

describe('origem da visita', () => {
  it('guarda só o site de origem; vindo do próprio site ou direto fica vazio', () => {
    expect(referrerHost('https://www.google.com/search?q=dominia', 'dominia.com.br')).toBe('google.com')
    expect(referrerHost('https://dominia.com.br/login', 'www.dominia.com.br')).toBe('')
    expect(referrerHost('', 'dominia.com.br')).toBe('')
    expect(referrerHost('isto não é um endereço', 'dominia.com.br')).toBe('')
  })

  it('lê as marcas de campanha do link', () => {
    expect(utmOf('?utm_source=instagram&utm_medium=social&utm_campaign=lancamento')).toEqual({
      utm_source: 'instagram',
      utm_medium: 'social',
      utm_campaign: 'lancamento',
    })
    expect(utmOf('').utm_source).toBe('')
  })
})

describe('sessão', () => {
  const origin = { referrer: 'google.com', utm_source: '', utm_medium: '', utm_campaign: '' }
  const fresh = () => ({ id: 'nova', origin: { ...origin, referrer: 'outro.com' } })

  it('começa uma sessão quando não havia nenhuma', () => {
    expect(nextSession(null, 1000, fresh)).toEqual({
      id: 'nova',
      lastSeen: 1000,
      origin: { ...origin, referrer: 'outro.com' },
    })
  })

  it('continua a mesma sessão (e a mesma origem) enquanto a pessoa navega', () => {
    const next = nextSession({ id: 'a', lastSeen: 1000, origin }, 1000 + SESSION_IDLE_MS - 1, fresh)
    expect(next).toEqual({ id: 'a', lastSeen: 1000 + SESSION_IDLE_MS - 1, origin })
  })

  it('depois de 30 minutos parada, abre outra sessão', () => {
    expect(nextSession({ id: 'a', lastSeen: 1000, origin }, 1000 + SESSION_IDLE_MS, fresh).id).toBe('nova')
  })
})
