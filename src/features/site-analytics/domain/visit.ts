// Uma visita ao site público, como o navegador a descreve. Tudo aqui é regra pura (sem navegador nem rede):
// o que se mede, como classificar aparelho/navegador e quando uma sessão acaba.

export type Device = 'desktop' | 'mobile' | 'tablet'

export interface VisitEvent {
  /** Identificador aleatório e anônimo do navegador (fica guardado nele). */
  readonly visitor: string
  /** Identificador desta visita; muda depois de 30 minutos parado. */
  readonly session: string
  readonly path: string
  /** Só o endereço do site de origem (nunca a página inteira). */
  readonly referrer: string
  readonly utm_source: string
  readonly utm_medium: string
  readonly utm_campaign: string
  readonly device: Device
  readonly browser: string
  readonly os: string
  readonly language: string
}

/** Páginas públicas medidas. Painel e área de convidados não entram: ali quem navega é a equipe e os clientes. */
export const TRACKED_PATHS: readonly string[] = ['/', '/login', '/ficha-cadastral']

export const isTrackedPath = (pathname: string) => TRACKED_PATHS.includes(pathname)

/** Tempo parado que encerra uma visita e começa outra. */
export const SESSION_IDLE_MS = 30 * 60 * 1000

export function classifyDevice(userAgent: string, screenWidth: number): Device {
  if (
    /ipad|tablet|kindle|silk|playbook/i.test(userAgent) ||
    (/android/i.test(userAgent) && !/mobile/i.test(userAgent))
  )
    return 'tablet'
  if (/iphone|ipod|android.*mobile|windows phone|mobile/i.test(userAgent)) return 'mobile'
  // Sem pista no navegador: tela estreita é celular.
  return screenWidth > 0 && screenWidth < 600 ? 'mobile' : 'desktop'
}

export function detectBrowser(userAgent: string): string {
  if (/edg(e|a|ios)?\//i.test(userAgent)) return 'Edge'
  if (/opr\/|opera/i.test(userAgent)) return 'Opera'
  if (/samsungbrowser/i.test(userAgent)) return 'Samsung Internet'
  if (/firefox|fxios/i.test(userAgent)) return 'Firefox'
  if (/chrome|crios|chromium/i.test(userAgent)) return 'Chrome'
  if (/safari/i.test(userAgent)) return 'Safari'
  return 'Outro'
}

export function detectOs(userAgent: string): string {
  if (/iphone|ipad|ipod/i.test(userAgent)) return 'iOS'
  if (/android/i.test(userAgent)) return 'Android'
  if (/windows/i.test(userAgent)) return 'Windows'
  if (/mac os x|macintosh/i.test(userAgent)) return 'macOS'
  if (/cros/i.test(userAgent)) return 'ChromeOS'
  if (/linux|x11/i.test(userAgent)) return 'Linux'
  return 'Outro'
}

/** Robôs, rastreadores e navegadores automatizados não são visitantes. */
export function looksLikeBot(userAgent: string, automated: boolean): boolean {
  return (
    automated ||
    !userAgent ||
    /bot|crawl|spider|slurp|facebookexternalhit|preview|lighthouse|headless|phantom|python-requests|curl\/|wget/i.test(
      userAgent,
    )
  )
}

/** Site de onde a pessoa veio ("google.com"). Vazio quando foi acesso direto ou vindo do próprio site. */
export function referrerHost(referrer: string, ownHost: string): string {
  if (!referrer) return ''
  try {
    const host = new URL(referrer).hostname.toLowerCase().replace(/^www\./, '')
    const own = ownHost.toLowerCase().replace(/^www\./, '')
    return host && host !== own ? host : ''
  } catch {
    return ''
  }
}

/** Origem declarada no link (?utm_source=instagram&utm_campaign=lancamento). */
export function utmOf(search: string): Pick<VisitEvent, 'utm_source' | 'utm_medium' | 'utm_campaign'> {
  const params = new URLSearchParams(search)
  const clean = (name: string) => (params.get(name) ?? '').trim().slice(0, 60)
  return {
    utm_source: clean('utm_source'),
    utm_medium: clean('utm_medium'),
    utm_campaign: clean('utm_campaign'),
  }
}

/** De onde a visita veio. Fixada quando a sessão começa: navegar da página principal para o login não muda a origem. */
export interface Origin {
  readonly referrer: string
  readonly utm_source: string
  readonly utm_medium: string
  readonly utm_campaign: string
}

export interface SessionState {
  readonly id: string
  readonly lastSeen: number
  readonly origin: Origin
}

/** Mantém a sessão enquanto a pessoa navega; depois de 30 minutos parada, abre outra (com a origem do momento). */
export function nextSession(
  previous: SessionState | null,
  now: number,
  fresh: () => { id: string; origin: Origin },
): SessionState {
  if (previous && now - previous.lastSeen < SESSION_IDLE_MS) return { ...previous, lastSeen: now }
  return { ...fresh(), lastSeen: now }
}
