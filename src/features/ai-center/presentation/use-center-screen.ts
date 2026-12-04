import { useState } from 'react'
import { useAiCenter } from './ai-center-context'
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
  const { center } = useAiCenter()
  const { state, reload } = useLoad(() => center.load(), [center])
  const [busy, setBusy] = useState<string | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)

  async function run<T>(
    id: string,
    action: () => Promise<Result<T>>,
    onSuccess: (value: T) => Notice | null,
  ) {
    setBusy(id)
    setNotice(null)
    const result = await action()
    setBusy(null)
    setNotice(result.ok ? onSuccess(result.value) : { tone: 'danger', text: result.error.message })
    if (result.ok) reload()
    return result.ok
  }

  return { center, state, busy, notice, run }
}
