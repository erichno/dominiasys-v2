import { useState } from 'react'

export type Notify = (kind: 'ok' | 'error', text: string) => void

/** Ação com botão ocupado e erro amigável. */
export function useRun(notify: Notify, reload: () => void) {
  const [busy, setBusy] = useState(false)
  return {
    busy,
    async run(fn: () => Promise<unknown>, okText?: string) {
      setBusy(true)
      try {
        await fn()
        if (okText) notify('ok', okText)
        reload()
        return true
      } catch (e) {
        notify('error', e instanceof Error ? e.message : 'Falha.')
        return false
      } finally {
        setBusy(false)
      }
    },
  }
}
