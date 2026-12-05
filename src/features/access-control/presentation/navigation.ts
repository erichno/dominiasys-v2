export const PANEL_HOME = '/painel'

/** Área de quem não é da equipe: os quadros compartilhados com a pessoa. */
export const GUEST_HOME = '/quadros'

const isInside = (path: string, home: string) =>
  path === home || path.startsWith(`${home}/`) || path.startsWith(`${home}?`)

/**
 * Destino depois do login. Só aceita caminhos internos (painel ou, para o convidado, os quadros dele): um `from`
 * vindo de estado de navegação nunca pode levar a outro site (open redirect) nem a "//host".
 */
export function resolvePostLoginPath(from: unknown, guest = false): string {
  const home = guest ? GUEST_HOME : PANEL_HOME
  if (typeof from !== 'string') return home
  return isInside(from, home) && !from.includes('//') && !from.includes('\\') ? from : home
}
