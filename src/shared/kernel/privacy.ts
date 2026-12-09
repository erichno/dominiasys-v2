// Modo "ocultar valores": quem está mostrando a aplicação (reunião, tela compartilhada) esconde os números de
// dinheiro com um clique. O estado é um só para a aplicação toda e fica guardado no navegador, para continuar
// escondido ao recarregar a página até a pessoa decidir mostrar de novo.
import { useCallback, useSyncExternalStore } from 'react'

const STORAGE_KEY = 'dominia:ocultar-valores'
/** O que aparece no lugar do valor. */
export const MASK = 'R$ ••••••'

function readStored(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1'
  } catch {
    return false // navegador sem armazenamento: vale só nesta visita
  }
}

let hidden = readStored()
const listeners = new Set<() => void>()

export function setValuesHidden(next: boolean) {
  if (next === hidden) return
  hidden = next
  try {
    if (next) localStorage.setItem(STORAGE_KEY, '1')
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    // sem armazenamento: o estado continua valendo em memória
  }
  listeners.forEach((listener) => listener())
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** `hidden`: se os valores estão ocultos. `mask(texto)`: devolve o texto, ou a máscara quando oculto. */
export function useValuesPrivacy() {
  const isHidden = useSyncExternalStore(subscribe, () => hidden)
  const toggle = useCallback(() => setValuesHidden(!hidden), [])
  const mask = useCallback((text: string) => (isHidden ? MASK : text), [isHidden])
  return { hidden: isHidden, toggle, mask }
}
