import { useCallback, useEffect, useState, type DependencyList } from 'react'
import type { Result } from '@/shared/kernel/result'

export type Loadable<T> =
  | { readonly status: 'loading' }
  | { readonly status: 'error'; readonly message: string }
  | { readonly status: 'ready'; readonly value: T }

/**
 * Carrega dados de um caso de uso. `reload` refaz a busca (sem piscar a tela); `mutate` ajusta o valor já
 * carregado localmente (ex.: depois de adicionar um item), sem ida ao servidor.
 */
export function useLoad<T>(load: () => Promise<Result<T>>, deps: DependencyList) {
  const [state, setState] = useState<Loadable<T>>({ status: 'loading' })
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let active = true
    void load().then((result) => {
      if (!active) return
      setState(
        result.ok
          ? { status: 'ready', value: result.value }
          : { status: 'error', message: result.error.message },
      )
    })
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `load` é recriado a cada render; `deps` diz quando refazer
  }, [...deps, tick])

  const reload = useCallback(() => setTick((value) => value + 1), [])
  const mutate = useCallback(
    (change: (value: T) => T) =>
      setState((current) =>
        current.status === 'ready' ? { status: 'ready', value: change(current.value) } : current,
      ),
    [],
  )
  return { state, reload, mutate }
}
