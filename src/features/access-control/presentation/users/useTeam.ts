import { useCallback, useEffect, useState } from 'react'
import type { RoleDefaults, TeamMember } from '../../domain/team-member'
import { useAuth } from '../auth-context'

type TeamState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; members: TeamMember[]; defaults: RoleDefaults }

/** Carrega a equipe e os padrões de cada papel; `reload` refaz a busca depois de uma alteração. */
export function useTeam() {
  const { services } = useAuth()
  const [state, setState] = useState<TeamState>({ status: 'loading' })
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let active = true
    void Promise.all([services.team.listMembers(), services.team.roleDefaults()]).then(
      ([members, defaults]) => {
        if (!active) return
        if (!members.ok) return setState({ status: 'error', message: members.error.message })
        if (!defaults.ok) return setState({ status: 'error', message: defaults.error.message })
        setState({ status: 'ready', members: members.value, defaults: defaults.value })
      },
    )
    return () => {
      active = false
    }
  }, [services, tick])

  const reload = useCallback(() => setTick((value) => value + 1), [])
  return { state, reload }
}
