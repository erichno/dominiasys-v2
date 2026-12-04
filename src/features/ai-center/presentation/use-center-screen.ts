import { useAiCenter } from './ai-center-context'
import { useNotice } from './use-notice'
import { useLoad } from '@/shared/kernel/use-load'
import type { Result } from '@/shared/kernel/result'

export interface Notice {
  readonly tone: 'success' | 'warning' | 'danger'
  readonly text: string
}

/**
 * Estado das telas da Central de IA: o retrato carregado, qual ação está em andamento e o aviso do
 * resultado. `run` executa uma ação, mostra o resultado e recarrega o retrato.
 */
export function useCenterScreen() {
  const services = useAiCenter()
  const { state, reload } = useLoad(() => services.center.load(), [services.center])
  const { busy, notice, run: runAction } = useNotice()

  async function run<T>(
    id: string,
    action: () => Promise<Result<T>>,
    onSuccess: (value: T) => Notice | null,
  ) {
    const done = await runAction(id, action, onSuccess)
    if (done) reload()
    return done
  }

  return { center: services.center, services, state, busy, notice, run }
}
