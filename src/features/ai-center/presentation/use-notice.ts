import { useState } from 'react'
import type { Notice } from './use-center-screen'
import type { Result } from '@/shared/kernel/result'

/** Ação em andamento + aviso do resultado, para telas que não usam o retrato da Central. */
export function useNotice() {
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
    return result.ok
  }

  return { busy, notice, run }
}
