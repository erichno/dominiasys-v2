/** Pessoa que pode ser responsável por um card (quem tem acesso aos quadros). */
export interface Person {
  readonly id: string
  readonly fullName: string | null
  readonly role: string
}

/** "Maria Souza" → "MS"; sem nome → "?". */
export function initials(name: string | null): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase()
}

export const personName = (person: Person | undefined): string => person?.fullName?.trim() || 'Alguém'
