// Monta a visita a partir do navegador: identificador anônimo, sessão, origem e aparelho. É a única parte da feature
// que toca em window/localStorage; as decisões (o que é robô, quando a sessão acaba) ficam no domínio.
import {
  classifyDevice,
  detectBrowser,
  detectOs,
  isTrackedPath,
  looksLikeBot,
  nextSession,
  referrerHost,
  utmOf,
  type SessionState,
  type VisitEvent,
} from '../domain/visit'

const VISITOR_KEY = 'dominia:visitante'
const SESSION_KEY = 'dominia:visita'

const newId = () => {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

function readSession(): SessionState | null {
  try {
    const raw = JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? 'null') as SessionState | null
    return raw && typeof raw.id === 'string' && typeof raw.lastSeen === 'number' && raw.origin ? raw : null
  } catch {
    return null
  }
}

/** Quem pediu para não ser rastreado (Do Not Track / Global Privacy Control) não é medido. */
const optedOut = () =>
  navigator.doNotTrack === '1' ||
  (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true

/** Visita da página atual, ou `null` quando não deve ser medida (página fora da lista, robô, pediu privacidade). */
export function buildVisit(pathname: string, search: string): VisitEvent | null {
  if (!isTrackedPath(pathname)) return null
  const ua = navigator.userAgent
  if (looksLikeBot(ua, navigator.webdriver === true) || optedOut()) return null
  try {
    let visitor = localStorage.getItem(VISITOR_KEY)
    if (!visitor || !/^[A-Za-z0-9_-]{8,40}$/.test(visitor)) {
      visitor = newId()
      localStorage.setItem(VISITOR_KEY, visitor)
    }
    const session = nextSession(readSession(), Date.now(), () => ({
      id: newId(),
      origin: { referrer: referrerHost(document.referrer, location.hostname), ...utmOf(search) },
    }))
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session))
    return {
      visitor,
      session: session.id,
      path: pathname,
      ...session.origin,
      device: classifyDevice(ua, window.screen.width),
      browser: detectBrowser(ua),
      os: detectOs(ua),
      language: (navigator.language || '').slice(0, 10),
    }
  } catch {
    return null // navegador sem armazenamento: melhor não medir do que contar a mesma pessoa várias vezes
  }
}
