// Reconhece uma pessoa do quadro a partir de como o nome foi escrito: "milena" → "Milena Cavichi".
//
// Regras (sem acento e sem maiúsculas; "da/de/do/dos/das/e" não contam):
//  - nome completo igual → certeza;
//  - cada palavra escrita precisa combinar com uma palavra DIFERENTE do nome: igual, começo da palavra (mín. 3
//    letras: "mari" → Mariana; a inicial vale da segunda palavra em diante: "Milena C") ou com um erro de
//    digitação (mín. 5 letras: "marian" → Mariana);
//  - uma só pessoa combina → é ela; várias combinam → vale quem tem o PRIMEIRO nome igual, se for uma só; senão
//    é ambíguo (devolve as candidatas para a tela pedir a escolha, nunca chuta).
import type { Person } from './person'

export type MatchKind = 'exact' | 'first' | 'part' | 'approx'
export interface MatchResult {
  readonly person: Person | null
  readonly kind: MatchKind | null
  readonly candidates: readonly Person[]
}

export const norm = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

const PARTICLES = new Set(['da', 'de', 'do', 'dos', 'das', 'e'])
const words = (text: string) =>
  norm(text)
    .split(' ')
    .filter((w) => w && !PARTICLES.has(w))

/** Diferem por no máximo uma letra (trocada, a mais, a menos ou duas vizinhas invertidas)? */
function oneEditApart(a: string, b: string): boolean {
  if (a === b) return true
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i++
  if (a.length === b.length) {
    return (
      a.slice(i + 1) === b.slice(i + 1) ||
      (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
    )
  }
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1)
}

/** Como uma palavra escrita combina com uma do nome: 3 igual, 2 começo, 1 erro de digitação, 0 não combina. */
function wordScore(written: string, nameWord: string, later: boolean): number {
  if (written === nameWord) return 3
  if ((written.length >= 3 || later) && nameWord.startsWith(written)) return 2
  if (written.length >= 5 && nameWord.length >= 5 && oneEditApart(written, nameWord)) return 1
  return 0
}

interface Scored {
  readonly person: Person
  readonly total: number
  readonly firstEqual: boolean
  readonly allEqual: boolean
}

function score(written: readonly string[], person: Person): Scored | null {
  const name = words(person.fullName ?? '')
  if (name.length === 0) return null
  const used = new Set<number>()
  let total = 0
  let allEqual = true
  for (const [index, word] of written.entries()) {
    let best = 0
    let at = -1
    name.forEach((nameWord, i) => {
      if (used.has(i)) return
      const points = wordScore(word, nameWord, index > 0)
      if (points > best) {
        best = points
        at = i
      }
    })
    if (best === 0) return null
    used.add(at)
    total += best
    if (best < 3) allEqual = false
  }
  return { person, total, firstEqual: written[0] === name[0], allEqual }
}

export function matchPerson(token: string, people: readonly Person[]): MatchResult {
  const written = words(token)
  const none: MatchResult = { person: null, kind: null, candidates: [] }
  if (written.length === 0 || norm(token).length < 2) return none
  const full = norm(token)
  const exact = people.filter((p) => p.fullName && norm(p.fullName) === full)
  if (exact.length === 1) return { person: exact[0]!, kind: 'exact', candidates: [] }

  const found = people.map((p) => score(written, p)).filter((s): s is Scored => s !== null)
  if (found.length === 0) return none
  const kindOf = (s: Scored): MatchKind =>
    s.firstEqual && s.allEqual
      ? 'first'
      : s.firstEqual || (s.allEqual && written.length === 1)
        ? 'part'
        : 'approx'
  if (found.length === 1) return { person: found[0]!.person, kind: kindOf(found[0]!), candidates: [] }

  const firsts = found.filter((s) => s.firstEqual && s.allEqual)
  if (firsts.length === 1) return { person: firsts[0]!.person, kind: 'first', candidates: [] }
  const top = Math.max(...found.map((s) => s.total))
  const best = found.filter((s) => s.total === top)
  if (best.length === 1) return { person: best[0]!.person, kind: kindOf(best[0]!), candidates: [] }
  return { person: null, kind: null, candidates: found.map((s) => s.person) }
}

/** Texto para a tela quando o nome não resolve: "milena (pode ser Milena Cavichi ou Milena Souza)". */
export function hintText(written: string, candidates: readonly Person[]): string {
  return candidates.length > 1
    ? `${written} (pode ser ${candidates.map((c) => c.fullName ?? '—').join(' ou ')})`
    : written
}

/** Divide "Mariana e Erich", "Mari, Erich", "Mari & Erich", "Mari/Erich" em nomes soltos. */
export function splitNames(text: string): string[] {
  return text
    .split(/\s*(?:,|;|&|\+|\/|\se\s|\sou\s)\s*/i)
    .map((t) => t.trim())
    .filter(Boolean)
}
