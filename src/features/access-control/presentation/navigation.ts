export const PANEL_HOME = '/painel'

/**
 * Destino depois do login. Só aceita caminhos internos do painel: um `from` vindo de estado de
 * navegação nunca pode levar a outro site (open redirect) nem a "//host".
 */
export function resolvePostLoginPath(from: unknown): string {
  if (typeof from !== 'string') return PANEL_HOME
  const isPanelPath =
    from === PANEL_HOME || from.startsWith(`${PANEL_HOME}/`) || from.startsWith(`${PANEL_HOME}?`)
  return isPanelPath && !from.includes('//') && !from.includes('\\') ? from : PANEL_HOME
}
