import { useState } from 'react'

/** Preferência liga/desliga lembrada no navegador. Sem armazenamento disponível, só não persiste. */
export function usePersistedFlag(key: string): [boolean, () => void] {
  const [value, setValue] = useState(() => {
    try {
      return localStorage.getItem(key) === '1'
    } catch {
      return false
    }
  })
  const toggle = () => {
    const next = !value
    setValue(next)
    try {
      localStorage.setItem(key, next ? '1' : '0')
    } catch {
      // sem armazenamento: a preferência só não persiste entre sessões
    }
  }
  return [value, toggle]
}
